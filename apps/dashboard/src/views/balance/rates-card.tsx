import { forwardRef } from 'react';
import { useTranslation } from 'react-i18next';
import { RateKey } from '@lytronix/validators';
import { Card } from '@/components/ui/card';
import { Kv } from '@/components/ui/kv';
import { formatDayMonthYear } from '@/lib/dates';
import type { RateValue } from '@/types/balance';
import { credits } from '@/lib/money';

// What the balance pays per use (RAT-06), in the sketch's order, as the server has them (Part 37's `p37-balance`: an
// address read, a fake order check free while its rate is nothing, and no chat AI this release; D7-1, D7-16, D7-25).
const SHOWN: readonly { key: RateKey; word: 'rateSms' | 'rateExtract' | 'rateFraud' }[] = [
  { key: RateKey.SmsPerUnit, word: 'rateSms' },
  { key: RateKey.AiExtraction, word: 'rateExtract' },
  { key: RateKey.FraudCheck, word: 'rateFraud' },
];

/** Current rates (TENANT-DASHBOARD-DESIGN §7.11, RAT-06): each per-use rate and when the newest took effect. */
export const RatesCard = forwardRef<HTMLDivElement, { rates: RateValue[] }>(function RatesCard(
  { rates },
  ref,
) {
  const { t, i18n } = useTranslation('money');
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
