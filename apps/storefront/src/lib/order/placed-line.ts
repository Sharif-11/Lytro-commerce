import type { PlacedOrder, ShopperItem } from '@/lib/api/storefront-api';

/**
 * STOREFRONT-ORDER-FLOW-FIXES §3 (the owner, 2026-12-16): on a phone the product page stays after an order, the order in a
 * sheet over it and, once the sheet is closed, a green line above the bar. What the page keeps of that order: enough to
 * show the sheet again, nothing the shopper typed.
 */
export interface PlacedSummary {
  orderNumber: string;
  trackingId: string;
  codAmount: string;
  items: ShopperItem[];
}

/** What a session can hold: the browser's sessionStorage, or a stand-in in a test. */
export interface KeptStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const placedLineKey = (productId: string): string => `lytro-placed-on-${productId}`;

export function summaryOf(order: PlacedOrder): PlacedSummary {
  return {
    orderNumber: order.orderNumber,
    trackingId: order.trackingId,
    codAmount: order.codAmount,
    items: order.items,
  };
}

/** Keeps the order for a reload of the same page in the same tab; a full or blocked store keeps nothing. */
export function keepPlacedLine(store: KeptStore, productId: string, summary: PlacedSummary): void {
  try {
    store.setItem(placedLineKey(productId), JSON.stringify(summary));
  } catch {
    // Private windows and full stores: the line lives as long as the page, which is all it needs.
  }
}

/**
 * The order to show the green line for as the page opens: only a reload brings it back ("until the shopper leaves the
 * page"); any other arrival -- a link, Back, a new visit -- forgets it. `navigation` is the page's navigation type
 * (`reload`, `navigate`, `back_forward`).
 */
export function placedLineOnOpen(
  store: KeptStore,
  productId: string,
  navigation: string | undefined,
): PlacedSummary | null {
  const key = placedLineKey(productId);
  try {
    if (navigation !== 'reload') {
      store.removeItem(key);
      return null;
    }
    const kept = store.getItem(key);
    if (kept === null) return null;
    const parsed = JSON.parse(kept) as Partial<PlacedSummary> | null;
    if (
      parsed === null ||
      typeof parsed.orderNumber !== 'string' ||
      typeof parsed.trackingId !== 'string' ||
      typeof parsed.codAmount !== 'string' ||
      !Array.isArray(parsed.items)
    ) {
      store.removeItem(key);
      return null;
    }
    return {
      orderNumber: parsed.orderNumber,
      trackingId: parsed.trackingId,
      codAmount: parsed.codAmount,
      items: parsed.items,
    };
  } catch {
    return null;
  }
}
