import 'dotenv/config';
import { createHash, randomInt, randomUUID } from 'node:crypto';
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app/app.module';
import { ClientIp } from '../src/common/client-ip';
import { headerValue, type HttpRequest } from '../src/common/http';
import type { MetaShopJob } from '../src/modules/meta-signals/types/meta-signals';
import { MetaPurchaseSender } from '../src/modules/public-api/services/meta-purchase-sender';
import { MetaShopEventSender } from '../src/modules/public-api/services/meta-shop-event-sender';
import type {
  MetaConversions,
  MetaServerEvent,
} from '../src/modules/shared/meta-conversions/ports/meta-conversions';
import { META_CONVERSIONS } from '../src/modules/shared/meta-conversions/tokens';
import { SMS_PROVIDER } from '../src/modules/shared/messaging/tokens';
import { listenOn } from './support/bootstrap';
import { prepareTestDatabase } from './support/database';
import { sendExact, type HttpResult } from './support/http';
import { openShop, type ShopClient } from './support/shop-client';
import { SmsCapture } from './support/sms-capture';

// MORE-ORDERS-PLAN MO-1, MO-2 (the owner, 2026-12-01): what a shop's own Meta pixel hears from the server -- the buyer
// matched by what the storefront passed on, an order's later news once each, and a shopper's AddToCart copied.

const ADMIN_URL = process.env['DATABASE_TEST_ADMIN_URL'];
const DB_NAME = 'lytronix_meta_shop_events_test';
const describeIfDatabase = ADMIN_URL ? describe : describe.skip;
const SECRET = 'meta-shop-events-e2e-secret-0123456789abcd';
const API_HOST = 'api.localhost';
const MARK = 'AbCdEfGhIjKlMnOpQrStUv';
const FBP = 'fb.1.1764560000000.1234567890';
const FBC = 'fb.1.1764560000000.IwAR0abcdef';

const visitorIp = {
  resolve(request: HttpRequest): string | null {
    return headerValue(request.headers['x-test-visitor']) ?? request.ip ?? null;
  },
  context(request: HttpRequest): { userAgent: string | null; ip: string | null } {
    return {
      userAgent: headerValue(request.headers['user-agent']) ?? null,
      ip: visitorIp.resolve(request),
    };
  },
};

class MetaCapture implements MetaConversions {
  readonly sent: { pixelId: string; events: MetaServerEvent[] }[] = [];
  send(pixelId: string, _token: string, events: MetaServerEvent[]): Promise<void> {
    this.sent.push({ pixelId, events });
    return Promise.resolve();
  }
}

let app: INestApplication;
let port: number;
let admin: pg.Client;
const texts = new SmsCapture();
const meta = new MetaCapture();

beforeAll(async () => {
  if (!ADMIN_URL) return;
  const urls = await prepareTestDatabase(ADMIN_URL, DB_NAME);
  process.env['DATABASE_URL'] = urls.appDbUrl;
  process.env['OTP_SECRET'] = 'meta-shop-events-e2e-otp-secret-0123456789';
  process.env['PLATFORM_DOMAIN'] = 'localhost';
  process.env['STOREFRONT_SECRET'] = SECRET;
  admin = new pg.Client({ connectionString: urls.adminDbUrl });
  await admin.connect();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(SMS_PROVIDER)
    .useValue(texts.provider)
    .overrideProvider(ClientIp)
    .useValue(visitorIp)
    .overrideProvider(META_CONVERSIONS)
    .useValue(meta)
    .compile();
  ({ app, port } = await listenOn(moduleRef));
});

afterAll(async () => {
  if (!ADMIN_URL) return;
  delete process.env['STOREFRONT_SECRET'];
  await app.close();
  await admin.end();
});

beforeEach(() => {
  meta.sent.length = 0;
});

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

interface Caller {
  key: string;
  origin: string;
}

/** The key Lytro keeps for the shop's storefront, as the storefront's own server reads it. */
async function storefrontKey(shop: ShopClient): Promise<Caller> {
  const result = await sendExact(
    port,
    'GET',
    `/api/v1/internal/storefront/context?host=${encodeURIComponent(`${shop.slug}.localhost`)}`,
    undefined,
    { host: 'localhost', 'x-lytro-storefront': SECRET },
  );
  const found = (result.body as { shop: { key: string; origin: string } | null }).shop;
  if (!found) throw new Error('an open shop has a storefront key');
  return { key: found.key, origin: found.origin };
}

/** What the storefront's own server passes on of a shopper's browser. */
const SHOPPER = {
  'x-lytro-storefront': SECRET,
  'x-lytro-visitor': MARK,
  'x-lytro-shopper-ua': 'Mozilla/5.0 (Linux; Android 14)',
  'x-lytro-fbp': FBP,
  'x-lytro-fbc': FBC,
  'x-lytro-page': 'https://shop.example/p/lamp?phone=01711234567',
  'x-test-visitor': '203.0.113.7',
};

function call(
  caller: Caller,
  path: string,
  payload: unknown,
  extra: Record<string, string> = {},
): Promise<HttpResult> {
  return sendExact(port, 'POST', path, payload, {
    host: API_HOST,
    authorization: `Bearer ${caller.key}`,
    origin: caller.origin,
    'content-type': 'application/json',
    ...extra,
  });
}

async function product(shop: ShopClient): Promise<string> {
  const made = await shop.post('/products', {
    name: 'Lamp',
    basePrice: 300,
    variants: [{ optionIds: [], openingStock: 20 }],
  });
  expect(made.status, JSON.stringify(made.body)).toBe(201);
  return (made.body as { variants: { id: string }[] }).variants[0]?.id ?? '';
}

async function thana(shop: ShopClient): Promise<number> {
  const found = (
    (await shop.get('/locations')).body as {
      zillas: { nameEn: string; thanas: { id: number; nameEn: string }[] }[];
    }
  ).zillas
    .find((row) => row.nameEn === 'Dhaka')
    ?.thanas.find((row) => row.nameEn === 'Mirpur');
  if (!found) throw new Error('no Mirpur');
  return found.id;
}

async function place(
  shop: ShopClient,
  caller: Caller,
  variantId: string,
): Promise<{ trackingId: string; purchaseEventId: string }> {
  const made = await call(
    caller,
    '/v1/orders',
    {
      customerName: 'Rahima Akter',
      phone: `017${String(randomInt(10_000_000, 99_999_999))}`,
      locationId: await thana(shop),
      deliveryAddress: 'House 12, Road 3',
      items: [{ variantId, quantity: 2 }],
    },
    { ...SHOPPER, 'idempotency-key': randomUUID() },
  );
  expect(made.status, JSON.stringify(made.body)).toBe(201);
  return made.body as { trackingId: string; purchaseEventId: string };
}

async function orderIdOf(trackingId: string): Promise<string> {
  const { rows } = await admin.query<{ id: string }>(
    'SELECT id FROM tenant.orders WHERE tracking_id = $1',
    [trackingId],
  );
  return rows[0]?.id ?? '';
}

async function shopJobs(tenantId: string): Promise<MetaShopJob[]> {
  const { rows } = await admin.query<{ payload: MetaShopJob }>(
    `SELECT payload FROM control.job_outbox WHERE queue_name = 'meta_shop_event' AND payload->>'tenantId' = $1
     ORDER BY id`,
    [tenantId],
  );
  return rows.map((row) => row.payload);
}

async function sendingShop(prefix: string): Promise<ShopClient> {
  const shop = await openShop(port, texts, prefix);
  const set = await shop.put('/ad-tracking', {
    metaPixelId: '1234567890',
    conversionsApiToken: 'EAAB-test-token-value',
  });
  expect(set.status, JSON.stringify(set.body)).toBe(200);
  return shop;
}

describeIfDatabase(
  "the buyer of a shopper's order, as the storefront passed them on (MO-1)",
  () => {
    it('keeps their match with the order and names them by it in the purchase', async () => {
      const shop = await sendingShop('mse');
      const variantId = await product(shop);
      const caller = await storefrontKey(shop);
      const made = await place(shop, caller, variantId);
      const orderId = await orderIdOf(made.trackingId);
      const { rows } = await admin.query<{ fbp: string; external_id: string; page_url: string }>(
        'SELECT fbp, external_id, page_url FROM control.meta_order_matches WHERE order_id = $1',
        [orderId],
      );
      expect(rows).toEqual([
        { fbp: FBP, external_id: sha256(MARK), page_url: 'https://shop.example/p/lamp' },
      ]);
      await app.get(MetaPurchaseSender).send({ tenantId: shop.tenantId, orderId });
      expect(meta.sent[0]?.events[0]).toMatchObject({
        event_name: 'Purchase',
        event_id: made.purchaseEventId,
        event_source_url: 'https://shop.example/p/lamp',
        user_data: {
          country: [sha256('bd')],
          external_id: [sha256(MARK)],
          client_ip_address: '203.0.113.7',
          client_user_agent: 'Mozilla/5.0 (Linux; Android 14)',
          fbp: FBP,
          fbc: FBC,
        },
        custom_data: { num_items: 2, contents: [{ id: variantId, quantity: 2 }] },
      });
    });

    it('keeps nothing for a shop that sends no server events, so its orders tell Meta no news', async () => {
      const shop = await openShop(port, texts, 'mse');
      const variantId = await product(shop);
      const made = await place(shop, await storefrontKey(shop), variantId);
      const orderId = await orderIdOf(made.trackingId);
      const { rows } = await admin.query(
        'SELECT 1 FROM control.meta_order_matches WHERE order_id = $1',
        [orderId],
      );
      expect(rows).toEqual([]);
      const confirmed = await shop.post(`/orders/${orderId}/calls`, { outcome: 'confirmed' });
      expect(confirmed.status, JSON.stringify(confirmed.body)).toBe(200);
      expect(await shopJobs(shop.tenantId)).toEqual([]);
    });
  },
);

describeIfDatabase("an order's news told to the shop's pixel, once each (MO-2)", () => {
  it('tells of its confirming and its cancelling once, as the purchase named the buyer', async () => {
    const shop = await sendingShop('mse');
    const variantId = await product(shop);
    const made = await place(shop, await storefrontKey(shop), variantId);
    const orderId = await orderIdOf(made.trackingId);
    const confirmed = await shop.post(`/orders/${orderId}/calls`, { outcome: 'confirmed' });
    expect(confirmed.status, JSON.stringify(confirmed.body)).toBe(200);
    // A second confirming call changes nothing, so tells nothing.
    await shop.post(`/orders/${orderId}/calls`, { outcome: 'confirmed' });
    const cancelled = await shop.post(`/orders/${orderId}/cancel`, {
      reason: 'customer_cancelled',
    });
    expect(cancelled.status, JSON.stringify(cancelled.body)).toBeLessThan(300);
    const jobs = await shopJobs(shop.tenantId);
    expect(jobs.map((job) => (job.kind === 'news' ? job.news : job.kind))).toEqual([
      'confirmed',
      'cancelled',
    ]);
    const sender = app.get(MetaShopEventSender);
    for (const job of jobs) await sender.send(job);
    const events = meta.sent.flatMap((sent) => sent.events);
    expect(events.map((event) => [event.event_name, event.event_id])).toEqual([
      ['OrderConfirmed', `confirmed-${made.trackingId}`],
      ['OrderCancelled', `cancelled-${made.trackingId}`],
    ]);
    expect(events[0]?.user_data).toMatchObject({ fbp: FBP, external_id: [sha256(MARK)] });
    const { rows } = await admin.query<{ action: string }>(
      `SELECT action FROM tenant.ad_tracking_credential_uses WHERE tenant_id = $1 ORDER BY at, id`,
      [shop.tenantId],
    );
    expect(rows.map((row) => row.action)).toEqual(['order_news_sent', 'order_news_sent']);
  });
});

describeIfDatabase("a shopper's AddToCart copied from the browser (MO-1)", () => {
  const event = (variantId: string) => ({
    event: 'AddToCart',
    eventId: 'b1c2d3e4-f5a6-4b7c-8d9e-0f1a2b3c4d5e',
    contents: [{ id: variantId, quantity: 1 }],
    value: 300,
    numItems: 1,
  });

  it('queues a copy under the browser event ID and sends it with the shopper, for a sending shop only', async () => {
    const shop = await sendingShop('mse');
    const variantId = await product(shop);
    const caller = await storefrontKey(shop);
    const answer = await call(caller, '/v1/shop/meta-events', event(variantId), SHOPPER);
    expect(answer.status, JSON.stringify(answer.body)).toBe(200);
    const jobs = await shopJobs(shop.tenantId);
    expect(jobs).toHaveLength(1);
    await app.get(MetaShopEventSender).send(jobs[0] as MetaShopJob);
    expect(meta.sent[0]?.events[0]).toMatchObject({
      event_name: 'AddToCart',
      event_id: 'b1c2d3e4-f5a6-4b7c-8d9e-0f1a2b3c4d5e',
      user_data: { fbp: FBP, external_id: [sha256(MARK)], country: [sha256('bd')] },
      custom_data: { value: 300, num_items: 1, content_ids: [variantId] },
    });

    const quiet = await openShop(port, texts, 'mse');
    const quietVariant = await product(quiet);
    const told = await call(
      await storefrontKey(quiet),
      '/v1/shop/meta-events',
      event(quietVariant),
      SHOPPER,
    );
    expect(told.status).toBe(200);
    expect(await shopJobs(quiet.tenantId)).toEqual([]);
  });

  it('refuses an event Meta has no copy for, by its field', async () => {
    const shop = await sendingShop('mse');
    const variantId = await product(shop);
    const answer = await call(
      await storefrontKey(shop),
      '/v1/shop/meta-events',
      { ...event(variantId), event: 'Purchase' },
      SHOPPER,
    );
    expect(answer.status).toBe(400);
    expect(await shopJobs(shop.tenantId)).toEqual([]);
  });
});
