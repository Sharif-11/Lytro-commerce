import 'dotenv/config';
import { randomInt, randomUUID } from 'node:crypto';
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { DeliveryChoice, SAMPLE_PREVIEW_HEADER, type OrderDraftInput } from '@lytronix/validators';
import { AppModule } from '../src/app/app.module';
import { IncompleteOrders } from '../src/modules/orders/services/incomplete-orders';
import { SMS_PROVIDER } from '../src/modules/shared/messaging/tokens';
import { VisitFlush } from '../src/modules/visits/services/visit-flush';
import { listenOn } from './support/bootstrap';
import { prepareTestDatabase } from './support/database';
import { getJson, postJson, sendExact, type HttpResult } from './support/http';
import { errorOf, openShop, staffWith, type ShopClient } from './support/shop-client';
import { SmsCapture } from './support/sms-capture';

// MORE-ORDERS-PLAN MO-4 and MO-6 (PR 2, the owner's decisions of 2026-12-07): অসম্পূর্ণ অর্ডার -- the order form as a
// shopper left it once they typed a valid phone, kept from the storefront's own server only, never from the seller's
// preview, their own people or a shop that takes no order yet; one per phone on the seller's list after 10 quiet
// minutes, settled by an order from the phone, made into an order, dismissed, purged after 7 days -- and the funnel from
// visit to order, counted like the visits and flushed into the day's row.

const ADMIN_URL = process.env['DATABASE_TEST_ADMIN_URL'];
const DB_NAME = 'lytronix_incomplete_orders_test';
const SECRET = 'incomplete-e2e-storefront-secret-0123456789ab';
const API_HOST = 'api.localhost';
const describeIfDatabase = ADMIN_URL ? describe : describe.skip;
vi.setConfig({ testTimeout: 60_000, hookTimeout: 300_000 });

let app: INestApplication;
let port: number;
let admin: pg.Client;
const texts = new SmsCapture();

interface Entry {
  id: string;
  phone: string;
  name: string | null;
  delivery: string | null;
  address: string | null;
  lines: { variantId: string; productName: string; price: string; quantity: number }[];
  total: string;
  pageKind: string;
  channel: string;
  stoppedAt: string;
}

/** A shopper's mark, as the storefront's visitor cookie holds it. */
function visitor(): string {
  return randomUUID().replace(/-/g, '').slice(0, 22);
}

function freshMobile(): string {
  return `017${String(randomInt(10_000_000, 99_999_999))}`;
}

async function storefrontKey(slug: string): Promise<{ key: string; origin: string }> {
  const result = await sendExact(
    port,
    'GET',
    `/api/v1/internal/storefront/context?host=${encodeURIComponent(`${slug}.localhost`)}`,
    undefined,
    { host: 'localhost', 'x-lytro-storefront': SECRET },
  );
  const found = (result.body as { shop: { key: string; origin: string } | null }).shop;
  if (!found) throw new Error('an open shop has a storefront key');
  return found;
}

/** One draft as the storefront's own server sends it, for one shopper behind one address. */
async function draft(
  slug: string,
  body: Partial<OrderDraftInput> & { visitKey: string },
  options: {
    mark?: string;
    vouched?: boolean;
    address?: string;
    extra?: Record<string, string>;
  } = {},
): Promise<HttpResult> {
  const caller = await storefrontKey(slug);
  return sendExact(
    port,
    'POST',
    '/v1/shop/order-drafts',
    { pageKind: 'product', channel: 'facebook', items: [], phone: null, ...body },
    {
      host: API_HOST,
      authorization: `Bearer ${caller.key}`,
      origin: caller.origin,
      'content-type': 'application/json',
      'x-test-visitor': options.address ?? `203.0.113.${String(randomInt(1, 250))}`,
      ...(options.vouched === false
        ? {}
        : { 'x-lytro-storefront': SECRET, 'x-lytro-visitor': options.mark ?? visitor() }),
      ...options.extra,
    },
  );
}

/** A step of the funnel, as the storefront's beacon tells it. */
async function step(slug: string, which: 'form' | 'phone' | 'confirm', mark: string) {
  const caller = await storefrontKey(slug);
  return sendExact(
    port,
    'POST',
    '/v1/shop/visits',
    { pageKind: 'product', channel: 'messenger', step: which },
    {
      host: API_HOST,
      authorization: `Bearer ${caller.key}`,
      origin: caller.origin,
      'content-type': 'application/json',
      'x-test-visitor': `198.51.100.${String(randomInt(1, 250))}`,
      'x-lytro-storefront': SECRET,
      'x-lytro-visitor': mark,
    },
  );
}

/** Past the 10 quiet minutes: the shop's drafts made as if their last change was this long ago. */
async function age(tenantId: string, minutes: number): Promise<void> {
  await admin.query(
    `UPDATE tenant.incomplete_orders SET updated_at = now() - make_interval(mins => $2) WHERE tenant_id = $1`,
    [tenantId, minutes],
  );
}

async function listOf(shop: ShopClient): Promise<Entry[]> {
  const result = await shop.get('/orders/incomplete');
  expect(result.status, JSON.stringify(result.body)).toBe(200);
  return (result.body as { items: Entry[] }).items;
}

async function product(shop: ShopClient, name: string, price: number) {
  const made = await shop.post('/products', {
    name,
    basePrice: price,
    variants: [{ optionIds: [], openingStock: 20 }],
  });
  expect(made.status, JSON.stringify(made.body)).toBe(201);
  const body = made.body as { id: string; variants: { id: string }[] };
  return { id: body.id, variantId: body.variants[0]?.id ?? '' };
}

let mirpur: number | null = null;
async function thana(shop: ShopClient): Promise<number> {
  if (mirpur !== null) return mirpur;
  const locations = (await shop.get('/locations')).body as {
    zillas: { nameEn: string; thanas: { id: number; nameEn: string }[] }[];
  };
  mirpur =
    locations.zillas
      .find((zilla) => zilla.nameEn === 'Dhaka')
      ?.thanas.find((each) => each.nameEn === 'Mirpur')?.id ?? null;
  if (mirpur === null) throw new Error('no Mirpur');
  return mirpur;
}

/** A shopper's own order at the storefront, from this phone. */
async function shopperOrder(shop: ShopClient, phone: string, variantId: string): Promise<void> {
  const caller = await storefrontKey(shop.slug);
  const made = await sendExact(
    port,
    'POST',
    '/v1/orders',
    {
      customerName: 'Nusrat Jahan',
      phone,
      locationId: await thana(shop),
      deliveryAddress: 'House 5, Road 10',
      items: [{ variantId, quantity: 1 }],
    },
    {
      host: API_HOST,
      authorization: `Bearer ${caller.key}`,
      origin: caller.origin,
      'content-type': 'application/json',
      'idempotency-key': randomUUID(),
      'x-test-visitor': `192.0.2.${String(randomInt(1, 250))}`,
      'x-lytro-storefront': SECRET,
      'x-lytro-visitor': visitor(),
    },
  );
  expect(made.status, JSON.stringify(made.body)).toBe(201);
}

describeIfDatabase('incomplete orders and the funnel (MORE-ORDERS-PLAN MO-4, MO-6)', () => {
  beforeAll(async () => {
    if (!ADMIN_URL) return;
    const urls = await prepareTestDatabase(ADMIN_URL, DB_NAME);
    process.env['DATABASE_URL'] = urls.appDbUrl;
    process.env['OTP_SECRET'] = 'incomplete-e2e-otp-secret-0123456789abcdefg';
    process.env['PLATFORM_DOMAIN'] = 'localhost';
    process.env['STOREFRONT_SECRET'] = SECRET;
    admin = new pg.Client({ connectionString: urls.adminDbUrl });
    await admin.connect();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SMS_PROVIDER)
      .useValue(texts.provider)
      .compile();
    ({ app, port } = await listenOn(moduleRef));
  });

  afterAll(async () => {
    await app.close();
    await admin.end();
    delete process.env['STOREFRONT_SECRET'];
  });

  it('keeps a draft once the phone is valid, read from the catalogue, shown after 10 quiet minutes, one per phone', async () => {
    const shop = await openShop(port, texts, 'inc-keep');
    const kurti = await product(shop, 'Chikankari kurti', 1250);
    const phone = freshMobile();
    // No valid phone yet: nothing kept.
    const first = randomUUID();
    expect((await draft(shop.slug, { visitKey: first, phone: '01712' })).status).toBe(400);
    const kept = await draft(shop.slug, {
      visitKey: first,
      phone,
      name: 'Nusrat Jahan',
      delivery: DeliveryChoice.Inside,
      address: 'House 5, Road 10',
      items: [{ variantId: kurti.variantId, quantity: 2 }],
    });
    expect(kept.status, JSON.stringify(kept.body)).toBe(200);
    // Not yet: the shopper may still be ordering.
    expect(await listOf(shop)).toEqual([]);
    // The same phone on another visit later: one row on the list, the newest.
    await draft(shop.slug, {
      visitKey: randomUUID(),
      phone: `+88${phone}`,
      pageKind: 'checkout',
      channel: 'messenger',
      items: [{ variantId: kurti.variantId, quantity: 1 }],
      confirmTapped: true,
    });
    await age(shop.tenantId, 11);
    await admin.query(
      `UPDATE tenant.incomplete_orders SET updated_at = updated_at - interval '1 minute' WHERE tenant_id = $1 AND visit_key = $2`,
      [shop.tenantId, first],
    );
    const items = await listOf(shop);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      phone,
      pageKind: 'checkout',
      channel: 'messenger',
      stoppedAt: 'confirm',
      total: '1250.00',
    });
    expect(items[0]?.lines).toEqual([
      expect.objectContaining({
        variantId: kurti.variantId,
        productName: 'Chikankari kurti',
        quantity: 1,
      }),
    ]);
    const one = await shop.get(`/orders/incomplete/${items[0]?.id ?? ''}`);
    expect(one.status).toBe(200);
    // Home's row counts it.
    const home = (await shop.get('/home')).body as { incompleteOrders: number | null };
    expect(home.incompleteOrders).toBe(1);
  });

  it("a cleared phone takes the visit's draft back", async () => {
    const shop = await openShop(port, texts, 'inc-clear');
    const visitKey = randomUUID();
    await draft(shop.slug, { visitKey, phone: freshMobile() });
    await draft(shop.slug, { visitKey, phone: null });
    await age(shop.tenantId, 11);
    expect(await listOf(shop)).toEqual([]);
    const rows = await admin.query('SELECT 1 FROM tenant.incomplete_orders WHERE tenant_id = $1', [
      shop.tenantId,
    ]);
    expect(rows.rowCount).toBe(0);
  });

  it("keeps nothing the storefront didn't vouch for, from the seller's preview, their own people, or a shop whose orders are paused", async () => {
    const shop = await openShop(port, texts, 'inc-never');
    const phone = freshMobile();
    await draft(shop.slug, { visitKey: randomUUID(), phone }, { vouched: false });
    await draft(
      shop.slug,
      { visitKey: randomUUID(), phone },
      { extra: { [SAMPLE_PREVIEW_HEADER]: '1' } },
    );
    const me = await getJson(port, '/me', shop.headers());
    const member = [me.headers['set-cookie'] ?? []]
      .flat()
      .find((each) => each.startsWith('lytro_member='));
    const marker = (member ?? '').split(';')[0]?.slice('lytro_member='.length) ?? '';
    expect(marker).not.toBe('');
    await draft(shop.slug, { visitKey: randomUUID(), phone, member: marker });
    const paused = await openShop(port, texts, 'inc-paused');
    // OPERATOR-CREATED-SHOPS-PLAN CS-10: a shop Lytro made takes no order until its seller first signs in.
    const operator = await admin.query<{ id: string }>(
      "INSERT INTO control.operator_accounts (email, password_hash) VALUES ($1, 'unused') RETURNING id",
      [`inc.${randomUUID().slice(0, 8)}@lytronix.internal`],
    );
    await admin.query(
      `INSERT INTO control.operator_created_shops (tenant_id, created_by, plan_id, plan_days, orders_paused)
       VALUES ($1, $2, (SELECT id FROM control.plans WHERE name = 'Starter'), 30, true)`,
      [paused.tenantId, operator.rows[0]?.id],
    );
    await draft(paused.slug, { visitKey: randomUUID(), phone });
    for (const tenantId of [shop.tenantId, paused.tenantId]) {
      const rows = await admin.query(
        'SELECT 1 FROM tenant.incomplete_orders WHERE tenant_id = $1',
        [tenantId],
      );
      expect(rows.rowCount).toBe(0);
    }
  });

  it('holds a phone to 5 new drafts a day and a shopper to 20 calls a minute', async () => {
    const shop = await openShop(port, texts, 'inc-limits');
    const phone = freshMobile();
    for (let i = 0; i < 6; i += 1) {
      await draft(shop.slug, { visitKey: randomUUID(), phone });
    }
    const perPhone = await admin.query(
      'SELECT 1 FROM tenant.incomplete_orders WHERE tenant_id = $1 AND phone = $2',
      [shop.tenantId, phone],
    );
    expect(perPhone.rowCount).toBe(5);
    const busy = await openShop(port, texts, 'inc-busy');
    const mark = visitor();
    for (let i = 0; i < 21; i += 1) {
      await draft(
        busy.slug,
        { visitKey: randomUUID(), phone: freshMobile() },
        { mark, address: '198.51.100.9' },
      );
    }
    const kept = await admin.query('SELECT 1 FROM tenant.incomplete_orders WHERE tenant_id = $1', [
      busy.tenantId,
    ]);
    expect(kept.rowCount).toBe(20);
  });

  it("a shopper's own order from the phone settles it", async () => {
    const shop = await openShop(port, texts, 'inc-settle');
    const saree = await product(shop, 'Printed saree', 1850);
    const phone = freshMobile();
    await draft(shop.slug, {
      visitKey: randomUUID(),
      phone,
      items: [{ variantId: saree.variantId, quantity: 1 }],
    });
    await age(shop.tenantId, 15);
    expect(await listOf(shop)).toHaveLength(1);
    await shopperOrder(shop, phone, saree.variantId);
    expect(await listOf(shop)).toEqual([]);
  });

  it('Make the order: an order with fromIncompleteId settles it and counts as made from the list', async () => {
    const shop = await openShop(port, texts, 'inc-make');
    const kurti = await product(shop, 'Kurti', 900);
    const phone = freshMobile();
    await draft(shop.slug, {
      visitKey: randomUUID(),
      phone,
      items: [{ variantId: kurti.variantId, quantity: 1 }],
    });
    await age(shop.tenantId, 20);
    const [entry] = await listOf(shop);
    const made = await postJson(
      port,
      '/orders',
      {
        customerName: 'Nusrat',
        phone: `+88${phone}`,
        locationId: await thana(shop),
        deliveryAddress: 'House 5',
        items: [{ variantId: kurti.variantId, quantity: 1 }],
        fromIncompleteId: entry?.id,
      },
      shop.headers({ 'idempotency-key': randomUUID() }),
    );
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    expect(await listOf(shop)).toEqual([]);
    const converted = await admin.query<{ converted_order_id: string | null }>(
      'SELECT converted_order_id FROM tenant.incomplete_orders WHERE id = $1',
      [entry?.id],
    );
    expect(converted.rows[0]?.converted_order_id).toBe((made.body as { id: string }).id);
    // Another shop's entry named on an order marks nothing, and the order is made all the same.
    const other = await openShop(port, texts, 'inc-make-other');
    const shirt = await product(other, 'Shirt', 500);
    const elsewhere = await postJson(
      port,
      '/orders',
      {
        customerName: 'Rafi',
        phone: freshMobile(),
        locationId: await thana(other),
        deliveryAddress: 'Road 1',
        items: [{ variantId: shirt.variantId, quantity: 1 }],
        fromIncompleteId: entry?.id,
      },
      other.headers({ 'idempotency-key': randomUUID() }),
    );
    expect(elsewhere.status, JSON.stringify(elsewhere.body)).toBe(201);
  });

  it("Dismiss removes the phone's drafts; another shop's or a gone one is not found", async () => {
    const shop = await openShop(port, texts, 'inc-dismiss');
    const phone = freshMobile();
    await draft(shop.slug, { visitKey: randomUUID(), phone });
    await draft(shop.slug, { visitKey: randomUUID(), phone });
    await draft(shop.slug, { visitKey: randomUUID(), phone: freshMobile() });
    await age(shop.tenantId, 30);
    const items = await listOf(shop);
    expect(items).toHaveLength(2);
    const target = items.find((each) => each.phone === phone);
    const other = await openShop(port, texts, 'inc-foreign');
    const foreign = await other.delete(`/orders/incomplete/${target?.id ?? ''}`);
    expect(foreign.status).toBe(404);
    expect(errorOf(foreign).code).toBe('not_found');
    expect((await other.get(`/orders/incomplete/${target?.id ?? ''}`)).status).toBe(404);
    const gone = await shop.delete(`/orders/incomplete/${target?.id ?? ''}`);
    expect(gone.status, JSON.stringify(gone.body)).toBe(200);
    const left = await admin.query(
      'SELECT 1 FROM tenant.incomplete_orders WHERE tenant_id = $1 AND phone = $2',
      [shop.tenantId, phone],
    );
    expect(left.rowCount).toBe(0);
    expect(await listOf(shop)).toHaveLength(1);
    expect((await shop.delete(`/orders/incomplete/${target?.id ?? ''}`)).status).toBe(404);
    expect((await shop.get(`/orders/incomplete/${randomUUID()}`)).status).toBe(404);
  });

  it('orders:read sees the list and one; only orders:manage dismisses; without orders:read, neither', async () => {
    const shop = await openShop(port, texts, 'inc-staff');
    await draft(shop.slug, { visitKey: randomUUID(), phone: freshMobile() });
    await age(shop.tenantId, 12);
    const [entry] = await listOf(shop);
    const reader = await staffWith(port, texts, admin, shop, ['orders:read']);
    expect((await getJson(port, '/orders/incomplete', reader)).status).toBe(200);
    expect((await getJson(port, `/orders/incomplete/${entry?.id ?? ''}`, reader)).status).toBe(200);
    const refused = await sendExact(
      port,
      'DELETE',
      `/orders/incomplete/${entry?.id ?? ''}`,
      undefined,
      reader,
    );
    expect(refused.status).toBe(403);
    // Starter seats one staff member: the one without orders:read is another shop's.
    const elsewhere = await openShop(port, texts, 'inc-staff-other');
    const stranger = await staffWith(port, texts, admin, elsewhere, ['products:read']);
    expect((await getJson(port, '/orders/incomplete', stranger)).status).toBe(403);
    const home = (await getJson(port, '/home', stranger)).body as {
      incompleteOrders: number | null;
      funnel: unknown;
    };
    expect(home.incompleteOrders).toBeNull();
    expect(home.funnel).toBeNull();
  });

  it('purges drafts untouched for 7 days', async () => {
    const shop = await openShop(port, texts, 'inc-purge');
    await draft(shop.slug, { visitKey: randomUUID(), phone: freshMobile() });
    await draft(shop.slug, { visitKey: randomUUID(), phone: freshMobile() });
    await admin.query(
      `UPDATE tenant.incomplete_orders SET updated_at = now() - interval '8 days'
       WHERE id = (SELECT id FROM tenant.incomplete_orders WHERE tenant_id = $1 LIMIT 1)`,
      [shop.tenantId],
    );
    const removed = await app.get(IncompleteOrders).purge(new Date());
    expect(removed).toBeGreaterThanOrEqual(1);
    const left = await admin.query('SELECT 1 FROM tenant.incomplete_orders WHERE tenant_id = $1', [
      shop.tenantId,
    ]);
    expect(left.rowCount).toBe(1);
  });

  it("counts the funnel's people per step, live on Home and the console, then flushed into the day's row", async () => {
    const shop = await openShop(port, texts, 'inc-funnel');
    const [one, two] = [visitor(), visitor()];
    for (const mark of [one, two]) {
      expect((await step(shop.slug, 'form', mark)).body).toEqual({ counted: true, self: false });
    }
    await step(shop.slug, 'form', one);
    await step(shop.slug, 'phone', one);
    await step(shop.slug, 'confirm', one);
    const home = (await shop.get('/home')).body as {
      funnel: { today: Record<string, number>; week: Record<string, number> } | null;
    };
    expect(home.funnel?.today).toMatchObject({ form: 2, phone: 1, confirm: 1, orders: 0 });
    expect(home.funnel?.week).toMatchObject({ form: 2, phone: 1, confirm: 1 });
    await app.get(VisitFlush).flush(new Date());
    const rows = await admin.query<Record<string, number>>(
      'SELECT form_people, phone_people, confirm_people FROM control.shop_visit_days WHERE tenant_id = $1',
      [shop.tenantId],
    );
    expect(rows.rows).toEqual([{ form_people: 2, phone_people: 1, confirm_people: 1 }]);
    // Read again after the flush: the same.
    const after = (await shop.get('/home')).body as { funnel: { today: Record<string, number> } };
    expect(after.funnel.today).toMatchObject({ form: 2, phone: 1, confirm: 1 });
  });
});
