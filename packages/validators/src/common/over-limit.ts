// OVER-QUOTA-ORDERS-DESIGN (approved by the owner 2026-12-22): what passing a plan's limits costs, one definition for the
// server's charges and quotes, the dashboard and the seller app (which reads `common` only, so nothing here imports the
// database enums). Money stays taka, kept to the paisa; a screen shows credits (CR-1, 1 taka = 100 credits).
//
// - OQ-S1: an upload past the plan's storage pays for its part past the limit, in whole MB, rounded up.
// - OQ-D2, RF-1: at a renewal or a move to a smaller plan, what is held past the plan (products, MB rounded up, staff
//   seats) pays its rate again, x the term's months (OQ-D7).
// - OQ-D4, OQ-D5, RF-4: credits that cover the whole fee pay it; otherwise the whole fee goes into the one payment,
//   rounded up to a whole taka, and the credits the shop has stay untouched.
// - OQ-D11: a plan's limit lowered by the operator leaves each shop what it held then; only past that costs.

/** Bytes in one MB, as storage counts them (STO-03). */
export const OVER_LIMIT_MB_BYTES = 1024 * 1024;

/** The limits that cost credits past them, by their plan-limit key. */
export type OverLimitKey = 'products' | 'storage_mb' | 'staff';

/** The order a fee's lines are listed in, on every screen and in the ledger. */
export const OVER_LIMIT_KEYS: readonly OverLimitKey[] = ['products', 'storage_mb', 'staff'];

/** The platform rates, in taka as `control.rates` holds them: a product, an MB and a seat past the plan. */
export interface OverLimitRates {
  product: string | number;
  mb: string | number;
  seat: string | number;
}

/** What a shop holds now: its products (OQ-P11), its stored bytes (OQ-S2) and its seats, the owner counted. */
export interface OverLimitHeld {
  products: number;
  storageBytes: number;
  seats: number;
}

/** A plan's limits for these three, as a shop holds them (overrides and kept add-ons laid on); null is unlimited. */
export interface OverLimitLimits {
  products: number | null;
  storageMb: number | null;
  seats: number | null;
}

/** One extra: how many past the limit, and its taka for the whole term. */
export interface OverLimitLine {
  key: OverLimitKey;
  extra: number;
  amount: string;
}

/** OQ-D2, OQ-D7: the fee for what is held past a plan, its lines and its total, for the term's months. */
export interface OverLimitFee {
  months: number;
  lines: OverLimitLine[];
  total: string;
}

function paisaOf(amount: string | number): number {
  return Math.round(Number(amount) * 100);
}

function takaOf(paisa: number): string {
  return (paisa / 100).toFixed(2);
}

/** OQ-S1: the whole MB an upload of `addBytes` costs on top of `storedBytes`: its part past the limit, rounded up. */
export function storageOverMb(
  storedBytes: number,
  addBytes: number,
  limitMb: number | null,
): number {
  if (limitMb === null || addBytes <= 0) return 0;
  const over = storedBytes + addBytes - limitMb * OVER_LIMIT_MB_BYTES;
  if (over <= 0) return 0;
  return Math.ceil(Math.min(over, addBytes) / OVER_LIMIT_MB_BYTES);
}

/** OQ-D2: the whole MB a shop holds past a storage limit, rounded up; 0 when it fits or the limit is unlimited. */
export function extraMbOf(storedBytes: number, limitMb: number | null): number {
  if (limitMb === null) return 0;
  const over = storedBytes - limitMb * OVER_LIMIT_MB_BYTES;
  return over > 0 ? Math.ceil(over / OVER_LIMIT_MB_BYTES) : 0;
}

/** A count's extra past a limit: 0 when it fits or the limit is unlimited. */
export function extraOf(held: number, limit: number | null): number {
  return limit === null || held <= limit ? 0 : held - limit;
}

/** A rate x a count, in taka. */
export function rateTimes(rate: string | number, count: number): string {
  return takaOf(paisaOf(rate) * count);
}

/**
 * OQ-D2, OQ-D7, RF-1: what the shop holds past these limits, each extra at its rate x the term's months. A limit that is
 * unlimited has no line, and neither has one the shop fits.
 */
export function overLimitFee(
  held: OverLimitHeld,
  limits: OverLimitLimits,
  rates: OverLimitRates,
  months = 1,
): OverLimitFee {
  const extras: Record<OverLimitKey, { extra: number; rate: string | number }> = {
    products: { extra: extraOf(held.products, limits.products), rate: rates.product },
    storage_mb: { extra: extraMbOf(held.storageBytes, limits.storageMb), rate: rates.mb },
    staff: { extra: extraOf(held.seats, limits.seats), rate: rates.seat },
  };
  const lines = OVER_LIMIT_KEYS.flatMap((key) => {
    const { extra, rate } = extras[key];
    const paisa = paisaOf(rate) * extra * months;
    return extra > 0 && paisa > 0 ? [{ key, extra, amount: takaOf(paisa) }] : [];
  });
  const total = lines.reduce((sum, line) => sum + paisaOf(line.amount), 0);
  return { months, lines, total: takaOf(total) };
}

/**
 * OQ-D4, OQ-D5, RF-4: how a fee is paid. Credits that cover it whole pay it, and the payment is the plan's price alone;
 * otherwise the whole fee goes into the one payment, rounded up to a whole taka (the rounding stays as credits), and the
 * shop's credits stay as they are. `payTaka` is what the payment adds, '0.00' when credits pay.
 */
export function overLimitPayment(
  fee: string | number,
  credits: string | number,
): { fromCredits: boolean; payTaka: string } {
  const due = paisaOf(fee);
  if (due <= 0) return { fromCredits: true, payTaka: '0.00' };
  if (paisaOf(credits) >= due) return { fromCredits: true, payTaka: '0.00' };
  return { fromCredits: false, payTaka: takaOf(Math.ceil(due / 100) * 100) };
}

/**
 * OQ-D11: the count a shop is held to under a limit the operator lowered: the larger of the limit and what it kept when
 * the lower limit reached it. Null `kept` is the limit itself.
 */
export function allowanceOf(limit: number | null, kept: number | null): number | null {
  if (limit === null) return null;
  return kept === null ? limit : Math.max(limit, kept);
}

/**
 * OQ-D11: what is kept once the shop holds `held`: it never grows, and deleting lowers it, down to the limit (then null,
 * nothing kept past the limit any more).
 */
export function keptAfter(limit: number | null, kept: number | null, held: number): number | null {
  if (limit === null || kept === null) return null;
  const next = Math.max(limit, Math.min(kept, held));
  return next > limit ? next : null;
}

/**
 * OQ-D2, OQ-D4, RF-6: what a plan payment holds of the fee, as `control.plan_payments.over_limit` stores it -- the fee
 * counted when it was quoted, and `payTaka`, the whole taka of it the payment's amount carries ('0.00' when credits
 * pay it).
 */
export interface PlanOverLimit extends OverLimitFee {
  payTaka: string;
  /**
   * Decision 23 (the owner, 2026-12-23): the top-up credits (taka) the shop held when it was quoted -- the only credits
   * that may pay this fee; the plan's own included credits never count. The sheet shows them as "টপ-আপ করা ক্রেডিট".
   */
  credits: string;
}
