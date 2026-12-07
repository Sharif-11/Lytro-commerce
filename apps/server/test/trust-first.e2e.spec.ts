import 'dotenv/config';
import { randomBytes, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PaymentMethod, PaymentWay, PlatformSettingKey } from '@lytronix/validators';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app/app.module';
import { ClientIp } from '../src/common/client-ip';
import { headerValue, type HttpRequest } from '../src/common/http';
import { PlatformWalletsService } from '../src/modules/balance/services/platform-wallets.service';
import { PaymentQueueService } from '../src/modules/billing/services/payment-queue.service';
import { TrustFirstPayments } from '../src/modules/billing/services/trust-first.service';
import { GATEWAY_FETCH } from '../src/modules/gateway/tokens';
import { ListenerPairing } from '../src/modules/listener/services/listener-pairing';
import { LytroPaymentMethods } from '../src/modules/lytro-payments/services/lytro-payment-methods';
import {
  TRUST_SMS_WAIT_MS,
  TrustSmsCheck,
} from '../src/modules/lytro-payments/services/trust-sms-check';
import { PlanPaymentsService } from '../src/modules/payments/services/plan-payments.service';
import { PlatformSettingsService } from '../src/modules/platform-settings/services/platform-settings.service';
import { GatewayReconcileTickWorker } from '../src/modules/shared/queue-workers/services/gateway-reconcile-tick-worker';
import { PaymentSessionExpiryTickWorker } from '../src/modules/shared/queue-workers/services/payment-session-expiry-tick-worker';
import { SMS_PROVIDER } from '../src/modules/shared/messaging/tokens';
import { listenOn } from './support/bootstrap';
import { prepareTestDatabase } from './support/database';
import { FakeBkash, RIGHT_SECRET } from './support/fake-bkash';
import { sendExact, type HttpResult } from './support/http';
import { payPage, screenOf, type PayPageAnswer } from './support/pay-page';
import { openShop, type ShopClient } from './support/shop-client';
import { SmsCapture } from './support/sms-capture';

// TRUST-FIRST-PAYMENTS (the owner, 2026-12-07): a plan or add-on a shop pays Lytro for by a method on the listener or
// manual way turns on at its TrxID; its check confirms it (the invoice comes then); a rejection puts the shop back. Every
// TF case in docs/TRUST-FIRST-PAYMENTS.md §3 has a test here. Runs only when DATABASE_TEST_ADMIN_URL is set.
const ADMIN_URL = process.env['DATABASE_TEST_ADMIN_URL'];
const DB_NAME = 'lytronix_trust_first_test';
const describeIfDatabase = ADMIN_URL ? describe : describe.skip;
const OPERATOR_ID = randomUUID();
const VERSION = '1.0.0';
const SENDER = '01811000002';
const DAY_MS = 24 * 60 * 60 * 1000;

let app: INestApplication;
let port: number;
let admin: pg.Client;
let methods: LytroPaymentMethods;
let queue: PaymentQueueService;
let trust: TrustFirstPayments;
let termId = '';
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

interface Row {
  id: string;
  kind: string;
  status: string;
  trusted_at: Date | null;
  trust_settled_at: Date | null;
  sms_missing_at: Date | null;
}

interface Standing {
  state: string;
  plan_id: string | null;
  period_end: Date | null;
}

function trx(): string {
  return randomBytes(5).toString('hex').toUpperCase();
}

function refOf(url: string): string {
  return url.slice(url.lastIndexOf('/') + 1);
}

async function row(id: string): Promise<Row> {
  const found = await admin.query<Row>('SELECT * FROM control.plan_payments WHERE id = $1', [id]);
  const first = found.rows[0];
  if (!first) throw new Error('no such payment');
  return first;
}

async function standing(shop: ShopClient): Promise<Standing> {
  const found = await admin.query<Standing>(
    'SELECT state, plan_id, period_end FROM control.tenants WHERE id = $1',
    [shop.tenantId],
  );
  const first = found.rows[0];
  if (!first) throw new Error('no such shop');
  return first;
}

async function invoicesOf(paymentId: string): Promise<number> {
  const found = await admin.query<{ n: string }>(
    'SELECT count(*)::text AS n FROM control.invoices WHERE plan_payment_id = $1',
    [paymentId],
  );
  return Number(found.rows[0]?.n ?? 0);
}

async function noticesOf(shop: ShopClient): Promise<string[]> {
  const found = await admin.query<{ text: string }>(
    "SELECT row_to_json(n)::text AS text FROM tenant.notifications n WHERE tenant_id = $1 AND kind = 'account_notice' ORDER BY created_at",
    [shop.tenantId],
  );
  return found.rows.map((each) => each.text);
}

/** A plan's quote on the payment page: its id and the page's address. */
async function planPage(
  shop: ShopClient,
  planId = starterId,
): Promise<{ id: string; ref: string }> {
  const quoted = await shop.post('/billing/quote', { planId, billingTermId: termId, amount: 449 });
  expect(quoted.status, JSON.stringify(quoted.body)).toBe(201);
  const { id } = quoted.body as { id: string };
  return { id, ref: await pageOf(shop, id) };
}

async function pageOf(shop: ShopClient, id: string): Promise<string> {
  const opened = await shop.post(`/billing/payments/${id}/page`, { from: 'checkout' });
  expect(opened.status, JSON.stringify(opened.body)).toBe(201);
  return refOf((opened.body as { url: string }).url);
}

function page(ref: string, query = '?lang=en'): Promise<PayPageAnswer> {
  return payPage(port, 'GET', `/${ref}${query}`);
}

async function typeId(
  ref: string,
  method: 'bkash' | 'nagad',
  transactionId = trx(),
): Promise<string> {
  const typed = await payPage(port, 'POST', `/${ref}/transaction`, {
    lang: 'en',
    method,
    transactionId,
    senderNumber: SENDER,
  });
  expect(typed.status, typed.text.slice(0, 300)).toBeLessThan(400);
  return transactionId;
}

/** A shop already on Starter, its period running to `daysLeft` from now. */
async function activeShop(prefix: string, daysLeft = 10): Promise<ShopClient> {
  const shop = await openShop(port, texts, prefix);
  await admin.query(
    `UPDATE control.tenants SET state = 'active', plan_id = $2, plan_snapshot = $3, billing_term_id = $4,
       period_start = now(), period_end = now() + ($5 || ' days')::interval WHERE id = $1`,
    [
      shop.tenantId,
      starterId,
      JSON.stringify({ products: 100, staff: 3, storage_mb: 100, bandwidth_gb: 10 }),
      termId,
      String(daysLeft),
    ],
  );
  return shop;
}

async function lytroPhone(): Promise<{ token: string; installationId: string }> {
  const { code } = await app.get(ListenerPairing).createLytroCode(OPERATOR_ID);
  const installationId = `install-${randomUUID()}`;
  const paired = await sendExact(
    port,
    'POST',
    '/v1/listener/pair',
    { code, installationId, model: 'Redmi 12' },
    {
      host: 'api.localhost',
      'content-type': 'application/json',
      'x-test-visitor': `198.51.100.${String(Math.floor(Math.random() * 250))}`,
      'x-app-version': VERSION,
    },
  );
  expect(paired.status, JSON.stringify(paired.body)).toBe(201);
  return { token: (paired.body as { token: string }).token, installationId };
}

function forward(
  phone: { token: string; installationId: string },
  transactionId: string,
  amount = '449.00',
): Promise<HttpResult> {
  const text = `You have received Tk ${amount} from ${SENDER}. Fee Tk 0.00. Balance Tk 1,500.00. TrxID ${transactionId} at 03/11/2026 13:58`;
  return sendExact(
    port,
    'POST',
    '/v1/listener/messages',
    { messages: [{ sender: 'bKash', text, receivedAt: new Date().toISOString() }] },
    {
      host: 'api.localhost',
      authorization: `Bearer ${phone.token}`,
      'x-installation-id': phone.installationId,
      'x-app-version': VERSION,
      'content-type': 'application/json',
    },
  );
}

beforeAll(async () => {
  if (!ADMIN_URL) return;
  const urls = await prepareTestDatabase(ADMIN_URL, DB_NAME);
  process.env['DATABASE_URL'] = urls.appDbUrl;
  process.env['OTP_SECRET'] = 'trust-first-otp-secret-0123456789abcdef';
  process.env['PLATFORM_DOMAIN'] = 'localhost';
  admin = new pg.Client({ connectionString: urls.adminDbUrl });
  await admin.connect();
  termId =
    (
      await admin.query<{ id: string }>(
        `INSERT INTO control.billing_terms (label_bn, label_en, months, visible, display_order)
         VALUES ('১ মাস', '1 month', 1, true, 0) RETURNING id`,
      )
    ).rows[0]?.id ?? '';
  starterId =
    (
      await admin.query<{ id: string }>(
        'INSERT INTO control.plans (name, rank, for_sale, limits) VALUES ($1, 970, true, $2) RETURNING id',
        ['Starter', JSON.stringify({ products: 100, staff: 3, storage_mb: 100, bandwidth_gb: 10 })],
      )
    ).rows[0]?.id ?? '';
  growthId =
    (
      await admin.query<{ id: string }>(
        'INSERT INTO control.plans (name, rank, for_sale, limits) VALUES ($1, 980, true, $2) RETURNING id',
        ['Growth', JSON.stringify({ products: 500, staff: 6, storage_mb: 500, bandwidth_gb: 50 })],
      )
    ).rows[0]?.id ?? '';
  await admin.query(
    'INSERT INTO control.plan_prices (plan_id, billing_term_id, price) VALUES ($1, $2, $3), ($4, $2, $5)',
    [starterId, termId, '449.00', growthId, '849.00'],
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
  methods = app.get(LytroPaymentMethods);
  queue = app.get(PaymentQueueService);
  trust = app.get(TrustFirstPayments);
  const wallets = app.get(PlatformWalletsService);
  await wallets.create(
    { provider: 'bKash', number: '01700000000', label: 'One', enabled: true, displayOrder: 0 },
    OPERATOR_ID,
  );
  await wallets.create(
    { provider: 'Nagad', number: '01700000001', label: 'One', enabled: true, displayOrder: 1 },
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
  // bKash on Lytro's phone, Nagad by hand -- the ways a fresh install starts with; no phone paired.
  await admin.query('DELETE FROM control.platform_payment_methods');
  await admin.query('DELETE FROM control.platform_gateway_accounts');
  await admin.query(
    'UPDATE control.listener_devices SET revoked_at = now() WHERE tenant_id IS NULL AND revoked_at IS NULL',
  );
  await app
    .get(PlatformSettingsService)
    .set(PlatformSettingKey.TrustFirstPayments, true, OPERATOR_ID);
});

describeIfDatabase('trust first (TRUST-FIRST-PAYMENTS)', () => {
  it('starts on, from the day it shipped (TF-D1, TF-D6)', async () => {
    const settings = await admin.query<{ key: string; value: unknown }>(
      "SELECT key, value FROM control.platform_settings WHERE key IN ('trust_first_payments', 'trust_first_since') ORDER BY key",
    );
    expect(settings.rows.map((each) => each.key)).toEqual([
      'trust_first_payments',
      'trust_first_since',
    ]);
    expect(Number.isNaN(Date.parse(String(settings.rows[1]?.value)))).toBe(false);
  });

  it("TF-01: a trial shop's plan turns on at its TrxID, the invoice only at its check (TF-D8)", async () => {
    const shop = await openShop(port, texts, 'tf-buy');
    const { id, ref } = await planPage(shop);
    await typeId(ref, 'nagad');
    const trusted = await row(id);
    expect(trusted.status).toBe('pending');
    expect(trusted.trusted_at).not.toBeNull();
    const on = await standing(shop);
    expect(on.state).toBe('active');
    expect(on.plan_id).toBe(starterId);
    expect(await invoicesOf(id)).toBe(0);
    const shown = await page(ref);
    expect(screenOf(shown)).toBe('trusted');
    expect(shown.text).toContain('Your plan is on');
    expect(shown.text).toContain('Starter · 1 month · until');

    await queue.approve(id, OPERATOR_ID);
    const verified = await row(id);
    expect(verified.status).toBe('verified');
    expect(verified.trust_settled_at).not.toBeNull();
    expect(await invoicesOf(id)).toBe(1);
    expect((await standing(shop)).period_end).toEqual(on.period_end);
    const notices = await noticesOf(shop);
    expect(notices.at(-1)).toContain('449 TK payment confirmed');
    expect(notices.at(-1)).toContain('Starter stays on');
  });

  it('TF-01: rejected, the shop goes back to its trial exactly as it stood', async () => {
    const shop = await openShop(port, texts, 'tf-back');
    const before = await standing(shop);
    const { id, ref } = await planPage(shop);
    await typeId(ref, 'nagad');
    expect((await standing(shop)).state).toBe('active');
    await queue.reject(id, OPERATOR_ID, 'No money in the Nagad statement');
    expect(await standing(shop)).toEqual(before);
    expect(await invoicesOf(id)).toBe(0);
    expect((await row(id)).trust_settled_at).not.toBeNull();
    const shown = await page(ref);
    expect(screenOf(shown)).toBe('rejected');
    expect(shown.text).toContain('so the plan went back to how it was');
    expect((await noticesOf(shop)).at(-1)).toContain('449 TK payment not found');
  });

  it('TF-05, TF-D6, TF-D7, TF-27: a rejection takes trust away; turned back on, the next payment trusts again', async () => {
    const shop = await openShop(port, texts, 'tf-again');
    const first = await planPage(shop);
    await typeId(first.ref, 'nagad');
    await queue.reject(first.id, OPERATOR_ID, 'Not found');
    expect((await trust.shopTrust(shop.tenantId)).on).toBe(false);

    const second = await planPage(shop);
    await typeId(second.ref, 'nagad');
    expect((await row(second.id)).trusted_at).toBeNull();
    expect((await standing(shop)).state).toBe('trial');
    const waiting = await page(second.ref);
    expect(screenOf(waiting)).toBe('manual');
    expect(waiting.text).toContain('An earlier payment was rejected');
    await queue.reject(second.id, OPERATOR_ID, 'Still not found');

    const restored = await trust.restore(shop.tenantId, OPERATOR_ID, 'A typing mistake', null);
    expect(restored.on).toBe(true);
    expect(restored.restoredAt).not.toBeNull();
    const audit = await admin.query<{ n: string }>(
      "SELECT count(*)::text AS n FROM control.platform_audit_log WHERE action = 'trust_first_restored' AND target_id = $1",
      [shop.tenantId],
    );
    expect(audit.rows[0]?.n).toBe('1');
    const third = await planPage(shop);
    await typeId(third.ref, 'nagad');
    expect((await row(third.id)).trusted_at).not.toBeNull();
    expect((await standing(shop)).state).toBe('active');
  });

  it('TF-04, TF-D3: a second payment while one is trusted waits for its check', async () => {
    const shop = await openShop(port, texts, 'tf-open');
    const first = await planPage(shop);
    await typeId(first.ref, 'nagad');
    expect((await row(first.id)).trusted_at).not.toBeNull();
    const addonId = (
      await admin.query<{ id: string }>("SELECT id FROM control.addons WHERE key = 'extra_seat'")
    ).rows[0]?.id;
    const quoted = await shop.post('/addons/quote', { addonId });
    expect(quoted.status, JSON.stringify(quoted.body)).toBe(201);
    const paymentId = (quoted.body as { payment: { id: string } }).payment.id;
    const ref = await pageOf(shop, paymentId);
    await typeId(ref, 'nagad');
    expect((await row(paymentId)).trusted_at).toBeNull();
    const waiting = await page(ref);
    expect(screenOf(waiting)).toBe('manual');
    expect(waiting.text).toContain('Another payment of yours is still being checked');
  });

  it('TF-08: an add-on turns on at its TrxID and goes off when rejected', async () => {
    const shop = await activeShop('tf-addon');
    const addonId = (
      await admin.query<{ id: string }>("SELECT id FROM control.addons WHERE key = 'extra_seat'")
    ).rows[0]?.id;
    const quoted = await shop.post('/addons/quote', { addonId });
    expect(quoted.status, JSON.stringify(quoted.body)).toBe(201);
    const paymentId = (quoted.body as { payment: { id: string } }).payment.id;
    const ref = await pageOf(shop, paymentId);
    await typeId(ref, 'nagad');
    expect((await row(paymentId)).trusted_at).not.toBeNull();
    const purchase = async (): Promise<string | undefined> =>
      (
        await admin.query<{ status: string }>(
          'SELECT status FROM control.addon_purchases WHERE plan_payment_id = $1',
          [paymentId],
        )
      ).rows[0]?.status;
    expect(await purchase()).toBe('active');
    const shown = await page(ref);
    expect(screenOf(shown)).toBe('trusted');
    expect(shown.text).toContain('Your add-on is on');
    await queue.reject(paymentId, OPERATOR_ID, 'Not found');
    expect(await purchase()).toBe('cancelled');
    expect((await noticesOf(shop)).at(-1)).toContain('add-on is off');
  });

  it('TF-02: a renewal extends the period at once, and the old end comes back when rejected', async () => {
    const shop = await activeShop('tf-renew', 10);
    const before = await standing(shop);
    const { id, ref } = await planPage(shop);
    expect((await row(id)).kind).toBe('renewal');
    await typeId(ref, 'nagad');
    const extended = await standing(shop);
    expect(extended.period_end?.getTime()).toBeGreaterThan(
      (before.period_end?.getTime() ?? 0) + 27 * DAY_MS,
    );
    await queue.reject(id, OPERATOR_ID, 'Not found');
    expect(await standing(shop)).toEqual(before);
  });

  it('TF-07: an upgrade turns the bigger plan on, and goes back to the old plan and period when rejected', async () => {
    const shop = await activeShop('tf-upgrade', 10);
    const before = await standing(shop);
    const quoted = await shop.post('/billing/upgrade/quote', {
      planId: growthId,
      billingTermId: termId,
    });
    expect(quoted.status, JSON.stringify(quoted.body)).toBe(201);
    const { id } = quoted.body as { id: string };
    await typeId(await pageOf(shop, id), 'nagad');
    expect((await standing(shop)).plan_id).toBe(growthId);
    await queue.reject(id, OPERATOR_ID, 'Not found');
    expect(await standing(shop)).toEqual(before);
  });

  it('TF-03: a lapsed shop is active at once, and lapsed again when rejected', async () => {
    const shop = await activeShop('tf-lapsed', 10);
    await admin.query(
      "UPDATE control.tenants SET state = 'grace', period_end = now() - interval '1 day' WHERE id = $1",
      [shop.tenantId],
    );
    const before = await standing(shop);
    const { id, ref } = await planPage(shop);
    await typeId(ref, 'nagad');
    expect((await standing(shop)).state).toBe('active');
    await queue.reject(id, OPERATOR_ID, 'Not found');
    expect(await standing(shop)).toEqual(before);
  });

  it('TF-14: a TrxID already used is refused, as before trust first', async () => {
    const shop = await openShop(port, texts, 'tf-used');
    const first = await planPage(shop);
    const transactionId = await typeId(first.ref, 'nagad');
    await queue.approve(first.id, OPERATOR_ID);
    const other = await openShop(port, texts, 'tf-used-2');
    const second = await planPage(other);
    const typed = await payPage(port, 'POST', `/${second.ref}/transaction`, {
      lang: 'en',
      method: 'nagad',
      transactionId,
      senderNumber: SENDER,
    });
    expect(typed.text).toContain('already');
    expect((await row(second.id)).trusted_at).toBeNull();
  });

  it('TF-18: a shop whose deletion has begun is never trusted', async () => {
    const shop = await openShop(port, texts, 'tf-deleting');
    const { id, ref } = await planPage(shop);
    await admin.query('UPDATE control.tenants SET deleted_at = now() WHERE id = $1', [
      shop.tenantId,
    ]);
    await typeId(ref, 'nagad').catch(() => '');
    expect((await row(id)).trusted_at).toBeNull();
  });

  it('TF-19: a suspended shop is trusted like any other, and stays suspended', async () => {
    const shop = await openShop(port, texts, 'tf-suspended');
    const { id, ref } = await planPage(shop);
    await admin.query(
      "UPDATE control.tenants SET suspended_at = now(), suspended_reason = 'checking' WHERE id = $1",
      [shop.tenantId],
    );
    await typeId(ref, 'nagad');
    expect((await row(id)).trusted_at).not.toBeNull();
    const suspended = await admin.query<{ suspended_at: Date | null }>(
      'SELECT suspended_at FROM control.tenants WHERE id = $1',
      [shop.tenantId],
    );
    expect(suspended.rows[0]?.suspended_at).not.toBeNull();
  });

  it('TF-10: money put on the balance instead undoes the plan and credits what arrived', async () => {
    const shop = await openShop(port, texts, 'tf-credit');
    const before = await standing(shop);
    const { id, ref } = await planPage(shop);
    await typeId(ref, 'nagad');
    await queue.creditInstead(id, OPERATOR_ID, null, '400.00');
    expect(await standing(shop)).toEqual(before);
    const balance = await shop.get('/balance');
    expect(Number((balance.body as { amount: string }).amount)).toBe(400);
  });

  it('TF-20: the plan moved on before the rejection; only the days this payment gave are taken back', async () => {
    const shop = await openShop(port, texts, 'tf-moved');
    const { id, ref } = await planPage(shop);
    await typeId(ref, 'nagad');
    const trusted = (await row(id)) as Row & {
      trust: { after: { periodStart: string; periodEnd: string } };
    };
    // An extension of five days meanwhile (ADM-04), as the console's would.
    await admin.query(
      "UPDATE control.tenants SET period_end = period_end + interval '5 days' WHERE id = $1",
      [shop.tenantId],
    );
    await queue.reject(id, OPERATOR_ID, 'Not found');
    const after = await standing(shop);
    expect(after.plan_id).toBe(starterId);
    const expected = new Date(trusted.trust.after.periodStart).getTime() + 5 * DAY_MS;
    expect(Math.abs((after.period_end?.getTime() ?? 0) - expected)).toBeLessThan(1000);
  });

  it('TF-06, TF-D9: a payment whose seller typed less than the price is never trusted', async () => {
    const shop = await openShop(port, texts, 'tf-less');
    const { id } = await planPage(shop);
    await admin.query(
      "UPDATE control.plan_payments SET status = 'needs_review', transaction_id = $2, submitted_at = now() WHERE id = $1",
      [id, trx()],
    );
    const payments = app.get(PlanPaymentsService);
    const payment = await payments.find(id);
    const refusal = await payments.run((tx) =>
      trust.refusalWithin(tx, payment, PaymentWay.Manual, new Date()),
    );
    expect(refusal).toBe('amount');
  });

  it('TF-15, TF-D4: a top-up is never trusted, and its page says the balance comes after the check', async () => {
    const shop = await openShop(port, texts, 'tf-topup');
    const quoted = await shop.post('/balance/top-up/quote', { amount: 500 });
    const { id } = quoted.body as { id: string };
    const opened = await shop.post(`/balance/top-up/${id}/page`, { from: 'balance' });
    const ref = refOf((opened.body as { url: string }).url);
    await typeId(ref, 'nagad');
    expect((await row(id)).trusted_at).toBeNull();
    const waiting = await page(ref);
    expect(screenOf(waiting)).toBe('manual');
    expect(waiting.text).toContain('It is added to your balance once checked');
  });

  it('TF-16, TF-D5: a method on automatic never trusts, even paid by hand', async () => {
    await methods.saveKeys(
      'bkash',
      {
        appKey: 'lytro-app-key',
        appSecret: RIGHT_SECRET,
        username: 'lytro-user',
        password: 'lytro-pass',
        sandbox: true,
        number: '01700000000',
      },
      OPERATOR_ID,
    );
    await methods.update('bkash', { way: PaymentWay.Automated }, OPERATOR_ID);
    const shop = await openShop(port, texts, 'tf-auto');
    const { id, ref } = await planPage(shop);
    await typeId(ref, 'bkash');
    expect((await row(id)).trusted_at).toBeNull();
    expect((await standing(shop)).state).toBe('trial');
  });

  it('TF-17: an SMS already there verifies the payment at once, with no trust step', async () => {
    const phone = await lytroPhone();
    const shop = await openShop(port, texts, 'tf-sms-first');
    const { id, ref } = await planPage(shop);
    const transactionId = trx();
    expect((await forward(phone, transactionId)).status).toBeLessThan(300);
    await typeId(ref, 'bkash', transactionId);
    const settled = await row(id);
    expect(settled.status).toBe('verified');
    expect(settled.trusted_at).toBeNull();
    expect(await invoicesOf(id)).toBe(1);
  });

  it('TF-23, TF-25, TF-D10: no SMS 15 minutes on flags it once with one push; the SMS later clears it and verifies', async () => {
    const phone = await lytroPhone();
    const shop = await openShop(port, texts, 'tf-flag');
    const { id, ref } = await planPage(shop);
    const transactionId = await typeId(ref, 'bkash');
    expect((await row(id)).trusted_at).not.toBeNull();
    // The phone reports in (an SMS of something else), so it is online when the 15 minutes are up.
    expect((await forward(phone, trx(), '1.00')).status).toBeLessThan(300);
    const check = app.get(TrustSmsCheck);
    expect(await check.flagDue(new Date(Date.now() + TRUST_SMS_WAIT_MS - 60_000))).toEqual([]);
    const later = new Date(Date.now() + TRUST_SMS_WAIT_MS + 60_000);
    const pushes = await check.flagDue(later);
    expect(pushes).toHaveLength(1);
    expect(pushes[0]?.title).toContain('SMS পাওয়া যায়নি');
    expect(pushes[0]?.body).toContain(transactionId);
    expect(pushes[0]?.url).toBe(`/queue/${id}`);
    expect((await row(id)).sms_missing_at).not.toBeNull();
    expect((await standing(shop)).state).toBe('active');
    expect(await check.flagDue(later)).toEqual([]);

    expect((await forward(phone, transactionId)).status).toBeLessThan(300);
    const verified = await row(id);
    expect(verified.status).toBe('verified');
    expect(verified.sms_missing_at).toBeNull();
    expect(await invoicesOf(id)).toBe(1);
  });

  it('TF-24: with Lytro’s phone offline, nothing is flagged', async () => {
    const shop = await openShop(port, texts, 'tf-offline');
    const { id, ref } = await planPage(shop);
    await typeId(ref, 'bkash');
    expect((await row(id)).trusted_at).not.toBeNull();
    expect(
      await app.get(TrustSmsCheck).flagDue(new Date(Date.now() + TRUST_SMS_WAIT_MS + 60_000)),
    ).toEqual([]);
    expect((await row(id)).sms_missing_at).toBeNull();
  });

  it('TF-26: a method checked by hand is never flagged', async () => {
    const phone = await lytroPhone();
    expect((await forward(phone, trx(), '1.00')).status).toBeLessThan(300);
    const shop = await openShop(port, texts, 'tf-hand');
    const { id, ref } = await planPage(shop);
    await typeId(ref, 'nagad');
    expect((await row(id)).trusted_at).not.toBeNull();
    // Other tests' bKash payments may be flagged now the phone is online; this one, by hand, never is.
    const pushes = await app
      .get(TrustSmsCheck)
      .flagDue(new Date(Date.now() + TRUST_SMS_WAIT_MS + 60_000));
    expect(pushes.map((push) => push.url)).not.toContain(`/queue/${id}`);
    expect((await row(id)).sms_missing_at).toBeNull();
  });

  it('TF-21: switched off, a payment waits for its check', async () => {
    await app
      .get(PlatformSettingsService)
      .set(PlatformSettingKey.TrustFirstPayments, false, OPERATOR_ID);
    const shop = await openShop(port, texts, 'tf-off');
    const { id, ref } = await planPage(shop);
    await typeId(ref, 'nagad');
    expect((await row(id)).trusted_at).toBeNull();
    expect((await standing(shop)).state).toBe('trial');
  });

  it('TF-22, the rollback guard: a trusted payment is settled once, and only by a release that knows it was trusted', async () => {
    const shop = await openShop(port, texts, 'tf-guard');
    const { id, ref } = await planPage(shop);
    await typeId(ref, 'nagad');
    // The previous release's approve or reject writes the status without trust_settled_at: refused.
    await expect(
      admin.query("UPDATE control.plan_payments SET status = 'verified' WHERE id = $1", [id]),
    ).rejects.toThrow(/settled only by a release/);
    await expect(
      admin.query("UPDATE control.plan_payments SET status = 'rejected' WHERE id = $1", [id]),
    ).rejects.toThrow(/settled only by a release/);
    await queue.approve(id, OPERATOR_ID);
    await expect(queue.approve(id, OPERATOR_ID)).rejects.toThrow();
    expect(await invoicesOf(id)).toBe(1);
  });

  it('the payment page itself: a trusted plan is on once the listener had its few seconds (sketch P1)', async () => {
    const shop = await openShop(port, texts, 'tf-page-bn');
    const { ref } = await planPage(shop);
    await typeId(ref, 'nagad');
    const bangla = await page(ref, '');
    expect(screenOf(bangla)).toBe('trusted');
    expect(bangla.text).toContain('প্ল্যান চালু হয়েছে');
    expect(bangla.text).toContain('যেটার জন্য');
    expect(PaymentMethod.Nagad).toBe('nagad');
  });
});
