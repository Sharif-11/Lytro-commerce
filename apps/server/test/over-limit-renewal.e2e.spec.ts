import 'dotenv/config';
import { randomBytes, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { LedgerEntryType, PlatformSettingKey } from '@lytronix/validators';
import { AppModule } from '../src/app/app.module';
import { ClientIp } from '../src/common/client-ip';
import { headerValue, type HttpRequest } from '../src/common/http';
import { BalanceService } from '../src/modules/balance/services/balance.service';
import { PlatformWalletsService } from '../src/modules/balance/services/platform-wallets.service';
import { DowngradeService } from '../src/modules/billing/services/downgrade.service';
import { PaymentQueueService } from '../src/modules/billing/services/payment-queue.service';
import { PurchaseService } from '../src/modules/billing/services/purchase.service';
import { PlatformSettingsService } from '../src/modules/platform-settings/services/platform-settings.service';
import { SMS_PROVIDER } from '../src/modules/shared/messaging/tokens';
import { listenOn } from './support/bootstrap';
import { prepareTestDatabase, seedBalance } from './support/database';
import { payPage } from './support/pay-page';
import { openShop, type ShopClient } from './support/shop-client';
import { SmsCapture } from './support/sms-capture';

// OVER-QUOTA-ORDERS-DESIGN §3d, §3e, decision 23 (the owner, 2026-12-21 to 2026-12-23): a renewal, a move to a smaller
// plan and the first plan after a trial carry a fee for what the shop holds past the plan -- products (archived too),
// MB rounded up, staff seats -- x the term's months. Only TOP-UP credits pay it, never the plan's own included credits;
// short of them, the whole fee rounded up to a taka joins the one payment, arrives as credits, and the lines are taken
// from them; the shop's credits stay. Taken when the plan turns on (a trusted payment at its TrxID), given back when that
// payment is rejected. A smaller plan keeps its staff. Runs only when DATABASE_TEST_ADMIN_URL is set.
const ADMIN_URL = process.env['DATABASE_TEST_ADMIN_URL'];
const DB_NAME = 'lytronix_over_limit_renewal_test';
const describeIfDatabase = ADMIN_URL ? describe : describe.skip;
const OPERATOR_ID = randomUUID();
const SENDER = '01811000004';
const MB = 1024 * 1024;
const BASIC_LIMITS = { products: 2, storage_mb: 1, staff: 1, orders_handled_monthly: 5 };
const STARTER_LIMITS = { products: 100, storage_mb: 1000, staff: 3, orders_handled_monthly: 300 };

let app: INestApplication;
let port: number;
let admin: pg.Client;
let queue: PaymentQueueService;
let purchase: PurchaseService;
let balance: BalanceService;
let monthId = '';
let threeMonthsId = '';
let basicId = '';
let starterId = '';
const texts = new SmsCapture();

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

beforeAll(async () => {
  if (!ADMIN_URL) return;
  const urls = await prepareTestDatabase(ADMIN_URL, DB_NAME);
  process.env['DATABASE_URL'] = urls.appDbUrl;
  process.env['OTP_SECRET'] = 'over-limit-renewal-otp-secret-0123456789ab';
  process.env['PLATFORM_DOMAIN'] = 'localhost';
  admin = new pg.Client({ connectionString: urls.adminDbUrl });
  await admin.connect();
  const term = async (labelEn: string, months: number): Promise<string> =>
    (
      await admin.query<{ id: string }>(
        `INSERT INTO control.billing_terms (label_bn, label_en, months, visible, display_order)
         VALUES ($1, $1, $2, true, $2) RETURNING id`,
        [labelEn, months],
      )
    ).rows[0]?.id ?? '';
  monthId = await term('1 month', 1);
  threeMonthsId = await term('3 months', 3);
  const plan = async (
    name: string,
    rank: number,
    fee: string | null,
    limits: Record<string, number>,
  ): Promise<string> =>
    (
      await admin.query<{ id: string }>(
        `INSERT INTO control.plans (name, rank, for_sale, limits, platform_fee, features)
         VALUES ($1, $2, true, $3, $4, '{}') RETURNING id`,
        [name, rank, JSON.stringify(limits), fee],
      )
    ).rows[0]?.id ?? '';
  // Decision 16/17: Basic ৳149 = ৳99 fee + 5,000 credits a month; Starter has no credits.
  basicId = await plan('OQ Basic', 9201, '99.00', BASIC_LIMITS);
  starterId = await plan('OQ Starter', 9202, null, STARTER_LIMITS);
  await admin.query(
    `INSERT INTO control.plan_prices (plan_id, billing_term_id, price) VALUES
       ($1, $3, '149.00'), ($1, $4, '420.00'), ($2, $3, '349.00'), ($2, $4, '999.00')`,
    [basicId, starterId, monthId, threeMonthsId],
  );
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(SMS_PROVIDER)
    .useValue(texts.provider)
    .overrideProvider(ClientIp)
    .useValue(visitorIp)
    .compile();
  ({ app, port } = await listenOn(moduleRef));
  queue = app.get(PaymentQueueService);
  purchase = app.get(PurchaseService);
  balance = app.get(BalanceService);
  await app
    .get(PlatformWalletsService)
    .create(
      { provider: 'Nagad', number: '01700000002', label: 'One', enabled: true, displayOrder: 0 },
      OPERATOR_ID,
    );
});

afterAll(async () => {
  if (!ADMIN_URL) return;
  await app.close();
  await admin.end();
});

beforeEach(async () => {
  if (!ADMIN_URL) return;
  await app
    .get(PlatformSettingsService)
    .set(PlatformSettingKey.TrustFirstPayments, true, OPERATOR_ID);
});

interface Credits {
  topUp?: string;
  prepaid?: string;
}

/** Gives the shop credits in each pot: top-up (the seller's own) and prepaid (the plan's own, Basic's 5,000). */
async function giveCredits(shop: ShopClient, { topUp, prepaid }: Credits): Promise<void> {
  if (topUp) await seedBalance(admin, shop.tenantId, topUp);
  if (prepaid) {
    await balance.runStandalone(shop.tenantId, (tx) =>
      balance.creditPrepaid(tx, {
        tenantId: shop.tenantId,
        amount: prepaid,
        planPaymentId: randomUUID(),
      }),
    );
  }
}

/** A trial shop holding `products` products (a trial's products are unlimited). */
async function trialWith(products: number, credits: Credits = {}): Promise<ShopClient> {
  const shop = await openShop(port, texts, 'olr');
  await admin.query(
    `UPDATE control.tenants SET plan_snapshot = coalesce(plan_snapshot, '{}'::jsonb) || '{"products": 1000}'::jsonb WHERE id = $1`,
    [shop.tenantId],
  );
  for (let i = 0; i < products; i += 1) {
    const made = await shop.post('/products', { name: `Kurti ${String(i)}`, basePrice: 500 });
    expect(made.status, JSON.stringify(made.body)).toBe(201);
  }
  await giveCredits(shop, credits);
  return shop;
}

/** A shop on `planId`, 20 days into its month, holding `products` products. */
async function onPlan(
  planId: string,
  products: number,
  credits: Credits = {},
): Promise<ShopClient> {
  const shop = await trialWith(products, credits);
  await admin.query(
    `UPDATE control.tenants SET state = 'active', plan_id = $2, billing_term_id = $3,
       plan_snapshot = (SELECT limits FROM control.plans WHERE id = $2),
       feature_snapshot = (SELECT features FROM control.plans WHERE id = $2),
       period_start = now() - interval '20 days', period_end = now() + interval '10 days'
     WHERE id = $1`,
    [shop.tenantId, planId, monthId],
  );
  return shop;
}

/** Stored files of `bytes` for the shop, as the media worker leaves them (OQ-S2: what storage counts). */
async function storeBytes(shop: ShopClient, bytes: number): Promise<void> {
  // MED-03's guard: a file starts uploading, is processed, and its stored files are written while it is.
  const made = await admin.query<{ id: string }>(
    `INSERT INTO tenant.media (tenant_id, kind, purpose, content_type, declared_bytes)
     VALUES ($1, 'image', 'category_image', 'image/webp', $2) RETURNING id`,
    [shop.tenantId, bytes],
  );
  const id = made.rows[0]?.id ?? '';
  await admin.query("UPDATE tenant.media SET status = 'processing' WHERE id = $1", [id]);
  await admin.query(
    `INSERT INTO tenant.media_objects (tenant_id, media_id, role, key, bytes, content_type)
     VALUES ($1, $2, 'main', $3, $4, 'image/webp')`,
    [shop.tenantId, id, `tenants/${shop.tenantId}/m/${id}`, bytes],
  );
  await admin.query(
    `UPDATE tenant.media SET status = 'ready', width = 10, height = 10, hash = $2, ready_at = now()
     WHERE id = $1`,
    [id, randomBytes(16).toString('hex')],
  );
}

interface FeeLine {
  key: string;
  extra: number;
  amount: string;
}

interface OverLimit {
  months: number;
  lines: FeeLine[];
  total: string;
  payTaka: string;
  credits: string;
}

interface PriceOption {
  planId: string;
  move: string;
  price: string;
  amount: string | null;
  overLimit: OverLimit | null;
}

async function prices(shop: ShopClient, termId = monthId): Promise<PriceOption[]> {
  const read = await shop.get(`/billing/prices?billingTermId=${termId}`);
  expect(read.status, JSON.stringify(read.body)).toBe(200);
  return read.body as PriceOption[];
}

async function optionFor(shop: ShopClient, planId: string, termId = monthId): Promise<PriceOption> {
  const found = (await prices(shop, termId)).find((option) => option.planId === planId);
  if (!found) throw new Error('the plan is not offered');
  return found;
}

interface Entry {
  type: string;
  pot: string;
  amount: string;
  reference: Record<string, unknown>;
}

async function entries(shop: ShopClient): Promise<Entry[]> {
  const { rows } = await admin.query<Entry>(
    'SELECT type, pot, amount, reference FROM tenant.balance_ledger WHERE tenant_id = $1 ORDER BY id',
    [shop.tenantId],
  );
  return rows;
}

async function pots(shop: ShopClient): Promise<{ total: string; prepaid: string }> {
  const { rows } = await admin.query<{ balance_amount: string; prepaid_amount: string }>(
    'SELECT balance_amount, prepaid_amount FROM control.tenants WHERE id = $1',
    [shop.tenantId],
  );
  return { total: rows[0]?.balance_amount ?? '', prepaid: rows[0]?.prepaid_amount ?? '' };
}

async function standing(shop: ShopClient): Promise<{ plan_id: string | null; period_end: Date }> {
  const { rows } = await admin.query<{ plan_id: string | null; period_end: Date }>(
    'SELECT plan_id, period_end FROM control.tenants WHERE id = $1',
    [shop.tenantId],
  );
  const row = rows[0];
  if (!row) throw new Error('no such shop');
  return row;
}

/** A plan bought on the payment page with Nagad (the manual way, so trusted: on at its TrxID). The payment's id. */
async function payByNagad(
  shop: ShopClient,
  planId: string,
  termId: string,
  amount: number,
): Promise<string> {
  const quoted = await shop.post('/billing/quote', { planId, billingTermId: termId, amount });
  expect(quoted.status, JSON.stringify(quoted.body)).toBe(201);
  const { id } = quoted.body as { id: string };
  const opened = await shop.post(`/billing/payments/${id}/page`, { from: 'checkout' });
  expect(opened.status, JSON.stringify(opened.body)).toBe(201);
  const url = (opened.body as { url: string }).url;
  const ref = url.slice(url.lastIndexOf('/') + 1);
  const typed = await payPage(port, 'POST', `/${ref}/transaction`, {
    lang: 'en',
    method: 'nagad',
    transactionId: randomBytes(5).toString('hex').toUpperCase(),
    senderNumber: SENDER,
  });
  expect(typed.status, typed.text.slice(0, 300)).toBeLessThan(400);
  return id;
}

async function invoiceOf(paymentId: string): Promise<{
  amount: string;
  over_limit_credit: string;
  lines: { kind: string; amount: string }[];
}> {
  const { rows } = await admin.query<{ id: string; amount: string; over_limit_credit: string }>(
    'SELECT id, amount, over_limit_credit FROM control.invoices WHERE plan_payment_id = $1',
    [paymentId],
  );
  const invoice = rows[0];
  if (!invoice) throw new Error('no invoice');
  const lines = await admin.query<{ kind: string; amount: string }>(
    'SELECT kind, amount FROM control.invoice_lines WHERE invoice_id = $1 ORDER BY position',
    [invoice.id],
  );
  return {
    amount: invoice.amount,
    over_limit_credit: invoice.over_limit_credit,
    lines: lines.rows,
  };
}

/** 5 products on Basic's 2: 3 extra x 250 = 750 credits (৳7.50) a month. */
const PRODUCTS_LINE = { key: 'products', extra: 3, amount: '7.50' };

describeIfDatabase(
  "the renewal's fee on the price options (RF-1, RF-2, OQ-D3, OQ-D7, decision 23)",
  () => {
    it("a shop with only Basic's own credits pays the fee in the one payment: ৳149 + ৳7.50 -> ৳157", async () => {
      const shop = await onPlan(basicId, 5, { prepaid: '50.00' });
      const renewal = await optionFor(shop, basicId);
      expect(renewal).toMatchObject({
        move: 'renewal',
        price: '149.00',
        amount: '157.00',
        overLimit: {
          months: 1,
          lines: [PRODUCTS_LINE],
          total: '7.50',
          payTaka: '8.00',
          credits: '0.00',
        },
      });
      // An upgrade never carries it.
      expect((await optionFor(shop, starterId)).overLimit).toBeNull();
    });

    it('top-up credits that cover the fee pay it, and the payment is the plan price alone', async () => {
      const shop = await onPlan(basicId, 5, { prepaid: '50.00', topUp: '7.50' });
      expect(await optionFor(shop, basicId)).toMatchObject({
        amount: '149.00',
        overLimit: { total: '7.50', payTaka: '0.00', credits: '7.50' },
      });
    });

    it('top-up credits that cover only part of it are not split: the whole fee joins the payment', async () => {
      const shop = await onPlan(basicId, 5, { prepaid: '50.00', topUp: '7.49' });
      expect(await optionFor(shop, basicId)).toMatchObject({
        amount: '157.00',
        overLimit: { payTaka: '8.00', credits: '7.49' },
      });
    });

    it('OQ-D7: a 3-month term is the fee x 3, counted once: ৳420 + ৳22.50 -> ৳443', async () => {
      const shop = await onPlan(basicId, 5, { prepaid: '50.00' });
      expect(await optionFor(shop, basicId, threeMonthsId)).toMatchObject({
        price: '420.00',
        amount: '443.00',
        overLimit: {
          months: 3,
          lines: [{ key: 'products', extra: 3, amount: '22.50' }],
          total: '22.50',
          payTaka: '23.00',
        },
      });
    });

    it('every extra has its line -- products, MB rounded up, staff seats -- and a shop that fits has none', async () => {
      const shop = await onPlan(basicId, 3, { topUp: '500.00' });
      // 2.4 MB on Basic's 1 MB: 1.4 MB past it -> 2 MB.
      await storeBytes(shop, Math.round(2.4 * MB));
      const option = await optionFor(shop, basicId);
      expect(option.overLimit?.lines).toEqual([
        { key: 'products', extra: 1, amount: '2.50' },
        { key: 'storage_mb', extra: 2, amount: '1.00' },
      ]);
      expect(option.overLimit?.total).toBe('3.50');
      const fits = await onPlan(basicId, 2, { topUp: '500.00' });
      expect((await optionFor(fits, basicId)).overLimit).toBeNull();
    });
  },
);

describeIfDatabase(
  'the fee taken when the plan turns on (RF-4 as amended by decision 23, RF-5, RF-6)',
  () => {
    it('covered by top-up credits: taken from the top-up pot at the activation, the price paid alone', async () => {
      const shop = await onPlan(basicId, 5, { topUp: '200.00', prepaid: '20.00' });
      const quoted = await purchase.quote(shop.tenantId, basicId, monthId);
      expect(quoted.amount).toBe('149.00');
      await purchase.confirmFromBalance(quoted.id, shop.tenantId);
      const fee = (await entries(shop)).filter(
        (e) => e.type === (LedgerEntryType.PlanOverLimit as string),
      );
      expect(fee).toEqual([
        {
          type: 'plan_over_limit',
          pot: 'topup',
          amount: '-7.50',
          reference: { planPaymentId: quoted.id, key: 'products', extra: 3, months: 1 },
        },
      ]);
      // The plan's own credits were never touched by the fee; Basic's 50 for the new month arrived on top.
      expect(await pots(shop)).toEqual({ total: '113.50', prepaid: '70.00' });
      expect((await invoiceOf(quoted.id)).over_limit_credit).toBe('0.00');
    });

    it('paid from the balance, the top-up credits pay the plan and the whole fee, or nothing is paid (never split)', async () => {
      // 150 of top-up covers the 7.50 fee as quoted, but not with the 149 plan: the fee is never taken in part.
      const shop = await onPlan(basicId, 5, { topUp: '150.00' });
      const quoted = await purchase.quote(shop.tenantId, basicId, monthId);
      expect(quoted.amount).toBe('149.00');
      await expect(purchase.confirmFromBalance(quoted.id, shop.tenantId)).rejects.toMatchObject({
        code: 'quota_exceeded',
        details: { needed: '7.50' },
      });
      expect(await pots(shop)).toEqual({ total: '150.00', prepaid: '0.00' });
      expect((await entries(shop)).map((e) => e.type)).toEqual(['adjustment']);
    });

    it("short of top-up credits: one payment; its fee's taka arrive as credits, then the lines; Basic's credits stay", async () => {
      const shop = await onPlan(basicId, 5, { prepaid: '50.00' });
      const id = await payByNagad(shop, basicId, monthId, 157);
      // Trusted: on at its TrxID, the fee with it.
      const fee = (await entries(shop)).filter((e) =>
        ([LedgerEntryType.TopUp, LedgerEntryType.PlanOverLimit] as string[]).includes(e.type),
      );
      expect(fee.slice(-2)).toEqual([
        {
          type: 'top_up',
          pot: 'topup',
          amount: '8.00',
          reference: { kind: 'over_limit_payment', planPaymentId: id },
        },
        {
          type: 'plan_over_limit',
          pot: 'topup',
          amount: '-7.50',
          reference: { planPaymentId: id, key: 'products', extra: 3, months: 1 },
        },
      ]);
      // OQ-D5: the rounding (৳0.50) stays as credits; the plan's 50 untouched.
      expect(await pots(shop)).toEqual({ total: '50.50', prepaid: '50.00' });
      await queue.approve(id, OPERATOR_ID);
      const invoice = await invoiceOf(id);
      expect(invoice.amount).toBe('157.00');
      expect(invoice.over_limit_credit).toBe('8.00');
      expect(invoice.lines.map((line) => [line.kind, line.amount])).toEqual([
        ['plan', '149.00'],
        ['top_up', '8.00'],
      ]);
    });

    it('top-up credits short of the fee are not split: the shop keeps them, plus the rounding', async () => {
      const shop = await onPlan(basicId, 5, { prepaid: '50.00', topUp: '5.00' });
      await payByNagad(shop, basicId, monthId, 157);
      // 5.00 + 8.00 paid in - 7.50 taken = 5.50 in the top-up pot, beside the plan's 50.
      expect(await pots(shop)).toEqual({ total: '55.50', prepaid: '50.00' });
    });

    it('RF-5: a trusted payment rejected gives back what its fee took and takes back the credits it bought', async () => {
      const shop = await onPlan(basicId, 5, { prepaid: '50.00', topUp: '1.00' });
      const before = await standing(shop);
      const id = await payByNagad(shop, basicId, monthId, 157);
      expect(await pots(shop)).toEqual({ total: '51.50', prepaid: '50.00' });
      await queue.reject(id, OPERATOR_ID, 'Not in the Nagad statement');
      expect(await pots(shop)).toEqual({ total: '51.00', prepaid: '50.00' });
      const back = (await entries(shop)).slice(-2);
      expect(back.find((entry) => entry.type === 'reversal')).toMatchObject({
        amount: '7.50',
        reference: { rejectedPlanPayment: id },
      });
      expect(back.find((entry) => entry.type === 'adjustment')).toMatchObject({
        amount: '-8.00',
        reference: { kind: 'over_limit_payment_rejected', rejectedPlanPayment: id },
      });
      // The plan back as it was.
      expect((await standing(shop)).period_end.getTime()).toBe(before.period_end.getTime());
    });

    it('OQ-D10: the first plan after a trial carries the fee for what the trial holds past it', async () => {
      const shop = await trialWith(4);
      const first = await optionFor(shop, basicId);
      expect(first).toMatchObject({
        move: 'purchase',
        amount: '154.00',
        overLimit: { lines: [{ key: 'products', extra: 2, amount: '5.00' }], payTaka: '5.00' },
      });
      const id = await payByNagad(shop, basicId, monthId, 154);
      expect((await standing(shop)).plan_id).toBe(basicId);
      const fee = (await entries(shop)).filter(
        (e) => e.type === (LedgerEntryType.PlanOverLimit as string),
      );
      expect(fee.map((e) => [e.amount, e.reference['planPaymentId']])).toEqual([['-5.00', id]]);
      expect((await pots(shop)).total).toBe('0.00');
    });
  },
);

describeIfDatabase('a move to a smaller plan (OQ-D1 to OQ-D4, OQ-D8, OQ-D12)', () => {
  it('shows the fee on the move down, with nothing paid now; paying the scheduled plan carries it', async () => {
    const shop = await onPlan(starterId, 5);
    const down = await optionFor(shop, basicId);
    expect(down).toMatchObject({
      move: 'downgrade',
      amount: null,
      overLimit: { lines: [PRODUCTS_LINE], total: '7.50', payTaka: '8.00' },
    });
    // DWN-05: paying into the scheduled smaller plan is its renewal, the fee counted then.
    await app.get(DowngradeService).schedule(shop.tenantId, basicId);
    const scheduled = await purchase.quote(shop.tenantId, basicId, monthId);
    expect(scheduled.kind).toBe('renewal');
    expect(scheduled.amount).toBe('157.00');
    expect(scheduled.overLimit).toMatchObject({ total: '7.50', payTaka: '8.00' });
  });

  it('applied at the period end it keeps every staff member; their seats join the next renewal fee', async () => {
    const shop = await onPlan(starterId, 2, { topUp: '500.00' });
    const role = await shop.post('/roles', { name: 'Packer', permissions: ['orders:read'] });
    expect(role.status, JSON.stringify(role.body)).toBe(201);
    for (let i = 0; i < 2; i += 1) {
      const added = await shop.post('/staff', {
        phone: texts.freshPhone(),
        password: 'staff-pass-2468',
        roleIds: [(role.body as { id: string }).id],
      });
      expect(added.status, JSON.stringify(added.body)).toBe(201);
    }
    const downgrade = app.get(DowngradeService);
    const change = await downgrade.schedule(shop.tenantId, basicId);
    await downgrade.apply(change, new Date());
    expect((await standing(shop)).plan_id).toBe(basicId);
    const staff = (await shop.get('/staff')).body as { staff: { active: boolean }[] };
    expect(staff.staff.filter((member) => member.active)).toHaveLength(3);
    // DWN-12's checklist keeps only what isn't paid for (staff, products and MB leave it).
    const checklist = (await shop.get('/billing/downgrade/checklist')).body as {
      checklist: { items: { key: string }[] } | null;
    };
    const keys = (checklist.checklist?.items ?? []).map((item) => item.key);
    expect(keys).not.toContain('staff');
    expect(keys).not.toContain('products');
    // OQ-D12: 3 seats in use on Basic's 1 -> 2 extra x 4,900.
    expect((await optionFor(shop, basicId)).overLimit?.lines).toEqual([
      { key: 'staff', extra: 2, amount: '98.00' },
    ]);
  });
});
