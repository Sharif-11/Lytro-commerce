import type { SelectMetaOrderMatch } from '@lytronix/db';
import { purchaseEventIdOf } from '../../orders/services/order-tracking';
import type { OrderLineRecord, OrderRecord } from '../../orders/types/orders';
import {
  META_ORDER_NEWS_EVENTS,
  type MetaContent,
  type MetaOrderNews,
  type ShopperMatch,
} from '../../meta-signals/types/meta-signals';
import type {
  MetaServerEvent,
  MetaUserData,
} from '../../shared/meta-conversions/ports/meta-conversions';
import {
  META_COUNTRY_BD,
  metaHash,
  metaPhoneOf,
} from '../../shared/meta-conversions/services/meta-user-data';

/** Meta's city form: lowercase letters only -- "coxsbazar" for "Cox's Bazar". */
export function metaCityOf(name: string): string {
  return name.toLowerCase().replace(/[^a-z]/g, '');
}

/** MO-1: a kept order match as the shopper it names. */
export function shopperMatchOf(row: SelectMetaOrderMatch | null): ShopperMatch | null {
  if (row === null) return null;
  return {
    visit: {
      ip: row.clientIp,
      userAgent: row.userAgent,
      fbp: row.fbp,
      fbc: row.fbc,
      pageUrl: row.pageUrl,
    },
    externalId: row.externalId,
  };
}

/**
 * LND-16, MO-1: who a shop's server event is about. The customer's phone and district hashed (an order's events only),
 * the shopper's own mark hashed as an external ID, their address and browser, Meta's own cookies, and the country --
 * every shop sells in Bangladesh.
 */
export function shopUserDataOf(
  match: ShopperMatch | null,
  order: { phone: string | null; district: string | null } | null = null,
): MetaUserData {
  const visit = match?.visit ?? null;
  const city = order?.district ? metaCityOf(order.district) : '';
  return {
    ...(order !== null
      ? { ph: order.phone !== null ? [metaHash(metaPhoneOf(order.phone))] : [] }
      : {}),
    ...(city !== '' ? { ct: [metaHash(city)] } : {}),
    country: [META_COUNTRY_BD],
    ...(match?.externalId ? { external_id: [match.externalId] } : {}),
    ...(visit?.ip ? { client_ip_address: visit.ip } : {}),
    ...(visit?.userAgent ? { client_user_agent: visit.userAgent } : {}),
    ...(visit?.fbp ? { fbp: visit.fbp } : {}),
    ...(visit?.fbc ? { fbc: visit.fbc } : {}),
  };
}

/** FED-02: an order's item lines by the variant IDs the catalog feed lists; a line with no variant is left out. */
function contentsOf(lines: OrderLineRecord[]): MetaContent[] {
  return lines.flatMap((line) =>
    line.variantId === null ? [] : [{ id: line.variantId, quantity: Number(line.quantity) }],
  );
}

/** What an order's events say of it: its total in taka and the items, as the catalog feed names them. */
function orderDataOf(order: OrderRecord, lines: OrderLineRecord[]): Record<string, unknown> {
  const contents = contentsOf(lines);
  return {
    currency: 'BDT',
    value: Number(order.grandTotal),
    content_type: 'product',
    content_ids: contents.map((item) => item.id),
    contents,
    num_items: contents.reduce((sum, item) => sum + item.quantity, 0),
    order_id: order.orderNumber,
  };
}

/**
 * LND-16, LND-15, FED-02, MO-1: a shopper's order as Meta's `Purchase` event: the same event ID the browser sends, so
 * Meta counts it once; the customer told of by the hashed phone number and district, and by what the order kept of the
 * shopper's visit; and the variant IDs the catalog feed lists, so an ad's items are credited.
 */
export function purchaseEventOf(
  order: OrderRecord,
  lines: OrderLineRecord[],
  district: string | null,
  match: ShopperMatch | null = null,
): MetaServerEvent {
  return {
    event_name: 'Purchase',
    event_time: Math.floor(order.createdAt.getTime() / 1000),
    event_id: purchaseEventIdOf(order.trackingId),
    action_source: 'website',
    ...(match?.visit.pageUrl ? { event_source_url: match.visit.pageUrl } : {}),
    user_data: shopUserDataOf(match, { phone: order.customerPhone, district }),
    custom_data: orderDataOf(order, lines),
  };
}

/**
 * MO-2 (the owner, 2026-12-01): an order's later news as Lytro's custom event -- `OrderConfirmed`, `OrderDelivered`,
 * `OrderCancelled` -- told once per order and news (`<news>-<trackingId>`), as the same buyer the purchase named, so a
 * seller can count, and optimise for, the buyers who received their parcel.
 */
export function orderNewsEventOf(
  news: MetaOrderNews,
  eventTime: number,
  order: OrderRecord,
  lines: OrderLineRecord[],
  district: string | null,
  match: ShopperMatch | null,
): MetaServerEvent {
  return {
    event_name: META_ORDER_NEWS_EVENTS[news],
    event_time: eventTime,
    event_id: `${news}-${order.trackingId}`,
    action_source: 'website',
    ...(match?.visit.pageUrl ? { event_source_url: match.visit.pageUrl } : {}),
    user_data: shopUserDataOf(match, { phone: order.customerPhone, district }),
    custom_data: orderDataOf(order, lines),
  };
}

/** MO-1: a shopper's AddToCart or InitiateCheckout, the server's copy of the browser's, under the browser's event ID. */
export function browserCopyEventOf(job: {
  event: string;
  eventId: string;
  eventTime: number;
  match: ShopperMatch;
  contents: MetaContent[];
  value: number | null;
  numItems: number | null;
}): MetaServerEvent {
  return {
    event_name: job.event,
    event_time: job.eventTime,
    event_id: job.eventId,
    action_source: 'website',
    ...(job.match.visit.pageUrl ? { event_source_url: job.match.visit.pageUrl } : {}),
    user_data: shopUserDataOf(job.match),
    custom_data: {
      currency: 'BDT',
      ...(job.value !== null ? { value: job.value } : {}),
      content_type: 'product',
      content_ids: job.contents.map((item) => item.id),
      contents: job.contents,
      ...(job.numItems !== null ? { num_items: job.numItems } : {}),
    },
  };
}
