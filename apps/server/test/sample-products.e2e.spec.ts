import 'dotenv/config';
import { randomInt, randomUUID } from 'node:crypto';
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DatabaseConnector, ShopReadinessRepository } from '@lytronix/db';
import {
  SAMPLE_PREVIEW_HEADER,
  SAMPLE_SETS,
  SAMPLE_SET_OF_TYPE,
  sampleProductId,
  sampleVariantId,
} from '@lytronix/validators';
import { AppModule } from '../src/app/app.module';
import { ClientIp } from '../src/common/client-ip';
import { headerValue, type HttpRequest } from '../src/common/http';
import type { MetaShopJob } from '../src/modules/meta-signals/types/meta-signals';
import type { OrderNotifier, PlacedOrderNotice } from '../src/modules/orders/ports/order-notifier';
import { ORDER_NOTIFIER } from '../src/modules/orders/tokens';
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
import { postJson, sendExact, type HttpResult } from './support/http';
import { errorOf, fieldsOf, openShop, type ShopClient } from './support/shop-client';
import { SmsCapture } from './support/sms-capture';

// ONBOARDING-FLOW-DESIGN §7.2, §7.3 (the owner, 2026-11-30), PR B: the sample products a new shop's seller sees in a
// preview of their own storefront. Only that seller's browser, through a short-lived link from a signed-in dashboard
// session, ever gets them; another shop's link or token, an ended one, a signed-out session and every shopper get the
// real shop, and a sample's ID is a variant the shop doesn't have. Ordering samples ends like a real order and saves
// nothing, under the same order limits. Runs only when DATABASE_TEST_ADMIN_URL is set.
const ADMIN_URL = process.env['DATABASE_TEST_ADMIN_URL'];
const DB_NAME = 'lytronix_sample_products_test';
const describeIfDatabase = ADMIN_URL ? describe : describe.skip;
const SECRET = 'sample-products-e2e-secret-0123456789abcdefghij';
const API_HOST = 'api.localhost';

/** Lets a test play several visitors: the address is the `x-test-visitor` header's, else the socket's. */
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

class NoticeCapture implements OrderNotifier {
  readonly sent: PlacedOrderNotice[] = [];
  orderPlaced(notice: PlacedOrderNotice): Promise<void> {
    this.sent.push(notice);
    return Promise.resolve();
  }
}

class MetaCapture implements MetaConversions {
  readonly sent: MetaServerEvent[][] = [];
  send(_pixelId: string, _token: string, events: MetaServerEvent[]): Promise<void> {
    this.sent.push(events);
    return Promise.resolve();
  }
}

let app: INestApplication;
let port: number;
let admin: pg.Client;
let adminUrl = '';
const texts = new SmsCapture();
const notices = new NoticeCapture();
const meta = new MetaCapture();

beforeAll(async () => {
  if (!ADMIN_URL) return;
  const urls = await prepareTestDatabase(ADMIN_URL, DB_NAME);
  process.env['DATABASE_URL'] = urls.appDbUrl;
  process.env['OTP_SECRET'] = 'sample-products-e2e-otp-secret-0123456789ab';
  process.env['PLATFORM_DOMAIN'] = 'localhost';
  process.env['STOREFRONT_SECRET'] = SECRET;
  adminUrl = urls.adminDbUrl;
  admin = new pg.Client({ connectionString: urls.adminDbUrl });
  await admin.connect();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(SMS_PROVIDER)
    .useValue(texts.provider)
    .overrideProvider(ClientIp)
    .useValue(visitorIp)
    .overrideProvider(ORDER_NOTIFIER)
    .useValue(notices)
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
  notices.sent.length = 0;
  meta.sent.length = 0;
});

interface Storefront {
  key: string;
  origin: string;
}
interface PreviewToken {
  token: string;
  expiresAt: string;
}

const CLOTHING = SAMPLE_SETS['clothing'];
const MIXED = SAMPLE_SETS['mixed'];
const HOODIE = 'clothing-kids-hoodie';
/** A sample with choices orders a choice: the hoodie in one of its sizes. */
const HOODIE_SIZE = '4-5-years';
const PANJABI = 'clothing-embroidered-panjabi';

/** The key and website the storefront's own server calls the public API with for this shop. */
async function storefrontOf(shop: ShopClient): Promise<Storefront> {
  const result = await sendExact(
    port,
    'GET',
    `/api/v1/internal/storefront/context?host=${encodeURIComponent(`${shop.slug}.localhost`)}`,
    undefined,
    { host: 'localhost', 'x-lytro-storefront': SECRET },
  );
  const found = (result.body as { shop: Storefront | null }).shop;
  if (!found) throw new Error('an open shop has a storefront key');
  return found;
}

/** A call as the storefront's own server makes it: the shop's key, its website and the storefront's secret. */
function call(
  storefront: Storefront,
  method: 'GET' | 'POST',
  path: string,
  payload: unknown,
  extra: Record<string, string> = {},
): Promise<HttpResult> {
  return sendExact(port, method, path, payload, {
    host: API_HOST,
    authorization: `Bearer ${storefront.key}`,
    origin: storefront.origin,
    'x-lytro-storefront': SECRET,
    'x-test-visitor': '203.0.113.9',
    ...(payload === undefined ? {} : { 'content-type': 'application/json' }),
    ...extra,
  });
}

/** শপটা দেখুন: the dashboard's link, traded by the storefront for the browser's preview token. */
async function previewOf(shop: ShopClient, storefront: Storefront): Promise<string> {
  const link = await shop.post('/samples/preview', {});
  expect(link.status, JSON.stringify(link.body)).toBe(200);
  const opened = await call(storefront, 'POST', '/v1/shop/preview', {
    link: (link.body as PreviewToken).token,
  });
  expect(opened.status, JSON.stringify(opened.body)).toBe(200);
  expect(opened.headers['cache-control']).toBe('no-store');
  return (opened.body as PreviewToken).token;
}

function readPreview(storefront: Storefront, token: string): Promise<HttpResult> {
  return call(storefront, 'GET', '/v1/shop/preview', undefined, { [SAMPLE_PREVIEW_HEADER]: token });
}

async function product(shop: ShopClient, name: string, price: number) {
  const made = await shop.post('/products', {
    name,
    basePrice: price,
    variants: [{ optionIds: [], openingStock: 5 }],
  });
  expect(made.status, JSON.stringify(made.body)).toBe(201);
  const body = made.body as { id: string; variants: { id: string }[] };
  return { id: body.id, variantId: body.variants[0]?.id ?? '' };
}

function shopperForm(items: { variantId: string; quantity: number }[]) {
  return {
    customerName: 'Rahima Akter',
    phone: `017${String(randomInt(10_000_000, 99_999_999))}`,
    deliveryChoice: 'outside',
    deliveryAddress: 'House 12, Road 3, Mirpur, Dhaka',
    source: 'storefront',
    items,
  };
}

async function ordersIn(tenantId: string): Promise<number> {
  const { rows } = await admin.query<{ count: string }>(
    'SELECT count(*) AS count FROM tenant.orders WHERE tenant_id = $1',
    [tenantId],
  );
  return Number(rows[0]?.count ?? 0);
}

async function jobsAbout(tenantId: string): Promise<number> {
  const { rows } = await admin.query<{ count: string }>(
    `SELECT count(*) AS count FROM control.job_outbox WHERE payload::text LIKE '%' || $1 || '%'`,
    [tenantId],
  );
  return Number(rows[0]?.count ?? 0);
}

async function setBusinessType(shop: ShopClient, businessType: string | null): Promise<void> {
  const saved = await shop.put('/business-type', { businessType });
  expect(saved.status, JSON.stringify(saved.body)).toBe(200);
}

describeIfDatabase('the seller-only sample products (ONBOARDING-FLOW-DESIGN §7.2)', () => {
  it('shows them to every new shop, never to one made before they shipped', async () => {
    const fresh = await openShop(port, texts, 'sp-new');
    const me = await fresh.get('/me');
    expect((me.body as { tenant: { sampleProducts: boolean } }).tenant.sampleProducts).toBe(true);
    const { rows } = await admin.query<{ sample_products: string | null }>(
      'SELECT sample_products FROM control.tenants WHERE id = $1',
      [fresh.tenantId],
    );
    expect(rows[0]?.sample_products).toBe('shown');

    // A shop from before this release holds null, and the preview then shows it no samples.
    const older = await openShop(port, texts, 'sp-old');
    await admin.query('UPDATE control.tenants SET sample_products = NULL WHERE id = $1', [
      older.tenantId,
    ]);
    const olderMe = await older.get('/me');
    expect((olderMe.body as { tenant: { sampleProducts: boolean } }).tenant.sampleProducts).toBe(
      false,
    );
    const storefront = await storefrontOf(older);
    const token = await previewOf(older, storefront);
    expect((await readPreview(storefront, token)).body).toEqual({ samples: null });
  });

  it("opens the type's set, swaps it when the type changes, and the mixed set for none or other", async () => {
    const shop = await openShop(port, texts, 'sp-set');
    const storefront = await storefrontOf(shop);
    const token = await previewOf(shop, storefront);
    const read = await readPreview(storefront, token);
    expect(read.status).toBe(200);
    expect(read.headers['cache-control']).toBe('no-store');
    expect(read.body).toEqual({ samples: 'mixed' });
    await setBusinessType(shop, 'clothing');
    expect((await readPreview(storefront, token)).body).toEqual({ samples: 'clothing' });
    await setBusinessType(shop, 'cosmetics');
    expect((await readPreview(storefront, token)).body).toEqual({ samples: 'cosmetics' });
    // The owner, 2026-12-02: every type its own full set, never the mixed one.
    for (const type of Object.keys(SAMPLE_SET_OF_TYPE)) {
      await setBusinessType(shop, type);
      expect((await readPreview(storefront, token)).body, type).toEqual({ samples: type });
    }
    await setBusinessType(shop, 'other');
    expect((await readPreview(storefront, token)).body).toEqual({ samples: 'mixed' });
  });

  it("answers another shop's link or token, a link used as a token, a forged one and a stranger with 404", async () => {
    const shop = await openShop(port, texts, 'sp-iso');
    const other = await openShop(port, texts, 'sp-iso-other');
    const storefront = await storefrontOf(shop);
    const otherFront = await storefrontOf(other);
    const link = ((await shop.post('/samples/preview', {})).body as PreviewToken).token;
    const token = await previewOf(shop, storefront);

    // Another shop's storefront, with this shop's link and token: exactly as one that never was.
    const crossedLink = await call(otherFront, 'POST', '/v1/shop/preview', { link });
    expect(crossedLink.status).toBe(404);
    expect(errorOf(crossedLink).code).toBe('not_found');
    expect((await readPreview(otherFront, token)).status).toBe(404);
    // The link is not the browser's token, nor the token a link.
    expect((await readPreview(storefront, link)).status).toBe(404);
    expect((await call(storefront, 'POST', '/v1/shop/preview', { link: token })).status).toBe(404);
    // A changed signature or claim opens nothing.
    const [body = '', signature = ''] = token.split('.');
    expect((await readPreview(storefront, `${body}.${signature.slice(0, -2)}xx`)).status).toBe(404);
    expect((await readPreview(storefront, 'nonsense')).status).toBe(404);
    // Only the storefront's own server is answered.
    const stranger = await sendExact(port, 'GET', '/v1/shop/preview', undefined, {
      host: API_HOST,
      authorization: `Bearer ${storefront.key}`,
      origin: storefront.origin,
      [SAMPLE_PREVIEW_HEADER]: token,
    });
    expect(stranger.status).toBe(404);
  });

  it('ends with the session it came from: signing out of the dashboard ends the preview', async () => {
    const shop = await openShop(port, texts, 'sp-out');
    const storefront = await storefrontOf(shop);
    const token = await previewOf(shop, storefront);
    expect((await readPreview(storefront, token)).status).toBe(200);
    const out = await postJson(port, '/auth/signout', {}, shop.headers());
    expect(out.status, JSON.stringify(out.body)).toBe(200);
    expect((await readPreview(storefront, token)).status).toBe(404);
  });

  it('prices a sample in the preview as any product is priced, and nowhere else', async () => {
    const shop = await openShop(port, texts, 'sp-price');
    await setBusinessType(shop, 'clothing');
    const storefront = await storefrontOf(shop);
    const token = await previewOf(shop, storefront);
    const hoodie = CLOTHING?.products.find((each) => each.key === HOODIE);
    const items = [{ variantId: sampleVariantId(HOODIE, HOODIE_SIZE), quantity: 2 }];

    const priced = await call(
      storefront,
      'POST',
      '/v1/delivery-estimate',
      { deliveryChoice: 'outside', items },
      { [SAMPLE_PREVIEW_HEADER]: token },
    );
    expect(priced.status, JSON.stringify(priced.body)).toBe(200);
    expect(priced.body).toMatchObject({
      lines: [{ variantId: sampleVariantId(HOODIE, HOODIE_SIZE), onSale: true, available: true }],
      subtotal: ((hoodie?.price ?? 0) * 2).toFixed(2),
      deliveryCharge: '130.00',
      deliverable: true,
    });

    // A shopper -- no preview -- sends the same: a variant the shop doesn't have, as one that never was.
    const plain = await call(storefront, 'POST', '/v1/delivery-estimate', {
      deliveryChoice: 'outside',
      items,
    });
    const unknown = await call(storefront, 'POST', '/v1/delivery-estimate', {
      deliveryChoice: 'outside',
      items: [{ variantId: randomUUID(), quantity: 2 }],
    });
    expect(plain.status).toBe(unknown.status);
    expect((plain.body as { lines: unknown[] }).lines[0]).toMatchObject({
      onSale: false,
      available: false,
      price: null,
    });
    expect({ ...(plain.body as object), lines: [] }).toEqual({
      ...(unknown.body as object),
      lines: [],
    });
  });

  it('ends an order of samples like a real one and saves nothing: no order, message, event or stock', async () => {
    const shop = await openShop(port, texts, 'sp-order');
    await setBusinessType(shop, 'clothing');
    const storefront = await storefrontOf(shop);
    const token = await previewOf(shop, storefront);
    const panjabi = CLOTHING?.products.find((each) => each.key === PANJABI);
    const textsBefore = texts.sent.length;
    const jobsBefore = await jobsAbout(shop.tenantId);

    const made = await call(
      storefront,
      'POST',
      '/v1/orders',
      shopperForm([{ variantId: sampleVariantId(PANJABI, 'xl'), quantity: 1 }]),
      { [SAMPLE_PREVIEW_HEADER]: token, 'idempotency-key': randomUUID() },
    );
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    const placed = made.body as {
      orderNumber: string;
      trackingId: string;
      status: string;
      items: { productName: string; itemTotal: string; thumbnail: string }[];
      subtotal: string;
      deliveryCharge: string;
      codAmount: string;
      payment: unknown;
    };
    expect(placed.orderNumber).toMatch(/^\d{6}-\d{4}$/);
    expect(placed.trackingId).toMatch(/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/);
    expect(placed.status).toBe('pending');
    expect(placed.items).toEqual([
      expect.objectContaining({
        productName: panjabi?.name.bn,
        // Its choice, as a real line keeps a size.
        attributes: [expect.objectContaining({ name: 'সাইজ', value: 'XL', variantDefining: true })],
        itemTotal: (panjabi?.price ?? 0).toFixed(2),
        thumbnail: `/samples/${panjabi?.photo ?? ''}`,
      }),
    ]);
    expect(placed.deliveryCharge).toBe('130.00');
    expect(placed.codAmount).toBe(((panjabi?.price ?? 0) + 130).toFixed(2));
    expect(placed.payment).toBeNull();

    // Nothing at all was saved or sent.
    expect(await ordersIn(shop.tenantId)).toBe(0);
    expect(texts.sent.length).toBe(textsBefore);
    expect(notices.sent).toEqual([]);
    expect(meta.sent).toEqual([]);
    expect(await jobsAbout(shop.tenantId)).toBe(jobsBefore);
    const tracked = await call(storefront, 'GET', `/v1/track/${placed.trackingId}`, undefined);
    expect(tracked.status).toBe(404);
    const home = await shop.get('/home');
    expect(home.status).toBe(200);
  });

  it("orders only the shop's own lines from a mixed cart, the samples dropped unsaid", async () => {
    const shop = await openShop(port, texts, 'sp-mixed');
    const storefront = await storefrontOf(shop);
    const token = await previewOf(shop, storefront);
    const lamp = await product(shop, 'Lamp', 300);
    const sampleKey = MIXED?.products[0]?.key ?? '';

    const made = await call(
      storefront,
      'POST',
      '/v1/orders',
      shopperForm([
        { variantId: sampleVariantId(sampleKey), quantity: 1 },
        { variantId: lamp.variantId, quantity: 1 },
      ]),
      { [SAMPLE_PREVIEW_HEADER]: token, 'idempotency-key': randomUUID() },
    );
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    const placed = made.body as { trackingId: string; items: { productName: string }[] };
    expect(placed.items.map((item) => item.productName)).toEqual(['Lamp']);
    expect(await ordersIn(shop.tenantId)).toBe(1);
    expect(
      (await call(storefront, 'GET', `/v1/track/${placed.trackingId}`, undefined)).status,
    ).toBe(200);
  });

  it('refuses a sample ordered outside a preview exactly as a variant that never was', async () => {
    const shop = await openShop(port, texts, 'sp-plain');
    const storefront = await storefrontOf(shop);
    const sample = await call(
      storefront,
      'POST',
      '/v1/orders',
      shopperForm([{ variantId: sampleVariantId(HOODIE, HOODIE_SIZE), quantity: 1 }]),
      { 'idempotency-key': randomUUID() },
    );
    const never = await call(
      storefront,
      'POST',
      '/v1/orders',
      shopperForm([{ variantId: randomUUID(), quantity: 1 }]),
      { 'idempotency-key': randomUUID() },
    );
    expect(sample.status).toBe(never.status);
    expect(fieldsOf(sample)).toEqual(fieldsOf(never));
    expect(await ordersIn(shop.tenantId)).toBe(0);
    // A sample's product by its link is not found, as one that never was.
    const link = await call(
      storefront,
      'GET',
      `/v1/catalogue/products/${sampleProductId(HOODIE)}`,
      undefined,
    );
    const missing = await call(
      storefront,
      'GET',
      `/v1/catalogue/products/${randomUUID()}`,
      undefined,
    );
    expect(link.status).toBe(404);
    expect(errorOf(link).code).toBe(errorOf(missing).code);
  });

  it("holds sample orders to a shopper's order limit, as real ones", async () => {
    const shop = await openShop(port, texts, 'sp-limit');
    const storefront = await storefrontOf(shop);
    const token = await previewOf(shop, storefront);
    const sampleKey = MIXED?.products[0]?.key ?? '';
    const send = () =>
      call(
        storefront,
        'POST',
        '/v1/orders',
        shopperForm([{ variantId: sampleVariantId(sampleKey), quantity: 1 }]),
        {
          [SAMPLE_PREVIEW_HEADER]: token,
          'idempotency-key': randomUUID(),
          'x-test-visitor': '198.51.100.44',
        },
      );
    for (let order = 0; order < 10; order += 1) {
      expect((await send()).status).toBe(201);
    }
    const eleventh = await send();
    expect(eleventh.status).toBe(429);
    expect(errorOf(eleventh).code).toBe('rate_limited');
    expect(await ordersIn(shop.tenantId)).toBe(0);
  });

  it('removes them for good: the preview and its prices show none, whatever the type becomes', async () => {
    const shop = await openShop(port, texts, 'sp-remove');
    const other = await openShop(port, texts, 'sp-remove-other');
    const storefront = await storefrontOf(shop);
    const token = await previewOf(shop, storefront);

    // Another shop's removal touches nothing of this one.
    expect((await other.delete('/samples')).status).toBe(200);
    expect((await readPreview(storefront, token)).body).toEqual({ samples: 'mixed' });

    const removed = await shop.delete('/samples');
    expect(removed.status, JSON.stringify(removed.body)).toBe(200);
    expect(
      ((await shop.get('/me')).body as { tenant: { sampleProducts: boolean } }).tenant
        .sampleProducts,
    ).toBe(false);
    expect((await readPreview(storefront, token)).body).toEqual({ samples: null });
    await setBusinessType(shop, 'clothing');
    expect((await readPreview(storefront, token)).body).toEqual({ samples: null });
    // Removing again changes nothing.
    expect((await shop.delete('/samples')).status).toBe(200);
    const priced = await call(
      storefront,
      'POST',
      '/v1/delivery-estimate',
      {
        deliveryChoice: 'outside',
        items: [{ variantId: sampleVariantId(HOODIE, HOODIE_SIZE), quantity: 1 }],
      },
      { [SAMPLE_PREVIEW_HEADER]: token },
    );
    expect((priced.body as { lines: { onSale: boolean }[] }).lines[0]?.onSale).toBe(false);
  });

  it("opens a preview only for the shop's own people: a signed-out request is refused", async () => {
    const shop = await openShop(port, texts, 'sp-who');
    const refused = await postJson(
      port,
      '/samples/preview',
      {},
      { host: 'localhost', 'x-lytro-shop': shop.slug },
    );
    expect(refused.status).toBe(401);
  });
});

// MORE-ORDERS-PLAN MO-1, MO-2 (#464) beside ONBOARDING-FLOW-DESIGN §7.2: a shop that tells Meta of its orders and carts
// still tells it nothing of the samples -- no Purchase, order news or cart copy from the seller's preview, no sample line
// in a real order's events, and no ShopReady for a shop whose only products are the samples.
describeIfDatabase('the samples tell Meta nothing (MO-1, MO-2)', () => {
  // What the storefront's own server passes on of the shopper's browser, as Meta matches them.
  const BROWSER = {
    'x-lytro-visitor': 'AbCdEfGhIjKlMnOpQrStUv',
    'x-lytro-shopper-ua': 'Mozilla/5.0 (Linux; Android 14)',
    'x-lytro-fbp': 'fb.1.1764560000000.1234567890',
    'x-lytro-fbc': 'fb.1.1764560000000.IwAR0abcdef',
    'x-lytro-page': 'https://shop.example/p/hoodie',
  };
  const SAMPLE_ID = /5a3c0000-0000-4000-/i;

  /** A new shop, with its samples, that sends its orders and carts to its own Meta pixel. */
  async function sendingShop(prefix: string): Promise<ShopClient> {
    const shop = await openShop(port, texts, prefix);
    const set = await shop.put('/ad-tracking', {
      metaPixelId: '1234567890',
      conversionsApiToken: 'EAAB-test-token-value',
    });
    expect(set.status, JSON.stringify(set.body)).toBe(200);
    return shop;
  }

  async function jobsOf(tenantId: string): Promise<{ queue: string; payload: string }[]> {
    const { rows } = await admin.query<{ queue_name: string; payload: unknown }>(
      `SELECT queue_name, payload FROM control.job_outbox WHERE payload::text LIKE '%' || $1 || '%' ORDER BY id`,
      [tenantId],
    );
    return rows.map((row) => ({ queue: row.queue_name, payload: JSON.stringify(row.payload) }));
  }

  async function matchesOf(tenantId: string): Promise<number> {
    const { rows } = await admin.query<{ count: string }>(
      'SELECT count(*) AS count FROM control.meta_order_matches WHERE tenant_id = $1',
      [tenantId],
    );
    return Number(rows[0]?.count ?? 0);
  }

  it('a sample-only order queues no Purchase, keeps no match and sends no event', async () => {
    const shop = await sendingShop('sp-meta');
    await setBusinessType(shop, 'clothing');
    const storefront = await storefrontOf(shop);
    const token = await previewOf(shop, storefront);
    const before = await jobsOf(shop.tenantId);
    const made = await call(
      storefront,
      'POST',
      '/v1/orders',
      shopperForm([{ variantId: sampleVariantId(HOODIE, HOODIE_SIZE), quantity: 2 }]),
      { ...BROWSER, [SAMPLE_PREVIEW_HEADER]: token, 'idempotency-key': randomUUID() },
    );
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    expect(await ordersIn(shop.tenantId)).toBe(0);
    expect(await jobsOf(shop.tenantId)).toEqual(before);
    expect(await matchesOf(shop.tenantId)).toBe(0);
    expect(meta.sent).toEqual([]);
  });

  it("a mixed cart's real order names only the shop's own line, in its Purchase and its news", async () => {
    const shop = await sendingShop('sp-meta-mix');
    await setBusinessType(shop, 'clothing');
    const storefront = await storefrontOf(shop);
    const token = await previewOf(shop, storefront);
    const lamp = await product(shop, 'Lamp', 300);
    const made = await call(
      storefront,
      'POST',
      '/v1/orders',
      shopperForm([
        { variantId: sampleVariantId(HOODIE, HOODIE_SIZE), quantity: 1 },
        { variantId: lamp.variantId, quantity: 1 },
      ]),
      { ...BROWSER, [SAMPLE_PREVIEW_HEADER]: token, 'idempotency-key': randomUUID() },
    );
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    const { trackingId } = made.body as { trackingId: string };
    const { rows } = await admin.query<{ id: string }>(
      'SELECT id FROM tenant.orders WHERE tracking_id = $1',
      [trackingId],
    );
    const orderId = rows[0]?.id ?? '';
    const confirmed = await shop.post(`/orders/${orderId}/calls`, { outcome: 'confirmed' });
    expect(confirmed.status, JSON.stringify(confirmed.body)).toBe(200);

    const jobs = await jobsOf(shop.tenantId);
    expect(jobs.map((job) => job.queue)).toEqual(
      expect.arrayContaining(['meta_purchase', 'meta_shop_event']),
    );
    for (const job of jobs) expect(job.payload).not.toMatch(SAMPLE_ID);
    await app.get(MetaPurchaseSender).send({ tenantId: shop.tenantId, orderId });
    for (const job of jobs.filter((each) => each.queue === 'meta_shop_event')) {
      await app.get(MetaShopEventSender).send(JSON.parse(job.payload) as MetaShopJob);
    }
    const events = meta.sent.flat();
    expect(events.map((event) => event.event_name)).toEqual(['Purchase', 'OrderConfirmed']);
    expect(events[0]?.custom_data).toMatchObject({
      num_items: 1,
      contents: [{ id: lamp.variantId, quantity: 1 }],
    });
    expect(JSON.stringify(events)).not.toMatch(SAMPLE_ID);
  });

  it("copies no cart event from the seller's preview, nor one that names a sample", async () => {
    const shop = await sendingShop('sp-meta-cart');
    const storefront = await storefrontOf(shop);
    const token = await previewOf(shop, storefront);
    const lamp = await product(shop, 'Lamp', 300);
    const cart = (id: string) => ({
      event: 'AddToCart',
      eventId: randomUUID(),
      contents: [{ id, quantity: 1 }],
      value: 300,
      numItems: 1,
    });
    const before = (await jobsOf(shop.tenantId)).length;
    // From the preview, even the shop's own product: nothing.
    const fromPreview = await call(
      storefront,
      'POST',
      '/v1/shop/meta-events',
      cart(lamp.variantId),
      {
        ...BROWSER,
        [SAMPLE_PREVIEW_HEADER]: token,
      },
    );
    expect(fromPreview.status, JSON.stringify(fromPreview.body)).toBe(200);
    // A sample, from a cart kept after the preview ended: nothing.
    const sample = await call(
      storefront,
      'POST',
      '/v1/shop/meta-events',
      cart(sampleVariantId(HOODIE, HOODIE_SIZE)),
      BROWSER,
    );
    expect(sample.status, JSON.stringify(sample.body)).toBe(200);
    expect((await jobsOf(shop.tenantId)).length).toBe(before);
    // A shopper's own cart with the shop's product is copied, so the two above were held back, not lost.
    const shopper = await call(
      storefront,
      'POST',
      '/v1/shop/meta-events',
      cart(lamp.variantId),
      BROWSER,
    );
    expect(shopper.status).toBe(200);
    expect((await jobsOf(shop.tenantId)).length).toBe(before + 1);
  });

  it('a shop whose only products are the samples is not ready for ShopReady', async () => {
    const shop = await openShop(port, texts, 'sp-ready');
    await setBusinessType(shop, 'clothing');
    const handle = new DatabaseConnector().connect(adminUrl);
    try {
      const readiness = new ShopReadinessRepository();
      expect(await readiness.readyWithin(handle.db, shop.tenantId)).toBe(false);
    } finally {
      await handle.close();
    }
  });
});
