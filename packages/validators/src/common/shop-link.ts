import { banglaToLatin } from './bangla-latin';
import { SLUG_MAX_LENGTH, SLUG_MIN_LENGTH } from './limits';

// SHOP-LINK-CHANGE-DESIGN (approved by the owner 2026-12-29): a shop changes its link (<slug>.lytro.app). The seller types
// only a name, the seller's way (spaces, capitals, Bangla), as at sign-up; the link is made from it by sign-up's rule
// (#458: Bangla in English letters, lower case, every other run of signs one "-", at most 30, cut at a word). The old
// link keeps working for the hold (a console setting) and then stops; the wait between a shop's own changes is a console
// setting too. One definition here, so the dashboard, the seller app, the console and the server agree.

/** SLC-3: how many days an old link keeps working, until the console sets another number. */
export const SHOP_LINK_HOLD_DAYS_DEFAULT = 30;
/** SLC-6: the wait, in days, between a shop's own link changes, until the console sets another number. */
export const SHOP_LINK_WAIT_DAYS_DEFAULT = 90;
/** SLC-12: the one reminder goes this many days before the old link stops. */
export const SHOP_LINK_REMINDER_DAYS = 7;
/** SLC-12 (Q4): an old link held for fewer days than this gets no reminder. */
export const SHOP_LINK_REMINDER_MIN_HOLD_DAYS = SHOP_LINK_REMINDER_DAYS + 1;
/** The most a typed link name may be: a name, or a whole pasted link with its path. */
export const SHOP_LINK_TYPED_MAX_LENGTH = 200;

/**
 * SLC-7, SLC-8: what a typed link name reads as, before anyone asks whether it is free. `empty`: nothing typed yet;
 * `email`: an email or a web address ("@", "http", "www.", "facebook.com"); `none`: nothing a link can be made from;
 * `short`: under 3 letters; `ok`: the link it makes.
 */
export type ShopLinkName =
  | { state: 'empty' }
  | { state: 'email' }
  | { state: 'none' }
  | { state: 'short' }
  | { state: 'ok'; slug: string };

/**
 * SLC-7: what a typed name is, for the shop: `free` (the link it makes is free), `own_old` (one of this shop's own old
 * links, still working: taking it back), `same` (the link the shop has now), `taken` (another shop's link, or an old link
 * still working for another shop, or a deleted shop's for its 30 days), `reserved` (Lytro's own names), and the shapes
 * of ShopLinkName that make no link (`email`, `none`, `short`). `empty` is never asked.
 */
export const SHOP_LINK_STATES = [
  'free',
  'own_old',
  'same',
  'taken',
  'reserved',
  'email',
  'none',
  'short',
] as const;
export type ShopLinkState = (typeof SHOP_LINK_STATES)[number];

/** The server's answer to a typed name: its state, the link it makes (when it makes one), and ONE free suggestion. */
export interface ShopLinkCheck {
  state: ShopLinkState;
  slug: string | null;
  suggestion: string | null;
}

/** SLC-10: one of the shop's old links still working, and its last day (a Dhaka date, YYYY-MM-DD). */
export interface ShopLinkOld {
  slug: string;
  lastDay: string;
}

/**
 * The shop link card (SLC-2, SLC-10): the link now; whether the viewer is the owner (only the owner changes it, SLC-1);
 * the first day the next own change may be made, or null when one may be made now (SLC-6); each old link still working;
 * and the console's two settings as they stand, which the sheet's note says (SLC-6).
 */
export interface ShopLinkView {
  slug: string;
  owner: boolean;
  nextChangeOn: string | null;
  olds: ShopLinkOld[];
  holdDays: number;
  waitDays: number;
}

const EMAIL_OR_WEB = /@|https?:|\bwww\.|facebook\.com|\bfb\.com|\bm\.me\b/i;

/** Accents folded (Côte becomes cote), as sign-up folds them. */
function folded(text: string): string {
  return text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Cuts at a hyphen where possible, so no word is split in half. */
function truncateAtWord(value: string, max: number): string {
  if (value.length <= max) return value;
  const cut = value.slice(0, max);
  const boundary = cut.lastIndexOf('-');
  return (boundary > 0 ? cut.slice(0, boundary) : cut).replace(/-+$/, '');
}

/**
 * AUTH-11, #458: the link a shop name makes: its Bangla in English letters, then Latin letters and digits, lowercased,
 * every other run as one hyphen, cut at a word to 30. Empty when nothing in the name can make a link.
 */
export function shopLinkFromName(name: string): string {
  const hyphenated = folded(banglaToLatin(name))
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return truncateAtWord(hyphenated, SLUG_MAX_LENGTH);
}

/**
 * SLC-8: a pasted link keeps only its name part, silently -- `megh.lytro.app`, `https://megh.lytro.app/p/...` and
 * `http://megh.lytro.app` all read as `megh`. Anything else is left as typed.
 */
export function shopLinkNamePart(typed: string, platformDomain = 'lytro.app'): string {
  const text = typed.trim();
  const domain = platformDomain.toLowerCase().replace(/\./g, '\\.');
  const link = new RegExp(
    `^(?:[a-z][a-z0-9+.-]*://)?([a-z0-9-]+)\\.${domain}(?::\\d+)?(?:[/?#].*)?$`,
    'i',
  );
  const match = link.exec(text);
  return match?.[1] ?? text;
}

/**
 * SLC-7, SLC-8: a typed link name as the link it makes, or why it makes none. A pasted Lytro link is cut to its name
 * part first; an email or any other web address is refused; the rest is made into a link by sign-up's rule.
 */
export function readShopLinkName(typed: string, platformDomain = 'lytro.app'): ShopLinkName {
  if (typed.trim() === '') return { state: 'empty' };
  const name = shopLinkNamePart(typed, platformDomain);
  if (EMAIL_OR_WEB.test(name)) return { state: 'email' };
  const slug = shopLinkFromName(name);
  if (slug === '') return { state: 'none' };
  if (slug.length < SLUG_MIN_LENGTH) return { state: 'short' };
  return { state: 'ok', slug };
}

/**
 * SLC-3: the last day an old link left on `changedDay` keeps working -- that Dhaka day plus the hold's days (a change on
 * 2026-12-29 with 30 days works through 2027-01-28, and stops as 2027-01-29 begins). Days as YYYY-MM-DD.
 */
export function shopLinkLastDay(changedDay: string, holdDays: number): string {
  const [year = 0, month = 1, day = 1] = changedDay.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + holdDays)).toISOString().slice(0, 10);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * SLC-10 (the owner, 2026-12-29: "28 Jan 2027", as drawn, in both languages): a Dhaka date (YYYY-MM-DD) as every
 * link line writes it.
 */
export function shopLinkDate(day: string): string {
  const [year = '', month = '', date = ''] = day.split('-');
  return `${String(Number(date))} ${MONTHS[Number(month) - 1] ?? ''} ${year}`;
}
