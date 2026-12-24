import { useState, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { creditsOf } from '@lytronix/validators';
import { useOverQuota, useUnlockAll } from '@/api/over-quota';
import { ErrorBanner } from '@/components/error-banner';
import { Icon, type IconName } from '@/components/icon';
import { CreditsWords, LimitWays, Unlocking } from '@/components/over-limit';
import { Button } from '@/components/ui/button';
import { buttonClass } from '@/components/ui/classes';
import { Dialog } from '@/components/ui/dialog';
import { credits } from '@/lib/money';
import { creditsFellShort, shortOf, takaOfCredits } from '@/lib/over-limit';
import { useShell } from '@/shell/shell-context';
import type { OverQuotaView } from '@/types/over-quota';
import { OQ_CARD, quotaWayOf, slot, unlockAllCost } from './quota-words';

// OVER-QUOTA-ORDERS-DESIGN §3 (approved by the owner 2026-12-22): an order that arrived past the plan's orders a month
// (or a trial's total) is masked -- items, totals and the district show, the customer's name, phone and address don't
// (OQ-2) -- and one unlock opens it at once for its credits, or the seller upgrades (OQ-3). A CLOSED padlock marks the
// lock, an OPEN one leads every unlock button (OQ-16, the owner: "thala not key").

/** Words with figures put in where the translation names them ("লাগবে {{need}}, আছে {{have}}।"). */
export function Slotted({
  text,
  slots,
}: {
  /** The translated words, each slot written as `\u0000name\u0000`. */
  text: string;
  slots: Record<string, ReactNode>;
}): React.JSX.Element {
  const parts = text.split('\u0000');
  return (
    <>
      {parts.map((part, index) =>
        index % 2 === 1 ? <span key={index}>{slots[part] ?? null}</span> : part,
      )}
    </>
  );
}

/** OQ-16 (the sketch's `.st.oq-st`): the closed padlock on a locked order's status, its row's and its page's. */
export function QuotaLockTag({ children }: { children: ReactNode }): React.JSX.Element {
  return (
    <span className="inline-flex h-[22px] items-center gap-1 rounded-full bg-[#fff0c8] px-2 text-[12px] font-semibold whitespace-nowrap text-[#5a3c00]">
      <Icon name="lock" size={14} />
      {children}
    </span>
  );
}

/** The card's head: the closed padlock and its title. */
export function OqHead({
  children,
  icon = 'lock',
}: {
  children: ReactNode;
  icon?: IconName;
}): React.JSX.Element {
  return (
    <div className="flex items-center gap-2 text-[16px] text-[#4a3200]">
      <Icon name={icon} size={18} className="flex-none text-[#8a5d00]" />
      <b>{children}</b>
    </div>
  );
}

/**
 * The card in the info banner's place (the sketch's `oqCard`): what is hidden, and the way out for this kind of shop --
 * unlock with credits, upgrade or top up; short of credits the top-up leads; staff are told to ask the owner; a trial
 * takes a plan (OQ-5, OQ-15).
 */
export function QuotaLockCard({
  summary,
  onUnlock,
}: {
  summary: OverQuotaView;
  onUnlock: () => void;
}): React.JSX.Element {
  const { t, i18n } = useTranslation('orders');
  const { t: shell } = useTranslation('shell');
  const { slug } = useShell();
  const way = quotaWayOf(summary);
  const quota = summary.orders.quota ?? 0;
  const unlock = credits(summary.rates.unlock, i18n.language);
  const body = summary.orders.trial
    ? t('oq.trialBody', { count: quota })
    : t('oq.body', { count: quota });
  return (
    <div className={OQ_CARD}>
      <OqHead>{t('oq.title')}</OqHead>
      <p className="mt-2 text-[14.5px] leading-[1.55]">{body}</p>
      {way === 'trial' ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <Link to="/$shop/plan" params={{ shop: slug }} className={buttonClass('primary')}>
            {shell('oq.choosePlan')}
          </Link>
        </div>
      ) : way === 'staff' ? (
        <p className="mt-2 text-[13.5px] leading-[1.55] text-[#4a3a14]">{t('oq.askOwner')}</p>
      ) : way === 'low' ? (
        <>
          <p className="mt-2 text-[13.5px] leading-[1.55] text-[#4a3a14]">
            <Slotted
              text={t('oq.needs', { need: slot('need'), have: slot('have') })}
              slots={{
                need: <CreditsWords amount={summary.rates.unlock} />,
                have: <CreditsWords amount={summary.credits} />,
              }}
            />
          </p>
          <LimitWays
            short
            use={<Unlocking>{t('oq.unlock', { credits: unlock })}</Unlocking>}
            onUse={onUnlock}
          />
        </>
      ) : (
        <>
          <LimitWays
            short={false}
            use={<Unlocking>{t('oq.unlock', { credits: unlock })}</Unlocking>}
            onUse={onUnlock}
          />
          <p className="mt-2 text-[13.5px] leading-[1.55] text-[#4a3a14]">
            {shell('oq.have')} <CreditsWords amount={summary.credits} /> · {t('oq.fake')}
          </p>
        </>
      )}
    </div>
  );
}

/** "অর্ডারটি আনলক করবেন?" (the sketch's `oq-unlock`): the credits, what is left, no refund. */
export function UnlockDialog({
  open,
  title,
  cost,
  have,
  action,
  busy,
  failure,
  onYes,
  onClose,
}: {
  open: boolean;
  title: string;
  /** Taka. */
  cost: string;
  have: string;
  action: string;
  busy: boolean;
  failure: unknown;
  onYes: () => void;
  onClose: () => void;
}): React.JSX.Element {
  const { t } = useTranslation('orders');
  const left = takaOfCredits(Math.max(0, creditsOf(have) - creditsOf(cost)));
  return (
    <Dialog
      open={open}
      title={title}
      onClose={onClose}
      actions={
        <>
          <Button tone="outline" onClick={onClose}>
            {t('oq.no')}
          </Button>
          <Button busy={busy} onClick={onYes}>
            <Unlocking>{action}</Unlocking>
          </Button>
        </>
      }
    >
      <p className="leading-[1.55]">
        <Slotted
          text={t('oq.confirm', { cost: slot('cost'), left: slot('left') })}
          slots={{ cost: <CreditsWords amount={cost} />, left: <CreditsWords amount={left} /> }}
        />
      </p>
      {failure && !creditsFellShort(failure) ? (
        <div className="mt-3">
          <ErrorBanner error={failure} />
        </div>
      ) : null}
    </Dialog>
  );
}
/**
 * Every locked order opened at once (OQ-12, the sketch's `oq-unlock-all`): the confirm with the total and what is left,
 * from the list's line and Home's card.
 */
export function UnlockAllDialog({
  summary,
  open,
  onClose,
}: {
  summary: OverQuotaView;
  open: boolean;
  onClose: () => void;
}): React.JSX.Element {
  const { t, i18n } = useTranslation('orders');
  const { showToast } = useShell();
  const all = useUnlockAll();
  const count = summary.orders.locked;
  const total = takaOfCredits(creditsOf(summary.rates.unlock) * count);
  const words = credits(total, i18n.language);
  return (
    <UnlockDialog
      open={open}
      title={t('oq.askAll', { count })}
      cost={total}
      have={summary.credits}
      action={t('oq.unlockAll', { credits: words })}
      busy={all.isPending}
      failure={all.error}
      onYes={() => {
        all.mutate(
          { credits: creditsOf(total) },
          {
            onSuccess: (done) => {
              onClose();
              showToast(
                t('oq.unlockedAll', {
                  count: done.unlocked,
                  credits: credits(done.charged, i18n.language),
                }),
              );
            },
            onError: (error) => {
              if (creditsFellShort(error)) onClose();
            },
          },
        );
      }}
      onClose={() => {
        all.reset();
        onClose();
      }}
    />
  );
}

/**
 * The list's line on top (OQ-13, the sketch's `.oq-top`): how many are locked, the month's quota used, and "সব আনলক"
 * (or a trial's "প্ল্যান নিন"); nothing for staff who can't spend the credits but the count.
 */
export function QuotaTopLine({ summary }: { summary: OverQuotaView }): React.JSX.Element | null {
  const { t } = useTranslation('orders');
  const { t: shell } = useTranslation('shell');
  const { slug } = useShell();
  const [asking, setAsking] = useState(false);
  const count = summary.orders.locked;
  if (count === 0) return null;
  const quota = summary.orders.quota ?? 0;
  const way = quotaWayOf(summary);
  // Credits short of them all: the top-up in its place (§3a: short, the top-up leads).
  const coversAll = !shortOf(summary.credits, unlockAllCost(summary));
  const spends = (way === 'paid' || way === 'low') && coversAll;
  return (
    <div className="flex items-center gap-2 rounded-[10px] bg-[#fff8e6] px-3 py-2.5 text-[14px] leading-[1.45] text-[#3d2c00]">
      <Icon name="lock" size={16} className="flex-none text-[#8a5d00]" />
      <span className="min-w-0 flex-1">
        <b>{t('oq.topCount', { count })}</b> ·{' '}
        {summary.orders.trial
          ? t('oq.topTrial', { count: quota })
          : t('oq.topMonth', { count: quota })}
      </span>
      {way === 'trial' ? (
        <Link
          to="/$shop/plan"
          params={{ shop: slug }}
          className="font-bold whitespace-nowrap text-primary no-underline"
        >
          {shell('oq.choosePlan')}
        </Link>
      ) : spends ? (
        <button
          type="button"
          className="font-bold whitespace-nowrap text-primary"
          onClick={() => {
            setAsking(true);
          }}
        >
          {t('oq.unlockAllShort')}
        </button>
      ) : way === 'paid' || way === 'low' ? (
        <Link
          to="/$shop/balance"
          params={{ shop: slug }}
          search={{ topup: 1 }}
          className="font-bold whitespace-nowrap text-primary no-underline"
        >
          {shell('oq.topUp')}
        </Link>
      ) : null}
      {spends && asking ? (
        <UnlockAllDialog
          summary={summary}
          open={asking}
          onClose={() => {
            setAsking(false);
          }}
        />
      ) : null}
    </div>
  );
}

/**
 * Home's card (OQ-12, the sketch's `oq-home`) once anything is locked: the month's quota used and how many wait, that
 * orders keep coming, and the ways out -- every locked order for their credits (the dialog first), upgrade, top up.
 * A trial takes a plan; staff who can't spend the credits are told who can.
 */
export function QuotaHomeCard({
  className = '',
}: {
  className?: string;
}): React.JSX.Element | null {
  const { t, i18n } = useTranslation('orders');
  const { t: shell } = useTranslation('shell');
  const { slug } = useShell();
  const summary = useOverQuota().data;
  const [asking, setAsking] = useState(false);
  if (!summary || summary.orders.locked === 0) return null;
  const count = summary.orders.locked;
  const quota = summary.orders.quota ?? 0;
  const way = quotaWayOf(summary);
  const total = unlockAllCost(summary);
  const short = shortOf(summary.credits, total);
  return (
    <div className={`${OQ_CARD} ${className}`}>
      <OqHead>
        {summary.orders.trial
          ? t('oq.homeTrialTitle', { count: quota, locked: count })
          : t('oq.homeTitle', { count: quota, locked: count })}
      </OqHead>
      <p className="mt-2 text-[14.5px] leading-[1.55]">{t('oq.homeBody')}</p>
      {way === 'trial' ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <Link to="/$shop/plan" params={{ shop: slug }} className={buttonClass('primary')}>
            {shell('oq.choosePlan')}
          </Link>
        </div>
      ) : way === 'staff' ? (
        <p className="mt-2 text-[13.5px] leading-[1.55] text-[#4a3a14]">{t('oq.staffHome')}</p>
      ) : (
        <>
          <LimitWays
            short={short}
            use={
              <Unlocking>{t('oq.unlockAll', { credits: credits(total, i18n.language) })}</Unlocking>
            }
            onUse={() => {
              setAsking(true);
            }}
          />
          <p className="mt-2 text-[13.5px] leading-[1.55] text-[#4a3a14]">
            {shell('oq.have')} <CreditsWords amount={summary.credits} />
          </p>
          {asking ? (
            <UnlockAllDialog
              summary={summary}
              open={asking}
              onClose={() => {
                setAsking(false);
              }}
            />
          ) : null}
        </>
      )}
    </div>
  );
}
