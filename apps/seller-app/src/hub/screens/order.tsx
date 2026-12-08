import {
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, Share, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { copyText } from '../../../modules/lytro-share/src';
import { color, font } from '../../ui/theme';
import { failureOf, useHub, useLoad, type RootParams } from '../hub-context';
import { CANCEL_REASONS, type CancelReason, type CourierConnection, type Order } from '../model';
import {
  choicesOf,
  clock,
  dayWord,
  laterAt,
  laterTimes,
  lineDetail,
  localPhone,
  shortName,
  shortOf,
  stepOf,
  taka,
  whatsappLink,
  type OrderChoices,
} from '../rules';
import {
  Btn,
  Chip,
  Choice,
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
import { FraudSheet } from '../ui/fraud';
import { hw, hwOf } from '../words';

type Open =
  | { kind: 'menu' }
  | { kind: 'cancel'; fromCall: boolean; note: string }
  | { kind: 'call' }
  | { kind: 'later'; note: string }
  | { kind: 'book' }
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
 * C-15, C-18, C-20…C-22, C-34: one order. The teal header with what the customer pays and the status; the next step
 * (C-18), the booking (C-20) or the courier's news (C-21); the hold (C-34) and what is short (C-22); the customer and the
 * items. The one next step is amber at the foot, the rest in ⋮ (C-16). What isn't native yet opens the order's web page.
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
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const insets = useSafeAreaInsets();
  useEffect(() => {
    if (loaded.data) setOrder(loaded.data);
  }, [loaded.data]);
  // Called from the list (swipe left): how did it go?
  const askedCall = route.params.call === true;
  useEffect(() => {
    if (askedCall && order) setOpen({ kind: 'call' });
  }, [askedCall, order?.id]);

  const web = (): void => {
    navigation.navigate('Web', { path: `/${hub.slug}/orders/${id}` });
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
        const said = failureOf(failure);
        setError(
          said.requestId ? `${said.text} ${hw('errorId', { id: said.requestId })}` : said.text,
        );
      })
      .finally(() => {
        setBusy(false);
      });
  };

  if (!order) {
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
          {loaded.error ? (
            <Note kind="err" icon="warn">
              {failureOf(loaded.error).text}
            </Note>
          ) : (
            <SkeletonRows rows={3} />
          )}
        </View>
      </View>
    );
  }

  const can = choicesOf(order, hub.viewer);
  const now = new Date();
  const phone = order.customerPhone;
  const name = order.customerName ?? phone ?? '';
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

  return (
    <View style={styles.screen}>
      <OrderBody
        order={order}
        can={can}
        now={now}
        onBack={() => {
          navigation.goBack();
        }}
        onMenu={() => {
          setOpen({ kind: 'menu' });
        }}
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
        onAddStock={() => {
          navigation.navigate('Web', { path: `/${hub.slug}/stock` });
        }}
      />
      <View
        style={[styles.foot, { paddingBottom: 30 + insets.bottom - Math.min(insets.bottom, 20) }]}
      >
        {order.status === 'shipped' ? (
          <>
            <Btn
              tone="outline"
              icon="call"
              label={hw('customer')}
              onPress={call}
              style={{ flex: 1 }}
            />
            {order.trackingLink ? (
              <Btn
                tone="tonal"
                icon="share"
                label={hw('trackingLink')}
                onPress={shareTracking}
                style={{ flex: 1.3 }}
              />
            ) : null}
          </>
        ) : (
          <>
            <IconButton
              icon="more"
              label="more"
              tint={color.onSurface}
              onPress={() => {
                setOpen({ kind: 'menu' });
              }}
              style={styles.more}
            />
            {can.release ? (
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
              <Btn
                icon="check"
                label={hw('confirmIt')}
                busy={busy}
                onPress={() => {
                  run(
                    () => hub.api.logCall(order.id, { outcome: 'confirmed' }),
                    hw('confirmedToast', { n: order.orderNumber }),
                  );
                }}
                style={{ flex: 1 }}
              />
            ) : can.book ? (
              <Btn
                icon="truck"
                label={hw('bookIt')}
                // OB-9: the order waits for stock (C-22); its book step waits too.
                disabled={Number(order.short) > 0}
                onPress={() => {
                  setOpen({ kind: 'book' });
                }}
                style={{ flex: 1 }}
              />
            ) : order.parcel && order.trackingLink ? (
              <Btn
                tone="tonal"
                icon="share"
                label={hw('trackingLink')}
                onPress={shareTracking}
                style={{ flex: 1 }}
              />
            ) : (
              <Btn
                tone="outline"
                icon="web"
                label={hw('onWeb')}
                onPress={web}
                style={{ flex: 1 }}
              />
            )}
          </>
        )}
      </View>
      {error && open === null ? (
        <View style={[styles.errorBar, { bottom: 96 + insets.bottom }]}>
          <Note kind="err" icon="warn" style={{ marginBottom: 0 }}>
            {error}
          </Note>
        </View>
      ) : null}

      <Sheet
        open={open?.kind === 'menu'}
        onClose={() => {
          setOpen(null);
        }}
      >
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
        {phone ? (
          <MenuRow
            icon={<Icon name="whatsapp" color="#25D366" />}
            label={hw('waMessage')}
            sub={hw('waMessageD')}
            onPress={whatsapp}
          />
        ) : null}
        {can.edit ? (
          <MenuRow
            icon="edit"
            label={hw('editOrder')}
            onPress={() => {
              setOpen(null);
              navigation.navigate('EditOrder', { id: order.id });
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
        {can.cancel ? (
          <>
            <View style={styles.divider} />
            <MenuRow
              icon="close"
              red
              label={hw('cancelOrder')}
              sub={hw('cancelOrderD')}
              onPress={() => {
                setOpen({ kind: 'cancel', fromCall: false, note: '' });
              }}
            />
          </>
        ) : null}
      </Sheet>

      <CancelSheet
        open={open?.kind === 'cancel'}
        order={order}
        busy={busy}
        error={error}
        onClose={() => {
          setOpen(null);
          setError(null);
        }}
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
        onClose={() => {
          setOpen(null);
          setError(null);
        }}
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
        onClose={() => {
          setOpen(null);
          setError(null);
        }}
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

      <BookSheet
        open={open?.kind === 'book'}
        order={order}
        error={error}
        onClose={() => {
          setOpen(null);
          setError(null);
        }}
        onWeb={() => {
          setOpen(null);
          web();
        }}
        onBooked={(next, courier) => {
          changed(
            next,
            hw('bookedToast', {
              c: courier,
              k: next.parcel?.consignmentId ?? next.parcel?.trackingCode ?? '',
            }),
          );
        }}
        onError={setError}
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
  onCall: () => void;
  onWhatsapp: () => void;
  onCheck: () => void;
  onCopy: (text: string) => void;
  onSync: () => void;
  onAddStock: () => void;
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
    order.status === 'hold' && order.holdUntil
      ? hw('holdCallAt', { t: `${dayWord(order.holdUntil, now)} ${clock(order.holdUntil)}` })
      : order.status === 'confirmed' && order.confirmedAt
        ? hw('confirmedAt', { d: dayWord(order.confirmedAt, now), t: clock(order.confirmedAt) })
        : `${dayWord(order.createdAt, now)} ${clock(order.createdAt)}${order.source === 'storefront' ? ` · ${hw('src_storefront')}` : ''}`;
  const firstShort = order.items.find((item) => shortOf(item) !== null) ?? null;
  const step = stepOf(order);
  return (
    <>
      <TealHeader height={220}>
        <View style={styles.topRow}>
          <IconButton icon="back" label="back" tint="#fff" onPress={props.onBack} />
          <T size={16} weight={600} color="#fff" style={{ flex: 1 }}>
            {hw('orderNo', { n: order.orderNumber })}
          </T>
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
            <View style={[styles.pill, { backgroundColor: pillBg }]}>
              <T size={13} weight={700} color={pillFg}>
                {statusWord}
              </T>
            </View>
            <T size={13} color="rgba(255,255,255,0.9)" lines={1} style={{ flexShrink: 1 }}>
              {sub}
            </T>
          </View>
        </View>
      </TealHeader>
      <ScrollView
        style={{ flex: 1, marginTop: 164 + insets.top }}
        contentContainerStyle={{ paddingBottom: 110 }}
      >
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
              <Btn
                small
                tone="filled"
                label={hw('addStock')}
                onPress={props.onAddStock}
                style={{ alignSelf: 'flex-start', marginTop: 8 }}
              />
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
              <View style={styles.courierTile}>
                <Icon name="truck" size={20} color="#0b3a7a" />
              </View>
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
        <View style={[styles.card, styles.items]}>
          {order.items.map((item, index) => {
            const short = shortOf(item);
            return (
              <View key={item.id} style={[styles.item, index > 0 && { marginTop: 12 }]}>
                <Thumb uri={item.thumbnail?.url} size={64} radius={14} />
                <View style={{ flex: 1 }}>
                  <T size={15} weight={600}>
                    {item.productName}
                  </T>
                  <T size={13} color={color.onSurfaceVariant}>
                    {lineDetail(item)}
                  </T>
                  <T size={14} weight={600} style={{ marginTop: 2 }}>
                    {taka(item.itemTotal)}
                  </T>
                  {short ? (
                    <View style={styles.shortLine}>
                      <T size={12.5} color="#7a1a12">
                        {hw('shortLine', { n: short.short, o: short.ordered, s: short.inStock })}
                      </T>
                    </View>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
      </ScrollView>
    </>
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
  error: string | null;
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
      {props.error ? (
        <Note kind="err" icon="warn">
          {props.error}
        </Note>
      ) : null}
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
  error: string | null;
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
      {props.error ? (
        <Note kind="err" icon="warn">
          {props.error}
        </Note>
      ) : null}
    </Sheet>
  );
}

/** C-33: when to call again; the order waits on hold until then. */
function LaterSheet(props: {
  open: boolean;
  note: string;
  now: Date;
  busy: boolean;
  error: string | null;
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
      {props.error ? (
        <Note kind="err" icon="warn">
          {props.error}
        </Note>
      ) : null}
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

/** C-19: the connected couriers, the default first. Steadfast books in one tap; RedX and Pathao pick their area on the web page. */
function BookSheet(props: {
  open: boolean;
  order: Order;
  error: string | null;
  onClose: () => void;
  onWeb: () => void;
  onBooked: (order: Order, courier: string) => void;
  onError: (text: string | null) => void;
}): React.JSX.Element {
  const hub = useHub();
  const couriers = useLoad(
    () => (props.open ? hub.api.couriers() : Promise.resolve([] as CourierConnection[])),
    [props.open],
  );
  const usable = (couriers.data ?? []).filter((each) => !each.retiring || each.isDefault);
  const sorted = [...usable].sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
  const [chosen, setChosen] = useState<CourierConnection | null>(null);
  const [busy, setBusy] = useState(false);
  const key = useRef(`${props.order.id}-${String(Date.now())}`);
  useEffect(() => {
    if (props.open) {
      setChosen(null);
      key.current = `${props.order.id}-${String(Date.now())}`;
    }
  }, [props.open, props.order.id]);
  const pick = chosen ?? sorted[0] ?? null;
  const place = [props.order.location?.nameBn, props.order.district?.nameBn]
    .filter(Boolean)
    .join(', ');
  const book = (): void => {
    if (!pick) return;
    if (pick.courierKey !== 'steadfast') {
      props.onWeb();
      return;
    }
    setBusy(true);
    props.onError(null);
    hub.api
      .book(props.order.id, pick.courierKey, key.current)
      .then((next) => {
        if (next.parcel?.state === 'refused') {
          props.onError(hw('bookRefused', { c: pick.name, m: next.parcel.refusal ?? '' }));
          key.current = `${props.order.id}-${String(Date.now())}`;
          return;
        }
        props.onBooked(next, pick.name);
      })
      .catch((failure: unknown) => {
        const said = failureOf(failure);
        props.onError(said.offline ? hw('bookNotAnswering', { c: pick.name }) : said.text);
      })
      .finally(() => {
        setBusy(false);
      });
  };
  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={hw('bookT')}
      sub={hw('bookD', { a: taka(props.order.due), p: place })}
      scroll
    >
      {couriers.loading ? <SkeletonRows rows={2} /> : null}
      {!couriers.loading && sorted.length === 0 ? <Note kind="calm">{hw('noCourier')}</Note> : null}
      {sorted.map((each) => (
        <Choice
          key={each.courierKey}
          on={pick?.courierKey === each.courierKey}
          title={each.name}
          sub={
            each.courierKey === 'redx'
              ? hw('bookRedx')
              : each.courierKey === 'pathao'
                ? hw('bookPathao')
                : hw('bookReady')
          }
          onPress={() => {
            setChosen(each);
          }}
          extra={
            each.isDefault ? (
              <View style={styles.defaultTag}>
                <T size={11.5} weight={700} color="#06201c" line={1.3}>
                  {hw('isDefault')}
                </T>
              </View>
            ) : null
          }
        />
      ))}
      {props.error ? (
        <Note kind="err" icon="warn">
          {props.error}
        </Note>
      ) : null}
      <View style={{ paddingHorizontal: 16, marginTop: 4 }}>
        {pick ? (
          <Btn icon="truck" label={hw('bookWith', { c: pick.name })} busy={busy} onPress={book} />
        ) : (
          <Btn tone="outline" icon="web" label={hw('onWeb')} onPress={props.onWeb} />
        )}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface },
  topRow: { marginTop: 4, marginHorizontal: 4, flexDirection: 'row', alignItems: 'center' },
  total: { position: 'absolute', left: 20, right: 20, top: 62 },
  pillRow: { flexDirection: 'row', gap: 8, marginTop: 6, alignItems: 'center' },
  pill: { borderRadius: 14, paddingVertical: 3, paddingHorizontal: 12 },
  card: {
    marginHorizontal: 16,
    marginBottom: 12,
    backgroundColor: color.surfaceLowest,
    borderRadius: 16,
    elevation: 2,
    shadowColor: '#10201f',
  },
  items: { padding: 14, backgroundColor: color.surfaceLow, elevation: 0 },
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
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  more: { borderWidth: 1, borderColor: color.outline, width: 48, height: 48 },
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
