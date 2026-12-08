import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@lytronix/api-client';
import { CREDITS_PER_TAKA, CreditPot } from '@lytronix/validators';
import { SelectField, TextField } from '@lytronix/ui';
import { useAssignPlan, usePlans } from '@/api/plans';
import { useAdjustBalance, useRestoreShop, useSuspendShop } from '@/api/shops';
import { ActionPanel } from '@/components/ui/action-panel';
import { Consequence } from '@/components/ui/consequence';
import { KeyValue, KeyValues } from '@/components/ui/key-values';
import { ReasonField } from '@/components/ui/reason-field';
import { useToast } from '@/components/ui/use-toast';
import { credits, taka } from '@/lib/format';
import type { OperatorShop } from '@/types/operator';

interface ShopPanelProps {
  shop: OperatorShop;
  onClose: () => void;
}

/** LIF-24: the storefront goes offline; the owner keeps the dashboard and sees the reason. */
export function SuspendPanel({ shop, onClose }: ShopPanelProps): React.JSX.Element {
  const { t } = useTranslation();
  const suspend = useSuspendShop();
  const [reason, setReason] = useState('');
  return (
    <ActionPanel
      title={t('shop.suspendTitle', { shop: shop.shopName })}
      sub={`${shop.slug}.lytro.app`}
      onClose={onClose}
      actionLabel={t('shop.suspendButton')}
      danger
      pending={suspend.isPending}
      canSubmit={reason.trim() !== ''}
      error={suspend.isError ? errorMessage(suspend.error, t) : null}
      onSubmit={() => {
        suspend.mutate({ shopId: shop.id, reason: reason.trim() }, { onSuccess: onClose });
      }}
    >
      <Consequence tone="danger">{t('shop.suspendConsequence')}</Consequence>
      <ReasonField label={t('shop.suspendReason')} value={reason} onChange={setReason} />
    </ActionPanel>
  );
}

/** LIF-24: back within a minute; the suspension's own reason shown, and the reason for lifting it taken. */
export function RestorePanel({ shop, onClose }: ShopPanelProps): React.JSX.Element {
  const { t } = useTranslation();
  const toast = useToast();
  const restore = useRestoreShop();
  const [reason, setReason] = useState('');
  return (
    <ActionPanel
      title={t('shop.restoreTitle', { shop: shop.shopName })}
      onClose={onClose}
      actionLabel={t('shop.restoreButton')}
      pending={restore.isPending}
      canSubmit={reason.trim() !== ''}
      error={restore.isError ? errorMessage(restore.error, t) : null}
      onSubmit={() => {
        restore.mutate(
          { shopId: shop.id, reason: reason.trim() },
          {
            onSuccess: () => {
              toast(t('shop.restored'));
              onClose();
            },
          },
        );
      }}
    >
      <Consequence tone="ok">{t('shop.restoreConsequence')}</Consequence>
      <KeyValues>
        <KeyValue label={t('shop.suspendedFor')}>{shop.suspension?.reason ?? '—'}</KeyValue>
      </KeyValues>
      <ReasonField value={reason} onChange={setReason} />
    </ActionPanel>
  );
}

/** PREPAID-PLAN §5.1: the pot an adjustment moves, by the select's value. */
const POTS: Record<string, CreditPot | undefined> = {
  [CreditPot.TopUp]: CreditPot.TopUp,
  [CreditPot.Prepaid]: CreditPot.Prepaid,
};

/** BAL-12: a correction, not a refund; negative takes money off. */
export function AdjustPanel({ shop, onClose }: ShopPanelProps): React.JSX.Element {
  const { t } = useTranslation();
  const toast = useToast();
  const adjust = useAdjustBalance();
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [pot, setPot] = useState<CreditPot>(CreditPot.TopUp);
  // Whole credits, "−" or "-" to take some away; sent in taka (1 taka = 100 credits).
  const typed = Number(amount.trim().replace('−', '-'));
  const valid = amount.trim() !== '' && Number.isInteger(typed) && typed !== 0;
  const inTaka = valid ? typed / CREDITS_PER_TAKA : 0;
  return (
    <ActionPanel
      title={t('shop.adjustTitle')}
      sub={shop.shopName}
      onClose={onClose}
      actionLabel={t('shop.adjustButton')}
      pending={adjust.isPending}
      canSubmit={valid && reason.trim() !== ''}
      error={adjust.isError ? errorMessage(adjust.error, t) : null}
      onSubmit={() => {
        adjust.mutate(
          { shopId: shop.id, amount: inTaka, reason: reason.trim(), pot },
          {
            onSuccess: (entry) => {
              toast(t('shop.adjusted', { b: credits(entry.balanceAfter) }));
              onClose();
            },
          },
        );
      }}
    >
      <Consequence>{t('shop.adjustConsequence')}</Consequence>
      <TextField
        label={t('shop.adjustCredits')}
        name="amount"
        inputMode="numeric"
        autoComplete="off"
        required
        data-autofocus
        value={amount}
        onChange={(event) => {
          setAmount(event.target.value);
        }}
        hint={t('shop.adjustCreditsHint', {
          a: `${inTaka < 0 ? '−' : ''}${taka(Math.abs(inTaka))}`,
        })}
      />
      <SelectField
        label={t('shop.adjustPot')}
        name="pot"
        value={pot}
        onChange={(event) => {
          setPot(POTS[event.target.value] ?? CreditPot.TopUp);
        }}
      >
        <option value={CreditPot.TopUp}>{t('shop.potTopUp')}</option>
        <option value={CreditPot.Prepaid}>{t('shop.potPrepaid')}</option>
      </SelectField>
      <ReasonField value={reason} onChange={setReason} />
    </ActionPanel>
  );
}

/** PLN-17: on the plan now, without payment; with an expiry it lapses into grace on that date. */
export function AssignPanel({ shop, onClose }: ShopPanelProps): React.JSX.Element {
  const { t } = useTranslation();
  const toast = useToast();
  const plans = usePlans();
  const assign = useAssignPlan();
  const [planId, setPlanId] = useState(shop.planId ?? '');
  const [expiry, setExpiry] = useState('');
  const [reason, setReason] = useState('');
  const options = plans.data ?? [];
  const chosen = planId || options[0]?.id || '';
  return (
    <ActionPanel
      title={t('shop.assignTitle')}
      sub={shop.shopName}
      onClose={onClose}
      actionLabel={t('shop.assignButton')}
      pending={assign.isPending}
      canSubmit={chosen !== '' && reason.trim() !== ''}
      error={assign.isError ? errorMessage(assign.error, t) : null}
      onSubmit={() => {
        assign.mutate(
          {
            planId: chosen,
            tenantId: shop.id,
            expiry: expiry === '' ? undefined : new Date(expiry),
            reason: reason.trim(),
          },
          {
            onSuccess: () => {
              toast(
                t('shop.assigned', {
                  shop: shop.shopName,
                  plan: options.find((plan) => plan.id === chosen)?.name ?? '',
                }),
              );
              onClose();
            },
          },
        );
      }}
    >
      <Consequence>{t('shop.assignConsequence')}</Consequence>
      <SelectField
        label={t('shop.assignPlan')}
        name="plan"
        value={chosen}
        onChange={(event) => {
          setPlanId(event.target.value);
        }}
      >
        {options.map((plan) => (
          <option key={plan.id} value={plan.id}>
            {plan.name} v{plan.version}
            {plan.forSale ? '' : ` · ${t('shop.notForSale')}`}
          </option>
        ))}
      </SelectField>
      <TextField
        label={t('shop.expiry')}
        name="expiry"
        type="date"
        hint={t('shop.expiryHelp')}
        value={expiry}
        onChange={(event) => {
          setExpiry(event.target.value);
        }}
      />
      <ReasonField value={reason} onChange={setReason} />
    </ActionPanel>
  );
}
