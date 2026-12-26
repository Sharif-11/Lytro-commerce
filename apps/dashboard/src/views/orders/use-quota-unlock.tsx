import { useState, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useOverQuota, useUnlockOrder } from '@/api/over-quota';
import { Unlocking } from '@/components/over-limit';
import { Button } from '@/components/ui/button';
import { buttonClass } from '@/components/ui/classes';
import { credits } from '@/lib/money';
import { creditsFellShort } from '@/lib/over-limit';
import { useShell } from '@/shell/shell-context';
import type { Order } from '@/types/orders';
import type { OverQuotaView } from '@/types/over-quota';
import { QuotaLockCard, UnlockDialog } from './quota-lock';
import { quotaWayOf } from './quota-words';

/**
 * One locked order's way out on its own page: the card, the bar's button (unlock, top up, a plan, or nothing for staff),
 * the confirm and the toast "অর্ডার আনলক হয়েছে · 1,000 ক্রেডিট কাটা হয়েছে" (`oq-unlocked`).
 */
export function useQuotaUnlock(
  order: Order,
  /** Only a quota-locked order reads the summary. */
  on: boolean,
): {
  summary: OverQuotaView | undefined;
  card: ReactNode;
  bar: ReactNode;
  dialog: ReactNode;
} {
  const { t, i18n } = useTranslation('orders');
  const { t: shell } = useTranslation('shell');
  const { slug, showToast } = useShell();
  const summary = useOverQuota({ enabled: on }).data;
  const unlock = useUnlockOrder(order.id);
  const [asking, setAsking] = useState(false);
  const way = quotaWayOf(summary);
  const cost = summary?.rates.unlock ?? '0';
  const words = credits(cost, i18n.language);
  const open = () => {
    unlock.reset();
    setAsking(true);
  };
  const card = summary ? <QuotaLockCard summary={summary} onUnlock={open} /> : null;
  const bar =
    way === 'trial' ? (
      <Link to="/$shop/plan" params={{ shop: slug }} className={buttonClass('primary')}>
        {shell('oq.choosePlan')}
      </Link>
    ) : way === 'low' ? (
      <Link
        to="/$shop/balance"
        params={{ shop: slug }}
        search={{ topup: 1 }}
        className={buttonClass('primary')}
      >
        {shell('oq.topUp')}
      </Link>
    ) : way === 'paid' ? (
      <Button onClick={open}>
        <Unlocking>{t('oq.unlock', { credits: words })}</Unlocking>
      </Button>
    ) : null;
  const dialog = summary ? (
    <UnlockDialog
      open={asking}
      title={t('oq.askOne')}
      cost={cost}
      have={summary.credits}
      action={t('oq.unlock', { credits: words })}
      busy={unlock.isPending}
      failure={unlock.error}
      onYes={() => {
        unlock.mutate(undefined, {
          onSuccess: () => {
            setAsking(false);
            showToast(t('oq.unlocked', { credits: words }));
          },
          onError: (error) => {
            // Credits spent elsewhere meanwhile: the card says so now, with the top-up leading.
            if (creditsFellShort(error)) setAsking(false);
          },
        });
      }}
      onClose={() => {
        setAsking(false);
      }}
    />
  ) : null;
  return { summary, card, bar, dialog };
}
