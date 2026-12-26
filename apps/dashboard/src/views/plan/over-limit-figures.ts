import { OVER_LIMIT_MB_BYTES, UsageMetric, type PlanOverLimit } from '@lytronix/validators';
import type { ShopUsage } from '@/types/usage';

// OVER-QUOTA-ORDERS-DESIGN §3d, §3e: what the plan's box and the renewal's lines read -- what the shop holds, and how
// the fee is paid.

/** What the shop holds now, for the lines that fit: its products, its storage in whole MB, its seats. */
export interface Held {
  products: number;
  storageMb: number;
  seats: number;
}

/** Whether a fee is taken from the credits (they cover it) or added to the plan's one payment. */
export const fromCredits = (fee: PlanOverLimit): boolean => Number(fee.payTaka) === 0;

/** What the shop holds, from its usage: products, storage in whole MB (rounded up, as the fee counts it), seats. */
export function heldOf(usage: ShopUsage | undefined): Held | null {
  if (!usage) return null;
  const used = (metric: UsageMetric) =>
    usage.metrics.find((figure) => figure.metric === metric)?.used ?? 0;
  return {
    products: used(UsageMetric.Products),
    storageMb: Math.ceil(used(UsageMetric.Storage) / OVER_LIMIT_MB_BYTES),
    seats: used(UsageMetric.Seats),
  };
}
