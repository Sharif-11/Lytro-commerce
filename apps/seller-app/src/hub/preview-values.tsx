import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PlanCard, PlanPill } from '../billing/rules';
import { color } from '../ui/theme';
import type { HomeView, Order, OrderItem, OrderSummary } from './model';
import { choicesOf, jobsOf } from './rules';
import { HomeBody } from './screens/home';
import { OrderBody } from './screens/order';
import { Btn, IconButton, Toast, type ToastLine } from './ui/kit';
import { hw } from './words';

const nothing = (): void => undefined;

/** The sketch's moment: 10:42 in Dhaka on 3 December (its status bar and its "আজ 10:40"). */
const NOW = new Date('2026-12-03T04:42:00.000Z');

const HOME: HomeView = {
  stock: null,
  orders: { toConfirm: 2, callsDue: 1, toShip: 3, today: 7, yesterday: 5, monthSales: '84500' },
  balance: { amount: '1240', low: false },
  topUpsBeingChecked: null,
  paymentsBeingChecked: null,
  paymentsToVerify: 4,
  paymentNeedingYou: null,
  staffWithoutPassword: null,
  checklist: { whatsapp: false, whatsappOffer: '01711234567' },
};

/** A waiting order as the sketch draws it on Home: who, how much, the first item, how long ago. */
function waiting(
  id: string,
  name: string,
  total: string,
  item: string,
  minutesAgo: number,
): OrderSummary {
  return {
    id,
    orderNumber: `261203-000${id}`,
    status: 'pending',
    fulfillmentStatus: 'unfulfilled',
    source: 'storefront',
    fulfilmentType: 'delivery',
    customerName: name,
    customerPhone: '01711234567',
    customerErased: false,
    items: 1,
    grandTotal: total,
    holdUntil: null,
    createdAt: new Date(NOW.getTime() - minutesAgo * 60_000).toISOString(),
    access: 'open',
    unansweredCalls: 0,
    parcel: null,
    deliveryAddress: null,
    area: null,
    short: '0',
    thumbs: [],
    firstItem: item,
  };
}

/** C-11d's NEW_ORDERS, newest first. */
const NEW_ORDERS: OrderSummary[] = [
  waiting('9', 'সাবরিনা ইসলাম', '1570', 'থ্রি-পিস – কোড ৫৫৪', 0),
  waiting('8', 'রুমানা আক্তার', '1320', 'চিকনকারি কুর্তি', 5),
  waiting('7', 'নাসরিন হক', '980', 'সুতি শাড়ি', 12),
  waiting('6', 'তানিয়া আহমেদ', '2450', 'লন থ্রি-পিস', 20),
];

/**
 * C-11 with the sketch's values (মেঘ ফ্যাশন, ৳84,500, the trial's pill, রুমানা আক্তার's new order); with `stack`, C-11d's
 * deck of new orders on Growth (C-11e glowing as one arrives, C-11f after the top one is confirmed).
 */
export function HomePreview(props: {
  stack?: 'deck' | 'arrives' | 'confirmed';
  /** 1.0.2's Homes (DL-06…DL-08, PL-01, PL-06, PL-07): the plan's own pill. */
  pill?: PlanPill;
  /** No waiting order: the sketch's Home with one card in the new order's place. */
  noOrder?: boolean;
  /** DL-06, DL-07: the shop offline while its account is being deleted. */
  offline?: boolean;
  planCard?: PlanCard | null;
  deletion?: React.ReactNode;
  /** DL-08's snackbar, kept on screen for the comparison. */
  toast?: string;
  /** 1.0.2's Homes: the balance in taka as the sketch's 1,240 credits ("12.40"); C-11's stays ৳1,240's 124,000. */
  balance?: string;
  /** OQ-04: the month's sales (a Basic shop's ৳4,850) and the locked orders' card. */
  sales?: string;
  quota?: React.ReactNode;
}): React.JSX.Element {
  const deck =
    props.stack === undefined
      ? null
      : { orders: props.stack === 'confirmed' ? NEW_ORDERS.slice(1) : NEW_ORDERS, total: 0 };
  if (deck) deck.total = deck.orders.length;
  return (
    <View style={{ flex: 1, backgroundColor: color.surface }}>
      <HomeBody
        shopName="মেঘ ফ্যাশন"
        logo={null}
        open={props.offline !== true}
        home={{
          ...HOME,
          ...(props.balance === undefined
            ? {}
            : { balance: { amount: props.balance, low: false } }),
          ...(props.sales === undefined
            ? {}
            : { orders: HOME.orders ? { ...HOME.orders, monthSales: props.sales } : null }),
        }}
        quota={props.quota}
        // C-11's pill: the trial with 2 days left (C-11b draws the other looks); C-11d…C-11f's Growth.
        planPill={
          props.pill ??
          (deck
            ? { kind: 'growth', name: 'গ্রোথ', days: 0 }
            : { kind: 'trial', name: 'Trial', days: 2 })
        }
        planCard={props.planCard ?? null}
        deletion={props.deletion}
        onShare={nothing}
        onPlans={() => undefined}
        jobs={jobsOf(
          HOME,
          { isOwner: true, permissions: [] },
          { state: 'active', periodEnd: null },
          NOW,
        )}
        stack={
          props.noOrder === true
            ? null
            : (deck ?? {
                orders: [waiting('7', 'রুমানা আক্তার', '1320', 'চিকনকারি কুর্তি', 0)],
                total: 1,
              })
        }
        glowAt={props.stack === 'arrives' ? NOW.getTime() : 0}
        viewer={{ isOwner: true, permissions: [] }}
        unread={3}
        chatUnread
        now={NOW}
        onSearch={nothing}
        onChat={nothing}
        onBell={nothing}
        onNewOrder={nothing}
        onProduct={nothing}
        onStock={nothing}
        onTopUp={nothing}
        onOrder={nothing}
        onConfirm={nothing}
        onCall={nothing}
        onAll={nothing}
        onJob={nothing}
        onWhatsapp={nothing}
      />
      {props.toast ? <KeptToast text={props.toast} /> : null}
    </View>
  );
}

/** A toast hides after four seconds; the comparison shoots later, so the preview shows it again before it goes. */
function KeptToast(props: { text: string }): React.JSX.Element {
  const [line, setLine] = useState<ToastLine>({ text: props.text, at: Date.now() });
  useEffect(() => {
    const timer = setInterval(() => {
      setLine({ text: props.text, at: Date.now() });
    }, 3000);
    return () => {
      clearInterval(timer);
    };
  }, [props.text]);
  return <Toast toast={line} bottom={110} />;
}

function line(
  id: string,
  name: string,
  attributes: [string, string][],
  price: string,
  short: string,
): OrderItem {
  return {
    id,
    short,
    productId: null,
    variantId: id,
    productName: name,
    attributes: attributes.map(([key, value]) => ({ name: key, value, variantDefining: true })),
    thumbnail: null,
    unitPrice: price,
    quantity: '1',
    itemDiscount: '0',
    itemTotal: price,
    captured: [],
    modifiers: [],
    components: [],
    returnedQuantity: '0',
  };
}

const ORDER: Order = {
  id: 'p',
  orderNumber: '261203-0007',
  trackingId: 't',
  source: 'storefront',
  access: 'open',
  district: null,
  status: 'pending',
  fulfillmentStatus: 'unfulfilled',
  holdUntil: null,
  confirmedAt: null,
  fulfilmentType: 'delivery',
  customerOrders: null,
  customerErased: false,
  customerName: 'রুমানা আক্তার',
  customerPhone: '01711234567',
  location: null,
  deliveryAddress: 'বাসা ১২, রোড ৪, মিরপুর ১০, ঢাকা',
  deliveryZone: null,
  cancelReason: null,
  subtotal: '1900',
  deliveryCharge: '70',
  discount: '0',
  grandTotal: '1970',
  advanceDue: '0',
  codAmount: '1970',
  due: '1970',
  courierName: null,
  trackingCode: null,
  trackingLink: null,
  shippedAt: null,
  notes: null,
  createdAt: '2026-12-03T04:40:00.000Z',
  items: [
    line(
      'a',
      'চিকনকারি কুর্তি',
      [
        ['সাইজ', 'M'],
        ['ডিজাইন', 'সাদা'],
      ],
      '1250',
      '0',
    ),
    line(
      'b',
      'পোলো শার্ট',
      [
        ['সাইজ', 'L'],
        ['', 'লাল'],
      ],
      '650',
      '1',
    ),
  ],
  short: '1',
  calls: [],
  payments: [],
  parcel: null,
};

/**
 * C-15 with the sketch's values: #261203-0007, ৳1,970, waiting to be confirmed, the polo shirt one short; OQ-07 with the
 * snackbar of an unlock kept on screen.
 */
export function OrderPreview(props: { toast?: string }): React.JSX.Element {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: color.surface }}>
      <OrderBody
        order={ORDER}
        can={choicesOf(ORDER, { isOwner: true, permissions: [] })}
        now={NOW}
        onBack={nothing}
        onMenu={nothing}
        onPrint={nothing}
        onCall={nothing}
        onWhatsapp={nothing}
        onCheck={nothing}
        onCopy={nothing}
        onSync={nothing}
      />
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          paddingTop: 12,
          paddingHorizontal: 16,
          paddingBottom: 30 + insets.bottom - Math.min(insets.bottom, 20),
          backgroundColor: color.surfaceContainer,
          flexDirection: 'row',
          gap: 10,
          alignItems: 'center',
        }}
      >
        <IconButton
          icon="more"
          label="more"
          tint={color.onSurface}
          onPress={nothing}
          style={{ borderWidth: 1, borderColor: color.outline }}
        />
        <Btn icon="check" label={hw('confirmIt')} onPress={nothing} style={{ flex: 1 }} />
      </View>
      {props.toast ? <KeptToast text={props.toast} /> : null}
    </View>
  );
}
