import type {
  AddressRead,
  HomeView,
  Order,
  OrderItem,
  OrderStatus,
  Permission,
  Viewer,
} from './model';
import { creditsText } from '@lytronix/validators/common';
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
export function lineDetail(item: OrderItem): string {
  const parts = item.attributes
    .filter((attribute) => attribute.variantDefining || attribute.design === true)
    .map((attribute) => `${attribute.name} ${attribute.value}`.trim());
  parts.push(...item.modifiers.map((modifier) => modifier.optionName));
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
 * one next step, the rest in ⋮. A pay-as-you-go order still locked is left to the web (PR B's scope).
 */
export function choicesOf(order: Order, viewer: Viewer) {
  const manage = allows(viewer, 'orders:manage');
  const counter = order.fulfilmentType !== 'delivery';
  const open = order.status !== 'cancelled' && order.fulfillmentStatus === 'unfulfilled';
  const parcel = order.parcel;
  const live = parcel !== null && LIVE_PARCEL_STATES.includes(parcel.state);
  const booked =
    order.fulfillmentStatus === 'processing' &&
    order.status !== 'cancelled' &&
    parcel?.state === 'booked';
  const editsBooked = booked && parcel.settled;
  const locked = order.access === 'locked';
  const unconfirmed = locked || order.access === 'phone';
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
    book:
      manage &&
      open &&
      !counter &&
      !locked &&
      (order.status === 'confirmed' || order.access === 'phone') &&
      !live,
    handOver: manage && open && counter,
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
      to: { kind: 'web', path: '/stock' },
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
      text: hw('jobBalance', { amount: creditsText(home.balance.amount, currentLanguage()) }),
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
