import { DeliveryFreeBy, QuantityRuleKind } from '@lytronix/validators';
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color } from '../ui/theme';
import type { LineAttribute, Order, OrderComponent, OrderItem } from './model';
import { choicesOf } from './rules';
import { Review, ReviewFrame } from './screens/new-order';
import { CourierLine, OrderBody } from './screens/order';
import { PictureView } from './screens/order-steps';
import { Btn, IconButton } from './ui/kit';
import { hw } from './words';

/** The order-chips sketch's screens (APP-ORDER-CHIPS-DESIGN §5, OC-01…OC-08). */
export const OC_PREVIEWS = [
  'OC-01',
  'OC-02',
  'OC-03',
  'OC-04',
  'OC-05',
  'OC-06',
  'OC-07',
  'OC-08',
  // ADDON-QUANTITY-DESIGN (the owner, 2026-12-19): the same panjabi twice, 2 with the gift wrap counted, 3 without.
  'AQ-01',
  // New order's review: the same panjabi twice, the add-on counted with the line (no sketch screen; proof only).
  'AQ-02',
  // QUANTITY-DISCOUNT-DESIGN: an order's rules (QD-12), after a return (QD-13), New order applying them (QD-14, QD-15).
  'QD-12',
  'QD-13',
  'QD-14',
  'QD-15',
] as const;
export type OcPreviewId = (typeof OC_PREVIEWS)[number];

const nothing = (): void => undefined;
const NOW = new Date('2026-12-15T05:00:00.000Z');
/** A photo that never loads: the item's grey tile, as the comparison greys the sketch's photos. */
const PHOTO = { mediaId: 'm', url: 'https://preview.invalid/item.jpg' };

const option = (name: string, value: string): LineAttribute => ({
  name,
  value,
  variantDefining: true,
});
const design = (value: string): LineAttribute => ({
  name: 'ডিজাইন',
  value,
  variantDefining: true,
  design: true,
});

function item(input: {
  id: string;
  name: string;
  unit: string;
  quantity: string;
  total: string;
  attributes?: LineAttribute[];
  sku?: string | null;
  photo?: boolean;
  typed?: [string, string][];
  addOns?: [string, string][];
  parts?: OrderComponent[];
  stockUnit?: string;
  packAmount?: string | null;
  back?: string;
}): OrderItem {
  return {
    id: input.id,
    short: '0',
    productId: null,
    variantId: input.id,
    productName: input.name,
    attributes: input.attributes ?? [],
    thumbnail: input.photo === false ? null : PHOTO,
    unitPrice: input.unit,
    quantity: input.quantity,
    itemDiscount: '0',
    itemTotal: input.total,
    captured: (input.typed ?? []).map(([name, value], index) => ({
      attributeId: `c${String(index)}`,
      name,
      value,
    })),
    modifiers: (input.addOns ?? []).map(([optionName, priceChange], index) => ({
      groupId: 'g',
      optionId: `o${String(index)}`,
      optionName,
      groupName: 'অ্যাড-অন',
      priceChange,
    })),
    components: input.parts ?? [],
    returnedQuantity: input.back ?? '0',
    sku: input.sku ?? null,
    stockUnit: input.stockUnit ?? 'piece',
    packAmount: input.packAmount ?? null,
  };
}

const KURTI = item({
  id: 'kurti',
  name: 'চিকনকারি কুর্তি',
  unit: '1250',
  quantity: '1',
  total: '1250',
  attributes: [design('সাদা'), option('সাইজ', 'M')],
  sku: 'CK-WH-M',
});
/** AQ-01: one panjabi bought twice, 2 with the gift wrap (its count and money) and 3 without. */
const PANJABI_WRAPPED = item({
  id: 'panjabi-wrap',
  name: 'কটন পাঞ্জাবি',
  unit: '1300',
  quantity: '2',
  total: '2600',
  attributes: [design('সাদা'), option('সাইজ', 'M')],
  sku: 'CP-WH-M',
  addOns: [['গিফট র‍্যাপ', '50']],
});
const PANJABI = item({
  id: 'panjabi',
  name: 'কটন পাঞ্জাবি',
  unit: '1250',
  quantity: '3',
  total: '3750',
  attributes: [design('সাদা'), option('সাইজ', 'M')],
  sku: 'CP-WH-M',
});
const POLO = item({
  id: 'polo',
  name: 'পোলো শার্ট',
  unit: '650',
  quantity: '2',
  total: '1300',
  attributes: [option('সাইজ', 'L'), option('রং', 'লাল')],
});
const TEE = item({
  id: 'tee',
  name: 'কটন টি-শার্ট',
  unit: '630',
  quantity: '1',
  total: '630',
  attributes: [option('সাইজ', 'L'), option('রং', 'কালো')],
  sku: 'TS-L-BL',
  typed: [['বুকে নাম', 'রাহিম']],
  addOns: [
    ['গিফট র‍্যাপ', '50'],
    ['নামের প্রিন্ট', '80'],
    ['চিরকুট', '0'],
  ],
});
const COMBO = item({
  id: 'combo',
  name: 'বোরকা কম্বো',
  unit: '1500',
  quantity: '1',
  total: '1500',
  parts: [
    {
      partPosition: 1,
      variantId: 'p1',
      productName: 'কাবুলি বোরকা',
      attributes: [design('ডিজাইন 2'), option('সাইজ', 'L')],
      quantity: '1',
      sku: 'KB-D2-L',
      stockUnit: 'piece',
      thumbnail: PHOTO,
    },
    {
      partPosition: 2,
      variantId: 'p2',
      productName: 'জর্জেট হিজাব',
      attributes: [option('রং', 'কালো')],
      quantity: '1',
      sku: 'HJ-BLK',
      stockUnit: 'piece',
      thumbnail: PHOTO,
    },
  ],
});
const SAREE = item({
  id: 'saree',
  name: 'হাফ সিল্ক জামদানি শাড়ি, পাড়ে জরির কাজ',
  unit: '2950',
  quantity: '2',
  total: '5900',
  attributes: [design('লাল-সোনালি পাড়'), option('পাড়', 'চওড়া'), option('আঁচল', 'জরি')],
  sku: 'JM-RD-GLD-0142',
  typed: [['ব্লাউজের মাপ', 'বুক 36, হাতা 10, কোমর 30, লম্বা 15']],
  addOns: [
    ['ফলস-পিকো', '150'],
    ['ব্লাউজ সেলাই', '350'],
    ['গিফট বক্স', '0'],
  ],
});
const RICE = item({
  id: 'rice',
  name: 'মিনিকেট চাল',
  unit: '78',
  quantity: '1.5',
  total: '117',
  attributes: [option('ধরন', 'খোলা')],
  sku: 'RICE-MK',
  stockUnit: 'kg',
});
const OIL = item({
  id: 'oil',
  name: 'সয়াবিন তেল',
  unit: '850',
  quantity: '2',
  total: '1700',
  attributes: [option('বোতল', '5 লিটার')],
  sku: 'OIL-5L',
  stockUnit: 'liter',
  packAmount: '5',
});

/** `money`: the order's items and delivery when a screen draws its own (AQ-01's ৳6,350 + ৳130 = ৳6,480). */
function order(
  status: Order['status'],
  items: OrderItem[],
  money: { items: number; delivery: number } = { items: 1900, delivery: 70 },
): Order {
  const total = String(money.items + money.delivery);
  return {
    id: 'oc',
    orderNumber: '261203-0007',
    trackingId: 't',
    source: status === 'pending' ? 'dashboard' : 'storefront',
    access: 'open',
    district: null,
    status,
    fulfillmentStatus: status === 'delivered' ? 'delivered' : 'unfulfilled',
    holdUntil: null,
    confirmedAt: status === 'pending' ? null : '2026-12-15T04:52:00.000Z',
    fulfilmentType: 'delivery',
    customerOrders: null,
    customerErased: false,
    customerName: 'রুমানা আক্তার',
    customerPhone: '01711234567',
    location: null,
    deliveryAddress: 'বাসা ১২, রোড ৪, মিরপুর ১০, ঢাকা',
    deliveryZone: null,
    cancelReason: null,
    subtotal: String(money.items),
    deliveryCharge: String(money.delivery),
    discount: '0',
    grandTotal: total,
    advanceDue: '0',
    codAmount: total,
    due: total,
    courierName: null,
    trackingCode: null,
    trackingLink: null,
    shippedAt: status === 'delivered' ? '2026-12-14T05:00:00.000Z' : null,
    notes: null,
    createdAt: '2026-12-15T04:40:00.000Z',
    items,
    short: '0',
    calls: [],
    payments: [],
    parcel: null,
  };
}

/** OVER-QUOTA-ORDERS-DESIGN OQ-02's order: OC's kurti and polo shirts (`ocCard([OC_KURTI, OC_POLO])`), waiting. */
export function ocSample(): Order {
  return order('pending', [KURTI, POLO]);
}

/** The sketch's foot: ⋮, the next step and, for OC-01 and OC-07, the courier line under it. */
function Foot(props: {
  step: 'ship' | 'confirm' | 'return';
  line?: 'owner' | 'staff';
}): React.JSX.Element {
  const insets = useSafeAreaInsets();
  return (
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
      }}
    >
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <IconButton
          icon="more"
          label="more"
          tint={color.onSurface}
          onPress={nothing}
          style={{ borderWidth: 1, borderColor: color.outline }}
        />
        {props.step === 'ship' ? (
          <Btn icon="truck" label={hw('markShipped')} onPress={nothing} style={{ flex: 1 }} />
        ) : props.step === 'confirm' ? (
          <Btn icon="check" label={hw('confirmIt')} onPress={nothing} style={{ flex: 1 }} />
        ) : (
          // As built: a delivered order's step is আইটেম রিটার্ন, beside ⋮ (the sketch's OC-05 foot is C-60's older one).
          <Btn tone="outline" label={hw('returnItems')} onPress={nothing} style={{ flex: 1 }} />
        )}
      </View>
      {props.line ? <CourierLine canConnect={props.line === 'owner'} onConnect={nothing} /> : null}
    </View>
  );
}

/** One order page of the sketch: the order, scrolled as drawn, and its foot. */
function Page(props: {
  order: Order;
  step: 'ship' | 'confirm' | 'return';
  line?: 'owner' | 'staff';
  scrollY?: number;
}): React.JSX.Element {
  return (
    <View style={{ flex: 1, backgroundColor: color.surface }}>
      <OrderBody
        order={props.order}
        can={choicesOf(props.order, { isOwner: true, permissions: [] })}
        now={NOW}
        onBack={nothing}
        onMenu={nothing}
        onPrint={nothing}
        onCall={nothing}
        onWhatsapp={nothing}
        onCheck={nothing}
        onCopy={nothing}
        onSync={nothing}
        footLine={props.line !== undefined}
        {...(props.scrollY === undefined ? {} : { scrollY: props.scrollY })}
      />
      <Foot step={props.step} {...(props.line ? { line: props.line } : {})} />
    </View>
  );
}

// QD-12..QD-15: 4 kurtis (4 পিস নিলে ৳500 ছাড়) and 3 polo shirts (3 পিস নিলে ডেলিভারি ফ্রি), ৳6,950 of goods.
const QD_KURTI = {
  ...item({
    id: 'qd-kurti',
    name: 'চিকনকারি কুর্তি',
    unit: '1250',
    quantity: '4',
    total: '4500',
    attributes: [option('সাইজ', 'M'), option('রং', 'সাদা')],
  }),
  productId: 'kurti',
  ruleDiscount: '500',
};
const QD_POLO = {
  ...item({
    id: 'qd-polo',
    name: 'পোলো শার্ট',
    unit: '650',
    quantity: '3',
    total: '1950',
    attributes: [option('সাইজ', 'L'), option('রং', 'লাল')],
  }),
  productId: 'polo',
};
const qdRules = (removedPolo = false): NonNullable<Order['quantityRules']> => [
  {
    productId: 'polo',
    productName: 'পোলো শার্ট',
    minQuantity: 3,
    kind: QuantityRuleKind.FreeDelivery,
    amount: null,
    stockUnit: 'piece',
    pieces: '3.000',
    cut: '0.00',
    met: true,
    removed: removedPolo,
  },
  {
    productId: 'kurti',
    productName: 'চিকনকারি কুর্তি',
    minQuantity: 4,
    kind: QuantityRuleKind.Taka,
    amount: 500,
    stockUnit: 'piece',
    pieces: '4.000',
    cut: '500.00',
    met: true,
    removed: false,
  },
];
function qdOrder(returned: boolean): Order {
  const base = order(
    returned ? 'delivered' : 'pending',
    [returned ? { ...QD_KURTI, returnedQuantity: '2' } : QD_KURTI, QD_POLO],
    { items: 6450, delivery: 0 },
  );
  return {
    ...base,
    quantityRules: qdRules(),
    deliveryWaived: '70',
    deliveryFreeBy: DeliveryFreeBy.Rule,
  };
}
function QdReview(props: { removed: boolean }): React.JSX.Element {
  return (
    <ReviewFrame>
      <Review
        customer={{
          name: 'সাদিয়া ইসলাম',
          phone: '01811234567',
          zillaId: null,
          locationId: null,
          address: 'ধানমন্ডি',
          notes: '',
        }}
        place="ঢাকা"
        lines={[
          {
            variantId: 'polo',
            quantity: 3,
            productName: 'পোলো শার্ট',
            label: 'L · লাল',
            price: '650.00',
            image: null,
          },
          {
            variantId: 'kurti',
            quantity: 4,
            productName: 'চিকনকারি কুর্তি',
            label: 'M · সাদা',
            price: '1250.00',
            image: null,
          },
        ]}
        quote={{
          subtotal: '6450',
          deliveryCharge: props.removed ? '70' : '0',
          discount: '0',
          grandTotal: props.removed ? '6520' : '6450',
          deliveryZone: null,
          quantityRules: qdRules(props.removed),
          deliveryWaived: props.removed ? '0' : '70',
        }}
        advance={false}
        method="cash"
        amount=""
        trx=""
        confirmed={false}
        error={null}
        onChangeCustomer={nothing}
        onAdvance={nothing}
        onMethod={nothing}
        onAmount={nothing}
        onTrx={nothing}
        onConfirmed={nothing}
        onRemove={nothing}
        onRule={nothing}
      />
    </ReviewFrame>
  );
}

/** OC-08: C-67 over the tee's order, its chips and add-ons under the picture. */
function Picture(): React.JSX.Element {
  const [at, setAt] = useState<string | null>(TEE.id);
  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <PictureView items={[TEE, KURTI]} at={at} onAt={setAt} onClose={nothing} />
    </View>
  );
}

/** LYTRO_PREVIEW builds only (compare/): OC-01…OC-08 with the sketch's values; nothing talks to a server. */
export function OcPreview(props: { id: OcPreviewId }): React.JSX.Element {
  // The sketch scrolls OC-02…OC-06 to the items (its customer's card, 179dp); the built page holds more above them
  // (C-18's steps once confirmed, the tap-to-check row), so it scrolls that much further to lay the items where drawn.
  const ITEMS = 179;
  const STEPS = 144;
  const CHECK = 45;
  switch (props.id) {
    case 'OC-01':
      return (
        <Page order={order('confirmed', [KURTI, POLO])} step="ship" line="owner" scrollY={STEPS} />
      );
    case 'OC-02':
      return <Page order={order('pending', [TEE, KURTI])} step="confirm" scrollY={ITEMS + CHECK} />;
    case 'AQ-02':
      return (
        <Review
          customer={{
            name: 'রুমানা আক্তার',
            phone: '01711234567',
            zillaId: null,
            locationId: null,
            address: 'বাসা ৭, কলেজ রোড, গাজীপুর সদর',
            notes: '',
          }}
          place="ঢাকার বাইরে"
          lines={[
            {
              variantId: 'panjabi-wrap',
              quantity: 2,
              productName: 'কটন পাঞ্জাবি',
              label: 'সাদা · M',
              price: '1300.00',
              image: null,
              addOns: [{ name: 'গিফট র‍্যাপ', price: '50' }],
            },
            {
              variantId: 'panjabi',
              quantity: 3,
              productName: 'কটন পাঞ্জাবি',
              label: 'সাদা · M',
              price: '1250.00',
              image: null,
            },
          ]}
          quote={{
            subtotal: '6350',
            deliveryCharge: '130',
            discount: '0',
            grandTotal: '6480',
            deliveryZone: null,
          }}
          advance={false}
          method="cash"
          amount=""
          trx=""
          confirmed={false}
          error={null}
          onChangeCustomer={nothing}
          onAdvance={nothing}
          onMethod={nothing}
          onAmount={nothing}
          onTrx={nothing}
          onConfirmed={nothing}
          onRemove={nothing}
          onRule={nothing}
        />
      );
    case 'QD-12':
      return <Page order={qdOrder(false)} step="confirm" scrollY={ITEMS + CHECK} />;
    case 'QD-13':
      return <Page order={qdOrder(true)} step="return" scrollY={ITEMS + CHECK} />;
    case 'QD-14':
      return <QdReview removed={false} />;
    case 'QD-15':
      return <QdReview removed />;
    case 'AQ-01':
      return (
        <Page
          order={order('pending', [PANJABI_WRAPPED, PANJABI], { items: 6350, delivery: 130 })}
          step="confirm"
          scrollY={ITEMS + CHECK}
        />
      );
    case 'OC-03':
      return (
        <Page
          order={order('confirmed', [COMBO, POLO])}
          step="ship"
          line="owner"
          scrollY={ITEMS + STEPS}
        />
      );
    case 'OC-04':
      return (
        <Page
          order={order('confirmed', [SAREE])}
          step="ship"
          line="owner"
          scrollY={ITEMS + STEPS}
        />
      );
    case 'OC-05':
      return (
        <Page
          order={order('delivered', [KURTI, { ...POLO, returnedQuantity: '1' }])}
          step="return"
          scrollY={ITEMS + STEPS}
        />
      );
    case 'OC-06':
      return (
        <Page
          order={order('confirmed', [RICE, OIL])}
          step="ship"
          line="owner"
          scrollY={ITEMS + STEPS}
        />
      );
    case 'OC-07':
      return (
        <Page order={order('confirmed', [KURTI, POLO])} step="ship" line="staff" scrollY={STEPS} />
      );
    case 'OC-08':
      return <Picture />;
  }
}
