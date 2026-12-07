import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { errorMessage } from '@lytronix/api-client';
import { PlanPaymentKind, TenantState } from '@lytronix/validators';
import { useRejectPayment } from '@/api/payment-queue';
import { ActionPanel } from '@/components/ui/action-panel';
import { Consequence } from '@/components/ui/consequence';
import { ReasonField } from '@/components/ui/reason-field';
import { useToast } from '@/components/ui/use-toast';
import { formatDay, taka } from '@/lib/format';
import { amountOf } from '@/lib/payment-amounts';
import type { QueuedPayment } from '@/types/operator';
import { usePlanWords } from './use-plan-words';

const BOLD = { b: <b className="font-semibold" /> };

/**
 * TRUST-FIRST-PAYMENTS (sketch O3 to O6): rejecting a payment turned on at its TrxID says what stops -- the plan back to
 * the trial or the plan it was, a renewal's month taken back, an upgrade's bigger plan, an add-on -- before the note.
 */
function TrustedRejectWords({ payment }: { payment: QueuedPayment }): React.JSX.Element {
  const { t } = useTranslation();
  const { planOf } = usePlanWords();
  const shop = payment.shopName;
  const before = payment.trustBefore ?? null;
  const until = before?.periodEnd ? formatDay(before.periodEnd) : '—';
  const ended = before?.periodEnd ? new Date(before.periodEnd).getTime() <= Date.now() : false;
  if (payment.kind === PlanPaymentKind.Addon) {
    const addon = payment.addons[0];
    const name = addon ? addon.labelBn : '';
    return <Trans i18nKey="queue.trustRejectAddon" values={{ shop, name }} components={BOLD} />;
  }
  if (payment.kind === PlanPaymentKind.Upgrade) {
    return (
      <Trans
        i18nKey="queue.trustRejectUpgrade"
        values={{
          shop,
          from: planOf(payment.planId)?.name ?? '',
          to: planOf(before?.planId ?? null)?.name ?? '',
          until,
        }}
        components={BOLD}
      />
    );
  }
  if (payment.kind === PlanPaymentKind.Renewal) {
    return (
      <Trans
        i18nKey={ended ? 'queue.trustRejectRenewalEnded' : 'queue.trustRejectRenewal'}
        values={{ shop, until, state: before ? t(`states.${before.state}`) : '' }}
        components={BOLD}
      />
    );
  }
  return before?.state === TenantState.Trial ? (
    <Trans i18nKey="queue.trustRejectTrial" values={{ shop, until }} components={BOLD} />
  ) : (
    <Trans
      i18nKey="queue.trustRejectPlan"
      values={{ shop, state: before ? t(`states.${before.state}`) : '' }}
      components={BOLD}
    />
  );
}

/** Nothing is credited; the seller reads the note and can submit again. */
export function RejectPanel({
  payment,
  onClose,
  onBack,
}: {
  payment: QueuedPayment;
  onClose: () => void;
  onBack: () => void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const toast = useToast();
  const reject = useRejectPayment();
  const [note, setNote] = useState('');

  function submit(): void {
    reject.mutate(
      { id: payment.id, note: note.trim() },
      {
        onSuccess: () => {
          toast(t('queue.rejected'));
          onClose();
        },
      },
    );
  }

  return (
    <ActionPanel
      title={t('queue.rejectTitle')}
      sub={`${payment.shopName} · ${taka(amountOf(payment))} · ${payment.transactionId ?? '—'}`}
      onClose={onClose}
      onCancel={onBack}
      actionLabel={t('queue.rejectButton')}
      danger
      pending={reject.isPending}
      canSubmit={note.trim() !== ''}
      error={reject.isError ? errorMessage(reject.error, t) : null}
      onSubmit={submit}
    >
      <Consequence tone="danger">
        {payment.trustedAt ? <TrustedRejectWords payment={payment} /> : t('queue.rejectLead')}
      </Consequence>
      <ReasonField
        label={t('queue.rejectNote')}
        placeholder={t('queue.rejectHint')}
        value={note}
        onChange={setNote}
      />
    </ActionPanel>
  );
}
