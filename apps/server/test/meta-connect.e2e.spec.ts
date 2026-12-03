import 'dotenv/config';
import { createHmac, randomUUID } from 'node:crypto';
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { hash } from 'bcryptjs';
import { generate } from 'otplib';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app/app.module';
import {
  type MetaGraph,
  type MetaInstall,
  MetaKeyEndedError,
} from '../src/modules/meta-connect/ports/meta-graph';
import { MetaConnectService } from '../src/modules/meta-connect/services/meta-connect.service';
import { META_GRAPH } from '../src/modules/meta-connect/tokens';
import { SMS_PROVIDER } from '../src/modules/shared/messaging/tokens';
import { listenOn } from './support/bootstrap';
import { prepareTestDatabase } from './support/database';
import { cookieFrom, getJson, postJson, postToApiHost, type HttpResult } from './support/http';
import { errorOf, openShop, type ShopClient } from './support/shop-client';
import { SmsCapture } from './support/sms-capture';

// FACEBOOK-CONNECT-PLAN PR 1 (the owner, 2026-12-02): a shop connects its own Facebook page in Meta's window, and Lytro
// sets the Pixel, the server events and the catalogue by itself (FC-1 to FC-15, FC-40, FC-41). Meta is a fake here:
// nothing reaches the network. Runs only when DATABASE_TEST_ADMIN_URL is set.
const ADMIN_URL = process.env['DATABASE_TEST_ADMIN_URL'];
const DB_NAME = 'lytronix_meta_connect_test';
const APP_SECRET = 'meta-connect-e2e-app-secret';
const describeIfDatabase = ADMIN_URL ? describe : describe.skip;

/** Meta as the tests need it: each shop's install and person are set before its window comes back. */
class FakeMetaGraph implements MetaGraph {
  installs = new Map<string, MetaInstall>();
  people = new Map<string, { fbUserId: string; scopes: string[] }>();
  endedKeys = new Set<string>();
  feeds: { catalogId: string; url: string }[] = [];
  links: { catalogId: string; pixelId: string }[] = [];
  uninstalled: string[] = [];

  exchangeCode(code: string): Promise<{ userToken: string; fbUserId: string; scopes: string[] }> {
    const person = this.people.get(code) ?? { fbUserId: 'fb-1', scopes: [] };
    return Promise.resolve({ userToken: `user-${code}`, ...person });
  }

  install(externalBusinessId: string): Promise<MetaInstall> {
    return Promise.resolve(
      this.installs.get(externalBusinessId) ?? {
        businessId: null,
        pageId: null,
        pixelId: null,
        catalogId: null,
      },
    );
  }

  businessToken(businessId: string): Promise<string> {
    return Promise.resolve(`business-key-${businessId}`);
  }

  page(pageId: string): Promise<{ name: string; pictureUrl: string | null }> {
    return Promise.resolve({ name: `Page ${pageId}`, pictureUrl: null });
  }

  addFeed(catalogId: string, feedUrl: string): Promise<string> {
    this.feeds.push({ catalogId, url: feedUrl });
    return Promise.resolve(`feed-${catalogId}`);
  }

  linkPixel(catalogId: string, pixelId: string): Promise<void> {
    this.links.push({ catalogId, pixelId });
    return Promise.resolve();
  }

  keyWorks(token: string): Promise<boolean> {
    return Promise.resolve(!this.endedKeys.has(token));
  }

  uninstall(externalBusinessId: string, token: string): Promise<void> {
    if (this.endedKeys.has(token)) return Promise.reject(new MetaKeyEndedError());
    this.uninstalled.push(externalBusinessId);
    return Promise.resolve();
  }

  appWorks(): Promise<'ok' | 'refused' | 'unreachable'> {
    return Promise.resolve('ok');
  }
}

const meta = new FakeMetaGraph();
let app: INestApplication;
let port: number;
let admin: pg.Client;
const texts = new SmsCapture();

const FULL = [
  'manage_business_extension',
  'catalog_management',
  'pages_show_list',
  'pages_read_engagement',
];

interface PageView {
  available: boolean;
  unavailable: string | null;
  manualPixelId: string | null;
  connection: {
    status: string;
    steps: Record<string, string>;
    pageId: string | null;
    pageName: string | null;
    pixelId: string | null;
    catalogId: string | null;
    endedReason: string | null;
  } | null;
}

beforeAll(async () => {
  if (!ADMIN_URL) return;
  const urls = await prepareTestDatabase(ADMIN_URL, DB_NAME);
  process.env['DATABASE_URL'] = urls.appDbUrl;
  process.env['OTP_SECRET'] = 'meta-connect-e2e-otp-secret-0123456789abcdef';
  process.env['PLATFORM_DOMAIN'] = 'localhost';
  process.env['DATA_ENCRYPTION_KEY'] = Buffer.alloc(32, 7).toString('base64');
  process.env['META_APP_SECRET'] = APP_SECRET;
  admin = new pg.Client({ connectionString: urls.adminDbUrl });
  await admin.connect();
  // FC-40: the configuration ID set and every shop shown, before the app first reads the settings.
  await admin.query(
    "UPDATE control.platform_settings SET value = '\"4920117355840021\"' WHERE key = 'meta_login_config_id'",
  );
  await admin.query(
    "UPDATE control.platform_settings SET value = '\"all\"' WHERE key = 'meta_connect_visibility'",
  );
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(SMS_PROVIDER)
    .useValue(texts.provider)
    .overrideProvider(META_GRAPH)
    .useValue(meta)
    .compile();
  ({ app, port } = await listenOn(moduleRef));
});

afterAll(async () => {
  if (!ADMIN_URL) return;
  await app.close();
  await admin.end();
});

/** FC-1: the window opened, then Meta's code and the state back, as the dashboard's return page hands them over. */
async function connect(
  shop: ShopClient,
  install: Partial<MetaInstall>,
  person: { fbUserId: string; scopes: string[] } = { fbUserId: 'fb-1', scopes: FULL },
): Promise<HttpResult> {
  meta.installs.set(`lytro-${shop.tenantId}`, {
    businessId: 'biz-1',
    pageId: null,
    pixelId: null,
    catalogId: null,
    ...install,
  });
  const code = `code-${randomUUID()}`;
  meta.people.set(code, person);
  const started = await shop.post('/meta-connection/start', {});
  expect(started.status, JSON.stringify(started.body)).toBe(201);
  const url = new URL((started.body as { url: string }).url);
  const state = url.searchParams.get('state') ?? '';
  return shop.post('/meta-connection/finish', { code, state });
}

async function operatorHeaders(): Promise<Record<string, string>> {
  const password = 'meta-operator-9';
  const email = `ops.${randomUUID().slice(0, 8)}@lytronix.internal`;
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

function signed(payload: Record<string, unknown>, secret = APP_SECRET): string {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = createHmac('sha256', secret).update(body).digest('base64url');
  return `${signature}.${body}`;
}

describeIfDatabase('Facebook connect (FACEBOOK-CONNECT-PLAN PR 1)', () => {
  it('offers the card, then one window sets the Pixel, server events, feed, link and page (FC-1, FC-5, FC-8)', async () => {
    const shop = await openShop(port, texts, 'fbc');
    const before = (await shop.get('/meta-connection')).body as PageView;
    expect(before, JSON.stringify(before)).toMatchObject({
      available: true,
      unavailable: null,
      connection: null,
    });

    const started = await shop.post('/meta-connection/start', {});
    const url = new URL((started.body as { url: string }).url);
    expect(url.host).toBe('www.facebook.com');
    expect(url.searchParams.get('config_id')).toBe('4920117355840021');
    expect(url.searchParams.get('state')).toMatch(new RegExp(`^${shop.slug}~`));

    const done = await connect(shop, {
      pageId: 'page-1',
      pixelId: '284156370912334',
      catalogId: 'cat-1',
    });
    expect(done.status, JSON.stringify(done.body)).toBe(201);
    const view = done.body as PageView;
    expect(view.connection).toMatchObject({
      status: 'active',
      steps: { pixel: 'done', feed: 'done', link: 'done', page: 'done' },
      pageName: 'Page page-1',
      pixelId: '284156370912334',
    });
    const tracking = (await shop.get('/ad-tracking')).body as {
      metaPixelId: string | null;
      conversionsApiConnected: boolean;
    };
    expect(tracking).toMatchObject({
      metaPixelId: '284156370912334',
      conversionsApiConnected: true,
    });
    expect(meta.feeds.find((feed) => feed.catalogId === 'cat-1')?.url).toMatch(
      /\/feeds\/meta\/.+\.csv$/,
    );
    expect(meta.links).toContainEqual({ catalogId: 'cat-1', pixelId: '284156370912334' });
    // The key is never in any answer.
    expect(JSON.stringify(done.body)).not.toContain('business-key');
  });

  it('a state is spent once (FC-1)', async () => {
    const shop = await openShop(port, texts, 'fbs');
    meta.installs.set(`lytro-${shop.tenantId}`, {
      businessId: 'biz-2',
      pageId: 'page-s',
      pixelId: null,
      catalogId: null,
    });
    const started = await shop.post('/meta-connection/start', {});
    const state = new URL((started.body as { url: string }).url).searchParams.get('state') ?? '';
    expect((await shop.post('/meta-connection/finish', { code: 'a', state })).status).toBe(201);
    const again = await shop.post('/meta-connection/finish', { code: 'b', state });
    expect(again.status).toBe(409);
    expect(errorOf(again).message).toContain('আবার কানেক্ট');
  });

  it('posts not allowed: importing is off, the rest works (FC-9)', async () => {
    const shop = await openShop(port, texts, 'fbp');
    const done = await connect(
      shop,
      { pageId: 'page-p', pixelId: '111', catalogId: 'cat-p' },
      { fbUserId: 'fb-p', scopes: ['manage_business_extension', 'catalog_management'] },
    );
    expect((done.body as PageView).connection).toMatchObject({
      status: 'active',
      steps: { pixel: 'done', feed: 'done', link: 'done', page: 'not_allowed' },
    });
  });

  it('a page already in another shop is refused, and no page at all is told plainly (FC-3)', async () => {
    const taken = await openShop(port, texts, 'fbt');
    const refused = await connect(taken, { pageId: 'page-1', pixelId: '222', catalogId: null });
    expect(refused.status).toBe(409);
    expect(errorOf(refused).message).toContain('অন্য একটা লিট্রো শপে');
    const none = await connect(taken, { pageId: null });
    expect(none.status).toBe(409);
    expect(errorOf(none).message).toContain('পেজ পাওয়া যায়নি');
  });

  it('a hand-typed Pixel is told first, then replaced (FC-6)', async () => {
    const shop = await openShop(port, texts, 'fbm');
    await shop.put('/ad-tracking', {
      metaPixelId: '123456789012',
      conversionsApiToken: 'EAAhandtyped0123456789',
    });
    expect(((await shop.get('/meta-connection')).body as PageView).manualPixelId).toBe(
      '123456789012',
    );
    await connect(shop, { pageId: 'page-m', pixelId: '999000111', catalogId: null });
    const tracking = (await shop.get('/ad-tracking')).body as { metaPixelId: string };
    expect(tracking.metaPixelId).toBe('999000111');
  });

  it('disconnect deletes the key and keeps the Pixel (FC-11, the owner)', async () => {
    const shop = await openShop(port, texts, 'fbd');
    await connect(shop, { pageId: 'page-d', pixelId: '333444555', catalogId: 'cat-d' });
    const gone = await shop.delete('/meta-connection');
    expect(gone.status, JSON.stringify(gone.body)).toBe(200);
    expect(meta.uninstalled).toContain(`lytro-${shop.tenantId}`);
    expect(((await shop.get('/meta-connection')).body as PageView).connection).toBeNull();
    const tracking = (await shop.get('/ad-tracking')).body as {
      metaPixelId: string | null;
      conversionsApiConnected: boolean;
    };
    expect(tracking).toEqual(
      expect.objectContaining({ metaPixelId: '333444555', conversionsApiConnected: false }),
    );
    const sealed = await admin.query(
      'SELECT token_sealed, status FROM control.meta_connections WHERE tenant_id = $1',
      [shop.tenantId],
    );
    expect(sealed.rows[0]).toEqual({ token_sealed: null, status: 'disconnected' });
    // The page is free for another shop now.
    const next = await openShop(port, texts, 'fbn');
    expect((await connect(next, { pageId: 'page-d', pixelId: '1', catalogId: null })).status).toBe(
      201,
    );
  });

  it('an expired key ends the connection on the daily check; the Pixel stays (FC-10)', async () => {
    const shop = await openShop(port, texts, 'fbe');
    await connect(shop, { businessId: 'biz-e', pageId: 'page-e', pixelId: '555', catalogId: null });
    meta.endedKeys.add('business-key-biz-e');
    await app.get(MetaConnectService).checkAll();
    const view = (await shop.get('/meta-connection')).body as PageView;
    expect(view.connection).toMatchObject({ status: 'ended', endedReason: 'expired' });
    const tracking = (await shop.get('/ad-tracking')).body as {
      metaPixelId: string | null;
      conversionsApiConnected: boolean;
    };
    expect(tracking).toEqual(
      expect.objectContaining({ metaPixelId: '555', conversionsApiConnected: false }),
    );
  });

  it("Meta's data-deletion request ends that person's connections; a bad signature is refused (FC-15)", async () => {
    const shop = await openShop(port, texts, 'fbx');
    await connect(
      shop,
      { pageId: 'page-x', pixelId: '777', catalogId: null },
      { fbUserId: 'fb-delete-me', scopes: FULL },
    );
    const bad = await postToApiHost(port, '/v1/meta/data-deletion', {
      signed_request: signed(
        { algorithm: 'HMAC-SHA256', user_id: 'fb-delete-me' },
        'not-the-secret',
      ),
    });
    expect(bad.status).toBe(400);
    const good = await postToApiHost(port, '/v1/meta/data-deletion', {
      signed_request: signed({ algorithm: 'HMAC-SHA256', user_id: 'fb-delete-me', issued_at: 1 }),
    });
    expect(good.status, JSON.stringify(good.body)).toBe(200);
    const answer = good.body as { url: string; confirmation_code: string };
    expect(answer.url).toBe(
      `https://lytro.app/facebook-data-deletion?code=${answer.confirmation_code}`,
    );
    const view = (await shop.get('/meta-connection')).body as PageView;
    expect(view.connection).toMatchObject({ status: 'ended', endedReason: 'data_deletion' });
  });

  it("the console checks the app and reads a shop's card, never the key (FC-40, FC-41)", async () => {
    const operator = await operatorHeaders();
    const checked = await postJson(port, '/operator/meta/check', {}, operator);
    expect(checked.body).toEqual({ code: 'ok' });
    const shop = await openShop(port, texts, 'fbo');
    await connect(shop, { pageId: 'page-o', pixelId: '888', catalogId: 'cat-o' });
    const card = await getJson(port, `/operator/meta/tenants/${shop.tenantId}`, operator);
    expect(card.status).toBe(200);
    expect((card.body as { connection: { pageId: string } }).connection.pageId).toBe('page-o');
    expect(JSON.stringify(card.body)).not.toContain('business-key');
  });
});
