import { describe, expect, it } from 'vitest';
import type { PlacedOrder } from '../src/lib/api/storefront-api';
import {
  type KeptStore,
  keepPlacedLine,
  placedLineKey,
  placedLineOnOpen,
  summaryOf,
} from '../src/lib/order/placed-line';

// STOREFRONT-ORDER-FLOW-FIXES §3 (`of-sheet-closed`): the product page keeps a phone's placed order for the green line,
// back after a reload in the same tab, forgotten on any other arrival.

class MapStore implements KeptStore {
  readonly held = new Map<string, string>();
  getItem(key: string): string | null {
    return this.held.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.held.set(key, value);
  }
  removeItem(key: string): void {
    this.held.delete(key);
  }
}

const order = {
  orderNumber: '261216-0007',
  trackingId: 'K7F2M9QX',
  codAmount: '1380.00',
  items: [{ productName: 'Chikankari kurti', itemTotal: '1250.00' }],
  grandTotal: '1380.00',
  purchaseEventId: 'p-1',
  payment: null,
} as unknown as PlacedOrder;

describe('the placed order kept on its product page', () => {
  it('keeps the number, the tracking ID, the cash and the items, nothing the shopper typed', () => {
    expect(summaryOf(order)).toEqual({
      orderNumber: '261216-0007',
      trackingId: 'K7F2M9QX',
      codAmount: '1380.00',
      items: order.items,
    });
  });

  it('comes back after a reload of the same page', () => {
    const store = new MapStore();
    keepPlacedLine(store, 'p-kurti', summaryOf(order));
    expect(placedLineOnOpen(store, 'p-kurti', 'reload')?.trackingId).toBe('K7F2M9QX');
    // Kept for the next reload too, until the shopper leaves.
    expect(placedLineOnOpen(store, 'p-kurti', 'reload')?.trackingId).toBe('K7F2M9QX');
  });

  it('is forgotten on any other arrival, and is never another product page’s', () => {
    const store = new MapStore();
    keepPlacedLine(store, 'p-kurti', summaryOf(order));
    expect(placedLineOnOpen(store, 'p-saree', 'reload')).toBeNull();
    expect(placedLineOnOpen(store, 'p-kurti', 'navigate')).toBeNull();
    expect(store.held.has(placedLineKey('p-kurti'))).toBe(false);
    keepPlacedLine(store, 'p-kurti', summaryOf(order));
    expect(placedLineOnOpen(store, 'p-kurti', 'back_forward')).toBeNull();
    keepPlacedLine(store, 'p-kurti', summaryOf(order));
    expect(placedLineOnOpen(store, 'p-kurti', undefined)).toBeNull();
  });

  it('drops what it cannot read', () => {
    const store = new MapStore();
    store.setItem(placedLineKey('p-kurti'), '{"trackingId":42}');
    expect(placedLineOnOpen(store, 'p-kurti', 'reload')).toBeNull();
    expect(store.held.has(placedLineKey('p-kurti'))).toBe(false);
    store.setItem(placedLineKey('p-kurti'), 'not json');
    expect(placedLineOnOpen(store, 'p-kurti', 'reload')).toBeNull();
  });

  it('keeps nothing, and says nothing, when the store refuses', () => {
    const refusing: KeptStore = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };
    expect(() => {
      keepPlacedLine(refusing, 'p-kurti', summaryOf(order));
    }).not.toThrow();
    expect(placedLineOnOpen(refusing, 'p-kurti', 'reload')).toBeNull();
  });
});
