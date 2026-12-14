// The shop's live connection and the one notice for its new orders, in `common`, which the seller app reads without the
// rest (the owner, 2026-12-13: "the real time notification and stacked order card", C-11d…C-11g).

/**
 * LC-3, §6: the live connection, under the API's own prefix so Caddy's /api proxy carries it with the edge secret. Only
 * WebSocket is offered: two API containers, each with several workers, would need sticky sessions for long polling, so
 * a browser whose socket can't connect reads the chat every CHAT_POLL_SECONDS while it is open instead. Since the live
 * orders (2026-12-13) it is every shop's, the chat's or not: the chat's own events still come only while the shop has
 * the chat, and its orders and bell are told on it too (ShopSocketEvent). The path keeps its name, which Caddy and
 * every open page already use.
 */
export const CHAT_SOCKET_PATH = '/api/v1/chat/socket';
/** LC-3: a person's open sockets on one process; a fourth closes the oldest. */
export const CHAT_SOCKETS_PER_PERSON = 3;

/**
 * What the live connection tells a shop's screens besides its chat (the owner, 2026-12-13). The socket only tells, with
 * an order's ID and nothing of its customer: each screen reads what changed over HTTPS, as its own permissions allow.
 * Without the connection the screens read as they always have (polling, on focus, pull to refresh), so nothing is lost.
 */
export enum ShopSocketEvent {
  /** A shopper placed an order: Home's stack, the orders and the bell read again, with the new-order sound. */
  OrderPlaced = 'shop:order-placed',
  /** An order was made by hand or changed (confirmed, held, cancelled, sent): the lists read again, quietly. */
  OrderChanged = 'shop:order-changed',
  /** Someone in the shop has a new notice in the bell: each screen reads its own count again. */
  Bell = 'shop:bell',
}

/** ShopSocketEvent.OrderPlaced's and OrderChanged's one field. */
export interface ShopOrderEvent {
  orderId: string;
}

/**
 * C-11g: the seller app's one notice for a shop's new orders while the app is closed. Every new-order push of a shop
 * carries the same tag, so Android replaces the last one rather than adding another.
 */
export const NEW_ORDERS_PUSH_TAG_PREFIX = 'new-orders:';

/** The shop's one new-orders notice's tag. */
export function newOrdersPushTag(tenantId: string): string {
  return `${NEW_ORDERS_PUSH_TAG_PREFIX}${tenantId}`;
}

/** Whether a push's tag is a shop's new-orders notice. */
export function isNewOrdersPushTag(tag: unknown): boolean {
  return typeof tag === 'string' && tag.startsWith(NEW_ORDERS_PUSH_TAG_PREFIX);
}

/** C-11g: how many of the waiting orders the notice names, a line each; the rest are "আরও Nটা". */
export const NEW_ORDERS_PUSH_LINES = 3;

/**
 * The owner's case 6: the notice counts the shop's orders still waiting for confirmation that came since the seller last
 * opened the app. Lytro keeps no "last opened", so it counts those that came within this many hours.
 */
export const NEW_ORDERS_PUSH_WINDOW_HOURS = 24;
