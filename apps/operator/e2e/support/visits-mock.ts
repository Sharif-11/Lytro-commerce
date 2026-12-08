// VISIT-COUNTER-PLAN VC-10: the shops' visits as the sketch draws them (`vc-shops`, `vc-shop`, `vc-shop-none`):
// docs/brand/lytro-operator.html's VC_ROWS, VC_DAYS, VC_SRC, VC_KIND and VC_TOP.

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

interface Visits {
  views: number;
  people: number;
  previews: number;
  /** How long before now the last visit was; null for none. */
  lastAgoMs: number | null;
}

const VISITS: Record<string, Visits> = {
  'ten-0034': { views: 1240, people: 518, previews: 23, lastAgoMs: 12 * MINUTE_MS },
  'ten-0001': { views: 133, people: 96, previews: 9, lastAgoMs: 40 * MINUTE_MS },
  'ten-0007': { views: 58, people: 31, previews: 2, lastAgoMs: 15 * HOUR_MS },
  'ten-0040': { views: 36, people: 22, previews: 0, lastAgoMs: 3 * HOUR_MS },
  'ten-0015': { views: 7, people: 5, previews: 0, lastAgoMs: 3 * DAY_MS },
  'ten-0051': { views: 3, people: 2, previews: 0, lastAgoMs: 6 * DAY_MS },
  'ten-0019': { views: 0, people: 0, previews: 1, lastAgoMs: null },
};

/** A list row's last 7 days, as GET /operator/tenants carries them. */
export function visitsOf(
  id: string,
  now: number,
): { views: number; people: number; previews: number; lastVisitAt: string | null } {
  const found = VISITS[id] ?? { views: 0, people: 0, previews: 0, lastAgoMs: null };
  return {
    views: found.views,
    people: found.people,
    previews: found.previews,
    lastVisitAt: found.lastAgoMs === null ? null : new Date(now - found.lastAgoMs).toISOString(),
  };
}

/** VC-10's filter: shops with visits in the last 7 days, or without. */
export function visitsFilter(id: string, filter: string | null): boolean {
  if (filter !== 'some' && filter !== 'none') return true;
  const views = VISITS[id]?.views ?? 0;
  return filter === 'some' ? views > 0 : views === 0;
}

const DAYS = [8, 12, 9, 14, 18, 11, 9, 17, 26, 11, 19, 24, 15, 21];

/** GET /operator/tenants/:id/visits: Rahim Fashion's 14 days as the sketch draws them; every other shop has none. */
export function shopVisitsAnswer(id: string, now: number): Record<string, unknown> {
  const day = (back: number): string =>
    new Date(now + 6 * HOUR_MS - back * DAY_MS).toISOString().slice(0, 10);
  const none = {
    from: day(13),
    to: day(0),
    days: DAYS.map((_, index) => ({ day: day(13 - index), views: 0, people: 0 })),
    views: 0,
    people: 0,
    orders: 0,
    lastVisitAt: null,
    previews: 0,
    lastPreviewAt: null,
    channels: {
      facebook: 0,
      messenger: 0,
      instagram: 0,
      whatsapp: 0,
      google: 0,
      copied: 0,
      direct: 0,
      other: 0,
    },
    kinds: { home: 0, product: 0, landing: 0, category: 0, offers: 0, search: 0, other: 0 },
    products: [],
    funnel: { people: 0, form: 0, phone: 0, confirm: 0, orders: 0 },
    incomplete: { now: 0, converted: 0 },
  };
  if (id !== 'ten-0001') return none;
  const lastAt = new Date(now - 40 * MINUTE_MS).toISOString();
  return {
    ...none,
    days: DAYS.map((views, index) => ({
      day: day(13 - index),
      views,
      people: Math.ceil(views * 0.7),
    })),
    views: DAYS.reduce((sum, each) => sum + each, 0),
    people: 131,
    orders: 3,
    lastVisitAt: lastAt,
    previews: 11,
    lastPreviewAt: lastAt,
    channels: {
      facebook: 118,
      messenger: 41,
      instagram: 5,
      whatsapp: 8,
      google: 3,
      copied: 7,
      direct: 24,
      other: 8,
    },
    kinds: { home: 29, product: 52, landing: 121, category: 12, offers: 0, search: 0, other: 0 },
    products: [
      { productId: 'p-1', name: 'চিকনকারি কুর্তি', views: 74 },
      { productId: 'p-2', name: 'পাকিস্তানি থ্রি পিস', views: 51 },
      { productId: 'p-3', name: 'প্রিন্টেড শার্ট', views: 23 },
      { productId: 'p-4', name: 'জর্জেট ওড়না', views: 9 },
    ],
    // MORE-ORDERS-PLAN MO-6, MO-4 (`mo2-vc-shop`): the funnel and the incomplete orders as the sketch draws them.
    funnel: { people: 131, form: 38, phone: 14, confirm: 5, orders: 3 },
    incomplete: { now: 4, converted: 1 },
  };
}
