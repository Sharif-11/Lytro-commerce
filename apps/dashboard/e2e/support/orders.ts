import {
  ADAPTERS,
  COURIER_NAMES,
  parcelView,
  type CourierKey,
  type ParcelFixture,
} from './couriers';
import { maskedName, maskedPhone, type OrderQuantityRule } from '@lytronix/validators';
import type { Language } from './mock-api';
import {
  editedOrder,
  madeOrder,
  pickerAnswer,
  type PickerProduct,
  type RulesFixture,
} from './new-order';

// Orders against a mocked API (Slice 4.8a; ORD-01 to ORD-52): the day's orders at Megh Fashion as Part 29 draws them,
// each in its state, and the writes the order page sends -- a call logged, a hold set or released, a cancel, a delete,
// delivered and handed over -- so the reads after them show what changed; New order and Edit order's in new-order.ts.

const DAY_MS = 24 * 60 * 60 * 1000;

type Words = [string, string];

export interface OrderCallFixture {
  outcome: 'confirmed' | 'no_answer' | 'call_back_later' | 'cancelled';
  at: string;
  note?: Words | null;
  callBackAt?: string | null;
}

export interface OrderItemFixture {
  name: Words;
  variant?: Words | null;
  quantity: number;
  unitPrice: number;
  /** A combo's items inside it, as ordered. */
  inside?: Words[];
  addOn?: { name: Words; price: number } | null;
  /** Units back (ORD-10). */
  returned?: number;
  /** One unit's weight in kg, for the label. */
  weightKg?: number;
  /** Its product, where a test reads what it asks; `p-` and its place otherwise. */
  productId?: string;
  /** ATR-08: the answers given when ordering it. */
  captured?: { attributeId: string; name: Words; value: string }[];
  /** A serial-numbered item's serials (INV-14): held to send, and sent. */
  serials?: { inStock: string[]; sent: string[] };
  /** ORD-46, ORD-47: the photo it kept, which a test can make fail to load. */
  thumbnail?: string;
  /** ATR-20 (PD-9): a design product's line: its SKU, and its first value the design. */
  sku?: string;
  design?: boolean;
  /** The unit it is counted in (the fixes PR, 2026-11-14); pieces when left out. */
  unit?: 'piece' | 'kg';
  /** Its picture's large rendition, which the lightbox shows; the thumbnail itself when left out. */
  large?: string;
  /** INV-25 (ORDERS-BEYOND-STOCK): the units it still waits for; none when left out. */
  short?: number;
  /** OB-12: what older orders wait for on the same stock, ahead of it. */
  ahead?: { orders: number; quantity: number };
}

export interface OrderFixture {
  id: string;
  number: string;
  status:
    | 'pending'
    | 'confirmed'
    | 'hold'
    | 'processing'
    | 'shipped'
    | 'delivered'
    | 'partial_delivered'
    | 'returned'
    | 'cancelled';
  source: 'storefront' | 'landing_page' | 'dashboard' | 'api';
  fulfilment: 'delivery' | 'takeaway' | 'dine_in';
  table?: string | null;
  name: Words;
  phone: string;
  /** Thana and district; null at the counter. */
  area: { thana: Words; zilla: Words; thanaId: number; zillaId: number } | null;
  address?: Words | null;
  shopperNote?: Words | null;
  createdAt: string;
  items: OrderItemFixture[];
  deliveryCharge: number;
  /** QD-12: the rules it was priced with, their cuts, and the delivery made free. */
  rules?: OrderQuantityRule[];
  deliveryWaived?: number;
  calls: OrderCallFixture[];
  holdUntil?: string | null;
  cancelReason?: string | null;
  cancelNote?: string | null;
  customerOrders?: number | null;
  courier?: { name: string; code: string; at: string } | null;
  /** The cash collected when it was delivered or handed over. */
  collected?: number;
  /** Paid before it went: an advance (ORD-22). */
  payments?: {
    method: string;
    amount: number;
    sender?: string;
    trxId?: string;
    at: string;
    /** Voided by mistake, with why (agreed 2026-10-30). */
    voided?: string | null;
    /** Marked refunded, with its note (Slice 5.3). */
    refunded?: string | null;
    /** VER-02: verified by staff unless the listener or the gateway did (the fixes PR, 2026-11-14). */
    level?: 'manual' | 'listener' | 'gateway';
  }[];
  /** When its verified advance payment confirmed it, with no call (the fixes PR). */
  confirmedByPayment?: string | null;
  /** The tracking link its courier booking returned. */
  trackingLink?: string | null;
  /** The advance still owed (ORD-08). */
  advanceDue?: number;
  /** What POST /orders/:id/payment-link refuses with, where a test wants that. */
  linkRefused?: {
    status: number;
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
  /** INV-15: the variants whose stock it holds. */
  holds?: string[];
  /** §7.4c: the products its lines are of, for a product's orders (`?productId=`). */
  products?: string[];
  /** Its customer was deleted at a privacy request (CUS-09). */
  erased?: boolean;
  /** The order's discount (ORD-06) and its staff note. */
  discount?: number;
  notes?: string | null;
  /** The month's limit the next ship passes (QTA-03), said in its reply. */
  limitOnShip?: number | null;
  /** PYG-03: the shop's balance can't pay this order's fee, so shipping it is refused. */
  balanceShort?: boolean;
  /** Said once, in the reply of the ship that passed it. */
  limitShown?: boolean;
  /** Phase 6: its courier booking, live or the last one. */
  parcel?: ParcelFixture | null;
  /** How POST /orders/:id/book answers, where a test wants a refusal; booked otherwise. */
  bookAnswer?: 'refused' | 'refused-none' | 'down' | 'lost' | 'balance' | null;
  /** RedX gives no clear answer to a cancel, so staff confirm it from its panel. */
  cancelNoAnswer?: boolean;
  /**
   * OVER-QUOTA-ORDERS-DESIGN OQ-2: arrived past the plan's orders a month, so locked: the name's first letter, the phone's
   * first and last three digits, the district alone; no address or note until it is unlocked.
   */
  lock?: 'quota' | null;
}

export interface OrdersFixture {
  orders: OrderFixture[];
  /** This month's sales on Home; Part 30's figure when left out. */
  monthSales?: string;
  /** QUANTITY-DISCOUNT-DESIGN: the products' quantity rules New order's quote applies. */
  rules?: RulesFixture;
}

/** A time today on Dhaka's clock (UTC+6), `days` before today. */
export function dhaka(hour: number, minute: number, daysAgo = 0): string {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
  const [year, month, day] = today.split('-').map(Number);
  return new Date(
    Date.UTC(year ?? 1970, (month ?? 1) - 1, (day ?? 1) - daysAgo, hour - 6, minute),
  ).toISOString();
}

/** Handed over at the counter: no thana. */
const COUNTER: OrderFixture['area'] = null;
const area = (thana: Words, zilla: Words, thanaId: number, zillaId: number) => ({
  thana,
  zilla,
  thanaId,
  zillaId,
});
// Mirpur by its id in the mocked locations (support/delivery.ts).
const MIRPUR = area(['মিরপুর', 'Mirpur'], ['ঢাকা', 'Dhaka'], 102, 1);

/** The order Part 29 draws open: a T-shirt pair and an Eid combo with gift wrap, to Mirpur. */
const NUSRAT_ITEMS: OrderItemFixture[] = [
  {
    name: ['কটন টি-শার্ট', 'Cotton T-shirt'],
    variant: ['L · কালো', 'L · Black'],
    quantity: 2,
    unitPrice: 450,
  },
  {
    name: ['ঈদ কম্বো', 'Eid combo'],
    quantity: 1,
    unitPrice: 2500,
    inside: [
      ['কটন পাঞ্জাবি · M', 'Cotton panjabi · M'],
      ['চেক লুঙ্গি', 'Check lungi'],
    ],
    addOn: { name: ['গিফট র‍্যাপ', 'Gift wrap'], price: 50 },
  },
];

const one = (name: Words, price: number, quantity = 1): OrderItemFixture[] => [
  { name, quantity, unitPrice: price },
];

/** §7.4c: the day's orders with the first `count` of them holding a line of `productId`, for its page's recent orders. */
export function productOrders(productId: string, count = 4): OrdersFixture {
  const day = meghOrders();
  day.orders.slice(0, count).forEach((order) => {
    order.products = [productId];
  });
  return day;
}

/** The day's orders at Megh Fashion (Part 29's `O29`), newest first. */
export function meghOrders(): OrdersFixture {
  return {
    orders: [
      {
        id: 'o-47',
        number: '261031-0047',
        status: 'pending',
        source: 'storefront',
        fulfilment: 'delivery',
        name: ['নুসরাত জাহান', 'Nusrat Jahan'],
        phone: '+8801711234567',
        area: MIRPUR,
        address: ['বাসা 5, রোড 10, মিরপুর 11', 'House 5, Road 10, Mirpur 11'],
        shopperNote: ['দুপুর 2টার পর কল দিবেন', 'Please call after 2 pm'],
        createdAt: dhaka(11, 42),
        // A copy: a test that renames an item (New order's) must not reach the next test's day.
        items: structuredClone(NUSRAT_ITEMS),
        deliveryCharge: 70,
        calls: [],
        customerOrders: 4,
      },
      {
        id: 'o-46',
        number: '261031-0046',
        status: 'pending',
        source: 'storefront',
        fulfilment: 'delivery',
        name: ['রাকিব হাসান', 'Rakib Hasan'],
        phone: '+8801819876543',
        area: area(['উত্তরা', 'Uttara'], ['ঢাকা', 'Dhaka'], 102, 1),
        address: ['বাসা 12, সেক্টর 7', 'House 12, Sector 7'],
        createdAt: dhaka(10, 15),
        items: one(['ডেনিম জ্যাকেট', 'Denim jacket'], 2120),
        deliveryCharge: 70,
        calls: [
          { outcome: 'no_answer', at: dhaka(10, 30) },
          { outcome: 'no_answer', at: dhaka(10, 58) },
        ],
        customerOrders: 1,
      },
      {
        id: 'o-45',
        number: '261031-0045',
        status: 'pending',
        source: 'dashboard',
        fulfilment: 'takeaway',
        name: ['করিম উদ্দিন', 'Karim Uddin'],
        phone: '+8801755111222',
        area: COUNTER,
        createdAt: dhaka(10, 2),
        items: one(['কিডস ফ্রক', 'Kids frock'], 650),
        deliveryCharge: 0,
        calls: [],
        customerOrders: 2,
      },
      {
        id: 'o-44',
        number: '261031-0044',
        status: 'confirmed',
        source: 'landing_page',
        fulfilment: 'delivery',
        name: ['সুমাইয়া আক্তার', 'Sumaiya Akter'],
        phone: '+8801922333444',
        area: area(['পাঁচলাইশ', 'Panchlaish'], ['চট্টগ্রাম', 'Chattogram'], 201, 2),
        address: ['বাসা 3, রোড 2', 'House 3, Road 2'],
        createdAt: dhaka(9, 30),
        items: [
          {
            name: ['কটন টি-শার্ট', 'Cotton T-shirt'],
            variant: ['M · সাদা', 'M · White'],
            quantity: 2,
            unitPrice: 450,
          },
          {
            name: ['ডেনিম জ্যাকেট', 'Denim jacket'],
            variant: ['L', 'L'],
            quantity: 1,
            unitPrice: 2750,
          },
        ],
        deliveryCharge: 130,
        calls: [{ outcome: 'confirmed', at: dhaka(12, 10) }],
        customerOrders: 3,
      },
      {
        id: 'o-43',
        number: '261031-0043',
        status: 'hold',
        source: 'storefront',
        fulfilment: 'delivery',
        name: ['তানভীর আহমেদ', 'Tanvir Ahmed'],
        phone: '+8801533444555',
        area: area(['ধানমন্ডি', 'Dhanmondi'], ['ঢাকা', 'Dhaka'], 103, 1),
        address: ['বাসা 7, রোড 4', 'House 7, Road 4'],
        createdAt: dhaka(9, 5),
        items: one(['চেক লুঙ্গি', 'Check lungi'], 920),
        deliveryCharge: 70,
        holdUntil: dhaka(16, 0),
        calls: [
          {
            outcome: 'call_back_later',
            at: dhaka(12, 2),
            callBackAt: dhaka(16, 0),
            note: [
              'অফিসে আছেন, বিকেলে কল দিতে বললেন',
              'At the office, asked for a call in the afternoon',
            ],
          },
        ],
        customerOrders: 1,
      },
      {
        id: 'o-39',
        number: '261030-0039',
        status: 'shipped',
        source: 'storefront',
        fulfilment: 'delivery',
        name: ['ফারহানা ইসলাম', 'Farhana Islam'],
        phone: '+8801344555666',
        area: area(['সাভার', 'Savar'], ['ঢাকা', 'Dhaka'], 104, 1),
        address: ['বাসা 9, ব্যাংক টাউন', 'House 9, Bank Town'],
        createdAt: dhaka(15, 20, 1),
        items: one(['কটন পাঞ্জাবি', 'Cotton panjabi'], 790, 2),
        deliveryCharge: 70,
        calls: [{ outcome: 'confirmed', at: dhaka(16, 0, 1) }],
        courier: { name: 'Steadfast', code: 'SF-2610-4471', at: dhaka(18, 12, 1) },
        customerOrders: 2,
      },
      {
        id: 'o-38',
        number: '261030-0038',
        status: 'delivered',
        source: 'storefront',
        fulfilment: 'delivery',
        name: ['মাহমুদ হাসান', 'Mahmud Hasan'],
        phone: '+8801866777888',
        area: area(['সোনাডাঙ্গা', 'Sonadanga'], ['খুলনা', 'Khulna'], 301, 3),
        address: ['বাসা 1, রোড 1', 'House 1, Road 1'],
        createdAt: dhaka(11, 0, 1),
        items: one(['ডেনিম জ্যাকেট', 'Denim jacket'], 1070),
        deliveryCharge: 130,
        calls: [{ outcome: 'confirmed', at: dhaka(11, 30, 1) }],
        courier: { name: 'Pathao', code: 'PTH-88213', at: dhaka(14, 0, 1) },
        collected: 1200,
        customerOrders: 1,
      },
      {
        id: 'o-31',
        number: '261029-0031',
        status: 'cancelled',
        source: 'storefront',
        fulfilment: 'delivery',
        name: ['জেরিন তাসনিম', 'Zerin Tasnim'],
        phone: '+8801677888999',
        area: MIRPUR,
        address: ['বাসা 2, রোড 6', 'House 2, Road 6'],
        createdAt: dhaka(12, 0, 2),
        items: one(['কিডস ফ্রক', 'Kids frock'], 710),
        deliveryCharge: 70,
        calls: [{ outcome: 'cancelled', at: dhaka(12, 5, 2) }],
        cancelReason: 'fake_order',
        customerOrders: 1,
      },
      {
        id: 'o-30',
        number: '261029-0030',
        status: 'returned',
        source: 'storefront',
        fulfilment: 'delivery',
        name: ['ইমরান হোসেন', 'Imran Hossain'],
        phone: '+8801788999000',
        area: area(['বাড্ডা', 'Badda'], ['ঢাকা', 'Dhaka'], 105, 1),
        address: ['বাসা 4, রোড 8', 'House 4, Road 8'],
        createdAt: dhaka(10, 0, 2),
        items: one(['ডেনিম জ্যাকেট', 'Denim jacket'], 1820),
        deliveryCharge: 70,
        calls: [{ outcome: 'confirmed', at: dhaka(10, 30, 2) }],
        courier: { name: 'Steadfast', code: 'SF-2610-4402', at: dhaka(15, 0, 2) },
        customerOrders: 1,
      },
    ],
  };
}

const say = (words: Words | null | undefined, language: Language): string | null =>
  words ? (language === 'bn' ? words[0] : words[1]) : null;

const RUMANA = (language: Language) => ({
  id: 'u-owner',
  name: language === 'bn' ? 'রুমানা' : 'Rumana',
});

const cutsOf = (order: OrderFixture) =>
  (order.rules ?? []).reduce((sum, rule) => sum + (rule.removed ? 0 : Number(rule.cut)), 0);
const subtotalOf = (order: OrderFixture) =>
  order.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0) - cutsOf(order);
/** A rule's cut on its product's first line, as the fixtures have one line a product. */
const cutOn = (order: OrderFixture, productId: string) =>
  (order.rules ?? []).reduce(
    (sum, rule) => sum + (rule.productId === productId && !rule.removed ? Number(rule.cut) : 0),
    0,
  );
const totalOf = (order: OrderFixture) =>
  subtotalOf(order) + order.deliveryCharge - (order.discount ?? 0);
const taxedOf = (order: OrderFixture) =>
  order.items
    .filter((item) => !item.inside)
    .reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
const paidOf = (order: OrderFixture) =>
  (order.collected ?? 0) +
  (order.payments ?? []).reduce(
    (sum, each) => sum + (each.voided || each.refunded ? 0 : each.amount),
    0,
  );
const money = (amount: number) => amount.toFixed(2);
const counter = (order: OrderFixture) => order.fulfilment !== 'delivery';

/** The options' names, in the order a fixture's values come: a design first where it has one, then size, then colour. */
const OPTION_NAMES: Words[] = [
  ['সাইজ', 'Size'],
  ['রং', 'Colour'],
];

function attributes(words: Words | null | undefined, language: Language, design = false) {
  const said = say(words, language);
  return said
    ? said.split(' · ').map((value, at) => ({
        name:
          say(
            design && at === 0 ? ['ডিজাইন', 'Design'] : OPTION_NAMES[design ? at - 1 : at],
            language,
          ) ?? '',
        value,
        dataType: 'text',
        unitKind: null,
        variantDefining: true,
        ...(design && at === 0 ? { design: true } : {}),
      }))
    : [];
}

/** INV-25: what an order still waits for, across its lines. */
function shortOf(order: OrderFixture): number {
  return order.items.reduce((sum, item) => sum + (item.short ?? 0), 0);
}

export function orderSummary(order: OrderFixture, language: Language) {
  const summary = openSummary(order, language);
  return order.lock === 'quota'
    ? {
        ...summary,
        access: 'locked',
        lockReason: 'quota',
        customerName: maskedName(summary.customerName),
        customerPhone: maskedPhone(order.phone),
        deliveryAddress: null,
        area: summary.area ? { ...summary.area, thana: null } : null,
      }
    : summary;
}

function openSummary(order: OrderFixture, language: Language) {
  return {
    id: order.id,
    orderNumber: order.number,
    status: order.status,
    paymentStatus:
      paidOf(order) >= totalOf(order)
        ? 'paid'
        : paidOf(order) > 0
          ? 'partially_paid'
          : 'unverified',
    fulfillmentStatus: fulfilmentOf(order),
    source: order.source,
    fulfilmentType: order.fulfilment,
    customerName: order.erased ? null : say(order.name, language),
    customerPhone: order.erased ? null : order.phone,
    customerErased: order.erased ?? false,
    tableRef: order.table ?? null,
    // How many lines, as the server counts them.
    items: order.items.length,
    // OB-20: the address line (masked away when erased), what it waits for, and its first lines' photos.
    deliveryAddress: order.erased ? null : say(order.address, language),
    short: shortOf(order).toFixed(3),
    thumbs: order.items.flatMap((item) => (item.thumbnail ? [item.thumbnail] : [])).slice(0, 3),
    grandTotal: money(totalOf(order)),
    codAmount: money(totalOf(order) - paidOf(order)),
    cancelReason: order.cancelReason ?? null,
    holdUntil: order.status === 'hold' ? (order.holdUntil ?? null) : null,
    createdAt: order.createdAt,
    area: order.area
      ? {
          thana: {
            id: order.area.thanaId,
            nameBn: order.area.thana[0],
            nameEn: order.area.thana[1],
          },
          zilla: {
            id: order.area.zillaId,
            nameBn: order.area.zilla[0],
            nameEn: order.area.zilla[1],
          },
        }
      : null,
    // ONBOARDING-FLOW-DESIGN §7.2: a delivery placed by inside or outside has no thana, and names its zone.
    zone:
      order.area || order.fulfilment !== 'delivery'
        ? null
        : order.deliveryCharge === 70
          ? { en: 'Inside Dhaka', bn: 'ঢাকার ভেতরে' }
          : { en: 'Outside Dhaka', bn: 'ঢাকার বাইরে' },
    unansweredCalls: order.calls.filter((call) => call.outcome === 'no_answer').length,
    parcel:
      order.parcel && LIVE.includes(order.parcel.state ?? 'booked')
        ? {
            courierKey: order.parcel.courierKey,
            state: order.parcel.state ?? 'booked',
            reading: order.parcel.reading === undefined ? 'booked' : order.parcel.reading,
          }
        : null,
    attention: order.parcel?.attention ?? null,
  };
}

const LIVE = ['booking', 'booked', 'unknown'];

function fulfilmentOf(order: OrderFixture): string {
  if (order.status === 'returned') return 'returned';
  if (order.status === 'delivered') return 'delivered';
  if (order.status === 'partial_delivered') return 'partially_delivered';
  if (order.status === 'shipped') return 'shipped';
  if (order.status === 'processing') return 'processing';
  if (order.status === 'cancelled' && order.parcel?.state === 'booked') return 'processing';
  return 'unfulfilled';
}

function detail(order: OrderFixture, language: Language, customerId: string | null) {
  const view = openDetail(order, language, customerId);
  if (order.lock !== 'quota') return view;
  // OQ-2 (the server's OrderMask, step 0): the district only; no address, thana or note.
  return {
    ...view,
    customerName: maskedName(view.customerName),
    customerPhone: maskedPhone(order.phone),
    location: null,
    deliveryAddress: null,
    shopperNote: null,
    district: order.area
      ? { id: order.area.zillaId, nameBn: order.area.zilla[0], nameEn: order.area.zilla[1] }
      : null,
  };
}

/** The order quota-locked orders open to once unlocked; quota-locked ones are masked above. */
export function orderDetail(order: OrderFixture, language: Language, customerId: string | null) {
  return detail(order, language, customerId);
}

function openDetail(order: OrderFixture, language: Language, customerId: string | null) {
  const total = totalOf(order);
  const paid = paidOf(order);
  const by = RUMANA(language);
  const history: Record<string, unknown>[] = [
    {
      field: 'created',
      from: null,
      to: 'pending',
      note: null,
      by: order.source === 'dashboard' ? by : null,
      at: order.createdAt,
    },
  ];
  for (const call of order.calls) {
    if (call.outcome === 'confirmed') {
      history.push({
        field: 'confirmed',
        from: null,
        to: 'confirmed',
        note: null,
        by,
        at: call.at,
      });
    }
    if (call.outcome === 'cancelled') {
      history.push({
        field: 'status_override',
        from: null,
        to: 'cancelled',
        note: order.cancelReason,
        by,
        at: call.at,
      });
    }
  }
  if (order.confirmedByPayment) {
    history.push({
      field: 'confirmed',
      from: null,
      to: 'confirmed',
      note: 'payment_verified',
      by: null,
      at: order.confirmedByPayment,
    });
  }
  if (order.courier) {
    history.push({
      field: 'fulfillment_status',
      from: 'unfulfilled',
      to: 'shipped',
      note: null,
      by,
      at: order.courier.at,
    });
  }
  if (order.status === 'delivered' || order.status === 'returned') {
    history.push({
      field: 'fulfillment_status',
      from: counter(order) ? 'unfulfilled' : 'shipped',
      to: 'delivered',
      note: null,
      by,
      at: order.courier
        ? new Date(new Date(order.courier.at).getTime() + DAY_MS / 2).toISOString()
        : order.createdAt,
    });
  }
  const payments = [
    ...(order.payments ?? []).map((each, index) => ({
      id: `${order.id}-pay-${String(index)}`,
      method: each.method,
      amount: money(each.amount),
      senderNumber: each.sender ?? null,
      transactionId: each.trxId ?? null,
      verifiedBy: (each.level ?? 'manual') === 'manual' ? by : null,
      verifiedAt: each.at,
      voided: each.voided ? { by, at: each.at, reason: each.voided } : null,
      refunded: each.refunded ? { by, at: each.at, note: each.refunded } : null,
      verificationLevel: each.level ?? 'manual',
    })),
    ...(order.collected
      ? [
          {
            id: `${order.id}-cod`,
            method: counter(order) ? 'cash' : 'cash_on_delivery',
            amount: money(order.collected),
            senderNumber: null,
            transactionId: null,
            verifiedBy: by,
            verifiedAt: dhaka(17, 10),
            voided: null,
            refunded: null,
            verificationLevel: 'manual',
          },
        ]
      : []),
  ];
  return {
    ...orderSummary(order, language),
    trackingId: `trk-${order.id}`,
    override: order.status === 'hold' ? 'hold' : order.status === 'cancelled' ? 'cancelled' : null,
    confirmedAt:
      order.calls.find((call) => call.outcome === 'confirmed')?.at ??
      order.confirmedByPayment ??
      null,
    confirmedBy: null,
    customerId: order.erased ? null : (customerId ?? `c-${order.id}`),
    customerOrders: order.erased ? null : (order.customerOrders ?? null),
    location: order.area
      ? {
          id: order.area.thanaId,
          nameBn: order.area.thana[0],
          nameEn: order.area.thana[1],
          zillaId: order.area.zillaId,
        }
      : null,
    deliveryAddress: order.erased ? null : say(order.address, language),
    deliveryZone: counter(order)
      ? null
      : {
          id: 'z-in',
          name:
            order.deliveryCharge + (order.deliveryWaived ?? 0) === 70
              ? { en: 'Inside Dhaka', bn: 'ঢাকার ভেতরে' }
              : { en: 'Outside Dhaka', bn: 'ঢাকার বাইরে' },
          charge: money(order.deliveryCharge),
        },
    extraChargePerKg: '0.00',
    cancelNote: order.cancelNote ?? order.cancelReason ?? null,
    cancelledAt: order.status === 'cancelled' ? (order.calls.at(-1)?.at ?? order.createdAt) : null,
    subtotal: money(subtotalOf(order)),
    quantityRules: order.rules ?? [],
    deliveryWaived: money(order.deliveryWaived ?? 0),
    deliveryFreeBy: order.deliveryWaived ? 'rule' : null,
    deliveryCharge: money(order.deliveryCharge),
    deliveryChargeByHand: false,
    discount: money(order.discount ?? 0),
    advanceDue: money(order.advanceDue ?? 0),
    due: money(Math.max(0, total - paid)),
    // Clothing at 5% VAT, inside the price (TAX-03); a combo is not taxed (Part 29's ৳42.86 on the T-shirts' ৳900).
    taxes: [
      {
        name: 'VAT',
        rate: '5.00',
        amount: money(Math.round((taxedOf(order) * 5 * 100) / 105) / 100),
      },
    ],
    courierName: order.courier?.name ?? null,
    trackingCode: order.courier?.code ?? null,
    trackingLink: order.trackingLink ?? null,
    shippedAt: order.courier?.at ?? null,
    deliveredAt: order.status === 'delivered' ? dhaka(17, 10) : null,
    handledAt: order.courier?.at ?? null,
    notes: order.notes ?? null,
    shopperNote: say(order.shopperNote, language),
    createdBy: order.source === 'dashboard' ? by : null,
    updatedAt: order.createdAt,
    short: shortOf(order).toFixed(3),
    items: order.items.map((item, index) => ({
      id: `${order.id}-line-${String(index)}`,
      productId: item.productId ?? `p-${String(index)}`,
      variantId: `v-${String(index)}`,
      productName: say(item.name, language) ?? '',
      sku: item.sku ?? null,
      attributes: attributes(item.variant, language, item.design),
      captured: (item.captured ?? []).map((each) => ({
        attributeId: each.attributeId,
        name: say(each.name, language) ?? '',
        value: each.value,
      })),
      thumbnail: item.thumbnail
        ? { mediaId: 'm-kept', url: item.thumbnail, largeUrl: item.large ?? item.thumbnail }
        : null,
      stockUnit: item.unit ?? 'piece',
      listPrice: money(item.unitPrice),
      unitPrice: money(item.unitPrice),
      quantity: item.quantity.toFixed(3),
      packAmount: null,
      itemDiscount: '0.00',
      itemTotal: money(
        item.quantity * item.unitPrice - cutOn(order, item.productId ?? `p-${String(index)}`),
      ),
      ruleDiscount: money(cutOn(order, item.productId ?? `p-${String(index)}`)),
      short: (item.short ?? 0).toFixed(3),
      ahead: item.ahead
        ? { orders: item.ahead.orders, quantity: item.ahead.quantity.toFixed(3) }
        : null,
      returnedQuantity: `${String(item.returned ?? 0)}.000`,
      weightKg: item.weightKg === undefined ? null : item.weightKg.toFixed(3),
      ownDeliveryCharge: null,
      deliveryMode: 'zone',
      deliveryCharge: '0.00',
      paymentPolicy: 'cod',
      advance: '0.00',
      modifiers: item.addOn
        ? [
            {
              groupId: 'g-wrap',
              groupName: '',
              optionId: 'opt-wrap',
              optionName: say(item.addOn.name, language) ?? '',
              priceChange: money(item.addOn.price),
            },
          ]
        : [],
      taxClassName: 'VAT',
      taxRate: '5.00',
      taxAmount: '0.00',
      components: (item.inside ?? []).map((part, position) => {
        // "Cotton panjabi · M": its name, then the values that make its variant.
        const [name = '', ...made] = (say(part, language) ?? '').split(' · ');
        return {
          partPosition: position + 1,
          productId: null,
          // Each item inside by its own variant, as a damaged one is named on a return (CMB-05).
          variantId: `cv-${String(index)}-${String(position + 1)}`,
          productName: name,
          attributes: attributes(
            made.length > 0 ? [made.join(' · '), made.join(' · ')] : null,
            language,
          ),
          quantity: '1.000',
          sku: null,
          stockUnit: 'piece',
          thumbnail: null,
        };
      }),
    })),
    calls: order.calls.map((call, index) => ({
      id: `${order.id}-call-${String(index)}`,
      outcome: call.outcome,
      callBackAt: call.callBackAt ?? null,
      note: say(call.note, language),
      by,
      at: call.at,
    })),
    history,
    payments,
    warnings: [],
    parcel: order.parcel ? parcelView(order.parcel) : null,
    courierRecordUnchanged: false,
    limitPrompt:
      order.limitShown && order.limitOnShip
        ? { metric: 'orders_monthly', limit: order.limitOnShip }
        : null,
  };
}

/** Home's orders block (Slice 4.8b): the jobs and today's figures, as GET /home counts them. */
export function homeOrders(fixture: OrdersFixture): Record<string, unknown> {
  const dayOf = (iso: string) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date(iso));
  const today = dayOf(new Date().toISOString());
  const yesterday = dayOf(new Date(Date.now() - DAY_MS).toISOString());
  const count = (test: (order: OrderFixture) => boolean) => fixture.orders.filter(test).length;
  return {
    toConfirm: count((order) => order.status === 'pending'),
    callsDue: count(
      (order) => order.status === 'hold' && (order.holdUntil ?? '') <= new Date().toISOString(),
    ),
    toShip: count((order) => order.status === 'confirmed' && order.fulfilment === 'delivery'),
    today: count((order) => dayOf(order.createdAt) === today),
    yesterday: count((order) => dayOf(order.createdAt) === yesterday),
    monthSales: fixture.monthSales ?? '148200.00',
  };
}

/** What each tab's visible status reads as (ORD-41). */
function shown(order: OrderFixture, status: string | null): boolean {
  return status === null || order.status === status;
}

function matches(order: OrderFixture, q: string | null): boolean {
  if (!q) return true;
  const needle = q.toLowerCase();
  return (
    order.number.includes(needle) ||
    order.phone.includes(needle) ||
    order.name.some((each) => each.toLowerCase().includes(needle))
  );
}

/** The answer to an orders request, or undefined when it is not one. */
export function ordersAnswer(
  method: string,
  path: string,
  url: URL,
  body: Record<string, unknown> | null,
  fixture: OrdersFixture,
  language: Language,
  customerOf: (orderId: string) => string | null = () => null,
  picker?: readonly PickerProduct[],
):
  | { data: unknown }
  | {
      refused: {
        status: number;
        code: string;
        message: string;
        details?: Record<string, unknown>;
      };
    }
  | undefined {
  const picked = pickerAnswer(method, path, url, body, language, picker, fixture.rules);
  if (picked) return picked;
  if (method === 'POST' && path === '/orders') {
    const made = madeOrder(body ?? {}, fixture.orders);
    if (!('made' in made)) return made;
    fixture.orders = [made.made, ...fixture.orders];
    return { data: detail(made.made, language, null) };
  }
  if (method === 'GET' && path === '/orders') {
    const status = url.searchParams.get('status');
    const q = url.searchParams.get('q');
    const reason = url.searchParams.get('cancelReason');
    const variant = url.searchParams.get('variantId');
    const product = url.searchParams.get('productId');
    const from = url.searchParams.get('dateFrom');
    const to = url.searchParams.get('dateTo');
    const source = url.searchParams.get('source');
    const attention = url.searchParams.get('attention');
    const shortOnly = url.searchParams.get('short') === 'yes';
    const lockedOnly = url.searchParams.get('access') === 'locked';
    const limit = Number(url.searchParams.get('limit') ?? '20');
    const dayOf = (iso: string) =>
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date(iso));
    const found = fixture.orders
      .filter((order) => shown(order, status) && matches(order, q))
      .filter((order) => reason === null || order.cancelReason === reason)
      .filter((order) => variant === null || (order.holds ?? []).includes(variant))
      .filter((order) => product === null || (order.products ?? []).includes(product))
      .filter((order) => from === null || dayOf(order.createdAt) >= from)
      .filter((order) => to === null || dayOf(order.createdAt) <= to)
      .filter((order) => source === null || order.source === source)
      .filter((order) => attention === null || Boolean(order.parcel?.attention))
      .filter((order) => !shortOnly || shortOf(order) > 0)
      // OVER-QUOTA-ORDERS-DESIGN OQ-13: the লক করা chip.
      .filter((order) => !lockedOnly || order.lock === 'quota')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return {
      data: {
        orders: found.slice(0, limit).map((order) => orderSummary(order, language)),
        page: 1,
        limit,
        total: found.length,
        pages: Math.max(1, Math.ceil(found.length / limit)),
        // OB-11: how many of the shop's orders still wait for stock, whatever the filter.
        short: fixture.orders.filter((order) => shortOf(order) > 0).length,
        // OQ-13: every order still locked, whatever the filter.
        locked: fixture.orders.filter(
          (order) => order.lock === 'quota' && order.status !== 'cancelled',
        ).length,
      },
    };
  }
  if (method === 'GET' && path === '/orders/couriers') {
    const shipped = fixture.orders
      .flatMap((order) => (order.courier ? [order.courier] : []))
      .sort((a, b) => b.at.localeCompare(a.at));
    return { data: { couriers: [...new Set(shipped.map((each) => each.name))] } };
  }
  const refunding = /^\/orders\/([^/]+)\/payments\/([^/]+)\/refund$/.exec(path);
  if (method === 'POST' && refunding) {
    const order = fixture.orders.find((each) => each.id === refunding[1]);
    const index = Number((refunding[2] ?? '').split('-pay-')[1]);
    const payment = order?.payments?.[index];
    if (!order || !payment)
      return { refused: { status: 404, code: 'not_found', message: 'Not found' } };
    payment.refunded = String(body?.note);
    return { data: detail(order, language, customerOf(order.id)) };
  }
  const linking = /^\/orders\/([^/]+)\/payment-link$/.exec(path);
  if (method === 'POST' && linking) {
    const order = fixture.orders.find((each) => each.id === linking[1]);
    if (!order) return { refused: { status: 404, code: 'not_found', message: 'Not found' } };
    if (order.linkRefused) return { refused: order.linkRefused };
    const view = detail(order, language, customerOf(order.id));
    const due = Number(view.due);
    const advance = order.advanceDue ?? 0;
    const amount = body?.full || advance <= 0 ? due : Math.min(advance, due);
    return {
      data: {
        paymentUrl: `https://pay.lytro.app/psn_${order.id}`,
        amount: money(amount),
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      },
    };
  }
  const voiding = /^\/orders\/([^/]+)\/payments\/([^/]+)\/void$/.exec(path);
  if (method === 'POST' && voiding) {
    const order = fixture.orders.find((each) => each.id === voiding[1]);
    const index = Number((voiding[2] ?? '').split('-pay-')[1]);
    const payment = order?.payments?.[index];
    if (!order || !payment)
      return { refused: { status: 404, code: 'not_found', message: 'Not found' } };
    payment.voided = String(body?.reason);
    return { data: detail(order, language, customerOf(order.id)) };
  }
  // Phase 6: a booking's parcel settled, asked after, called off, or what it reported marked seen.
  const parcelAction = /^\/orders\/([^/]+)\/parcel\/(settle|sync|cancel|seen)$/.exec(path);
  if (method === 'POST' && parcelAction) {
    const order = fixture.orders.find((each) => each.id === parcelAction[1]);
    const parcel = order?.parcel;
    if (!order || !parcel) {
      return { refused: { status: 409, code: 'conflict', message: 'No booking.' } };
    }
    const view = () => ({ data: detail(order, language, customerOf(order.id)) });
    switch (parcelAction[2]) {
      case 'settle':
        if (body?.outcome === 'not_booked') {
          parcel.state = 'refused';
          return view();
        }
        if (body?.outcome === 'booked') {
          parcel.state = 'booked';
          parcel.consignmentId = String(body.consignmentId);
        }
        parcel.settled = true;
        parcel.settleProblem = null;
        order.status = 'processing';
        return view();
      case 'sync':
        return view();
      case 'seen':
        parcel.attention = null;
        return view();
      default: {
        const confirmed = body?.courierCancelled === true;
        const asked = ADAPTERS.find((each) => each.key === parcel.courierKey)?.canCancel ?? false;
        if ((!asked || order.cancelNoAnswer) && !confirmed) {
          return {
            refused: {
              status: 409,
              code: 'conflict',
              message:
                'Cancel this parcel in the courier’s panel first, then confirm here that you did.',
              details: {
                courierKey: parcel.courierKey,
                ...(asked ? { courierNotAnswering: true } : {}),
              },
            },
          };
        }
        parcel.state = 'cancelled';
        order.status = 'confirmed';
        return view();
      }
    }
  }
  const one = /^\/orders\/([^/]+)(?:\/([a-z-]+))?$/.exec(path);
  if (!one || one[1] === 'couriers' || one[1] === 'quote') return undefined;
  const order = fixture.orders.find((each) => each.id === one[1]);
  if (!order) {
    return { refused: { status: 404, code: 'not_found', message: 'Not found' } };
  }
  const action = one[2] ?? null;
  const now = new Date().toISOString();
  if (method === 'GET' && action === null) {
    const view = detail(order, language, customerOf(order.id));
    order.limitShown = false;
    return { data: view };
  }
  if (method === 'GET' && action === 'serials') {
    const gone =
      order.status !== 'pending' && order.status !== 'confirmed' && order.status !== 'hold';
    return {
      data: {
        items: order.items.flatMap((item, index) =>
          item.serials
            ? [
                {
                  lineId: `${order.id}-line-${String(index)}`,
                  variantId: `v-${String(index)}`,
                  productName: say(item.name, language) ?? '',
                  quantity: `${String(item.quantity)}.000`,
                  serialFormat: 'imei',
                  inStock: gone ? [] : item.serials.inStock,
                  sent: gone ? item.serials.sent : [],
                },
              ]
            : [],
        ),
      },
    };
  }
  if (method === 'PATCH' && action === null) {
    // ORD-11, D6-7: booked, its stock has left, so only the customer's details and the note change, and the courier keeps
    // what it was sent.
    // A parcel's state left out of a fixture is booked, as its view says.
    const booked =
      order.status === 'processing' &&
      order.parcel !== undefined &&
      order.parcel !== null &&
      (order.parcel.state ?? 'booked') === 'booked';
    const moving = ['items', 'discount', 'deliveryCharge', 'locationId', 'fulfilmentType'];
    if (booked && moving.some((key) => body !== null && key in body)) {
      return {
        refused: {
          status: 409,
          code: 'conflict',
          message:
            'This order’s stock left with its booking, so its items and totals can’t change. Cancel it and enter a new order instead.',
        },
      };
    }
    editedOrder(order, body ?? {});
    return {
      data: { ...detail(order, language, customerOf(order.id)), courierRecordUnchanged: booked },
    };
  }
  if (method === 'DELETE' && action === null) {
    fixture.orders = fixture.orders.filter((each) => each.id !== order.id);
    return { data: { ok: true } };
  }
  if (method !== 'POST') return undefined;
  if (action === 'calls') {
    const outcome = String(body?.outcome) as OrderCallFixture['outcome'];
    const note = typeof body?.note === 'string' ? body.note : null;
    order.calls.push({
      outcome,
      at: now,
      note: note === null ? null : [note, note],
      callBackAt: typeof body?.callBackAt === 'string' ? body.callBackAt : null,
    });
    if (outcome === 'confirmed') order.status = 'confirmed';
    if (outcome === 'no_answer' && order.status === 'hold') order.status = 'pending';
    if (outcome === 'call_back_later') {
      order.status = 'hold';
      order.holdUntil = String(body?.callBackAt);
    }
    if (outcome === 'cancelled') {
      order.status = 'cancelled';
      order.cancelReason = String(body?.reason);
      order.cancelNote = note;
    }
    return { data: detail(order, language, customerOf(order.id)) };
  }
  if (action === 'cancel') {
    // CRR-28: a booked order's parcel is called off with it; one the courier can't be asked about is confirmed from its panel.
    const parcel = order.parcel;
    if (order.status === 'processing' && parcel?.state === 'booked') {
      const asked = ADAPTERS.find((each) => each.key === parcel.courierKey)?.canCancel ?? false;
      if (!asked && body?.courierCancelled !== true) {
        return {
          refused: {
            status: 409,
            code: 'conflict',
            message:
              'Cancel this parcel in the courier’s panel first, then confirm here that you did.',
            details: { courierKey: parcel.courierKey },
          },
        };
      }
      parcel.state = 'cancelled';
    }
    order.status = 'cancelled';
    order.cancelReason = String(body?.reason);
    order.cancelNote = typeof body?.note === 'string' ? body.note : null;
    return { data: detail(order, language, customerOf(order.id)) };
  }
  if (action === 'override') {
    order.holdUntil = null;
    order.status = order.calls.some((call) => call.outcome === 'confirmed')
      ? 'confirmed'
      : 'pending';
    return { data: detail(order, language, customerOf(order.id)) };
  }
  if (action === 'deliver') {
    order.collected = totalOf(order) - paidOf(order);
    order.status = 'delivered';
    return { data: detail(order, language, customerOf(order.id)) };
  }
  // Each serial-numbered item's picks, sent with it (INV-14); refused when one is short.
  const sendSerials = (): boolean => {
    const named = (body?.serials ?? []) as { lineId: string; serials: string[] }[];
    for (const [index, item] of order.items.entries()) {
      if (!item.serials) continue;
      const picks = named.find((each) => each.lineId === `${order.id}-line-${String(index)}`);
      if ((picks?.serials.length ?? 0) !== item.quantity) return false;
    }
    for (const [index, item] of order.items.entries()) {
      if (!item.serials) continue;
      const picks =
        named.find((each) => each.lineId === `${order.id}-line-${String(index)}`)?.serials ?? [];
      item.serials = {
        inStock: item.serials.inStock.filter((each) => !picks.includes(each)),
        sent: [...item.serials.sent, ...picks],
      };
    }
    return true;
  };
  const shortOfSerials = {
    refused: { status: 409, code: 'conflict', message: 'Each unit needs its serial.' },
  };
  if (action === 'book') {
    const key = (
      typeof body?.courierKey === 'string' ? body.courierKey : 'steadfast'
    ) as CourierKey;
    const courier = COURIER_NAMES[key];
    switch (order.bookAnswer) {
      case 'refused':
        return {
          refused: {
            status: 409,
            code: 'conflict',
            message: `${courier} refused this, and the order is unchanged.`,
            details: {
              courierKey: key,
              courierMessage: 'The recipient phone must be a valid 11-digit number.',
            },
          },
        };
      case 'refused-none':
        return {
          refused: {
            status: 409,
            code: 'conflict',
            message: `${courier} refused this, and the order is unchanged.`,
            details: { courierKey: key, courierMessage: null },
          },
        };
      case 'down':
        return {
          refused: {
            status: 503,
            code: 'service_unavailable',
            message: `${courier} isn’t answering right now.`,
            details: { courierKey: key },
          },
        };
      case 'lost':
        order.parcel = {
          courierKey: key,
          state: 'unknown',
          cod: totalOf(order) - paidOf(order),
          settled: false,
        };
        return {
          refused: {
            status: 503,
            code: 'service_unavailable',
            message: `${courier} didn’t answer in time.`,
            details: { courierKey: key, parcelState: 'unknown' },
          },
        };
      case 'balance':
        return {
          refused: { status: 429, code: 'quota_exceeded', message: 'Insufficient balance.' },
        };
      default:
        break;
    }
    if (!sendSerials()) return shortOfSerials;
    order.parcel = {
      courierKey: key,
      state: 'booked',
      reading: 'booked',
      courierStatus: 'in_review',
      consignmentId: key === 'pathao' ? 'DS0511P1' : '1424107',
      trackingCode: key === 'pathao' ? 'DS0511P1' : '15BAEB8A',
      cod: totalOf(order) - paidOf(order),
      deliveryCharge: null,
      news: [],
    };
    order.status = 'processing';
    return { data: detail(order, language, customerOf(order.id)) };
  }
  if (action === 'hand-over') {
    if (!sendSerials()) return shortOfSerials;
    order.collected = totalOf(order) - paidOf(order);
    order.status = 'delivered';
    return { data: detail(order, language, customerOf(order.id)) };
  }
  if (action === 'ship') {
    if (!sendSerials()) return shortOfSerials;
    if (order.balanceShort) {
      return {
        refused: { status: 429, code: 'quota_exceeded', message: 'Insufficient balance.' },
      };
    }
    order.courier = {
      name: String(body?.courierName),
      code:
        typeof body?.trackingCode === 'string'
          ? body.trackingCode
          : typeof body?.trackingLink === 'string'
            ? body.trackingLink
            : '',
      at: now,
    };
    order.status = 'shipped';
    order.limitShown = Boolean(order.limitOnShip);
    const view = detail(order, language, customerOf(order.id));
    order.limitShown = false;
    return { data: view };
  }
  if (action === 'returns') {
    const items = (body?.items ?? []) as {
      lineId: string;
      sellable: number;
      damaged: number;
      serials?: { sellable: string[]; damaged: string[] };
    }[];
    for (const back of items) {
      const index = Number(back.lineId.split('-line-')[1]);
      const item = order.items[index];
      if (!item) continue;
      item.returned = (item.returned ?? 0) + back.sellable + back.damaged;
      if (item.serials && back.serials) {
        const gone = [...back.serials.sellable, ...back.serials.damaged];
        item.serials = {
          ...item.serials,
          sent: item.serials.sent.filter((each) => !gone.includes(each)),
        };
      }
    }
    if (order.items.every((item) => (item.returned ?? 0) >= item.quantity)) {
      order.status = 'returned';
    }
    return { data: detail(order, language, customerOf(order.id)) };
  }
  if (action === 'payments') {
    const amount = Number(body?.amount);
    if (amount > totalOf(order) - paidOf(order)) {
      return { refused: { status: 409, code: 'conflict', message: 'More than is due.' } };
    }
    order.payments = [
      ...(order.payments ?? []),
      {
        method: String(body?.method),
        amount,
        ...(typeof body?.senderNumber === 'string' ? { sender: body.senderNumber } : {}),
        ...(typeof body?.transactionId === 'string' ? { trxId: body.transactionId } : {}),
        at: now,
      },
    ];
    return { data: detail(order, language, customerOf(order.id)) };
  }
  return undefined;
}
