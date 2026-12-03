import 'dotenv/config';
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAND_OFF_TTL_SECONDS } from '@lytronix/validators';
import { AppModule } from '../src/app/app.module';
import { MemoryHandOffStore } from '../src/modules/identity/stores/hand-off-stores';
import { HAND_OFF_STORE } from '../src/modules/identity/tokens';
import { SMS_PROVIDER } from '../src/modules/shared/messaging/tokens';
import { listenOn } from './support/bootstrap';
import { prepareTestDatabase } from './support/database';
import { cookieFrom, getJson, postJson, sendExact, type HttpResult } from './support/http';
import { errorOf, openShop, staffWith, type ShopClient } from './support/shop-client';
import { SmsCapture } from './support/sms-capture';

// ONBOARDING-FLOW-DESIGN §7.7 (the owner, 2026-12-02): the signed-in hand-off from an in-app browser to Chrome. A
// signed-in person asks for a one-time link in the shop the call names; Chrome trades it, by a POST from the dashboard's
// own origin on the platform's own host, for a fresh session of its own -- once, within two minutes, while the session
// that asked lasts and the person still belongs to the shop. Every refusal is the plain sign-in answer (SEC-02: another
// shop's, a used, an expired and a made-up token alike). Runs only when DATABASE_TEST_ADMIN_URL is set.
const ADMIN_URL = process.env['DATABASE_TEST_ADMIN_URL'];
const DB_NAME = 'lytronix_hand_off_test';
const describeIfDatabase = ADMIN_URL ? describe : describe.skip;
const DASHBOARD = 'http://app.localhost';

let app: INestApplication;
let port: number;
let admin: pg.Client;
const texts = new SmsCapture();
// The hand-off's own clock, so a test can let its two minutes pass.
let clockMs = Date.now();
const grants = new MemoryHandOffStore(() => clockMs);

beforeAll(async () => {
  if (!ADMIN_URL) return;
  const urls = await prepareTestDatabase(ADMIN_URL, DB_NAME);
  process.env['DATABASE_URL'] = urls.appDbUrl;
  process.env['OTP_SECRET'] = 'hand-off-e2e-otp-secret-0123456789abcdef';
  process.env['PLATFORM_DOMAIN'] = 'localhost';
  process.env['DASHBOARD_ORIGIN'] = DASHBOARD;
  admin = new pg.Client({ connectionString: urls.adminDbUrl });
  await admin.connect();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(SMS_PROVIDER)
    .useValue(texts.provider)
    .overrideProvider(HAND_OFF_STORE)
    .useValue(grants)
    .compile();
  ({ app, port } = await listenOn(moduleRef));
});

afterAll(async () => {
  if (!ADMIN_URL) return;
  delete process.env['DASHBOARD_ORIGIN'];
  await app.close();
  await admin.end();
});

/** The dashboard's own page trading a token: its origin, the platform's host. */
const FROM_DASHBOARD = { host: 'localhost', origin: DASHBOARD };

async function linkFor(shop: ShopClient, to = 'install'): Promise<string> {
  const asked = await shop.post('/hand-off', { to });
  expect(asked.status, JSON.stringify(asked.body)).toBe(200);
  const link = asked.body as { token: string; expiresInSeconds: number };
  expect(link.expiresInSeconds).toBe(HAND_OFF_TTL_SECONDS);
  return link.token;
}

function trade(
  token: string,
  headers: Record<string, string> = FROM_DASHBOARD,
): Promise<HttpResult> {
  return postJson(port, '/auth/hand-off', { token }, headers);
}

/** A refusal exactly as a page without a session gets it (GET /me signed out): nothing says how the token was wrong. */
async function expectPlainSignIn(result: HttpResult): Promise<void> {
  const signedOut = await getJson(port, '/me', { host: 'localhost' });
  expect(result.status).toBe(401);
  expect(errorOf(result)).toEqual(errorOf(signedOut));
  expect(result.headers['set-cookie']).toBeUndefined();
}

describeIfDatabase('the signed-in hand-off to Chrome (§7.7)', () => {
  it('opens a fresh session for the same owner in the same shop, once, and keeps the one that asked', async () => {
    clockMs = Date.now();
    const shop = await openShop(port, texts, 'handoff');
    const token = await linkFor(shop);

    const traded = await trade(token);
    expect(traded.status, JSON.stringify(traded.body)).toBe(200);
    const body = traded.body as {
      next: string;
      tenantId: string;
      csrfToken: string;
      slug: string;
      to: string;
    };
    expect(body).toMatchObject({
      next: 'dashboard',
      tenantId: shop.tenantId,
      slug: shop.slug,
      to: 'install',
    });
    const chrome = cookieFrom(traded);
    expect(chrome).not.toBe('');

    // Chrome's own session works in the shop, and the in-app browser's still does.
    const me = await getJson(port, '/me', {
      cookie: chrome,
      host: 'localhost',
      'x-lytro-shop': shop.slug,
    });
    expect(me.status).toBe(200);
    expect((me.body as { tenant: { id: string } }).tenant.id).toBe(shop.tenantId);
    expect((await shop.get('/me')).status).toBe(200);

    // Its sign-in method, and the shop's activity log names it.
    const rows = await admin.query<{ method: string }>(
      "SELECT sign_in_method AS method FROM control.sessions WHERE tenant_id = $1 AND sign_in_method = 'hand_off'",
      [shop.tenantId],
    );
    expect(rows.rows).toHaveLength(1);
    const logged = await admin.query<{ summary: { method?: string } }>(
      "SELECT summary FROM tenant.activity_log WHERE tenant_id = $1 AND action = 'sign_in' ORDER BY created_at DESC LIMIT 1",
      [shop.tenantId],
    );
    expect(logged.rows[0]?.summary.method).toBe('hand_off');

    // The same link again opens nothing.
    await expectPlainSignIn(await trade(token));
  });

  it('lands where it was asked for: the install step or Home', async () => {
    clockMs = Date.now();
    const shop = await openShop(port, texts, 'handoff-home');
    const traded = await trade(await linkFor(shop, 'home'));
    expect((traded.body as { to: string }).to).toBe('home');
  });

  it('answers a made-up, a used and an expired token alike, with no session', async () => {
    clockMs = Date.now();
    const shop = await openShop(port, texts, 'handoff-refused');
    await expectPlainSignIn(await trade('made-up-token-0123456789abcdefghijklmnop'));

    const used = await linkFor(shop);
    expect((await trade(used)).status).toBe(200);
    await expectPlainSignIn(await trade(used));

    const late = await linkFor(shop);
    clockMs += HAND_OFF_TTL_SECONDS * 1000 + 1;
    await expectPlainSignIn(await trade(late));
  });

  it('opens nothing once the session that asked has signed out', async () => {
    clockMs = Date.now();
    const shop = await openShop(port, texts, 'handoff-signout');
    const token = await linkFor(shop);
    expect((await shop.post('/auth/signout', {})).status).toBe(200);
    await expectPlainSignIn(await trade(token));
  });

  it("is asked for in the shop the call names only: another shop's slug is a 404", async () => {
    clockMs = Date.now();
    const shop = await openShop(port, texts, 'handoff-own');
    const other = await openShop(port, texts, 'handoff-other');
    const asked = await postJson(
      port,
      '/hand-off',
      { to: 'install' },
      shop.headers({ 'x-lytro-shop': other.slug }),
    );
    expect(asked.status).toBe(404);
    expect(errorOf(asked).code).toBe('not_found');
  });

  it("never opens another shop: a staff member's link opens their own place in their shop", async () => {
    clockMs = Date.now();
    const shop = await openShop(port, texts, 'handoff-staff');
    const staff = await staffWith(port, texts, admin, shop, ['orders:read']);
    const asked = await postJson(port, '/hand-off', { to: 'install' }, staff);
    expect(asked.status, JSON.stringify(asked.body)).toBe(200);
    const traded = await trade((asked.body as { token: string }).token);
    expect(traded.status).toBe(200);
    const me = await getJson(port, '/me', {
      cookie: cookieFrom(traded),
      host: 'localhost',
      'x-lytro-shop': shop.slug,
    });
    expect((me.body as { isOwner: boolean }).isOwner).toBe(false);
  });

  it("refuses a trade from any other origin or host, and the link's GET never spends it", async () => {
    clockMs = Date.now();
    const shop = await openShop(port, texts, 'handoff-origin');
    const token = await linkFor(shop);

    await expectPlainSignIn(
      await trade(token, { host: 'localhost', origin: 'https://evil.example' }),
    );
    await expectPlainSignIn(await trade(token, { host: 'localhost' }));
    // A shop's own address (its subdomain, as a custom domain would be) is never the dashboard.
    await expectPlainSignIn(
      await trade(token, { host: `${shop.slug}.localhost`, origin: DASHBOARD }),
    );
    const fetched = await sendExact(
      port,
      'GET',
      `/api/v1/auth/hand-off?token=${token}`,
      undefined,
      {
        host: 'localhost',
      },
    );
    expect(fetched.status).toBe(404);

    // None of those spent it.
    expect((await trade(token)).status).toBe(200);
  });

  it('gives a person a few links an hour at most', async () => {
    clockMs = Date.now();
    const shop = await openShop(port, texts, 'handoff-limit');
    for (let i = 0; i < 5; i += 1) await linkFor(shop);
    const sixth = await shop.post('/hand-off', { to: 'install' });
    expect(sixth.status).toBe(429);
  });
});
