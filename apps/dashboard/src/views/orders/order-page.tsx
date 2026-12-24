import { useEffect, useRef, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { formatTaka } from '@lytronix/ui';
import {
  CallOutcome,
  DeliveryFreeBy,
  FulfillmentStatus,
  OrderAccess,
  OrderHistoryField,
  OrderSource,
  OrderStatus,
  ParcelReading,
  ParcelState,
  PaymentMethod,
  Permission,
  goodsBeforeRule,
  QuantityRuleKind,
  ruleTagText,
  ruleUnitWords,
  StatusOverride,
  VerificationLevel,
  type OrderQuantityRule,
} from '@lytronix/validators';
import { useCourierAdapters, useCourierConnections, useSettleParcel } from '@/api/couriers';
import { useLocations } from '@/api/delivery';
import { useLogCall, useOrder, useShowPhone } from '@/api/orders';
import { BalanceNote } from '@/components/balance-note';
import { ErrorBanner } from '@/components/error-banner';
import { Icon } from '@/components/icon';
import { ActionBar } from '@/components/ui/action-bar';
import { Banner } from '@/components/ui/banner';
import { Card } from '@/components/ui/card';
import { buttonClass } from '@/components/ui/classes';
import { Kv } from '@/components/ui/kv';
import { RowList } from '@/components/ui/list-row';
import { SectionHead } from '@/components/ui/page';
import { OrderSkeleton } from '@/components/ui/skeleton';
import { StatusTag, type StatusTone } from '@/components/ui/status-tag';
import { Taka } from '@/components/ui/taka';
import { TimelineRow, type TimelineDot } from '@/components/ui/timeline';
import { Button } from '@/components/ui/button';
import { Toast } from '@/components/ui/toast';
import { useBalanceGate } from '@/hooks/use-balance-gate';
import { useToast } from '@/hooks/use-toast';
import { courierName } from '@/lib/couriers';
import { dayKey, formatDayMonth } from '@/lib/dates';
import { initialOf } from '@/lib/initial';
import { quotaLocked } from '@/lib/over-limit';
import { bangladeshiPhone } from '@/lib/phone';
import { walletColour } from '@/lib/wallet-marks';
import { allows } from '@/shell/hubs';
import { useShell } from '@/shell/shell-context';
import type { CourierConnection } from '@/types/couriers';
import {
  type Order,
  type OrderCall,
  type OrderHistory,
  type OrderItem,
  type OrderPayment,
} from '@/types/orders';
import { OrderFraud } from '@/views/fraud/fraud-card';
import { OrderSmsCard } from '@/views/sms/order-sms';
import { takeBookedEdit } from './booked-edit';
import { CourierCard, NotBookedCard } from './courier-card';
import { ComponentChips, ItemChips } from './item-chips';
import { RuleChip } from './rule-chip';
import { TrackingCard } from './tracking-card';
import { AccessCard, HiddenAddress } from './order-access';
import { opening, useUnlockPrices } from './order-access-rules';
import { OrderSheets, type OrderSheet } from './order-actions';
import { autoConfirmed, autoVerified, confirmedByPayment } from './order-auto';
import { choicesOf, refundable, voidable } from './order-choices';
import { atCounter, useOrderWords } from './order-words';
import { PictureSheet } from './picture-sheet';
import { firstShortItem, OrderStockSheet, ShortBlockedSheet } from './order-stock-sheet';
import { QuotaLockTag } from './quota-lock';
import { useQuotaUnlock } from './use-quota-unlock';

/** ORD-47: an item's photo, as ORD-46 kept it, or the placeholder once it is gone or was never there. */
function ItemPicture({ url }: { url: string | null }): React.JSX.Element {
  const [gone, setGone] = useState(false);
  if (url === null || gone) return <Icon name="image" />;
  return (
    <img
      src={url}
      alt=""
      className="size-full object-cover"
      onError={() => {
        setGone(true);
      }}
    />
  );
}

/** A call's chip and dot: confirmed in green, no answer in amber, call later in blue, cancelled in red. */
const CALL_LOOK: Record<CallOutcome, { tone: StatusTone; dot: TimelineDot; word: string }> = {
  [CallOutcome.Confirmed]: { tone: 'ok', dot: 'on', word: 'outConfirmed' },
  [CallOutcome.NoAnswer]: { tone: 'warn', dot: 'plain', word: 'outNoAnswer' },
  [CallOutcome.CallBackLater]: { tone: 'info', dot: 'plain', word: 'outLater' },
  [CallOutcome.Cancelled]: { tone: 'bad', dot: 'bad', word: 'outCancel' },
};

/** The order beside the list, or on its own page on a phone (the prototype's `o29Detail`). */
export function OrderDetail({ orderId }: { orderId: string }): React.JSX.Element {
  const order = useOrder(orderId);
  if (order.data) return <OrderBody order={order.data} />;
  return order.isError ? <ErrorBanner error={order.error} /> : <OrderSkeleton />;
}

function OrderBody({ order }: { order: Order }): React.JSX.Element {
  const { t } = useTranslation('orders');
  const { t: shell } = useTranslation('shell');
  const balanceGate = useBalanceGate();
  const { viewer, slug } = useShell();
  const words = useOrderWords();
  const [open, setOpen] = useState<OrderSheet | null>(null);
  // ORD-11 (Part 36's `c36-edited`): just saved while booked, so the courier still has the old details.
  const [editedBooked, setEditedBooked] = useState(false);
  useEffect(() => {
    if (takeBookedEdit(order.id)) setEditedBooked(true);
  }, [order.id]);
  // The editor's Save sits at its foot and the shell keeps its scroll, so the page opens at its top, the warning in sight.
  const editedRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (editedBooked) editedRef.current?.closest('main')?.scrollTo({ top: 0 });
  }, [editedBooked]);
  const may = (permission: Permission) => allows(viewer, [permission]);
  const can = choicesOf(order, may);
  // INV-25 (ORDERS-BEYOND-STOCK OB-9, OB-12): what the order still waits for; the step that hands it on waits too, and
  // whoever may add stock adds it from here.
  const waiting = Number(order.short) > 0;
  const canStock = may(Permission.InventoryManage);
  const [stocking, setStocking] = useState<OrderItem | null>(null);
  const toast = useToast();
  const stockFor = (item: OrderItem | null) => {
    setOpen(null);
    setStocking(item ?? firstShortItem(order));
  };
  const counter = atCounter(order);
  const shown = words.status(order.status);
  // Phase 6 (Part 36): the shop's couriers, for whoever may book. With one connected, Book courier is a confirmed order's next step
  // and Ship by hand moves to the more menu; with none, Mark shipped stays (agreed 2026-11-06).
  const couriers = useCourierConnections({ enabled: can.manage && !counter });
  const adapters = useCourierAdapters({ enabled: can.manage && !counter });
  const connected = couriers.data ?? [];
  const book = can.ship && connected.length > 0;
  // D6-11: whether Lytro asks the lost parcel's courier by the order's number, as its connection says. Unknown (null) to staff
  // who may not read the connections, and undefined while they load; a courier no longer connected can't be asked.
  const asks = !(can.manage && !counter)
    ? null
    : couriers.isPending
      ? undefined
      : couriers.isError
        ? null
        : (connected.find((each) => each.courierKey === order.parcel?.courierKey)
            ?.asksByOrderNumber ?? false);
  const retry = useSettleParcel(order.id);
  const menu =
    can.hold ||
    can.release ||
    can.edit ||
    can.cancel ||
    can.cancelBooking ||
    can.delete ||
    can.print ||
    book;
  // QTA-03: the month's limit a ship just passed, said until the page is left.
  const [limit, setLimit] = useState<number | null>(null);
  // The owner, 2026-11-19 (the sketch's `bg-ship`): the next step that hands the order on (hand over, book, ship) takes
  // pay-as-you-go's order fee; a balance that can't cover it greys the step out and says why above it.
  const waitsOnCall =
    can.call && (order.status === OrderStatus.Pending || order.status === OrderStatus.Hold);
  const spends = can.handOver || (!waitsOnCall && !can.settle && !can.retry && (book || can.ship));
  const feeShort = spends ? balanceGate.order(order) : null;
  // PYG-22 (PAYG-FAIR-USE-PLAN PF-2, PF-3, PF-24): the steps that open a pay-as-you-go order from Lytro, each greyed out
  // when the balance can't cover it (the sketch's `pf-step0`, `pf-step1` and `pf-empty`).
  const showPhone = useShowPhone(order.id);
  const confirm = useLogCall(order.id);
  const prices = useUnlockPrices();
  // OVER-QUOTA-ORDERS-DESIGN OQ-2, OQ-3 (the sketch's `oq-order`): locked past the quota, one unlock opens it.
  const quota = quotaLocked(order);
  const quotaUnlock = useQuotaUnlock(order, quota);
  const phoneShort = can.showPhone ? balanceGate.unlock('phone') : null;
  const confirmShort = can.confirmStep ? balanceGate.unlock('confirm') : null;
  const opens = can.showPhone ? (
    <div className="flex w-full gap-2 lg:w-auto">
      <Button
        tone="outline"
        onClick={() => {
          setOpen({ kind: 'cancel', fromCall: false, note: '' });
        }}
      >
        {t('fair.cancelFree')}
      </Button>
      <Button
        className="flex-1 lg:flex-none"
        busy={showPhone.isPending}
        disabled={phoneShort !== null}
        onClick={() => {
          showPhone.mutate();
        }}
      >
        {t('fair.showPhone', { fee: prices.phone })}
      </Button>
    </div>
  ) : can.confirmStep ? (
    <div className="flex w-full gap-2 lg:w-auto">
      <CallLink
        order={order}
        onCall={() => {
          setOpen({ kind: 'call' });
        }}
        small
      >
        <Icon name="phone" />
        {t('call')}
      </CallLink>
      <Button
        className="flex-1 lg:flex-none"
        busy={confirm.isPending}
        disabled={confirmShort !== null}
        onClick={() => {
          confirm.mutate({ outcome: CallOutcome.Confirmed });
        }}
      >
        <Icon name="check" />
        {t('fair.confirm', { fee: prices.confirm })}
      </Button>
    </div>
  ) : null;

  const usual = can.handOver ? (
    <Button
      disabled={feeShort !== null}
      aria-describedby={feeShort ? 'order-fee-balance' : undefined}
      onClick={() => {
        setOpen({ kind: 'handover' });
      }}
    >
      {t('handOver')}
    </Button>
  ) : can.call && order.status === OrderStatus.Pending ? (
    <CallLink
      order={order}
      onCall={() => {
        setOpen({ kind: 'call' });
      }}
    >
      <Icon name="phone" />
      {t('callTo')}
    </CallLink>
  ) : can.call && order.status === OrderStatus.Hold ? (
    <CallLink
      order={order}
      onCall={() => {
        setOpen({ kind: 'call' });
      }}
    >
      <Icon name="phone" />
      {t('callAgain')}
    </CallLink>
  ) : can.settle ? (
    <Button
      onClick={() => {
        setOpen({ kind: 'settle' });
      }}
    >
      {t('crSettle')}
    </Button>
  ) : can.retry ? (
    <Button
      busy={retry.isPending}
      onClick={() => {
        retry.mutate({ outcome: 'retry' });
      }}
    >
      {t('crTryAgain')}
    </Button>
  ) : book ? (
    <Button
      disabled={feeShort !== null}
      aria-describedby={feeShort ? 'order-fee-balance' : undefined}
      onClick={() => {
        setOpen({ kind: 'book' });
      }}
    >
      <Icon name="truck" />
      {t('crBookT')}
    </Button>
  ) : can.ship ? (
    <Button
      disabled={feeShort !== null}
      aria-describedby={feeShort ? 'order-fee-balance' : undefined}
      onClick={() => {
        setOpen({ kind: 'ship' });
      }}
    >
      <Icon name="truck" />
      {t('markShipped')}
    </Button>
  ) : can.returnItems && can.coming ? (
    <Button
      tone="outline"
      onClick={() => {
        setOpen({ kind: 'return' });
      }}
    >
      <Icon name="undo" />
      {t('returnItems')}
    </Button>
  ) : can.deliver ? (
    <Button
      onClick={() => {
        setOpen({ kind: 'deliver' });
      }}
    >
      {t('deliveredBtn')}
    </Button>
  ) : can.returnItems ? (
    <Button
      tone="outline"
      onClick={() => {
        setOpen({ kind: 'return' });
      }}
    >
      <Icon name="undo" />
      {t('returnItems')}
    </Button>
  ) : null;

  // OB-9 (the sketch's `obs-order`): while the order waits for stock its hand-on step is greyed, beside adding stock.
  const handsOn = can.handOver || book || can.ship;
  const blockedNext =
    waiting && handsOn && opens === null && !waitsOnCall && !can.settle && !can.retry ? (
      <div className="flex w-full gap-2 lg:w-auto">
        <Button tone="outline" disabled className="flex-1 lg:flex-none">
          <Icon name="truck" />
          {can.handOver ? t('handOver') : book ? t('crBookT') : t('markShipped')}
        </Button>
        {canStock && firstShortItem(order) ? (
          <Button
            className="flex-1 lg:flex-none"
            onClick={() => {
              stockFor(null);
            }}
          >
            {t('obs.addStock')}
          </Button>
        ) : null}
      </div>
    ) : null;
  // The owner (2026-12-15, APP-ORDER-CHIPS-DESIGN §3, `cc-no-courier`): with no courier connected, Mark shipped stays the
  // step, and one calm line says booking exists -- under the button on a phone, before it on a computer. Whoever may
  // connect couriers gets the link; anyone else, who to ask. Not while the couriers load, nor while the order waits.
  const courierLine =
    usual !== null &&
    opens === null &&
    blockedNext === null &&
    can.ship &&
    !book &&
    couriers.data !== undefined;
  // The sketch's `oq-bar`: Cancel stays free beside the way out (unlock, a top-up, a plan; staff only Cancel).
  const quotaNext = quota ? (
    <div className="flex w-full gap-2 lg:w-auto [&>*:last-child:not(:first-child)]:flex-1 lg:[&>*:last-child:not(:first-child)]:flex-none">
      {can.cancel ? (
        <Button
          tone="outline"
          onClick={() => {
            setOpen({ kind: 'cancel', fromCall: false, note: '' });
          }}
        >
          {t('fair.cancelFree')}
        </Button>
      ) : null}
      {quotaUnlock.bar}
    </div>
  ) : null;
  const plain = quotaNext ?? opens ?? blockedNext ?? usual;
  const next = courierLine ? (
    <div className="flex flex-col gap-2 lg:flex-row-reverse lg:items-center lg:gap-4">
      {plain}
      <p className="text-center text-[14px] leading-[1.45] text-neutral-700 lg:text-right">
        {may(Permission.CouriersManage) ? (
          <>
            {t('ccLine')}&nbsp;·{' '}
            <Link
              to="/$shop/settings/couriers"
              params={{ shop: slug }}
              className="font-bold whitespace-nowrap text-primary"
            >
              {t('ccConnect')}
            </Link>
          </>
        ) : (
          t('ccStaff')
        )}
      </p>
    </div>
  ) : (
    plain
  );
  const blockedOpen =
    waiting && (open?.kind === 'book' || open?.kind === 'ship' || open?.kind === 'handover');

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-[1_1_auto]">
          <h1 className="num text-[20px] leading-[1.3] font-bold [overflow-wrap:anywhere]">
            #{order.orderNumber}
          </h1>
          <p className="mt-0.5 text-[14px] text-fg-muted">
            {t('placed', {
              time: placedWhen(order.createdAt, words.time, t),
              source: words.source(order.source),
            })}
          </p>
        </div>
        <div className="ml-auto flex flex-none items-center gap-2">
          {/* OQ-16: the closed padlock on the order's status (the sketch's `.st.oq-st`). */}
          {quota ? <QuotaLockTag>{t('fair.lockedTag')}</QuotaLockTag> : null}
          <StatusTag tone={shown.tone}>{shown.word}</StatusTag>
          {menu ? (
            <button
              type="button"
              aria-label={t('menuTitle', { number: order.orderNumber })}
              onClick={() => {
                setOpen({ kind: 'menu' });
              }}
              className="flex size-9 flex-none items-center justify-center rounded-button border border-line-strong bg-surface text-neutral-700"
            >
              <Icon name="more" />
            </button>
          ) : null}
        </div>
      </div>
      {opening(order) ? null : <StateBanner order={order} />}
      {waiting ? (
        <Banner
          tone="warn"
          action={
            canStock && firstShortItem(order) ? (
              <button
                type="button"
                className="font-semibold whitespace-nowrap text-primary underline"
                onClick={() => {
                  stockFor(null);
                }}
              >
                {t('obs.addStock')}
              </button>
            ) : undefined
          }
        >
          <b>
            {t('obs.bannerTitle', {
              count: order.items.filter((item) => Number(item.short) > 0).length,
            })}
          </b>
          {' · '}
          {t('obs.bannerBody')}
        </Banner>
      ) : null}
      {quota ? (
        quotaUnlock.card
      ) : (
        <AccessCard
          order={order}
          short={phoneShort === null ? null : { balance: formatTaka(phoneShort.have) }}
        />
      )}
      {showPhone.isError ? <ErrorBanner error={showPhone.error} /> : null}
      {confirm.isError ? <ErrorBanner error={confirm.error} /> : null}
      <CourierBanner order={order} asks={asks} />
      {retry.isError ? <ErrorBanner error={retry.error} /> : null}
      {limit !== null ? (
        <Banner
          tone="warn"
          action={
            <Link to="/$shop/plan" params={{ shop: slug }}>
              {t('seePlans')}
            </Link>
          }
        >
          {t('limitPrompt', { limit })}
        </Banner>
      ) : null}
      {editedBooked && order.parcel ? (
        <div ref={editedRef}>
          <Banner tone="warn">{t('crEdited', { c: courierName(order.parcel.courierKey) })}</Banner>
        </div>
      ) : null}
      <CustomerCard
        order={order}
        canCall={can.call}
        onCall={() => {
          setOpen({ kind: 'call' });
        }}
      />
      {/* The owner, 2026-11-27 (`op-order`): who, where, their note, then what they ordered and the total, read first;
          the fake-order check, tracking and calls follow. */}
      <ItemsCard
        items={order.items}
        rules={(order.quantityRules ?? []).filter((rule) => rule.met && !rule.removed)}
        onAddStock={
          canStock
            ? (item) => {
                stockFor(item);
              }
            : undefined
        }
      />
      <PricingCard order={order} />
      {!counter && !order.customerErased && order.customerPhone ? (
        // Part 37's `p37-order-fraud-*` (FRD-05). PYG-22: a locked order's figures show, but its masked phone can't be
        // checked again.
        <OrderFraud
          orderId={order.id}
          phone={order.customerPhone}
          recheck={order.access !== OrderAccess.Locked}
          lockedNote={quota ? t('oq.fraudLater') : null}
        />
      ) : null}
      {counter ? null : <TrackingCard order={order} />}
      {counter ? null : <CallsCard calls={order.calls} byPayment={autoConfirmed(order)} />}
      <PaymentsCard
        order={order}
        canRecord={can.recordPayment}
        canLink={can.paymentLink}
        onRecord={() => {
          setOpen({ kind: 'pay' });
        }}
        onLink={() => {
          setOpen({ kind: 'link' });
        }}
        onVoid={(payment) => {
          setOpen({ kind: 'void', payment });
        }}
        onRefund={(payment) => {
          setOpen({ kind: 'refund', payment });
        }}
      />
      {counter ? null : <DeliveryCard order={order} connected={connected} canManage={can.manage} />}
      <OrderSmsCard orderId={order.id} />
      <TimelineCard order={order} />
      {next ? (
        <ActionBar>
          {feeShort ? (
            <div className="flex flex-col gap-2 lg:items-end">
              <BalanceNote
                id="order-fee-balance"
                short={feeShort}
                what={shell(can.handOver ? 'bgWhatHandOver' : 'bgWhatShip')}
              />
              {next}
            </div>
          ) : (
            next
          )}
        </ActionBar>
      ) : null}
      <OrderSheets
        order={order}
        open={blockedOpen ? null : open}
        can={{ ...can, book }}
        couriers={connected}
        adapters={adapters.data ?? []}
        onOpen={setOpen}
        onShipped={(shipped) => {
          setLimit(shipped.limitPrompt?.limit ?? null);
          setOpen(null);
        }}
        onClose={() => {
          setOpen(null);
        }}
      />
      <ShortBlockedSheet
        open={blockedOpen}
        canAdd={canStock && firstShortItem(order) !== null}
        canCancel={can.cancel}
        onAdd={() => {
          stockFor(null);
        }}
        onCancel={() => {
          setOpen({ kind: 'cancel', fromCall: false, note: '' });
        }}
        onClose={() => {
          setOpen(null);
        }}
      />
      <OrderStockSheet
        item={stocking}
        onClose={() => {
          setStocking(null);
        }}
        onAdded={(filled) => {
          setStocking(null);
          toast.show(filled > 0 ? t('obs.filled', { count: filled }) : t('obs.added'));
        }}
      />
      {quotaUnlock.dialog}
      <Toast message={toast.message} />
    </>
  );
}

/** "Today 11:42 am", "Yesterday 6:12 pm", or the day it was placed. */
function placedWhen(
  iso: string,
  time: (iso: string) => string,
  t: (key: string) => string,
): string {
  const today = dayKey(new Date().toISOString());
  const yesterday = dayKey(new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());
  const day = dayKey(iso);
  if (day === today) return `${t('today')} ${time(iso)}`;
  if (day === yesterday) return `${t('yesterday')} ${time(iso)}`;
  return `${formatDayMonth(iso)} ${time(iso)}`;
}

/** The time of something on the order: the clock for today's, the day for anything earlier. */
function useWhen(): (iso: string) => string {
  const words = useOrderWords();
  return (iso) =>
    dayKey(iso) === dayKey(new Date().toISOString()) ? words.time(iso) : formatDayMonth(iso);
}

/** Dials the customer, then asks how the call went (agreed in the 4.8a read). */
function CallLink({
  order,
  onCall,
  small = false,
  children,
}: {
  order: Order;
  onCall: () => void;
  small?: boolean;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <a
      href={`tel:${order.customerPhone ?? ''}`}
      onClick={onCall}
      className={small ? buttonClass('outline', 'xs') : buttonClass('primary', 'md')}
    >
      {children}
    </a>
  );
}

/** The line for the order's state: a new order's call to make, a hold's time, a cancelled order's reason. */
function StateBanner({ order }: { order: Order }): React.JSX.Element | null {
  const { t } = useTranslation('orders');
  const words = useOrderWords();
  if (order.status === OrderStatus.Pending && !atCounter(order)) {
    return <Banner tone="info">{t('bannerNew')}</Banner>;
  }
  if (order.status === OrderStatus.Hold && order.holdUntil) {
    return (
      <Banner tone="warn">
        {t('bannerHold', { time: placedWhen(order.holdUntil, words.time, t) })}
      </Banner>
    );
  }
  if (order.status === OrderStatus.Cancelled && order.cancelReason) {
    const said = words.reasonNote(order.cancelNote);
    const reason = words.reason(order.cancelReason);
    const note = said && said !== reason ? ` · ${said}` : '';
    return (
      <Banner tone="bad">
        {t('bannerCancelled', { reason })}
        {note}
      </Banner>
    );
  }
  return null;
}

/** The customer: name, phone and Call, where it goes and their own note, and their order count (CUS-01). */
function CustomerCard({
  order,
  canCall,
  onCall,
}: {
  order: Order;
  canCall: boolean;
  onCall: () => void;
}): React.JSX.Element {
  const { t } = useTranslation('orders');
  const { slug, viewer } = useShell();
  const words = useOrderWords();
  const locations = useLocations();
  const counter = atCounter(order);
  const name = order.customerName ?? '';
  // PYG-22: a locked order's phone comes masked, as it is shown.
  const locked = order.access === OrderAccess.Locked;
  // OVER-QUOTA-ORDERS-DESIGN OQ-2 (the sketch's `oq-order`): past the quota the customer is a closed padlock and the district.
  const quota = quotaLocked(order);
  const zilla =
    order.location === null
      ? null
      : (locations.data?.zillas.find((each) => each.id === order.location?.zillaId) ?? null);
  // ONBOARDING-FLOW-DESIGN §7.2: an order a shopper placed by inside or outside has no thana; its zone says where.
  const zoneName =
    order.location === null && order.deliveryZone
      ? words.named({ nameEn: order.deliveryZone.name.en, nameBn: order.deliveryZone.name.bn })
      : null;
  const where = [
    order.deliveryAddress,
    order.location
      ? [words.named(order.location), zilla ? words.named(zilla) : null].filter(Boolean).join(', ')
      : zoneName,
  ]
    .filter(Boolean)
    .join(' · ');
  // The prototype's `c30-order-erased` (CUS-09): the thana, items and totals remain, without their details.
  if (order.customerErased) {
    return (
      <Card>
        <SectionHead>{t('customer')}</SectionHead>
        <div className="flex items-center gap-3 pt-3">
          <span className="inline-flex size-9 flex-none items-center justify-center rounded-full bg-brand-100 text-primary-text">
            <Icon name="user" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-[16px] font-medium">{t('erasedT')}</span>
            <span className="text-[14px] text-fg-muted">{t('erasedH')}</span>
          </span>
        </div>
        {where ? <p className="mt-2 text-[14px]">{where}</p> : null}
      </Card>
    );
  }
  return (
    <Card>
      <SectionHead
        link={
          quota || order.customerOrders === null ? undefined : order.customerId !== null &&
            allows(viewer, [Permission.CustomersRead]) ? (
            <Link
              to="/$shop/customers/$customerId"
              params={{ shop: slug, customerId: order.customerId }}
            >
              {t('ordersN', { count: order.customerOrders })}
            </Link>
          ) : (
            <span className="text-fg-muted">{t('ordersN', { count: order.customerOrders })}</span>
          )
        }
      >
        {t('customer')}
      </SectionHead>
      <div className="flex items-center gap-3 pt-3 pb-1">
        <span className="inline-flex size-9 flex-none items-center justify-center rounded-full bg-brand-100 font-semibold text-primary-text">
          {initialOf(name)}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-[16px] font-medium">{name}</span>
          {order.customerPhone ? (
            <span className="num text-[14px] text-fg-muted">
              {locked ? order.customerPhone : bangladeshiPhone.display(order.customerPhone)}
            </span>
          ) : null}
        </span>
        {quota ? (
          <span
            role="img"
            aria-label={t('fair.lockedTag')}
            className="inline-flex size-9 flex-none items-center justify-center rounded-[10px] bg-neutral-100 text-neutral-700"
          >
            <Icon name="lock" size={16} />
          </span>
        ) : canCall || (counter && order.customerPhone) ? (
          // At the counter the button only dials: a counter order keeps no calls (Part 29's `o29-takeaway`).
          <CallLink order={order} onCall={counter ? () => undefined : onCall} small>
            <Icon name="phone" />
            {t('call')}
          </CallLink>
        ) : null}
      </div>
      {counter ? (
        <p className="mt-1 text-[14px] text-fg-muted">
          {t('atCounter')} · {words.counter(order)}
        </p>
      ) : (
        <>
          {quota ? (
            <>
              <p className="mt-1 mb-1.5 text-[14px] text-neutral-700">
                {t('fair.district')}{' '}
                {order.district ? words.named(order.district) : (zoneName ?? '')}
              </p>
              <p className="mb-1.5 text-[13.5px] text-neutral-700">{t('oq.hiddenAddress')}</p>
            </>
          ) : opening(order) ? (
            <>
              <p className="mt-1 text-[14px] text-fg-muted">
                {t('fair.district')}{' '}
                <b className="text-fg">
                  {order.district ? words.named(order.district) : (zoneName ?? '')}
                </b>
                {locked
                  ? order.deliveryZone && order.district
                    ? ` · ${words.named({ nameEn: order.deliveryZone.name.en, nameBn: order.deliveryZone.name.bn })}`
                    : ''
                  : order.location
                    ? ` · ${words.named(order.location)}`
                    : ''}
              </p>
              <HiddenAddress order={order} />
            </>
          ) : where ? (
            <p className="mt-1 mb-2.5 text-[14px] text-fg-muted">{where}</p>
          ) : null}
          {order.shopperNote ? (
            <div className="border-t border-line pt-2">
              <div className="flex justify-between gap-3 py-2 text-[15px]">
                <span className="text-fg-muted">{t('shopperNote')}</span>
                <span className="text-right">{order.shopperNote}</span>
              </div>
            </div>
          ) : null}
        </>
      )}
    </Card>
  );
}

/**
 * The calls made and how each went (ORD-51), the unanswered ones counted. An order its verified advance payment confirmed
 * says no call is needed (the fixes PR's `fx-autoconfirm`, 2026-11-14).
 */
function CallsCard({
  calls,
  byPayment,
}: {
  calls: OrderCall[];
  byPayment: boolean;
}): React.JSX.Element {
  const { t } = useTranslation('orders');
  const when = useWhen();
  const missed = calls.filter((call) => call.outcome === CallOutcome.NoAnswer).length;
  return (
    <Card>
      <SectionHead
        link={
          missed > 0 ? (
            <StatusTag tone="warn">{t('noAnswer', { count: missed })}</StatusTag>
          ) : undefined
        }
      >
        {t('calls')}
      </SectionHead>
      {byPayment ? (
        <p className="mt-2 flex items-start gap-2 text-[15px] text-fg-muted">
          <span className="mt-0.5 flex flex-none text-success">
            <Icon name="check" />
          </span>
          <span>{t('noCallNeeded')}</span>
        </p>
      ) : null}
      {calls.length === 0 ? (
        byPayment ? null : (
          <p className="mt-1.5 text-[14px] text-fg-muted">{t('noCalls')}</p>
        )
      ) : (
        <div className="mt-2">
          {calls.map((call) => {
            const look = CALL_LOOK[call.outcome];
            return (
              <TimelineRow
                key={call.id}
                dot={look.dot}
                text={<StatusTag tone={look.tone}>{t(look.word)}</StatusTag>}
                sub={
                  <>
                    {call.note ? <span className="block">{call.note}</span> : null}
                    <span className="block">
                      {t('callBy', { who: call.by?.name ?? '', time: when(call.at) })}
                    </span>
                  </>
                }
                when=""
              />
            );
          })}
        </div>
      )}
    </Card>
  );
}

/**
 * The items as ordered (ORD-46): a combo's items inside it, add-ons with their price, and -- the fixes PR's `fx-items`
 * (2026-11-14) -- each line's SKU and its quantity in its unit times the price of one, the picture opening large.
 */
/**
 * INV-25 (ORDERS-BEYOND-STOCK OB-11, the sketch's `obs-order`): a line still waiting for stock -- how many it waits for,
 * what was ordered against what it holds, and adding stock for it where it can be added here (not a combo).
 */
function ShortLine({
  item,
  onAddStock,
}: {
  item: OrderItem;
  onAddStock?: (item: OrderItem) => void;
}): React.JSX.Element {
  const { t } = useTranslation('orders');
  const short = Number(item.short);
  const ordered = Number(item.quantity);
  const addable = onAddStock && item.components.length === 0 && item.variantId !== null;
  return (
    <div className="clear-both mb-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <StatusTag tone="warn">
        <Icon name="alert" size={14} />
        {t('obs.short', { count: short })}
      </StatusTag>
      {item.components.length === 0 ? (
        <span className="num text-[14px] text-fg-muted">
          {t('obs.lineShort', { ordered, held: Math.max(0, ordered - short) })}
        </span>
      ) : null}
      {addable ? (
        <button
          type="button"
          className="ml-auto text-[15px] font-semibold text-primary underline"
          onClick={() => {
            onAddStock(item);
          }}
        >
          {t('obs.addStock')}
        </button>
      ) : null}
    </div>
  );
}

/**
 * The items, each at a glance (the owner, 2026-11-19, the sketch's `oi-items`): its photo, which opens large; its name
 * and total; then chips -- the design, the SKU, the quantity in its unit, each option by its name. A combo lists what is
 * inside it the same way, each with its own photo.
 */
function ItemsCard({
  items,
  rules,
  onAddStock,
}: {
  items: OrderItem[];
  /** QD-12: the quantity rules that worked on the order, each beside its product's items. */
  rules: readonly OrderQuantityRule[];
  /** OB-12: whoever may add stock adds it for a line still waiting (the line's own variant). */
  onAddStock?: (item: OrderItem) => void;
}): React.JSX.Element {
  const { t } = useTranslation('orders');
  const [large, setLarge] = useState<string | null>(null);
  const pictured = items.some((item) => item.thumbnail !== null);
  const photoClass =
    'float-left mr-3 mb-1.5 flex size-16 items-center justify-center overflow-hidden rounded-[10px] bg-gradient-to-br from-neutral-100 to-neutral-200 text-neutral-400';
  return (
    <Card flush>
      <div className="flex items-center justify-between gap-3 px-4 pt-4 pb-1">
        <h3 className="text-[16px] font-semibold">
          {t('itemsTitle')}{' '}
          <span
            aria-hidden="true"
            className="num ml-1 inline-grid h-[22px] min-w-6 place-items-center rounded-full bg-neutral-100 px-[7px] align-[2px] text-[13px] font-semibold text-fg-muted"
          >
            {items.length}
          </span>
        </h3>
        {pictured ? <span className="text-[14px] text-fg-muted">{t('tapLarge')}</span> : null}
      </div>
      <RowList>
        {items.map((item) => (
          <div key={item.id} className="flow-root px-4 pt-3 pb-1.5">
            {item.thumbnail ? (
              <button
                type="button"
                aria-label={t('tapLarge')}
                onClick={() => {
                  setLarge(item.id);
                }}
                className={`${photoClass} cursor-zoom-in`}
              >
                <ItemPicture url={item.thumbnail.url} />
              </button>
            ) : (
              <span className={photoClass}>
                <ItemPicture url={null} />
              </span>
            )}
            <div className="mb-1.5 text-[16px] leading-[1.35]">
              <b className="num float-right ml-2.5 font-semibold">
                {formatTaka(goodsBeforeRule(item))}
              </b>
              <span className="font-semibold [overflow-wrap:anywhere]">{item.productName}</span>
              {item.components.length > 0 ? (
                <>
                  {' '}
                  <StatusTag tone="neutral">{t('combo')}</StatusTag>
                </>
              ) : null}
              {rules
                .filter((rule) => rule.productId === item.productId)
                .map((rule) => (
                  <span key={rule.productId}>
                    {' '}
                    <RuleChip rule={rule} />
                  </span>
                ))}
            </div>
            <ItemChips item={item} />
            {Number(item.short) > 0 ? <ShortLine item={item} onAddStock={onAddStock} /> : null}
            {item.components.length > 0 ? (
              <div className="clear-both mt-0.5 mb-1.5 flex flex-col gap-1.5 border-l-[3px] border-neutral-200 pl-3">
                <div className="text-[14px] font-semibold text-fg-muted">
                  {t('insideN', { count: item.components.length })}
                </div>
                {item.components.map((part) => (
                  <div
                    key={`${String(part.partPosition)}-${part.variantId ?? part.productName}`}
                    className="flow-root"
                  >
                    <span className="float-left mr-2.5 mb-1.5 flex size-10 items-center justify-center overflow-hidden rounded-[8px] bg-gradient-to-br from-neutral-100 to-neutral-200 text-neutral-400">
                      <ItemPicture url={part.thumbnail?.url ?? null} />
                    </span>
                    <div className="mb-1 text-[15px] leading-[1.35] font-semibold [overflow-wrap:anywhere]">
                      {part.productName}
                    </div>
                    <ComponentChips component={part} combos={item.quantity} />
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ))}
      </RowList>
      <PictureSheet
        items={items}
        itemId={large}
        onPick={setLarge}
        onClose={() => {
          setLarge(null);
        }}
      />
    </Card>
  );
}

/** The money (TAX-03): subtotal, delivery, the total with the tax inside it, then what is paid and due. */
function PricingCard({ order }: { order: Order }): React.JSX.Element {
  const { t, i18n } = useTranslation('orders');
  const lang = i18n.language === 'en' ? 'en' : 'bn';
  // QUANTITY-DISCOUNT-DESIGN QD-12: the rules that worked on the order -- a cut, or free delivery.
  const rules = (order.quantityRules ?? []).filter((rule) => rule.met && !rule.removed);
  const cuts = rules.reduce((sum, rule) => sum + Number(rule.cut), 0);
  const waived = Number(order.deliveryWaived ?? 0);
  const freeRule = rules.find((rule) => rule.kind === QuantityRuleKind.FreeDelivery);
  /** QD-15: under a cut, the rule -- or, after a return took the pieces below x, that the cut stays. */
  const ruleNote = (rule: OrderQuantityRule): string => {
    const left = order.items
      .filter((item) => item.productId === rule.productId)
      .reduce((sum, item) => sum + Number(item.quantity) - Number(item.returnedQuantity), 0);
    const unit = ruleUnitWords(rule.stockUnit);
    const words = (n: number) => `${String(n)} ${lang === 'en' ? unit.en.many : unit.bn.plain}`;
    return left < rule.minQuantity
      ? t('qdReturned', { left: words(left), min: words(rule.minQuantity) })
      : ruleTagText(rule, rule.stockUnit, lang);
  };
  const counter = atCounter(order);
  const due = Number(order.due);
  const paid = Number(order.grandTotal) - due;
  const zone = order.deliveryChargeByHand
    ? t('byHand')
    : order.deliveryZone
      ? i18n.language === 'bn'
        ? order.deliveryZone.name.bn
        : order.deliveryZone.name.en
      : t('byHand');
  return (
    <Card>
      <h3 className="text-[16px] font-semibold">{t('pricing')}</h3>
      {/* QD-12, QD-13: the goods before the cuts, each cut as its own line, the free delivery struck. */}
      <Kv label={t('subtotal')} value={formatTaka(String(Number(order.subtotal) + cuts))} />
      {rules
        .filter((rule) => Number(rule.cut) > 0)
        .map((rule) => (
          <div key={rule.productId}>
            <Kv
              label={t('qdCut', { name: rule.productName })}
              value={<span className="font-semibold text-success">−{formatTaka(rule.cut)}</span>}
            />
            <p className="-mt-0.5 mb-1.5 text-[13px] text-neutral-700">{ruleNote(rule)}</p>
          </div>
        ))}
      {counter ? null : (
        <Kv
          label={t('deliveryZone', { zone })}
          value={
            waived > 0 ? (
              <span>
                <s className="mr-1.5 text-fg-muted">{formatTaka(String(waived))}</s>
                <b className="text-success">{t('qdFree')}</b>
              </span>
            ) : (
              formatTaka(order.deliveryCharge)
            )
          }
        />
      )}
      {waived > 0 ? (
        <p className="-mt-0.5 mb-1.5 text-[13px] text-neutral-700">
          {order.deliveryFreeBy === DeliveryFreeBy.Offer || !freeRule
            ? t('qdOfferWhy', { amount: formatTaka(String(waived)) })
            : t('qdFreeWhy', {
                name: freeRule.productName,
                rule: ruleTagText(freeRule, freeRule.stockUnit, lang),
                amount: formatTaka(String(waived)),
              })}
        </p>
      ) : null}
      {Number(order.discount) > 0 ? (
        <Kv label={t('discount')} value={`−${formatTaka(order.discount)}`} />
      ) : null}
      <Kv label={t('total')} value={formatTaka(order.grandTotal)} total />
      {order.taxes.map((tax) => (
        <p key={tax.name} className="-mt-0.5 mb-1.5 text-[13px] text-fg-muted">
          {t('taxIn', { name: tax.name, rate: Number(tax.rate) })}{' '}
          <span className="num">
            <Taka amount={tax.amount} />
          </span>
        </p>
      ))}
      {paid > 0 ? <Kv label={t('paid')} value={formatTaka(paid)} /> : null}
      {due === 0 && paid > 0 ? (
        <Kv label={t('due')} value={formatTaka(0)} />
      ) : due > 0 ? (
        <Kv
          // The fixes PR (2026-11-14): what is left on a delivery is collected on delivery, an advance paid or not.
          label={counter ? t('due') : t('cod')}
          value={<span className="font-semibold text-accent-text">{formatTaka(due)}</span>}
        />
      ) : null}
    </Card>
  );
}

/**
 * The payments received (ORD-15), each with who recorded it; a voided one struck through (ORD-22). Record payment while
 * something is due, and Void on a payment recorded by mistake, for someone who may manage payments.
 */
function PaymentsCard({
  order,
  canRecord,
  canLink,
  onRecord,
  onLink,
  onVoid,
  onRefund,
}: {
  order: Order;
  canRecord: boolean;
  canLink: boolean;
  onRecord: () => void;
  onLink: () => void;
  onVoid: (payment: OrderPayment) => void;
  onRefund: (payment: OrderPayment) => void;
}): React.JSX.Element {
  const { t } = useTranslation('orders');
  const { viewer } = useShell();
  const may = (permission: Permission) => allows(viewer, [permission]);
  return (
    <Card>
      <SectionHead
        link={
          canRecord ? (
            <button type="button" onClick={onRecord}>
              {t('recordPay')}
            </button>
          ) : undefined
        }
      >
        {t('payment')}
      </SectionHead>
      {order.payments.length === 0 ? (
        <p className="mt-1.5 text-[14px] text-fg-muted">
          {atCounter(order) ? t('noPaymentsCounter') : t('noPayments')}
        </p>
      ) : (
        order.payments.map((payment) => (
          <PaymentRow
            key={payment.id}
            payment={payment}
            onVoid={
              voidable(payment, may)
                ? () => {
                    onVoid(payment);
                  }
                : null
            }
            onRefund={
              refundable(payment, may)
                ? () => {
                    onRefund(payment);
                  }
                : null
            }
          />
        ))
      )}
      {canLink ? (
        <div className="mt-2.5">
          <Button tone="outline" size="sm" onClick={onLink}>
            <Icon name="share" />
            {t('linkSend')}
          </Button>
        </div>
      ) : null}
    </Card>
  );
}

function PaymentRow({
  payment,
  onVoid,
  onRefund,
}: {
  payment: OrderPayment;
  onVoid: (() => void) | null;
  onRefund: (() => void) | null;
}): React.JSX.Element {
  const { t } = useTranslation('orders');
  const words = useOrderWords();
  const when = useWhen();
  const wallet = walletColour(payment.method);
  const cashLike =
    payment.method === PaymentMethod.CashOnDelivery || payment.method === PaymentMethod.Cash;
  const gone = payment.voided !== null || payment.refunded !== null;
  // The fixes PR's `fx-pay-both` (2026-11-14): verified by the gateway or the listener, said so, with no Void.
  const auto = autoVerified(payment);
  const by =
    payment.verificationLevel === VerificationLevel.Listener
      ? t('byListener', { time: when(payment.verifiedAt) })
      : payment.verificationLevel === VerificationLevel.Gateway
        ? t('byGateway', { wallet: words.method(payment.method), time: when(payment.verifiedAt) })
        : t('payBy', { who: payment.verifiedBy?.name ?? '', time: when(payment.verifiedAt) });
  return (
    <div className="pt-3">
      <div className="flex items-center gap-3">
        {wallet ? (
          <span
            className="flex size-10 flex-none items-center justify-center rounded-button border border-line bg-white text-[11px] font-bold"
            style={{ color: wallet }}
          >
            {words.method(payment.method)}
          </span>
        ) : (
          <span className="flex size-10 flex-none items-center justify-center rounded-button bg-neutral-100 text-fg-muted">
            <Icon name={payment.method === PaymentMethod.CashOnDelivery ? 'truck' : 'banknote'} />
          </span>
        )}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span
            className={`num text-[16px] font-medium ${gone ? 'text-fg-muted line-through' : ''}`}
          >
            {formatTaka(payment.amount)} ·{' '}
            {cashLike || !payment.transactionId
              ? words.method(payment.method)
              : t('trxId', { id: payment.transactionId })}
          </span>
          {auto && !payment.senderNumber ? null : (
            <span className="num text-[14px] text-fg-muted">
              {[
                payment.senderNumber ? bangladeshiPhone.display(payment.senderNumber) : null,
                auto ? null : by,
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          )}
          {auto ? (
            <span className="text-[14px] text-fg-muted">
              {gone ? null : <StatusTag tone="ok">{t('autoVerifiedTag')}</StatusTag>} {by}
            </span>
          ) : null}
          {payment.voided ? (
            <span className="text-[14px] text-danger-text">
              {t('voided', { reason: payment.voided.reason })}
            </span>
          ) : null}
          {payment.refunded ? (
            <span className="text-[14px] text-fg-muted">
              {t('refundedLine', {
                note: payment.refunded.note,
                who: payment.refunded.by?.name ?? '',
                time: when(payment.refunded.at),
              })}
            </span>
          ) : null}
        </span>
      </div>
      {onVoid || onRefund ? (
        <div className="mt-1.5 ms-[52px] flex gap-2">
          {onRefund ? (
            <Button tone="ghost" size="xs" onClick={onRefund}>
              {t('refundIt')}
            </Button>
          ) : null}
          {onVoid ? (
            <Button tone="ghost" size="xs" onClick={onVoid}>
              {t('voidIt')}
            </Button>
          ) : null}
        </div>
      ) : null}
      {auto && onRefund ? (
        <p className="mt-1.5 ms-[52px] flex items-start gap-1.5 text-[14px] text-fg-muted">
          <span className="mt-0.5 flex flex-none">
            <Icon name="lock" size={14} />
          </span>
          {t('noVoid')}
        </p>
      ) : null}
    </div>
  );
}

/**
 * A courier booking's line at the top (Part 36): a lost answer, settled from the panel or asked by the order's number every 15
 * minutes; a parcel taken whose stock couldn't be; a part delivery and a parcel coming back, counted with Return items.
 */
function CourierBanner({
  order,
  asks,
}: {
  order: Order;
  /** Whether its courier is asked by the order's number; null when that can't be known here, undefined while it loads. */
  asks: boolean | null | undefined;
}): React.JSX.Element | null {
  const { t } = useTranslation('orders');
  const parcel = order.parcel;
  if (!parcel) return null;
  const c = courierName(parcel.courierKey);
  if (parcel.state === ParcelState.Unknown) {
    if (asks === undefined) return null;
    // The words must be true: who can't read the couriers is told only that no answer came.
    return (
      <Banner tone="warn">
        {asks === true
          ? t('crLostB', { c })
          : asks === false
            ? t('crLostStaff', { c })
            : t('crLostUnknown', { c })}
      </Banner>
    );
  }
  if (parcel.state !== ParcelState.Booked) return null;
  if (!parcel.settled && parcel.settleProblem !== null) {
    // The sketch's sentence names a serial; only a serial's problem says so (the words must be true).
    return (
      <Banner tone="warn">
        {parcel.settleProblem.startsWith('Serial') ? t('crStockProblem') : t('crStockProblemAny')}
      </Banner>
    );
  }
  if (parcel.reading === ParcelReading.PartlyDelivered && order.status !== OrderStatus.Cancelled) {
    return (
      <Banner tone="warn">
        {t('crPartlyB', { c, a: formatTaka(parcel.cashCollected ?? '0') })}
      </Banner>
    );
  }
  if (parcel.reading === ParcelReading.Returning && order.status === OrderStatus.Shipped) {
    return <Banner tone="neutral">{t('crReturningB')}</Banner>;
  }
  return null;
}

/**
 * Where it goes (Part 36): the Courier card once booked, or while what its courier reported needs a look; Shipping once sent by
 * hand; before either, the Courier card's "Not booked yet" where a courier is connected, else Shipping's own line.
 */
function DeliveryCard({
  order,
  connected,
  canManage,
}: {
  order: Order;
  connected: CourierConnection[];
  canManage: boolean;
}): React.JSX.Element {
  const parcel = order.parcel;
  if (parcel && (parcel.state === ParcelState.Booked || parcel.attention !== null)) {
    return <CourierCard order={order} parcel={parcel} canManage={canManage} />;
  }
  if (!order.shippedAt && connected.length > 0 && order.status !== OrderStatus.Cancelled) {
    const first = connected.find((each) => each.isDefault) ?? connected[0];
    return <NotBookedCard defaultName={first?.name ?? ''} />;
  }
  return <ShippingCard order={order} />;
}

/** Shipping by hand (ORD-09): the courier and tracking once sent, else when they are added. */
function ShippingCard({ order }: { order: Order }): React.JSX.Element {
  const { t } = useTranslation('orders');
  const when = useWhen();
  const shipped = order.history
    .filter(
      (each) =>
        each.field === OrderHistoryField.FulfillmentStatus && each.to === FulfillmentStatus.Shipped,
    )
    .at(-1);
  return (
    <Card>
      <h3 className="text-[16px] font-semibold">{t('shipping')}</h3>
      {order.shippedAt ? (
        <>
          <Kv label={t('courier')} value={order.courierName ?? ''} />
          <Kv
            label={t('tracking')}
            value={
              <>
                {order.trackingCode}
                {order.trackingCode && order.trackingLink ? ' · ' : null}
                {order.trackingLink ? (
                  <a
                    href={order.trackingLink}
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-primary no-underline"
                  >
                    {t('openLink')}
                  </a>
                ) : null}
              </>
            }
          />
          <Kv
            label={t('shippedBy')}
            value={[shipped?.by?.name, when(order.shippedAt)].filter(Boolean).join(' · ')}
          />
        </>
      ) : (
        <p className="mt-1.5 text-[14px] text-fg-muted">{t('notShipped')}</p>
      )}
    </Card>
  );
}

/** What happened to the order, newest first. */
function TimelineCard({ order }: { order: Order }): React.JSX.Element {
  const { t } = useTranslation('orders');
  const when = useWhen();
  const line = useTimelineLine(order);
  const lines = [...order.history]
    .reverse()
    .map((each, index) => ({ key: index, each, shown: line(each) }))
    .filter((row) => row.shown !== null);
  return (
    <Card>
      <h3 className="text-[16px] font-semibold">{t('timeline')}</h3>
      <div className="mt-2">
        {lines.map(({ key, each, shown }) =>
          shown ? (
            <TimelineRow
              key={key}
              dot={shown.dot}
              text={shown.text}
              sub={shown.sub || undefined}
              when={when(each.at)}
            />
          ) : null,
        )}
      </div>
    </Card>
  );
}

/** How a history entry reads on the timeline; null for one it leaves out (a payment's status, on Payments). */
function useTimelineLine(order: Order) {
  const { t } = useTranslation('orders');
  const words = useOrderWords();
  const counter = atCounter(order);
  const by = (each: OrderHistory) => each.by?.name ?? null;
  const join = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(' · ');

  return (each: OrderHistory): { dot: TimelineDot; text: string; sub: string } | null => {
    switch (each.field) {
      case OrderHistoryField.Created:
        return {
          dot: 'plain',
          text: t('tlPlaced'),
          sub: join(
            words.source(order.source),
            order.source === OrderSource.Dashboard ? by(each) : null,
          ),
        };
      case OrderHistoryField.Confirmed:
        // The fixes PR (2026-11-14): confirmed by its verified advance payment, no one's call.
        return confirmedByPayment(each)
          ? { dot: 'on', text: t('tlConfirmed'), sub: t('autoConfirmed') }
          : { dot: 'on', text: t('tlConfirmed'), sub: join(each.note, by(each)) };
      case OrderHistoryField.StatusOverride:
        if (each.to === StatusOverride.Cancelled) {
          return {
            dot: 'bad',
            text: t('tlCancelled'),
            sub: join(words.reasonNote(each.note), by(each)),
          };
        }
        if (each.to === StatusOverride.Hold) {
          return { dot: 'plain', text: t('tlHold'), sub: join(each.note, by(each)) };
        }
        if (each.to === StatusOverride.InReview) {
          return { dot: 'plain', text: t('tlInReview'), sub: join(each.note, by(each)) };
        }
        return { dot: 'plain', text: t('tlReleased'), sub: join(each.note, by(each)) };
      case OrderHistoryField.FulfillmentStatus:
        if (each.to === FulfillmentStatus.Shipped) {
          return counter
            ? null
            : { dot: 'on', text: t('tlShipped'), sub: join(order.courierName, order.trackingCode) };
        }
        if (each.to === FulfillmentStatus.Delivered) {
          const collected = order.payments.find(
            (payment) =>
              payment.voided === null &&
              (payment.method === PaymentMethod.CashOnDelivery ||
                (counter && payment.method === PaymentMethod.Cash)),
          );
          return {
            dot: 'on',
            text: counter ? t('tlHandedOver') : t('tlDelivered'),
            sub: collected
              ? `${formatTaka(collected.amount)} ${words.method(collected.method)}`
              : join(by(each)),
          };
        }
        if (each.to === FulfillmentStatus.Returned) {
          return { dot: 'plain', text: t('tlReturned'), sub: join(each.note, by(each)) };
        }
        return null;
      case OrderHistoryField.UnitPrice:
        return {
          dot: 'plain',
          text: t('tlPrice'),
          sub: t('tlPriceSub', {
            product: each.note ?? '',
            from: formatTaka(each.from ?? 0),
            to: formatTaka(each.to ?? 0),
          }),
        };
      case OrderHistoryField.DeliveryCharge:
        return {
          dot: 'plain',
          text: t('tlDeliveryCharge'),
          sub: `${formatTaka(each.from ?? 0)} → ${formatTaka(each.to ?? 0)}`,
        };
      case OrderHistoryField.Return:
        return { dot: 'plain', text: t('tlItemsBack'), sub: join(each.note, by(each)) };
      default:
        return null;
    }
  };
}
