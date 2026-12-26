import type { ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import {
  creditsOf,
  LIMIT_WHEN_UNSET,
  type OverLimitKey,
  type PlanLimits,
  type PlanOverLimit,
} from '@lytronix/validators';
import { Icon } from '@/components/icon';
import { CreditsWords } from '@/components/over-limit';
import { Kv } from '@/components/ui/kv';
import { takaOfCredits } from '@/lib/over-limit';
import { inPlan, ofPlan } from '@/lib/plan-name-case';
import { useShell } from '@/shell/shell-context';
import { Slotted } from '@/views/orders/quota-lock';
import { slot } from '@/views/orders/quota-words';
import { fromCredits, type Held } from './over-limit-figures';
import { taka } from './words';

// OVER-QUOTA-ORDERS-DESIGN §3d, §3e (the owner, 2026-12-21: a smaller plan can always be picked, for its price plus the
// extra; and every renewal past the plan's limits pays the extra): the smaller plan's box (`oq-down`, `oq-down-pay`,
// `oq-down-half`, `oq-down-ok`) and the lines the renewal's sheet adds (`oq-renew`, `oq-renew-pay`, `oq-renew-3m`,
// `oq-trial-pay`). Final figures only: the server counts the extra and the payment (`overLimit`, `payTaka`). Decision 23
// (the owner, 2026-12-23): only top-up credits pay this fee, never a plan's own included credits, so the words name the
// top-up credits the server counted it against (`overLimit.credits`).

const limitOf = (limits: PlanLimits | undefined, key: 'products' | 'storage_mb' | 'staff') =>
  limits && key in limits ? (limits[key] ?? null) : LIMIT_WHEN_UNSET[key];

/** The extras the fee holds, in the order every screen lists them. */
const lineOf = (fee: PlanOverLimit, key: OverLimitKey) =>
  fee.lines.find((line) => line.key === key);

/**
 * The smaller plan's card, under its button (OQ-D3, OQ-D4): with something extra, one box -- a line per extra with the
 * way to lower it (the products that fit in green), what it costs a month while it stays, and how it is paid; with
 * nothing extra, each limit green as it fits.
 */
export function DowngradeFee({
  planName,
  price,
  fee,
  limits,
  held,
  planId,
}: {
  planName: string;
  /** The plan's price for the term, taka. */
  price: string;
  fee: PlanOverLimit | null;
  limits: PlanLimits | undefined;
  held: Held | null;
  planId: string;
}): React.JSX.Element | null {
  const { t, i18n } = useTranslation('money');
  const { slug } = useShell();
  const language = i18n.language;
  const into = inPlan(planName, language);
  const products = limitOf(limits, 'products');
  const storage = limitOf(limits, 'storage_mb');
  const seats = limitOf(limits, 'staff');
  const seeProducts = (
    <Link to="/$shop/products" params={{ shop: slug }} className={LINK}>
      {t('oq.dSeeProducts')} ›
    </Link>
  );
  const seeFiles = (
    <Link
      to="/$shop/usage/files"
      params={{ shop: slug }}
      search={{ plan: planId }}
      className={LINK}
    >
      {t('oq.dSeeFiles')} ›
    </Link>
  );
  const seeTeam = (
    <Link to="/$shop/team" params={{ shop: slug }} className={LINK}>
      {t('oq.dSeeTeam')} ›
    </Link>
  );
  const productsFit =
    held && products !== null
      ? t('oq.dProductsFit', { count: held.products, in: into, limit: products })
      : null;
  if (!fee || fee.lines.length === 0) {
    if (!held) return null;
    return (
      <ul className={`mt-2 ${LIST}`}>
        {productsFit ? <Line ok>{productsFit}</Line> : null}
        {storage !== null ? (
          <Line ok>
            {t('oq.dStorageFit', {
              held: held.storageMb.toLocaleString('en-US'),
              in: into,
              limit: storage.toLocaleString('en-US'),
            })}
          </Line>
        ) : null}
        {seats !== null ? (
          <Line ok>{t('oq.dStaffFit', { count: held.seats, in: into, limit: seats })}</Line>
        ) : null}
      </ul>
    );
  }
  const monthly = takaOfCredits(Math.round(creditsOf(fee.total) / Math.max(1, fee.months)));
  const perMonth = (amount: string) => takaOfCredits(Math.round(creditsOf(amount) / fee.months));
  const extraProducts = lineOf(fee, 'products');
  const extraMb = lineOf(fee, 'storage_mb');
  const extraSeats = lineOf(fee, 'staff');
  const pay = taka(String(Number(price) + Number(fee.payTaka)));
  // Decision 23: the top-up credits the fee was counted against.
  const haveFigure = creditsOf(fee.credits).toLocaleString('en-US');
  return (
    <div className="mt-2.5 rounded-[10px] border border-[#f2c46b] bg-[#fff8e6] px-3 py-2.5 text-[#3d2c00]">
      <ul className={LIST}>
        {extraProducts ? (
          <Line fee link={seeProducts}>
            <Slotted
              text={t('oq.dProducts', { count: extraProducts.extra, credits: slot('c') })}
              slots={{ c: <CreditsWords amount={perMonth(extraProducts.amount)} /> }}
            />
          </Line>
        ) : productsFit ? (
          <Line ok>{productsFit}</Line>
        ) : null}
        {extraMb ? (
          <Line fee link={seeFiles}>
            <Slotted
              text={t('oq.dMb', { mb: extraMb.extra.toLocaleString('en-US'), credits: slot('c') })}
              slots={{ c: <CreditsWords amount={perMonth(extraMb.amount)} /> }}
            />
          </Line>
        ) : null}
        {extraSeats ? (
          <Line fee link={seeTeam}>
            <Slotted
              text={t('oq.dSeats', { count: extraSeats.extra, credits: slot('c') })}
              slots={{ c: <CreditsWords amount={perMonth(extraSeats.amount)} /> }}
            />
          </Line>
        ) : null}
      </ul>
      <p className="mt-2 text-[13.5px] leading-[1.5]">
        <b>
          <Slotted
            text={t('oq.dMonthly', { credits: slot('c') })}
            slots={{ c: <CreditsWords amount={monthly} /> }}
          />
        </b>{' '}
        {fromCredits(fee)
          ? t('oq.dCovered', { have: haveFigure, of: ofPlan(planName, language), price: pay })
          : t('oq.dShort', { have: haveFigure, of: ofPlan(planName, language), price: pay })}
      </p>
    </div>
  );
}

const LIST = 'flex flex-col gap-2 text-[13.5px] leading-[1.45]';
const LINK = 'font-bold whitespace-nowrap text-primary no-underline';

/** One line of the box (the sketch's `.oq-todo li`): a plus for an extra, a green tick for what fits. */
function Line({
  ok = false,
  fee = false,
  link,
  children,
}: {
  ok?: boolean;
  fee?: boolean;
  link?: ReactNode;
  children: ReactNode;
}): React.JSX.Element {
  return (
    <li
      className={`flex flex-wrap items-start gap-1.5 ${ok ? 'text-[#14521a]' : fee ? 'text-[#3d2c00]' : ''}`}
    >
      <Icon
        name={ok ? 'check' : 'plus'}
        size={16}
        className={`mt-0.5 flex-none ${ok ? 'text-[#1b6b34]' : 'text-[#8a5d00]'}`}
      />
      <span className="min-w-0 flex-[1_1_140px]">{children}</span>
      {link}
    </li>
  );
}

/**
 * RF-2 (`oq-renew`, `oq-renew-pay`, `oq-renew-3m`, `oq-trial-pay`): the payment sheet's lines for a renewal or a plan
 * taken past its limits -- the plan, each extra in credits for the term, then from the credits or what the payment
 * adds, and what is due now; under them, the credits there are or why the extra is in the payment.
 */
export function RenewalLines({
  planName,
  term,
  price,
  amount,
  fee,
}: {
  planName: string;
  term: string;
  price: string;
  amount: string;
  fee: PlanOverLimit;
}): React.JSX.Element {
  const { t } = useTranslation('money');
  const covered = fromCredits(fee);
  const products = lineOf(fee, 'products');
  const mb = lineOf(fee, 'storage_mb');
  const seats = lineOf(fee, 'staff');
  // Decision 23: only the top-up credits may pay it.
  const haveCredits = creditsOf(fee.credits);
  return (
    <>
      <Kv label={term ? t('oq.rPlan', { plan: planName, term }) : planName} value={taka(price)} />
      {products ? (
        <Kv
          label={t('oq.rProducts', { count: products.extra })}
          value={<CreditsWords amount={products.amount} />}
        />
      ) : null}
      {mb ? (
        <Kv
          label={t('oq.rMb', { mb: mb.extra.toLocaleString('en-US') })}
          value={<CreditsWords amount={mb.amount} />}
        />
      ) : null}
      {seats ? (
        <Kv
          label={t('oq.rSeats', { count: seats.extra })}
          value={<CreditsWords amount={seats.amount} />}
        />
      ) : null}
      {covered ? (
        <Kv label={t('oq.rFromCredits')} value={<CreditsWords amount={fee.total} />} />
      ) : (
        <Kv label={t('oq.rForExtra')} value={taka(fee.payTaka)} />
      )}
      <Kv label={t('amountDue')} value={taka(amount)} total />
      {covered ? (
        <p className="text-[14px] text-neutral-700">
          <Slotted
            text={t('oq.rHave', { credits: slot('c') })}
            slots={{ c: <CreditsWords amount={fee.credits} /> }}
          />
        </p>
      ) : (
        <div className="flex items-start gap-2 rounded-[10px] bg-neutral-50 px-3 py-2.5 text-[13px] leading-[1.5] text-neutral-700">
          <Icon name="info" className="mt-0.5 flex-none" />
          <span>
            {haveCredits > 0
              ? t('oq.rShortNote', { have: haveCredits.toLocaleString('en-US') })
              : t('oq.rNoCredits')}
          </span>
        </div>
      )}
    </>
  );
}
