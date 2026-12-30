import {
  COURIER_NAMES,
  MailSuppressionReason,
  MediaKind,
  NEW_ORDERS_PUSH_LINES,
  NOTICE_LINK_PREFIX,
  OrderSource,
  ParcelAttention,
  ParcelReading,
  PAYMENT_METHOD_NAMES,
  StockUnit,
  type CourierKey,
  type PaymentMethod,
} from '@lytronix/validators';
import type { Bilingual, MailWords } from '../../common/i18n/bilingual';

/** A notification's title and body, in both languages (NTF-03: fixed platform copy, the variables filled in). */
export type NotificationText = Bilingual<{ title: string; body: string }>;

/** An email's words as a notification's: its subject is the title. */
export function fromMailWords(words: MailWords): NotificationText {
  return {
    bn: { title: words.bn.subject, body: words.bn.body },
    en: { title: words.en.subject, body: words.en.body },
  };
}

/**
 * Where a notification leads in the dashboard, within the shop: the dashboard puts the shop's slug in front, and a push
 * carries it whole. The courier screens' paths are Slice 6.7's (PR #321).
 */
export const NOTIFICATION_LINKS = {
  order: (orderId: string): string => `/orders/${orderId}`,
  // C-11g: the orders waiting for confirmation (কনফার্ম বাকি), where the shop's one new-orders notice leads.
  waitingOrders: '/orders?tab=pending',
  // OB-10: the orders list showing just these orders.
  orders: (orderIds: string[]): string => `/orders?ids=${orderIds.join(',')}`,
  product: (productId: string): string => `/products/${productId}`,
  payments: '/payments',
  paymentMethods: '/settings/payment-methods',
  couriers: '/settings/couriers',
  // QUANTITY-DISCOUNT-DESIGN OD-2: an offer that started or ended on schedule.
  offer: (offerId: string): string => `/offers/${offerId}`,
  courier: (courierKey: string): string => `/settings/couriers/${courierKey}`,
  listener: '/settings/listener',
  billing: '/billing',
  invoices: '/invoices',
  addons: '/addons',
  activity: '/activity',
  usage: '/usage',
  // PF-36: the API page, with its spending and cap.
  apiKeys: '/settings/api-keys',
  balance: '/balance',
  account: '/account',
  // SHOP-LINK-CHANGE-DESIGN SLC-12, SLC-17: Settings › Shop details, where the shop's link is.
  shopDetails: '/settings/shop',
  // NTC-06 (Slice 7.4): a notice from Lytro, on the shop's board.
  notice: (noticeId: string): string => `${NOTICE_LINK_PREFIX}${noticeId}`,
} as const;

const SOURCES: Readonly<Record<OrderSource, Bilingual<string>>> = {
  [OrderSource.Storefront]: { bn: 'স্টোরফ্রন্ট', en: 'storefront' },
  [OrderSource.LandingPage]: { bn: 'ল্যান্ডিং পেজ', en: 'landing page' },
  [OrderSource.Api]: { bn: 'API', en: 'API' },
  [OrderSource.Dashboard]: { bn: 'ড্যাশবোর্ড', en: 'dashboard' },
};

/**
 * INV-25 (ORDERS-BEYOND-STOCK OB-10, the owner on #448: "স্টক এসেছে: ৩টা অর্ডার এখন শিপ করা যাবে"): stock given to
 * waiting orders -- how many can now ship, and how many got some and still wait.
 */
export function ordersFilledText(input: { given: number; covered: number }): NotificationText {
  const still = input.given - input.covered;
  if (input.covered === 0) {
    return {
      bn: {
        title: `স্টক এসেছে: ${String(input.given)}টা অর্ডারে দেওয়া হলো`,
        body: 'এগুলোর এখনো কিছু স্টক কম।',
      },
      en: {
        title: `Stock in: given to ${String(input.given)} ${input.given === 1 ? 'order' : 'orders'}`,
        body: `${input.given === 1 ? 'It still waits' : 'They still wait'} for some.`,
      },
    };
  }
  return {
    bn: {
      title: `স্টক এসেছে: ${String(input.covered)}টা অর্ডার এখন শিপ করা যাবে`,
      body:
        still > 0
          ? `কুরিয়ার বুক বা শিপ করুন। আরও ${String(still)}টা অর্ডার কিছু পেয়েছে, এখনো কম।`
          : 'কুরিয়ার বুক বা শিপ করুন।',
    },
    en: {
      title: `Stock in: ${String(input.covered)} ${input.covered === 1 ? 'order can' : 'orders can'} ship now`,
      body:
        still > 0
          ? `Book a courier or ship. ${String(still)} more got some and still wait.`
          : 'Book a courier or ship.',
    },
  };
}

/** ORD-20: an order from outside the shop. */
export function orderPlacedText(input: {
  orderNumber: string;
  customerName: string | null;
  grandTotal: string;
  source: OrderSource;
  locked?: {
    district: { bn: string; en: string } | null;
    fee: string;
    quota?: 'month' | 'trial' | null;
  } | null;
  /** INV-25 (ORDERS-BEYOND-STOCK OB-10): it arrived short of stock. */
  short?: boolean;
}): NotificationText {
  const source = SOURCES[input.source];
  const short = input.short === true;
  // PF-28: a locked order -- its amount, district and source, and what opening it costs; no name.
  if (input.locked) {
    const fee = Number(input.locked.fee).toLocaleString('en-US', { maximumFractionDigits: 2 });
    const where = input.locked.district;
    // OVER-QUOTA-ORDERS-DESIGN OQ-11: locked past the quota -- said so, with no name, phone or price.
    const quota = input.locked.quota ?? null;
    const why =
      quota === null
        ? null
        : quota === 'trial'
          ? { bn: 'লক করা, ট্রায়ালের অর্ডার শেষ', en: "Locked, the trial's orders are used up" }
          : { bn: 'লক করা, এই মাসের কোটা শেষ', en: "Locked, this month's quota is used up" };
    return {
      bn: {
        title: `নতুন অর্ডার ${input.orderNumber}`,
        body: [
          `৳${input.grandTotal}`,
          where?.bn,
          source.bn,
          why ? why.bn : `খুলতে ৳${fee}`,
          short ? 'স্টক কম' : null,
        ]
          .filter(Boolean)
          .join(' · '),
      },
      en: {
        title: `New order ${input.orderNumber}`,
        body: [
          `${input.grandTotal} TK`,
          where?.en,
          source.en,
          why ? why.en : `${fee} TK to open`,
          short ? 'Short of stock' : null,
        ]
          .filter(Boolean)
          .join(' · '),
      },
    };
  }
  return {
    bn: {
      title: `নতুন অর্ডার ${input.orderNumber}`,
      body: `${input.customerName ?? 'একজন কাস্টমার'} · ৳${input.grandTotal} · ${source.bn}${short ? ' · স্টক কম' : ''}`,
    },
    en: {
      title: `New order ${input.orderNumber}`,
      body: `${input.customerName ?? 'A customer'} · ${input.grandTotal} TK · ${source.en}${short ? ' · Short of stock' : ''}`,
    },
  };
}

/** An amount in taka as the app shows it: grouped, no needless decimals ("1,570"). */
export function takaText(amount: string): string {
  return Number(amount).toLocaleString('en-US', { maximumFractionDigits: 2 });
}

/** C-11g: an order still waiting for confirmation, as the shop's one new-orders notice names it. */
export interface NewOrderLine {
  orderNumber: string;
  customerName: string | null;
  grandTotal: string;
  /** Its first item's name, as the order kept it; null for none. */
  firstItem: string | null;
  /** PF-28: a locked order names no one, so its line names its number instead. */
  locked: boolean;
}

/**
 * C-11g (the owner, 2026-12-13): the shop's one notice for its new orders while the seller app is closed, replaced as
 * each arrives. Its title counts the orders still waiting for confirmation; its body names the newest first, a line each
 * ("name · ৳amount · item"), at most NEW_ORDERS_PUSH_LINES, then how many more. One order keeps orderPlacedText's words.
 */
export function newOrdersText(input: {
  total: number;
  newest: readonly NewOrderLine[];
}): NotificationText {
  const shown = input.newest.slice(0, NEW_ORDERS_PUSH_LINES);
  const more = Math.max(0, input.total - shown.length);
  const lines = (language: 'bn' | 'en'): string[] =>
    shown.map((order) => {
      const bn = language === 'bn';
      const who = order.locked
        ? `${bn ? 'অর্ডার' : 'Order'} ${order.orderNumber}`
        : (order.customerName ?? (bn ? 'একজন কাস্টমার' : 'A customer'));
      const amount = bn ? `৳${takaText(order.grandTotal)}` : `${takaText(order.grandTotal)} TK`;
      return [who, amount, order.firstItem].filter(Boolean).join(' · ');
    });
  return {
    bn: {
      title: `${String(input.total)}টা নতুন অর্ডার`,
      body: [...lines('bn'), ...(more > 0 ? [`আরও ${String(more)}টা`] : [])].join('\n'),
    },
    en: {
      title: `${String(input.total)} new orders`,
      body: [...lines('en'), ...(more > 0 ? [`${String(more)} more`] : [])].join('\n'),
    },
  };
}

/** VER-01: a payment staff check by hand. */
export function paymentToVerifyText(input: {
  orderNumber: string;
  method: PaymentMethod;
  amount: string;
  transactionId: string;
}): NotificationText {
  const method = PAYMENT_METHOD_NAMES[input.method];
  return {
    bn: {
      title: `পেমেন্ট ভেরিফাই করুন: অর্ডার ${input.orderNumber}`,
      body: `${method.bn}-এ ৳${input.amount}, TrxID ${input.transactionId}। মিলিয়ে দেখে অ্যাপ্রুভ করুন।`,
    },
    en: {
      title: `Payment to verify: order ${input.orderNumber}`,
      body: `${input.amount} TK by ${method.en}, TrxID ${input.transactionId}. Check it and approve.`,
    },
  };
}

/** VER-01, D5-4: a payment verified by itself, by the listener or the gateway. */
export function paymentVerifiedText(input: {
  orderNumber: string;
  amount: string;
  transactionId: string;
}): NotificationText {
  return {
    bn: {
      title: `পেমেন্ট ভেরিফাই হয়েছে: অর্ডার ${input.orderNumber}`,
      body: `৳${input.amount} পাওয়া গেছে, TrxID ${input.transactionId}।`,
    },
    en: {
      title: `Payment verified: order ${input.orderNumber}`,
      body: `${input.amount} TK received, TrxID ${input.transactionId}.`,
    },
  };
}

/** PAY-14: money arrived for an order that is closed, to be refunded. */
export function moneyForClosedOrderText(input: {
  orderNumber: string;
  amount: string;
  transactionId: string;
}): NotificationText {
  return {
    bn: {
      title: `বন্ধ অর্ডারে টাকা এসেছে: ${input.orderNumber}`,
      body:
        `অর্ডার ${input.orderNumber} বন্ধ, তবু ৳${input.amount} এসেছে (TrxID ${input.transactionId})। ` +
        'কাস্টমারের সাথে কথা বলে রিফান্ড করুন।',
    },
    en: {
      title: `Money for a closed order: ${input.orderNumber}`,
      body:
        `Order ${input.orderNumber} is closed, but ${input.amount} TK arrived for it (TrxID ${input.transactionId}). ` +
        'Talk to the customer and refund it.',
    },
  };
}

/** WAL-24: a wallet's automated gateway stopped working. */
export function gatewayAttentionText(method: PaymentMethod): NotificationText {
  const name = PAYMENT_METHOD_NAMES[method];
  return {
    bn: {
      title: `${name.bn} গেটওয়েতে সমস্যা`,
      body: `${name.bn}-এর অটোমেটেড পেমেন্ট কাজ করছে না। পেমেন্ট মেথড সেটিংস চেক করুন।`,
    },
    en: {
      title: `The ${name.en} gateway needs attention`,
      body: `Automated ${name.en} payments aren't working. Check the payment method's settings.`,
    },
  };
}

const ATTENTION: Readonly<Record<ParcelAttention, Bilingual<string>>> = {
  [ParcelAttention.CashDiffers]: {
    bn: 'কুরিয়ার যে টাকা কালেক্ট করেছে বলছে, তা COD-এর সাথে মিলছে না',
    en: 'the cash the courier reports differs from the COD',
  },
  [ParcelAttention.CodChanged]: {
    bn: 'কুরিয়ার COD-এর টাকা বদলেছে',
    en: 'the courier changed the COD amount',
  },
  [ParcelAttention.ReportAfterDelivered]: {
    bn: 'ডেলিভারির পরে কুরিয়ার নতুন খবর দিয়েছে',
    en: 'the courier sent news after it was delivered',
  },
  [ParcelAttention.DeliveredAfterCancel]: {
    bn: 'ক্যানসেল করার পরে কুরিয়ার ডেলিভারি হয়েছে বলছে',
    en: 'the courier says it was delivered after it was cancelled',
  },
};

/** CRR-13: a parcel the courier's news makes staff look at. */
export function parcelAttentionText(input: {
  orderNumber: string;
  courierKey: CourierKey;
  why: ParcelAttention;
}): NotificationText {
  const courier = COURIER_NAMES[input.courierKey];
  const why = ATTENTION[input.why];
  return {
    bn: { title: `পার্সেল চেক করুন: অর্ডার ${input.orderNumber}`, body: `${courier}: ${why.bn}।` },
    en: { title: `Check the parcel: order ${input.orderNumber}`, body: `${courier}: ${why.en}.` },
  };
}

const READINGS: Readonly<Record<ParcelReading, Bilingual<string>>> = {
  [ParcelReading.Booked]: { bn: 'বুক হয়েছে', en: 'booked' },
  [ParcelReading.WithCourier]: { bn: 'কুরিয়ারের কাছে', en: 'with the courier' },
  [ParcelReading.Unconfirmed]: { bn: 'ডেলিভারি নিশ্চিত নয়', en: 'not confirmed yet' },
  [ParcelReading.Hold]: { bn: 'হোল্ডে আছে', en: 'on hold' },
  [ParcelReading.Delivered]: { bn: 'ডেলিভারি হয়েছে', en: 'delivered' },
  [ParcelReading.PartlyDelivered]: { bn: 'আংশিক ডেলিভারি হয়েছে', en: 'partly delivered' },
  [ParcelReading.Returning]: { bn: 'ফেরত আসছে', en: 'on its way back' },
  [ParcelReading.Problem]: { bn: 'সমস্যা হয়েছে', en: 'has a problem' },
};

/** CRR-12: the courier's news moved a parcel. */
export function parcelMovedText(input: {
  orderNumber: string;
  courierKey: CourierKey;
  reading: ParcelReading;
}): NotificationText {
  const courier = COURIER_NAMES[input.courierKey];
  const reading = READINGS[input.reading];
  return {
    bn: { title: `অর্ডার ${input.orderNumber}: ${reading.bn}`, body: `${courier} থেকে খবর।` },
    en: { title: `Order ${input.orderNumber}: ${reading.en}`, body: `News from ${courier}.` },
  };
}

/** CRR-15, CRR-27: a courier connection that needs the owner. */
export function courierConnectionText(
  courierKey: CourierKey,
  trouble: 'login_refused' | 'paste_broken' | 'token_missing',
): NotificationText {
  const courier = COURIER_NAMES[courierKey];
  const bodies: Record<typeof trouble, Bilingual<string>> = {
    login_refused: {
      bn: `${courier} আপনার লগইন নিচ্ছে না। কুরিয়ার সেটিংসে কী আবার দিন।`,
      en: `${courier} refuses your login. Enter the keys again in courier settings.`,
    },
    paste_broken: {
      bn: `${courier}-এর খবর মেসেজে আসছে না। কুরিয়ার সেটিংসে মেসেজের ঠিকানা আবার পেস্ট করুন।`,
      en: `${courier}'s news isn't arriving by message. Paste the message address again in courier settings.`,
    },
    token_missing: {
      bn: `${courier}-এর মেসেজ সিগনেচার ছাড়া আসছে। কুরিয়ার সেটিংসে টোকেনটিও পেস্ট করুন।`,
      en: `${courier}'s messages arrive without a signature. Paste the token too in courier settings.`,
    },
  };
  return {
    bn: { title: `${courier} কানেকশনে সমস্যা`, body: bodies[trouble].bn },
    en: { title: `${courier} connection needs a look`, body: bodies[trouble].en },
  };
}

/** CRR-23: Lytro is retiring a courier, with the one suggested in its place and where the default moved. */
export function courierRetiringText(input: {
  courierKey: CourierKey;
  suggestedKey: CourierKey;
  defaultMovedTo: CourierKey | null;
}): NotificationText {
  const courier = COURIER_NAMES[input.courierKey];
  const suggested = COURIER_NAMES[input.suggestedKey];
  const moved = input.defaultMovedTo === null ? null : COURIER_NAMES[input.defaultMovedTo];
  return {
    bn: {
      // D8-78 (the owner, 2026-11-11, for couriers too): রিটায়ার হচ্ছে, as a retiring payment method and the courier chip say it.
      title: `${courier} রিটায়ার হচ্ছে`,
      body:
        `Lytro ${courier} রিটায়ার করছে। বুক করা পার্সেল আগের মতোই চলবে। নতুন বুকিংয়ের জন্য ${suggested} কানেক্ট করুন।` +
        (moved === null ? '' : ` আপনার ডিফল্ট কুরিয়ার এখন ${moved}।`),
    },
    en: {
      title: `${courier} is being retired`,
      body:
        `Lytro is retiring ${courier}. Parcels already booked carry on as before. Connect ${suggested} for new ` +
        `bookings.${moved === null ? '' : ` Your default courier is now ${moved}.`}`,
    },
  };
}

/** CRR-24: a retired courier is back. */
/** OD-2, OD-5: an offer started by itself at its time, and the products left out, if any. */
export function offerStartedText(name: string, leftOut: readonly string[] = []): NotificationText {
  const out = leftOut.join(', ');
  return {
    bn: {
      title: `${name} শুরু হয়েছে`,
      body:
        'সময় হওয়ায় অফারটি নিজে থেকে শুরু হয়েছে।' + (out === '' ? '' : ` বাদ পড়েছে: ${out}।`),
    },
    en: {
      title: `${name} has started`,
      body: 'The offer started by itself at its time.' + (out === '' ? '' : ` Left out: ${out}.`),
    },
  };
}

/** OD-5: an offer's time came and none of its products can take the cut, so it waits for the seller. */
export function offerNotStartedText(name: string): NotificationText {
  return {
    bn: {
      title: `${name} শুরু হয়নি`,
      body: 'অফারের কোনো প্রোডাক্টে এই ছাড় দেওয়া যায়নি। অফারটি খুলে প্রোডাক্ট বা ছাড় ঠিক করুন।',
    },
    en: {
      title: `${name} did not start`,
      body: 'None of its products can take this discount. Open the offer and change its products or the discount.',
    },
  };
}

/** OD-2: an offer ended by itself at its time; the old prices are back. */
export function offerEndedText(name: string): NotificationText {
  return {
    bn: {
      title: `${name} শেষ হয়েছে`,
      body: 'সময় হওয়ায় অফারটি নিজে থেকে শেষ হয়েছে। আগের দাম ফিরে এসেছে।',
    },
    en: {
      title: `${name} has ended`,
      body: 'The offer ended by itself at its time. The old prices are back.',
    },
  };
}

export function courierBackText(courierKey: CourierKey): NotificationText {
  const courier = COURIER_NAMES[courierKey];
  return {
    bn: {
      title: `${courier} আবার চালু`,
      body: `Lytro ${courier} আবার চালু করেছে। চাইলে আবার কানেক্ট করতে পারবেন।`,
    },
    en: {
      title: `${courier} is back`,
      body: `Lytro has brought ${courier} back. You can connect it again.`,
    },
  };
}

/**
 * WAL-18, D8-66 (Slice 8.7): Lytro is retiring a payment method type the shop set up. It keeps working until it is removed, and
 * removing it takes the shop's accounts for it, so the owner is asked to have another way to be paid ready.
 */
export function paymentMethodRetiringText(method: PaymentMethod): NotificationText {
  const name = PAYMENT_METHOD_NAMES[method];
  return {
    bn: {
      // D8-78 (the owner's word, 2026-11-10): রিটায়ার হচ্ছে, as the chip, the activity log and the switches say it.
      title: `${name.bn} রিটায়ার হচ্ছে`,
      body:
        `Lytro ${name.bn} রিটায়ার করছে। আপাতত আগের মতোই চলবে, চেকআউটেও। পরে এটি রিমুভ হলে এর অ্যাকাউন্টগুলোও চলে যাবে, ` +
        `তাই কাস্টমারদের জন্য অন্য একটি পেমেন্ট মেথড চালু রাখুন।`,
    },
    en: {
      title: `${name.en} is being retired`,
      body:
        `Lytro is retiring ${name.en}. It keeps working for now, checkout included. When it is removed, its accounts go ` +
        `with it, so keep another payment method on for your customers.`,
    },
  };
}

/** WAL-18 (Slice 8.7): a payment method type Lytro was retiring is back. */
export function paymentMethodBackText(method: PaymentMethod): NotificationText {
  const name = PAYMENT_METHOD_NAMES[method];
  return {
    bn: {
      title: `${name.bn} আবার চালু`,
      body: `Lytro ${name.bn} আবার চালু করেছে। আগের মতোই ব্যবহার করতে পারবেন।`,
    },
    en: {
      title: `${name.en} is back`,
      body: `Lytro has brought ${name.en} back. You can use it as before.`,
    },
  };
}

/**
 * UOM-01: each stock unit's name after a figure, as the dashboard names them (its `su_*` words): pieces are counted
 * ("3টি", "3"), the rest named ("3.5 কেজি", "3.5 kg"). `bnOf` is the Bangla possessive ("3টির", "3.5 কেজির"); English
 * has one and many.
 */
const STOCK_UNIT_WORDS: Record<StockUnit, { bn: string; bnOf: string; en: [string, string] }> = {
  [StockUnit.Piece]: { bn: 'টি', bnOf: 'টির', en: ['', ''] },
  [StockUnit.Kg]: { bn: ' কেজি', bnOf: ' কেজির', en: [' kg', ' kg'] },
  [StockUnit.G]: { bn: ' গ্রাম', bnOf: ' গ্রামের', en: [' g', ' g'] },
  [StockUnit.Liter]: { bn: ' লিটার', bnOf: ' লিটারের', en: [' L', ' L'] },
  [StockUnit.Ml]: { bn: ' মি.লি.', bnOf: ' মি.লি.-এর', en: [' ml', ' ml'] },
  [StockUnit.Dozen]: { bn: ' ডজন', bnOf: ' ডজনের', en: [' dozen', ' dozen'] },
  [StockUnit.Pack]: { bn: ' প্যাক', bnOf: ' প্যাকের', en: [' pack', ' packs'] },
  [StockUnit.Box]: { bn: ' বক্স', bnOf: ' বক্সের', en: [' box', ' boxes'] },
};

/** A stored quantity ("3.000", "3.500") as people write it: "3", "3.5" -- the dashboard writes it the same way. */
function figure(quantity: string): string {
  return String(Number(quantity));
}

/** A stored quantity with its unit, in each way a notice uses it. */
function amountIn(quantity: string, unit: StockUnit): { bn: string; bnOf: string; en: string } {
  const words = STOCK_UNIT_WORDS[unit];
  const shown = figure(quantity);
  return {
    bn: `${shown}${words.bn}`,
    bnOf: `${shown}${words.bnOf}`,
    en: `${shown}${Number(quantity) === 1 ? words.en[0] : words.en[1]}`,
  };
}

/** INV-08: a variant's stock fell to its threshold. */
export function lowStockText(input: {
  productName: string;
  available: string;
  threshold: string;
  unit: StockUnit;
}): NotificationText {
  const left = amountIn(input.available, input.unit);
  return {
    bn: {
      title: `স্টক কম: ${input.productName}`,
      body: `মাত্র ${left.bn} বাকি (অ্যালার্ট ${figure(input.threshold)}-এ)।`,
    },
    en: {
      title: `Low stock: ${input.productName}`,
      body: `Only ${left.en} left (alert at ${figure(input.threshold)}).`,
    },
  };
}

/** INV-13: a batch expires within 30 days. */
export function batchExpiringText(input: {
  productName: string;
  batchCode: string | null;
  quantity: string;
  unit: StockUnit;
  expiresOn: string;
}): NotificationText {
  const bnBatch = input.batchCode === null ? 'একটি ব্যাচের' : `ব্যাচ ${input.batchCode}-এর`;
  const enBatch = input.batchCode === null ? 'A batch' : `Batch ${input.batchCode}`;
  const held = amountIn(input.quantity, input.unit);
  return {
    bn: {
      title: `মেয়াদ শেষ হচ্ছে: ${input.productName}`,
      body: `${bnBatch} ${held.bnOf} মেয়াদ ${input.expiresOn}-এ শেষ হবে।`,
    },
    en: {
      title: `Expiring soon: ${input.productName}`,
      body: `${enBatch}: ${held.en} expire on ${input.expiresOn}.`,
    },
  };
}

/** INV-13: stock held for orders has expired. */
export function heldStockExpiredText(input: {
  productName: string;
  reserved: string;
  short: string;
  unit: StockUnit;
}): NotificationText {
  const reserved = amountIn(input.reserved, input.unit);
  const short = amountIn(input.short, input.unit);
  return {
    bn: {
      title: `অর্ডারে রাখা স্টকের মেয়াদ শেষ: ${input.productName}`,
      body: `অর্ডারের জন্য রাখা ${reserved.bnOf} মধ্যে ${short.bnOf} মেয়াদ শেষ হয়ে গেছে।`,
    },
    en: {
      title: `Held stock expired: ${input.productName}`,
      body: `${short.en} of the ${reserved.en} held for orders have expired.`,
    },
  };
}

/** STO-09: an upload that couldn't be used. */
export function mediaFailedText(kind: MediaKind): NotificationText {
  const video = kind === MediaKind.Video;
  return {
    bn: {
      title: 'আপলোড নেওয়া যায়নি',
      body: `একটি ${video ? 'ভিডিও' : 'ছবি'} আপলোড ব্যবহার করা যায়নি। অন্য ফাইল দিয়ে আবার ট্রাই করুন।`,
    },
    en: {
      title: 'An upload was refused',
      body: `A ${video ? 'video' : 'photo'} upload couldn't be used. Try again with another file.`,
    },
  };
}

/** LSN-12, LSN-14, LSN-21: the shop's own listener phone, revoked or sending too much. */
export function listenerPhoneText(
  name: string,
  what: 'auto_revoked' | 'revoked_by_lytro' | 'volume_flagged',
): NotificationText {
  if (what === 'auto_revoked') {
    return {
      bn: {
        title: `লিসেনার ফোন রিভোক হয়েছে: ${name}`,
        body: 'অন্য একটি অ্যাপ ইনস্টলেশন থেকে বারবার কল আসায় ফোনটি নিজে থেকে রিভোক হয়েছে। চেক করে আবার পেয়ার করুন।',
      },
      en: {
        title: `Listener phone revoked: ${name}`,
        body: 'It was revoked on its own after calls from another app installation. Check it, then pair it again.',
      },
    };
  }
  if (what === 'revoked_by_lytro') {
    return {
      bn: {
        title: `Lytro আপনার লিসেনার ফোন রিভোক করেছে: ${name}`,
        body: 'কারণ জানতে Lytro সাপোর্টের সাথে যোগাযোগ করুন।',
      },
      en: {
        title: `Lytro revoked your listener phone: ${name}`,
        body: 'Contact Lytro support to find out why.',
      },
    };
  }
  return {
    bn: {
      title: `লিসেনার ফোন অনেক বেশি পাঠাচ্ছে: ${name}`,
      body: 'ফোনটি থেকে স্বাভাবিকের চেয়ে অনেক বেশি ওয়ালেট মেসেজ আসছে। ফোনটি চেক করুন।',
    },
    en: {
      title: `Listener phone sending too much: ${name}`,
      body: 'More wallet messages are arriving from it than a phone should send. Check the phone.',
    },
  };
}

/** NTF-06, D7-38: Lytro stopped emailing the owner's address. */
export function emailBouncedText(email: string, reason: MailSuppressionReason): NotificationText {
  const complained = reason === MailSuppressionReason.Complained;
  return {
    bn: {
      title: 'আপনার ইমেইলে মেইল পৌঁছাচ্ছে না',
      body: complained
        ? `${email}-এ Lytro-এর ইমেইল স্প্যাম হিসেবে মার্ক করা হয়েছে, তাই Lytro এখন আর ইমেইল পাঠাচ্ছে না। অ্যাকাউন্ট থেকে ইমেইল ঠিক করুন।`
        : `${email}-এ পাঠানো ইমেইল ফেরত আসছে, তাই Lytro এখন আর এই ঠিকানায় ইমেইল পাঠাচ্ছে না। অ্যাকাউন্ট থেকে ইমেইল ঠিক করুন।`,
    },
    en: {
      title: "Email to you isn't arriving",
      body: complained
        ? `Lytro's email to ${email} was marked as spam, so Lytro has stopped emailing it. Fix your email in your account.`
        : `Email sent to ${email} is bouncing, so Lytro has stopped emailing it. Fix your email in your account.`,
    },
  };
}

/** NTF-02: the test a person sends themselves. */
export const PUSH_TEST_TEXT: NotificationText = {
  bn: { title: 'Lytro পুশ টেস্ট', body: 'এই ডিভাইসে নোটিফিকেশন আসছে।' },
  en: { title: 'Lytro push test', body: 'Notifications reach this device.' },
};
