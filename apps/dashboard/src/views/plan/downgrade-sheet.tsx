import { useTranslation } from 'react-i18next';
import { useDowngradePreview, useScheduleDowngrade } from '@/api/billing';
import { ErrorBanner } from '@/components/error-banner';
import { Button } from '@/components/ui/button';
import { Kv } from '@/components/ui/kv';
import { Eyebrow } from '@/components/ui/page';
import { Sheet } from '@/components/ui/sheet';
import { formatDayMonth } from '@/lib/dates';
import { sentenceCase } from '@/lib/limits';
import type { PlanPriceOption } from '@/types/billing';
import { OVER_LIMIT_KEYS, type PlanLimits } from '@lytronix/validators';
import { overLimits } from './figures';
import { DowngradeFee } from './over-limit-box';
import type { Held } from './over-limit-figures';
import { taka } from './words';

/** OQ-D1, OQ-D12: the limits a move down charges for instead of listing them (the extra's box). */
const FEE_KEYS: ReadonlySet<string> = new Set<string>(OVER_LIMIT_KEYS);

interface DowngradeSheetProps {
  option: PlanPriceOption;
  periodEnd: string | null;
  /** OQ-D3: the smaller plan's limits and what the shop holds, for the extra's box. */
  limits: PlanLimits | undefined;
  held: Held | null;
  onClose: () => void;
  onDone: () => void;
}

/**
 * Move down (TENANT-DASHBOARD-DESIGN §7.12, the prototype's `downgrade`, DWN-01, DWN-03): the date first, then what the
 * smaller plan would leave over its limits with the figures, one sentence for each consequence, the new price, and the
 * button named for the date. Nothing changes or is charged before it.
 */
export function DowngradeSheet({
  option,
  periodEnd,
  limits,
  held,
  onClose,
  onDone,
}: DowngradeSheetProps): React.JSX.Element {
  const { t } = useTranslation('money');
  const preview = useDowngradePreview(option.planId);
  const schedule = useScheduleDowngrade();
  const date = periodEnd ? formatDayMonth(periodEnd) : '';
  // OVER-QUOTA-ORDERS-DESIGN OQ-D1, OQ-D12: products, storage and seats past the smaller plan are its extra (the box);
  // what else it leaves over (paired Listener phones) is listed as before (DWN-03).
  const over = overLimits(preview.data ?? []).filter((item) => !FEE_KEYS.has(item.key));

  return (
    <Sheet
      open
      title={t('dgTitle', { plan: option.planName })}
      onClose={onClose}
      footer={
        <Button
          busy={schedule.isPending}
          onClick={() => {
            schedule.mutate({ planId: option.planId }, { onSuccess: onDone });
          }}
        >
          {t('dgConfirm', { date })}
        </Button>
      }
    >
      <p className="text-[15px]">{t('dgWhen', { date })}</p>
      {preview.isError ? <ErrorBanner error={preview.error} /> : null}
      {over.length > 0 ? (
        <>
          <Eyebrow>{t('dgOver')}</Eyebrow>
          <div className="rounded-card bg-warning-soft px-3 py-1">
            {over.map((item) => (
              <Kv
                key={item.key}
                label={sentenceCase(t(`lim.${item.key}`, { defaultValue: item.key }))}
                value={`${item.usedText} / ${item.limitText}`}
              />
            ))}
          </div>
        </>
      ) : null}
      <DowngradeFee
        planId={option.planId}
        planName={option.planName}
        price={option.price}
        fee={option.overLimit ?? null}
        limits={limits}
        held={held}
      />
      <Kv label={t('dgPrice')} value={taka(option.price)} total />
      {schedule.isError ? <ErrorBanner error={schedule.error} /> : null}
    </Sheet>
  );
}
