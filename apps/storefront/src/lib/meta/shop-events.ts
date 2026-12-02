'use client';

import { pixelEvent, pixelEventLater, shopPixelId } from '@/components/landing/pixel-events';

// MORE-ORDERS-PLAN MO-1 (the owner, 2026-12-01): the shop's events as Meta's standard events take them, every item
// named by the variant ID the catalog feed lists (FED-02) and every amount in taka. AddToCart and InitiateCheckout also
// go to the shop's own server, under the same event ID, which copies them to Meta's Conversions API -- so Meta counts
// each once and still hears it when the Pixel is blocked. Nothing goes for a shop with no Pixel, or in the preview.

/** One item an event names: its variant, how many, and its price each. */
export interface MetaItem {
  id: string;
  quantity: number;
  price: number;
}

// The server takes at most this many items in one event.
const MOST_CONTENTS = 50;

function eventId(): string {
  try {
    return window.crypto.randomUUID();
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  }
}

function sumOf(items: readonly MetaItem[]): number {
  return Math.round(items.reduce((sum, item) => sum + item.price * item.quantity, 0) * 100) / 100;
}

function countOf(items: readonly MetaItem[]): number {
  return items.reduce((sum, item) => sum + item.quantity, 0);
}

function itemsData(items: readonly MetaItem[], value: number): Record<string, unknown> {
  return {
    content_ids: items.map((item) => item.id),
    contents: items.map((item) => ({ id: item.id, quantity: item.quantity })),
    content_type: 'product',
    currency: 'BDT',
    value,
    num_items: countOf(items),
  };
}

/** MO-1: the server's copy, sent and forgotten: it never holds the shopper up, and a failure is nobody's concern. */
function copyToServer(
  event: 'AddToCart' | 'InitiateCheckout',
  id: string,
  items: readonly MetaItem[],
  value: number,
): void {
  try {
    if (shopPixelId() === null || items.length === 0) return;
    const body = JSON.stringify({
      event,
      eventId: id,
      contents: items
        .slice(0, MOST_CONTENTS)
        .map((item) => ({ id: item.id, quantity: item.quantity })),
      value,
      numItems: Math.max(1, Math.round(countOf(items))),
    });
    void fetch('/api/meta-event', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // LND-18: tracking never breaks the page.
  }
}

/** MO-1: items put in the cart (`AddToCart`). */
export function trackAddToCart(items: readonly MetaItem[]): void {
  if (items.length === 0) return;
  const id = eventId();
  const value = sumOf(items);
  pixelEvent('track', 'AddToCart', itemsData(items, value), { eventID: id });
  copyToServer('AddToCart', id, items, value);
}

/** MO-1: the checkout opened, or a product's order form started (`InitiateCheckout`), once each. */
export function trackInitiateCheckout(items: readonly MetaItem[], value = sumOf(items)): void {
  if (items.length === 0) return;
  const id = eventId();
  pixelEvent('track', 'InitiateCheckout', itemsData(items, value), { eventID: id });
  copyToServer('InitiateCheckout', id, items, value);
}

/** MO-1: a design, colour or size picked on a product's page (`CustomizeProduct`); the page asks once. */
export function trackCustomize(): void {
  pixelEvent('track', 'CustomizeProduct');
}

/** MO-1: an order that asks for an advance, on its way to the payment page (`AddPaymentInfo`), told on the next page. */
export function trackAddPaymentInfo(items: readonly MetaItem[], value: number): void {
  pixelEventLater('track', 'AddPaymentInfo', itemsData(items, value));
}

/** LND-15, MO-1: an order placed (`Purchase`), under the event ID the server's own copy carries (LND-16). */
export function trackPurchase(
  order: {
    purchaseEventId: string;
    grandTotal: string;
    items: readonly { variantId: string | null; quantity: string | number }[];
  },
  later = false,
): void {
  const items = order.items.flatMap((item) =>
    item.variantId === null
      ? []
      : [{ id: item.variantId, quantity: Number(item.quantity), price: 0 }],
  );
  const data = itemsData(items, Number(order.grandTotal));
  if (later) pixelEventLater('track', 'Purchase', data, { eventID: order.purchaseEventId });
  else pixelEvent('track', 'Purchase', data, { eventID: order.purchaseEventId });
}

/** MO-1: a search and what it found (`Search`), its products named as the feed groups them. */
export function trackSearch(words: string, productIds: readonly string[]): void {
  pixelEvent('track', 'Search', {
    search_string: words,
    ...(productIds.length > 0
      ? { content_ids: productIds.slice(0, MOST_CONTENTS), content_type: 'product_group' }
      : {}),
  });
}

/** MO-1: a tap on the shop's phone, WhatsApp or Messenger (`Contact`). */
export function trackContact(): void {
  pixelEvent('track', 'Contact');
}

/** MO-1: a shopper's account made (`CompleteRegistration`), told on the page they go to next. */
export function trackRegistration(): void {
  pixelEventLater('track', 'CompleteRegistration');
}
