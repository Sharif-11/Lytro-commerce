import 'dotenv/config';
import { randomInt, randomUUID } from 'node:crypto';
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PaygFairUseMode, PlatformSettingKey } from '@lytronix/validators';
import { AppModule } from '../src/app/app.module';
import { PlanLimitOverridesService } from '../src/modules/billing/services/plan-limit-overrides.service';
import { PurchaseService } from '../src/modules/billing/services/purchase.service';
import { UpgradeService } from '../src/modules/billing/services/upgrade.service';
import { GATEWAY_FETCH } from '../src/modules/gateway/tokens';
import type { OrderNotifier, PlacedOrderNotice } from '../src/modules/orders/ports/order-notifier';
import { ORDER_NOTIFIER } from '../src/modules/orders/tokens';
import { PlatformSettingsService } from '../src/modules/platform-settings/services/platform-settings.service';
import { SMS_PROVIDER } from '../src/modules/shared/messaging/tokens';
import { GatewayReconcileTickWorker } from '../src/modules/shared/queue-workers/services/gateway-reconcile-tick-worker';
import { PaymentSessionExpiryTickWorker } from '../src/modules/shared/queue-workers/services/payment-session-expiry-tick-worker';
import { listenOn } from './support/bootstrap';
import { prepareTestDatabase, seedBalance } from './support/database';
import { FakeBkash } from './support/fake-bkash';
import { postJson, sendExact } from './support/http';
import { PrepaidPath, receiptOf, trx } from './support/prepaid-path';
import { errorOf, openShop, staffWith, type ShopClient } from './support/shop-client';
import { SmsCapture } from './support/sms-capture';

// OVER-QUOTA-ORDERS-DESIGN §3 (approved by the owner 2026-12-22): orders past a plan's quota. An order received through
// Lytro (storefront, landing page, public key) counts toward the plan's month -- a trial's whole life -- and past it
// arrives locked and masked; one tap opens it for 1,000 credits, all at once; the shop's switch opens them as they
// arrive while credits last; a verified advance or a bigger quota opens them free; last month's stay locked; the day's
// stop is gone. Runs only when DATABASE_TEST_ADMIN_URL is set.
const ADMIN_URL = process.env['DATABASE_TEST_ADMIN_URL'];
const DB_NAME = 'lytronix_over_quota_orders_test';
const describeIfDatabase = ADMIN_URL ? describe : describe.skip;
const SECRET = 'over-quota-orders-e2e-storefront-secret-0123456789';
const API_HOST = 'api.localhost';
const SITE = 'https://my-own-shop.example.com';
const OPERATOR_ID = randomUUID();
const PHONE = '01711234567';
const NOTE = 'Call me at 01811111111';
const ADDRESS = 'বাসা ১২/বি, রোড ৩';
/** The limits besides the quota: room for everything else, so only orders are past the plan. */
const ROOMY = { products: 1000, staff: 10, storage_mb: 1000, paired_devices: 5 };

class NoticeCapture implements OrderNotifier {
  readonly sent: PlacedOrderNotice[] = [];
  orderPlaced(notice: PlacedOrderNotice): Promise<void> {
    this.sent.push(notice);
    return Promise.resolve();
  }
}

let app: INestApplication;
let port: number;
let admin: pg.Client;
let path: PrepaidPath;
let monthId = '';
let oneId = '';
let twoId = '';
let bigId = '';
const texts = new SmsCapture();
const notices = new NoticeCapture();
const bkash = new FakeBkash();

beforeAll(async () => {
  if (!ADMIN_URL) return;
  const urls = await prepareTestDatabase(ADMIN_URL, DB_NAME);
  process.env['DATABASE_URL'] = urls.appDbUrl;
  process.env['OTP_SECRET'] = 'over-quota-orders-e2e-otp-secret-0123456789';
  process.env['PLATFORM_DOMAIN'] = 'localhost';
  process.env['STOREFRONT_SECRET'] = SECRET;
  admin = new pg.Client({ connectionString: urls.adminDbUrl });
  await admin.connect();
  monthId =
    (
      await admin.query<{ id: string }>(
        `INSERT INTO control.billing_terms (label_bn, label_en, months, visible, display_order)
         VALUES ('১ মাস', '1 month', 1, true, 1) RETURNING id`,
      )
    ).rows[0]?.id ?? '';
  const plan = async (name: string, rank: number, quota: number, price: string) => {
    const id =
      (
        await admin.query<{ id: string }>(
          `INSERT INTO control.plans (name, rank, for_sale, limits, features)
           VALUES ($1, $2, true, $3, '{}') RETURNING id`,
          [name, rank, JSON.stringify({ ...ROOMY, orders_handled_monthly: quota })],
        )
      ).rows[0]?.id ?? '';
    await admin.query(
      'INSERT INTO control.plan_prices (plan_id, billing_term_id, price) VALUES ($1, $2, $3)',
      [id, monthId, price],
    );
    return id;
  };
  oneId = await plan('OQ One', 9101, 1, '99.00');
  twoId = await plan('OQ Two', 9102, 2, '149.00');
  bigId = await plan('OQ Big', 9103, 300, '349.00');
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(SMS_PROVIDER)
    .useValue(texts.provider)
    .overrideProvider(ORDER_NOTIFIER)
    .useValue(notices)
    .overrideProvider(GATEWAY_FETCH)
    .useValue(bkash.fetch)
    .overrideProvider(GatewayReconcileTickWorker)
    .useValue({})
    .overrideProvider(PaymentSessionExpiryTickWorker)
    .useValue({})
    .compile();
  ({ app, port } = await listenOn(moduleRef));
  path = new PrepaidPath(port, admin, texts, SECRET);
});

afterAll(async () => {
  if (!ADMIN_URL) return;
  delete process.env['STOREFRONT_SECRET'];
  await app.close();
  await admin.end();
});

beforeEach(async () => {
  if (!ADMIN_URL) return;
  notices.sent.length = 0;
  // Pay-as-you-go's fair use stays off: these shops are on plans or trials, and its own lock is not under test.
  await app
    .get(PlatformSettingsService)
    .set(PlatformSettingKey.PaygFairUse, PaygFairUseMode.Off, OPERATOR_ID);
});

interface Caller {
  key: string;
  origin: string;
}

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

async function ownKey(shop: ShopClient): Promise<Caller> {
  const made = await shop.post('/api-keys', { name: 'Website', websites: [SITE] });
  expect(made.status, JSON.stringify(made.body)).toBe(201);
  return { key: (made.body as { key: string }).key, origin: SITE };
}

function call(caller: Caller, method: 'GET' | 'POST', route: string, payload?: unknown) {
  return sendExact(port, method, route, payload, {
    host: API_HOST,
    authorization: `Bearer ${caller.key}`,
    origin: caller.origin,
    'x-test-visitor': `203.0.113.${String(randomInt(1, 250))}`,
    ...(payload === undefined
      ? {}
      : { 'content-type': 'application/json', 'idempotency-key': randomUUID() }),
  });
}

let thana: number | null = null;
async function mirpur(shop: ShopClient): Promise<number> {
  if (thana !== null) return thana;
  const zillas = (
    (await shop.get('/locations')).body as {
      zillas: { nameEn: string; thanas: { id: number; nameEn: string }[] }[];
    }
  ).zillas;
  thana =
    zillas.find((z) => z.nameEn === 'Dhaka')?.thanas.find((t) => t.nameEn === 'Mirpur')?.id ?? 0;
  return thana;
}

async function product(shop: ShopClient): Promise<string> {
  const made = await shop.post('/products', {
    name: `Saree ${randomUUID().slice(0, 6)}`,
    basePrice: 500,
    variants: [{ optionIds: [], openingStock: 50 }],
  });
  expect(made.status, JSON.stringify(made.body)).toBe(201);
  return (made.body as { variants: { id: string }[] }).variants[0]?.id ?? '';
}

interface Shop {
  shop: ShopClient;
  variantId: string;
}

/**
 * A shop with one product on a plan whose month holds `quota` received orders, its period started yesterday, holding
 * `balance` taka of top-up credits. Set before the shop's first public call (the key's shop is read for 5 seconds).
 */
async function quotaShop(quota: number, balance = '100.00', planId = twoId): Promise<Shop> {
  const shop = await openShop(port, texts, 'oq');
  const variantId = await product(shop);
  await onPlan(shop, quota, planId);
  await seedBalance(admin, shop.tenantId, balance);
  return { shop, variantId };
}

async function onPlan(shop: ShopClient, quota: number, planId = twoId): Promise<void> {
  await admin.query(
    `UPDATE control.tenants SET state = 'active', plan_id = $2, billing_term_id = $3,
       plan_snapshot = $4::jsonb, feature_snapshot = '{}'::jsonb,
       period_start = now() - interval '1 day', period_end = now() + interval '29 days'
     WHERE id = $1`,
    [shop.tenantId, planId, monthId, JSON.stringify({ ...ROOMY, orders_handled_monthly: quota })],
  );
}

/** A trial shop whose whole life holds `total` received orders. */
async function trialShop(total: number, balance = '100.00'): Promise<Shop> {
  const shop = await openShop(port, texts, 'oqt');
  const variantId = await product(shop);
  await admin.query(
    `UPDATE control.tenants SET plan_snapshot = coalesce(plan_snapshot, '{}'::jsonb) || $2::jsonb WHERE id = $1`,
    [shop.tenantId, JSON.stringify({ ...ROOMY, orders_total: total })],
  );
  await seedBalance(admin, shop.tenantId, balance);
  return { shop, variantId };
}

interface Placed {
  id: string;
  number: string;
}

async function idOf(shop: ShopClient, number: string): Promise<string> {
  const { rows } = await admin.query<{ id: string }>(
    'SELECT id FROM tenant.orders WHERE tenant_id = $1 AND order_number = $2',
    [shop.tenantId, number],
  );
  return rows[0]?.id ?? '';
}

/** A shopper's order through the shop's storefront key (`landing_page` as a landing page sends it), or its own key. */
async function received(
  { shop, variantId }: Shop,
  how: 'storefront' | 'landing_page' | Caller = 'storefront',
  phone = PHONE,
): Promise<Placed> {
  const caller = typeof how === 'string' ? await storefrontKey(shop) : how;
  const made = await call(caller, 'POST', '/v1/orders', {
    customerName: 'রহিমা আক্তার',
    phone,
    locationId: await mirpur(shop),
    deliveryAddress: ADDRESS,
    shopperNote: NOTE,
    ...(how === 'landing_page' ? { source: 'landing_page' } : {}),
    items: [{ variantId, quantity: 1 }],
  });
  expect(made.status, JSON.stringify(made.body)).toBe(201);
  const number = (made.body as { orderNumber: string }).orderNumber;
  return { id: await idOf(shop, number), number };
}

/** An order the seller typed in New order. */
async function typed({ shop, variantId }: Shop): Promise<string> {
  const made = await postJson(
    port,
    '/orders',
    {
      customerName: 'Karim',
      phone: texts.freshPhone(),
      locationId: await mirpur(shop),
      deliveryAddress: 'Road 1',
      items: [{ variantId, quantity: 1 }],
    },
    shop.headers({ 'idempotency-key': randomUUID() }),
  );
  expect(made.status, JSON.stringify(made.body)).toBe(201);
  return (made.body as { id: string }).id;
}

interface Detail {
  access: string;
  lockReason: string | null;
  customerName: string | null;
  customerPhone: string | null;
  deliveryAddress: string | null;
  shopperNote: string | null;
  location: unknown;
  district: { nameEn: string } | null;
  customerId: string | null;
  grandTotal: string;
}

async function detail(shop: ShopClient, id: string): Promise<Detail> {
  const read = await shop.get(`/orders/${id}`);
  expect(read.status, JSON.stringify(read.body)).toBe(200);
  return read.body as Detail;
}

async function ledger(
  tenantId: string,
  type: string,
): Promise<{ amount: string; reference: Record<string, unknown> }[]> {
  const { rows } = await admin.query<{ amount: string; reference: Record<string, unknown> }>(
    'SELECT amount, reference FROM tenant.balance_ledger WHERE tenant_id = $1 AND type = $2 ORDER BY id',
    [tenantId, type],
  );
  return rows;
}

async function balanceOf(tenantId: string): Promise<string> {
  const { rows } = await admin.query<{ balance_amount: string }>(
    'SELECT balance_amount FROM control.tenants WHERE id = $1',
    [tenantId],
  );
  return rows[0]?.balance_amount ?? '';
}

interface OverQuota {
  orders: {
    quota: number | null;
    received: number;
    locked: number;
    trial: boolean;
    cycleEnd: string | null;
  };
  rates: { unlock: string; product: string; mb: string; seat: string };
  credits: string;
  autoUnlock: boolean;
  autoPayStorage: boolean;
  canPay: boolean;
}

async function overQuota(shop: ShopClient): Promise<OverQuota> {
  const read = await shop.get('/over-quota');
  expect(read.status, JSON.stringify(read.body)).toBe(200);
  return read.body as OverQuota;
}

async function usageFigures(shop: ShopClient): Promise<Record<string, { used: number }>> {
  const read = await shop.get('/usage');
  expect(read.status, JSON.stringify(read.body)).toBe(200);
  const figures: Record<string, { used: number }> = {};
  for (const { metric, ...figure } of (
    read.body as { metrics: ({ metric: string } & { used: number })[] }
  ).metrics) {
    figures[metric] = figure;
  }
  return figures;
}

const MASKED = {
  access: 'locked',
  lockReason: 'quota',
  customerName: 'র•••',
  customerPhone: '017•••••567',
  deliveryAddress: null,
  shopperNote: null,
  location: null,
  customerId: null,
};

describeIfDatabase(
  "orders received past the plan's month (OQ-1, OQ-2, OQ-6, OQ-9, OQ-11 to OQ-14)",
  () => {
    it('counts storefront, landing and API orders; past the quota one arrives locked and masked; typed ones never count', async () => {
      const setup = await quotaShop(2);
      const { shop } = setup;
      const own = await ownKey(shop);
      // OQ-1: an order the seller types is never masked and never counted.
      const first = await typed(setup);
      expect((await detail(shop, first)).access).toBe('open');
      const fromStore = await received(setup, 'storefront', texts.freshPhone());
      const fromLanding = await received(setup, 'landing_page', texts.freshPhone());
      for (const open of [fromStore, fromLanding]) {
        expect(await detail(shop, open.id)).toMatchObject({ access: 'open', lockReason: null });
      }
      // The third received order is past the month's 2, from the shop's own key as from any.
      const past = await received(setup, own);
      const shown = await detail(shop, past.id);
      expect(shown).toMatchObject(MASKED);
      expect(shown.district?.nameEn).toBe('Dhaka');
      expect(shown.grandTotal).not.toBeNull();
      // Typed again past the quota: still open, still not counted.
      expect((await detail(shop, await typed(setup))).access).toBe('open');

      // OQ-13: the list's locked row, its count, the chip, and search by number only.
      const list = (await shop.get('/orders')).body as {
        locked: number;
        orders: { id: string; access: string; lockReason: string | null; customerPhone: string }[];
      };
      expect(list.locked).toBe(1);
      expect(list.orders.find((row) => row.id === past.id)).toMatchObject({
        access: 'locked',
        lockReason: 'quota',
        customerPhone: '017•••••567',
      });
      expect(((await shop.get('/orders?access=locked')).body as { total: number }).total).toBe(1);
      // PF-26: a locked order is found by its number, never by its phone.
      expect(((await shop.get('/orders?q=1234567')).body as { total: number }).total).toBe(0);
      expect(((await shop.get(`/orders?q=${past.number}`)).body as { total: number }).total).toBe(
        1,
      );
      // OQ-11: the seller's notice names no one and says the quota is used up.
      const notice = notices.sent.find((sent) => sent.orderId === past.id);
      expect(notice).toMatchObject({ customerName: null, locked: { quota: 'month' } });
      expect(notices.sent.find((sent) => sent.orderId === fromStore.id)?.locked).toBeNull();

      // OQ-12, OQ-14: where the shop stands, and Usage counts received orders with no day's row.
      expect(await overQuota(shop)).toMatchObject({
        orders: { quota: 2, received: 3, locked: 1, trial: false },
        autoUnlock: false,
        autoPayStorage: false,
        canPay: true,
      });
      const where = await overQuota(shop);
      expect(where.orders.cycleEnd).not.toBeNull();
      // OQ-4, OQ-P2, OQ-S1, decision 22: the console's rates, in taka (1,000 / 250 / 50 / 4,900 credits).
      expect(Object.values(where.rates).map(Number)).toEqual([10, 2.5, 0.5, 49]);
      const figures = await usageFigures(shop);
      expect(figures['orders_monthly']?.used).toBe(3);
      expect(figures['orders_daily']).toBeUndefined();
    });

    it("OQ-2: a locked order can't be called, shipped, paid in or its phone bought; cancel stays free", async () => {
      const setup = await quotaShop(0);
      const { shop } = setup;
      const order = await received(setup);
      expect((await detail(shop, order.id)).access).toBe('locked');
      const called = await shop.post(`/orders/${order.id}/calls`, { outcome: 'confirmed' });
      expect(called.status).toBe(409);
      expect(errorOf(called).code).toBe('conflict');
      const shipped = await shop.post(`/orders/${order.id}/ship`, {
        courierName: 'Steadfast',
        trackingCode: 'SF1',
      });
      expect(shipped.status).toBe(409);
      // PAYG's step-by-step phone does not open a quota lock: it has its own one-step unlock.
      const phone = await shop.post(`/orders/${order.id}/unlock-phone`, {});
      expect(phone.status).toBe(409);
      // Recording a payment would open it free, as a verified advance does (OQ-17): it is locked too.
      const paid = await shop.post(`/orders/${order.id}/payments`, { method: 'cash', amount: 100 });
      expect(paid.status, JSON.stringify(paid.body)).toBe(409);
      expect((await detail(shop, order.id)).access).toBe('locked');
      const cancelled = await shop.post(`/orders/${order.id}/cancel`, { reason: 'fake_order' });
      expect(cancelled.status, JSON.stringify(cancelled.body)).toBe(200);
      expect(await ledger(shop.tenantId, 'quota_unlock')).toEqual([]);
      // A cancelled locked order is not waiting: no count, and it is not opened for credits.
      expect((await overQuota(shop)).orders.locked).toBe(0);
      const refused = await shop.post(`/orders/${order.id}/unlock`, {});
      expect(refused.status).toBe(409);
      expect(errorOf(refused).message).toBeTruthy();
      expect(await balanceOf(shop.tenantId)).toBe('100.00');
    });

    it('OQ-5: a trial past its orders locks them, with only a plan to open them', async () => {
      const setup = await trialShop(1);
      const { shop } = setup;
      const open = await received(setup);
      const locked = await received(setup, 'storefront', texts.freshPhone());
      expect((await detail(shop, open.id)).access).toBe('open');
      expect(await detail(shop, locked.id)).toMatchObject({
        access: 'locked',
        lockReason: 'quota',
      });
      expect(notices.sent.find((sent) => sent.orderId === locked.id)?.locked).toMatchObject({
        quota: 'trial',
      });
      const refused = await shop.post(`/orders/${locked.id}/unlock`, {});
      expect(refused.status).toBe(409);
      expect(errorOf(refused).code).toBe('conflict');
      const all = await shop.post('/orders/unlock-all', { credits: 1000 });
      expect(all.status).toBe(409);
      expect(await ledger(shop.tenantId, 'quota_unlock')).toEqual([]);
      expect(await overQuota(shop)).toMatchObject({
        orders: { quota: 1, received: 2, locked: 1, trial: true, cycleEnd: null },
      });
      expect((await usageFigures(shop))['orders_total']?.used).toBe(2);
    });

    it("OQ-9: a new month counts only new orders, and last month's locked ones stay locked", async () => {
      const setup = await quotaShop(1);
      const { shop } = setup;
      await received(setup);
      const old = await received(setup, 'storefront', texts.freshPhone());
      expect((await detail(shop, old.id)).access).toBe('locked');
      // A new cycle begins after both arrived (an order's making time never changes).
      await admin.query(
        `UPDATE control.tenants SET period_start =
         (SELECT max(created_at) FROM tenant.orders WHERE tenant_id = $1) + interval '1 millisecond'
       WHERE id = $1`,
        [shop.tenantId],
      );
      // The key's shop (its period with it) is read again after 5 seconds.
      await new Promise((resolve) => setTimeout(resolve, 5_500));
      const fresh = await received(setup, 'storefront', texts.freshPhone());
      expect((await detail(shop, fresh.id)).access).toBe('open');
      expect((await detail(shop, old.id)).access).toBe('locked');
      expect((await overQuota(shop)).orders).toMatchObject({ received: 1, locked: 1 });
    });

    it('LIM-01: warns at 80% and 100% of the month as orders arrive, and the orders still go through', async () => {
      const setup = await quotaShop(5);
      const { shop } = setup;
      for (let i = 0; i < 6; i += 1) await received(setup, 'storefront', texts.freshPhone());
      const { rows } = await admin.query<{ payload: { metric: string; level: unknown } }>(
        `SELECT payload FROM control.job_outbox
        WHERE queue_name = 'usage_notice' AND payload->>'tenantId' = $1 ORDER BY id`,
        [shop.tenantId],
      );
      const levels = rows
        .map((row) => row.payload)
        .filter((notice) => notice.metric === 'orders_monthly')
        .map((notice) => notice.level);
      expect(levels.length).toBeGreaterThanOrEqual(2);
      expect((await overQuota(shop)).orders).toMatchObject({ received: 6, locked: 1 });
    });

    it("OQ-6: a paid plan has no day's stop and a trial no refusal at a shipment; shipping counts nothing", async () => {
      const setup = await quotaShop(100);
      await admin.query(
        `UPDATE control.tenants SET plan_snapshot = plan_snapshot || '{"orders_handled_daily": 1}'::jsonb WHERE id = $1`,
        [setup.shop.tenantId],
      );
      const trial = await trialShop(1);
      for (const each of [setup, trial]) {
        for (let i = 0; i < 2; i += 1) {
          const id = await typed(each);
          const shipped = await each.shop.post(`/orders/${id}/ship`, {
            courierName: 'Steadfast',
            trackingCode: `SF${String(i)}`,
          });
          expect(shipped.status, JSON.stringify(shipped.body)).toBe(200);
        }
      }
      expect((await usageFigures(trial.shop))['orders_total']?.used).toBe(0);
    });
  },
);

describeIfDatabase('unlocking an order past the quota (OQ-3, OQ-4, OQ-8, OQ-12, OQ-15)', () => {
  it('opens everything at once for 1,000 credits, one ledger line; a second tap charges nothing', async () => {
    const setup = await quotaShop(0);
    const { shop } = setup;
    const order = await received(setup);
    const opened = await shop.post(`/orders/${order.id}/unlock`, {});
    expect(opened.status, JSON.stringify(opened.body)).toBe(200);
    expect(opened.body).toMatchObject({
      access: 'open',
      lockReason: 'quota',
      customerName: 'রহিমা আক্তার',
      customerPhone: PHONE,
      deliveryAddress: ADDRESS,
      shopperNote: NOTE,
    });
    expect((opened.body as Detail).customerId).not.toBeNull();
    const lines = await ledger(shop.tenantId, 'quota_unlock');
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      amount: '-10.00',
      reference: { orderId: order.id, orderNumber: order.number },
    });
    expect((await shop.post(`/orders/${order.id}/unlock`, {})).status).toBe(200);
    expect(await ledger(shop.tenantId, 'quota_unlock')).toHaveLength(1);
    expect(await balanceOf(shop.tenantId)).toBe('90.00');
    // Open now: every action works.
    const called = await shop.post(`/orders/${order.id}/calls`, { outcome: 'confirmed' });
    expect(called.status, JSON.stringify(called.body)).toBe(200);
    expect((await overQuota(shop)).orders.locked).toBe(0);
  });

  it("SEC-02: another shop's order answers 404, nothing shown or charged; each shop opens and sets only its own", async () => {
    const mine = await quotaShop(0);
    const theirs = await quotaShop(0);
    const order = await received(mine);
    const taken = await theirs.shop.post(`/orders/${order.id}/unlock`, {});
    expect(taken.status).toBe(404);
    expect(await detail(mine.shop, order.id)).toMatchObject(MASKED);
    expect(await ledger(mine.shop.tenantId, 'quota_unlock')).toEqual([]);
    expect(await ledger(theirs.shop.tenantId, 'quota_unlock')).toEqual([]);
    // Theirs, unlocking all, opens nothing of mine.
    expect((await theirs.shop.post('/orders/unlock-all', { credits: 0 })).body).toEqual({
      unlocked: 0,
      charged: '0.00',
    });
    expect((await detail(mine.shop, order.id)).access).toBe('locked');
    expect((await theirs.shop.put('/over-quota/settings', { autoUnlock: true })).status).toBe(200);
    expect(await overQuota(mine.shop)).toMatchObject({ autoUnlock: false, orders: { locked: 1 } });
    expect(await overQuota(theirs.shop)).toMatchObject({ autoUnlock: true, orders: { locked: 0 } });
  });

  it('short of credits: refused with what it needs, and the order stays locked, never lost', async () => {
    const setup = await quotaShop(0, '9.99');
    const { shop } = setup;
    const order = await received(setup);
    const refused = await shop.post(`/orders/${order.id}/unlock`, {});
    expect(refused.status).toBe(429);
    expect(errorOf(refused)).toMatchObject({
      code: 'quota_exceeded',
      details: { balance: '9.99', needed: '10.00' },
    });
    expect(await detail(shop, order.id)).toMatchObject(MASKED);
    expect(await ledger(shop.tenantId, 'quota_unlock')).toEqual([]);
  });

  it('OQ-15: staff without the balance are refused (and read the lock); staff with it may unlock', async () => {
    const owner = await openShop(port, texts, 'oqs');
    // Seats for both: staffWith puts the shop on Starter (the owner and one more) each time.
    await app
      .get(PlanLimitOverridesService)
      .set(owner.tenantId, 'staff', 10, 'two staff for the test', OPERATOR_ID);
    const reader = await staffWith(port, texts, admin, owner, ['orders:read']);
    const payer = await staffWith(port, texts, admin, owner, ['orders:read', 'balance:manage']);
    const setup = { shop: owner, variantId: await product(owner) };
    await onPlan(owner, 0);
    await seedBalance(admin, owner.tenantId, '100.00');
    const first = await received(setup);
    const second = await received(setup, 'storefront', texts.freshPhone());
    const refused = await postJson(port, `/orders/${first.id}/unlock`, {}, reader);
    expect(refused.status).toBe(403);
    expect(errorOf(refused).code).toBe('forbidden');
    const all = await postJson(port, '/orders/unlock-all', { credits: 2000 }, reader);
    expect(all.status).toBe(403);
    const settings = await sendExact(
      port,
      'PUT',
      '/api/v1/over-quota/settings',
      { autoUnlock: true },
      { ...reader, 'content-type': 'application/json' },
    );
    expect(settings.status).toBe(403);
    const seen = await sendExact(port, 'GET', '/api/v1/over-quota', undefined, reader);
    expect(seen.status).toBe(200);
    expect((seen.body as OverQuota).canPay).toBe(false);
    expect((seen.body as OverQuota).autoUnlock).toBe(false);
    const mine = await postJson(port, `/orders/${second.id}/unlock`, {}, payer);
    expect(mine.status, JSON.stringify(mine.body)).toBe(200);
    expect(await ledger(owner.tenantId, 'quota_unlock')).toHaveLength(1);
    expect((await detail(owner, first.id)).access).toBe('locked');
  });

  it('OQ-12: unlocks them all for the credits seen, one line each; refused when the total grew', async () => {
    const setup = await quotaShop(0);
    const { shop } = setup;
    const first = await received(setup);
    const second = await received(setup, 'storefront', texts.freshPhone());
    const grew = await shop.post('/orders/unlock-all', { credits: 1000 });
    expect(grew.status).toBe(409);
    expect(errorOf(grew).details).toMatchObject({ credits: 2000 });
    expect(await ledger(shop.tenantId, 'quota_unlock')).toEqual([]);
    const done = await shop.post('/orders/unlock-all', { credits: 2000 });
    expect(done.status, JSON.stringify(done.body)).toBe(200);
    expect(done.body).toEqual({ unlocked: 2, charged: '20.00' });
    const lines = await ledger(shop.tenantId, 'quota_unlock');
    expect(lines.map((line) => [line.amount, line.reference['orderNumber']])).toEqual([
      ['-10.00', first.number],
      ['-10.00', second.number],
    ]);
    for (const each of [first, second]) {
      expect((await detail(shop, each.id)).access).toBe('open');
    }
    // Nothing left: nothing charged.
    expect((await shop.post('/orders/unlock-all', { credits: 0 })).body).toEqual({
      unlocked: 0,
      charged: '0.00',
    });
  });

  it('OQ-12: short of credits for all of them, none is opened and nothing is charged', async () => {
    const setup = await quotaShop(0, '15.00');
    const { shop } = setup;
    await received(setup);
    await received(setup, 'storefront', texts.freshPhone());
    const refused = await shop.post('/orders/unlock-all', { credits: 2000 });
    expect(refused.status).toBe(429);
    expect(await ledger(shop.tenantId, 'quota_unlock')).toEqual([]);
    expect((await overQuota(shop)).orders.locked).toBe(2);
  });

  it('OQ-8: the switch unlocks each new order past the quota as it arrives, while credits last', async () => {
    const setup = await quotaShop(0, '15.00');
    const { shop } = setup;
    const before = await received(setup);
    const on = await shop.put('/over-quota/settings', { autoUnlock: true });
    expect(on.status, JSON.stringify(on.body)).toBe(200);
    expect((on.body as OverQuota).autoUnlock).toBe(true);
    const paid = await received(setup, 'storefront', texts.freshPhone());
    const opened = await detail(shop, paid.id);
    expect(opened.access).toBe('open');
    expect(opened.customerPhone).not.toContain('•');
    // Short now (5.00 of 10.00): the next one stays locked.
    const short = await received(setup, 'storefront', texts.freshPhone());
    expect((await detail(shop, short.id)).access).toBe('locked');
    // It changes only orders arriving after it was turned on.
    expect((await detail(shop, before.id)).access).toBe('locked');
    const lines = await ledger(shop.tenantId, 'quota_unlock');
    expect(lines).toHaveLength(1);
    expect(lines[0]?.reference).toMatchObject({ orderId: paid.id });
    // A notice sent after the switch opened it names the shopper: it is open.
    expect(notices.sent.find((sent) => sent.orderId === paid.id)?.locked).toBeNull();
    const off = await shop.put('/over-quota/settings', { autoUnlock: false });
    expect((off.body as OverQuota).autoUnlock).toBe(false);
  });

  it('OQ-17: a verified advance opens its order free', async () => {
    const setup = await path.shop('oqadv');
    await admin.query(
      `UPDATE control.tenants SET plan_snapshot = plan_snapshot || '{"orders_handled_monthly": 0}'::jsonb,
         period_start = now() - interval '1 day', period_end = now() + interval '29 days'
       WHERE id = $1`,
      [setup.shop.tenantId],
    );
    const phone = await path.pairPhone(setup.shop);
    const placed = await path.landingOrder(setup);
    expect((await detail(setup.shop, placed.orderId)).access).toBe('locked');
    const id = trx();
    const typedId = await path.typeId(placed.ref, id);
    expect(typedId.status, JSON.stringify(typedId.body)).toBeLessThan(400);
    const sent = await path.forward(phone, receiptOf(id));
    expect(sent.status, JSON.stringify(sent.body)).toBe(200);
    expect((sent.body as { results: { status: string }[] }).results[0]?.status).toBe('matched');
    const opened = await detail(setup.shop, placed.orderId);
    expect(opened.access).toBe('open');
    expect(opened.customerPhone).not.toContain('•');
    expect(await ledger(setup.shop.tenantId, 'quota_unlock')).toEqual([]);
  });
});

describeIfDatabase(
  'a plan with a bigger quota opens the locked orders it has room for (OQ-7)',
  () => {
    it('the first plan after a trial opens them oldest first within its quota; its renewal opens none; an upgrade the rest', async () => {
      const setup = await trialShop(1, '1000.00');
      const { shop } = setup;
      await received(setup);
      const older = await received(setup, 'storefront', texts.freshPhone());
      const newer = await received(setup, 'storefront', texts.freshPhone());
      const purchase = app.get(PurchaseService);
      // OQ One holds 1 order a month: the older locked one opens, free.
      const bought = await purchase.quote(shop.tenantId, oneId, monthId);
      await purchase.confirmFromBalance(bought.id, shop.tenantId);
      expect((await detail(shop, older.id)).access).toBe('open');
      expect((await detail(shop, newer.id)).access).toBe('locked');
      // A renewal of the same plan is no bigger quota.
      const renewed = await purchase.quote(shop.tenantId, oneId, monthId);
      expect(renewed.kind).toBe('renewal');
      await purchase.confirmFromBalance(renewed.id, shop.tenantId);
      expect((await detail(shop, newer.id)).access).toBe('locked');
      // An upgrade to 300 a month opens the rest.
      const upgrade = app.get(UpgradeService);
      const quoted = await upgrade.quote(shop.tenantId, bigId, monthId);
      await upgrade.confirmFromBalance(quoted.id, shop.tenantId);
      expect((await detail(shop, newer.id)).access).toBe('open');
      expect(await ledger(shop.tenantId, 'quota_unlock')).toEqual([]);
    });
  },
);
