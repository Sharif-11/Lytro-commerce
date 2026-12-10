import { dayMonth } from '../billing/rules';
import { dhaka, taka } from '../hub/rules';
import type { Tone } from '../hub/rules';
import type {
  ListenerPhone,
  ListenerPhones,
  PaymentFilter,
  PaymentListStatus,
  PaymentMethod,
  PaymentRejectReason,
  PhoneReceipt,
  ShopPayment,
  ShopPaymentMethod,
} from './model';
import { hwOf } from '../hub/words';
import { yw, type PaymentWordKey } from './words';

/**
 * The payments' tabs in the web's order (apps/dashboard/src/views/payments: what waits first, then the phone's
 * receipts, then every payment by status, the couriers' payouts last), less the web's "সব" (the sketch draws none):
 * C-28, C-69, C-73 and C-75.
 */
export const PAYMENT_TABS = [
  'verify',
  'verified',
  'rejected',
  'refunded',
  'voided',
  'receipts',
  'payouts',
] as const;
export type PaymentTab = (typeof PAYMENT_TABS)[number];

const TAB_STATUS: Partial<Record<PaymentTab, PaymentListStatus>> = {
  verify: 'to_verify',
  verified: 'verified',
  rejected: 'rejected',
  refunded: 'refunded',
  voided: 'voided',
};

const TAB_WORD: Record<PaymentTab, PaymentWordKey> = {
  verify: 'toVerify',
  verified: 'verified',
  rejected: 'rejected',
  refunded: 'refunded',
  voided: 'voided',
  receipts: 'receipts',
  payouts: 'payouts',
};

export const tabWord = (tab: PaymentTab): string => yw(TAB_WORD[tab]);

/** The list status a tab asks GET /payments for; null for the receipts and the payouts. */
export function statusOfTab(tab: PaymentTab): PaymentListStatus | null {
  return TAB_STATUS[tab] ?? null;
}

/** The tabs a person sees: the phone's receipts only for whoever may verify (PAY-14), as on the web. */
export function tabsFor(mayVerify: boolean): PaymentTab[] {
  return PAYMENT_TABS.filter((tab) => tab !== 'receipts' || mayVerify);
}

/** A tab asked for by a link (`/payments?tab=receipts`), or the first; the receipts fall back for who can't see them. */
export function tabOf(asked: string | null | undefined, mayVerify: boolean): PaymentTab {
  const known = PAYMENT_TABS.find((tab) => tab === asked);
  if (!known || (known === 'receipts' && !mayVerify)) return 'verify';
  return known;
}

/** Whether a tab takes the filter (C-70): the payments by status, not the receipts or the payouts (as the web). */
export const filters = (tab: PaymentTab): boolean => tab !== 'receipts' && tab !== 'payouts';

/** The ways money comes, in the order the filter lists them (the web's METHODS). */
export const FILTER_METHODS: readonly PaymentMethod[] = [
  'bkash',
  'nagad',
  'rocket',
  'upay',
  'bank',
  'cash',
  'cash_on_delivery',
];

/** GET /payments' query for a filter: only what is set. */
export function filterParams(filter: PaymentFilter): URLSearchParams {
  const params = new URLSearchParams();
  if (filter.status) params.set('status', filter.status);
  if (filter.method) params.set('method', filter.method);
  if (filter.dateFrom) params.set('dateFrom', filter.dateFrom);
  if (filter.dateTo) params.set('dateTo', filter.dateTo);
  if (filter.q) params.set('q', filter.q);
  return params;
}

/** Whether a filter holds a way or a date (the tune icon shows it on). */
export const filtered = (filter: PaymentFilter): boolean =>
  Boolean(filter.method ?? filter.dateFrom ?? filter.dateTo);

/** A way's name: bKash, Nagad, ব্যাংক, ক্যাশ… (the orders locale's). */
export function methodName(method: string | null): string {
  return method === null ? '' : hwOf('m_', method);
}

/** A status's word and the sketch's `.st` tone: a test payment says so before anything else (VER-11). */
export function statusOf(payment: Pick<ShopPayment, 'status' | 'test'>): {
  word: string;
  tone: Tone;
} {
  if (payment.test) return { word: yw('test'), tone: 'x' };
  switch (payment.status) {
    case 'to_verify':
      return { word: yw('toVerify'), tone: 'p' };
    case 'verified':
      return { word: yw('verified'), tone: 'd' };
    case 'rejected':
      return { word: yw('rejected'), tone: 'x' };
    case 'refunded':
      return { word: yw('refunded'), tone: 'x' };
    case 'voided':
      return { word: yw('voided'), tone: 'x' };
  }
}

/** A receipt's chip: matched, no order, or needs a look. */
export function receiptStatusOf(status: PhoneReceipt['status']): { word: string; tone: Tone } {
  if (status === 'matched') return { word: yw('rMatched'), tone: 'd' };
  if (status === 'unmatched') return { word: yw('rUnmatched'), tone: 'p' };
  return { word: yw('needsReview'), tone: 'p' };
}

/** "#261203-0003", as every payment names its order. */
export const orderRef = (orderNumber: string): string => `#${orderNumber}`;

/**
 * C-28b's card line, "মারিয়া আহমেদ · অর্ডার #261203-0003": the order's customer as GET /payments names them (the
 * seller app's polish), or the order alone when it names none or the customer was erased.
 */
export function whoOf(payment: Pick<ShopPayment, 'order'>): string {
  const ref = yw('orderNo', { order: orderRef(payment.order.orderNumber) });
  return payment.order.customerName ? `${payment.order.customerName} · ${ref}` : ref;
}

export interface ReviewLine {
  tone: 'warn' | 'calm';
  text: string;
}

/**
 * Why a payment waits for staff, in one line (the web's reviewLineOf, VER-02…VER-05, WAL-21): what the phone's SMS said
 * against what was asked. With no receipt behind it, a bKash payment a paired phone can read says none has come.
 */
export function reviewLineOf(payment: ShopPayment, phonesPaired: boolean): ReviewLine | null {
  const { receipt } = payment;
  const warn = (text: string): ReviewLine => ({ tone: 'warn', text });
  switch (payment.reviewReason) {
    case 'amount':
      return warn(
        yw('misAmount', { asked: taka(payment.amount), sms: taka(receipt?.amount ?? '0') }),
      );
    case 'sender': {
      const from = receipt?.senderNumber ?? '';
      return warn(
        payment.senderNumber
          ? yw('misSender', { typed: payment.senderNumber, sms: from })
          : yw('misSenderSms', { sms: from }),
      );
    }
    case 'wallet':
      return warn(yw('misWallet'));
    case 'old_receipt':
      return warn(yw('misOld'));
    case 'low_balance':
      return warn(yw('misBalance'));
    case 'order_closed':
      return warn(yw('misClosed'));
    case 'transaction_id_used':
      return warn(yw('misUsed'));
    case 'by_hand':
      return { tone: 'calm', text: yw('byHand', { sms: taka(receipt?.amount ?? payment.amount) }) };
    case 'request_closed':
      return null;
    case null:
      break;
  }
  return phonesPaired && receipt === null && payment.method === 'bkash'
    ? { tone: 'calm', text: yw('noSms') }
    : null;
}

export function sourceWord(source: ShopPayment['source']): string {
  if (source === 'checkout') return yw('fromCheckout');
  if (source === 'staff_link') return yw('fromLink');
  return yw('fromStaff');
}

export function levelWord(level: NonNullable<ShopPayment['verificationLevel']>): string {
  return yw(level === 'manual' ? 'howHand' : level === 'listener' ? 'howPhone' : 'howGateway');
}

export function rejectWord(reason: PaymentRejectReason): string {
  return yw(
    reason === 'no_payment_found'
      ? 'whyNone'
      : reason === 'transaction_id_used'
        ? 'whyUsed'
        : 'whyOther',
  );
}

/** The reasons staff choose from (PAY-14), in the sheet's order. */
export const REJECT_REASONS: readonly PaymentRejectReason[] = [
  'no_payment_found',
  'transaction_id_used',
  'other',
];

/** A rejection can go: any reason but "অন্য কারণ", which needs a note the shopper reads. */
export function rejectReady(reason: PaymentRejectReason, note: string): boolean {
  return reason !== 'other' || note.trim().length > 0;
}

/** What approving starts with: what the SMS says arrived, else what was asked, as a field shows it (`450`). */
export function arrivedAtFirst(payment: Pick<ShopPayment, 'amount' | 'receipt'>): string {
  return String(Number(payment.receipt?.amount ?? payment.amount));
}

/** The approve sheet's figures from what is typed: the amount to send, and what stays due (above nothing). */
export function approveFigures(
  payment: Pick<ShopPayment, 'amount' | 'receipt'>,
  typed: string,
): { amount: number | null; leftDue: number; differs: boolean } {
  const clean = typed.trim();
  const value = /^\d+(\.\d{1,2})?$/.test(clean) ? Number(clean) : null;
  const sms = payment.receipt?.amount ?? null;
  return {
    amount: value !== null && value > 0 ? value : null,
    leftDue: value !== null && value > 0 ? Math.max(0, Number(payment.amount) - value) : 0,
    differs: sms !== null && Number(sms) !== Number(payment.amount),
  };
}

const MINUTE_MS = 60_000;

/** When a phone last showed itself: its last report, or its pairing before the first one. */
export const lastSeenOf = (phone: ListenerPhone): string => phone.lastSeenAt ?? phone.pairedAt;

export type PhoneHealth =
  { kind: 'none' } | { kind: 'online'; minutes: number } | { kind: 'offline'; since: string };

/** How the shop's phones stand (LSN-03, VER-07): any online is enough, and the most recent is the one reported. */
export function phoneHealth(view: ListenerPhones, now: Date): PhoneHealth {
  const active = view.devices.filter((phone) => phone.status === 'active');
  if (active.length === 0) return { kind: 'none' };
  const newest = active
    .map(lastSeenOf)
    .reduce((latest, each) => (new Date(each) > new Date(latest) ? each : latest));
  return active.some((phone) => phone.online)
    ? {
        kind: 'online',
        minutes: Math.max(1, Math.round((now.getTime() - new Date(newest).getTime()) / MINUTE_MS)),
      }
    : { kind: 'offline', since: newest };
}

/** A span of time in words (the web's spanWords): minutes, hours, or days past 48 hours. */
export function spanWords(sinceIso: string, now: Date): string {
  const minutes = Math.max(
    1,
    Math.round((now.getTime() - new Date(sinceIso).getTime()) / MINUTE_MS),
  );
  if (minutes < 60) return yw('minutes', { count: minutes });
  const hours = Math.round(minutes / 60);
  if (hours < 48) return yw('hours', { count: hours });
  return yw('days', { count: Math.round(hours / 24) });
}

/** Whether the phones' line is worth saying: some wallet listens (or the methods aren't known yet). */
export function someWalletListens(methods: readonly ShopPaymentMethod[] | null): boolean {
  return methods === null || methods.some((row) => row.enabled && row.way === 'listener');
}

/** A Dhaka day's key (YYYY-MM-DD) for a moment. */
function dayKey(iso: string): string {
  const { y, m, d } = dhaka(new Date(iso));
  return `${String(y)}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** "2 ডিসেম্বর": a day as a payout's line and page write it (billing's dayMonth, in Dhaka). */
export const dayInWords = (iso: string): string => dayMonth(iso);

/** A day's heading over the list's rows: আজ, গতকাল, or the date. */
export function dayHeading(iso: string, now: Date): string {
  const key = dayKey(iso);
  if (key === dayKey(now.toISOString())) return yw('today');
  if (key === dayKey(new Date(now.getTime() - 24 * 60 * MINUTE_MS).toISOString()))
    return yw('yesterday');
  return dayInWords(iso);
}

/** Rows grouped by their Dhaka day, newest day first, in the order they came. */
export function groupByDay<T>(
  rows: readonly T[],
  at: (row: T) => string,
): { key: string; iso: string; rows: T[] }[] {
  const groups: { key: string; iso: string; rows: T[] }[] = [];
  for (const row of rows) {
    const iso = at(row);
    const key = dayKey(iso);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.rows.push(row);
    else groups.push({ key, iso, rows: [row] });
  }
  return groups;
}

/** "আজ 10:31": when, as the sheets and pages write it. */
export function momentWords(iso: string, now: Date): string {
  const { hh, mm } = dhaka(new Date(iso));
  return `${dayHeading(iso, now)} ${String(hh)}:${String(mm).padStart(2, '0')}`;
}

/** The courier's own name for a payout ("Steadfast"). */
export function courierName(key: string): string {
  return hwOf('courier_', key);
}

/** A payout's row line (the web's crPayoutLine). */
export function payoutLine(payout: {
  paidAt: string;
  method: string | null;
  parcels: number;
  ours: number;
}): string {
  return yw('payoutLine', {
    d: dayInWords(payout.paidAt),
    m: payout.method ?? '–',
    p: payout.parcels,
    o: payout.ours,
  });
}
