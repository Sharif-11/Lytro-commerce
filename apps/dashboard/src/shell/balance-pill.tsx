import { useEffect, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useHome } from '@/api/home';
import { useShell } from './shell-context';
import { creditsOf } from '@lytronix/validators';
import { credits } from '@/lib/money';
import { CreditCoin } from '@/components/ui/credit-coin';

/** How long a tapped balance shows before it hides again, as bKash's does. */
export const BALANCE_SHOWN_MS = 5000;

/**
 * The balance in the top bar, as bKash shows it (the owner, 2026-11-19, the sketch's `bb-*`): hidden behind "ব্যালেন্স
 * দেখুন"; a tap shows it for 5 seconds, then it hides again; a tap on the amount while it shows opens Balance. Only the
 * balance, no word about it; its colour says it instead: amber when low (BAL-13, the line Home and the low-balance
 * email use), red at ৳0 or below. Only for whoever may see the balance: Home sends none otherwise.
 */
export function BalancePill({ size }: { size: 'sm' | 'lg' }): React.JSX.Element | null {
  const { t, i18n } = useTranslation('shell');
  const { slug } = useShell();
  const navigate = useNavigate();
  const balance = useHome().data?.balance ?? null;
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (!shown) return;
    const hide = window.setTimeout(() => {
      setShown(false);
    }, BALANCE_SHOWN_MS);
    return () => {
      window.clearTimeout(hide);
    };
  }, [shown]);

  if (balance === null) return null;
  const amount = Number(balance.amount);
  const tone =
    amount <= 0
      ? 'bg-danger-soft border-transparent text-danger-text'
      : balance.low
        ? 'bg-warning-soft border-transparent text-warning'
        : 'bg-surface border-line text-fg';
  // The credit icon (the owner 2026-12-12: two coins, sketch `ci-pill-b`) in place of the round "ক", 22 px on a computer
  // and 16 on a phone, with the sketch's padding around it: neutral-700, warning's when low, danger's at 0.
  const sized =
    size === 'lg'
      ? `h-10 gap-2 text-[14px] ${shown ? 'pr-2.5 pl-3.5' : 'pr-3.5 pl-2.5'}`
      : `mt-[3px] h-[26px] gap-[5px] self-start text-[12.5px] ${shown ? 'pr-1.5 pl-[9px]' : 'pr-[9px] pl-1.5'}`;
  const coinTone = amount <= 0 ? 'text-danger' : balance.low ? 'text-warning' : 'text-neutral-700';
  const tk = <CreditCoin size={size === 'lg' ? 22 : 16} className={coinTone} />;
  return (
    <button
      type="button"
      aria-label={
        shown ? `${t('balance')} ${credits(balance.amount, i18n.language)}` : t('seeBalance')
      }
      onClick={() => {
        if (shown) {
          void navigate({ to: '/$shop/balance', params: { shop: slug } });
        } else {
          setShown(true);
        }
      }}
      className={`inline-flex flex-none items-center rounded-full border font-semibold whitespace-nowrap transition-[padding] duration-200 ${sized} ${tone}`}
    >
      {shown ? (
        <>
          <span className="num" aria-live="polite">
            {creditsOf(balance.amount).toLocaleString('en-US')}
          </span>
          {tk}
        </>
      ) : (
        <>
          {tk}
          <span>{t('seeBalance')}</span>
        </>
      )}
    </button>
  );
}
