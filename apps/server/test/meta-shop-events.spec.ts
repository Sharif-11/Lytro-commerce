import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FulfillmentStatus, OrderHistoryField, StatusOverride } from '@lytronix/validators';
import { StorefrontShopper } from '../src/common/storefront-shopper';
import type { ClientIp } from '../src/common/client-ip';
import { newsOfHistory } from '../src/modules/meta-signals/services/meta-order-news';
import type { OrderLineRecord, OrderRecord } from '../src/modules/orders/types/orders';
import type { AdTrackingService } from '../src/modules/public-api/services/ad-tracking.service';
import {
  browserCopyEventOf,
  orderNewsEventOf,
  purchaseEventOf,
} from '../src/modules/public-api/services/meta-purchase-event';
import { MetaShopEventSender } from '../src/modules/public-api/services/meta-shop-event-sender';
import { MetaShopEvents } from '../src/modules/public-api/services/meta-shop-events';
import type { ShopPixelSender } from '../src/modules/public-api/services/shop-pixel-sender';
import type { JobQueue } from '../src/modules/shared/queue/ports/job-queue';
import { ShopReadyCheck } from '../src/modules/platform-ads/services/shop-ready-check';
import type { PlatformAdEvents } from '../src/modules/platform-ads/services/platform-ad-events';
import type { PlatformAdStore } from '../src/modules/platform-ads/ports/platform-ad-store';

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

const MARK = 'AbCdEfGhIjKlMnOpQrStUv';
const FBP = 'fb.1.1764560000000.1234567890';
const FBC = 'fb.1.1764560000000.IwAR0abc';
const match = {
  visit: {
    ip: '203.0.113.7',
    userAgent: 'Mozilla/5.0 (Linux; Android 14)',
    fbp: FBP,
    fbc: FBC,
    pageUrl: 'https://rahim.lytro.app/p/abc',
  },
  externalId: sha256(MARK),
};

const order = {
  id: 'f2b0c3d4-0000-4000-8000-000000000001',
  orderNumber: '261201-0007',
  trackingId: 'AB3XK9QZ',
  grandTotal: '1270.00',
  customerPhone: '01711234567',
  createdAt: new Date('2026-12-01T10:00:00Z'),
  locationId: 1,
} as unknown as OrderRecord;
const lines = [
  { variantId: 'a1b2c3d4-0000-4000-8000-000000000002', quantity: '2' },
  { variantId: null, quantity: '1' },
] as unknown as OrderLineRecord[];

describe('the news an order history row tells Meta of (MO-2)', () => {
  it('is a confirming, a whole delivery or a cancelling, and nothing else', () => {
    expect(newsOfHistory({ field: OrderHistoryField.Confirmed, newValue: 'confirmed' })).toBe(
      'confirmed',
    );
    expect(
      newsOfHistory({
        field: OrderHistoryField.FulfillmentStatus,
        newValue: FulfillmentStatus.Delivered,
      }),
    ).toBe('delivered');
    expect(
      newsOfHistory({
        field: OrderHistoryField.StatusOverride,
        newValue: StatusOverride.Cancelled,
      }),
    ).toBe('cancelled');
    // A partial delivery, a return, a hold and a payment are no news to Meta.
    for (const row of [
      {
        field: OrderHistoryField.FulfillmentStatus,
        newValue: FulfillmentStatus.PartiallyDelivered,
      },
      { field: OrderHistoryField.FulfillmentStatus, newValue: FulfillmentStatus.Returned },
      { field: OrderHistoryField.StatusOverride, newValue: StatusOverride.Hold },
      { field: OrderHistoryField.PaymentStatus, newValue: 'paid' },
      { field: OrderHistoryField.Return, newValue: '1' },
    ]) {
      expect(newsOfHistory(row)).toBeNull();
    }
  });
});

describe("a shop's server events as Meta takes them (MO-1, MO-2)", () => {
  it('names the buyer of a purchase by what the order kept, and the country, with the items counted', () => {
    const event = purchaseEventOf(order, lines, 'Dhaka', match);
    expect(event).toMatchObject({
      event_name: 'Purchase',
      action_source: 'website',
      event_source_url: 'https://rahim.lytro.app/p/abc',
      user_data: {
        ph: [sha256('8801711234567')],
        ct: [sha256('dhaka')],
        country: [sha256('bd')],
        external_id: [sha256(MARK)],
        client_ip_address: '203.0.113.7',
        client_user_agent: 'Mozilla/5.0 (Linux; Android 14)',
        fbp: FBP,
        fbc: FBC,
      },
      custom_data: {
        currency: 'BDT',
        value: 1270,
        content_type: 'product',
        content_ids: ['a1b2c3d4-0000-4000-8000-000000000002'],
        contents: [{ id: 'a1b2c3d4-0000-4000-8000-000000000002', quantity: 2 }],
        num_items: 2,
        order_id: '261201-0007',
      },
    });
  });

  it('still sends a purchase with no kept visit, by the phone, district and country alone', () => {
    const event = purchaseEventOf(order, lines, null);
    expect(event.user_data).toEqual({ ph: [sha256('8801711234567')], country: [sha256('bd')] });
    expect(event.event_source_url).toBeUndefined();
  });

  it("tells an order's news once per order and news, as the purchase's buyer", () => {
    const time = Math.floor(Date.parse('2026-12-03T08:00:00Z') / 1000);
    expect(orderNewsEventOf('delivered', time, order, lines, 'Dhaka', match)).toMatchObject({
      event_name: 'OrderDelivered',
      event_time: time,
      event_id: 'delivered-AB3XK9QZ',
      user_data: { ph: [sha256('8801711234567')], fbp: FBP, external_id: [sha256(MARK)] },
      custom_data: { value: 1270, num_items: 2 },
    });
    expect(orderNewsEventOf('confirmed', time, order, lines, null, null).event_name).toBe(
      'OrderConfirmed',
    );
    expect(orderNewsEventOf('cancelled', time, order, lines, null, null).event_id).toBe(
      'cancelled-AB3XK9QZ',
    );
  });

  it("copies a browser's AddToCart under its own event ID, with no phone", () => {
    const event = browserCopyEventOf({
      event: 'AddToCart',
      eventId: 'b1c2d3e4-f5a6-4b7c-8d9e-0f1a2b3c4d5e',
      eventTime: 1_764_600_000,
      match,
      contents: [{ id: 'a1b2c3d4-0000-4000-8000-000000000002', quantity: 1 }],
      value: 650,
      numItems: 1,
    });
    expect(event).toMatchObject({
      event_name: 'AddToCart',
      event_id: 'b1c2d3e4-f5a6-4b7c-8d9e-0f1a2b3c4d5e',
      custom_data: {
        value: 650,
        num_items: 1,
        content_ids: ['a1b2c3d4-0000-4000-8000-000000000002'],
      },
    });
    expect(event.user_data.ph).toBeUndefined();
    expect(event.user_data.country).toEqual([sha256('bd')]);
  });
});

describe('the shopper a request names (MO-1)', () => {
  const ip = { resolve: () => '198.51.100.4' } as unknown as ClientIp;
  const queue: JobQueue = { enqueue: () => Promise.resolve() };
  const ads = {} as AdTrackingService;
  const headers = {
    'x-lytro-storefront': 'storefront-secret-0123456789',
    'x-lytro-visitor': MARK,
    'x-lytro-shopper-ua': 'Mozilla/5.0 (iPhone)',
    'x-lytro-fbp': FBP,
    'x-lytro-fbc': 'not-a-meta-cookie',
    'x-lytro-page': 'https://rahim.lytro.app/checkout?phone=01711234567#top',
    'user-agent': 'node',
  };

  it("takes what the storefront's own server passes on, checked and hashed, the page without its query", () => {
    const storefront = new StorefrontShopper({ STOREFRONT_SECRET: 'storefront-secret-0123456789' });
    const events = new MetaShopEvents(storefront, ip, ads, queue);
    expect(events.shopperOf({ headers })).toEqual({
      visit: {
        ip: '198.51.100.4',
        userAgent: 'Mozilla/5.0 (iPhone)',
        fbp: FBP,
        fbc: null,
        pageUrl: 'https://rahim.lytro.app/checkout',
      },
      externalId: sha256(MARK),
    });
  });

  it("trusts none of it from a caller without the storefront's secret, naming it by its own browser", () => {
    const storefront = new StorefrontShopper({ STOREFRONT_SECRET: 'another-secret-0123456789ab' });
    const events = new MetaShopEvents(storefront, ip, ads, queue);
    expect(events.shopperOf({ headers })).toEqual({
      visit: { ip: '198.51.100.4', userAgent: 'node', fbp: null, fbc: null, pageUrl: null },
      externalId: null,
    });
  });
});

describe('sending a queued shop event (MO-1, MO-2)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("lets an event older than Meta's 7 days go, and sends a fresh one", async () => {
    vi.useFakeTimers({ now: new Date('2026-12-10T00:00:00Z') });
    const sent: string[] = [];
    const pixel = {
      sends: () => Promise.resolve(true),
      send: (_tenant: string, events: { event_name: string }[]) => {
        sent.push(...events.map((event) => event.event_name));
        return Promise.resolve();
      },
    } as unknown as ShopPixelSender;
    const sender = new MetaShopEventSender(pixel, {} as never, {} as never, {} as never);
    const job = {
      kind: 'browser' as const,
      tenantId: 't',
      event: 'AddToCart' as const,
      eventId: 'b1c2d3e4-f5a6-4b7c-8d9e-0f1a2b3c4d5e',
      match,
      contents: [{ id: 'a1b2c3d4-0000-4000-8000-000000000002', quantity: 1 }],
      value: 650,
      numItems: 1,
    };
    await sender.send({ ...job, eventTime: Date.parse('2026-12-02T00:00:00Z') / 1000 });
    expect(sent).toEqual([]);
    await sender.send({ ...job, eventTime: Date.parse('2026-12-09T12:00:00Z') / 1000 });
    expect(sent).toEqual(['AddToCart']);
  });
});

describe("Lytro's own ShopReady (the owner, 2026-12-01)", () => {
  function checkWith(ready: boolean, told: boolean) {
    const queued: string[] = [];
    const events = {
      readyTold: () => told,
      productReadyWithin: (_tx: unknown, tenantId: string) => {
        queued.push(tenantId);
        return Promise.resolve();
      },
    } as unknown as PlatformAdEvents;
    const store = { readyWithin: () => Promise.resolve(ready) } as unknown as PlatformAdStore;
    const tx = { transaction: (work: (point: unknown) => Promise<unknown>) => work({}) };
    return { check: new ShopReadyCheck(events, store), queued, tx: tx as never };
  }

  it('is queued once a change leaves the shop with an orderable product, and not asked again once told', async () => {
    const ready = checkWith(true, false);
    await ready.check.afterChangeWithin(ready.tx, 'shop-1');
    expect(ready.queued).toEqual(['shop-1']);
    const notYet = checkWith(false, false);
    await notYet.check.afterChangeWithin(notYet.tx, 'shop-2');
    expect(notYet.queued).toEqual([]);
    const told = checkWith(true, true);
    await told.check.afterChangeWithin(told.tx, 'shop-3');
    expect(told.queued).toEqual([]);
  });
});
