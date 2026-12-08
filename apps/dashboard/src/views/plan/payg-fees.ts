import { RateKey } from '@lytronix/validators';
import { formatRate } from '@lytronix/ui';
import { useCurrentRates } from '@/api/balance';
import { creditsNow } from '@/lib/money';

/**
 * The per-order and per-product fees as their lines write them, in credits (CR-4): "2,000 credits or 1.5% per order ·
 * 1,000 credits per product" (RAT-01, PYG-01, PP-15).
 */
export interface PaygFees {
  min: string;
  pct: string;
  product: string;
}

/** The platform's current fee rates, a dash for any it cannot read. */
export function usePaygFees(): PaygFees {
  const rates = useCurrentRates();
  const value = (key: RateKey): string | null =>
    rates.data?.find((rate) => rate.key === key)?.value ?? null;
  const money = (key: RateKey): string => {
    const found = value(key);
    return found === null ? '–' : creditsNow(found);
  };
  return {
    min: money(RateKey.PaygOrderFeeMin),
    pct: formatRate(value(RateKey.PaygOrderFeePct)),
    product: money(RateKey.PaygProductFee),
  };
}
