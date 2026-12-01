import 'dotenv/config';
import { randomInt, randomUUID } from 'node:crypto';
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { hash } from 'bcryptjs';
import { generate } from 'otplib';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { VisitBeaconInput } from '@lytronix/validators';
import { AppModule } from '../src/app/app.module';
import { dhakaDate } from '../src/common/time';
import { SMS_PROVIDER } from '../src/modules/shared/messaging/tokens';
import type { VisitStore } from '../src/modules/visits/ports/visit-store';
import { VisitFlush } from '../src/modules/visits/services/visit-flush';
import { VisitMarkers } from '../src/modules/visits/services/visit-markers';
import { dayBefore } from '../src/modules/visits/services/visit-days';
import { VISIT_STORE } from '../src/modules/visits/tokens';
import { listenOn } from './support/bootstrap';
import { prepareTestDatabase } from './support/database';
import { cookieFrom, getJson, postJson, sendExact, type HttpResult } from './support/http';
import { openShop, type ShopClient } from './support/shop-client';
import { SmsCapture } from './support/sms-capture';

// VISIT-COUNTER-PLAN (the owner, 2026-12-01): a shop's storefront visits counted in the counter's store -- never a
// database write per visit -- flushed into the daily figures, read by the console; the team's and the seller's own
// visits kept out. Without REDIS_URL the counter keeps its counts in this process's memory, by Redis's rules
// (test/visit-store.spec.ts holds the Redis store to them).

const ADMIN_URL = process.env['DATABASE_TEST_ADMIN_URL'];
const DB_NAME = 'lytronix_visits_test';
const SECRET = 'visits-e2e-storefront-secret-0123456789abcdef';
const API_HOST = 'api.localhost';
const describeIfDatabase = ADMIN_URL ? describe : describe.skip;
vi.setConfig({ testTimeout: 60_000, hookTimeout: 300_000 });

let app: INestApplication;
let port: number;
let admin: pg.Client;
let operator: Record<string, string> = {};
const texts = new SmsCapture();

/** A shopper's own mark, as the storefront's visitor cookie holds it: 22 base64url characters. */
function visitor(): string {
  return randomUUID().replace(/-/g, '').slice(0, 22);
}

async function operatorHeaders(): Promise<{ headers: Record<string, string>; me: HttpResult }> {
  const password = 'visits-operator-9';
  const email = `visits.${randomUUID().slice(0, 8)}@lytronix.internal`;
  await admin.query(
    'INSERT INTO control.operator_accounts (email, password_hash) VALUES ($1, $2)',
    [email, await hash(password, 12)],
  );
  const signedIn = await postJson(port, '/auth/operator/signin', { email, password });
  const code = await generate({ secret: (signedIn.body as { secret: string }).secret });
  const enrolled = await postJson(port, '/auth/operator/enroll', { email, password, code });
  const headers = {
    cookie: cookieFrom(enrolled),
    'x-csrf-token': (enrolled.body as { csrfToken: string }).csrfToken,
  };
  return { headers, me: await getJson(port, '/auth/operator/me', headers) };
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

/** One page view as the storefront's own server tells it: the shop's key, its secret and the shopper's mark. */
async function visit(
  slug: string,
  body: VisitBeaconInput,
  options: { mark?: string; vouched?: boolean; address?: string } = {},
): Promise<HttpResult> {
  const caller = await storefrontKey(slug);
  return sendExact(port, 'POST', '/v1/shop/visits', body, {
    host: API_HOST,
    authorization: `Bearer ${caller.key}`,
    origin: caller.origin,
    'content-type': 'application/json',
    'x-test-visitor': options.address ?? `203.0.113.${String(randomInt(1, 250))}`,
    ...(options.vouched === false
      ? {}
      : { 'x-lytro-storefront': SECRET, 'x-lytro-visitor': options.mark ?? visitor() }),
  });
}

const VIEW: VisitBeaconInput = { pageKind: 'landing', channel: 'facebook' };

interface ListedShop {
  id: string;
  visits: { views: number; people: number; previews: number; lastVisitAt: string | null };
}

async function listed(slug: string, filter?: 'some' | 'none'): Promise<ListedShop | undefined> {
  const result = await getJson(
    port,
    `/operator/tenants?query=${slug}${filter ? `&visits=${filter}` : ''}`,
    operator,
  );
  expect(result.status, JSON.stringify(result.body)).toBe(200);
  return (result.body as { entries: (ListedShop & { slug: string })[] }).entries.find(
    (entry) => entry.slug === slug,
  );
}

async function dayRows(
  tenantId: string,
): Promise<{ day: string; views: number; people: number }[]> {
  const rows = await admin.query<{ day: string; views: number; people: number }>(
    "SELECT to_char(day, 'YYYY-MM-DD') AS day, views, people FROM control.shop_visit_days WHERE tenant_id = $1 ORDER BY day",
    [tenantId],
  );
  return rows.rows;
}

describeIfDatabase('storefront visits (VISIT-COUNTER-PLAN)', () => {
  let shop: ShopClient;

  beforeAll(async () => {
    if (!ADMIN_URL) return;
    const urls = await prepareTestDatabase(ADMIN_URL, DB_NAME);
    process.env['DATABASE_URL'] = urls.appDbUrl;
    process.env['OTP_SECRET'] = 'visits-e2e-otp-secret-0123456789abcdefgh';
    process.env['PLATFORM_DOMAIN'] = 'localhost';
    process.env['STOREFRONT_SECRET'] = SECRET;
    admin = new pg.Client({ connectionString: urls.adminDbUrl });
    await admin.connect();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SMS_PROVIDER)
      .useValue(texts.provider)
      .compile();
    ({ app, port } = await listenOn(moduleRef));
    operator = (await operatorHeaders()).headers;
    shop = await openShop(port, texts, 'visits');
  });

  afterAll(async () => {
    await app.close();
    await admin.end();
    delete process.env['STOREFRONT_SECRET'];
  });

  it('counts a page view the storefront vouches for, with no database write until the flush (VC-1, VC-5)', async () => {
    const answer = await visit(shop.slug, { ...VIEW, productId: randomUUID() });
    expect(answer.status, JSON.stringify(answer.body)).toBe(200);
    expect(answer.body).toEqual({ counted: true, self: false });
    expect(await dayRows(shop.tenantId)).toEqual([]);
    // The console reads the counts still waiting: today's are live.
    const row = await listed(shop.slug);
    expect(row?.visits.views).toBe(1);
    expect(row?.visits.people).toBe(1);
    expect(row?.visits.lastVisitAt).not.toBeNull();
  });

  it("doesn't count a call the storefront didn't vouch for (VC-1)", async () => {
    const other = await openShop(port, texts, 'visits-unvouched');
    const answer = await visit(other.slug, VIEW, { vouched: false });
    expect(answer.status).toBe(200);
    expect(answer.body).toEqual({ counted: false, self: false });
    expect((await listed(other.slug))?.visits.views).toBe(0);
  });

  it("keeps the seller's own visits out by the dashboard's member marker (VC-8, §4)", async () => {
    const own = await openShop(port, texts, 'visits-own');
    const me = await getJson(port, '/me', own.headers());
    const cookies = [me.headers['set-cookie'] ?? []].flat();
    const member = cookies.find((each) => each.startsWith('lytro_member='));
    expect(member, 'the dashboard sets the member marker').toBeDefined();
    expect(member).toContain('HttpOnly');
    const marker = (member ?? '').split(';')[0]?.slice('lytro_member='.length) ?? '';
    const answer = await visit(own.slug, { ...VIEW, member: marker });
    expect(answer.body).toEqual({ counted: false, self: false });
    // Another shop's visitor carrying this marker is counted: it names only this person's shops.
    const elsewhere = await visit(shop.slug, { ...VIEW, member: marker });
    expect(elsewhere.body).toEqual({ counted: true, self: false });
    expect((await listed(own.slug))?.visits.views).toBe(0);
  });

  it("sets the console's team marker each time the console loads (§4)", async () => {
    const { me } = await operatorHeaders();
    const cookies = [me.headers['set-cookie'] ?? []].flat();
    const team = cookies.find((each) => each.startsWith('lytro_team='));
    expect(team).toBeDefined();
    expect(team).toContain('HttpOnly');
    expect(team).toContain('Max-Age=31536000');
  });

  it("a fresh link marker from the dashboard says the browser is the shop's own, and isn't counted (§4)", async () => {
    const own = await openShop(port, texts, 'visits-link');
    const minted = await getJson(port, '/me/open-marker', own.headers());
    expect(minted.status, JSON.stringify(minted.body)).toBe(200);
    const { marker } = minted.body as { marker: string };
    const answer = await visit(own.slug, { ...VIEW, marker });
    expect(answer.body).toEqual({ counted: false, self: true });
    // The marker names its own shop only: on another shop it is a visit like any other.
    const elsewhere = await visit(shop.slug, { ...VIEW, marker });
    expect(elsewhere.body).toEqual({ counted: true, self: false });
    // The console's marker for a shop says the same.
    const console = await getJson(port, `/operator/tenants/${own.tenantId}/open-marker`, operator);
    const team = (console.body as { marker: string }).marker;
    expect((await visit(own.slug, { ...VIEW, marker: team })).body).toEqual({
      counted: false,
      self: true,
    });
  });

  it('an ended or forged link marker is a visit like any other (§4)', () => {
    const markers = app.get(VisitMarkers);
    const ended = markers.openMarker('team', shop.tenantId, new Date(Date.now() - 11 * 60_000));
    expect(markers.opensAsSelf(ended, shop.tenantId, new Date())).toBe(false);
    const [body] = markers.openMarker('team', shop.tenantId, new Date()).split('.');
    expect(markers.opensAsSelf(`${body ?? ''}.forged`, shop.tenantId, new Date())).toBe(false);
    expect(markers.isMember('not-a-mark', shop.tenantId)).toBe(false);
  });

  it("counts Facebook's link preview apart, never as a view (VC-7)", async () => {
    const shared = await openShop(port, texts, 'visits-shared');
    const answer = await visit(shared.slug, { ...VIEW, preview: true });
    expect(answer.body).toEqual({ counted: true, self: false });
    const row = await listed(shared.slug);
    expect(row?.visits).toMatchObject({ views: 0, previews: 1 });
  });

  it("holds one shopper to 60 views a minute, past which a view isn't counted (VC-9)", async () => {
    const busy = await openShop(port, texts, 'visits-limit');
    const mark = visitor();
    const answers: HttpResult[] = [];
    for (let i = 0; i < 61; i += 1) {
      answers.push(await visit(busy.slug, VIEW, { mark, address: '198.51.100.7' }));
    }
    expect(answers.slice(0, 60).every((each) => (each.body as { counted: boolean }).counted)).toBe(
      true,
    );
    expect(answers[60]?.body).toEqual({ counted: false, self: false });
  });

  it('refuses a page kind or channel it does not know (VC-2, VC-3)', async () => {
    const caller = await storefrontKey(shop.slug);
    const result = await sendExact(
      port,
      'POST',
      '/v1/shop/visits',
      { pageKind: 'cart', channel: 'tiktok' },
      {
        host: API_HOST,
        authorization: `Bearer ${caller.key}`,
        origin: caller.origin,
        'x-lytro-storefront': SECRET,
        'x-lytro-visitor': visitor(),
      },
    );
    expect(result.status).toBe(400);
  });

  it('the hourly flush writes one row a shop a day, its products, and nothing twice (VC-5, §3)', async () => {
    const flushed = await openShop(port, texts, 'visits-flush');
    const product = randomUUID();
    const one = visitor();
    await visit(
      flushed.slug,
      { pageKind: 'product', channel: 'whatsapp', productId: product },
      { mark: one },
    );
    await visit(
      flushed.slug,
      { pageKind: 'product', channel: 'whatsapp', productId: product },
      { mark: one },
    );
    await visit(flushed.slug, { pageKind: 'home', channel: 'direct' });
    const flush = app.get(VisitFlush);
    const first = await flush.flush(new Date());
    expect(first.written).toBeGreaterThanOrEqual(1);
    const rows = await admin.query<Record<string, number | string>>(
      'SELECT views, views_product, views_home, from_whatsapp, from_direct, people FROM control.shop_visit_days WHERE tenant_id = $1',
      [flushed.tenantId],
    );
    expect(rows.rows).toEqual([
      { views: 3, views_product: 2, views_home: 1, from_whatsapp: 2, from_direct: 1, people: 2 },
    ]);
    const products = await admin.query<{ product_id: string; views: number }>(
      'SELECT product_id, views FROM control.shop_visit_products WHERE tenant_id = $1',
      [flushed.tenantId],
    );
    expect(products.rows).toEqual([{ product_id: product, views: 2 }]);
    // Flushed once: a second run finds nothing waiting, and the list still reads 3.
    await flush.flush(new Date());
    expect((await dayRows(flushed.tenantId))[0]?.views).toBe(3);
    expect((await listed(flushed.slug))?.visits.views).toBe(3);
    // A view after the flush is live again, added to the written ones.
    await visit(flushed.slug, VIEW);
    expect((await listed(flushed.slug))?.visits.views).toBe(4);
  });

  it("after midnight, the first flush writes yesterday's last counts on yesterday (§3)", async () => {
    const late = await openShop(port, texts, 'visits-midnight');
    const store = app.get<VisitStore>(VISIT_STORE);
    const today = dhakaDate(new Date());
    const yesterday = dayBefore(today, 1);
    await store.record({
      tenantId: late.tenantId,
      day: yesterday,
      pageKind: 'landing',
      channel: 'messenger',
      productId: null,
      person: 'p-late-1',
      at: new Date(),
      preview: false,
    });
    await app.get(VisitFlush).flush(new Date());
    expect(await dayRows(late.tenantId)).toEqual([{ day: yesterday, views: 1, people: 1 }]);
  });

  it('counts a person once across the 7 days however many days they come back (VC-4)', async () => {
    const back = await openShop(port, texts, 'visits-people');
    const store = app.get<VisitStore>(VISIT_STORE);
    const today = dhakaDate(new Date());
    for (const day of [dayBefore(today, 2), dayBefore(today, 1), today]) {
      await store.record({
        tenantId: back.tenantId,
        day,
        pageKind: 'home',
        channel: 'direct',
        productId: null,
        person: 'the-same-person',
        at: new Date(),
        preview: false,
      });
    }
    const row = await listed(back.slug);
    expect(row?.visits).toMatchObject({ views: 3, people: 1 });
  });

  it('narrows the list to shops with visits in the last 7 days, or without (VC-10)', async () => {
    const quiet = await openShop(port, texts, 'visits-quiet');
    expect(await listed(shop.slug, 'some')).toBeDefined();
    expect(await listed(shop.slug, 'none')).toBeUndefined();
    expect(await listed(quiet.slug, 'none')).toBeDefined();
    expect(await listed(quiet.slug, 'some')).toBeUndefined();
    // Written by the flush, a shop still counts as visited.
    await app.get(VisitFlush).flush(new Date());
    expect(await listed(shop.slug, 'some')).toBeDefined();
    const invalid = await getJson(port, '/operator/tenants?visits=often', operator);
    expect(invalid.status).toBe(400);
  });

  it("reads a shop's card: 14 days, people, orders, where from, which pages and the products (VC-10)", async () => {
    const carded = await openShop(port, texts, 'visits-card');
    const product = randomUUID();
    await visit(carded.slug, { pageKind: 'landing', channel: 'facebook', productId: product });
    await visit(carded.slug, { pageKind: 'product', channel: 'messenger', productId: product });
    await visit(carded.slug, { pageKind: 'home', channel: 'direct' });
    await visit(carded.slug, { ...VIEW, preview: true });
    await app.get(VisitFlush).flush(new Date());
    await visit(carded.slug, { pageKind: 'category', channel: 'copied' });
    const result = await getJson(port, `/operator/tenants/${carded.tenantId}/visits`, operator);
    expect(result.status, JSON.stringify(result.body)).toBe(200);
    const card = result.body as {
      days: { day: string; views: number }[];
      views: number;
      people: number;
      orders: number;
      previews: number;
      channels: Record<string, number>;
      kinds: Record<string, number>;
      products: { productId: string; name: string | null; views: number }[];
    };
    expect(card.days).toHaveLength(14);
    expect(card.days[13]?.views).toBe(4);
    expect(card).toMatchObject({ views: 4, people: 4, orders: 0, previews: 1 });
    expect(card.channels).toMatchObject({ facebook: 1, messenger: 1, direct: 1, copied: 1 });
    expect(card.kinds).toMatchObject({ landing: 1, product: 1, home: 1, category: 1 });
    // A product the shop doesn't have (deleted since) has no name.
    expect(card.products).toEqual([{ productId: product, name: null, views: 2 }]);
    const missing = await getJson(port, `/operator/tenants/${randomUUID()}/visits`, operator);
    expect(missing.status).toBe(404);
  });

  it('removes the figures past their 90 days (VC-5)', async () => {
    const old = dayBefore(dhakaDate(new Date()), 91);
    await admin.query(
      'INSERT INTO control.shop_visit_days (tenant_id, day, views) VALUES ($1, $2, 5)',
      [shop.tenantId, old],
    );
    const removed = await app.get(VisitFlush).purge(new Date());
    expect(removed).toBeGreaterThanOrEqual(1);
    const left = await admin.query('SELECT 1 FROM control.shop_visit_days WHERE day = $1', [old]);
    expect(left.rowCount).toBe(0);
  });
});
