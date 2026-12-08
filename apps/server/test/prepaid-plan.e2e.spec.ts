import 'dotenv/config';
import { randomBytes, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { CreditPot, LedgerEntryType, PlatformSettingKey } from '@lytronix/validators';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app/app.module';
import { ClientIp } from '../src/common/client-ip';
import { headerValue, type HttpRequest } from '../src/common/http';
import { BalanceService } from '../src/modules/balance/services/balance.service';
import { PlatformWalletsService } from '../src/modules/balance/services/platform-wallets.service';
import { LifecycleService } from '../src/modules/billing/services/lifecycle.service';
import { PaymentQueueService } from '../src/modules/billing/services/payment-queue.service';
import { TrialLifecycleService } from '../src/modules/billing/services/trial-lifecycle.service';
import { GATEWAY_FETCH } from '../src/modules/gateway/tokens';
import { PlatformSettingsService } from '../src/modules/platform-settings/services/platform-settings.service';
import { GatewayReconcileTickWorker } from '../src/modules/shared/queue-workers/services/gateway-reconcile-tick-worker';
import { PaymentSessionExpiryTickWorker } from '../src/modules/shared/queue-workers/services/payment-session-expiry-tick-worker';
import { SMS_PROVIDER } from '../src/modules/shared/messaging/tokens';
import { listenOn } from './support/bootstrap';
import { prepareTestDatabase } from './support/database';
import { FakeBkash } from './support/fake-bkash';
import { getJson } from './support/http';
import { payPage } from './support/pay-page';
import { openShop, type ShopClient } from './support/shop-client';
import { SmsCapture } from './support/sms-capture';

// PREPAID-PLAN (the owner, 2026-12-03 and 2026-12-07): a plan's price splits into Lytro's platform fee and the seller's
// prepaid credits -- Basic ৳149 = ৳99 fee + ৳50 (5,000 credits) -- on any plan. Credits live in two pots behind one total:
// prepaid (spent first, cancelled at the end of grace) and top-up (the seller's own, never expiring). Credits arrive only
// when a payment's money is checked, never at a trusted TrxID. Runs only when DATABASE_TEST_ADMIN_URL is set.
const ADMIN_URL = process.env['DATABASE_TEST_ADMIN_URL'];
const DB_NAME = 'lytronix_prepaid_plan_test';
const describeIfDatabase = ADMIN_URL ? describe : describe.skip;
const OPERATOR_ID = randomUUID();
const SENDER = '01811000003';
const DAY_MS = 24 * 60 * 60 * 1000;
const LIMITS = { products: 25, staff: 1, storage_mb: 250, bandwidth_gb: 10 };

let app: INestApplication;
let port: number;
let admin: pg.Client;
let queue: PaymentQueueService;
let balance: BalanceService;
let monthId = '';
let threeMonthsId = '';
let basicId = '';
let starterId = '';
let growthId = '';
const texts = new SmsCapture();
const bkash = new FakeBkash();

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

interface Pots {
  total: string;
  prepaid: string;
}

async function pots(shop: ShopClient): Promise<Pots> {
  const found = await admin.query<{ balance_amount: string; prepaid_amount: string }>(
    'SELECT balance_amount, prepaid_amount FROM control.tenants WHERE id = $1',
    [shop.tenantId],
  );
  const first = found.rows[0];
  if (!first) throw new Error('no such shop');
  return { total: first.balance_amount, prepaid: first.prepaid_amount };
}

async function entries(
  shop: ShopClient,
): Promise<{ type: LedgerEntryType; pot: string; amount: string; reference: unknown }[]> {
  const found = await admin.query<{
    type: LedgerEntryType;
    pot: string;
    amount: string;
    reference: unknown;
  }>(
    'SELECT type, pot, amount, reference FROM tenant.balance_ledger WHERE tenant_id = $1 ORDER BY id',
    [shop.tenantId],
  );
  return found.rows;
}

async function paymentRow(id: string): Promise<{ status: string; prepaid_credit: string }> {
  const found = await admin.query<{ status: string; prepaid_credit: string }>(
    'SELECT status, prepaid_credit FROM control.plan_payments WHERE id = $1',
    [id],
  );
  const first = found.rows[0];
  if (!first) throw new Error('no such payment');
  return first;
}

async function standing(shop: ShopClient): Promise<{ state: string; plan_id: string | null }> {
  const found = await admin.query<{ state: string; plan_id: string | null }>(
    'SELECT state, plan_id FROM control.tenants WHERE id = $1',
    [shop.tenantId],
  );
  const first = found.rows[0];
  if (!first) throw new Error('no such shop');
  return first;
}

function trx(): string {
  return randomBytes(5).toString('hex').toUpperCase();
}

/** A plan bought on the payment page with Nagad (the manual way, so trusted): the payment's id. */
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
    transactionId: trx(),
    senderNumber: SENDER,
  });
  expect(typed.status, typed.text.slice(0, 300)).toBeLessThan(400);
  return id;
}

/** Puts the shop on a plan, its period running to `daysLeft` from now (negative: ended that long ago). */
async function onPlan(shop: ShopClient, planId: string, daysLeft: number, state = 'active') {
  await admin.query(
    `UPDATE control.tenants SET state = $5, plan_id = $2, plan_snapshot = $3, billing_term_id = $4,
       feature_snapshot = (SELECT features FROM control.plans WHERE id = $2),
       period_start = now() - interval '30 days', period_end = now() + ($6 || ' days')::interval WHERE id = $1`,
    [shop.tenantId, planId, JSON.stringify(LIMITS), monthId, state, String(daysLeft)],
  );
}

beforeAll(async () => {
  if (!ADMIN_URL) return;
  const urls = await prepareTestDatabase(ADMIN_URL, DB_NAME);
  process.env['DATABASE_URL'] = urls.appDbUrl;
  process.env['OTP_SECRET'] = 'prepaid-plan-otp-secret-0123456789abcdef';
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
    features: Record<string, boolean>,
  ): Promise<string> =>
    (
      await admin.query<{ id: string }>(
        'INSERT INTO control.plans (name, rank, for_sale, limits, platform_fee, features) VALUES ($1, $2, true, $3, $4, $5) RETURNING id',
        [name, rank, JSON.stringify(LIMITS), fee, JSON.stringify(features)],
      )
    ).rows[0]?.id ?? '';
  // PP-1, PP-15: Basic charges usage fees from credits; Starter has no credit (fee = price, as every plan before).
  basicId = await plan('Basic', 960, '99.00', { usage_fees: true });
  starterId = await plan('Starter', 970, null, {});
  // The owner, 2026-12-07: any plan can carry a credit -- Growth with ৳100 a month of it.
  growthId = await plan('Growth', 980, '549.00', {});
  await admin.query(
    `INSERT INTO control.plan_prices (plan_id, billing_term_id, price) VALUES
       ($1, $4, '149.00'), ($1, $5, '420.00'),
       ($2, $4, '349.00'), ($2, $5, '999.00'),
       ($3, $4, '649.00'), ($3, $5, '1800.00')`,
    [basicId, starterId, growthId, monthId, threeMonthsId],
  );
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(SMS_PROVIDER)
    .useValue(texts.provider)
    .overrideProvider(ClientIp)
    .useValue(visitorIp)
    .overrideProvider(GATEWAY_FETCH)
    .useValue(bkash.fetch)
    .overrideProvider(GatewayReconcileTickWorker)
    .useValue({})
    .overrideProvider(PaymentSessionExpiryTickWorker)
    .useValue({})
    .compile();
  ({ app, port } = await listenOn(moduleRef));
  queue = app.get(PaymentQueueService);
  balance = app.get(BalanceService);
  const wallets = app.get(PlatformWalletsService);
  await wallets.create(
    { provider: 'Nagad', number: '01700000001', label: 'One', enabled: true, displayOrder: 0 },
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

describeIfDatabase('the prepaid plan and credits (PREPAID-PLAN)', () => {
  it('PP-2/PP-8, TF-D4: Basic ৳149 gives ৳50 of prepaid credits -- at the check, never at the trusted TrxID', async () => {
    const shop = await openShop(port, texts, 'pp-basic');
    const id = await payByNagad(shop, basicId, monthId, 149);
    expect((await paymentRow(id)).prepaid_credit).toBe('50.00');
    // Trusted: the plan is on at the TrxID, with no credits yet.
    expect((await standing(shop)).plan_id).toBe(basicId);
    expect(await pots(shop)).toEqual({ total: '0.00', prepaid: '0.00' });
    await queue.approve(id, OPERATOR_ID);
    expect(await pots(shop)).toEqual({ total: '50.00', prepaid: '50.00' });
    const credited = (await entries(shop)).at(-1);
    expect(credited?.type).toBe(LedgerEntryType.TopUp);
    expect(credited?.pot).toBe(CreditPot.Prepaid);
    expect(credited?.reference).toMatchObject({ kind: 'plan_credit', planPaymentId: id });
  });

  it('TF-D4: a trusted Basic payment rejected has no credits to take back', async () => {
    const shop = await openShop(port, texts, 'pp-reject');
    const id = await payByNagad(shop, basicId, monthId, 149);
    await queue.reject(id, OPERATOR_ID, 'Not in the Nagad statement');
    expect(await pots(shop)).toEqual({ total: '0.00', prepaid: '0.00' });
    expect(await entries(shop)).toEqual([]);
  });

  it('the owner, 2026-12-07: a 3-month term gives 3 months of credit; its discount comes off the fee', async () => {
    const shop = await openShop(port, texts, 'pp-three');
    const id = await payByNagad(shop, basicId, threeMonthsId, 420);
    expect((await paymentRow(id)).prepaid_credit).toBe('150.00');
    await queue.approve(id, OPERATOR_ID);
    expect(await pots(shop)).toEqual({ total: '150.00', prepaid: '150.00' });
  });

  it('any plan can carry a credit; a plan with none behaves exactly as before', async () => {
    const growth = await openShop(port, texts, 'pp-growth');
    const paid = await payByNagad(growth, growthId, monthId, 649);
    expect((await paymentRow(paid)).prepaid_credit).toBe('100.00');
    await queue.approve(paid, OPERATOR_ID);
    expect((await pots(growth)).prepaid).toBe('100.00');

    const starter = await openShop(port, texts, 'pp-starter');
    const plain = await payByNagad(starter, starterId, monthId, 349);
    expect((await paymentRow(plain)).prepaid_credit).toBe('0.00');
    await queue.approve(plain, OPERATOR_ID);
    expect(await pots(starter)).toEqual({ total: '0.00', prepaid: '0.00' });
    expect(await entries(starter)).toEqual([]);
  });

  it('PP-11, §5.1: a charge spends prepaid credits first, and splits across the pots as one charge', async () => {
    const shop = await openShop(port, texts, 'pp-spend');
    await balance.creditStandalone({
      tenantId: shop.tenantId,
      type: LedgerEntryType.TopUp,
      amount: '10.00',
    });
    await balance.runStandalone(shop.tenantId, (tx) =>
      balance.creditPrepaid(tx, {
        tenantId: shop.tenantId,
        amount: '5.00',
        planPaymentId: randomUUID(),
      }),
    );
    const charged = await balance.chargeStandalone({
      tenantId: shop.tenantId,
      type: LedgerEntryType.OrderFee,
      amount: '7.00',
    });
    expect(charged.amount).toBe('-7.00');
    expect(await pots(shop)).toEqual({ total: '8.00', prepaid: '0.00' });
    const parts = (await entries(shop)).slice(-2);
    expect(parts.map((p) => [p.pot, p.amount])).toEqual([
      [CreditPot.Prepaid, '-5.00'],
      [CreditPot.TopUp, '-2.00'],
    ]);

    // §5.1: a reversal gives each part back to its own pot.
    await balance.creditStandalone({
      tenantId: shop.tenantId,
      type: LedgerEntryType.Reversal,
      amount: '7.00',
      reference: { reverses: charged.id, reason: 'test' },
    });
    expect(await pots(shop)).toEqual({ total: '15.00', prepaid: '5.00' });
  });

  it('§5.1: a charge the total cannot cover is refused whole -- nothing is split, nothing charged', async () => {
    const shop = await openShop(port, texts, 'pp-short');
    await balance.creditStandalone({
      tenantId: shop.tenantId,
      type: LedgerEntryType.TopUp,
      amount: '10.00',
    });
    await balance.runStandalone(shop.tenantId, (tx) =>
      balance.creditPrepaid(tx, {
        tenantId: shop.tenantId,
        amount: '5.00',
        planPaymentId: randomUUID(),
      }),
    );
    await expect(
      balance.chargeStandalone({
        tenantId: shop.tenantId,
        type: LedgerEntryType.OrderFee,
        amount: '20.00',
      }),
    ).rejects.toMatchObject({ code: 'quota_exceeded' });
    expect(await pots(shop)).toEqual({ total: '15.00', prepaid: '5.00' });
  });

  it('PP-10: a plan is paid from top-up credits only', async () => {
    const shop = await openShop(port, texts, 'pp-topup-only');
    await balance.runStandalone(shop.tenantId, (tx) =>
      balance.creditPrepaid(tx, {
        tenantId: shop.tenantId,
        amount: '400.00',
        planPaymentId: randomUUID(),
      }),
    );
    await expect(
      balance.chargeStandalone({
        tenantId: shop.tenantId,
        type: LedgerEntryType.PlanPayment,
        amount: '349.00',
        topUpOnly: true,
      }),
    ).rejects.toMatchObject({ code: 'quota_exceeded' });
    await balance.creditStandalone({
      tenantId: shop.tenantId,
      type: LedgerEntryType.TopUp,
      amount: '349.00',
    });
    await balance.chargeStandalone({
      tenantId: shop.tenantId,
      type: LedgerEntryType.PlanPayment,
      amount: '349.00',
      topUpOnly: true,
    });
    expect(await pots(shop)).toEqual({ total: '400.00', prepaid: '400.00' });
  });

  it('PP-12, PP-13: the prepaid credits carry over in grace, and are cancelled when it ends (PP-17)', async () => {
    const shop = await openShop(port, texts, 'pp-forfeit');
    await onPlan(shop, basicId, -1, 'active');
    await balance.creditStandalone({
      tenantId: shop.tenantId,
      type: LedgerEntryType.TopUp,
      amount: '20.00',
    });
    await balance.runStandalone(shop.tenantId, (tx) =>
      balance.creditPrepaid(tx, {
        tenantId: shop.tenantId,
        amount: '17.95',
        planPaymentId: randomUUID(),
      }),
    );
    const lifecycle = app.get(LifecycleService);
    // Day 1 after the end: grace -- nothing is cancelled.
    await lifecycle.runTick(new Date());
    expect((await standing(shop)).state).toBe('grace');
    expect((await pots(shop)).prepaid).toBe('17.95');
    // Past grace: read-only, and the prepaid credits go in one entry; the top-up credits stay.
    await lifecycle.runTick(new Date(Date.now() + 10 * DAY_MS));
    expect((await standing(shop)).state).not.toBe('grace');
    expect(await pots(shop)).toEqual({ total: '20.00', prepaid: '0.00' });
    const cancel = (await entries(shop)).at(-1);
    expect(cancel?.pot).toBe(CreditPot.Prepaid);
    expect(cancel?.amount).toBe('-17.95');
    expect(cancel?.reference).toMatchObject({ kind: 'prepaid_cancelled', reason: 'lapsed' });
  });

  it('§5.1: a renewal sent before the end of grace and still being checked holds the cancel', async () => {
    const shop = await openShop(port, texts, 'pp-hold');
    await onPlan(shop, basicId, -1, 'active');
    await balance.runStandalone(shop.tenantId, (tx) =>
      balance.creditPrepaid(tx, {
        tenantId: shop.tenantId,
        amount: '30.00',
        planPaymentId: randomUUID(),
      }),
    );
    // Trust off for this one: the renewal waits for its check, the shop lapsing meanwhile.
    await app
      .get(PlatformSettingsService)
      .set(PlatformSettingKey.TrustFirstPayments, false, OPERATOR_ID);
    const id = await payByNagad(shop, basicId, monthId, 149);
    await app.get(LifecycleService).runTick(new Date(Date.now() + 10 * DAY_MS));
    expect((await pots(shop)).prepaid).toBe('30.00');
    await queue.reject(id, OPERATOR_ID, 'Not found');
    await app.get(LifecycleService).runTick(new Date(Date.now() + 10 * DAY_MS));
    expect((await pots(shop)).prepaid).toBe('0.00');
  });

  it('§7 (TRL-07 replaced): a trial that ends unpaid goes into grace, never pay-as-you-go', async () => {
    const shop = await openShop(port, texts, 'pp-trial');
    await admin.query(
      "UPDATE control.tenants SET period_end = now() - interval '1 hour' WHERE id = $1",
      [shop.tenantId],
    );
    expect(await app.get(TrialLifecycleService).convertExpiredTrials()).toBeGreaterThanOrEqual(1);
    expect((await standing(shop)).state).toBe('grace');
  });

  it('PP-15: Basic charges the product fee from credits; a plan without usage fees charges none', async () => {
    const basic = await openShop(port, texts, 'pp-fee');
    await onPlan(basic, basicId, 20);
    await balance.creditStandalone({
      tenantId: basic.tenantId,
      type: LedgerEntryType.TopUp,
      amount: '50.00',
    });
    const made = await basic.post('/products', { name: 'Cotton kurti', basePrice: 950 });
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    expect((await entries(basic)).some((e) => e.type === LedgerEntryType.ProductFee)).toBe(true);

    const starter = await openShop(port, texts, 'pp-nofee');
    await onPlan(starter, starterId, 20);
    const plain = await starter.post('/products', { name: 'Cotton kurti', basePrice: 950 });
    expect(plain.status, JSON.stringify(plain.body)).toBe(201);
    expect(await entries(starter)).toEqual([]);
  });

  it('the trial card (the owner, 2026-12-08): GET /plans/trial gives its limits and days, with no session', async () => {
    const answer = await getJson(port, '/plans/trial', { host: 'localhost' });
    expect(answer.status, JSON.stringify(answer.body)).toBe(200);
    const data = answer.body as { limits: Record<string, unknown>; days: number };
    expect(data.days).toBe(30);
    expect(Object.keys(data.limits).length).toBeGreaterThan(0);
    await app.get(PlatformSettingsService).set(PlatformSettingKey.TrialDays, 14, OPERATOR_ID);
    const shorter = await getJson(port, '/plans/trial', { host: 'localhost' });
    expect((shorter.body as { days: number }).days).toBe(14);
    await app.get(PlatformSettingsService).set(PlatformSettingKey.TrialDays, 30, OPERATOR_ID);
  });
});
