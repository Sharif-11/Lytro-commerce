import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Permission } from '@lytronix/validators';
import { formatTaka } from '@lytronix/ui';
import { Banner } from '@/components/ui/banner';
import { allows } from '@/shell/hubs';
import { useShell } from '@/shell/shell-context';
import type { PaymentNotice } from './notices';

/** The add-on a payment paid for, in the language shown. */
function addonName(notice: PaymentNotice, language: string): string {
  const addon = notice.payment.addons[0];
  if (!addon) return '';
  return language === 'bn' ? addon.labelBn : addon.labelEn;
}

/**
 * A payment's state on Plan, Balance or Add-ons (the prototype's `plan-pending`, `plan-rejected`, `balance-pending`,
 * `balance-rejected`, `addons-checking`, `addons-rejected`): being checked, nothing changes until it is; or rejected,
 * quoting support's note, with Details, which opens the payment in Billing. A plan's or a top-up's being checked leads to
 * Billing to add a screenshot while none was sent (Slice 8.8, `p88-plan-pending`, `p88-balance-pending`).
 */
export function PaymentBanner({
  notice,
  about,
}: {
  notice: PaymentNotice;
  about: 'plan' | 'topUp' | 'addon';
}): React.JSX.Element {
  const { t, i18n } = useTranslation('money');
  const { slug, viewer } = useShell();
  const amount = formatTaka(notice.payment.amount);
  const name = addonName(notice, i18n.language);
  // TRUST-FIRST-PAYMENTS (sketch D3, D4, D6, D7): a plan or add-on turned on at its TrxID is on while it is checked, and
  // a rejection put it back.
  const trusted = Boolean(notice.payment.trustedAt);
  if (notice.state === 'checking') {
    const words = {
      plan: () => (trusted ? t('plTrustedNow', { amount }) : t('plPendingNow', { amount })),
      topUp: () => t('tuPending', { amount }),
      addon: () =>
        trusted ? t('aoTrustedOn', { amount, name }) : t('aoChecking', { amount, name }),
    };
    const shot =
      about !== 'addon' &&
      !trusted &&
      !notice.payment.evidenceSentAt &&
      allows(viewer, [about === 'topUp' ? Permission.BalanceManage : Permission.PaymentsManage]);
    return (
      <Banner
        tone="info"
        action={
          shot || (trusted && about === 'plan') ? (
            <Link
              to="/$shop/billing/$paymentId"
              params={{ shop: slug, paymentId: notice.payment.id }}
              className="text-primary"
            >
              {shot ? t('p88money.pendingShot') : t('blDetails')}
            </Link>
          ) : undefined
        }
      >
        {words[about]()}
      </Banner>
    );
  }
  const note = notice.payment.note ?? '';
  const words = {
    plan: () =>
      trusted ? t('plTrustedBack', { amount, note }) : t('plRejected', { amount, note }),
    topUp: () => t('tuRejected', { amount, note }),
    addon: () =>
      trusted
        ? t('aoTrustedBack', { amount, name, note })
        : t('aoRejected', { amount, name, note }),
  };
  return (
    <Banner
      tone="bad"
      action={
        <Link
          to="/$shop/billing/$paymentId"
          params={{ shop: slug, paymentId: notice.payment.id }}
          className="text-primary"
        >
          {t('blDetails')}
        </Link>
      }
    >
      {words[about]()}
    </Banner>
  );
}
