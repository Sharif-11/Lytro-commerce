import 'dotenv/config';
import { randomInt, randomUUID } from 'node:crypto';
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { hash } from 'bcryptjs';
import { generate } from 'otplib';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../src/app/app.module';
import { SMS_PROVIDER } from '../src/modules/shared/messaging/tokens';
import { listenOn } from './support/bootstrap';
import { prepareTestDatabase } from './support/database';
import { cookieFrom, getJson, postJson, putJson, sendExact, type HttpResult } from './support/http';
import { errorOf, fieldsOf, openShop } from './support/shop-client';
import { SmsCapture } from './support/sms-capture';

// OPERATOR-CREATED-SHOPS-PLAN (CS-1 to CS-12, the owner 2026-11-30): a real shop Lytro makes for a seller from the
// console, set up in Lytro setup mode, handed over with a temporary password, and the seller's own from their first
// sign-in.

const ADMIN_URL = process.env['DATABASE_TEST_ADMIN_URL'];
const DB_NAME = 'lytronix_created_shops_test';
const SECRET = 'created-shops-e2e-secret-0123456789abcdefghij';
const API_HOST = 'api.localhost';
const describeIfDatabase = ADMIN_URL ? describe : describe.skip;
vi.setConfig({ testTimeout: 60_000, hookTimeout: 300_000 });

let app: INestApplication;
let port: number;
let admin: pg.Client;
let operator: Record<string, string> = {};
const texts = new SmsCapture();

async function operatorHeaders(): Promise<Record<string, string>> {
  const password = 'created-operator-9';
  const email = `sharif.${randomUUID().slice(0, 8)}@lytronix.internal`;
  await admin.query(
    'INSERT INTO control.operator_accounts (email, password_hash) VALUES ($1, $2)',
    [email, await hash(password, 12)],
  );
  const signedIn = await postJson(port, '/auth/operator/signin', { email, password });
  const code = await generate({ secret: (signedIn.body as { secret: string }).secret });
  const enrolled = await postJson(port, '/auth/operator/enroll', { email, password, code });
  return {
    cookie: cookieFrom(enrolled),
    'x-csrf-token': (enrolled.body as { csrfToken: string }).csrfToken,
  };
}

interface Options {
  plans: { id: string; name: string }[];
  businessTypes: { key: string }[];
}

interface CreatedShop {
  tenantId: string;
  slug: string;
  phone: string | null;
  phoneVerified: boolean;
  ordersPaused: boolean;
  hiddenFromSearch: boolean;
  sellerSignedInAt: string | null;
  handedOverAt: string | null;
  linkOpens: number;
}

async function makeShop(
  overrides: Partial<{
    phone: string | null;
    ordersPaused: boolean;
    hiddenFromSearch: boolean;
  }> = {},
): Promise<{ result: HttpResult; shop: CreatedShop; phone: string | null }> {
  const options = (await getJson(port, '/operator/created-shops/options', operator))
    .body as Options;
  const phone = overrides.phone === undefined ? texts.freshPhone() : overrides.phone;
  const slug = `nodi-${randomUUID().replace(/-/g, '').slice(0, 8)}`;
  const result = await postJson(
    port,
    '/operator/created-shops',
    {
      shopName: 'Nodi Fashion House',
      address: slug,
      businessType: options.businessTypes[0]?.key ?? 'clothing',
      phone,
      planId: options.plans[0]?.id ?? '',
      planDays: 60,
      ordersPaused: overrides.ordersPaused ?? true,
      hiddenFromSearch: overrides.hiddenFromSearch ?? true,
    },
    operator,
  );
  return { result, shop: result.body as CreatedShop, phone };
}

/** CS-3: the console's one-time link, then the dashboard spending it, as a browser does. */
async function enterSetup(tenantId: string): Promise<{ result: HttpResult; code: string }> {
  const link = await postJson(port, `/operator/created-shops/${tenantId}/setup-link`, {}, operator);
  expect(link.status, JSON.stringify(link.body)).toBe(200);
  const code = new URL((link.body as { url: string }).url).searchParams.get('code') ?? '';
  const result = await postJson(port, '/setup/enter', { code }, { host: 'localhost' });
  return { result, code };
}

function setupHeaders(entered: HttpResult): Record<string, string> {
  return {
    cookie: cookieFrom(entered),
    'x-csrf-token': (entered.body as { csrfToken: string }).csrfToken,
    host: 'localhost',
    origin: 'http://app.localhost',
  };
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
  if (!found) throw new Error('a created shop has a storefront key');
  return found;
}

function publicCall(
  caller: { key: string; origin: string },
  method: 'GET' | 'POST',
  path: string,
  payload?: unknown,
): Promise<HttpResult> {
  return sendExact(port, method, path, payload, {
    host: API_HOST,
    authorization: `Bearer ${caller.key}`,
    origin: caller.origin,
    'x-test-visitor': `203.0.113.${String(randomInt(1, 250))}`,
    ...(payload === undefined
      ? {}
      : { 'content-type': 'application/json', 'idempotency-key': randomUUID() }),
  });
}

async function placeOrder(slug: string): Promise<HttpResult> {
  return publicCall(await storefrontKey(slug), 'POST', '/v1/orders', {
    customerName: 'সাদিয়া রহমান',
    phone: '01811111111',
    locationId: 1,
    deliveryAddress: 'বাসা ১২/বি, রোড ৩',
    items: [{ variantId: randomUUID(), quantity: 1 }],
  });
}

describeIfDatabase('shops Lytro creates for a seller (OPERATOR-CREATED-SHOPS-PLAN)', () => {
  beforeAll(async () => {
    if (!ADMIN_URL) return;
    const urls = await prepareTestDatabase(ADMIN_URL, DB_NAME);
    process.env['DATABASE_URL'] = urls.appDbUrl;
    process.env['OTP_SECRET'] = 'created-shops-e2e-otp-secret-0123456789ab';
    process.env['PLATFORM_DOMAIN'] = 'localhost';
    process.env['STOREFRONT_SECRET'] = SECRET;
    admin = new pg.Client({ connectionString: urls.adminDbUrl });
    await admin.connect();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SMS_PROVIDER)
      .useValue(texts.provider)
      .compile();
    ({ app, port } = await listenOn(moduleRef));
    operator = await operatorHeaders();
  });

  afterAll(async () => {
    await app.close();
    await admin.end();
    delete process.env['STOREFRONT_SECRET'];
  });

  it('makes a real shop with no code sent, both safeguards on, and lists it (CS-1, CS-2, CS-9 to CS-11)', async () => {
    const sent = texts.sent.length;
    const { result, shop, phone } = await makeShop();
    expect(result.status, JSON.stringify(result.body)).toBe(201);
    expect(shop.phone).toBe(phone);
    // Batch 4 (plan §5): no code has reached the page's phone yet.
    expect(shop.phoneVerified).toBe(false);
    expect(shop.ordersPaused).toBe(true);
    expect(shop.hiddenFromSearch).toBe(true);
    expect(shop.sellerSignedInAt).toBeNull();
    // No message to anyone: Lytro pitches the shop itself.
    expect(texts.sent.length).toBe(sent);
    const list = await getJson(port, '/operator/created-shops', operator);
    const ids = (list.body as { shops: CreatedShop[] }).shops.map((each) => each.tenantId);
    expect(ids).toContain(shop.tenantId);
    // Its Activity says Lytro made it.
    const { rows } = await admin.query<{ actor_type: string }>(
      "SELECT actor_type FROM tenant.activity_log WHERE tenant_id = $1 AND action = 'shop_created_by_lytro'",
      [shop.tenantId],
    );
    expect(rows.map((row) => row.actor_type)).toEqual(['platform_support']);
  });

  it("refuses a phone that already has a Lytro account (CS-1's first case)", async () => {
    const seller = await openShop(port, texts, 'own');
    const { rows } = await admin.query<{ value: string }>(
      "SELECT value FROM control.subscriber_identities WHERE kind = 'phone' AND subscriber_id = (SELECT subscriber_id FROM control.tenants WHERE id = $1)",
      [seller.tenantId],
    );
    const { result } = await makeShop({ phone: rows[0]?.value ?? '' });
    expect(result.status).toBe(400);
    expect(fieldsOf(result)['phone']).toBeDefined();
  });

  it('opens setup mode by a one-time link, writes as Lytro, refuses what only the owner may (CS-3 to CS-5)', async () => {
    const { shop } = await makeShop();
    const { result, code } = await enterSetup(shop.tenantId);
    expect(result.status, JSON.stringify(result.body)).toBe(200);
    expect((result.body as { slug: string }).slug).toBe(shop.slug);
    const headers = setupHeaders(result);
    // The link is burned on first use.
    const again = await postJson(port, '/setup/enter', { code }, { host: 'localhost' });
    expect(again.status).toBe(404);
    expect(errorOf(again).code).toBe('not_found');

    const me = await getJson(port, '/me', headers);
    expect(me.status).toBe(200);
    expect((me.body as { setup: { operator: string } | null }).setup?.operator).toMatch(
      /^sharif\./,
    );

    // An ordinary write is allowed and goes to Activity as Lytro's.
    const category = await postJson(port, '/categories', { name: 'থ্রি-পিস' }, headers);
    expect(category.status, JSON.stringify(category.body)).toBe(201);
    const { rows } = await admin.query<{ actor_type: string }>(
      "SELECT actor_type FROM tenant.activity_log WHERE tenant_id = $1 AND action = 'category_created'",
      [shop.tenantId],
    );
    expect(rows.map((row) => row.actor_type)).toEqual(['platform_support']);

    // Only the owner adds money destinations, keys and the like.
    const key = await postJson(
      port,
      '/api-keys',
      { name: 'Site', websites: ['https://example.com'] },
      headers,
    );
    expect(key.status).toBe(403);
    expect(errorOf(key).details['setup']).toBe(true);
    // Reading stays open.
    expect((await getJson(port, '/api-keys', headers)).status).toBe(200);

    // Small-fixes batch 4: once its hours are up, the setup session says it expired, not just "sign in".
    await admin.query(
      "UPDATE control.sessions SET expires_at = now() - interval '1 minute' WHERE tenant_id = $1 AND setup_operator_id IS NOT NULL",
      [shop.tenantId],
    );
    const expired = await getJson(port, '/categories', headers);
    expect(expired.status).toBe(401);
    expect(errorOf(expired).details['setup']).toBe('expired');
  });

  it('pauses orders and hides the shop from search until the seller first signs in (CS-9, CS-10)', async () => {
    const { shop } = await makeShop();
    const key = await storefrontKey(shop.slug);
    const info = await publicCall(key, 'GET', '/v1/shop');
    expect(info.status, JSON.stringify(info.body)).toBe(200);
    expect(info.body).toMatchObject({
      ordersPaused: true,
      hiddenFromSearch: true,
      countsOpens: true,
    });
    const order = await placeOrder(shop.slug);
    expect(errorOf(order).code).toBe('tenant_offline');
    expect(errorOf(order).details['ordersPaused']).toBe(true);

    // CS-11: an opening is counted for the console's list.
    expect((await publicCall(key, 'POST', '/v1/shop/opened')).status).toBe(200);
    const view = await getJson(port, `/operator/created-shops/${shop.tenantId}`, operator);
    expect((view.body as CreatedShop).linkOpens).toBe(1);
  });

  it('hands over, and the first sign-in ends setup mode, the safeguards and the temporary password (CS-6 to CS-8, CS-12)', async () => {
    const { shop, phone } = await makeShop();
    const setup = await enterSetup(shop.tenantId);
    const setupH = setupHeaders(setup.result);

    const handover = await postJson(
      port,
      `/operator/created-shops/${shop.tenantId}/handover`,
      {},
      operator,
    );
    expect(handover.status, JSON.stringify(handover.body)).toBe(200);
    const first = (handover.body as { password: string }).password;
    // A new one replaces it, before the first sign-in only.
    const again = await postJson(
      port,
      `/operator/created-shops/${shop.tenantId}/handover`,
      {},
      operator,
    );
    const password = (again.body as { password: string }).password;
    expect(password).not.toBe(first);
    const old = await postJson(
      port,
      '/auth/signin',
      { phone, password: first },
      { host: 'localhost' },
    );
    expect(old.status).not.toBe(200);

    const signedIn = await postJson(
      port,
      '/auth/signin',
      { phone, password },
      { host: 'localhost' },
    );
    expect(signedIn.status, JSON.stringify(signedIn.body)).toBe(200);
    expect((signedIn.body as { next: string }).next).toBe('set-password');
    const seller = {
      cookie: cookieFrom(signedIn),
      'x-csrf-token': (signedIn.body as { csrfToken: string }).csrfToken,
      host: 'localhost',
      origin: 'http://app.localhost',
    };

    // Setup mode ended at once, the session open right then included, and it says the seller signed in (batch 4).
    const ended = await getJson(port, '/categories', setupH);
    expect(ended.status).toBe(401);
    expect(errorOf(ended).details['setup']).toBe('seller_signed_in');
    expect((await getJson(port, '/me', setupH)).status).toBe(401);
    // The temporary password stopped working.
    const reuse = await postJson(port, '/auth/signin', { phone, password }, { host: 'localhost' });
    expect(reuse.status).not.toBe(200);

    const welcome = await getJson(port, '/setup/welcome', seller);
    expect(welcome.status, JSON.stringify(welcome.body)).toBe(200);
    expect(welcome.body).toMatchObject({ slug: shop.slug, termsOwed: true });

    // The terms come with the first password.
    const without = await postJson(
      port,
      '/auth/password',
      { newPassword: 'nodi-own-2026' },
      seller,
    );
    expect(without.status).toBe(400);
    expect(fieldsOf(without)['acceptTerms']).toBeDefined();
    const set = await postJson(
      port,
      '/auth/password',
      { newPassword: 'nodi-own-2026', acceptTerms: true },
      seller,
    );
    expect(set.status, JSON.stringify(set.body)).toBe(200);
    const { rows } = await admin.query<{ terms_version: string | null }>(
      'SELECT terms_version FROM control.subscribers WHERE id = (SELECT subscriber_id FROM control.tenants WHERE id = $1)',
      [shop.tenantId],
    );
    expect(rows[0]?.terms_version).toBeTruthy();

    // The shop is the seller's: safeguards off, the period started, Lytro's access closed.
    const view = (await getJson(port, `/operator/created-shops/${shop.tenantId}`, operator))
      .body as CreatedShop;
    expect(view.sellerSignedInAt).not.toBeNull();
    expect(view.ordersPaused).toBe(false);
    expect(view.hiddenFromSearch).toBe(false);
    const period = await admin.query<{ days: number }>(
      'SELECT round(extract(epoch FROM period_end - period_start) / 86400)::int AS days FROM control.tenants WHERE id = $1',
      [shop.tenantId],
    );
    expect(period.rows[0]?.days).toBe(60);
    const link = await postJson(
      port,
      `/operator/created-shops/${shop.tenantId}/setup-link`,
      {},
      operator,
    );
    expect(link.status).toBe(409);
    const late = await postJson(
      port,
      `/operator/created-shops/${shop.tenantId}/handover`,
      {},
      operator,
    );
    expect(late.status).toBe(409);
    const order = await placeOrder(shop.slug);
    expect(errorOf(order).details['ordersPaused']).toBeUndefined();
  });

  describe('without the seller’s phone (CS-13, the owner 2026-12-02)', () => {
    const ownerIdentity = async (tenantId: string): Promise<string | null> =>
      (
        await admin.query<{ owner_identity_id: string | null }>(
          'SELECT owner_identity_id FROM control.tenants WHERE id = $1',
          [tenantId],
        )
      ).rows[0]?.owner_identity_id ?? null;

    it('makes the shop with no phone: no owner identity, setup mode and the shop work, nobody can sign in', async () => {
      const { result, shop } = await makeShop({ phone: null });
      expect(result.status, JSON.stringify(result.body)).toBe(201);
      expect(shop.phone).toBeNull();
      expect(await ownerIdentity(shop.tenantId)).toBeNull();
      const owner = await admin.query<{ phone: string | null }>(
        'SELECT phone FROM tenant.users WHERE tenant_id = $1 AND is_owner',
        [shop.tenantId],
      );
      expect(owner.rows[0]?.phone).toBeNull();
      // Setup mode, as with a phone.
      const setup = await enterSetup(shop.tenantId);
      expect(setup.result.status, JSON.stringify(setup.result.body)).toBe(200);
      // The shop's own pages are served (its storefront key works).
      expect((await storefrontKey(shop.slug)).key).not.toBe('');
      // The list says so: no phone.
      const list = (await getJson(port, '/operator/created-shops', operator)).body as {
        shops: CreatedShop[];
      };
      expect(list.shops.find((each) => each.tenantId === shop.tenantId)?.phone).toBeNull();
    });

    it('asks for the phone first at hand-over, then saves it with the password in one go', async () => {
      const { shop } = await makeShop({ phone: null });
      const bare = await postJson(
        port,
        `/operator/created-shops/${shop.tenantId}/handover`,
        {},
        operator,
      );
      expect(bare.status).toBe(400);
      expect(fieldsOf(bare)['phone']).toBeDefined();
      // Nothing was made by the refusal.
      const before = (await getJson(port, `/operator/created-shops/${shop.tenantId}`, operator))
        .body as CreatedShop;
      expect(before.handedOverAt).toBeNull();

      const phone = texts.freshPhone();
      const typed = `${phone.slice(0, 5)} ${phone.slice(5)}`;
      const handover = await postJson(
        port,
        `/operator/created-shops/${shop.tenantId}/handover`,
        { phone: typed },
        operator,
      );
      expect(handover.status, JSON.stringify(handover.body)).toBe(200);
      const made = handover.body as { phone: string; password: string };
      // Saved in its one form, digits together.
      expect(made.phone).toBe(phone);
      expect(await ownerIdentity(shop.tenantId)).not.toBeNull();
      const owner = await admin.query<{ phone: string | null }>(
        'SELECT phone FROM tenant.users WHERE tenant_id = $1 AND is_owner',
        [shop.tenantId],
      );
      expect(owner.rows[0]?.phone).toBe(phone);
      // Audited without the number.
      const audit = await admin.query<{ summary: unknown }>(
        "SELECT summary FROM tenant.activity_log WHERE tenant_id = $1 AND action = 'seller_phone_set'",
        [shop.tenantId],
      );
      expect(audit.rows).toHaveLength(1);
      expect(JSON.stringify(audit.rows[0]?.summary)).not.toContain(phone);
      // Re-opened, the hand-over needs no phone any more.
      const again = await postJson(
        port,
        `/operator/created-shops/${shop.tenantId}/handover`,
        {},
        operator,
      );
      expect(again.status, JSON.stringify(again.body)).toBe(200);
      expect((again.body as { phone: string }).phone).toBe(phone);
      // The seller signs in with the phone and the newest password.
      const signedIn = await postJson(
        port,
        '/auth/signin',
        { phone, password: (again.body as { password: string }).password },
        { host: 'localhost' },
      );
      expect(signedIn.status, JSON.stringify(signedIn.body)).toBe(200);
    });

    it('refuses a phone that already has a Lytro account, at hand-over and on "বদলান", leaving nothing made', async () => {
      const seller = await openShop(port, texts, 'taken');
      const { rows } = await admin.query<{ value: string }>(
        "SELECT value FROM control.subscriber_identities WHERE kind = 'phone' AND subscriber_id = (SELECT subscriber_id FROM control.tenants WHERE id = $1)",
        [seller.tenantId],
      );
      const taken = rows[0]?.value ?? '';
      const { shop } = await makeShop({ phone: null });
      const handover = await postJson(
        port,
        `/operator/created-shops/${shop.tenantId}/handover`,
        { phone: taken },
        operator,
      );
      expect(handover.status).toBe(400);
      expect(fieldsOf(handover)['phone']).toBeDefined();
      expect(await ownerIdentity(shop.tenantId)).toBeNull();
      const view = (await getJson(port, `/operator/created-shops/${shop.tenantId}`, operator))
        .body as CreatedShop;
      expect(view.handedOverAt).toBeNull();
      const change = await putJson(
        port,
        `/operator/created-shops/${shop.tenantId}/phone`,
        { phone: taken },
        operator,
      );
      expect(change.status).toBe(400);
      expect(fieldsOf(change)['phone']).toBeDefined();
    });

    it('"বদলান" changes the phone before the first sign-in and keeps the password already made', async () => {
      const { shop, phone } = await makeShop();
      const handover = await postJson(
        port,
        `/operator/created-shops/${shop.tenantId}/handover`,
        {},
        operator,
      );
      const password = (handover.body as { password: string }).password;
      const next = texts.freshPhone();
      const change = await putJson(
        port,
        `/operator/created-shops/${shop.tenantId}/phone`,
        { phone: next },
        operator,
      );
      expect(change.status, JSON.stringify(change.body)).toBe(200);
      expect((change.body as CreatedShop).phone).toBe(next);
      // The old number no longer signs in; the new one does, with the password already sent.
      const old = await postJson(port, '/auth/signin', { phone, password }, { host: 'localhost' });
      expect(old.status).not.toBe(200);
      const signedIn = await postJson(
        port,
        '/auth/signin',
        { phone: next, password },
        { host: 'localhost' },
      );
      expect(signedIn.status, JSON.stringify(signedIn.body)).toBe(200);
      // After the first sign-in, the console can no longer change it.
      const late = await putJson(
        port,
        `/operator/created-shops/${shop.tenantId}/phone`,
        { phone: texts.freshPhone() },
        operator,
      );
      expect(late.status).toBe(409);
    });

    it('refuses a number that is not a Bangladeshi mobile', async () => {
      const { result } = await makeShop({ phone: '12345' });
      expect(result.status).toBe(400);
      expect(fieldsOf(result)['phone']).toBeDefined();
    });
  });
});
