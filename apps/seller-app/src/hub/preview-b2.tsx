import { NavigationContext } from '@react-navigation/native';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color } from '../ui/theme';
import { HubContext, type Hub } from './hub-context';
import type { HubApi } from './hub-api';
import type { CourierConnection, Order, OrderItem, OrderPayment } from './model';
import { PREVIEW_NAVIGATION } from './preview-hub';
import { bookingFee, choicesOf } from './rules';
import { OrderBody } from './screens/order';
import { BookFlow, RedxSheet } from './screens/order-courier';
import { PaymentLinkSheet, RecordPaymentSheet, VoidDialog } from './screens/order-money';
import { DeleteDialog, ReturnSheet, ShipSheet } from './screens/order-steps';
import { Btn, IconButton } from './ui/kit';
import { hw } from './words';

const nothing = (): void => undefined;

/** The sketch's moment: 10:42 in Dhaka on 3 December. */
const NOW = new Date('2026-12-03T04:42:00.000Z');

/** No server in a preview: every read waits forever, so a sheet shows what its preset gives it. */
const API = new Proxy(
  {},
  {
    get: () => () => new Promise<never>(() => undefined),
  },
) as HubApi;

const HUB: Hub = {
  api: API,
  catalogue: API as unknown as Hub['catalogue'],
  stock: API as unknown as Hub['stock'],
  offers: API as unknown as Hub['offers'],
  people: API as unknown as Hub['people'],
  payments: API as unknown as Hub['payments'],
  sales: API as unknown as Hub['sales'],
  board: API as unknown as Hub['board'],
  purchasing: API as unknown as Hub['purchasing'],
  storefront: API as unknown as Hub['storefront'],
  meta: API as unknown as Hub['meta'],
  billing: API as unknown as Hub['billing'],
  account: API as unknown as Hub['account'],
  notices: null,
  reloadMe: () => Promise.resolve(null),
  slug: 'megh-fashion',
  me: null,
  viewer: { isOwner: true, permissions: [] },
  home: null,
  reloadHome: nothing,
  toast: nothing,
  client: API as unknown as Hub['client'],
  signOut: nothing,
  pickShop: nothing,
  chatAt: 0,
  chatSeen: nothing,
  liveAt: 0,
  arrivedAt: 0,
  bellAt: 0,
};

function line(
  id: string,
  name: string,
  attributes: [string, string][],
  price: string,
  short: string,
  weightKg: string,
): OrderItem {
  return {
    id,
    short,
    productId: `p-${id}`,
    variantId: `v-${id}`,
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
    weightKg,
  };
}

/** C-15's order (#261203-0007, রুমানা আক্তার, ৳1,970), as B's preview draws it. */
const BASE: Order = {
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
      '0.4',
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
      '0.2',
    ),
  ],
  short: '1',
  calls: [],
  payments: [],
  parcel: null,
};

/** C-18's order: confirmed at 10:52, nothing short, the courier to book next. */
const CONFIRMED: Order = {
  ...BASE,
  status: 'confirmed',
  confirmedAt: '2026-12-03T04:52:00.000Z',
  location: { id: 11, nameEn: 'Mirpur', nameBn: 'মিরপুর', zillaId: 1 },
  district: { id: 1, nameEn: 'Dhaka', nameBn: 'ঢাকা' },
  short: '0',
  items: BASE.items.map((item) => ({ ...item, short: '0' })),
};

/** C-20's order: booked with Steadfast at 11:05, SF-81427316. */
const BOOKED: Order = {
  ...CONFIRMED,
  source: 'dashboard',
  status: 'processing',
  fulfillmentStatus: 'processing',
  createdAt: '2026-12-03T05:05:00.000Z',
  trackingLink: 'https://steadfast.com.bd/t/SF-81427316',
  parcel: {
    courierKey: 'steadfast',
    state: 'booked',
    consignmentId: 'SF-81427316',
    trackingCode: null,
    courierStatus: null,
    cod: '1970',
    deliveryCharge: '70',
    refusal: null,
    settled: true,
    settleProblem: null,
    createdAt: '2026-12-03T05:05:00.000Z',
    reading: null,
    lastNewsAt: null,
    news: [],
  },
};

/** C-60's order: delivered, one of each item sent (as the sketch names them, by size). */
const DELIVERED: Order = {
  ...BOOKED,
  status: 'delivered',
  fulfillmentStatus: 'delivered',
  items: [
    line('a', 'চিকনকারি কুর্তি', [['সাইজ', 'M']], '1250', '0', '0.4'),
    line('b', 'পোলো শার্ট', [['সাইজ', 'L']], '650', '0', '0.2'),
  ],
};

const PAYMENT: OrderPayment = {
  id: 'pay',
  method: 'bkash',
  amount: '500',
  senderNumber: '01711234567',
  transactionId: 'BK7Q2LM1A9',
  verifiedBy: { name: 'সাদিয়া' },
  verifiedAt: '2026-12-03T04:41:00.000Z',
  voided: null,
  refunded: null,
  verificationLevel: 'manual',
};

/** The order page under a sheet: its body and its foot, as the app draws them. */
function Base(props: { order: Order; step: React.JSX.Element }): React.JSX.Element {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: color.surface }}>
      <OrderBody
        order={props.order}
        can={choicesOf(props.order, HUB.viewer)}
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
        {props.step}
      </View>
    </View>
  );
}

const confirmStep = (
  <Btn icon="check" label={hw('confirmIt')} onPress={nothing} style={{ flex: 1 }} />
);
const bookStep = <Btn icon="truck" label={hw('bookIt')} onPress={nothing} style={{ flex: 1 }} />;
const REDX: CourierConnection = {
  courierKey: 'redx',
  name: 'RedX',
  isDefault: false,
  retiring: false,
};

const STEADFAST: CourierConnection = {
  courierKey: 'steadfast',
  name: 'Steadfast',
  isDefault: true,
  retiring: false,
};

/** PL-09's order: ৳1,850, so Basic's order fee is 1.5% of it, 2,775 credits (at least 2,000). */
const SHORT_OF_CREDITS: Order = {
  ...CONFIRMED,
  grandTotal: '1850',
  due: '1850',
  codAmount: '1850',
};

/** B2's screens with the sketch's values (C-41, C-51, C-60, C-61, C-63, C-64, C-66; 1.0.2's PL-09). */
export function B2Preview(props: { id: string }): React.JSX.Element | null {
  const inner = ((): React.JSX.Element | null => {
    switch (props.id) {
      case 'C-61':
        return (
          <>
            <Base order={BASE} step={confirmStep} />
            <RecordPaymentSheet
              open
              order={BASE}
              onClose={nothing}
              onSaved={nothing}
              preset={{
                method: 'bkash',
                amount: '500',
                sender: '01711234567',
                reference: 'BK7Q2LM1A9',
              }}
            />
          </>
        );
      case 'C-63':
        return (
          <>
            <Base order={BASE} step={confirmStep} />
            <PaymentLinkSheet
              open
              order={BASE}
              onClose={nothing}
              presetLink={{
                paymentUrl: 'https://megh-fashion.lytro.app/pay/7QK2M',
                amount: '200',
                expiresAt: '2026-12-04T04:42:00.000Z',
              }}
            />
          </>
        );
      case 'C-64':
        return (
          <>
            <Base order={BASE} step={confirmStep} />
            <VoidDialog
              payment={PAYMENT}
              order={BASE}
              onClose={nothing}
              onDone={nothing}
              presetReason="ভুল অর্ডারে লেখা হয়েছিল"
            />
          </>
        );
      case 'C-66':
        return (
          <>
            <Base order={BASE} step={confirmStep} />
            <DeleteDialog open order={BASE} onClose={nothing} onDeleted={nothing} />
          </>
        );
      case 'C-41':
        return (
          <>
            <Base order={CONFIRMED} step={bookStep} />
            <RedxSheet
              open
              order={CONFIRMED}
              courier={REDX}
              busy={false}
              note={null}
              failure={null}
              onClose={nothing}
              onBook={nothing}
              presetAreas={{
                thana: [
                  { areaCode: '1', name: 'মিরপুর ১০', suggested: true },
                  { areaCode: '2', name: 'মিরপুর ১১', suggested: false },
                  { areaCode: '3', name: 'মিরপুর ২', suggested: false },
                  { areaCode: '4', name: 'পল্লবী', suggested: false },
                ],
                zilla: [],
              }}
            />
          </>
        );
      case 'C-51':
        return (
          <>
            <Base order={CONFIRMED} step={bookStep} />
            <ShipSheet
              open
              order={CONFIRMED}
              serials={[]}
              onClose={nothing}
              onNext={nothing}
              onDone={nothing}
              preset={{ courier: 'Sundarban', code: 'SC-55120934' }}
            />
          </>
        );
      case 'C-60':
        return (
          <>
            <Base
              order={BOOKED}
              step={
                <Btn
                  tone="tonal"
                  icon="share"
                  label={hw('trackingLink')}
                  onPress={nothing}
                  style={{ flex: 1 }}
                />
              }
            />
            <ReturnSheet
              open
              order={DELIVERED}
              onClose={nothing}
              onDone={nothing}
              presetSerials={[]}
            />
          </>
        );
      // PL-09 (1.0.2's Play build): booking with 1,240 credits, 1,535 short; Lytro's chat in the top-up's place.
      case 'PL-09':
        return (
          <NavigationContext.Provider value={PREVIEW_NAVIGATION as never}>
            <Base order={SHORT_OF_CREDITS} step={bookStep} />
            <BookFlow
              open
              order={SHORT_OF_CREDITS}
              onClose={nothing}
              onBooked={nothing}
              onLost={nothing}
              onShipByHand={nothing}
              preset={{
                step: { kind: 'choose' },
                couriers: [STEADFAST],
                fee: bookingFee({
                  grandTotal: '1850',
                  min: '20',
                  pct: '1.5',
                  amount: '12.40',
                  held: '0',
                }),
              }}
            />
          </NavigationContext.Provider>
        );
      default:
        return null;
    }
  })();
  return inner ? <HubContext.Provider value={HUB}>{inner}</HubContext.Provider> : null;
}

/** The ids B2's previews draw, for the preview link. */
export const B2_PREVIEWS = [
  'C-41',
  'C-51',
  'C-60',
  'C-61',
  'C-63',
  'C-64',
  'C-66',
  'PL-09',
] as const;
