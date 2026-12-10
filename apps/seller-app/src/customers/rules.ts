import { ApiClientError } from '@lytronix/api-client';
import { allows, dayName, dhaka, isoDay, latinDigits, taka } from '../hub/rules';
import type { Locations, Viewer } from '../hub/model';
import type { Customer, CustomerSummary } from './model';
import { pw } from './words';

/** How many of each group the one search shows (the web's SHOWN); সব দেখুন opens the rest. */
export const SEARCH_SHOWN = 2;

/**
 * What a search box sends (D-28's "নাম বা ফোনের শেষ 4 ডিজিট", D-31): Bangla digits read as Latin ones and the ends
 * trimmed. Typed digits lose the spaces and dashes between them, and a whole phone its +88 ("০১৭১১-২৩৪৫৬৭" and
 * "+880 1711 234567" are 01711234567, "১২৩৪" is 1234), so the server's phone match finds it; an order number keeps
 * its dash (261203-0007). Anything with letters is sent as typed.
 */
export function searchText(typed: string): string {
  const text = latinDigits(typed).trim();
  if (text === '' || !/^[+\d\s-]+$/.test(text) || !/\d/.test(text)) return text;
  const digits = text.replace(/\D/g, '');
  const local = digits.startsWith('880') ? digits.slice(2) : digits;
  if (/^01\d{9}$/.test(local)) return local;
  return text.includes('-') ? text.replace(/\s+/g, '') : digits;
}

/** A customer's name, or their phone where an order left none (the web's customerName). */
export function customerName(customer: Pick<CustomerSummary, 'name' | 'phone'>): string {
  return customer.name ?? customer.phone ?? '';
}

/** The lead's letter (the sketch's `n[0]`): the name's first letter, a Latin one in capitals. */
export function initialOf(name: string): string {
  const first = Array.from(name.trim())[0];
  return first === undefined ? '?' : first.toUpperCase();
}

/** "7টি অর্ডার", one order said as one in English. */
export function ordersText(n: number): string {
  return n === 1 ? pw('ordersOne') : pw('ordersN', { n });
}

/** D-28's row line: how many orders, what they came to, and a storefront account (the web's row, without the phone). */
export function rowLine(customer: CustomerSummary): string {
  return [
    ordersText(customer.orderCount),
    pw('spentTotal', { amount: taka(customer.totalSpent) }),
    customer.hasAccount ? pw('hasAccount') : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** D-31's customer line: the phone, digits together, and how many orders. */
export function searchLine(customer: CustomerSummary): string {
  return [customer.phone, ordersText(customer.orderCount)].filter(Boolean).join(' · ');
}

/** Whole Dhaka days from one moment's day to another's. */
function daysBetween(from: Date, to: Date): number {
  const a = dhaka(from);
  const b = dhaka(to);
  return Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / 86_400_000);
}

/**
 * D-28's right side, as the sketch writes it: আজ, গতকাল, "5 দিন" within a month, then the day ("12 আগস্ট"). Null for
 * no order yet.
 */
export function lastDay(iso: string | null, now: Date): string | null {
  if (iso === null) return null;
  const days = daysBetween(new Date(iso), now);
  if (days <= 0) return pw('today');
  if (days === 1) return pw('yesterday');
  if (days < 30) return pw('daysAgo', { n: days });
  return dayName(isoDay(new Date(iso)));
}

/** "12 আগস্ট" for a moment (প্রথম অর্ডার). */
export function dayOf(iso: string): string {
  return dayName(isoDay(new Date(iso)));
}

/** The last address: the street, then the thana and its district where the list of places names them. */
export function addressLine(
  last: Customer['lastAddress'],
  locations: Locations | null,
  language: 'bn' | 'en',
): string | null {
  if (last === null) return null;
  const zilla = locations?.zillas.find((each) =>
    each.thanas.some((thana) => thana.id === last.locationId),
  );
  const thana = zilla?.thanas.find((each) => each.id === last.locationId);
  const named = (place: { nameBn: string; nameEn: string }): string =>
    language === 'bn' ? place.nameBn : place.nameEn;
  return [last.deliveryAddress, thana && zilla ? `${named(thana)}, ${named(zilla)}` : null]
    .filter(Boolean)
    .join(' · ');
}

/** The storefront account's row: a shopper account signs in with phone and password; none orders as a guest. */
export function storeLine(customer: Pick<Customer, 'account'>): string {
  return customer.account ? pw('storeYes') : pw('storeNo');
}

/** The orders a refused erase names (CUS-09): a 409 with `details.orders`; null for any other failure. */
export function openOrdersOf(error: unknown): string[] | null {
  if (!(error instanceof ApiClientError) || error.status !== 409) return null;
  const orders = error.details.orders;
  return Array.isArray(orders) ? orders.map(String) : null;
}

/** D-31's groups, in the web's order. */
export type SearchGroupKey = 'orders' | 'customers' | 'products';

/**
 * D-31: the groups the viewer may read that found something, in the web's order, each with how many in all and whether
 * সব দেখুন shows (more found than the group shows). A group the viewer may not read isn't asked.
 */
export function searchGroups(
  viewer: Viewer,
  totals: Partial<Record<SearchGroupKey, number | null>>,
): { key: SearchGroupKey; total: number; seeAll: boolean }[] {
  const may: Record<SearchGroupKey, boolean> = {
    orders: allows(viewer, 'orders:read'),
    customers: allows(viewer, 'customers:read'),
    products: allows(viewer, 'products:read'),
  };
  return (['orders', 'customers', 'products'] as const)
    .filter((key) => may[key] && (totals[key] ?? 0) > 0)
    .map((key) => {
      const total = totals[key] ?? 0;
      return { key, total, seeAll: total > SEARCH_SHOWN };
    });
}

/** Whether the viewer may read a group at all (the search asks only those). */
export function mayRead(viewer: Viewer, key: SearchGroupKey): boolean {
  return allows(
    viewer,
    key === 'orders' ? 'orders:read' : key === 'customers' ? 'customers:read' : 'products:read',
  );
}

// Short everyday words, 7 letters at most (the web's generatedPassword): two of them and four digits fit the password's
// 20 characters, and read easily when a shopper types what the shop sent them.
const PASSWORD_WORDS = [
  'amra',
  'aloo',
  'badal',
  'bagan',
  'bashi',
  'bela',
  'bhor',
  'bindu',
  'brishti',
  'chand',
  'chaya',
  'dhan',
  'dhara',
  'dupur',
  'ganga',
  'gach',
  'golap',
  'gram',
  'hawa',
  'holud',
  'jaba',
  'jamun',
  'jhor',
  'kanon',
  'kathal',
  'kolom',
  'lebu',
  'madhu',
  'mati',
  'megh',
  'mukta',
  'nodi',
  'nokshi',
  'pakhi',
  'palash',
  'pata',
  'phool',
  'pukur',
  'rangin',
  'rupa',
  'sagor',
  'shapla',
  'shikor',
  'shiuli',
  'surjo',
  'tara',
  'tista',
  'titli',
] as const;

/** Three random whole numbers, from the phone's secure source where it has one. */
function randomNumbers(): [number, number, number] {
  const source = (
    globalThis as {
      crypto?: { getRandomValues?: (array: Uint32Array) => Uint32Array };
    }
  ).crypto;
  if (source?.getRandomValues) {
    const values = source.getRandomValues(new Uint32Array(3));
    return [values[0] ?? 0, values[1] ?? 0, values[2] ?? 0];
  }
  const any = (): number => Math.floor(Math.random() * 0xffffffff);
  return [any(), any(), any()];
}

/** A new shopper password as the web makes one ("megh-7392-tara"). */
export function generatedPassword(numbers: [number, number, number] = randomNumbers()): string {
  const [first, second, digits] = numbers;
  const word = (value: number): string => PASSWORD_WORDS[value % PASSWORD_WORDS.length] ?? 'megh';
  return `${word(first)}-${String(1000 + (digits % 9000))}-${word(second)}`;
}
