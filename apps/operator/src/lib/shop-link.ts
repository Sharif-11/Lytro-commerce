import {
  readShopLinkName,
  shopLinkLastDay,
  type OperatorShopLinkCheck,
} from '@lytronix/validators';
import { dhakaDay } from './format';

// SHOP-LINK-CHANGE-DESIGN SLC-16 (sketch `slc-op-*`): what the console's link and rename sheets show and send, as pure
// functions. A typed name is read here first (readShopLinkName, the rule the server and the seller's screens share);
// only a name that makes a link other than the shop's own is asked of the server.

/** A shop's whole link as every console line writes it: rahim-fashion.lytro.app. */
export const linkHost = (slug: string): string => `${slug}.lytro.app`;

/**
 * SLC-3: the last day an old link left today keeps working -- today (in Dhaka) plus the hold setting's days, as the
 * server fixes it at the change (a change on 2026-12-29 with 30 days works until 2027-01-28).
 */
export function lastDayIfChangedOn(today: string, holdDays: number): string {
  return shopLinkLastDay(today, holdDays);
}

/** What a typed name reads as before the server is asked: a state the screen says itself, or a link to ask about. */
export type LinkReading =
  | { ask: false; state: 'empty' | 'email' | 'none' | 'short' | 'same' }
  | { ask: true; slug: string };

export function readTyped(typed: string, currentSlug: string): LinkReading {
  const read = readShopLinkName(typed);
  if (read.state !== 'ok') return { ask: false, state: read.state };
  if (read.slug === currentSlug) return { ask: false, state: 'same' };
  return { ask: true, slug: read.slug };
}

/** The one line under a link box (SLC-7, SLC-16). */
export type LinkLine =
  | { kind: 'empty' }
  /** Typed, the server not asked yet (the 400 ms pause) or not answered yet. */
  | { kind: 'pending' }
  /** Free, or one of the shop's own old links still working (taking it back reads the same). */
  | { kind: 'free'; slug: string }
  | { kind: 'same' }
  | { kind: 'taken'; holder: { shopName: string; slug: string } | null; suggestion: string | null }
  | { kind: 'refused'; state: 'reserved' | 'email' | 'none' | 'short' };

/** The line for a reading and the server's answer for it (undefined while it isn't in). */
export function linkLine(reading: LinkReading, check: OperatorShopLinkCheck | undefined): LinkLine {
  if (!reading.ask) {
    if (reading.state === 'empty') return { kind: 'empty' };
    if (reading.state === 'same') return { kind: 'same' };
    return { kind: 'refused', state: reading.state };
  }
  if (!check) return { kind: 'pending' };
  switch (check.state) {
    case 'free':
    case 'own_old':
      return { kind: 'free', slug: check.slug ?? reading.slug };
    case 'same':
      return { kind: 'same' };
    case 'taken':
      return { kind: 'taken', holder: check.holder, suggestion: check.suggestion };
    default:
      return { kind: 'refused', state: check.state };
  }
}

/** What the rename sheet shows under the name, what its Save sends as `address`, and whether Save is on. */
export interface RenamePlan {
  /** Null: nothing about the link is said (the name unchanged, or it makes the shop's own link). */
  line: LinkLine | null;
  address: string | null;
  canSave: boolean;
}

/**
 * SLC-16, SLC-19 in the console: a new name takes the link it makes along when that link is free, unless "Keep the
 * current link" is ticked. A name whose link is taken, Lytro's own, or no link at all saves alone (address null), the
 * line saying why. Save waits for the server's answer, so what it sends is what the sheet said.
 */
export function renamePlan({
  name,
  currentName,
  currentSlug,
  check,
  keep,
}: {
  name: string;
  currentName: string;
  currentSlug: string;
  check: OperatorShopLinkCheck | undefined;
  keep: boolean;
}): RenamePlan {
  const typed = name.trim();
  if (typed === '' || typed === currentName.trim()) {
    return { line: null, address: null, canSave: false };
  }
  const line = linkLine(readTyped(typed, currentSlug), check);
  switch (line.kind) {
    case 'pending':
      return { line, address: null, canSave: false };
    case 'free':
      return { line, address: keep ? null : typed, canSave: true };
    case 'same':
    case 'empty':
      return { line: null, address: null, canSave: true };
    default:
      return { line, address: null, canSave: true };
  }
}

/** SLC-16: the account card's "changed today" or "changed on <day>", by the Dhaka day. */
export function changedToday(at: string, now: Date): boolean {
  return dhakaDay(new Date(at)) === dhakaDay(now);
}
