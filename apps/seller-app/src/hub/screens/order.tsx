import { RuleMoney, workingRules } from '../ui/rule-money';
import {
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, Share, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { copyText } from '../../../modules/lytro-share/src';
import { NetBar } from '../../ui/net-bar';
import { color, font } from '../../ui/theme';
import { failureOf, useHub, useLoad, type Failure, type RootParams } from '../hub-context';
import {
  CANCEL_REASONS,
  type CancelReason,
  type CourierAdapter,
  type CourierConnection,
  type Order,
  type OrderPayment,
  type OrderSerialItem,
} from '../model';
import {
  choicesOf,
  clock,
  dayWord,
  firstShortItem,
  laterAt,
  laterTimes,
  localPhone,
  shortName,
  allows,
  shortOf,
  stepOf,
  taka,
  whatsappLink,
  type OrderChoices,
} from '../rules';
import {
  Btn,
  Chip,
  Icon,
  IconButton,
  MenuRow,
  Note,
  Sheet,
  SkeletonRows,
  T,
  TealHeader,
  Thumb,
  type IconName,
} from '../ui/kit';
import { ErrorNote, LoadFailed } from '../ui/failure';
import { FraudSheet } from '../ui/fraud';
import { ItemBlock } from '../ui/item-chips';
import { Text } from '../../ui/text';
import { hw, hwOf } from '../words';
import { CourierTile } from '../../couriers/ui';
import { hasLogo } from '../../ui/brand-logos';
import { BookFlow, CancelBookingDialog, LostNote, SettleSheet } from './order-courier';
import { OverQuotaApi } from '../../over-quota/over-quota-api';
import { lockWayOf, quotaLocked, unlockLabel } from '../../over-quota/rules';
import { LockCard, OpenLockBtn } from '../../over-quota/ui';
import { useUnlock } from '../../over-quota/unlock';
import { ow } from '../../over-quota/words';
import {
  PaymentLinkSheet,
  PaymentsCard,
  RecordPaymentSheet,
  RefundDialog,
  VoidDialog,
} from './order-money';
import {
  DeleteDialog,
  DeliverDialog,
  HandOverDialog,
  PictureView,
  ReturnSheet,
  SerialSheet,
  ShipSheet,
  StockCard,
  useStep,
} from './order-steps';

type Open =
  | { kind: 'menu' }
  | { kind: 'cancel'; fromCall: boolean; note: string }
  | { kind: 'call' }
  | { kind: 'later'; note: string }
  | { kind: 'book' }
  | { kind: 'ship' }
  | {
      kind: 'shipSerials';
      input: { courierName: string; trackingCode: string; trackingLink: string };
    }
  | { kind: 'handover' }
  | { kind: 'deliver' }
  | { kind: 'return' }
  | { kind: 'delete' }
  | { kind: 'pay' }
  | { kind: 'link' }
  | { kind: 'void'; payment: OrderPayment }
  | { kind: 'refund'; payment: OrderPayment }
  | { kind: 'settle' }
  | { kind: 'cancelBooking' }
  | null;

/** The header's status pill colours, by the sketch's detHdr calls. */
const PILL: Record<string, [string, string]> = {
  p: ['#ffefcc', '#4a3200'],
  c: ['#cde8e3', '#06201c'],
  s: ['#dde8ff', '#0b3a7a'],
  h: ['#efe3ff', '#3a1f66'],
  d: ['#dcf2dc', '#14521a'],
  x: ['#ececec', '#3d3d3d'],
};

/**
 * C-15, C-18, C-20…C-22, C-34, C-46…C-66: one order. The teal header with what the customer pays and the status; the
 * next step (C-18), the booking (C-20), a lost booking (C-49) or the courier's news (C-21); the hold (C-34) and what is
 * short, its stock added here (C-22); the customer, the items and the payments. The one next step is amber at the foot,
 * the rest in ⋮ (C-16, C-46): payments, delivered, returns, shipping by hand, the booking's cancel and delete.
 */
export function OrderScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<NavigationProp<RootParams>>();
  const route = useRoute<RouteProp<RootParams, 'Order'>>();
  const { id } = route.params;
  const loaded = useLoad(() => hub.api.order(id), [id]);
  const [order, setOrder] = useState<Order | null>(null);
  const [open, setOpen] = useState<Open>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Failure | null>(null);
  const [checking, setChecking] = useState(false);
  const [picture, setPicture] = useState<string | null>(null);
  const insets = useSafeAreaInsets();
  useEffect(() => {
    if (loaded.data) setOrder(loaded.data);
  }, [loaded.data]);
  // Called from the list (swipe left): how did it go?
  const askedCall = route.params.call === true;
  useEffect(() => {
    if (askedCall && order) setOpen({ kind: 'call' });
  }, [askedCall, order?.id]);
  // C-24: back from a print, শিপড মার্ক করুন opens the ship sheet.
  const askedShip = route.params.ship === true;
  useEffect(() => {
    if (askedShip && order) setOpen({ kind: 'ship' });
  }, [askedShip, order?.id]);
  const can = order ? choicesOf(order, hub.viewer) : null;
  // Whether booking or shipping by hand is the next step (by hand when no courier is connected), and whether Lytro asks
  // a lost booking's courier by the order's number.
  const lost = order?.parcel?.state === 'unknown';
  const couriers = useLoad(
    () =>
      can?.book === true || lost
        ? hub.api.couriers()
        : Promise.resolve(null as CourierConnection[] | null),
    [can?.book, lost],
  );
  const adapters = useLoad(
    () =>
      can?.cancelBooking === true ? hub.api.adapters() : Promise.resolve([] as CourierAdapter[]),
    [can?.cancelBooking],
  );
  const needsSerials =
    open?.kind === 'ship' || open?.kind === 'shipSerials' || open?.kind === 'handover';
  const serials = useLoad(
    () => (needsSerials ? hub.api.serials(id) : Promise.resolve(null as OrderSerialItem[] | null)),
    [needsSerials],
  );
  const serialStep = useStep();
  // OQ-02, OQ-05, OQ-06: an order locked past the plan's quota shows its card, from where the month's orders stand.
  const locked = order !== null && quotaLocked(order);
  const overQuota = useMemo(() => new OverQuotaApi(hub.client), [hub.client]);
  const quota = useLoad(
    () => (locked ? overQuota.summary() : Promise.resolve(null)),
    [locked, order?.id],
  );
  // OQ-03, OQ-07: one unlock opens the order at once, the snackbar says what it took.
  const unlocking = useUnlock({
    onOpened: (next) => {
      setOrder(next);
    },
    onDone: () => {
      quota.reload();
    },
  });
  const topUp = (): void => {
    navigation.navigate('Tabs', { screen: 'money', params: { topUp: true, at: Date.now() } });
  };

  const web = (): void => {
    navigation.navigate('Web', { path: `/${hub.slug}/orders/${id}` });
  };
  // SA-12 (C-23): the label, printed natively.
  const printLabel = (): void => {
    setOpen(null);
    navigation.navigate('Print', { ids: [id] });
  };
  const changed = (next: Order, toast?: string): void => {
    setOrder(next);
    setOpen(null);
    setError(null);
    hub.reloadHome();
    if (toast) hub.toast(toast);
  };
  const run = (work: () => Promise<Order>, toast?: string): void => {
    setBusy(true);
    setError(null);
    work()
      .then((next) => {
        changed(next, toast);
      })
      .catch((failure: unknown) => {
        setError(failureOf(failure));
      })
      .finally(() => {
        setBusy(false);
      });
  };
  const close = (): void => {
    setOpen(null);
    setError(null);
  };

  if (!order || !can) {
    return (
      <View style={styles.screen}>
        <TealHeader height={220}>
          <View style={styles.topRow}>
            <IconButton
              icon="back"
              label="back"
              tint="#fff"
              onPress={() => {
                navigation.goBack();
              }}
            />
          </View>
        </TealHeader>
        <View style={{ marginTop: 188 + insets.top }}>
          <NetBar />
          {loaded.error ? (
            <LoadFailed
              title={hw('orderDidntLoad')}
              failure={failureOf(loaded.error)}
              onRetry={loaded.reload}
            />
          ) : (
            <SkeletonRows rows={3} />
          )}
        </View>
      </View>
    );
  }

  const now = new Date();
  const phone = order.customerPhone;
  const name = order.customerName ?? phone ?? '';
  const connected = (couriers.data ?? []).filter((each) => !each.retiring || each.isDefault);
  // With no courier connected, the next step is Mark shipped by hand (agreed 2026-11-06, as the web).
  const byHand = can.book && couriers.data !== null && connected.length === 0;
  const short = Number(order.short) > 0;
  // OC-01, OC-07: under শিপড মার্ক করুন, one line says booking exists (not while the order waits for stock).
  const courierLine = byHand && !short && order.status !== 'shipped';
  const stockItem = can.addStock ? firstShortItem(order) : null;
  const asks =
    (couriers.data ?? []).find((each) => each.courierKey === order.parcel?.courierKey)
      ?.asksByOrderNumber === true;
  const call = (): void => {
    if (phone === null) return;
    void Linking.openURL(`tel:${phone}`);
    if (can.call) setOpen({ kind: 'call' });
  };
  const whatsapp = (): void => {
    if (phone === null) return;
    const items = order.items
      .map((item) => `${item.productName} × ${String(Number(item.quantity))}`)
      .join(', ');
    const text = hw('waGreeting', {
      shop: hub.me?.tenant?.shopName ?? '',
      n: order.orderNumber,
      items,
      total: taka(order.grandTotal),
    });
    void Linking.openURL(whatsappLink(phone, text));
  };
  const shareTracking = (): void => {
    if (order.trackingLink) void Share.share({ message: order.trackingLink });
  };
  const step = (
    label: string,
    onPress: () => void,
    extra: {
      icon?: IconName;
      tone?: 'outline' | 'tonal';
      disabled?: boolean;
      busy?: boolean;
    } = {},
  ): React.JSX.Element => (
    <Btn
      icon={extra.icon}
      tone={extra.tone}
      label={label}
      busy={extra.busy}
      disabled={extra.disabled}
      onPress={onPress}
      style={{ flex: 1 }}
    />
  );
  const sent = (input: { courierName: string; trackingCode: string; trackingLink: string }) =>
    hw('shippedToast', { c: input.courierName, k: input.trackingCode || input.trackingLink });

  return (
    <View style={styles.screen}>
      <OrderBody
        order={order}
        can={can}
        now={now}
        footLine={courierLine}
        onBack={() => {
          navigation.goBack();
        }}
        onMenu={() => {
          setOpen({ kind: 'menu' });
        }}
        {...(can.print ? { onPrint: printLabel } : {})}
        onCall={call}
        onWhatsapp={whatsapp}
        onCheck={() => {
          setChecking(true);
        }}
        onCopy={(text) => {
          if (copyText(text)) hub.toast(hw('copied'));
        }}
        onSync={() => {
          run(() => hub.api.syncParcel(order.id));
        }}
        onPicture={setPicture}
        top={
          locked ? (
            quota.data ? (
              <LockCard
                view={quota.data}
                onUnlock={() => {
                  if (quota.data) unlocking.askOne(order.id, quota.data);
                }}
                onUpgrade={() => {
                  navigation.navigate('Plans');
                }}
                onTopUp={topUp}
                onPlan={() => {
                  navigation.navigate('Plans');
                }}
              />
            ) : null
          ) : lost ? (
            <LostNote
              order={order}
              asks={asks}
              canSettle={can.settle}
              onSettle={() => {
                setOpen({ kind: 'settle' });
              }}
            />
          ) : can.retry && order.parcel?.settleProblem ? (
            <Note kind="info" icon="warn">
              {order.parcel.settleProblem.startsWith('Serial')
                ? hw('crStockProblem')
                : hw('crStockProblemAny')}
            </Note>
          ) : null
        }
        stock={
          stockItem && (order.status === 'confirmed' || order.status === 'processing') ? (
            <StockCard
              item={stockItem}
              onAdded={(filled) => {
                hub.toast(filled > 0 ? hw('stockFilled', { n: filled }) : hw('stockAdded'));
                hub.reloadHome();
                loaded.reload();
              }}
            />
          ) : null
        }
        payments={
          <PaymentsCard
            order={order}
            now={now}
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
        }
      />
      <View
        style={[styles.foot, { paddingBottom: 30 + insets.bottom - Math.min(insets.bottom, 20) }]}
      >
        <View style={styles.footRow}>
          {locked && (quota.data === null || lockWayOf(quota.data) === 'staff') ? (
            // OQ-15: staff who may not spend the credits (or the month not read yet): only ⋮, for its free cancel.
            <IconButton
              icon="more"
              label="more"
              tint={color.onSurface}
              onPress={() => {
                setOpen({ kind: 'menu' });
              }}
              style={styles.more}
            />
          ) : locked && quota.data ? (
            // OQ-02, OQ-05, OQ-06: the foot is the card's first way: the unlock, a trial's plan, or the top-up.
            lockWayOf(quota.data) === 'trial' ? (
              step(ow('choosePlan'), () => {
                navigation.navigate('Plans');
              })
            ) : lockWayOf(quota.data) === 'short' ? (
              step(ow('topUp'), topUp)
            ) : (
              <OpenLockBtn
                label={unlockLabel(quota.data.rates.unlock)}
                onPress={() => {
                  if (quota.data) unlocking.askOne(order.id, quota.data);
                }}
                style={styles.footUnlock}
              />
            )
          ) : order.status === 'shipped' ? (
            <>
              <Btn
                tone="outline"
                icon="call"
                label={hw('customer')}
                onPress={call}
                style={{ flex: 1 }}
              />
              {can.returnItems && can.coming ? (
                <Btn
                  tone="tonal"
                  label={hw('returnItems')}
                  onPress={() => {
                    setOpen({ kind: 'return' });
                  }}
                  style={{ flex: 1.3 }}
                />
              ) : order.trackingLink ? (
                <Btn
                  tone="tonal"
                  icon="share"
                  label={hw('trackingLink')}
                  onPress={shareTracking}
                  style={{ flex: 1.3 }}
                />
              ) : can.deliver ? (
                <Btn
                  label={hw('deliveredBtn')}
                  onPress={() => {
                    setOpen({ kind: 'deliver' });
                  }}
                  style={{ flex: 1.3 }}
                />
              ) : null}
            </>
          ) : (
            <>
              {/* C-20: a booked order's foot is its tracking link and its label; ⋮ stays in the header. */}
              {can.booked && can.print && order.trackingLink && !can.retry && !can.settle ? null : (
                <IconButton
                  icon="more"
                  label="more"
                  tint={color.onSurface}
                  onPress={() => {
                    setOpen({ kind: 'menu' });
                  }}
                  style={styles.more}
                />
              )}
              {can.handOver ? (
                step(
                  hw('handOver'),
                  () => {
                    setOpen({ kind: 'handover' });
                  },
                  { disabled: short },
                )
              ) : can.release ? (
                <>
                  <Btn
                    tone="outline"
                    label={hw('releaseHold')}
                    busy={busy}
                    onPress={() => {
                      run(() => hub.api.setHold(order.id, false), hw('releasedToast'));
                    }}
                    style={{ flex: 1 }}
                  />
                  {can.call ? (
                    <Btn icon="call" label={hw('call')} onPress={call} style={{ flex: 1.2 }} />
                  ) : null}
                </>
              ) : can.confirm ? (
                step(
                  hw('confirmIt'),
                  () => {
                    run(
                      () => hub.api.logCall(order.id, { outcome: 'confirmed' }),
                      hw('confirmedToast', { n: order.orderNumber }),
                    );
                  },
                  { icon: 'check', busy },
                )
              ) : can.settle ? (
                // C-49: settled from the note above; booking again waits until then.
                <View style={styles.greyStep}>
                  <Icon name="truck" size={20} color="#6a7875" />
                  <T size={15} weight={600} color="#6a7875">
                    {hw('bookIt')}
                  </T>
                </View>
              ) : can.retry ? (
                step(
                  hw('crTryAgain'),
                  () => {
                    run(() => hub.api.settleParcel(order.id, { outcome: 'retry' }));
                  },
                  { busy },
                )
              ) : can.book ? (
                byHand ? (
                  step(
                    hw('markShipped'),
                    () => {
                      setOpen({ kind: 'ship' });
                    },
                    // OB-9: the order waits for stock (C-22); its ship step waits too.
                    { icon: 'truck', disabled: short },
                  )
                ) : (
                  step(
                    hw('bookIt'),
                    () => {
                      setOpen({ kind: 'book' });
                    },
                    { icon: 'truck', disabled: short || couriers.data === null },
                  )
                )
              ) : can.booked && can.print ? (
                // C-20: booked and waiting for the pickup: the tracking link, and the label to stick on.
                <>
                  {order.trackingLink ? (
                    <Btn
                      tone="outline"
                      icon="share"
                      label={hw('trackingLink')}
                      onPress={shareTracking}
                      style={{ flex: 1 }}
                    />
                  ) : null}
                  <Btn
                    icon="print"
                    label={hw('printLabel')}
                    onPress={printLabel}
                    style={{ flex: 1.3 }}
                  />
                </>
              ) : order.parcel && order.trackingLink ? (
                step(hw('trackingLink'), shareTracking, { icon: 'share', tone: 'tonal' })
              ) : can.returnItems ? (
                step(
                  hw('returnItems'),
                  () => {
                    setOpen({ kind: 'return' });
                  },
                  { tone: 'outline' },
                )
              ) : (
                step(hw('onWeb'), web, { icon: 'web', tone: 'outline' })
              )}
            </>
          )}
        </View>
        {courierLine ? (
          <CourierLine
            canConnect={allows(hub.viewer, 'couriers:manage')}
            onConnect={() => {
              navigation.navigate('Couriers');
            }}
          />
        ) : null}
      </View>
      {error && open === null ? (
        <View style={[styles.errorBar, { bottom: 96 + insets.bottom }]}>
          <ErrorNote failure={error} saving={false} />
        </View>
      ) : null}

      <Sheet open={open?.kind === 'menu'} onClose={close} scroll>
        <View style={styles.sheetHead}>
          <Thumb uri={order.items[0]?.thumbnail?.url} size={44} radius={12} />
          <View>
            <T size={16} weight={700}>
              {name}
            </T>
            <T size={13} color={color.onSurfaceVariant}>
              {`#${order.orderNumber} · ${taka(order.grandTotal)}`}
            </T>
          </View>
        </View>
        <View style={styles.divider} />
        {can.call && phone ? (
          <MenuRow icon="call" label={hw('call')} sub={phone} onPress={call} />
        ) : null}
        {phone && !can.locked ? (
          <MenuRow
            icon={<Icon name="whatsapp" color="#25D366" />}
            label={hw('waMessage')}
            sub={hw('waMessageD')}
            onPress={whatsapp}
          />
        ) : null}
        {can.cancelBooking ? (
          <MenuRow
            icon="close"
            label={hw('crCancelBooking')}
            sub={hw('crCancelBookingD')}
            onPress={() => {
              setOpen({ kind: 'cancelBooking' });
            }}
          />
        ) : null}
        {can.edit ? (
          <MenuRow
            icon="edit"
            label={hw('editOrder')}
            sub={can.editsBooked ? hw('crEditD') : undefined}
            onPress={() => {
              setOpen(null);
              navigation.navigate('EditOrder', { id: order.id });
            }}
          />
        ) : null}
        {can.print ? <MenuRow icon="print" label={hw('printLabel')} onPress={printLabel} /> : null}
        {can.book && !byHand ? (
          <MenuRow
            icon="truck"
            label={hw('shipHand')}
            sub={hw('shipHandD')}
            onPress={() => {
              setOpen({ kind: 'ship' });
            }}
          />
        ) : null}
        {can.deliver ? (
          <MenuRow
            icon="check"
            label={hw('markDelivered')}
            onPress={() => {
              setOpen({ kind: 'deliver' });
            }}
          />
        ) : null}
        {can.returnItems ? (
          <MenuRow
            icon="undo"
            label={hw('returnItems')}
            onPress={() => {
              setOpen({ kind: 'return' });
            }}
          />
        ) : null}
        {can.recordPayment ? (
          <MenuRow
            icon="pay"
            label={hw('recordTitle')}
            onPress={() => {
              setOpen({ kind: 'pay' });
            }}
          />
        ) : null}
        {can.paymentLink ? (
          <MenuRow
            icon="link"
            label={hw('linkSend')}
            onPress={() => {
              setOpen({ kind: 'link' });
            }}
          />
        ) : null}
        {can.hold ? (
          <MenuRow
            icon="lock"
            label={hw('putOnHold')}
            onPress={() => {
              run(() => hub.api.setHold(order.id, true), hw('heldToast'));
            }}
          />
        ) : can.booked && can.manage ? (
          <MenuRow
            icon="lock"
            label={hw('putOnHold')}
            sub={hw('crFirstBooking')}
            dim
            onPress={close}
          />
        ) : null}
        <MenuRow
          icon="web"
          label={hw('onWeb')}
          sub={hw('onWebD')}
          onPress={() => {
            setOpen(null);
            web();
          }}
        />
        {can.cancel || can.delete ? <View style={styles.divider} /> : null}
        {can.cancel && can.booked ? (
          <MenuRow
            icon="close"
            label={hw('cancelShort')}
            sub={hw('crFirstBooking')}
            dim
            onPress={close}
          />
        ) : can.cancel ? (
          <MenuRow
            icon="close"
            red
            label={hw('cancelOrder')}
            sub={hw('cancelOrderD')}
            onPress={() => {
              setOpen({ kind: 'cancel', fromCall: false, note: '' });
            }}
          />
        ) : null}
        {can.delete ? (
          <MenuRow
            icon="delete-outline"
            red
            label={hw('deleteMenu')}
            sub={hw('deleteMenuD')}
            onPress={() => {
              setOpen({ kind: 'delete' });
            }}
          />
        ) : null}
      </Sheet>

      <CancelSheet
        open={open?.kind === 'cancel'}
        order={order}
        busy={busy}
        error={error}
        onClose={close}
        onCancel={(reason, note) => {
          const fromCall = open?.kind === 'cancel' && open.fromCall;
          run(
            () =>
              fromCall
                ? hub.api.logCall(order.id, {
                    outcome: 'cancelled',
                    reason,
                    ...(note ? { note } : {}),
                  })
                : hub.api.cancel(order.id, reason, note),
            hw('cancelledToast'),
          );
        }}
      />

      <CallSheet
        open={open?.kind === 'call'}
        name={name}
        phone={phone ?? ''}
        busy={busy}
        error={error}
        onClose={close}
        onConfirmed={(note) => {
          run(
            () => hub.api.logCall(order.id, { outcome: 'confirmed', ...(note ? { note } : {}) }),
            hw('confirmedToast', { n: order.orderNumber }),
          );
        }}
        onNoAnswer={(note) => {
          run(
            () => hub.api.logCall(order.id, { outcome: 'no_answer', ...(note ? { note } : {}) }),
            hw('callSaved'),
          );
        }}
        onLater={(note) => {
          setOpen({ kind: 'later', note });
        }}
        onCancel={(note) => {
          setOpen({ kind: 'cancel', fromCall: true, note });
        }}
      />

      <LaterSheet
        open={open?.kind === 'later'}
        note={open?.kind === 'later' ? open.note : ''}
        now={now}
        busy={busy}
        error={error}
        onClose={close}
        onSave={(callBackAt, note) => {
          run(
            () =>
              hub.api.logCall(order.id, {
                outcome: 'call_back_later',
                callBackAt,
                ...(note ? { note } : {}),
              }),
            hw('callSaved'),
          );
        }}
      />

      {phone ? (
        <FraudSheet
          open={checking}
          phone={localPhone(phone) ?? phone}
          onClose={() => {
            setChecking(false);
          }}
        />
      ) : null}

      <BookFlow
        open={open?.kind === 'book'}
        order={order}
        onClose={close}
        onBooked={changed}
        onLost={() => {
          close();
          loaded.reload();
        }}
        onShipByHand={() => {
          setOpen({ kind: 'ship' });
        }}
      />

      <ShipSheet
        open={open?.kind === 'ship'}
        order={order}
        serials={serials.data}
        onClose={close}
        onNext={(input) => {
          serialStep.setFailure(null);
          setOpen({ kind: 'shipSerials', input });
        }}
        onDone={changed}
      />
      {open?.kind === 'shipSerials' ||
      (open?.kind === 'handover' && (serials.data ?? []).length > 0) ? (
        <SerialSheet
          open
          order={order}
          items={serials.data ?? []}
          label={open.kind === 'handover' ? hw('handOver') : hw('markShipped')}
          busy={serialStep.busy}
          failure={serialStep.failure}
          onClose={close}
          onSend={(picked) => {
            if (open.kind === 'shipSerials') {
              const input = open.input;
              serialStep.go(
                () =>
                  hub.api.ship(order.id, {
                    courierName: input.courierName,
                    ...(input.trackingCode ? { trackingCode: input.trackingCode } : {}),
                    ...(input.trackingLink ? { trackingLink: input.trackingLink } : {}),
                    serials: picked,
                  }),
                (next) => {
                  changed(next, sent(input));
                },
              );
            } else {
              serialStep.go(
                () => hub.api.handOver(order.id, picked),
                (next) => {
                  changed(next, hw('handedToast', { a: taka(order.due) }));
                },
              );
            }
          }}
        />
      ) : null}
      <HandOverDialog
        open={open?.kind === 'handover' && serials.data !== null && serials.data.length === 0}
        order={order}
        onClose={close}
        onDone={changed}
      />
      <DeliverDialog
        open={open?.kind === 'deliver'}
        order={order}
        onClose={close}
        onDone={changed}
      />
      <ReturnSheet open={open?.kind === 'return'} order={order} onClose={close} onDone={changed} />
      <DeleteDialog
        open={open?.kind === 'delete'}
        order={order}
        onClose={close}
        onDeleted={() => {
          setOpen(null);
          hub.reloadHome();
          hub.toast(hw('deletedToast', { n: order.orderNumber }));
          navigation.goBack();
        }}
      />
      <RecordPaymentSheet
        open={open?.kind === 'pay'}
        order={order}
        onClose={close}
        onSaved={changed}
      />
      <PaymentLinkSheet open={open?.kind === 'link'} order={order} onClose={close} />
      {unlocking.element}
      <VoidDialog
        payment={open?.kind === 'void' ? open.payment : null}
        order={order}
        onClose={close}
        onDone={(next) => {
          changed(next);
        }}
      />
      <RefundDialog
        payment={open?.kind === 'refund' ? open.payment : null}
        order={order}
        onClose={close}
        onDone={(next) => {
          changed(next);
        }}
      />
      <SettleSheet
        open={open?.kind === 'settle'}
        order={order}
        onClose={close}
        onDone={(next) => {
          changed(next);
        }}
      />
      <PictureView
        items={order.items}
        at={picture}
        onAt={setPicture}
        onClose={() => {
          setPicture(null);
        }}
      />
      <CancelBookingDialog
        open={open?.kind === 'cancelBooking'}
        order={order}
        adapters={adapters.data ?? []}
        onClose={close}
        onDone={(next) => {
          changed(next, hw('crCbDone'));
        }}
      />
    </View>
  );
}

/** The order page as drawn, from its values alone (the preview build shows it with the sketch's). */
export function OrderBody(props: {
  order: Order;
  can: OrderChoices;
  now: Date;
  onBack: () => void;
  onMenu: () => void;
  /** C-15, C-23: the header's print, for an order whose label prints (its address shown). */
  onPrint?: () => void;
  onCall: () => void;
  onWhatsapp: () => void;
  onCheck: () => void;
  onCopy: (text: string) => void;
  onSync: () => void;
  /** C-67: an item's picture, large. */
  onPicture?: (itemId: string) => void;
  /** Above the rest: a lost booking (C-49) or a parcel whose stock couldn't be taken. */
  top?: React.ReactNode;
  /** Under the items: adding the stock the order waits for (C-22). */
  stock?: React.ReactNode;
  /** The payments, once there are some. */
  payments?: React.ReactNode;
  /** OC-01: the foot carries the courier line too, so the page ends higher. */
  footLine?: boolean;
  /** LYTRO_PREVIEW builds only (OC-02…OC-06): the page scrolled to its items, as the sketch draws them. */
  scrollY?: number;
}): React.JSX.Element {
  const { order, now } = props;
  const insets = useSafeAreaInsets();
  const parcel = order.parcel;
  const courier = parcel ? hwOf('courier_', parcel.courierKey) : (order.courierName ?? '');
  const tone =
    order.status === 'hold'
      ? 'h'
      : order.status === 'shipped' || (parcel && parcel.state === 'booked')
        ? 's'
        : order.status === 'confirmed' || order.status === 'processing'
          ? 'c'
          : order.status === 'pending'
            ? 'p'
            : order.status === 'delivered' || order.status === 'completed'
              ? 'd'
              : 'x';
  const [pillBg, pillFg] = PILL[tone] ?? PILL.x ?? ['#ececec', '#3d3d3d'];
  const statusWord =
    order.status === 'shipped' && courier !== ''
      ? hw('shippedWith', { c: courier })
      : parcel?.state === 'booked' && order.status !== 'shipped'
        ? hw('bookedWith', { c: courier })
        : hwOf('st_', order.status);
  const due = Number(order.due) > 0;
  const sub =
    parcel?.state === 'unknown'
      ? hw('crLostHead')
      : order.status === 'hold' && order.holdUntil
        ? hw('holdCallAt', { t: `${dayWord(order.holdUntil, now)} ${clock(order.holdUntil)}` })
        : order.status === 'confirmed' && order.confirmedAt
          ? hw('confirmedAt', { d: dayWord(order.confirmedAt, now), t: clock(order.confirmedAt) })
          : `${dayWord(order.createdAt, now)} ${clock(order.createdAt)}${order.source === 'storefront' ? ` · ${hw('src_storefront')}` : ''}`;
  const firstShort = order.items.find((item) => shortOf(item) !== null) ?? null;
  const step = stepOf(order);
  // OQ-02: past the plan's quota, the closed padlock in the pill and the customer masked.
  const locked = quotaLocked(order);
  return (
    <>
      <TealHeader height={220}>
        <View style={styles.topRow}>
          <IconButton icon="back" label="back" tint="#fff" onPress={props.onBack} />
          <T size={16} weight={600} color="#fff" style={{ flex: 1 }}>
            {hw('orderNo', { n: order.orderNumber })}
          </T>
          {props.onPrint ? (
            <IconButton icon="print" label={hw('printLabel')} tint="#fff" onPress={props.onPrint} />
          ) : null}
          <IconButton icon="more" label="more" tint="#fff" onPress={props.onMenu} />
        </View>
        <View style={styles.total}>
          <T size={13.5} color="rgba(255,255,255,0.92)">
            {due ? hw('customerPays') : hw('paidAll')}
          </T>
          <T size={38} weight={700} color="#fff" line={1.15}>
            {taka(due ? order.due : order.grandTotal)}
          </T>
          <View style={styles.pillRow}>
            {locked ? (
              <View style={[styles.pill, styles.lockedPill, { backgroundColor: PILL.p?.[0] }]}>
                <Icon name="lock" size={14} color={PILL.p?.[1]} />
                <T size={13} weight={700} color={PILL.p?.[1]} clip>
                  {ow('locked')}
                </T>
              </View>
            ) : (
              <View style={[styles.pill, { backgroundColor: pillBg }]}>
                {/* One line at its whole width (T's clip): "কনফার্ম বাকি" keeps its second word. */}
                <T size={13} weight={700} color={pillFg} clip>
                  {statusWord}
                </T>
              </View>
            )}
            <T size={13} color="rgba(255,255,255,0.9)" lines={1} style={{ flexShrink: 1 }}>
              {sub}
            </T>
          </View>
        </View>
      </TealHeader>
      <ScrollView
        style={{ flex: 1, marginTop: 164 + insets.top }}
        contentContainerStyle={{ paddingBottom: props.footLine === true ? 160 : 110 }}
        {...(props.scrollY === undefined ? {} : { contentOffset: { x: 0, y: props.scrollY } })}
      >
        <NetBar />
        {props.top}
        {order.status === 'hold' && order.holdUntil ? (
          <Note kind="calm" icon="clock">
            {hw('holdNote', { t: `${dayWord(order.holdUntil, now)} ${clock(order.holdUntil)}` })}
          </Note>
        ) : null}
        {firstShort && (order.status === 'confirmed' || order.status === 'processing') ? (
          <View style={styles.shortCard}>
            <Icon name="box" size={20} color="#5c1410" />
            <View style={{ flex: 1 }}>
              <T size={14.5} weight={700} color="#5c1410">
                {hw('shortT', { p: shortName(firstShort) })}
              </T>
              <T size={13} color="#5c1410">
                {hw('shortB')}
              </T>
            </View>
          </View>
        ) : null}
        {step >= 1 && step <= 1 && order.status !== 'hold' ? (
          <View style={[styles.card, { paddingVertical: 14, paddingHorizontal: 8 }]}>
            <View style={{ flexDirection: 'row' }}>
              {(['stepConfirm', 'stepBook', 'stepShip', 'stepDeliver'] as const).map(
                (key, index) => {
                  const done = index < step;
                  const current = index === step;
                  return (
                    <View key={key} style={styles.step}>
                      <View
                        style={[
                          styles.stepDot,
                          done ? styles.stepDone : current ? styles.stepNow : null,
                        ]}
                      >
                        {done ? <Icon name="check" size={16} color="#fff" /> : null}
                      </View>
                      <T
                        size={12.5}
                        weight={current ? 700 : 500}
                        color={done || current ? color.onSurface : color.onSurfaceVariant}
                      >
                        {hw(key)}
                      </T>
                    </View>
                  );
                },
              )}
            </View>
            <T
              size={13}
              color={color.onSurfaceVariant}
              style={{ textAlign: 'center', marginTop: 10 }}
            >
              {hw('nextStep', { s: hw('stepBook') })}
            </T>
          </View>
        ) : null}
        {parcel && parcel.state === 'booked' && order.status !== 'shipped' ? (
          <View style={[styles.card, { padding: 14 }]}>
            <View style={styles.courierRow}>
              {/* Item 19: the courier's own mark; the truck for a courier without one. */}
              {hasLogo(parcel.courierKey) ? (
                <CourierTile courierKey={parcel.courierKey} />
              ) : (
                <View style={styles.courierTile}>
                  <Icon name="truck" size={20} color="#0b3a7a" />
                </View>
              )}
              <View style={{ flex: 1 }}>
                <T size={15} weight={700}>
                  {courier}
                </T>
                {parcel.consignmentId ? (
                  <T size={13} color={color.onSurfaceVariant}>
                    {hw('consignment', { c: parcel.consignmentId })}
                  </T>
                ) : null}
              </View>
              {parcel.consignmentId ? (
                <Pressable
                  hitSlop={10}
                  onPress={() => {
                    if (parcel.consignmentId) props.onCopy(parcel.consignmentId);
                  }}
                >
                  <T size={14} weight={600} color={color.primary}>
                    {hw('copy')}
                  </T>
                </Pressable>
              ) : null}
            </View>
            <View style={styles.grid}>
              <Figure label={hw('codTake')} value={taka(parcel.cod)} />
              <Figure
                label={hw('deliveryCharge')}
                value={taka(parcel.deliveryCharge ?? order.deliveryCharge)}
              />
            </View>
            <View style={styles.waitRow}>
              <Icon name="clock" size={20} color="#0b3a7a" />
              <T size={13.5} style={{ flex: 1 }}>
                {hw('waitingPickup')}
              </T>
            </View>
          </View>
        ) : null}
        {parcel &&
        (order.status === 'shipped' || parcel.news.length > 0) &&
        parcel.state !== 'cancelled' ? (
          <View style={[styles.card, { paddingTop: 16, paddingHorizontal: 16, paddingBottom: 6 }]}>
            <View style={[styles.courierRow, { marginBottom: 14 }]}>
              <View style={{ flex: 1 }}>
                <T size={15} weight={700}>
                  {hw('courierNews')}
                </T>
                <T size={12.5} color={color.onSurfaceVariant}>
                  {[
                    parcel.consignmentId ? hw('consignment', { c: parcel.consignmentId }) : null,
                    parcel.lastNewsAt
                      ? hw('checkedAgo', {
                          t: `${dayWord(parcel.lastNewsAt, now)} ${clock(parcel.lastNewsAt)}`,
                        })
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </T>
              </View>
              <Btn
                small
                tone="tonal"
                icon="refresh"
                label={hw('sync')}
                onPress={props.onSync}
                style={{ height: 32 }}
              />
            </View>
            {[...parcel.news].reverse().map((news, index) => (
              <Event
                key={`${news.at}-${String(index)}`}
                title={news.message.bn ?? news.message.en ?? news.rawStatus ?? ''}
                sub={news.rawStatus && courier ? `${courier}: "${news.rawStatus}"` : ''}
                time={`${dayWord(news.at, now)} ${clock(news.at)}`}
                state={index === 0 ? 'now' : 'done'}
              />
            ))}
            <Event
              title={hw('booked')}
              sub=""
              time={`${dayWord(parcel.createdAt, now)} ${clock(parcel.createdAt)}`}
              state="done"
            />
            <Event
              title={hw('delivered')}
              sub={hw('codWillTake', { a: taka(parcel.cod) })}
              time=""
              state="last"
            />
          </View>
        ) : null}
        {locked ? (
          // OQ-02: the first letter, the phone's first and last three, the district; no call, no WhatsApp.
          <View style={[styles.card, { padding: 14 }]}>
            <View style={styles.courierRow}>
              <View style={{ flex: 1 }}>
                <T size={16} weight={700}>
                  {order.customerName ?? ''}
                </T>
                {order.customerPhone ? <T size={14.5}>{order.customerPhone}</T> : null}
              </View>
              <View style={styles.lockCircle}>
                <Icon name="lock" size={20} color={color.onSurfaceVariant} />
              </View>
            </View>
            {order.district ? (
              <View style={styles.addressRow}>
                <Icon name="pin" size={20} color={color.onSurfaceVariant} />
                <T size={14} style={{ flex: 1 }}>
                  {ow('district', { name: order.district.nameBn })}
                </T>
              </View>
            ) : null}
            <T size={13} color={color.onSurfaceVariant} line={1.5} style={{ marginTop: 6 }}>
              {ow('hiddenAddress')}
            </T>
          </View>
        ) : (
          <View style={[styles.card, { padding: 14 }]}>
            <View style={styles.courierRow}>
              <View style={{ flex: 1 }}>
                <T size={16} weight={700}>
                  {order.customerName ?? ''}
                </T>
                {order.customerPhone ? <T size={14.5}>{order.customerPhone}</T> : null}
              </View>
              {props.can.call || order.customerPhone ? (
                <>
                  <IconButton
                    icon="call"
                    label={hw('call')}
                    tint="#fff"
                    size={20}
                    style={styles.callBtn}
                    onPress={props.onCall}
                  />
                  <IconButton
                    icon="whatsapp"
                    label={hw('waMessage')}
                    tint="#25D366"
                    size={20}
                    style={styles.waBtn}
                    onPress={props.onWhatsapp}
                  />
                </>
              ) : null}
            </View>
            {order.deliveryAddress ? (
              <View style={styles.addressRow}>
                <Icon name="pin" size={20} color={color.onSurfaceVariant} />
                <T size={14} style={{ flex: 1 }}>
                  {[order.deliveryAddress, order.location?.nameBn, order.district?.nameBn]
                    .filter(Boolean)
                    .join(', ')}
                </T>
              </View>
            ) : null}
            {order.customerPhone ? (
              <Pressable style={styles.check} onPress={props.onCheck}>
                <Icon name="shield" size={20} color={color.primary} />
                <View style={{ flex: 1 }}>
                  <T size={14} weight={600}>
                    {hw('checkNumber')}
                  </T>
                  <T size={12.5} color={color.onSurfaceVariant}>
                    {hw('checkNumberD')}
                  </T>
                </View>
                <Icon name="chev" size={20} />
              </Pressable>
            ) : null}
          </View>
        )}
        {/* OC-01 to OC-06: each item with its chips, the add-ons apart (the web's order and words). */}
        <View style={[styles.card, styles.items]}>
          {order.items.map((item, index) => (
            <ItemBlock
              key={item.id}
              item={item}
              first={index === 0}
              onPicture={props.onPicture}
              rule={workingRules(order).find((rule) => rule.productId === item.productId)}
            />
          ))}
        </View>
        {/* QD-12, QD-13: the rule's cut and the free delivery as their own lines. */}
        <RuleMoney order={order} />
        {props.stock}
        {props.payments}
      </ScrollView>
    </>
  );
}

/**
 * OC-01, OC-07 (APP-ORDER-CHIPS-DESIGN §3): with no courier connected, booking exists: whoever may connect couriers gets
 * the link to Settings › কুরিয়ার; a staff member who may not, who to ask.
 */
export function CourierLine(props: {
  canConnect: boolean;
  onConnect: () => void;
}): React.JSX.Element {
  return props.canConnect ? (
    <T size={13.5} line={1.45} color="#2a3433" style={styles.courierLine}>
      {hw('ocCourierLine')}
      <T size={13.5} line={1.45} weight={700} color={color.primary}>
        <Text onPress={props.onConnect} accessibilityRole="link">
          {hw('ocCourierLink').replace(' ', '\u00a0')}
        </Text>
      </T>
    </T>
  ) : (
    <T size={13.5} line={1.45} color="#2a3433" style={styles.courierLine}>
      {hw('ocCourierStaff')}
    </T>
  );
}

function Figure(props: { label: string; value: string }): React.JSX.Element {
  return (
    <View style={styles.figure}>
      <T size={12} color={color.onSurfaceVariant}>
        {props.label}
      </T>
      <T size={14} weight={700}>
        {props.value}
      </T>
    </View>
  );
}

/** C-21's timeline: the newest news ringed, the done ones filled, delivered still to come. */
function Event(props: {
  title: string;
  sub: string;
  time: string;
  state: 'now' | 'done' | 'last';
}): React.JSX.Element {
  return (
    <View style={{ flexDirection: 'row', gap: 12 }}>
      <View style={{ alignItems: 'center' }}>
        <View
          style={[
            styles.evDot,
            props.state === 'done' ? styles.evDone : props.state === 'now' ? styles.evNow : null,
          ]}
        />
        {props.state === 'last' ? null : <View style={styles.evLine} />}
      </View>
      <View style={{ flex: 1, paddingBottom: 12, marginTop: -3 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
          <T
            size={14.5}
            weight={props.state === 'now' ? 700 : 600}
            color={props.state === 'last' ? color.onSurfaceVariant : color.onSurface}
            style={{ flex: 1 }}
          >
            {props.title}
          </T>
          <T size={12} color={color.onSurfaceVariant}>
            {props.time}
          </T>
        </View>
        {props.sub ? (
          <T size={12.5} color={color.onSurfaceVariant}>
            {props.sub}
          </T>
        ) : null}
      </View>
    </View>
  );
}

/** A note field inside a sheet (the sketch's `tfw`). */
export function NoteField(props: {
  label: string;
  value: string;
  onChange: (text: string) => void;
  placeholder?: string;
}): React.JSX.Element {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.field, focused && styles.fieldFocus]}>
      <T
        size={12}
        color={focused ? color.primary : color.onSurfaceVariant}
        style={styles.fieldLabel}
      >
        {props.label}
      </T>
      <TextInput
        value={props.value}
        onChangeText={props.onChange}
        placeholder={props.placeholder}
        placeholderTextColor={color.onSurfaceVariant}
        onFocus={() => {
          setFocused(true);
        }}
        onBlur={() => {
          setFocused(false);
        }}
        maxLength={500}
        style={styles.fieldInput}
      />
    </View>
  );
}

/** C-17: why it is cancelled (the web's seven reasons); "অন্য কারণ" needs its note. */
function CancelSheet(props: {
  open: boolean;
  order: Order;
  busy: boolean;
  error: Failure | null;
  onClose: () => void;
  onCancel: (reason: CancelReason, note: string) => void;
}): React.JSX.Element {
  const [reason, setReason] = useState<CancelReason | null>(null);
  const [note, setNote] = useState('');
  useEffect(() => {
    if (props.open) {
      setReason(null);
      setNote('');
    }
  }, [props.open]);
  const ready = reason !== null && (reason !== 'other' || note.trim() !== '');
  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={hw('cancelT')}
      sub={`#${props.order.orderNumber} · ${props.order.customerName ?? ''} · ${taka(props.order.grandTotal)}`}
      scroll
    >
      <T size={13.5} weight={600} style={{ paddingHorizontal: 20, paddingBottom: 8 }}>
        {hw('cancelWhy')}
      </T>
      <View style={styles.wrapChips}>
        {CANCEL_REASONS.map((each) => (
          <Chip
            key={each}
            height={36}
            label={hwOf('r_', each)}
            on={reason === each}
            onPress={() => {
              setReason(each);
            }}
          />
        ))}
      </View>
      {reason === 'other' ? (
        <NoteField label={hw('reasonNote')} value={note} onChange={setNote} />
      ) : null}
      <Note kind="calm" icon="info">
        {hw('cancelHelp')}
      </Note>
      <ErrorNote failure={props.error} />
      <View style={styles.sheetButtons}>
        <Btn tone="outline" label={hw('keep')} onPress={props.onClose} style={{ flex: 1 }} />
        <Btn
          tone="danger"
          label={hw('cancelOrder')}
          busy={props.busy}
          disabled={!ready}
          onPress={() => {
            if (reason) props.onCancel(reason, note.trim());
          }}
          style={{ flex: 1.6 }}
        />
      </View>
    </Sheet>
  );
}

/** C-32: how the call went. Confirmed and no answer save at once; later and cancel ask one more thing. */
function CallSheet(props: {
  open: boolean;
  name: string;
  phone: string;
  busy: boolean;
  error: Failure | null;
  onClose: () => void;
  onConfirmed: (note: string) => void;
  onNoAnswer: (note: string) => void;
  onLater: (note: string) => void;
  onCancel: (note: string) => void;
}): React.JSX.Element {
  const [note, setNote] = useState('');
  useEffect(() => {
    if (props.open) setNote('');
  }, [props.open]);
  const option = (
    icon: IconName,
    bg: string,
    fg: string,
    title: string,
    sub: string,
    onPress: () => void,
  ): React.JSX.Element => (
    <Pressable key={title} disabled={props.busy} onPress={onPress} style={styles.outcome}>
      <View style={[styles.lead, { backgroundColor: bg }]}>
        <Icon name={icon} size={20} color={fg} />
      </View>
      <View style={{ flex: 1 }}>
        <T size={15.5} weight={600}>
          {title}
        </T>
        <T size={12.5} color={color.onSurfaceVariant}>
          {sub}
        </T>
      </View>
    </Pressable>
  );
  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={hw('callHow')}
      sub={hw('callHowD', { n: props.name, p: props.phone })}
    >
      {option('check', '#d3f2ee', '#043b36', hw('outConfirmed'), hw('outConfirmedH'), () => {
        props.onConfirmed(note.trim());
      })}
      {option('call', '#e8efed', '#3a4644', hw('outNoAnswer'), hw('outNoAnswerH'), () => {
        props.onNoAnswer(note.trim());
      })}
      {option('clock', '#ffefcc', '#5a3c00', hw('outLater'), hw('outLaterH'), () => {
        props.onLater(note.trim());
      })}
      {option('close', '#ffdad6', '#7a1a12', hw('outCancel'), hw('outCancelH'), () => {
        props.onCancel(note.trim());
      })}
      <View style={{ marginTop: 8 }}>
        <NoteField
          label={hw('noteOptional')}
          value={note}
          onChange={setNote}
          placeholder={hw('callNotePh')}
        />
      </View>
      <ErrorNote failure={props.error} />
    </Sheet>
  );
}

/** C-33: when to call again; the order waits on hold until then. */
function LaterSheet(props: {
  open: boolean;
  note: string;
  now: Date;
  busy: boolean;
  error: Failure | null;
  onClose: () => void;
  onSave: (callBackAt: string, note: string) => void;
}): React.JSX.Element {
  const times = laterTimes(props.now);
  const [at, setAt] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [day, setDay] = useState(0);
  const [hour, setHour] = useState(18);
  const [note, setNote] = useState(props.note);
  useEffect(() => {
    if (props.open) {
      setAt(times[1]?.at ?? times[0]?.at ?? null);
      setPicking(false);
      setNote(props.note);
    }
  }, [props.open]);
  const chosen = picking ? laterAt(props.now, day, hour) : at;
  const nowHour = Number(clock(props.now.toISOString()).slice(0, 2));
  return (
    <Sheet open={props.open} onClose={props.onClose} title={hw('laterT')} sub={hw('laterD')} scroll>
      <View style={styles.wrapChips}>
        {times.map((time) => (
          <Chip
            key={time.key}
            height={40}
            label={hw(time.key)}
            on={!picking && at === time.at}
            onPress={() => {
              setPicking(false);
              setAt(time.at);
            }}
          />
        ))}
        <Chip
          height={40}
          label={hw('laterPick')}
          on={picking}
          onPress={() => {
            setPicking(true);
          }}
        />
      </View>
      {picking ? (
        <>
          <View style={styles.wrapChips}>
            {(['dayToday', 'dayTomorrow', 'dayAfter'] as const).map((key, index) => (
              <Chip
                key={key}
                label={hw(key)}
                on={day === index}
                onPress={() => {
                  setDay(index);
                }}
              />
            ))}
          </View>
          <View style={styles.wrapChips}>
            {Array.from({ length: 14 }, (_, index) => index + 9)
              .filter((each) => day > 0 || each > nowHour)
              .map((each) => (
                <Chip
                  key={each}
                  label={`${String(each > 12 ? each - 12 : each)}${each >= 12 ? 'pm' : 'am'}`}
                  on={hour === each}
                  onPress={() => {
                    setHour(each);
                  }}
                />
              ))}
          </View>
        </>
      ) : null}
      <NoteField label={hw('noteOptional')} value={note} onChange={setNote} />
      <ErrorNote failure={props.error} />
      <View style={{ paddingHorizontal: 16 }}>
        <Btn
          label={hw('laterSave')}
          busy={props.busy}
          disabled={chosen === null}
          onPress={() => {
            if (chosen) props.onSave(chosen, note.trim());
          }}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface },
  topRow: { marginTop: 4, marginHorizontal: 4, flexDirection: 'row', alignItems: 'center' },
  total: { position: 'absolute', left: 20, right: 20, top: 62 },
  pillRow: { flexDirection: 'row', gap: 8, marginTop: 6, alignItems: 'center' },
  pill: { borderRadius: 14, paddingVertical: 3, paddingHorizontal: 12, flexShrink: 0 },
  lockedPill: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  lockCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.surfaceLow,
  },
  footUnlock: { flex: 1, alignSelf: 'auto', paddingHorizontal: 14 },
  card: {
    marginHorizontal: 16,
    marginBottom: 12,
    backgroundColor: color.surfaceLowest,
    borderRadius: 16,
    elevation: 2,
    shadowColor: '#10201f',
  },
  // `.oc-card`: 4dp above and below the items, 14dp from the sides.
  items: {
    paddingVertical: 4,
    paddingHorizontal: 14,
    backgroundColor: color.surfaceLow,
    elevation: 0,
  },
  item: { flexDirection: 'row', gap: 12 },
  shortLine: {
    marginTop: 4,
    backgroundColor: '#ffdad6',
    borderRadius: 8,
    paddingVertical: 3,
    paddingHorizontal: 8,
    alignSelf: 'flex-start',
  },
  shortCard: {
    marginHorizontal: 16,
    marginBottom: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: '#ffdad6',
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
  },
  step: { flex: 1, alignItems: 'center', gap: 6 },
  stepDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: color.surfaceContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDone: { backgroundColor: color.primary },
  stepNow: { backgroundColor: '#fff', borderWidth: 2, borderColor: color.primary },
  courierRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  courierTile: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#dde8ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: { flexDirection: 'row', gap: 8, marginTop: 12 },
  figure: {
    flex: 1,
    backgroundColor: color.surfaceLow,
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  waitRow: { flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 12 },
  evDot: { width: 14, height: 14, borderRadius: 7, backgroundColor: '#dce4e1' },
  evDone: { backgroundColor: color.primary },
  evNow: { backgroundColor: '#fff', borderWidth: 3, borderColor: color.primary },
  evLine: { width: 2, flex: 1, minHeight: 34, backgroundColor: color.secondaryContainer },
  callBtn: { backgroundColor: color.primary, width: 44, height: 44 },
  waBtn: { backgroundColor: '#dcf7e6', width: 44, height: 44, marginLeft: 6 },
  addressRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  check: {
    marginTop: 12,
    borderRadius: 14,
    backgroundColor: color.surfaceLow,
    paddingVertical: 10,
    paddingHorizontal: 12,
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  foot: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 12,
    paddingHorizontal: 16,
    backgroundColor: color.surfaceContainer,
  },
  footRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  // `.oc-cc`: 10dp under the step, centred, 13.5/1.45.
  courierLine: { marginTop: 10, textAlign: 'center' },
  more: { borderWidth: 1, borderColor: color.outline, width: 48, height: 48 },
  greyStep: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#e8efed',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  errorBar: { position: 'absolute', left: 0, right: 0 },
  sheetHead: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    paddingTop: 6,
    paddingHorizontal: 20,
    paddingBottom: 10,
  },
  divider: { height: 1, backgroundColor: color.outlineVariant, opacity: 0.7 },
  wrapChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
  sheetButtons: { flexDirection: 'row', gap: 10, paddingHorizontal: 16 },
  outcome: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 16,
  },
  lead: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  field: {
    marginHorizontal: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: color.outline,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 10,
  },
  fieldFocus: {
    borderWidth: 2,
    borderColor: color.primary,
    paddingHorizontal: 13,
    paddingTop: 13,
    paddingBottom: 9,
  },
  fieldLabel: {
    position: 'absolute',
    top: -9,
    left: 10,
    paddingHorizontal: 4,
    backgroundColor: '#fff',
  },
  fieldInput: {
    fontFamily: font.regular,
    fontSize: 16,
    color: color.onSurface,
    padding: 0,
    includeFontPadding: false,
  },
  defaultTag: {
    backgroundColor: color.secondaryContainer,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 1,
  },
});
