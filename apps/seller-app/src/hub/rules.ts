import { QuantityRuleKind, type OrderQuantityRule } from '@lytronix/validators';
import type { LineInput } from './hub-api';
import type {
  AddressRead,
  CourierAreaChoice,
  DraftLine,
  HomeView,
  Order,
  OrderItem,
  OrderPayment,
  OrderSerialItem,
  OrderStatus,
  OrderSummary,
  PaymentMethod,
  Permission,
  PickerAsked,
  PickerModifierGroup,
  PickerProduct,
  ReturnedItem,
  SentSerials,
  Viewer,
} from './model';
import { creditsText as takaAsCredits } from '@lytronix/validators/common';
import { currentLanguage } from '../i18n';
import { LIVE_PARCEL_STATES } from './model';
import { hw, type HubWordKey } from './words';

/** Bangladesh keeps one clock all year: UTC+6, no summer time. */
const DHAKA_MS = 6 * 60 * 60 * 1000;
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** STF-11: the owner holds every permission; staff hold what their roles give. */
export function allows(viewer: Viewer, permission: Permission): boolean {
  // C-89: read-only until a plan is taken; paying Lytro, the credits and the notices still work.
  if (viewer.readOnly === true && FROZEN.includes(permission)) return false;
  return viewer.isOwner || viewer.permissions.includes(permission);
}

/** What a read-only shop can't do (the server refuses every such write with ShopUnavailable). */
const FROZEN: readonly Permission[] = ['orders:manage', 'orders:delete', 'inventory:manage'];

/** ৳ and the amount with Latin digits and commas, the paisa only when there are some (the sketch's ৳1,970). */
export function taka(amount: string | number): string {
  const value = typeof amount === 'number' ? amount : Number(amount);
  if (!Number.isFinite(value)) return '৳0';
  const whole = Math.abs(value % 1) < 0.005;
  const text = Math.abs(value).toLocaleString('en-US', {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  });
  return `${value < 0 ? '-' : ''}৳${text}`;
}

/** A count from the server's decimal text ("2.000" → 2). */
export function count(text: string): number {
  const value = Number(text);
  return Number.isFinite(value) ? value : 0;
}

/** The calendar day and clock in Dhaka. */
export function dhaka(at: Date): { y: number; m: number; d: number; hh: number; mm: number } {
  const shifted = new Date(at.getTime() + DHAKA_MS);
  return {
    y: shifted.getUTCFullYear(),
    m: shifted.getUTCMonth() + 1,
    d: shifted.getUTCDate(),
    hh: shifted.getUTCHours(),
    mm: shifted.getUTCMinutes(),
  };
}

/** A Dhaka day's start, as a moment. */
function dayStart(at: Date): number {
  const { y, m, d } = dhaka(at);
  return Date.UTC(y, m - 1, d) - DHAKA_MS;
}

/** YYYY-MM-DD in Dhaka (the list's dateFrom and dateTo). */
export function isoDay(at: Date): string {
  const { y, m, d } = dhaka(at);
  return `${String(y)}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** HH:MM in Dhaka, as the sketch writes times (10:40). */
export function clock(iso: string): string {
  const { hh, mm } = dhaka(new Date(iso));
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

/** আজ, গতকাল, or the date (8/12) for a moment. */
export function dayWord(iso: string, now: Date): string {
  const at = new Date(iso);
  const today = dayStart(now);
  const start = dayStart(at);
  if (start === today) return hw('today');
  if (start === today - DAY) return hw('yesterday');
  const { d, m } = dhaka(at);
  return `${String(d)}/${String(m)}`;
}

/** How long ago, as the list's rows say it: এইমাত্র, 2 মিনিট, 1 ঘণ্টা, গতকাল, or the date. */
export function ago(iso: string, now: Date): string {
  const passed = now.getTime() - new Date(iso).getTime();
  if (passed < MINUTE) return hw('justNow');
  if (passed < HOUR) return hw('agoMin', { n: Math.floor(passed / MINUTE) });
  if (dayStart(new Date(iso)) === dayStart(now))
    return hw('agoHour', { n: Math.floor(passed / HOUR) });
  return dayWord(iso, now);
}

/** The status chip's colours, by the sketch's `.st-*` classes. */
export type Tone = 'p' | 'c' | 's' | 'd' | 'x' | 'h';

export function toneOf(status: OrderStatus): Tone {
  switch (status) {
    case 'pending':
    case 'unverified':
    case 'in_review':
      return 'p';
    case 'confirmed':
    case 'processing':
      return 'c';
    case 'shipped':
      return 's';
    case 'delivered':
    case 'partial_delivered':
    case 'completed':
      return 'd';
    case 'hold':
      return 'h';
    case 'cancelled':
    case 'refunded':
    case 'returned':
      return 'x';
  }
}

/** A list row's items: the first one's name and how many more ("চিকনকারি কুর্তি +1"), or the count from an older server. */
export function itemsLine(order: { items: number; firstItem?: string | null }): string {
  if (!order.firstItem) return hw('itemsN', { n: order.items });
  return order.items > 1 ? `${order.firstItem} +${String(order.items - 1)}` : order.firstItem;
}

/** A line's details: "সাইজ M · ডিজাইন সাদা · × 1", as C-15 writes them. */
export function lineDetail(item: OrderItem, withAddOns = true): string {
  const parts = item.attributes
    .filter((attribute) => attribute.variantDefining || attribute.design === true)
    .map((attribute) => `${attribute.name} ${attribute.value}`.trim());
  if (withAddOns) parts.push(...item.modifiers.map((modifier) => modifier.optionName));
  parts.push(`× ${String(count(item.quantity))}`);
  return parts.join(' · ');
}

/** INV-25: how many of a line the order still waits for, and what is on hand for it. */
export function shortOf(
  item: OrderItem,
): { short: number; ordered: number; inStock: number } | null {
  const short = count(item.short);
  if (short <= 0) return null;
  const ordered = count(item.quantity);
  return { short, ordered, inStock: Math.max(0, ordered - short) };
}

/** The first line the order waits for, named with its variant ("পোলো শার্ট (লাল, L)"). */
export function shortName(item: OrderItem): string {
  const values = item.attributes
    .filter((attribute) => attribute.variantDefining || attribute.design === true)
    .map((attribute) => attribute.value);
  return values.length > 0 ? `${item.productName} (${values.join(', ')})` : item.productName;
}

/** C-14's four steps: confirm, book, ship, deliver; the index of the one to do next. */
export function stepOf(order: Order): number {
  if (order.status === 'delivered' || order.status === 'completed') return 4;
  if (order.status === 'shipped' || order.status === 'partial_delivered') return 3;
  if (order.parcel !== null && LIVE_PARCEL_STATES.includes(order.parcel.state)) return 2;
  if (order.status === 'confirmed' || order.status === 'processing') return 1;
  return 0;
}

/**
 * What can be done to an order now (the dashboard's `choicesOf`, apps/dashboard/src/views/orders/order-choices.ts):
 * one next step, the rest in ⋮. Pay-as-you-go's locked orders are retired with the Basic plan (#479).
 */
export function choicesOf(order: Order, viewer: Viewer) {
  const manage = allows(viewer, 'orders:manage');
  const pay = allows(viewer, 'payments:manage');
  const counter = order.fulfilmentType !== 'delivery';
  const open = order.status !== 'cancelled' && order.fulfillmentStatus === 'unfulfilled';
  const parcel = order.parcel;
  // CRR-08: a booking out with its courier, booked or lost, stands for the order.
  const live = parcel !== null && LIVE_PARCEL_STATES.includes(parcel.state);
  const booked =
    order.fulfillmentStatus === 'processing' &&
    order.status !== 'cancelled' &&
    parcel?.state === 'booked';
  const editsBooked = booked && parcel.settled;
  const locked = order.access === 'locked';
  const unconfirmed = locked || order.access === 'phone';
  const livePaid = order.payments.some((payment) => payment.voided === null);
  const toReturn = order.items.some((item) => count(item.quantity) > count(item.returnedQuantity));
  // Slice 6.7: the courier says it is coming back, or delivered part of it.
  const coming = parcel?.reading === 'returning' || parcel?.reading === 'partly_delivered';
  const due = count(order.due) > 0;
  return {
    locked,
    manage,
    call: manage && open && !counter && order.customerPhone !== null && !locked,
    confirm:
      manage &&
      open &&
      !counter &&
      !locked &&
      (order.status === 'pending' || order.status === 'hold' || order.status === 'unverified'),
    hold: manage && open && !counter && order.status !== 'hold',
    release: manage && order.status === 'hold',
    cancel: manage && (open || booked),
    edit: manage && !unconfirmed && ((open && !live) || editsBooked),
    editsBooked,
    booked,
    /** The web's `ship`: booked with a courier, or Mark shipped by hand when none is connected. */
    book:
      manage &&
      open &&
      !counter &&
      !locked &&
      (order.status === 'confirmed' || order.access === 'phone') &&
      !live,
    handOver: manage && open && counter,
    // Phase 6 (C-46): only the booking, the order kept to book again or ship by hand.
    cancelBooking: manage && booked && parcel.settled,
    // D6-11 (C-49, C-50): a lost answer, settled from the courier's panel.
    settle: manage && parcel?.state === 'unknown',
    // A parcel the courier took whose stock couldn't be taken then: Try again.
    retry: manage && parcel?.state === 'booked' && !parcel.settled && parcel.settleProblem !== null,
    // ORD-12 (C-66): a mistake before it ships or is paid.
    delete: allows(viewer, 'orders:delete') && open && !livePaid,
    // ORD-42 (C-58).
    deliver: manage && order.status === 'shipped',
    // ORD-10 (C-60): once delivered while a unit is still out, or once its courier says it is coming back.
    returnItems:
      manage &&
      toReturn &&
      (order.status === 'delivered' ||
        order.status === 'partial_delivered' ||
        (order.status === 'shipped' && coming)),
    coming,
    // ORD-15 (C-61): a payment by hand, while something is due.
    recordPayment: pay && order.status !== 'cancelled' && due,
    // PAY-24 (C-62): a link the customer pays through, while something is due; at the counter they're standing there.
    paymentLink: manage && order.status !== 'cancelled' && due && !counter,
    // OB-12 (C-22): stock added from the order itself.
    addStock: allows(viewer, 'inventory:manage'),
    // ORD-19 amended (C-16, C-23): every order prints its label, for anyone who may see it -- once its address shows
    // (PF-29), as the web's `print`.
    print: !unconfirmed,
  };
}

export type OrderChoices = ReturnType<typeof choicesOf>;

/** The four call-later times C-33 offers: in an hour, today at 6 pm (while it's ahead), tomorrow at 10 am. */
export function laterTimes(now: Date): { key: HubWordKey; at: string }[] {
  const today = dayStart(now);
  const evening = today + 18 * HOUR;
  const morning = today + DAY + 10 * HOUR;
  const times: { key: HubWordKey; at: string }[] = [
    { key: 'laterHour', at: new Date(now.getTime() + HOUR).toISOString() },
  ];
  if (evening > now.getTime() + 5 * MINUTE)
    times.push({ key: 'laterEvening', at: new Date(evening).toISOString() });
  times.push({ key: 'laterMorning', at: new Date(morning).toISOString() });
  return times;
}

/** A chosen day (0 today, 1 tomorrow, 2 the day after) at a Dhaka hour, as a moment. */
export function laterAt(now: Date, day: number, hour: number): string {
  return new Date(dayStart(now) + day * DAY + hour * HOUR).toISOString();
}

/** Bangla digits read as Latin ones (a message typed in Bangla). */
export function latinDigits(text: string): string {
  return text.replace(/[০-৯]/g, (digit) => String(digit.charCodeAt(0) - 0x09e6));
}

/**
 * Every Bangladeshi mobile number in a message, each once, as 01XXXXXXXXX (SH-05): with +88 or 88 before it, Bangla
 * digits, spaces or dashes between the digits.
 */
export function phonesIn(text: string): string[] {
  const plain = latinDigits(text);
  const found: string[] = [];
  for (const match of plain.matchAll(/(?:\+?88[\s-]?)?0\s?1[3-9](?:[\s-]?\d){8}/g)) {
    const digits = match[0].replace(/\D/g, '');
    const local = digits.startsWith('88') ? digits.slice(2) : digits;
    if (local.length === 11 && !found.includes(local)) found.push(local);
  }
  return found;
}

/** A phone as the server keeps it (01XXXXXXXXX), or null while it isn't a whole Bangladeshi mobile number. */
export function localPhone(typed: string): string | null {
  const digits = latinDigits(typed).replace(/\D/g, '');
  const local = digits.startsWith('880') ? digits.slice(2) : digits;
  return /^01[3-9]\d{8}$/.test(local) ? local : null;
}

/** SH-11: a new paste or share joins the message box, each part kept; the same text twice is kept once. */
export function appendMessage(parts: readonly string[], text: string): string[] {
  const added = text.trim();
  if (added === '' || parts.includes(added)) return [...parts];
  return [...parts, added];
}

/** The whole box, as it is read (one message after another). */
export function messageText(parts: readonly string[]): string {
  return parts.join('\n');
}

/** ORD-34: how many of the six fields a read filled, found or to check. */
export function filledOf(read: AddressRead): number {
  return Object.values(read.fields).filter((state) => state !== 'missing').length;
}

/** The dashboard's own link for a page, inside the app's web view. */
export function shopPath(slug: string, rest: string): string {
  return `/${slug}${rest}`;
}

/** wa.me's link to a Bangladeshi number, with a message written in. */
export function whatsappLink(phone: string, text: string): string {
  const digits = latinDigits(phone).replace(/\D/g, '');
  const international = digits.startsWith('880') ? digits : `88${digits}`;
  return `https://wa.me/${international}?text=${encodeURIComponent(text)}`;
}

/** Where a Home job goes: an Orders tab, the incomplete orders, or a dashboard page in the app. */
export type JobTarget =
  | { kind: 'orders'; tab: 'pending' | 'hold' | 'confirmed' }
  | { kind: 'incomplete' }
  | { kind: 'web'; path: string };

export interface Job {
  key: string;
  tone: 'red' | 'marigold' | 'teal';
  icon: string;
  text: string;
  count: number | null;
  to: JobTarget;
}

const ENDING_SOON_DAYS = 7;

/** Days from now until a moment, rounded up; null without one. */
function daysUntil(iso: string | null, now: Date): number | null {
  if (iso === null) return null;
  return Math.ceil((new Date(iso).getTime() - now.getTime()) / DAY);
}

/**
 * Home's queue, in the dashboard's order (apps/dashboard/src/views/home/jobs.ts, with #477's incomplete orders under
 * the orders to confirm). The four that count the day's work are also C-11's tiles.
 */
export function jobsOf(
  home: HomeView,
  viewer: Viewer,
  tenant: { state: string; periodEnd: string | null },
  now: Date,
): Job[] {
  const jobs: Job[] = [];
  const push = (job: Job): void => {
    jobs.push(job);
  };
  const short = home.stock?.short ?? 0;
  if (short > 0)
    push({
      key: 'short',
      tone: 'red',
      icon: 'warning',
      text: hw('jobShort', { count: short }),
      count: short,
      to: { kind: 'web', path: '/stock' },
    });
  const toVerify = home.paymentsToVerify ?? 0;
  if (toVerify > 0)
    push({
      key: 'toVerify',
      tone: 'marigold',
      icon: 'payments',
      text: hw('tileVerify'),
      count: toVerify,
      to: { kind: 'web', path: '/payments' },
    });
  const orders = home.orders;
  if (orders && orders.toConfirm > 0)
    push({
      key: 'toConfirm',
      tone: 'teal',
      icon: 'check',
      text: hw('tileConfirm'),
      count: orders.toConfirm,
      to: { kind: 'orders', tab: 'pending' },
    });
  const incomplete = home.incompleteOrders ?? 0;
  if (incomplete > 0)
    push({
      key: 'incomplete',
      tone: 'marigold',
      icon: 'call',
      text: hw('jobIncomplete', { count: incomplete }),
      count: incomplete,
      to: { kind: 'incomplete' },
    });
  if (orders && orders.callsDue > 0)
    push({
      key: 'callsDue',
      tone: 'marigold',
      icon: 'call',
      text: hw('tileCalls'),
      count: orders.callsDue,
      to: { kind: 'orders', tab: 'hold' },
    });
  if (orders && orders.toShip > 0)
    push({
      key: 'toShip',
      tone: 'teal',
      icon: 'local-shipping',
      text: hw('tileShip'),
      count: orders.toShip,
      to: { kind: 'orders', tab: 'confirmed' },
    });
  const stuck = home.paymentNeedingYou;
  if (stuck) {
    const amount = taka(stuck.amount);
    const key: HubWordKey =
      stuck.state !== 'rejected'
        ? 'jobPayExpired'
        : stuck.trusted !== true
          ? 'jobPayRejected'
          : stuck.kind === 'addon'
            ? 'jobPayTrustedAddonBack'
            : 'jobPayTrustedBack';
    push({
      key: 'paymentNeedingYou',
      tone: 'red',
      icon: 'payments',
      text: hw(key, { amount }),
      count: null,
      // As the web: the payment itself, where its note is (PR F draws it natively).
      to: { kind: 'web', path: `/billing/${stuck.id}` },
    });
  }
  const stock = home.stock;
  if (stock && stock.low + stock.out > 0) {
    const n = stock.low + stock.out;
    push({
      key: 'low',
      tone: 'red',
      icon: 'inventory-2',
      text: hw('jobLow', { count: n }),
      count: n,
      to: { kind: 'web', path: '/stock' },
    });
  }
  if (stock && stock.expiringBatches > 0)
    push({
      key: 'expiring',
      tone: 'marigold',
      icon: 'schedule',
      text: hw('jobExpiring', { count: stock.expiringBatches }),
      count: stock.expiringBatches,
      // PR D: the expiring batches' own native page (E-22).
      to: { kind: 'web', path: '/stock/expiring' },
    });
  if (home.topUpsBeingChecked && home.topUpsBeingChecked.count > 0)
    push({
      key: 'topup',
      tone: 'marigold',
      icon: 'payments',
      text: hw('jobTopup', { amount: taka(home.topUpsBeingChecked.amount) }),
      count: null,
      to: { kind: 'web', path: '/balance' },
    });
  if (home.paymentsBeingChecked && home.paymentsBeingChecked.count > 0)
    push({
      key: 'payment',
      tone: 'marigold',
      icon: 'payments',
      text: hw('jobPlanPay'),
      count: null,
      to: { kind: 'web', path: '/plan' },
    });
  if (home.balance?.low)
    push({
      key: 'balance',
      tone: 'red',
      icon: 'payments',
      // PREPAID-PLAN CR-3: what is left, in credits, as the web words it since #479.
      text: hw('jobBalance', { amount: takaAsCredits(home.balance.amount, currentLanguage()) }),
      count: null,
      to: { kind: 'web', path: '/balance' },
    });
  const left = daysUntil(tenant.periodEnd, now);
  const running = tenant.state === 'trial' || tenant.state === 'active';
  if (
    running &&
    allows(viewer, 'payments:read') &&
    left !== null &&
    left > 0 &&
    left <= ENDING_SOON_DAYS
  )
    push({
      key: 'ending',
      tone: 'marigold',
      icon: 'event',
      text: hw(tenant.state === 'trial' ? 'jobTrial' : 'jobPlan', { count: left }),
      count: null,
      to: { kind: 'web', path: '/plan' },
    });
  if (home.staffWithoutPassword)
    push({
      key: 'staff',
      tone: 'teal',
      icon: 'group',
      text: hw('jobStaff', { count: home.staffWithoutPassword }),
      count: home.staffWithoutPassword,
      to: { kind: 'web', path: '/team' },
    });
  return jobs;
}

/** C-11's tiles are the day's four counts; the rest of the queue is listed under them. */
export const TILE_JOBS = ['toConfirm', 'toShip', 'toVerify', 'callsDue'] as const;

/** C-11d: how many of the shop's waiting orders Home reads for its stack, to flip through; the pill counts them all. */
export const STACK_READ = 20;

/** C-11d: Home's stack as drawn -- the card on top, how many card edges peek under it, and the pill's "+N". */
export interface OrderStack<T> {
  top: T;
  /** Which of the orders read is on top, after the swipes. */
  at: number;
  /** The card edges under the top card: one for each other order, two at most. */
  edges: 0 | 1 | 2;
  /** The dark pill's "+N টি আরও": every other waiting order, the ones not read too; 0 draws no pill. */
  more: number;
}

/**
 * C-11d (the owner, 2026-12-13): Home's stack of the shop's orders waiting for confirmation, newest first. One order is
 * the single card; more lie under it as up to two card edges, with "+N" on the top card (N = all waiting - 1, Latin
 * digits). A swipe moves `at`; it wraps round the orders read, so the stack never runs out under a finger. None: no
 * stack at all.
 */
export function orderStackOf<T>(
  orders: readonly T[],
  total: number,
  at: number,
): OrderStack<T> | null {
  if (orders.length === 0) return null;
  const index = ((at % orders.length) + orders.length) % orders.length;
  const top = orders[index];
  if (top === undefined) return null;
  const more = Math.max(total, orders.length) - 1;
  return { top, at: index, edges: more >= 2 ? 2 : more === 1 ? 1 : 0, more };
}

/** C-11d: a swipe's next card -- left to the next older order, right back -- wrapping round the orders read. */
export function flipped(at: number, length: number, way: 'next' | 'back'): number {
  if (length <= 0) return 0;
  return (((at + (way === 'next' ? 1 : -1)) % length) + length) % length;
}

/**
 * C-11d, case 9: what the stack's top card offers, by the viewer's own permissions -- কল as the orders list's swipe has it,
 * কনফার্ম as Home's card had it, both only for staff who may manage orders.
 */
export function stackActions(
  order: Pick<OrderSummary, 'customerPhone' | 'access'>,
  viewer: Viewer,
): { call: boolean; confirm: boolean } {
  const manage = allows(viewer, 'orders:manage');
  return {
    call: manage && order.customerPhone !== null && order.access !== 'locked',
    confirm: manage && (order.access === 'open' || order.access === 'confirmed'),
  };
}

/** LC-8 (packages/validators' live chat): JPG, PNG or WebP, each up to 5 MB, three a message. */
export const CHAT_PHOTOS_MAX = 3;
const CHAT_PHOTO_MAX_BYTES = 5 * 1024 * 1024;
const CHAT_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** C-31: a photo the chat doesn't take: another kind, or too big. */
export function photoRefused(photo: { mime: string; bytes: number }): boolean {
  return !CHAT_PHOTO_TYPES.includes(photo.mime) || photo.bytes > CHAT_PHOTO_MAX_BYTES;
}

/** Taka as paisa, rounded half away from zero, as the server's money arithmetic does. */
function paisaOf(taka: string | number): number {
  const scaled = Number(taka) * 100;
  return Math.sign(scaled) * Math.round(Math.abs(scaled));
}

/** CR-1, CR-3: credits as every line shows them, Latin digits with commas ("2,775 ক্রেডিট"); never a rate. */
export function creditsText(credits: number): string {
  return hw('creditsN', { n: Math.round(credits).toLocaleString('en-US') });
}

/**
 * G-14, G-15 (PREPAID-PLAN PP-15): the Lytro fee a booking takes from a usage-fee plan's credits, worked out as the
 * server does (the greater of the minimum and the percentage of the order's total, to the paisa), and what the credits
 * not held for checkouts come to after it. In credits (1 taka = 100 credits); `more` is what's missing, 0 when enough.
 */
export type BookingFee = ReturnType<typeof bookingFee>;

export function bookingFee(input: {
  grandTotal: string;
  min: string;
  pct: string;
  amount: string;
  held: string;
}): { fee: number; have: number; after: number; more: number; pct: string; min: number } {
  const min = paisaOf(input.min);
  const scaled = paisaOf(input.grandTotal) * Number(input.pct);
  const fee = Math.max(min, Math.sign(scaled) * Math.round(Math.abs(scaled) / 100));
  const have = paisaOf(input.amount) - paisaOf(input.held);
  return {
    fee,
    have,
    after: have - fee,
    more: Math.max(0, fee - have),
    pct: String(Number(input.pct)),
    min,
  };
}

/** VER-02: verified by the gateway or the listener, so it can't be voided (only refunded). */
export function autoVerified(payment: Pick<OrderPayment, 'verificationLevel'>): boolean {
  return payment.verificationLevel === 'listener' || payment.verificationLevel === 'gateway';
}

/** A payment staff may void: live, not refunded, not the cash on delivery a delivery collected, verified by staff. */
export function voidable(payment: OrderPayment, viewer: Viewer): boolean {
  return (
    allows(viewer, 'payments:manage') &&
    payment.voided === null &&
    payment.refunded === null &&
    payment.method !== 'cash_on_delivery' &&
    !autoVerified(payment)
  );
}

/** A payment staff may mark refunded (PAY-20): any live one, cash on delivery collected included. */
export function refundable(payment: OrderPayment, viewer: Viewer): boolean {
  return allows(viewer, 'payments:manage') && payment.voided === null && payment.refunded === null;
}

/** How a payment by hand came (C-61), in the order the web lists them; cash on delivery is never typed. */
export const PAY_METHODS = ['cash', 'bkash', 'nagad', 'rocket', 'upay', 'bank'] as const;
export type PayMethod = (typeof PAY_METHODS)[number];
const WALLETS: readonly PaymentMethod[] = ['bkash', 'nagad', 'rocket', 'upay'];

export function isWallet(method: PaymentMethod | null): boolean {
  return method !== null && WALLETS.includes(method);
}

/** A typed amount (Latin or Bangla digits, one point) as a number, or NaN. */
export function amountOf(typed: string): number {
  const plain = latinDigits(typed).replace(/,/g, '').trim();
  return /^\d+(\.\d{1,2})?$/.test(plain) ? Number(plain) : Number.NaN;
}

/**
 * C-61's Save (ORD-15, ORD-22): a method, an amount above nothing and no more than is due; for a wallet the number it
 * came from and its TrxID, for a bank its reference.
 */
export function paymentReady(input: {
  method: PayMethod | null;
  amount: string;
  sender: string;
  reference: string;
  due: number;
}): boolean {
  const value = amountOf(input.amount);
  if (input.method === null || !(value > 0) || value > input.due) return false;
  if (isWallet(input.method))
    return localPhone(input.sender) !== null && input.reference.trim() !== '';
  if (input.method === 'bank') return input.reference.trim() !== '';
  return true;
}

/** PAY-24 (C-62): the link asks the advance still owed, else what is due, unless staff ask for all of it. */
export function linkAmounts(order: Pick<Order, 'due' | 'advanceDue'>): {
  choosing: boolean;
  advance: number;
  due: number;
  one: number;
} {
  const due = count(order.due);
  const advance = count(order.advanceDue);
  return {
    choosing: advance > 0 && advance < due,
    advance,
    due,
    one: advance > 0 ? Math.min(advance, due) : due,
  };
}

/** OB-12 (C-22): the order's first line still waiting for stock that can take stock here. */
export function firstShortItem(order: Pick<Order, 'items'>): OrderItem | null {
  return (
    order.items.find(
      (item) =>
        count(item.short) > 0 &&
        item.components.length === 0 &&
        item.productId !== null &&
        item.variantId !== null,
    ) ?? null
  );
}

/** OB-12: enough to cover this order, its own shortfall and what older orders ahead of it wait for. */
export function stockToAdd(item: OrderItem): number {
  return count(item.short) + count(item.ahead?.quantity ?? '0');
}

/** The order's items weighed, where every one has a weight; else the web's 0.5 kg start. */
export function weightOf(order: Pick<Order, 'items'>): { kg: number; missing: number } {
  const missing = order.items.filter((item) => item.weightKg == null).length;
  if (missing > 0) return { kg: 0.5, missing };
  const kg = order.items.reduce(
    (sum, item) => sum + count(item.weightKg ?? '0') * count(item.quantity),
    0,
  );
  return { kg, missing: 0 };
}

/** A weight as the sketch writes it: "0.6 kg", up to three decimals. */
export function kgText(kg: number): string {
  return `${String(Math.round(kg * 1000) / 1000)} kg`;
}

/** CUS-12: the thana's one area named after it, which the server takes by itself. */
export function onlyAreaOf(thana: readonly CourierAreaChoice[]): CourierAreaChoice | null {
  const [only] = thana;
  return thana.length === 1 && only && !only.suggested ? only : null;
}

/** C-41: the thana's areas, the likely one first as the sketch lists it, else as the courier lists them. */
export function areasInOrder(thana: readonly CourierAreaChoice[]): CourierAreaChoice[] {
  return [...thana].sort((a, b) => Number(b.suggested) - Number(a.suggested));
}

/** What a booking's failure is, from the server's answer (Part 36's `sh-c36-book-*`). */
export type BookFailure =
  | { kind: 'refused'; message: string | null }
  | { kind: 'down' }
  | { kind: 'lost' }
  | { kind: 'other' };

export function bookFailureOf(code: string | null, details: Record<string, unknown>): BookFailure {
  if (code === 'service_unavailable')
    return details.parcelState === 'unknown' ? { kind: 'lost' } : { kind: 'down' };
  if (code === 'conflict' && 'courierMessage' in details) {
    const said = details.courierMessage;
    return { kind: 'refused', message: typeof said === 'string' ? said : null };
  }
  return { kind: 'other' };
}

/** C-48: a cancel the courier didn't answer is confirmed from its panel, as one with no cancel call. */
export function cancelNeedsPanel(code: string | null, details: Record<string, unknown>): boolean {
  return code === 'conflict' && 'courierKey' in details && details.courierNotAnswering === true;
}

/** INV-14: a serial-numbered part's key, its line and a combo's component by its variant. */
export function serialKey(item: Pick<OrderSerialItem, 'lineId' | 'variantId'>): string {
  return `${item.lineId} ${item.variantId}`;
}

/** Serials typed or pasted: one a line, or between commas and spaces. */
export function splitList(text: string): string[] {
  return text
    .split(/[\s,;]+/)
    .map((each) => each.trim())
    .filter((each) => each !== '');
}

/**
 * C-52: what was typed, scanned or pasted, picked as far as it goes: each must be one this item holds, and no more than
 * its units. Returns the serials now picked and the first refusal, if any.
 */
export function takeSerials(
  item: OrderSerialItem,
  chosen: readonly string[],
  entered: readonly string[],
): { picked: string[]; refused: { kind: 'notInStock'; serial: string } | { kind: 'full' } | null } {
  const units = count(item.quantity);
  const picked = [...chosen];
  let refused: { kind: 'notInStock'; serial: string } | { kind: 'full' } | null = null;
  for (const serial of entered) {
    if (picked.includes(serial)) continue;
    if (!item.inStock.includes(serial)) {
      refused = { kind: 'notInStock', serial };
      continue;
    }
    if (picked.length >= units) {
      refused = { kind: 'full' };
      continue;
    }
    picked.push(serial);
  }
  return { picked, refused };
}

/** The serials picked, as ship, hand over and book send them: a combo's by its component's variant, any other by its line. */
export function sentOf(
  order: Pick<Order, 'items'>,
  items: readonly OrderSerialItem[],
  picked: ReadonlyMap<string, readonly string[]>,
): SentSerials[] {
  return items.map((item) => {
    const combo = order.items.some((line) => line.id === item.lineId && line.components.length > 0);
    return {
      lineId: item.lineId,
      ...(combo ? { variantId: item.variantId } : {}),
      serials: [...(picked.get(serialKey(item)) ?? [])],
    };
  });
}

/** Every serial-numbered unit has its serial (INV-14). */
export function allPicked(
  items: readonly OrderSerialItem[],
  picked: ReadonlyMap<string, readonly string[]>,
): boolean {
  return items.every((item) => (picked.get(serialKey(item)) ?? []).length === count(item.quantity));
}

/** What a return sheet holds: each plain line's counts, each combo's count and broken parts, each serial's state. */
export interface ReturnDraft {
  counts: ReadonlyMap<string, { sellable: number; damaged: number }>;
  combos: ReadonlyMap<string, number>;
  broken: ReadonlySet<string>;
  backs: ReadonlyMap<string, ReadonlyMap<string, 'sellable' | 'damaged'>>;
}

/** The units of an item still out: ordered less those back already. */
export function outOf(item: OrderItem): number {
  return count(item.quantity) - count(item.returnedQuantity);
}

/** A return's key for a serial-numbered part: its line, and a combo's component by its variant. */
export function returnKey(lineId: string, variantId: string | null): string {
  return `${lineId} ${variantId ?? ''}`;
}

function splitBacks(backs: ReadonlyMap<string, 'sellable' | 'damaged'> | undefined): {
  sellable: string[];
  damaged: string[];
} {
  const all = [...(backs ?? new Map<string, 'sellable' | 'damaged'>()).entries()];
  return {
    sellable: all.filter(([, back]) => back === 'sellable').map(([serial]) => serial),
    damaged: all.filter(([, back]) => back === 'damaged').map(([serial]) => serial),
  };
}

/**
 * C-60 (ORD-10, INV-17, CMB-05; the web's ReturnSheet): what each item sends back, or null while a serial-numbered part
 * doesn't add up. Plain items by their counts; a combo whole, its damaged parts named; a serial-numbered item by its serials.
 */
export function returnBody(
  order: Pick<Order, 'items'>,
  serials: readonly OrderSerialItem[],
  draft: ReturnDraft,
): ReturnedItem[] | null {
  const out = order.items.filter((item) => outOf(item) > 0);
  const serialOf = new Map(
    serials.map((each) => [
      returnKey(
        each.lineId,
        out.some((item) => item.id === each.lineId && item.components.length > 0)
          ? each.variantId
          : null,
      ),
      each,
    ]),
  );
  const items: ReturnedItem[] = [];
  for (const item of out) {
    if (item.components.length > 0) {
      const back = draft.combos.get(item.id) ?? 0;
      if (back === 0) continue;
      const components: NonNullable<ReturnedItem['components']> = [];
      for (const part of item.components) {
        if (part.variantId === null) continue;
        const key = returnKey(item.id, part.variantId);
        const units = count(part.quantity ?? '1') * back;
        if (serialOf.has(key)) {
          const named = splitBacks(draft.backs.get(key));
          if (named.sellable.length + named.damaged.length !== units) return null;
          components.push({
            variantId: part.variantId,
            damaged: named.damaged.length,
            serials: named,
          });
        } else if (draft.broken.has(key)) {
          components.push({ variantId: part.variantId, damaged: units });
        }
      }
      items.push({
        lineId: item.id,
        sellable: back,
        damaged: 0,
        ...(components.length > 0 ? { components } : {}),
      });
    } else if (serialOf.has(returnKey(item.id, null))) {
      const named = splitBacks(draft.backs.get(returnKey(item.id, null)));
      if (named.sellable.length + named.damaged.length === 0) continue;
      items.push({
        lineId: item.id,
        sellable: named.sellable.length,
        damaged: named.damaged.length,
        serials: named,
      });
    } else {
      const counted = draft.counts.get(item.id);
      if (!counted || counted.sellable + counted.damaged === 0) continue;
      items.push({ lineId: item.id, ...counted });
    }
  }
  return items;
}

/** How many units a return sends back, for its button and toast. */
export function unitsBack(items: readonly ReturnedItem[]): number {
  return items.reduce((sum, item) => sum + item.sellable + item.damaged, 0);
}

/** MNU-02 (C-38): each add-on group's defaults, to begin with. */
export function modifierDefaults(groups: readonly PickerModifierGroup[]): Record<string, string[]> {
  return Object.fromEntries(
    groups.map((group) => [
      group.id,
      group.options.filter((option) => option.isDefault).map((option) => option.id),
    ]),
  );
}

/** C-38: what the add-ons chosen add to one, in taka. */
export function addOnPrice(
  groups: readonly PickerModifierGroup[],
  picked: Readonly<Record<string, readonly string[]>>,
): number {
  return groups.reduce(
    (sum, group) =>
      sum +
      (picked[group.id] ?? []).reduce(
        (each, id) =>
          each + count(group.options.find((option) => option.id === id)?.priceChange ?? '0'),
        0,
      ),
    0,
  );
}

/** C-38: an option toggled: in a one-pick group it replaces the other; a full group takes no more. */
export function toggleOption(
  group: PickerModifierGroup,
  picked: readonly string[],
  id: string,
): string[] {
  if (picked.includes(id)) return picked.filter((each) => each !== id);
  if (group.maxSelect === 1) return [id];
  return picked.length >= group.maxSelect ? [...picked] : [...picked, id];
}

/** ATR-08: a number asked takes a number, or nothing. */
export function answerFits(asked: PickerAsked, typed: string): boolean {
  const value = typed.trim();
  return asked.dataType !== 'number_with_unit' || value === '' || Number.isFinite(Number(value));
}

/** C-38's add: every unit of each choice part picked, each add-on group within its limits, every number a number. */
export function choicesReady(
  product: Pick<PickerProduct, 'parts' | 'modifierGroups' | 'asked'>,
  units: Readonly<Record<number, readonly (string | null)[]>>,
  picked: Readonly<Record<string, readonly string[]>>,
  answers: Readonly<Record<string, string>>,
): boolean {
  const parts = product.parts.filter((part) => part.variants.length > 1);
  return (
    parts.every((part) => (units[part.position] ?? []).every((each) => each !== null)) &&
    product.modifierGroups.every((group) => {
      const chosen = (picked[group.id] ?? []).length;
      return chosen >= group.minSelect && chosen <= group.maxSelect;
    }) &&
    product.asked.every((each) => answerFits(each, answers[each.attributeId] ?? ''))
  );
}

/**
 * A new line as POST /orders, PATCH /orders/:id and the quote take it (the web's itemOf): a combo's picks for one combo
 * repeated for each on the line, its add-ons, and its answers (which a quote isn't told: they change no price).
 */
export function lineItem(line: DraftLine, quoting: boolean): LineInput {
  return {
    variantId: line.variantId,
    quantity: line.quantity,
    ...(line.choices
      ? {
          choices: line.choices.map((choice) => ({
            part: choice.part,
            variantIds: Array.from({ length: line.quantity }, () => choice.variantIds).flat(),
          })),
        }
      : {}),
    ...(line.modifiers ? { modifiers: line.modifiers } : {}),
    ...(!quoting && line.captured && line.captured.length > 0 ? { captured: line.captured } : {}),
  };
}

/** C-68: a month's days as the calendar lays them out, Sunday first, a blank before the 1st's weekday. */
export function monthGrid(year: number, month: number): (number | null)[] {
  const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return [
    ...Array.from({ length: first }, () => null),
    ...Array.from({ length: days }, (_, index) => index + 1),
  ];
}

/** YYYY-MM-DD for a calendar day. */
export function dayKey(year: number, month: number, day: number): string {
  return `${String(year)}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** C-68: "1 ডিসেম্বর" for a YYYY-MM-DD day. */
export function dayName(key: string): string {
  const [, month, day] = key.split('-').map(Number);
  return `${String(day ?? '')} ${hw(`month_${String(month ?? 1)}` as HubWordKey)}`;
}

/**
 * C-68: a day tapped. Picking the start sets it (and drops an end before it); picking the end before the start moves
 * the start instead. The end goes on being picked once the start is set.
 */
export function pickDay(
  range: { from: string | null; to: string | null },
  picking: 'from' | 'to',
  day: string,
): { from: string | null; to: string | null; picking: 'from' | 'to' } {
  if (picking === 'from' || range.from === null)
    return { from: day, to: range.to !== null && range.to >= day ? range.to : null, picking: 'to' };
  if (day < range.from) return { from: day, to: range.to, picking: 'to' };
  return { from: range.from, to: day, picking: 'to' };
}

/** C-35's line on the edit page. */
export interface EditLine {
  /** The order's line it was (sent by its lineId, keeping its combo picks and add-ons), or null for one added here. */
  id: string | null;
  productId: string | null;
  variantId: string;
  quantity: number;
  productName: string;
  detail: string;
  /** Its add-ons, each with its price for one; the line says them with its count (ADDON-QUANTITY-DESIGN). */
  addOns: { name: string; price: string }[];
  /** C-39's chips: the variant's values. */
  values: string[];
  unitPrice: string;
  itemDiscount: string;
  image: string | null;
  /** ORD-06 (C-40): the price for each set by hand, or null. */
  byHand: string | null;
  /** A line added here, with its combo picks, add-ons and answers. */
  draft: DraftLine | null;
}

/** The items as PATCH /orders/:id takes them (the web's editOf): a saved line by its lineId, a new one whole. */
export function editedItems(lines: readonly EditLine[]): LineInput[] {
  return lines.map((line) => {
    const byHand = line.byHand === null ? {} : { unitPrice: Number(line.byHand) };
    if (line.id !== null)
      return { lineId: line.id, variantId: line.variantId, quantity: line.quantity, ...byHand };
    const draft: DraftLine = line.draft ?? {
      variantId: line.variantId,
      quantity: line.quantity,
      productName: line.productName,
      label: line.detail,
      price: line.unitPrice,
      image: line.image,
    };
    return { ...lineItem({ ...draft, quantity: line.quantity }, false), ...byHand };
  });
}

/** The rules that did something on the order: a cut, or free delivery. */
export function workingRules(order: Order): OrderQuantityRule[] {
  return (order.quantityRules ?? []).filter(
    (rule) =>
      rule.met &&
      !rule.removed &&
      (Number(rule.cut) > 0 || rule.kind === QuantityRuleKind.FreeDelivery),
  );
}
