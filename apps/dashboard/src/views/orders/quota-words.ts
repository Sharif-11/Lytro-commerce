import { creditsOf } from '@lytronix/validators';
import { shortOf, takaOfCredits } from '@/lib/over-limit';
import type { OverQuotaView } from '@/types/over-quota';

// OVER-QUOTA-ORDERS-DESIGN §3: how the screens read a shop's locked orders -- the way out it has, and what every
// unlock together costs.

/** A slot's marker, for `t(key, { name: slot('name') })`. */
export const slot = (name: string): string => `\u0000${name}\u0000`;

/** The card's look (the sketch's `.oq-card`): marigold-soft with its border, the words dark brown. */
export const OQ_CARD = 'rounded-card border border-[#f2c46b] bg-[#fff8e6] px-4 py-4 text-[#3d2c00]';

/** How this shop's locked order may be opened: credits, credits short, staff without billing, or a trial. */
export type QuotaWay = 'paid' | 'low' | 'staff' | 'trial';

export function quotaWayOf(summary: OverQuotaView | undefined): QuotaWay | null {
  if (!summary) return null;
  if (summary.orders.trial) return 'trial';
  if (!summary.canPay) return 'staff';
  return shortOf(summary.credits, summary.rates.unlock) ? 'low' : 'paid';
}

/** The total that unlocking every locked order takes, in taka. */
export function unlockAllCost(summary: OverQuotaView): string {
  return takaOfCredits(creditsOf(summary.rates.unlock) * summary.orders.locked);
}
