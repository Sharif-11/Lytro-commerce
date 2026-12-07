import { useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { formatTaka } from '@lytronix/ui';
import {
  DeliveryChoice,
  Permission,
  phoneShownInternational,
  type IncompleteOrderView,
} from '@lytronix/validators';
import {
  useDismissIncomplete,
  useIncompleteOrder,
  useIncompleteOrders,
} from '@/api/incomplete-orders';
import { ErrorBanner } from '@/components/error-banner';
import { Icon } from '@/components/icon';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { buttonClass } from '@/components/ui/classes';
import { SearchField } from '@/components/ui/search-field';
import { EmptyState } from '@/components/ui/empty-state';
import { Kv } from '@/components/ui/kv';
import { SkeletonRows } from '@/components/ui/skeleton';
import { StatusTag } from '@/components/ui/status-tag';
import { useDeliverySettings } from '@/api/delivery';
import { formatShortDay, formatTime } from '@/lib/dates';
import { ShellPage } from '@/shell/shell-page';
import { allows } from '@/shell/hubs';
import { useShell } from '@/shell/shell-context';
import { OrderTabs } from './order-list';
import { filterOf, searchOf } from './order-search';

/** How long ago the shopper left it: minutes, hours, then the day and time. */
function useAgo(): (iso: string | Date) => string {
  const { t, i18n } = useTranslation('orders');
  return (at) => {
    const iso = typeof at === 'string' ? at : at.toISOString();
    const minutes = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
    if (minutes < 60) return t('incAgoMin', { count: minutes });
    if (minutes < 24 * 60) return t('incAgoHour', { count: Math.floor(minutes / 60) });
    return `${formatShortDay(iso, i18n.language)}, ${formatTime(iso, i18n.language)}`;
  };
}

/** The search box over the list: a phone's digits, or a name. */
function matches(order: IncompleteOrderView, typed: string): boolean {
  const text = typed.trim().toLowerCase();
  if (text === '') return true;
  const digits = text.replace(/[^0-9]/g, '');
  if (digits !== '' && order.phone.includes(digits)) return true;
  return (order.name ?? '').toLowerCase().includes(text);
}

/** The entry's first line, with the rest of a checkout's lines said by count. */
function whatOf(order: IncompleteOrderView): string {
  return order.lines
    .map((line) => [line.productName, line.label].filter(Boolean).join(' · '))
    .join(', ');
}

/**
 * MORE-ORDERS-PLAN MO-4 (the owner, 2026-12-07; the sketch's `mo2-incomplete`, `mo2-incomplete-none`, `mo2-one`,
 * `mo2-one-staff`, `mo2-made`): অসম্পূর্ণ অর্ডার -- shoppers who typed a valid phone on the order form and placed no order
 * within 10 minutes, one per phone, newest first, kept 7 days. On a phone the list or the open one; from 1024 px the list
 * with the open one beside it. Calling and WhatsApp are anyone's who may see orders; making the order and dismissing it
 * are orders:manage.
 */
export function IncompleteOrdersScreen({
  incompleteId,
  made,
}: {
  incompleteId: string | null;
  /** The order just made from one, said once above the list (`mo2-made`). */
  made: string | undefined;
}): React.JSX.Element {
  const { t } = useTranslation('orders');
  const { slug, viewer } = useShell();
  const navigate = useNavigate();
  const [typed, setTyped] = useState('');
  const list = useIncompleteOrders();
  const all = list.data?.items ?? [];
  const items = all.filter((order) => matches(order, typed));
  const shown = incompleteId ?? (made ? null : (items[0]?.id ?? null));
  const mayManage = allows(viewer, [Permission.OrdersManage]);

  // The Orders list's own search and tabs, with অসম্পূর্ণ the one open (`mo2-incomplete`).
  const listColumn = (
    <>
      <div className="flex items-center gap-2">
        <SearchField
          value={typed}
          onChange={setTyped}
          placeholder={t('searchPh')}
          label={t('searchPh')}
        />
      </div>
      <OrderTabs
        filter={filterOf({})}
        onTab={(tab, reason) => {
          void navigate({
            to: '/$shop/orders',
            params: { shop: slug },
            search: searchOf({ ...filterOf({}), tab, reason }),
          });
        }}
        incomplete={all.length}
        incompleteOn
        onIncomplete={() => {
          void navigate({ to: '/$shop/orders/incomplete', params: { shop: slug } });
        }}
      />
      {list.isError ? <ErrorBanner error={list.error} /> : null}
      {items.length > 0 ? <p className="text-[14px] text-fg-muted">{t('incLead')}</p> : null}
      <Card flush>
        {list.isPending ? (
          <SkeletonRows count={3} />
        ) : items.length === 0 ? (
          <EmptyState icon="phone">{t('incNone')}</EmptyState>
        ) : (
          <div className="divide-y divide-line">
            {items.map((order) => (
              <IncompleteRow key={order.id} order={order} selected={order.id === shown} />
            ))}
          </div>
        )}
      </Card>
    </>
  );

  return (
    <ShellPage
      title={incompleteId ? null : undefined}
      actions={
        mayManage ? (
          <Link
            to="/$shop/orders/new"
            params={{ shop: slug }}
            className={buttonClass('primary', 'sm')}
          >
            <Icon name="plus" />
            {t('newOrder')}
          </Link>
        ) : null
      }
    >
      {made ? (
        <Banner tone="info" icon="check">
          {t('incMade', { number: made })}
        </Banner>
      ) : null}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <div
          className={`flex min-w-0 flex-col gap-4 lg:w-[400px] lg:flex-none ${incompleteId ? 'max-lg:hidden' : ''}`}
        >
          {listColumn}
        </div>
        <div
          className={`min-w-0 flex-1 flex-col gap-4 ${incompleteId ? 'flex' : 'hidden lg:flex'}`}
        >
          {shown ? <IncompleteDetail key={shown} id={shown} /> : null}
        </div>
      </div>
    </ShellPage>
  );
}

function IncompleteRow({
  order,
  selected,
}: {
  order: IncompleteOrderView;
  selected: boolean;
}): React.JSX.Element {
  const { t } = useTranslation('orders');
  const { slug } = useShell();
  const ago = useAgo();
  const first = order.lines[0];
  const page =
    order.pageKind === 'checkout' && order.lines.length > 1
      ? t('incCheckoutN', { count: order.lines.length })
      : t(`incPage_${order.pageKind}`);
  return (
    <Link
      to="/$shop/orders/incomplete/$incompleteId"
      params={{ shop: slug, incompleteId: order.id }}
      aria-current={selected ? 'true' : undefined}
      className="flex min-h-[76px] items-start gap-3 px-4 py-3 no-underline aria-[current=true]:bg-primary-soft"
    >
      <span
        className="size-12 flex-none rounded-[10px] bg-neutral-100 bg-cover bg-center"
        style={first?.image ? { backgroundImage: `url(${first.image})` } : undefined}
        aria-hidden="true"
      />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="num text-[16px] font-semibold text-fg">{order.phone}</span>
        <span className="text-[14px] text-fg-muted">{order.name ?? t('incNoName')}</span>
        <span className="truncate text-[14px] text-fg-muted">{whatOf(order)}</span>
        <span className="flex flex-wrap items-center gap-1.5 text-[14px] text-fg-muted">
          <span className="rounded-full bg-primary-soft px-2 text-[12px] font-semibold text-primary">
            {t(`incChannel_${order.channel}`)}
          </span>
          {page}
        </span>
      </span>
      <span className="flex flex-none flex-col items-end gap-1.5">
        <StatusTag tone="warn">{t('incTag')}</StatusTag>
        <span className="num text-[13px] font-semibold">{formatTaka(order.total)}</span>
        <span className="text-[12px] text-fg-muted">{ago(order.updatedAt)}</span>
      </span>
    </Link>
  );
}

function IncompleteDetail({ id }: { id: string }): React.JSX.Element {
  const { t, i18n } = useTranslation('orders');
  const { slug, viewer, tenant, showToast } = useShell();
  const ago = useAgo();
  const settings = useDeliverySettings();
  const navigate = useNavigate();
  const order = useIncompleteOrder(id);
  const dismiss = useDismissIncomplete();
  const mayManage = allows(viewer, [Permission.OrdersManage]);
  if (!order.data) {
    return order.isError ? (
      <ErrorBanner error={order.error} />
    ) : (
      <Card flush>
        <SkeletonRows count={4} />
      </Card>
    );
  }
  const entry = order.data;
  // The shop's own names for inside and outside (its home zone and the rest), as its checkout shows them.
  const zoneName = (choice: DeliveryChoice): string => {
    const zone = settings.data?.zones.find((each) =>
      choice === DeliveryChoice.Inside ? each.isHome : each.isFallback,
    );
    return zone ? (i18n.language === 'bn' ? zone.label.bn : zone.label.en) : t(`incZone_${choice}`);
  };
  const first = entry.lines[0];
  const greeting = t('incGreeting', {
    shop: tenant.shopName,
    product: first?.productName ?? '',
  });
  const whatsapp = `https://wa.me/${phoneShownInternational(entry.phone).replace('+', '')}?text=${encodeURIComponent(greeting)}`;
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[16px] font-semibold">{t('incOne')}</h3>
        <StatusTag tone="warn">{ago(entry.updatedAt)}</StatusTag>
      </div>
      <div className="flex items-center gap-3">
        <span
          className="size-12 flex-none rounded-[10px] bg-neutral-100 bg-cover bg-center"
          style={first?.image ? { backgroundImage: `url(${first.image})` } : undefined}
          aria-hidden="true"
        />
        <span className="flex min-w-0 flex-col">
          <span className="text-[15px] font-medium">{whatOf(entry)}</span>
          <span className="num text-[14px] text-fg-muted">
            {formatTaka(entry.total)} · {t('incBeforeDelivery')}
          </span>
        </span>
      </div>
      <div>
        <Kv label={t('incName')} value={entry.name ?? t('incNoName')} />
        <Kv label={t('incPhone')} value={entry.phone} />
        {entry.delivery ? <Kv label={t('incDelivery')} value={zoneName(entry.delivery)} /> : null}
        {entry.address ? <Kv label={t('incAddress')} value={entry.address} wrap /> : null}
        <Kv label={t('incStopped')} value={t(`incStop_${entry.stoppedAt}`)} wrap />
        <Kv
          label={t('incFrom')}
          value={`${t(`incChannel_${entry.channel}`)} · ${t(`incPage_${entry.pageKind}`)}`}
          wrap
        />
      </div>
      <div className="flex flex-col gap-2">
        <a href={`tel:${entry.phone}`} className={`${buttonClass('primary', 'md')} w-full`}>
          <Icon name="phone" />
          {t('incCall')}
        </a>
        <a
          href={whatsapp}
          target="_blank"
          rel="noreferrer"
          className={`${buttonClass('outline', 'md')} w-full`}
        >
          <Icon name="message" />
          {t('incWhatsApp')}
        </a>
        {mayManage ? (
          <>
            <Link
              to="/$shop/orders/new"
              params={{ shop: slug }}
              search={{ from: entry.id }}
              className={`${buttonClass('outline', 'md')} w-full`}
            >
              <Icon name="plus" />
              {t('incMake')}
            </Link>
            <Button
              tone="ghost"
              wide
              busy={dismiss.isPending}
              onClick={() => {
                dismiss.mutate(entry.id, {
                  onSuccess: () => {
                    showToast(t('incDismissed'));
                    void navigate({ to: '/$shop/orders/incomplete', params: { shop: slug } });
                  },
                });
              }}
            >
              {t('incDismiss')}
            </Button>
          </>
        ) : (
          <p className="text-[14px] text-fg-muted">{t('incViewOnly')}</p>
        )}
      </div>
      {dismiss.isError ? <ErrorBanner error={dismiss.error} /> : null}
      <p className="text-[14px] text-fg-muted">{t('incSelfGone')}</p>
    </Card>
  );
}
