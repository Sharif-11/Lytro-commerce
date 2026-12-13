import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color } from '../ui/theme';
import type { HomeView, Order, OrderItem } from './model';
import { choicesOf, jobsOf } from './rules';
import { HomeBody } from './screens/home';
import { OrderBody } from './screens/order';
import { Btn, IconButton } from './ui/kit';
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

/** C-11 with the sketch's values (মেঘ ফ্যাশন, ৳84,500, the trial's pill, রুমানা আক্তার's new order). */
export function HomePreview(): React.JSX.Element {
  return (
    <View style={{ flex: 1, backgroundColor: color.surface }}>
      <HomeBody
        shopName="মেঘ ফ্যাশন"
        logo={null}
        open
        home={HOME}
        // C-11's pill: the trial with 2 days left (C-11b draws the other looks).
        planPill={{ kind: 'trial', name: 'Trial', days: 2 }}
        onPlans={() => undefined}
        jobs={jobsOf(
          HOME,
          { isOwner: true, permissions: [] },
          { state: 'active', periodEnd: null },
          NOW,
        )}
        newest={{
          id: 'p',
          orderNumber: '261203-0007',
          status: 'pending',
          fulfillmentStatus: 'unfulfilled',
          source: 'storefront',
          fulfilmentType: 'delivery',
          customerName: 'রুমানা আক্তার',
          customerPhone: '01711234567',
          customerErased: false,
          items: 1,
          grandTotal: '1320',
          holdUntil: null,
          createdAt: NOW.toISOString(),
          access: 'open',
          unansweredCalls: 0,
          parcel: null,
          deliveryAddress: null,
          area: null,
          short: '0',
          thumbs: [],
          firstItem: 'চিকনকারি কুর্তি',
        }}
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
        onAll={nothing}
        onJob={nothing}
        onWhatsapp={nothing}
      />
    </View>
  );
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

/** C-15 with the sketch's values: #261203-0007, ৳1,970, waiting to be confirmed, the polo shirt one short. */
export function OrderPreview(): React.JSX.Element {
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
    </View>
  );
}
