import { banglaPartOfDay, offerTimeText } from '@lytronix/validators';
import {
  OFFER_NAME_MAX_LENGTH,
  OFFER_PERCENT_MAX,
  OFFER_PERCENT_MIN,
  OFFER_TAKA_MAX,
} from '@lytronix/validators/common';
import { currentLanguage } from '../i18n';
import { dhaka, latinDigits, taka } from '../hub/rules';
import { hw, type HubWordKey } from '../hub/words';
import type {
  OfferCut,
  OfferCutKind,
  OfferItem,
  OfferPick,
  OfferState,
  OfferSummary,
} from './model';
import { ow } from './words';

export { OFFER_NAME_MAX_LENGTH };

/** D-26's filter: every offer, or one state's. */
export type StateFilter = OfferState | 'all';

/** The `.st` chip's tone for each state, as the sketch draws them: running green, not started amber, ended grey. */
export const STATE_TONE: Record<OfferState, 'd' | 'p' | 'x'> = {
  running: 'd',
  waiting: 'p',
  ended: 'x',
};

/** How much off, as the web's line says it: "20% ছাড়", "৳500 ছাড়". */
export function cutText(cut: OfferCut): string {
  if (cut.kind === 'free_delivery') return ow('qdFree');
  return cut.kind === 'percent'
    ? ow('percentOff', { n: cut.amount })
    : ow('takaOff', { amount: taka(cut.amount) });
}

/** "14টি প্রোডাক্ট" ("1 product" in English). */
export function productsText(n: number): string {
  return ow(n === 1 ? 'productsOne' : 'productsN', { n });
}

const EN_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/**
 * A day as the web's offers write it (formatShortDay), in Dhaka: "15 নভেম্বর", the month's own name with Latin digits;
 * "15 Nov" in English.
 */
export function offerDay(iso: string): string {
  const { d, m } = dhaka(new Date(iso));
  return currentLanguage() === 'bn'
    ? `${String(d)} ${hw(`month_${String(m)}` as HubWordKey)}`
    : `${String(d)} ${EN_MONTHS[m - 1] ?? ''}`;
}

/**
 * D-26's line under an offer's name, the web's `useOfferWords().line`: how much off, how many products, and the day it
 * started (running) or ended (ended); an offer not started says no day.
 */
export function offerLine(
  offer: Pick<
    OfferSummary,
    | 'cut'
    | 'products'
    | 'state'
    | 'startedAt'
    | 'endedAt'
    | 'startsAt'
    | 'endsAt'
    | 'inSaleList'
    | 'wholeShop'
    | 'minOrder'
  >,
): string {
  const language = currentLanguage();
  return [
    cutText(offer.cut),
    // QD-08 (OD-9): a free delivery offer on every product says so in place of a count.
    offer.wholeShop === true ? ow('qdEvery') : productsText(offer.products),
    offer.state === 'ended' && offer.endedAt
      ? ow('endedOn', { date: offerDay(offer.endedAt) })
      : offer.state === 'running' && offer.endsAt
        ? // OD-13: a running offer with an end says until when.
          ow('qdUntil', { when: offerTimeText(offer.endsAt, language) })
        : offer.state === 'running' && offer.startedAt
          ? ow('since', { date: offerDay(offer.startedAt) })
          : offer.state === 'waiting' && offer.startsAt
            ? ow('qdFrom', { when: offerTimeText(offer.startsAt, language) })
            : null,
    // OD-8: a free delivery offer's least order.
    offer.minOrder ? ow('qdOver', { amount: taka(offer.minOrder) }) : null,
    // OD-6: one kept off the shop's অফার page says so.
    offer.inSaleList === false ? ow('qdOffPage') : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

const STATE_RANK: Record<OfferState, number> = { running: 0, waiting: 1, ended: 2 };

/** The moment an offer is sorted by within its state: when it started, was made, or ended. */
function stampOf(offer: OfferSummary): number {
  const iso =
    offer.state === 'running'
      ? (offer.startedAt ?? offer.createdAt)
      : offer.state === 'ended'
        ? (offer.endedAt ?? offer.createdAt)
        : offer.createdAt;
  return new Date(iso).getTime();
}

/**
 * D-26's order (চলছে, শুরু হয়নি, শেষ): the running offers first, newest started first; then those not started, newest
 * made first; then the ended ones, the latest to end first.
 */
export function orderOffers(offers: readonly OfferSummary[]): OfferSummary[] {
  return [...offers].sort(
    (a, b) => STATE_RANK[a.state] - STATE_RANK[b.state] || stampOf(b) - stampOf(a),
  );
}

/** D-26's search and filter: the offers of one state (or all), their names holding what was typed. */
export function filterOffers(
  offers: readonly OfferSummary[],
  state: StateFilter,
  search: string,
): OfferSummary[] {
  const typed = search.trim().toLocaleLowerCase();
  return offers.filter(
    (offer) =>
      (state === 'all' || offer.state === state) &&
      (typed === '' || offer.name.toLocaleLowerCase().includes(typed)),
  );
}

/** The amount typed, as the request sends it: a whole number above 0, else 0. */
export function cutAmount(typed: string): number {
  const value = Number(latinDigits(typed).trim());
  return Number.isInteger(value) && value > 0 ? value : 0;
}

/** OF-2, OF-18: what's wrong with the cut: nothing typed, or out of range (a percent 1–90, whole taka from 1). */
export function cutProblem(cut: OfferCut): 'empty' | 'range' | null {
  // OD-7: a free delivery offer has no amount to check.
  if (cut.kind === 'free_delivery') return null;
  if (cut.amount <= 0) return 'empty';
  if (cut.kind === 'percent')
    return cut.amount >= OFFER_PERCENT_MIN && cut.amount <= OFFER_PERCENT_MAX ? null : 'range';
  return cut.amount <= OFFER_TAKA_MAX ? null : 'range';
}

/** D-27's amount box as drawn: "20%" for a percent, the digits for taka. */
export function shownAmount(amount: string, kind: OfferCutKind): string {
  return kind === 'percent' && amount !== '' ? `${amount}%` : amount;
}

/**
 * What the amount box now holds, as digits, from the text it was changed to. A percent box shows its "%", so a
 * backspace that took the "%" away takes the last digit instead; a percent keeps two digits (90 at most), taka eight.
 */
export function typedAmount(before: string, text: string, kind: OfferCutKind): string {
  const digits = latinDigits(text).replace(/\D/g, '');
  if (
    kind === 'percent' &&
    before !== '' &&
    !text.endsWith('%') &&
    text.length < shownAmount(before, kind).length &&
    digits === before
  )
    return before.slice(0, -1);
  return digits.slice(0, kind === 'percent' ? 2 : 8);
}

/** OF-9: the product is picked whole. */
export function isWhole(picks: readonly OfferPick[], productId: string): boolean {
  return picks.some((pick) => pick.productId === productId && pick.designId === null);
}

/** OF-9: how many of a product's designs are picked one by one. */
export function designsPicked(picks: readonly OfferPick[], productId: string): number {
  return picks.filter((pick) => pick.productId === productId && pick.designId !== null).length;
}

/**
 * Ticking a product in the picker: whole when nothing of it was picked; anything of it picked (whole or some designs,
 * as the web left them), it leaves (the web's toggleProduct).
 */
export function toggleProduct(picks: readonly OfferPick[], productId: string): OfferPick[] {
  const had = picks.some((pick) => pick.productId === productId);
  return had
    ? picks.filter((pick) => pick.productId !== productId)
    : [...picks, { productId, designId: null }];
}

/** How many products the picks touch: "14টি প্রোডাক্ট" (a product's designs count once). */
export function productCount(picks: readonly OfferPick[]): number {
  return new Set(picks.map((pick) => pick.productId)).size;
}

/** An offer's picks as the requests send them. */
export function picksOf(items: readonly Pick<OfferItem, 'productId' | 'designId'>[]): OfferPick[] {
  return items.map((item) => ({ productId: item.productId, designId: item.designId }));
}

/** D-27's draft: its name, how much off, and what it holds. */
export interface OfferDraft {
  name: string;
  kind: OfferCutKind;
  amount: string;
  picks: OfferPick[];
  /** QD-09..QD-11: when it runs (ISO, null for none), the অফার page switch, free delivery's least order and reach. */
  startsAt?: string | null;
  endsAt?: string | null;
  inSaleList?: boolean;
  minOrder?: string;
  wholeShop?: boolean;
}

/** The cut the draft says. */
export function cutOf(draft: Pick<OfferDraft, 'kind' | 'amount'>): OfferCut {
  return { kind: draft.kind, amount: draft.kind === 'free_delivery' ? 0 : cutAmount(draft.amount) };
}

/** OD-4: an end after the start, and not past. */
export function endProblem(draft: Pick<OfferDraft, 'startsAt' | 'endsAt'>, now: Date): boolean {
  if (!draft.endsAt) return false;
  const end = Date.parse(draft.endsAt);
  return end <= now.getTime() || (draft.startsAt ? end <= Date.parse(draft.startsAt) : false);
}

/** Saving needs a name, a cut in range and at least one product. */
export function draftReady(draft: OfferDraft): boolean {
  return (
    draft.name.trim() !== '' &&
    draft.name.trim().length <= OFFER_NAME_MAX_LENGTH &&
    cutProblem(cutOf(draft)) === null &&
    (draft.picks.length > 0 || (draft.kind === 'free_delivery' && draft.wholeShop === true)) &&
    !endProblem(draft, new Date())
  );
}

/** PATCH /offers/:id (OF-15): its name, its cut and its products, live at once while it runs. */
export function updateBody(draft: OfferDraft, started = false): OfferBody {
  const free = draft.kind === 'free_delivery';
  const every = free && draft.wholeShop === true;
  return {
    name: draft.name.trim(),
    cut: free ? { kind: 'free_delivery' } : cutOf(draft),
    items: every ? [] : draft.picks,
    // OD-12: a start can't move once the offer runs.
    ...(started || draft.startsAt === undefined ? {} : { startsAt: draft.startsAt }),
    ...(draft.endsAt === undefined ? {} : { endsAt: draft.endsAt }),
    ...(draft.inSaleList === undefined ? {} : { inSaleList: draft.inSaleList }),
    ...(free
      ? {
          minOrder: draft.minOrder ? Number(latinDigits(draft.minOrder)) : null,
          wholeShop: draft.wholeShop === true,
        }
      : {}),
  };
}

/** What a save sends: the web's fields, the cut without an amount for free delivery (OD-7). */
export interface OfferBody {
  name: string;
  cut: OfferCut | { kind: 'free_delivery' };
  items: OfferPick[];
  startsAt?: string | null;
  endsAt?: string | null;
  inSaleList?: boolean;
  minOrder?: number | null;
  wholeShop?: boolean;
}

/** POST /offers (OF-1, OF-14): a new offer, started at once or kept for later. */
export function createBody(draft: OfferDraft, start: boolean): OfferBody & { start: boolean } {
  return { ...updateBody(draft), start };
}

/**
 * OF-16, OF-18: what stops the start, from the preview's items: the products the cut takes below ৳1, and those another
 * offer holds, each named once.
 */
export function blockersOf(items: readonly OfferItem[]): { low: string[]; held: string[] } {
  const names = (list: readonly OfferItem[]): string[] => [
    ...new Set(list.map((item) => item.name)),
  ];
  return {
    low: names(items.filter((item) => item.belowOne)),
    held: names(items.filter((item) => item.heldBy !== null)),
  };
}

/**
 * D-27's foot, by the offer's state; a new offer (null) starts now or later. With a start time set (QD-09) it is only
 * saved: it starts by itself.
 */
export type FootAction = 'startLater' | 'start' | 'save' | 'saveOffer' | 'runAgain';

export function footOf(state: OfferState | null, scheduled = false): FootAction[] {
  if (scheduled && (state === null || state === 'waiting')) return ['saveOffer'];
  switch (state) {
    case null:
      return ['startLater', 'start'];
    case 'waiting':
      return ['save', 'start'];
    case 'running':
      return ['save'];
    case 'ended':
      return ['runAgain'];
  }
}

/** ⋮ on an offer: its link once it has run, end while it runs, delete when it doesn't (the web's offer page). */
export function menuOf(
  state: OfferState,
  manage: boolean,
): { link: boolean; end: boolean; remove: boolean } {
  return {
    link: state !== 'waiting',
    end: manage && state === 'running',
    remove: manage && state !== 'running',
  };
}

/** OF-21: the offer's page in the shop, on its own domain when it has one. */
export function offerLink(host: string, slug: string): string {
  return `https://${host}/offers/${slug}`;
}

/** QD-10: a "23:59" time as the seller reads it, on a 12-hour clock ("রাত 11:59", "11:59 pm"). */
export function timeText(time: string, en: boolean): string {
  const [hour = 0, minute = 0] = time.split(':').map(Number);
  const clock = `${String(hour % 12 === 0 ? 12 : hour % 12)}:${String(minute).padStart(2, '0')}`;
  if (en) return `${clock} ${hour < 12 ? 'am' : 'pm'}`;
  return `${banglaPartOfDay(hour)} ${clock}`;
}
