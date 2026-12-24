import { forwardRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Permission, RateKey, UsageMetric } from '@lytronix/validators';
import { useOverQuota } from '@/api/over-quota';
import { useUsage } from '@/api/usage';
import { Card } from '@/components/ui/card';
import { Kv } from '@/components/ui/kv';
import { formatDayMonthYear } from '@/lib/dates';
import type { RateValue } from '@/types/balance';
import { credits } from '@/lib/money';
import { allows } from '@/shell/hubs';
import { useShell } from '@/shell/shell-context';

// What the balance pays per use (RAT-06), in the sketch's order, as the server has them (Part 37's `p37-balance`: an
// address read, a fake order check free while its rate is nothing, and no chat AI this release; D7-1, D7-16, D7-25).
const SHOWN: readonly { key: RateKey; word: 'rateSms' | 'rateExtract' | 'rateFraud' }[] = [
  { key: RateKey.SmsPerUnit, word: 'rateSms' },
  { key: RateKey.AiExtraction, word: 'rateExtract' },
  { key: RateKey.FraudCheck, word: 'rateFraud' },
];

// OVER-QUOTA-ORDERS-DESIGN decisions 16, 18, 19, 22 (the sketch's `pp99-credit`): what passing the plan's limits costs,
// each named with the shop's own limit -- an order unlocked past the month's orders, a product, an MB and a staff seat
// past the plan. Nothing per order otherwise, and no Listener fee.
const PAST_LIMITS: readonly {
  key: RateKey;
  word: 'oq.rateUnlock' | 'oq.rateProduct' | 'oq.rateMb' | 'oq.rateSeat';
  limit: 'orders' | UsageMetric | null;
}[] = [
  { key: RateKey.QuotaUnlock, word: 'oq.rateUnlock', limit: 'orders' },
  { key: RateKey.OverLimitProduct, word: 'oq.rateProduct', limit: UsageMetric.Products },
  { key: RateKey.StoragePerMb, word: 'oq.rateMb', limit: UsageMetric.Storage },
  { key: RateKey.OverLimitSeat, word: 'oq.rateSeat', limit: null },
];

/** Current rates (TENANT-DASHBOARD-DESIGN §7.11, RAT-06): each per-use rate and when the newest took effect. */
export const RatesCard = forwardRef<HTMLDivElement, { rates: RateValue[] }>(function RatesCard(
  { rates },
  ref,
) {
  const { t, i18n } = useTranslation('money');
  const { viewer } = useShell();
  const summary = useOverQuota().data;
  const usage = useUsage({ enabled: allows(viewer, [Permission.PaymentsRead]) }).data;
  /** The shop's own limit a rate starts past, as its line names it; null when unknown or unlimited. */
  const pastOf = (limit: 'orders' | UsageMetric | null): string | null => {
    if (limit === 'orders') {
      const quota = summary && !summary.orders.trial ? summary.orders.quota : null;
      return quota === null ? null : quota.toLocaleString('en-US');
    }
    if (limit === null) return null;
    const figure = usage?.metrics.find((each) => each.metric === limit);
    if (!figure || figure.limit === null) return null;
    const value = figure.unit === 'bytes' ? Math.round(figure.limit / (1024 * 1024)) : figure.limit;
    return value.toLocaleString('en-US');
  };
  const valueOf = (key: RateKey): string | undefined =>
    rates.find((rate) => rate.key === key)?.value;
  const newest = rates
    .map((rate) => rate.effectiveFrom)
    .sort()
    .at(-1);
  const chars = valueOf(RateKey.SmsUnitSizeChars);
  return (
    <div ref={ref} className="scroll-mt-4">
      <Card>
        <h3 className="mb-1 text-[17px] font-semibold">{t('rates')}</h3>
        <div className="mt-1">
          {SHOWN.flatMap(({ key, word }) => {
            const value = valueOf(key);
            if (value === undefined) return [];
            return [
              <Kv
                key={key}
                label={t(word, { chars: chars ? Number(chars) : 70 })}
                value={Number(value) === 0 ? t('p37FreeNow') : credits(value, i18n.language)}
              />,
            ];
          })}
          {PAST_LIMITS.flatMap(({ key, word, limit }) => {
            const value = valueOf(key);
            if (value === undefined || Number(value) === 0) return [];
            const past = pastOf(limit);
            return [
              <Kv
                key={key}
                label={past === null ? t(`${word}Any`) : t(word, { n: past })}
                value={credits(value, i18n.language)}
              />,
            ];
          })}
        </div>
        {newest ? (
          <p className="mt-2 text-[14px] text-fg-muted">
            {t('effective', { date: formatDayMonthYear(newest) })}
          </p>
        ) : null}
      </Card>
    </div>
  );
});
