import { useTranslation } from 'react-i18next';
import {
  VISIT_CHANNELS,
  VISIT_PAGE_KINDS,
  type VisitChannel,
  type VisitPageKind,
} from '@lytronix/validators';
import { useShopVisits } from '@/api/shops';
import { ConsoleCard } from '@/components/ui/console-page';
import { LoadFailed } from '@/components/ui/load-failed';
import { StatusChip } from '@/components/ui/status-chip';
import { useAgo } from '@/lib/format';
import type { ShopVisits } from '@/types/shop-figures';

const SECTION =
  'mt-3.5 mb-1.5 flex items-center gap-2 text-[13px] font-semibold text-neutral-700 first:mt-0';
const figure = (n: number): string => n.toLocaleString('en-US');

/** A day's label as the console writes dates: 18 Nov. */
function dayLabel(day: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(`${day}T00:00:00Z`));
}

function Bar({
  label,
  value,
  most,
  today = false,
}: {
  label: string;
  value: number;
  most: number;
  today?: boolean;
}): React.JSX.Element {
  const width = most > 0 ? Math.max(2, Math.round((value / most) * 100)) : 2;
  return (
    <div className="grid grid-cols-[minmax(0,130px)_1fr_44px] items-center gap-2.5 py-[3px] text-[13px]">
      <span className={`truncate text-ink ${today ? 'font-bold' : ''}`}>{label}</span>
      <span className="h-2 overflow-hidden rounded bg-neutral-100">
        <i
          className={`block h-full rounded ${today ? 'bg-brand-400' : 'bg-brand-600'}`}
          style={{ width: `${String(width)}%` }}
        />
      </span>
      <span
        className={`text-right font-semibold text-ink tabular-nums ${today ? 'font-bold' : ''}`}
      >
        {figure(value)}
      </span>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="text-[12px] font-semibold tracking-[0.04em] text-fg-muted uppercase bn:text-[13px] bn:tracking-normal bn:normal-case">
        {label}
      </span>
      <span className="text-[15px] font-semibold [overflow-wrap:anywhere]">{children}</span>
    </div>
  );
}

/** Those with any, most first. */
function counted<K extends string>(names: readonly K[], counts: Record<K, number>): [K, number][] {
  return names
    .map((name): [K, number] => [name, counts[name]])
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1]);
}

function Figures({ visits }: { visits: ShopVisits }): React.JSX.Element {
  const { t } = useTranslation();
  const ago = useAgo();
  const most = Math.max(...visits.days.map((each) => each.views), 0);
  const channels = counted<VisitChannel>(VISIT_CHANNELS, visits.channels);
  const kinds = counted<VisitPageKind>(VISIT_PAGE_KINDS, visits.kinds);
  const topProduct = visits.products[0]?.views ?? 0;
  const funnel = visits.funnel;
  const steps: [string, number][] = [
    [t('visits.funnelPeople'), funnel.people],
    [t('visits.funnelForm'), funnel.form],
    [t('visits.funnelPhone'), funnel.phone],
    [t('visits.funnelConfirm'), funnel.confirm],
    [t('visits.funnelOrders'), funnel.orders],
  ];
  return (
    <>
      <div className="mt-2 mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Fact label={t('visits.views')}>
          <span className="tabular-nums">{figure(visits.views)}</span>
        </Fact>
        <Fact label={t('visits.peopleLabel')}>
          <span className="tabular-nums">{figure(visits.people)}</span>
        </Fact>
        <Fact label={t('visits.orders')}>
          <span className="tabular-nums">{figure(visits.orders)}</span>
        </Fact>
        <Fact label={t('visits.lastVisit')}>
          {visits.lastVisitAt ? t('visits.ago', { t: ago(visits.lastVisitAt) }) : '—'}
        </Fact>
      </div>
      {/* MORE-ORDERS-PLAN MO-6, MO-4 (`mo2-vc-shop`): the funnel, then the incomplete orders now and made into orders. */}
      <div className={SECTION}>{t('visits.funnelTitle')}</div>
      {steps.map(([label, n]) => (
        <Bar key={label} label={label} value={n} most={funnel.people} />
      ))}
      <div className="mt-1.5 mb-3.5 text-[12px] text-neutral-700">
        {t('visits.incompleteLine', {
          now: figure(visits.incomplete.now),
          made: figure(visits.incomplete.converted),
        })}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6">
        <div>
          <div className={SECTION}>
            {t('visits.byDay')}
            <span className="rounded-full bg-success-soft px-2 py-px text-[12px] font-semibold text-success">
              {t('visits.live')}
            </span>
          </div>
          {visits.days.map((each, index) => {
            const today = index === visits.days.length - 1;
            return (
              <Bar
                key={each.day}
                label={today ? t('visits.today') : dayLabel(each.day)}
                value={each.views}
                most={most}
                today={today}
              />
            );
          })}
        </div>
        <div>
          <div className={SECTION}>{t('visits.from')}</div>
          {channels.map(([channel, n]) => (
            <Bar
              key={channel}
              label={t(`visits.channels.${channel}`)}
              value={n}
              most={channels[0]?.[1] ?? 0}
            />
          ))}
          <div className={SECTION}>{t('visits.pages')}</div>
          {kinds.map(([kind, n]) => (
            <Bar key={kind} label={t(`visits.kinds.${kind}`)} value={n} most={kinds[0]?.[1] ?? 0} />
          ))}
          {visits.products.length > 0 ? (
            <>
              <div className={SECTION}>{t('visits.products')}</div>
              {visits.products.map((product) => (
                <Bar
                  key={product.productId}
                  label={product.name ?? t('visits.deletedProduct')}
                  value={product.views}
                  most={topProduct}
                />
              ))}
            </>
          ) : null}
        </div>
      </div>
      <div className="mt-2.5 text-[13px] text-neutral-700">{t('visits.cardNote')}</div>
    </>
  );
}

/**
 * VISIT-COUNTER-PLAN VC-10 (the sketch's `vc-shop`, `vc-shop-none`): the shop's storefront visits over the last 14 days,
 * today's live -- page views, different people, the orders placed beside them, the last visit, each day, where they came
 * from, which pages and the most viewed products -- and whether Facebook fetched a link's preview. Not counted: bots,
 * the Lytro team, and the shop's owner and staff.
 */
export function VisitsCard({ shopId }: { shopId: string }): React.JSX.Element {
  const { t } = useTranslation();
  const ago = useAgo();
  const visits = useShopVisits(shopId);
  const data = visits.data;
  const shared =
    data && data.previews > 0 ? (
      <StatusChip tone="ok">
        {t('visits.cardShared', {
          n: figure(data.previews),
          t: data.lastPreviewAt ? ago(data.lastPreviewAt) : '—',
        })}
      </StatusChip>
    ) : data ? (
      <StatusChip tone="mute" plain>
        {t('visits.cardNotShared')}
      </StatusChip>
    ) : null;
  return (
    <ConsoleCard>
      <div className="mb-1 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[16px] font-semibold">{t('visits.card')}</h2>
        {shared}
      </div>
      {visits.isError ? (
        <LoadFailed
          onRetry={() => {
            void visits.refetch();
          }}
        />
      ) : !data ? (
        <span className="skel h-24! w-full" />
      ) : data.views === 0 ? (
        <div className="mt-2 flex flex-col gap-1 rounded-[8px] border border-line bg-neutral-50 px-3.5 py-3">
          <b className="text-[15px]">{t('visits.noneTitle')}</b>
          <span className="text-[14px] text-neutral-700">
            {data.previews > 0 ? t('visits.noneShared') : t('visits.noneText')}
          </span>
        </div>
      ) : (
        <Figures visits={data} />
      )}
    </ConsoleCard>
  );
}
