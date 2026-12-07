import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@lytronix/ui';
import { errorMessage } from '@lytronix/api-client';
import { useRestoreTrust, useShopTrust } from '@/api/shops';
import { ActionPanel } from '@/components/ui/action-panel';
import { ConsoleCard } from '@/components/ui/console-page';
import { Consequence } from '@/components/ui/consequence';
import { ReasonField } from '@/components/ui/reason-field';
import { StatusChip } from '@/components/ui/status-chip';
import { useToast } from '@/components/ui/use-toast';
import { formatDay, taka } from '@/lib/format';

/**
 * TRUST-FIRST-PAYMENTS TF-D6, TF-D7 (sketch O11, O13): whether the shop's plan and add-on payments turn on at their TrxID.
 * A rejection turns it off; the card names it, and "আবার চালু করুন" turns it back on after a confirm step with a reason.
 */
export function TrustCard({
  shopId,
  shopName,
}: {
  shopId: string;
  shopName: string;
}): React.JSX.Element | null {
  const { t } = useTranslation();
  const trust = useShopTrust(shopId);
  const [confirming, setConfirming] = useState(false);
  if (!trust.data) return null;
  const { on, rejected, restoredAt } = trust.data;
  return (
    <ConsoleCard>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[16px] font-semibold">{t('trustFirst.title')}</h3>
        {on ? (
          <StatusChip tone="ok">{t('trustFirst.on')}</StatusChip>
        ) : (
          <StatusChip tone="warn">{t('trustFirst.off')}</StatusChip>
        )}
      </div>
      <p className="mt-1.5 text-[14px] leading-[1.5] text-fg-muted">
        {!on && rejected
          ? t('trustFirst.offWhy', {
              d: formatDay(rejected.rejectedAt),
              a: taka(rejected.amount),
              kind: t(`paymentKinds.${rejected.kind}`),
              trx: rejected.transactionId ?? '—',
              note: rejected.note ?? '—',
            })
          : restoredAt
            ? t('trustFirst.restoredOn', { d: formatDay(restoredAt) })
            : t('trustFirst.onWhy')}
      </p>
      {!on ? (
        <div className="mt-3">
          <Button
            type="button"
            tone="outline"
            small
            fit
            onClick={() => {
              setConfirming(true);
            }}
          >
            {t('trustFirst.restore')}
          </Button>
        </div>
      ) : null}
      {confirming ? (
        <TrustRestorePanel
          shopId={shopId}
          shopName={shopName}
          onClose={() => {
            setConfirming(false);
          }}
        />
      ) : null}
    </ConsoleCard>
  );
}

/** TF-D7 (sketch O12): the confirm step, with the reason the platform audit keeps. */
function TrustRestorePanel({
  shopId,
  shopName,
  onClose,
}: {
  shopId: string;
  shopName: string;
  onClose: () => void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const toast = useToast();
  const restore = useRestoreTrust();
  const [reason, setReason] = useState('');
  return (
    <ActionPanel
      title={t('trustFirst.confirmTitle', { shop: shopName })}
      onClose={onClose}
      onCancel={onClose}
      actionLabel={t('trustFirst.restore')}
      pending={restore.isPending}
      canSubmit={reason.trim() !== ''}
      error={restore.isError ? errorMessage(restore.error, t) : null}
      onSubmit={() => {
        restore.mutate(
          { shopId, reason: reason.trim() },
          {
            onSuccess: () => {
              toast(t('trustFirst.restored', { shop: shopName }));
              onClose();
            },
          },
        );
      }}
    >
      <Consequence tone="ok">{t('trustFirst.confirmLead', { shop: shopName })}</Consequence>
      <ReasonField label={t('trustFirst.reason')} value={reason} onChange={setReason} />
    </ActionPanel>
  );
}
