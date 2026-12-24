import { ApiClientError } from '@lytronix/api-client';
import { creditsOf, creditsText, termCreditOf } from '@lytronix/validators/common';
import { currentLanguage } from '../i18n';
import { dhaka, taka } from '../hub/rules';
import type {
  Balance,
  BillingPayment,
  LapseStages,
  LedgerEntry,
  PayMethod,
  PayView,
  Plan,
  PlanPriceOption,
} from './model';
import { bw, bwOf, type BillingWordKey } from './words';
import { ow } from '../over-quota/words';

const DAY = 24 * 60 * 60 * 1000;

/** PREPAID-PLAN CR-3: "5,000 ক্রেডিট" (the validators' one rule, Latin digits, thousands commas). */
export function credits(amount: string | number): string {
  return creditsText(amount, currentLanguage());
}

/** A ledger row's amount as the sketch writes it: the sign (−, +) and the credits, no word ("−2,775", "+5,000"). */
export function signedFigure(amount: string | number): string {
  const value = creditsOf(amount);
  const figure = Math.abs(value).toLocaleString('en-US');
  return value < 0 ? `−${figure}` : value > 0 ? `+${figure}` : figure;
}

/**
 * PREPAID-PLAN A2, G-08: only top-up credits pay for a plan, never the credits a plan gave (`prepaid`). Taka, or null while
 * the balance is unknown or frozen (a read-only shop's credits can't move).
 */
export function planPayable(balance: Balance | null): number | null {
  if (balance === null || balance.frozen) return null;
  const left = Number(balance.amount) - Number(balance.prepaid ?? 0);
  return Math.max(0, Math.round(left * 100) / 100);
}

/**
 * How a plan can be paid in the app. A plan that gives credits (Basic: a platform fee is set) is paid by wallet only, as
 * PREPAID-PLAN PP-10 and G-06 draw it; any other plan also from top-up credits when they cover it.
 */
export function planPayOptions(
  plan: Pick<Plan, 'platformFee'> | null,
  amount: number,
  balance: Balance | null,
): { credits: boolean; enough: boolean; payable: number | null } {
  const givesCredits = plan?.platformFee !== null && plan?.platformFee !== undefined;
  const payable = planPayable(balance);
  return {
    credits: !givesCredits,
    enough: !givesCredits && payable !== null && payable >= amount,
    payable,
  };
}

/** G-06, G-07: what a plan's term gives back as credits (taka; '0.00' for a plan without a fee). */
export function termCredit(
  plan: Pick<Plan, 'platformFee'> | null,
  monthlyPrice: string | null,
  months: number,
  termPrice: string,
): string {
  return termCreditOf({
    platformFee: plan?.platformFee ?? null,
    monthlyPrice,
    months,
    termPrice,
  });
}

/**
 * PL-02's "প্রতি মাসে পাবেন": what the shop's own plan gives back each month (the 1-month price less Lytro's fee), in
 * taka, or null for a plan without credits or while it isn't known. The shop's plan is the one its prices offer to renew.
 */
export function monthlyCreditOf(
  plans: readonly Pick<Plan, 'id' | 'platformFee'>[],
  monthPrices: readonly Pick<PlanPriceOption, 'planId' | 'move' | 'price'>[],
): string | null {
  const own = monthPrices.find((option) => option.move === 'renewal');
  const plan = own ? plans.find((each) => each.id === own.planId) : undefined;
  if (!own || !plan) return null;
  const credit = termCredit(plan, own.price, 1, own.price);
  return creditsOf(credit) > 0 ? credit : null;
}

/** BIL-09: the new amount when the server refused the one the seller saw (AmountChanged), else null. */
export function changedAmount(error: unknown): string | null {
  if (!(error instanceof ApiClientError) || error.code !== 'conflict') return null;
  const amount = error.details['amount'];
  return typeof amount === 'string' ? amount : null;
}

/** BAL-04, G-04: the sketch's ৳10, 20, 50 and 100, kept to what the platform takes now. */
export function topUpPresets(min: number, max: number): number[] {
  return [10, 20, 50, 100].filter((amount) => amount >= min && amount <= max);
}

/** Days left until a moment, as the web counts them (`daysUntil`): whole days, rounded up, never below 0. */
export function daysUntil(iso: string | null, now: Date): number {
  if (iso === null) return 0;
  return Math.max(0, Math.ceil((new Date(iso).getTime() - now.getTime()) / DAY));
}

/** The plan pill on Home (C-11, C-11b; the owner 2026-12-12): its colour, and what it says. */
export type PlanPillKind = 'trial' | 'ended' | 'basic' | 'starter' | 'growth' | 'pro' | 'other';
export interface PlanPill {
  kind: PlanPillKind;
  /** The plan's own name, as the console names it; what a paid plan's pill says. */
  name: string;
  /** The trial's days left (`daysUntil`); 0 when it ends today. */
  days: number;
}

/** Basic, Starter, Growth and Pro have their own colours, found by the plan's name (the console's, either language). */
const PILL_BY_NAME: Record<string, PlanPillKind> = {
  basic: 'basic',
  বেসিক: 'basic',
  starter: 'starter',
  স্টার্টার: 'starter',
  growth: 'growth',
  গ্রোথ: 'growth',
  pro: 'pro',
  প্রো: 'pro',
};

/**
 * Which pill Home shows, or none while the shop isn't known. A trial counts its days (0 on its last calendar day); a
 * lapsed shop (grace, read only, locked) shows "expired" whatever its plan; any other plan (Pilot, Lytronix, a new one)
 * takes the plain look with its own name.
 */
export function planPillOf(
  tenant: { state: string; planName?: string | null; periodEnd: string | null } | null,
  now: Date,
): PlanPill | null {
  if (tenant === null) return null;
  const name = (tenant.planName ?? '').trim();
  if (tenant.state === 'grace' || tenant.state === 'read_only' || tenant.state === 'locked')
    return { kind: 'ended', name, days: 0 };
  if (tenant.state === 'trial') {
    const end = tenant.periodEnd === null ? null : new Date(tenant.periodEnd);
    const today = end !== null && end.toDateString() === now.toDateString();
    return { kind: 'trial', name, days: today ? 0 : daysUntil(tenant.periodEnd, now) };
  }
  if (name === '') return null;
  return { kind: PILL_BY_NAME[name.toLowerCase()] ?? 'other', name, days: 0 };
}

const MONTHS_BN = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];
const MONTHS_BN_SHORT = [
  'জানু.',
  'ফেব্রু.',
  'মার্চ',
  'এপ্রি.',
  'মে',
  'জুন',
  'জুলাই',
  'আগ.',
  'সেপ্টে.',
  'অক্টো.',
  'নভে.',
  'ডিসে.',
];
const MONTHS_EN = [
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
];

/** "24 ডিসেম্বর" / "24 Dec", in Dhaka. */
export function dayMonth(iso: string): string {
  const at = dhaka(new Date(iso));
  const month = currentLanguage() === 'bn' ? MONTHS_BN[at.m - 1] : MONTHS_EN[at.m - 1];
  return `${String(at.d)} ${month ?? ''}`;
}

/** The month's own name, for a plan payment's row ("ডিসেম্বর"). */
export function monthName(iso: string): string {
  const at = dhaka(new Date(iso));
  return (currentLanguage() === 'bn' ? MONTHS_BN[at.m - 1] : MONTHS_EN[at.m - 1]) ?? '';
}

function hhmm(at: { hh: number; mm: number }): string {
  return `${String(at.hh).padStart(2, '0')}:${String(at.mm).padStart(2, '0')}`;
}

/** A ledger or billing row's time as the sketch writes it: "আজ 10:42", "21 ডিসে. 12:01". */
export function rowTime(iso: string, now: Date): string {
  const at = dhaka(new Date(iso));
  const today = dhaka(now);
  const yesterday = dhaka(new Date(now.getTime() - DAY));
  const same = (a: typeof at, b: typeof at): boolean => a.y === b.y && a.m === b.m && a.d === b.d;
  if (same(at, today)) return `${bw('today')} ${hhmm(at)}`;
  if (same(at, yesterday)) return `${bw('yesterday')} ${hhmm(at)}`;
  const month = currentLanguage() === 'bn' ? MONTHS_BN_SHORT[at.m - 1] : MONTHS_EN[at.m - 1];
  return `${String(at.d)} ${month ?? ''} ${hhmm(at)}`;
}

/**
 * The possessive of a name or a date in Bangla, as the sketch writes it: "বেসিকের", "6 জানুয়ারির", "Starter-এর". In
 * English the name stays as it is (the English line carries its own words).
 */
export function genitive(text: string): string {
  if (currentLanguage() !== 'bn') return text;
  const last = text.slice(-1);
  if (/[a-zA-Z0-9]/.test(last)) return `${text}-এর`;
  if (last === 'ই') return `${text}য়ের`;
  if (/[\u09BE-\u09CC]/.test(last)) return `${text}র`;
  return `${text}ের`;
}

/** The wallets' names as the web writes them (lib/wallet-marks): the marks carry bKash's and Nagad's own. */
export function walletName(method: string | null): string {
  switch (method) {
    case 'bkash':
      return 'bKash';
    case 'nagad':
      return 'Nagad';
    case 'rocket':
      return 'Rocket';
    case 'upay':
      return 'Upay';
    case 'bank':
      return bw('bank');
    case 'balance':
      return bw('fromCreditsShort');
    default:
      return method ?? '';
  }
}

/** "bKash বা Nagad" / "bKash or Nagad": the wallets Lytro takes, joined as the web's disjunction does. */
export function walletsOr(methods: readonly string[]): string {
  const names = methods.map(walletName);
  if (names.length <= 1) return names[0] ?? '';
  const or = currentLanguage() === 'bn' ? 'বা' : 'or';
  return `${names.slice(0, -1).join(', ')} ${or} ${names[names.length - 1] ?? ''}`;
}

// ---- Billing's rows (BIL-19) ----

/** "Starter · ১ মাস", "ক্রেডিট টপ-আপ", "অ্যাড-অন · একটা সিট", as the web names a payment (payment-words). */
export function paymentName(payment: BillingPayment): string {
  const bn = currentLanguage() === 'bn';
  const term = payment.billingTerm
    ? bn
      ? payment.billingTerm.labelBn
      : payment.billingTerm.labelEn
    : '';
  const plan = payment.planName ?? '';
  switch (payment.kind) {
    case 'top_up':
      return bw('nameTopUp');
    case 'addon': {
      const first = payment.addons[0];
      return bw('nameAddon', { name: first ? (bn ? first.labelBn : first.labelEn) : '' });
    }
    case 'upgrade':
      return bw('nameUpgrade', { plan });
    case 'renewal':
      return bw('nameRenewal', { plan, term });
    case 'purchase':
      return bw('nameFirst', { plan, term });
  }
}

export type ChipTone = 'p' | 'c' | 'd' | 'x' | 'r';

/** A payment's chip: the web's word for its state, trust first's for a trusted one, in the sketch's tones. */
export function paymentChip(payment: Pick<BillingPayment, 'state' | 'trustedAt'>): {
  label: string;
  tone: ChipTone;
} {
  const trusted = payment.trustedAt !== null && payment.trustedAt !== undefined;
  switch (payment.state) {
    case 'awaiting':
      return { label: bw('st.awaiting'), tone: 'x' };
    case 'checking':
      return { label: bw(trusted ? 'st.trusted' : 'st.checking'), tone: 'p' };
    case 'paid':
      return { label: bw('st.paid'), tone: 'd' };
    case 'rejected':
      return { label: bw(trusted ? 'st.trustedBack' : 'st.rejected'), tone: 'r' };
    case 'reversed':
      return { label: bw('st.reversed'), tone: 'r' };
    case 'expired':
      return { label: bw('st.expired'), tone: 'x' };
    case 'cancelled':
      return { label: bw('st.cancelled'), tone: 'x' };
  }
}

/** INV-000214, as the web numbers an invoice. */
export function invoiceNo(number: number): string {
  return `INV-${String(number).padStart(6, '0')}`;
}

/** A row's second line: the wallet and its TrxID or invoice, or "from credits", then when (G-09's "Nagad · TrxID … · আজ"). */
export function paymentLine(payment: BillingPayment, now: Date): string {
  const parts: string[] = [];
  if (payment.method === 'balance') parts.push(bw('fromCreditsShort'));
  else if (payment.method !== null) parts.push(walletName(payment.method));
  if (payment.state === 'paid' && payment.invoice)
    parts.push(bw('invoiceLine', { no: invoiceNo(payment.invoice.number) }));
  else if (payment.transactionId) parts.push(bw('trx', { trx: payment.transactionId }));
  else if (payment.method !== 'balance') parts.push(bw('noTrx'));
  if (!(payment.state === 'paid' && payment.invoice))
    parts.push(rowTime(payment.submittedAt ?? payment.quotedAt, now).replace(/ \d\d:\d\d$/, ''));
  return parts.join(' · ');
}

/** The newest plan, upgrade or add-on payment that is being checked or was rejected: the one Billing's notes speak of. */
export function planNotice(payments: readonly BillingPayment[]): BillingPayment | null {
  const newest = payments.find((payment) => !payment.earlierShop && payment.kind !== 'top_up');
  if (!newest) return null;
  return newest.state === 'checking' || newest.state === 'rejected' ? newest : null;
}

/** The newest top-up: its being checked or rejected is the wallet's line (G-01). */
export function topUpNotice(payments: readonly BillingPayment[]): BillingPayment | null {
  const newest = payments.find((payment) => !payment.earlierShop && payment.kind === 'top_up');
  if (!newest) return null;
  return newest.state === 'checking' || newest.state === 'rejected' ? newest : null;
}

// ---- The wallet's history (G-01, G-02) ----

/** G-02: the end of grace cancelled the plan's prepaid credits (one adjustment, `prepaid_cancelled`). */
export function isPrepaidCancel(entry: LedgerEntry): boolean {
  const reference = entry.reference as { kind?: unknown } | null;
  return entry.type === 'adjustment' && reference?.kind === 'prepaid_cancelled';
}

/** A history row: its title, its second line and its amount (G-01's rows, the web's words). */
export function ledgerRow(
  entry: LedgerEntry,
  payments: readonly BillingPayment[],
  now: Date,
): { title: string; sub: string; amount: string; plus: boolean } {
  const reference = (entry.reference ?? {}) as {
    kind?: unknown;
    planPaymentId?: unknown;
    orderNumber?: unknown;
    key?: unknown;
    mb?: unknown;
  };
  const payment = payments.find((each) => each.id === reference.planPaymentId);
  const when = rowTime(entry.createdAt, now);
  let title = bwOf('row.', entry.type) ?? entry.type;
  let sub = when;
  const over = overLimitRow(entry, reference, when);
  if (over) {
    title = over.title;
    sub = over.sub;
  } else if (isPrepaidCancel(entry)) {
    title = bw('prepaidCancelledRow');
    sub = `${bw('notRenewed')} · ${when}`;
  } else if (reference.kind === 'plan_credit' && payment) {
    title = `${payment.planName ?? ''} · ${monthName(entry.createdAt)}`;
    sub = `${bw('paymentOf', { amount: taka(payment.amount) })} · ${when}`;
  } else if (entry.type === 'top_up' && payment?.method && payment.method !== 'balance') {
    title = `${title} · ${walletName(payment.method)}`;
    sub = `${taka(entry.amount)} · ${when}`;
  } else if (entry.units !== null && entry.rateUsed !== null) {
    sub = `${bw('unitsAtRate', {
      units: Number(entry.units).toLocaleString('en-US'),
      rate: credits(entry.rateUsed),
    })} · ${when}`;
  }
  return { title, sub, amount: signedFigure(entry.amount), plus: Number(entry.amount) > 0 };
}

/**
 * OVER-QUOTA-ORDERS-DESIGN's history rows (G-01…G-03; the web's money oq.row*): an order unlocked with its number (and
 * the month it came in, when it was an earlier month's: "নভেম্বরের"), an extra product, the MB a storage charge took, a
 * seat, a renewal's extra by what it was for, and the part of a renewal's one payment that paid it. Null for another row.
 */
function overLimitRow(
  entry: LedgerEntry,
  reference: { kind?: unknown; orderNumber?: unknown; key?: unknown; mb?: unknown },
  when: string,
): { title: string; sub: string } | null {
  switch (entry.type) {
    case 'quota_unlock': {
      const number = typeof reference.orderNumber === 'string' ? reference.orderNumber : null;
      const title = number ? `${bw('row.quota_unlock')} · #${number}` : bw('row.quota_unlock');
      const month = number ? orderMonthOf(number) : null;
      const at = dhaka(new Date(entry.createdAt));
      const earlier = month !== null && (month.y !== at.y || month.m !== at.m);
      return {
        title,
        sub: earlier ? `${genitive(monthName(month.iso))} · ${when}` : when,
      };
    }
    case 'product_fee':
      return reference.kind === 'over_limit' ? { title: ow('rowProductOver'), sub: when } : null;
    case 'storage_over':
      return {
        title:
          typeof reference.mb === 'number'
            ? ow('rowStorageMb', { mb: reference.mb })
            : bw('row.storage_over'),
        sub: when,
      };
    case 'plan_over_limit':
      return {
        title:
          reference.key === 'products'
            ? ow('rowRenewProducts')
            : reference.key === 'storage_mb'
              ? ow('rowRenewStorage')
              : reference.key === 'staff'
                ? ow('rowRenewStaff')
                : bw('row.plan_over_limit'),
        sub: when,
      };
    case 'top_up':
      return reference.kind === 'over_limit_payment'
        ? { title: ow('rowFromRenewal'), sub: when }
        : null;
    default:
      return null;
  }
}

/** The month an order came in, from its number (YYMMDD-NNNN, Dhaka's day); null for a number of another shape. */
export function orderMonthOf(orderNumber: string): { y: number; m: number; iso: string } | null {
  const match = /^(\d{2})(\d{2})(\d{2})-/.exec(orderNumber);
  if (!match) return null;
  const y = 2000 + Number(match[1]);
  const m = Number(match[2]);
  if (m < 1 || m > 12) return null;
  // Noon on the 15th in Dhaka, so the month reads the same whatever the time zone.
  return { y, m, iso: new Date(Date.UTC(y, m - 1, 15, 6)).toISOString() };
}

// ---- Plan cards (G-05) ----

/** A plan card's line from its limits, compactly as the sketch writes it: "মাসে 300 অর্ডার · 150 প্রোডাক্ট · 2 সিট". */
export function limitsLine(plan: Pick<Plan, 'limits' | 'features'>): string {
  const parts: string[] = [];
  const orders = plan.limits['orders_handled_monthly'];
  if (orders !== undefined)
    parts.push(
      orders === null
        ? bw('lineOrdersAll')
        : bw('lineOrders', { n: orders.toLocaleString('en-US') }),
    );
  const products = plan.limits['products'];
  if (products !== undefined)
    parts.push(
      products === null
        ? bw('lineProductsAll')
        : bw('lineProducts', { n: products.toLocaleString('en-US') }),
    );
  const staff = plan.limits['staff'];
  if (typeof staff === 'number') parts.push(bw('lineSeats', { n: staff }));
  const storage = plan.limits['storage_mb'];
  if (typeof storage === 'number') parts.push(sizeOf(storage));
  if (plan.features?.['custom_domain'] === true) parts.push(bw('lineDomain'));
  return parts.join(' · ');
}

/** Megabytes as the web writes a size: whole MB below a GB, then "2 GB" / "2.5 GB". */
export function sizeOf(megabytes: number): string {
  if (megabytes < 1024) return `${String(Math.round(megabytes))} MB`;
  const gb = Math.round((megabytes / 1024) * 10) / 10;
  return `${String(gb)} GB`;
}

/**
 * The rates' figures Usage names (GET /rates), as credits. OVER-QUOTA-ORDERS-DESIGN decisions 16, 18, 19, 22: no order
 * fee, no new-product fee and no Listener fee on any plan; past a plan's limits, an order unlock, a product, an MB and a
 * staff seat; then the per-use rates (SMS, a message read, a fake-order check).
 */
export interface FeeRates {
  unlock: string | null;
  product: string | null;
  mb: string | null;
  seat: string | null;
  sms: string | null;
  read: string | null;
  fraud: string | null;
}

export function feeRatesOf(rates: readonly { key: string; value: string }[]): FeeRates {
  const of = (key: string): string | null => rates.find((rate) => rate.key === key)?.value ?? null;
  return {
    unlock: of('quota_unlock'),
    product: of('over_limit_product'),
    mb: of('storage_per_mb'),
    seat: of('over_limit_seat'),
    sms: of('sms_per_unit'),
    read: of('ai_extraction'),
    fraud: of('fraud_check'),
  };
}

// ---- Paying Lytro (G-40…G-56) ----

/** G-40: each method's line, from its console way, never written into the app. */
export function methodLine(method: Pick<PayMethod, 'method' | 'kind' | 'way'>): string {
  if (method.kind === 'bank') return bw('way.bank');
  if (method.way === 'automated') return bw('way.automated', { wallet: walletName(method.method) });
  return bw(method.way === 'listener' ? 'way.listener' : 'way.manual');
}

/** G-40's two sections: the wallets under "মোবাইল ব্যাংকিং", the bank under "ব্যাংক ট্রান্সফার". */
export function pickerSections(methods: readonly PayMethod[]): {
  wallets: PayMethod[];
  banks: PayMethod[];
} {
  return {
    wallets: methods.filter((method) => method.kind === 'wallet'),
    banks: methods.filter((method) => method.kind === 'bank'),
  };
}

export type PayScreen =
  | 'none'
  | 'pick'
  | 'hand'
  | 'gateway-cancelled'
  | 'gateway-failed'
  | 'wallet'
  | 'bank'
  | 'checking'
  | 'trusted'
  | 'top-up-waits'
  | 'waits-open'
  | 'waits-rejected'
  | 'manual'
  | 'late'
  | 'review'
  | 'verified'
  | 'rejected'
  | 'expired'
  | 'cancelled';

/** The page's own ring (screens.ts): an SMS has 30 seconds to arrive before the page stops showing "matching". */
export const RING_MS = 30_000;

/**
 * Which screen a payment to Lytro shows (the payment page's `screenOf` for payee Lytro, PAYMENT-PAGE-DESIGN §8 and
 * TRUST-FIRST-PAYMENTS): `chosen` is the method the seller picked in the app, null on the picker; `byHand` is "নিজে টাকা
 * পাঠান" from an automatic wallet (G-41, G-44, G-45), its Send Money instead of its checkout.
 */
export function payScreenOf(
  view: PayView,
  chosen: string | null,
  now: Date,
  byHand = false,
): PayScreen {
  switch (view.state) {
    case 'awaiting_payment': {
      if (view.methods.length === 0) return 'none';
      const picked = view.methods.find((method) => method.method === chosen);
      if (!picked) {
        if (view.gatewayResult === 'cancelled') return 'gateway-cancelled';
        if (view.gatewayResult === 'failed') return 'gateway-failed';
        return 'pick';
      }
      if (picked.kind === 'bank') return 'bank';
      return picked.way === 'automated' && !byHand ? 'hand' : 'wallet';
    }
    case 'checking': {
      const sent = view.submitted ? new Date(view.submitted.submittedAt).getTime() : 0;
      const ringing = view.listenerOnline && now.getTime() - sent < RING_MS;
      if (view.trust?.on) return ringing ? 'checking' : 'trusted';
      if (ringing) return 'checking';
      if (view.kind === 'top_up') return 'top-up-waits';
      if (view.trust?.waits === 'open') return 'waits-open';
      if (view.trust?.waits === 'rejected') return 'waits-rejected';
      return view.listenerOnline ? 'late' : 'manual';
    }
    case 'needs_review':
      return 'review';
    case 'verified':
      return 'verified';
    case 'failed':
      return 'rejected';
    case 'expired':
      return 'expired';
    case 'cancelled':
      return 'cancelled';
  }
}

/** The screens that change by themselves, read again every 3 seconds as the page polls. */
export function waitsForNews(screen: PayScreen): boolean {
  return [
    'checking',
    'trusted',
    'top-up-waits',
    'waits-open',
    'waits-rejected',
    'manual',
    'late',
    'review',
  ].includes(screen);
}

/** One piece of a Send Money step: plain, the page's pale-yellow key word, or the number with its black কপি. */
export type StepPart = { text: string; hl?: boolean; copy?: string };

/**
 * A Send Money step's line height, as the page's CSS lays it out (Part 0 of PR D): the list's 12px words at line-height
 * 1.625 (19.5), and a line holding a 16px key word (line-height 1.3) as tall as that word rises over the words' baseline
 * and the words fall under it, with Hind Siliguri's 1.116 em ascent and 0.501 em descent and each box's half-leading on
 * both sides. Android gives a paragraph one line height, so a step with a key word anywhere takes the taller one (21.38).
 */
export function stepLine(parts: readonly StepPart[]): number {
  const ascent = 1.116;
  const descent = 0.501;
  const words = { size: 12, line: 12 * 1.625 };
  if (!parts.some((part) => part.hl)) return words.line;
  const key = { size: 16, line: 16 * 1.3 };
  const half = (box: { size: number; line: number }): number =>
    (box.line - box.size * (ascent + descent)) / 2;
  const above = Math.max(words.size * ascent + half(words), key.size * ascent + half(key));
  const below = Math.max(words.size * descent + half(words), key.size * descent + half(key));
  return Math.round((above + below) * 100) / 100;
}

/**
 * A laid-out step's one line height: CSS gives each line its own (21.38 with a key word on it, 19.5 without), Android
 * one for the paragraph, so a step wrapped with a key word on one line only takes their mean, and stands as tall as
 * the page's (Nagad's first step: 21.38 + 19.5).
 */
export function stepLineOf(lines: readonly string[], parts: readonly StepPart[]): number {
  if (lines.length === 0) return stepLine(parts);
  const keys = parts
    .filter((part) => part.hl)
    .map((part) => part.text.trim())
    .filter(Boolean);
  const plain = stepLine([]);
  const keyed = stepLine([{ text: '', hl: true }]);
  const total = lines.reduce(
    (sum, line) => sum + (keys.some((key) => line.includes(key)) ? keyed : plain),
    0,
  );
  return Math.round((total / lines.length) * 100) / 100;
}

/** The amount as the page writes it in the steps: "349", "1,947.50". */
export function stepAmount(amount: string): string {
  return Number(amount).toLocaleString('en-US', { maximumFractionDigits: 2 });
}

/** A wallet's Send Money steps, word for word the page's (page/wallets.ts, Lytro the payee: always Send Money). */
export function walletSteps(method: string, number: string, amount: string): StepPart[][] {
  const a = stepAmount(amount);
  const bn = currentLanguage() === 'bn';
  const tail = (fill: string): StepPart[][] =>
    bn
      ? [
          [
            { text: 'পরিমাণ: ' },
            { text: a, hl: true },
            { text: ' টাকা দিয়ে ' },
            { text: 'SUBMIT', hl: true },
            { text: ' করুন।' },
          ],
          [
            { text: fill },
            { text: 'Transaction ID', hl: true },
            { text: ' দিয়ে ' },
            { text: 'ভেরিফাই', hl: true },
            { text: ' করুন।' },
          ],
        ]
      : [
          [
            { text: 'Amount: ' },
            { text: a, hl: true },
            { text: ' taka, then ' },
            { text: 'SUBMIT', hl: true },
            { text: '.' },
          ],
          [
            { text: 'Enter the ' },
            { text: 'Transaction ID', hl: true },
            { text: ' and ' },
            { text: 'VERIFY', hl: true },
            { text: '.' },
          ],
        ];
  const number3 = (lead: string): StepPart[] => [
    { text: lead },
    { text: number, hl: true, copy: number },
  ];
  switch (method) {
    case 'bkash':
      return bn
        ? [
            [
              { text: '*247#', hl: true },
              { text: ' ডায়াল করে আপনার ' },
              { text: 'BKASH', hl: true },
              { text: ' মোবাইল মেনুতে যান অথবা ' },
              { text: 'BKASH', hl: true },
              { text: ' অ্যাপে যান।' },
            ],
            [{ text: '"Send Money"', hl: true }, { text: ' -এ ক্লিক করুন।' }],
            number3('প্রাপক নম্বর হিসেবে এই নম্বরটি লিখুন: '),
            [
              { text: 'পরিমাণ: ' },
              { text: a, hl: true },
              { text: ' টাকা দিয়ে ' },
              { text: 'SUBMIT', hl: true },
              { text: ' করুন।' },
            ],
            [
              { text: 'এখন উপরের বক্সে আপনার ' },
              { text: 'Transaction ID', hl: true },
              { text: ' দিন এবং ' },
              { text: 'ভেরিফাই', hl: true },
              { text: ' করুন।' },
            ],
          ]
        : [
            [
              { text: 'Dial ' },
              { text: '*247#', hl: true },
              { text: ' to open your ' },
              { text: 'BKASH', hl: true },
              { text: ' mobile menu, or open the ' },
              { text: 'BKASH', hl: true },
              { text: ' app.' },
            ],
            [{ text: 'Tap ' }, { text: '"Send Money"', hl: true }, { text: '.' }],
            number3('Enter this as the recipient number: '),
            [
              { text: 'Amount: ' },
              { text: a, hl: true },
              { text: ' taka, then ' },
              { text: 'SUBMIT', hl: true },
              { text: '.' },
            ],
            [
              { text: 'Now enter your ' },
              { text: 'Transaction ID', hl: true },
              { text: ' in the box above and ' },
              { text: 'VERIFY', hl: true },
              { text: '.' },
            ],
          ];
    case 'nagad':
      return [
        bn
          ? [
              { text: '*167#', hl: true },
              { text: ' ডায়াল করে আপনার ' },
              { text: 'NAGAD', hl: true },
              { text: ' মোবাইল মেনুতে যান অথবা অ্যাপে যান।' },
            ]
          : [
              { text: 'Dial ' },
              { text: '*167#', hl: true },
              { text: ' to open your ' },
              { text: 'NAGAD', hl: true },
              { text: ' mobile menu, or open the app.' },
            ],
        bn
          ? [{ text: '"Send Money"', hl: true }, { text: ' এ ক্লিক করুন।' }]
          : [{ text: 'Tap ' }, { text: '"Send Money"', hl: true }, { text: '.' }],
        number3(bn ? 'প্রাপক নম্বর: ' : 'Recipient number: '),
        ...tail(''),
      ];
    default: {
      const code = method === 'rocket' ? '*322#' : '*268#';
      const name = method.toUpperCase();
      return [
        bn
          ? [
              { text: code, hl: true },
              { text: ' অথবা ' },
              { text: name, hl: true },
              { text: ' অ্যাপে যান।' },
            ]
          : [
              { text: 'Dial ' },
              { text: code, hl: true },
              { text: ' or open the ' },
              { text: name, hl: true },
              { text: ' app.' },
            ],
        bn
          ? [
              { text: '"Send Money"', hl: true },
              { text: method === 'rocket' ? ' নির্বাচন করুন।' : ' সিলেক্ট করুন।' },
            ]
          : [{ text: 'Select ' }, { text: '"Send Money"', hl: true }, { text: '.' }],
        number3(bn ? 'প্রাপক নম্বর: ' : 'Recipient number: '),
        ...tail(''),
      ];
    }
  }
}

/** The bank's rows (§1.3a): the amount, then each detail Lytro set, কপি on the number, routing and SWIFT. */
export function bankSteps(
  bank: NonNullable<PayMethod['bank']>,
  accountName: string,
  amount: string,
): StepPart[][] {
  const a = stepAmount(amount);
  const [before = '', after = ''] = bw('ppBankStep1', { a: '\u0000' }).split('\u0000');
  const rows: StepPart[][] = [[{ text: before }, { text: a, hl: true }, { text: after }]];
  const add = (key: BillingWordKey, value: string | null, copy = false): void => {
    if (value === null || value.trim() === '') return;
    rows.push([
      { text: `${bw(key)}: ` },
      { text: value, hl: true, ...(copy ? { copy: value } : {}) },
    ]);
  };
  add('ppBankName', bank.bankName);
  add('ppAcctName', accountName);
  add('ppAcctNo', bank.accountNumber, true);
  add('ppBranch', bank.branch);
  add('ppRouting', bank.routingNumber, true);
  add('ppSwift', bank.swiftCode, true);
  if (bank.instructions !== null && bank.instructions.trim() !== '')
    rows.push([{ text: bank.instructions }]);
  rows.push([{ text: bw('ppBankStep2') }]);
  return rows;
}

/** "29:40": the page's window left, minutes and seconds, never below 0. */
export function countdown(expiresAt: string, now: Date): string {
  const left = Math.max(0, Math.floor((new Date(expiresAt).getTime() - now.getTime()) / 1000));
  return `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
}

/** paymentSubmissionSchema's ID: 6–20 letters and digits, upper-cased as the server keeps it. */
export function trxShapeOk(text: string): boolean {
  return /^[A-Za-z0-9]{6,20}$/.test(text.trim());
}

// ---- Home's plan cards (G-16…G-21) ----

export interface PlanCardInput {
  /** The shop's state (`TenantState`), as `/me` sends it. */
  state: string;
  planName: string | null;
  periodEnd: string | null;
  lapseStages: LapseStages | null;
  /** The plan the shop is on is the trial's (no renewal for it among the prices). */
  onTrialPlan: boolean;
  /** The plan's credits a missed renewal would cancel (GET /balance `prepaid`), taka. */
  prepaid: string | null;
  /** What renewing costs now (`move: 'renewal'`), taka. */
  renewal: string | null;
  /** The cheapest plan for a month, to name it on the trial's cards. */
  cheapest: { name: string; price: string } | null;
}

export interface PlanCard {
  tone: 'info' | 'warn';
  title: string;
  body: string;
  button: string;
  /** Where the button goes; the Play build's cards have no button (`none`) or open Lytro's chat (`support`). */
  action: 'plans' | 'renew' | 'support' | 'none';
}

/** Which of G-16…G-21 Home shows, if any. Never a top-up or pay-as-you-go card: there is no pay-as-you-go. */
export function planCardOf(input: PlanCardInput, now: Date): PlanCard | null {
  const left = daysUntil(input.periodEnd, now);
  const cheapest = input.cheapest
    ? ` ${bw('homeCheapest', { plan: input.cheapest.name, price: taka(input.cheapest.price) })}`
    : '';
  const cancelled =
    input.prepaid !== null && creditsOf(input.prepaid) > 0 ? credits(input.prepaid) : null;
  const plan = input.planName ?? '';
  const renewButton =
    input.renewal !== null ? bw('renewAt', { price: taka(input.renewal) }) : bw('renew');
  switch (input.state) {
    case 'trial':
      if (left === 1)
        return {
          tone: 'warn',
          title: bw('homeTrialTomorrow'),
          body: `${bw('homeKeepOnToday')}${cheapest}`,
          button: bw('seePlans'),
          action: 'plans',
        };
      if (left > 1 && left <= 5 && input.periodEnd !== null)
        return {
          tone: 'info',
          title: bw('homeTrial', { n: left, date: dayMonth(input.periodEnd) }),
          body: `${bw('homeKeepOn')}${cheapest}`,
          button: bw('seePlans'),
          action: 'plans',
        };
      return null;
    case 'active':
      if (left >= 1 && left <= 3 && input.periodEnd !== null)
        return {
          tone: 'info',
          title: bw('homePlanEnds', { plan, n: left, date: dayMonth(input.periodEnd) }),
          body:
            cancelled !== null ? bw('homeCreditsGo', { credits: cancelled }) : bw('homeRenewSoon'),
          button: renewButton,
          action: 'renew',
        };
      return null;
    case 'grace': {
      const graceEnd =
        input.periodEnd !== null
          ? new Date(
              new Date(input.periodEnd).getTime() + (input.lapseStages?.grace ?? 3) * DAY,
            ).toISOString()
          : null;
      if (input.onTrialPlan)
        return {
          tone: 'warn',
          title: bw('homeTrialOver'),
          body: bw('homeTrialGrace', { n: Math.max(1, daysUntil(graceEnd, now)) }),
          button: bw('takePlan'),
          action: 'plans',
        };
      const date = graceEnd !== null ? genitive(dayMonth(graceEnd)) : '';
      return {
        tone: 'warn',
        title: bw('homePlanOver', { plan: genitive(plan) }),
        body:
          cancelled !== null
            ? bw('homePlanGraceCredits', { date, credits: cancelled })
            : bw('homePlanGrace', { date }),
        button: renewButton,
        action: 'renew',
      };
    }
    case 'read_only':
      return {
        tone: 'warn',
        title: bw('readOnly'),
        body: bw('readOnlyLine'),
        button: bw('takeAPlan'),
        action: 'plans',
      };
    default:
      return null;
  }
}

/**
 * PLAY-RELEASE-PLAN §2, PL-06 to PL-08 (the owner's "Status only"): Home's plan card in the Google Play build -- the date
 * and what follows, never a price, a plan to take or a renewal. Once the shop can't move on by itself (the term over,
 * read-only), its one button opens Lytro's chat, লিট্রো সাপোর্টে যোগাযোগ করুন (decision 5).
 */
export function playPlanCardOf(input: PlanCardInput, now: Date): PlanCard | null {
  const card = planCardOf(input, now);
  if (card === null) return null;
  const grace = input.lapseStages?.grace ?? 3;
  const cancelled =
    input.prepaid !== null && creditsOf(input.prepaid) > 0 ? credits(input.prepaid) : null;
  const support = { button: 'লিট্রো সাপোর্টে যোগাযোগ করুন', action: 'support' as const };
  const none = { button: '', action: 'none' as const };
  switch (input.state) {
    case 'trial':
      return {
        ...card,
        ...none,
        body: `তার ${String(grace)} দিন পর শপ রিড-অনলি হবে আর স্টোরফ্রন্ট অফলাইন হবে। সব ডেটা থাকবে।`,
      };
    case 'active':
      return {
        ...card,
        ...none,
        body:
          cancelled !== null
            ? `মেয়াদ শেষ হলে ${cancelled} বাতিল হবে।`
            : 'মেয়াদ শেষ হলেও সব ডেটা থাকবে।',
      };
    case 'grace': {
      const end =
        input.periodEnd !== null
          ? dayMonth(new Date(new Date(input.periodEnd).getTime() + grace * DAY).toISOString())
          : null;
      const after = end !== null ? `${genitive(end)} পর` : 'কয়েক দিন পর';
      return {
        ...card,
        ...support,
        body:
          cancelled !== null
            ? `${after} শপ রিড-অনলি হবে আর ${cancelled} বাতিল হবে।`
            : `${after} শপ রিড-অনলি হবে আর স্টোরফ্রন্ট অফলাইন হবে।`,
      };
    }
    default:
      return { ...card, ...support, body: 'শপ এখন শুধু দেখা যাবে। স্টোরফ্রন্ট অফলাইন।' };
  }
}
