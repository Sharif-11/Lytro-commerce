import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useSetOverQuota } from '@/api/over-quota';
import { ErrorBanner } from '@/components/error-banner';
import { CreditsWords } from '@/components/over-limit';
import { Banner } from '@/components/ui/banner';
import { buttonClass } from '@/components/ui/classes';
import { Switch } from '@/components/ui/switch';
import { credits } from '@/lib/money';
import { useShell } from '@/shell/shell-context';
import type { AddonOffer } from '@/types/addons';
import type { OverQuotaView } from '@/types/over-quota';
import type { UsageFigure } from '@/types/usage';
import { OqHead } from '@/views/orders/quota-lock';
import { OQ_CARD } from '@/views/orders/quota-words';
import { storageAddonOf, storageAddonWords } from './over-quota-words';

// OVER-QUOTA-ORDERS-DESIGN OQ-8, OQ-14, OQ-P7, OQ-S9 (the sketch's `oq-usage`, `oq-auto`, `oq-storage`): Usage counts the
// orders received this month against the plan with how many are locked, says what each product and MB past the plan
// costs, and holds the switch that unlocks new orders with credits as they arrive.

/** OQ-8 (`oq-usage`, `oq-auto`): unlock new orders past the quota with credits as they arrive; off by default. */
export function AutoUnlockSwitch({ summary }: { summary: OverQuotaView }): React.JSX.Element {
  const { t, i18n } = useTranslation('money');
  const set = useSetOverQuota();
  const on = summary.autoUnlock;
  return (
    <div className="mt-2.5 flex items-start gap-3 border-t border-line pt-3">
      <Switch
        checked={on}
        label={t('oq.uAuto')}
        disabled={!summary.canPay || set.isPending}
        onChange={(next) => {
          set.mutate({ autoUnlock: next });
        }}
      />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[16px] leading-[1.4] font-medium">{t('oq.uAuto')}</span>
        <span className="text-[14px] text-neutral-700">
          {on
            ? t('oq.uAutoOn', { rate: credits(summary.rates.unlock, i18n.language) })
            : t('oq.uAutoOff')}
        </span>
        {set.isError ? <ErrorBanner error={set.error} /> : null}
      </span>
    </div>
  );
}

/**
 * The storage card (`oq-storage`) in the storage-full banner's place: uploads don't stop, each MB past it costs its
 * credits; the +1,024 MB add-on leads, then upgrade and top up, and the credits there are.
 */
export function StorageFullCard({
  summary,
  figure,
  offers,
  canManage,
}: {
  summary: OverQuotaView;
  figure: UsageFigure;
  offers: readonly AddonOffer[];
  canManage: boolean;
}): React.JSX.Element {
  const { t, i18n } = useTranslation('money');
  const { t: shell } = useTranslation('shell');
  const { slug } = useShell();
  const addon = storageAddonOf(offers);
  const mb = (bytes: number) => Math.round(bytes / (1024 * 1024)).toLocaleString('en-US');
  const outline = `${buttonClass('outline')} !text-fg`;
  return (
    <div className={OQ_CARD}>
      <OqHead icon="image">
        {t('oq.sCardTitle', { used: mb(figure.used), limit: mb(figure.limit ?? 0) })}
      </OqHead>
      <p className="mt-2 text-[14.5px] leading-[1.55]">
        {t('oq.sCardBody', { rate: credits(summary.rates.mb, i18n.language) })}
      </p>
      {canManage ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {addon ? (
            <Link
              to="/$shop/addons"
              params={{ shop: slug }}
              search={{ buy: addon.addon.key }}
              className={buttonClass('primary')}
            >
              {t('oq.sAddon', storageAddonWords(addon))}
            </Link>
          ) : null}
          <Link to="/$shop/plan" params={{ shop: slug }} className={outline}>
            {shell('oq.upgrade')}
          </Link>
          <Link
            to="/$shop/balance"
            params={{ shop: slug }}
            search={{ topup: 1 }}
            className={outline}
          >
            {shell('oq.topUp')}
          </Link>
        </div>
      ) : null}
      <p className="mt-2 text-[13.5px] leading-[1.55] text-[#4a3a14]">
        {shell('oq.have')} <CreditsWords amount={summary.credits} />
      </p>
    </div>
  );
}

/** The lock line on top while orders wait locked (`oq-usage`): "এই মাসের অর্ডার শেষ: 2টা অর্ডার লক করা।" */
export function LockedBanner({ summary }: { summary: OverQuotaView }): React.JSX.Element {
  const { t } = useTranslation('money');
  return (
    <Banner tone="warn" icon="lock">
      {summary.orders.trial
        ? t('oq.uLockedTrial', { count: summary.orders.locked })
        : t('oq.uLockedMonth', { count: summary.orders.locked })}
    </Banner>
  );
}
