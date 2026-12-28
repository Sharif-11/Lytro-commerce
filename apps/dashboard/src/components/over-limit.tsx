import type { ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { buttonClass } from '@/components/ui/classes';
import { CreditCoin } from '@/components/ui/credit-coin';
import { Kv } from '@/components/ui/kv';
import { Sheet } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { credits } from '@/lib/money';
import { takaOfCredits, trialSheetTitle, type TrialLimit } from '@/lib/over-limit';
import { useShell } from '@/shell/shell-context';

// OVER-QUOTA-ORDERS-DESIGN §3a (the owner: "after exceeding quota we suggest upgrade or use or top up credit"): every
// prompt where a plan's limit is reached offers the same ways in the same order and words -- use credits (an OPEN padlock,
// OQ-16), "আপগ্রেড করুন", "ক্রেডিট টপ-আপ"; short of credits the top-up leads and the credits button stays, greyed (the
// sketch's `oqWays`). The figures are final credits only (the owner, 2026-12-16).

/** "🪙4,350 ক্রেডিট": the coin before the figure, the word after it (the sketch's `OQ_CR`). `amount` is taka. */
export function CreditsWords({ amount }: { amount: string | number }): React.JSX.Element {
  const { i18n } = useTranslation();
  const text = credits(amount, i18n.language);
  const space = text.indexOf(' ');
  return (
    <span>
      <span className="inline-flex items-center">
        <CreditCoin size={14} />
        <span className="num">{space < 0 ? text : text.slice(0, space)}</span>
      </span>
      {space < 0 ? null : text.slice(space)}
    </span>
  );
}

/** The same for whole credits, as a refusal's figures are. */
export function CreditCount({ count }: { count: number }): React.JSX.Element {
  return <CreditsWords amount={takaOfCredits(count)} />;
}

/** An unlock button's words after its OPEN padlock (OQ-16). */
export function Unlocking({ children }: { children: ReactNode }): React.JSX.Element {
  return (
    <>
      <Icon name="lockOpen" size={18} className="flex-none" />
      <span>{children}</span>
    </>
  );
}

const UPGRADE = 'upgrade';

/**
 * The three ways (the sketch's `oqWays`): `use` spends the credits; short, the top-up leads and `use` stays greyed. A
 * card wraps them in a row; a sheet stacks them full width.
 */
export function LimitWays({
  use,
  onUse,
  busy = false,
  short,
  stacked = false,
  className = '',
}: {
  /** The credits button's words, its padlock included. */
  use: ReactNode;
  onUse: () => void;
  busy?: boolean;
  short: boolean;
  stacked?: boolean;
  className?: string;
}): React.JSX.Element {
  const { t } = useTranslation('shell');
  const { slug } = useShell();
  const wide = stacked ? 'w-full' : '';
  const upgrade = (
    <Link
      key={UPGRADE}
      to="/$shop/plan"
      params={{ shop: slug }}
      className={`${buttonClass('outline')} ${wide} !text-fg`}
    >
      {t('oq.upgrade')}
    </Link>
  );
  const topUp = (lead: boolean) => (
    <Link
      key="top-up"
      to="/$shop/balance"
      params={{ shop: slug }}
      search={{ topup: 1 }}
      className={`${buttonClass(lead ? 'primary' : 'outline')} ${wide} ${lead ? '' : '!text-fg'}`}
    >
      {t('oq.topUp')}
    </Link>
  );
  const spend = (
    <Button
      key="use"
      tone={short ? 'outline' : 'primary'}
      wide={stacked}
      busy={busy}
      disabled={short}
      aria-disabled={short || undefined}
      onClick={onUse}
    >
      {use}
    </Button>
  );
  return (
    <div className={`mt-3 flex gap-2 ${stacked ? 'flex-col' : 'flex-wrap'} ${className}`}>
      {short ? [topUp(true), upgrade, spend] : [spend, upgrade, topUp(false)]}
    </div>
  );
}

/** The repeat line under a product or storage sheet's figures (the owner, 2026-12-22, decision 14). */
export function RepeatLine(): React.JSX.Element {
  const { t } = useTranslation('shell');
  return <p className="text-[14px] leading-[1.55] text-neutral-700">{t('oq.repeat')}</p>;
}

/** An add-on offered under the ways ("অনেক প্রোডাক্ট? +500 প্রোডাক্ট অ্যাড-অন · ৳149"), leading to its sheet. */
export interface LimitAddon {
  ask: string;
  label: string;
  /** The add-on's key (Add-ons' `?buy=`). */
  buy: string;
}

/**
 * The sheet a limit asks with (the sketch's `oqProductSheet`, `oqUploadSheet`, `oqSeatSheet`): its lines, "আপনার আছে",
 * the repeat line where the charge comes back at renewals, what short credits still need, the three ways, the add-ons
 * that apply and, for storage outside a product, the ask-once switch.
 */
export function LimitSheet({
  title,
  rows,
  balance,
  repeat,
  shortLine,
  note,
  use,
  onUse,
  busy,
  addons = [],
  after,
  failure,
  onClose,
}: {
  title: string;
  /** Its lines in whole credits; a total line is marked. */
  rows: { label: string; count: number; total?: boolean }[];
  balance: number;
  repeat: boolean;
  /** What short credits still need ("যোগ করতে আরও 300 ক্রেডিট লাগবে।"); null when they cover it. */
  shortLine: string | null;
  /** Under the repeat line: how the charge is taken, where a sheet says so (the import's, OQ-P3). */
  note?: string;
  use: ReactNode;
  onUse: () => void;
  busy: boolean;
  addons?: LimitAddon[];
  /** Under it all: the storage sheet's switch. */
  after?: ReactNode;
  /** The refusal of the last try, worded. */
  failure?: ReactNode;
  onClose: () => void;
}): React.JSX.Element {
  const { t } = useTranslation('shell');
  const { slug } = useShell();
  return (
    <Sheet open title={title} onClose={onClose}>
      {rows.map((row) => (
        <Kv
          key={row.label}
          label={row.label}
          value={<CreditCount count={row.count} />}
          total={row.total}
        />
      ))}
      <Kv label={t('oq.have')} value={<CreditCount count={balance} />} />
      {repeat ? <RepeatLine /> : null}
      {note ? <p className="mb-2.5 text-[15px] leading-[1.55] text-neutral-800">{note}</p> : null}
      {shortLine ? (
        <p className="mb-2.5 text-[15px] leading-[1.55] font-semibold text-[#8a1c12]">
          {shortLine}
        </p>
      ) : null}
      {failure}
      <LimitWays use={use} onUse={onUse} busy={busy} short={shortLine !== null} stacked />
      {addons.map((addon) => (
        <p key={addon.buy} className="mt-3 mb-2.5 text-[14px] leading-[1.55] text-neutral-700">
          {addon.ask}{' '}
          <Link
            to="/$shop/addons"
            params={{ shop: slug }}
            search={{ buy: addon.buy }}
            className="font-bold text-primary no-underline"
          >
            {addon.label}
          </Link>
        </p>
      ))}
      {after}
    </Sheet>
  );
}

/** The storage sheet's switch (OQ-S4): pay for uploads past the storage without asking each time; off by default. */
export function AskOnceSwitch({
  checked,
  disabled,
  onChange,
}: {
  checked: boolean;
  disabled: boolean;
  onChange: (next: boolean) => void;
}): React.JSX.Element {
  const { t } = useTranslation('shell');
  return (
    <div className="mt-2.5 flex items-start gap-3 border-t border-line pt-3">
      <Switch checked={checked} label={t('oq.askOnce')} disabled={disabled} onChange={onChange} />
      <span className="min-w-0 flex-1 text-[15px] leading-[1.4]">{t('oq.askOnce')}</span>
    </div>
  );
}

/**
 * A trial past its products, storage or seats (the owner, 2026-12-25; the sketch's `oq-p-trial`, `oq-s-trial`,
 * `oq-st-trial`): one way out, "প্ল্যান নিন" -- no credits, no repeat line, no add-on, no top-up, no upgrade. A product's
 * sheet says what was typed stays.
 */
export function TrialLimitSheet({
  trial,
  onClose,
}: {
  trial: TrialLimit;
  onClose: () => void;
}): React.JSX.Element {
  const { t } = useTranslation('shell');
  const { slug } = useShell();
  return (
    <Sheet open title={trialSheetTitle(trial, t)} onClose={onClose}>
      {trial.limit === 'products' ? (
        <p className="mb-2.5 text-[15px] leading-[1.55]">{t('oq.trialKeep')}</p>
      ) : null}
      <div className="mt-3 flex flex-col gap-2">
        <Link
          to="/$shop/plan"
          params={{ shop: slug }}
          className={`${buttonClass('primary')} w-full`}
        >
          {t('oq.choosePlan')}
        </Link>
      </div>
    </Sheet>
  );
}

/** Staff who may not spend the shop's credits (OQ-P6, decision 22): who to ask, and OK. */
export function AskOwnerSheet({
  title,
  body,
  onClose,
}: {
  title: string;
  body: string;
  onClose: () => void;
}): React.JSX.Element {
  const { t } = useTranslation('shell');
  return (
    <Sheet
      open
      title={title}
      onClose={onClose}
      footer={<Button onClick={onClose}>{t('oq.ok')}</Button>}
    >
      <p className="text-[15px] leading-[1.55]">{body}</p>
    </Sheet>
  );
}
