import {
  readShopLinkName,
  shopLinkDate,
  SLUG_MIN_LENGTH,
  type ShopLinkCheck,
  type ShopLinkView,
} from '@lytronix/validators/common';
import { ApiClientError } from '@lytronix/api-client';
import { sw } from './words';

/**
 * SHOP-LINK-CHANGE-DESIGN (approved 2026-12-29), the app's side: F-07's link block (SL-01, SL-10…SL-12), the page that
 * changes the link (SL-02…SL-08, SL-19), its confirm and the take-back (SL-09, SL-17), and a new shop name that takes its
 * link along (SLC-19: SL-13…SL-16). The seller types only a name; the link is made from it by sign-up's rule, here and on
 * the server alike (readShopLinkName). Every date is written "28 Jan 2027" (shopLinkDate).
 */

/** A shop's whole address as the seller says it: megh-fashion.lytro.app. */
export const linkHost = (slug: string): string => `${slug}.lytro.app`;

/**
 * An address as a line shows it: it may break after a hyphen, as the sketch's does (megh-fashion- | house.lytro.app);
 * Android breaks a word only at spaces. What is copied or sent stays the address itself.
 */
export const breakable = (host: string): string => host.replace(/-/g, '-\u200b');

/**
 * SLC-7: what a typed link name is, as the line under its box says it. `checking`: a link is made and the server is
 * being asked (400 ms after typing stops); `failed`: it couldn't be asked (no internet), with the app's own words.
 */
export type LinkCheck =
  | { state: 'empty' }
  | { state: 'checking'; slug: string }
  | { state: 'free'; slug: string }
  | { state: 'own_old'; slug: string }
  | { state: 'same' }
  | { state: 'taken'; suggestion: string | null }
  | { state: 'reserved' }
  | { state: 'email' }
  | { state: 'none' }
  | { state: 'short' }
  | { state: 'failed'; text: string };

/** The card's parts a check reads: the link now and this shop's old links still working. */
export type LinkCard = Pick<ShopLinkView, 'slug' | 'olds'>;

/**
 * A typed name read here, before anyone is asked (SLC-7, SLC-8): nothing typed, an email or a web address, nothing to
 * make a link from, too short, the link the shop has now, or one of its own old links still working, which it may take
 * back. Any other link is the server's to answer (`ask`): free, taken or Lytro's own.
 */
export function readLocally(
  typed: string,
  card: LinkCard,
):
  | Exclude<LinkCheck, { state: 'checking' | 'free' | 'taken' | 'reserved' | 'failed' }>
  | {
      state: 'ask';
      slug: string;
    } {
  const name = readShopLinkName(typed);
  if (name.state !== 'ok') return { state: name.state };
  if (name.slug === card.slug) return { state: 'same' };
  if (card.olds.some((old) => old.slug === name.slug)) return { state: 'own_old', slug: name.slug };
  return { state: 'ask', slug: name.slug };
}

/** GET /shop/link/check's answer as the line shows it. */
export function checkOf(answer: ShopLinkCheck): LinkCheck {
  switch (answer.state) {
    case 'free':
    case 'own_old':
      return answer.slug === null ? { state: 'none' } : { state: answer.state, slug: answer.slug };
    case 'taken':
      return { state: 'taken', suggestion: answer.suggestion };
    default:
      return { state: answer.state };
  }
}

/** A link that may be saved: a free one, or this shop's own old one still working (saving takes it back, SLC-11). */
export function isTakeable(check: LinkCheck): check is { state: 'free' | 'own_old'; slug: string } {
  return check.state === 'free' || check.state === 'own_old';
}

/**
 * The line under a link box (SLC-7): `will` is "লিংক হবে: <link> ✓" (green), `bad` a refusal in red, `quiet` the
 * current link's own line; nothing while empty or being checked.
 */
export type LinkLine =
  | { tone: 'will'; host: string }
  | { tone: 'bad'; text: string }
  | { tone: 'quiet'; text: string }
  | null;

export function lineOf(check: LinkCheck): LinkLine {
  switch (check.state) {
    case 'free':
    case 'own_old':
      return { tone: 'will', host: linkHost(check.slug) };
    case 'same':
      return { tone: 'quiet', text: sw('linkSame') };
    case 'taken':
      return { tone: 'bad', text: sw('linkTaken') };
    case 'reserved':
      return { tone: 'bad', text: sw('linkReserved') };
    case 'short':
      return { tone: 'bad', text: sw('linkShort', { n: SLUG_MIN_LENGTH }) };
    case 'email':
      return { tone: 'bad', text: sw('linkEmail') };
    case 'none':
      return { tone: 'bad', text: sw('linkNone') };
    case 'failed':
      return { tone: 'bad', text: check.text };
    case 'empty':
    case 'checking':
      return null;
  }
}

/** The box's edge and mark (the sketch's slEdit): green with ✓ for a link that may be taken, red with ⚠ for a refusal. */
export function toneOf(check: LinkCheck): 'ok' | 'bad' | null {
  if (isTakeable(check)) return 'ok';
  const line = lineOf(check);
  return line?.tone === 'bad' ? 'bad' : null;
}

/** The ONE free link offered beside a taken name (sign-up's base-2, base-3 rule), or none. */
export function suggestionOf(check: LinkCheck): string | null {
  return check.state === 'taken' ? check.suggestion : null;
}

/**
 * The change page's সেভ করুন (SLC-7): on only for a free link, and outside the wait; taking back an own old link is
 * allowed inside it (SLC-11, the wait keeps its date).
 */
export function pageSaveOn(check: LinkCheck, card: Pick<ShopLinkView, 'nextChangeOn'>): boolean {
  if (check.state === 'own_old') return true;
  return check.state === 'free' && card.nextChangeOn === null;
}

/** The confirm (SLC-9) or, for an own old link, the take-back (SLC-11): its title, the "to" label and its button. */
export function confirmOf(check: LinkCheck): { title: string; toLabel: string; yes: string } {
  return check.state === 'own_old'
    ? { title: sw('linkBackQ'), toLabel: sw('linkBackTo'), yes: sw('linkBackYes') }
    : { title: sw('linkConfirm'), toLabel: sw('linkTo'), yes: sw('linkYes') };
}

/** One of this shop's old links still working (SLC-10): its address and its last day. */
export interface OldLink {
  slug: string;
  host: string;
  until: string;
}

/** ফিরিয়ে আনুন on an old link (SLC-11): the change it asks for, an own old link, so its sheet is the take-back (SL-17). */
export function takeBackOf(old: Pick<OldLink, 'slug'>): LinkCheck {
  return { state: 'own_old', slug: old.slug };
}

/**
 * F-07's link block (SL-01, SL-10, SL-11, SL-12): the link now (tapped to copy); the owner's tip right after a change;
 * each old link still working with its date and ফিরিয়ে আনুন (the owner's); and the button -- `open`, or `wait` (off,
 * with the first day of the next change and Lytro's support), or `none` for staff, with their line.
 */
export interface LinkBlock {
  slug: string;
  host: string;
  tip: boolean;
  olds: OldLink[];
  action: 'open' | 'wait' | 'none';
  /** The next change's first day, inside the wait. */
  nextOn: string | null;
  staff: boolean;
}

/**
 * The block from GET /shop/link. Before it is read (or if it can't be), the link the app has, with nothing else to do.
 * A read-only shop changes nothing (SLC-20): the button stays off.
 */
export function blockOf(
  card: ShopLinkView | null,
  fallbackSlug: string,
  options: { tip: boolean; readOnly: boolean },
): LinkBlock {
  if (card === null)
    return {
      slug: fallbackSlug,
      host: linkHost(fallbackSlug),
      tip: false,
      olds: [],
      action: 'none',
      nextOn: null,
      staff: false,
    };
  if (!card.owner)
    return {
      slug: card.slug,
      host: linkHost(card.slug),
      tip: false,
      olds: [],
      action: 'none',
      nextOn: null,
      staff: true,
    };
  const waits = card.nextChangeOn !== null;
  return {
    slug: card.slug,
    host: linkHost(card.slug),
    tip: options.tip,
    olds: card.olds.map((old) => ({
      slug: old.slug,
      host: linkHost(old.slug),
      until: shopLinkDate(old.lastDay),
    })),
    action: waits || options.readOnly ? 'wait' : 'open',
    nextOn: card.nextChangeOn === null ? null : shopLinkDate(card.nextChangeOn),
    staff: false,
  };
}

/** "আবার বদলাতে পারবেন 29 Mar 2027 থেকে; আগে দরকার হলে [লিট্রো সাপোর্টে] বলুন।" cut around the support words. */
export function nextOnParts(date: string): { before: string; support: string; after: string } {
  const line = sw('linkNextOn', { date });
  const match = /^(.*)\[(.*)\](.*)$/.exec(line);
  return match
    ? { before: match[1] ?? '', support: match[2] ?? '', after: match[3] ?? '' }
    : { before: line, support: '', after: '' };
}

/**
 * SLC-19, under F-07's name as the OWNER types a new one: nothing (the same name, the same link, staff, a read-only
 * shop, the card not read); `wait` (inside the wait: the date, and the name saves alone); `checking` (the server is
 * asked; Save waits); `free` (the link changes too, with "পুরনো লিংকই রাখুন" off); `problem` (taken, Lytro's own, or no
 * link can be made: the message, ONE free suggestion when taken, a "লিংকের নাম" box with its own check, and the keep).
 */
export type Follow =
  | { kind: 'none' }
  | { kind: 'wait'; date: string }
  | { kind: 'checking' }
  | { kind: 'free'; slug: string }
  | { kind: 'problem'; check: LinkCheck; suggestion: string | null };

export function followOf(input: {
  card: ShopLinkView | null;
  readOnly: boolean;
  savedName: string;
  typedName: string;
  /** The typed name's own check (useLinkCheck), asked only outside the wait. */
  nameCheck: LinkCheck;
}): Follow {
  const { card, nameCheck } = input;
  if (card === null || !card.owner || input.readOnly) return { kind: 'none' };
  if (input.typedName.trim() === input.savedName.trim()) return { kind: 'none' };
  // A blank name is the name field's to refuse, not the link's; a name that makes the link the shop has changes nothing.
  const local = readLocally(input.typedName, card);
  if (local.state === 'empty' || local.state === 'same') return { kind: 'none' };
  if (card.nextChangeOn !== null) return { kind: 'wait', date: shopLinkDate(card.nextChangeOn) };
  if (nameCheck.state === 'checking' || nameCheck.state === 'empty') return { kind: 'checking' };
  if (isTakeable(nameCheck)) return { kind: 'free', slug: nameCheck.slug };
  return { kind: 'problem', check: nameCheck, suggestion: suggestionOf(nameCheck) };
}

/**
 * F-07's সেভ করুন with a new name (SLC-19, Q9: nothing preselected): off while the name's link is being checked, and
 * while it is taken or can't be made until a free one is picked or typed in the box, or "পুরনো লিংকই রাখুন" is ticked.
 */
export function followSaveOn(follow: Follow, keep: boolean, fieldCheck: LinkCheck): boolean {
  if (follow.kind === 'checking') return false;
  if (follow.kind === 'problem') return keep || isTakeable(fieldCheck);
  return true;
}

/**
 * The link a save with a new name moves to (SLC-19), for "সেভ হয়েছে · শপের লিংক এখন …": the new name's own when free,
 * else the box's once free; none to keep the link, inside the wait, or for staff.
 */
export function followSlug(follow: Follow, keep: boolean, fieldCheck: LinkCheck): string | null {
  if (keep) return null;
  if (follow.kind === 'free') return follow.slug;
  if (follow.kind === 'problem' && isTakeable(fieldCheck)) return fieldCheck.slug;
  return null;
}

/**
 * PATCH /shop-settings's `address` with a new name (SLC-19): what was typed, the seller's way -- the name itself when its
 * link is free, else what was typed (or picked) in the box once free; nothing when the link stays.
 */
export function followAddress(
  follow: Follow,
  keep: boolean,
  typedName: string,
  field: { typed: string; check: LinkCheck },
): string | undefined {
  if (followSlug(follow, keep, field.check) === null) return undefined;
  return follow.kind === 'free' ? typedName.trim() : field.typed.trim();
}

/**
 * A refused change or save (409 inside the wait, a taken or refused name on `address`, 403 not the owner): the card is
 * read again and the name checked again (the contract's "re-read /shop/link and re-check").
 */
export function readsCardAgain(error: unknown): boolean {
  return (
    error instanceof ApiClientError &&
    (error.status === 409 || error.status === 403 || error.fieldProblems()['address'] !== undefined)
  );
}

/** A refusal of the typed name alone: the line under the box says it after the check runs again, so no note repeats it. */
export function onlyAddressRefused(error: unknown): boolean {
  if (!(error instanceof ApiClientError)) return false;
  const fields = Object.keys(error.fieldProblems());
  return fields.length > 0 && fields.every((field) => field === 'address');
}
