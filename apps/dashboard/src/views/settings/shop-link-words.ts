import { readShopLinkName, type ShopLinkCheck, type ShopLinkState } from '@lytronix/validators';

// SHOP-LINK-CHANGE-DESIGN (approved by the owner 2026-12-29): what the shop link's boxes and the line under a new shop
// name say, worked out from what was typed, the shop's link now and the server's verdict. Pure, so every case is tested
// without a page (test/shop-link-words.test.ts).

/** How long typing rests before a typed name is asked about (SLC-7). */
export const LINK_TYPING_REST_MS = 400;

/**
 * What a "লিংকের নাম" box says under it (SLC-7): `empty` nothing typed, `pending` typing or asking, else the state with the
 * link it makes and the one free suggestion.
 */
export type LinkVerdict =
  | { state: 'empty' }
  | { state: 'pending' }
  | { state: ShopLinkState; slug: string | null; suggestion: string | null };

/** The link a typed name makes for this shop, when the server is to be asked about it; null when the answer is local. */
export function linkToAsk(typed: string, current: string): string | null {
  const read = readShopLinkName(typed);
  return read.state === 'ok' && read.slug !== current ? read.slug : null;
}

/**
 * The box's verdict (SLC-7, SLC-8): what readShopLinkName answers alone (nothing typed, an email or a web address, nothing
 * to make a link from, too short, the link it has now), else the server's verdict on the link the name makes -- pending
 * until it comes. `settled` is the typed name once typing rested; a box still being typed is pending.
 */
export function verdictOf(
  typed: string,
  settled: string,
  current: string,
  check: ShopLinkCheck | undefined,
): LinkVerdict {
  const read = readShopLinkName(typed);
  if (read.state === 'empty') return { state: 'empty' };
  if (typed !== settled) return { state: 'pending' };
  if (read.state !== 'ok') return { state: read.state, slug: null, suggestion: null };
  if (read.slug === current) return { state: 'same', slug: read.slug, suggestion: null };
  if (!check || check.slug !== read.slug) return { state: 'pending' };
  return check;
}

/** Whether a verdict's link may be saved: a free one, or the shop's own old link still working (taken back, SLC-11). */
export function mayTake(
  verdict: LinkVerdict,
): verdict is { state: 'free' | 'own_old'; slug: string; suggestion: null } {
  return (
    (verdict.state === 'free' || verdict.state === 'own_old') &&
    'slug' in verdict &&
    verdict.slug !== null
  );
}

/** The refusals a box shows in red (the others say nothing, or what the link will be). */
export const REFUSED_STATES: readonly string[] = ['taken', 'reserved', 'short', 'email', 'none'];

/**
 * SLC-19: what shows under the shop's name as the owner types a new one. `none`: nothing (staff, the name as saved,
 * nothing typed, or a name that makes the link the shop has now); `wait`: inside the wait the link stays and the name
 * saves alone; `pending`: asking; `line`: the link changes too (free, or the shop's own old link); `warn`: the link it
 * makes can't be taken -- the reason, and ONE free suggestion when the server gave one.
 */
export type NameFollow =
  | { kind: 'none' }
  | { kind: 'wait'; nextChangeOn: string }
  | { kind: 'pending' }
  | { kind: 'line'; slug: string }
  | {
      kind: 'warn';
      state: Exclude<ShopLinkState, 'free' | 'own_old' | 'same'>;
      suggestion: string | null;
    };

export interface NameFollowInput {
  /** Only the owner changes the link (SLC-1). */
  owner: boolean;
  savedName: string;
  name: string;
  /** The typed name once typing rested. */
  settled: string;
  /** The shop's link now. */
  current: string;
  /** The first day of the next own change, or null when one may be made now (SLC-6). */
  nextChangeOn: string | null;
  /** The server's verdict on the link the settled name makes, once asked. */
  check: ShopLinkCheck | undefined;
}

export function nameFollowOf(input: NameFollowInput): NameFollow {
  const { owner, savedName, name, settled, current, nextChangeOn, check } = input;
  if (!owner || name.trim() === savedName.trim()) return { kind: 'none' };
  const read = readShopLinkName(name);
  if (read.state === 'empty') return { kind: 'none' };
  if (read.state === 'ok' && read.slug === current) return { kind: 'none' };
  if (nextChangeOn !== null) return { kind: 'wait', nextChangeOn };
  if (read.state !== 'ok') return { kind: 'warn', state: read.state, suggestion: null };
  const verdict = verdictOf(name, settled, current, check);
  if (verdict.state === 'pending' || verdict.state === 'empty') return { kind: 'pending' };
  if (mayTake(verdict)) return { kind: 'line', slug: verdict.slug };
  if (verdict.state === 'same' || verdict.state === 'free' || verdict.state === 'own_old') {
    return { kind: 'none' };
  }
  return { kind: 'warn', state: verdict.state, suggestion: verdict.suggestion };
}

/**
 * SLC-19, Q9 (nothing preselected): whether the page's one Save may go, and the link it takes along. The link follows a
 * free name unless "পুরনো লিংকই রাখুন" is ticked; a name whose link can't be taken waits until the seller ticks it or types a
 * free one in the box (the suggestion fills the box). `address` is left out to keep the link.
 */
export function nameSaveOf(
  follow: NameFollow,
  keep: boolean,
  own: LinkVerdict,
): { ready: boolean; address?: string } {
  if (follow.kind === 'none' || follow.kind === 'wait') return { ready: true };
  if (follow.kind === 'pending') return { ready: false };
  if (keep) return { ready: true };
  if (follow.kind === 'line') return { ready: true, address: follow.slug };
  return mayTake(own) ? { ready: true, address: own.slug } : { ready: false };
}

/** Whether the owner may change the link now: outside the wait (SLC-6). */
export function mayChangeNow(nextChangeOn: string | null): boolean {
  return nextChangeOn === null;
}
