import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useShell } from '@/shell/shell-context';
import type { HomeFunnelFigures, HomeView } from '@/types/home';

const STEPS = ['people', 'form', 'phone', 'confirm', 'orders'] as const;

/** MO-6's one hint at most: few reached the form, or phones given with no orders; nothing otherwise. */
function hintOf(figures: HomeFunnelFigures): 'forms' | 'phones' | null {
  if (figures.people >= 20 && figures.form * 10 < figures.people) return 'forms';
  if (figures.phone >= 3 && figures.orders * 2 < figures.phone) return 'phones';
  return null;
}

/**
 * MORE-ORDERS-PLAN MO-6 (the owner, 2026-12-07; the sketch's `mo2-home`, `mo2-home-phones`, `mo2-home-today`,
 * `mo2-home-none`): from visit to order, after the day's figures -- who opened the shop, the order form, gave a phone,
 * tapped confirm, and the orders placed -- today or over 7 days, with one hint where it breaks. Nobody in 7 days: a line
 * to share a link. The seller's first visits number; their own and their staff's visits are never in it.
 */
export function FunnelCard({
  home,
  shareTarget,
}: {
  home: HomeView;
  /** The shop-link card's id, scrolled to by "লিংক শেয়ার করুন". */
  shareTarget: string;
}): React.JSX.Element | null {
  const { t } = useTranslation('home');
  const { slug } = useShell();
  const [span, setSpan] = useState<'today' | 'week'>('week');
  const funnel = home.funnel;
  if (!funnel) return null;

  if (funnel.week.people === 0) {
    return (
      <Card className="flex flex-col gap-3">
        <div className="flex items-start gap-3">
          <span className="flex size-10 flex-none items-center justify-center rounded-[12px] bg-primary-soft text-primary">
            <Icon name="users" />
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <b className="text-[16px] leading-[1.35] font-semibold">{t('fnNoneT')}</b>
            <span className="text-[14px] text-fg-muted">{t('fnNoneB')}</span>
          </div>
        </div>
        <div>
          <Button
            onClick={() => {
              document
                .getElementById(shareTarget)
                ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }}
          >
            <Icon name="share" />
            {t('fnShare')}
          </Button>
        </div>
      </Card>
    );
  }

  const figures = funnel[span];
  const max = Math.max(figures.people, 1);
  const hint = hintOf(figures);
  return (
    <Card className="flex flex-col gap-3" aria-label={t(span === 'week' ? 'fnWeekT' : 'fnTodayT')}>
      <div className="flex items-start gap-3">
        <span className="flex size-10 flex-none items-center justify-center rounded-[12px] bg-primary-soft text-primary">
          <Icon name="trend" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <b className="text-[16px] leading-[1.35] font-semibold">
            {t(span === 'week' ? 'fnWeekT' : 'fnTodayT')}
          </b>
          {funnel.topChannel ? (
            <span className="text-[14px] text-fg-muted">
              {t('fnMostly', { from: t(`fnFrom_${funnel.topChannel}`) })}
            </span>
          ) : null}
        </div>
        <div
          role="group"
          aria-label={t('fnSpan')}
          className="flex flex-none overflow-hidden rounded-full border border-line"
        >
          {(['today', 'week'] as const).map((each) => (
            <button
              key={each}
              type="button"
              aria-pressed={span === each}
              onClick={() => {
                setSpan(each);
              }}
              className="px-2.5 py-1 text-[13px] text-neutral-700 aria-pressed:bg-primary aria-pressed:font-semibold aria-pressed:text-white"
            >
              {t(each === 'today' ? 'fnToday' : 'fnWeek')}
            </button>
          ))}
        </div>
      </div>
      <dl className="flex flex-col gap-2.5">
        {STEPS.map((step) => (
          <div
            key={step}
            className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto] items-center gap-2.5 text-[14px]"
          >
            <dt className="text-fg">{t(`fnStep_${step}`)}</dt>
            <span className="h-2.5 overflow-hidden rounded-full bg-neutral-100" aria-hidden="true">
              <i
                className="block h-full rounded-full bg-primary"
                style={{
                  // Never past the card: orders can outnumber counted visitors (own visits aren't counted, MO-6).
                  width: `${String(Math.min(100, Math.max(2, Math.round((figures[step] / max) * 100))))}%`,
                }}
              />
            </span>
            <dd className="num min-w-[52px] text-right font-semibold">
              {t(step === 'orders' ? 'fnOrdersN' : 'fnPeopleN', { count: figures[step] })}
            </dd>
          </div>
        ))}
      </dl>
      {hint ? (
        <div className="flex items-start gap-2 rounded-[10px] bg-[#fff8e6] px-3 py-2.5 text-[14px] leading-[1.5] text-fg">
          <span className="mt-0.5 flex-none text-warning">
            <Icon name="info" />
          </span>
          <span>
            {hint === 'forms'
              ? t('fnHintForms')
              : t('fnHintPhones', { count: figures.phone - figures.orders })}
            {hint === 'phones' ? (
              <>
                {' '}
                <Link
                  to="/$shop/orders/incomplete"
                  params={{ shop: slug }}
                  className="font-semibold text-primary"
                >
                  {t('fnSeeIncomplete')}
                </Link>
              </>
            ) : null}
          </span>
        </div>
      ) : null}
      <p className="border-t border-line pt-2.5 text-[13px] text-neutral-700">{t('fnFoot')}</p>
    </Card>
  );
}
