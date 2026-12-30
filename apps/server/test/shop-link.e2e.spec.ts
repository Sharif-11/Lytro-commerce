import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { hash } from 'bcryptjs';
import { generate } from 'otplib';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app/app.module';
import { DAY_MS, dhakaDate, startOfDayDhaka } from '../src/common/time';
import { SMS_PROVIDER } from '../src/modules/shared/messaging/tokens';
import { ShopLinkTick } from '../src/modules/shop-link/services/shop-link-tick';
import { listenOn } from './support/bootstrap';
import { prepareTestDatabase } from './support/database';
import { cookieFrom, getJson, patchJson, postJson, putJson, type HttpResult } from './support/http';
import { seedOrderFor } from './support/orders';
import {
  errorOf,
  fieldsOf,
  openShop,
  passFirstSignIn,
  type ShopClient,
} from './support/shop-client';
import { SmsCapture } from './support/sms-capture';

// SHOP-LINK-CHANGE-DESIGN (approved by the owner 2026-12-29): a shop changes its link, over real HTTP and the real
// database -- every case of §5 the server owns: the check's states, the owner only, the wait and the take-back inside
// it, two changes at once, the old link leading on until its last day and stopping after it, the name free for any shop
// then, tracking links finding their order after that, the console's change and rename with a reason, the name taking
// its link along, the reminder, and the settings applying only to later changes. Runs only when DATABASE_TEST_ADMIN_URL
// is set.
const ADMIN_URL = process.env['DATABASE_TEST_ADMIN_URL'];
const DB_NAME = 'lytronix_shop_link_test';
const describeIfDatabase = ADMIN_URL ? describe : describe.skip;
const SECRET = 'shop-link-e2e-storefront-secret-0123456789abcdef';
const OPERATOR_PASSWORD = 'correct-horse-9';
const STAFF_PASSWORD = 'staff-horse-9';

let app: INestApplication;
let port: number;
let admin: pg.Client;
let operator: Record<string, string> = {};
let operatorEmail = '';
const texts = new SmsCapture();

interface View {
  slug: string;
  owner: boolean;
  nextChangeOn: string | null;
  olds: { slug: string; lastDay: string }[];
  holdDays: number;
  waitDays: number;
}

interface Check {
  state: string;
  slug: string | null;
  suggestion: string | null;
}

interface Context {
  outcome: string;
  shop: { slug: string; mainHost: string | null; publicOrigin: string; oldLink: boolean } | null;
}

/** A name nobody holds: letters first, so it never reads as a "-2" suffix. */
const freshName = (): string => `link${randomUUID().replace(/-/g, '').slice(0, 10)}`;

/** The Dhaka day `days` after today, as the card writes it. */
const dayAfter = (days: number): string =>
  dhakaDate(new Date(startOfDayDhaka(new Date()).getTime() + days * DAY_MS));

/** A call naming the shop by a given link, as a dashboard tab on that path does (TEN-31). */
function on(shop: ShopClient, slug: string): Record<string, string> {
  return shop.headers({ 'x-lytro-shop': slug });
}

async function view(shop: ShopClient, slug = shop.slug): Promise<View> {
  const answer = await getJson(port, '/shop/link', on(shop, slug));
  expect(answer.status, JSON.stringify(answer.body)).toBe(200);
  return answer.body as View;
}

async function check(shop: ShopClient, typed: string, slug = shop.slug): Promise<Check> {
  const answer = await getJson(
    port,
    `/shop/link/check?address=${encodeURIComponent(typed)}`,
    on(shop, slug),
  );
  expect(answer.status, JSON.stringify(answer.body)).toBe(200);
  return answer.body as Check;
}

function change(shop: ShopClient, typed: string, slug = shop.slug): Promise<HttpResult> {
  return putJson(port, '/shop/link', { address: typed }, on(shop, slug));
}

async function context(host: string): Promise<Context> {
  const answer = await getJson(
    port,
    `/internal/storefront/context?host=${encodeURIComponent(host)}`,
    { host: 'localhost', 'x-lytro-storefront': SECRET },
  );
  expect(answer.status).toBe(200);
  return answer.body as Context;
}

/** A shop with a link of our choosing (sign-up's `address`). */
async function shopNamed(prefix = 'sl'): Promise<ShopClient> {
  return openShop(port, texts, prefix);
}

/** Makes every old link of this shop stop now, as the day after its last day would. */
async function stopOldLinks(tenantId: string): Promise<void> {
  await admin.query(
    `UPDATE control.tenant_slug_history SET works_until = now() - interval '1 second', changed_at = changed_at - interval '40 days'
     WHERE tenant_id = $1`,
    [tenantId],
  );
}

/** Ends the shop's wait, as 90 days passing would. */
async function endWait(tenantId: string): Promise<void> {
  await admin.query(
    `UPDATE control.tenant_slug_history SET wait_until = now() - interval '1 second' WHERE tenant_id = $1`,
    [tenantId],
  );
}

async function staffOf(shop: ShopClient): Promise<Record<string, string>> {
  await admin.query(
    `UPDATE control.tenants
       SET plan_id = (SELECT id FROM control.plans WHERE name = 'Starter'),
           plan_snapshot = (SELECT limits FROM control.plans WHERE name = 'Starter')
     WHERE id = $1`,
    [shop.tenantId],
  );
  const role = (
    await shop.post('/roles', {
      name: `Role ${randomUUID().slice(0, 6)}`,
      permissions: ['settings:manage'],
    })
  ).body as { id: string };
  const phone = texts.freshPhone();
  const hired = await shop.post('/staff', { phone, password: STAFF_PASSWORD, roleIds: [role.id] });
  expect(hired.status, JSON.stringify(hired.body)).toBe(201);
  const headers = { host: 'localhost', 'x-lytro-shop': shop.slug };
  const signedIn = await postJson(
    port,
    '/auth/staff/signin',
    { phone, password: STAFF_PASSWORD },
    headers,
  );
  expect(signedIn.status).toBe(200);
  await passFirstSignIn(port, signedIn, STAFF_PASSWORD, headers);
  return {
    ...headers,
    cookie: cookieFrom(signedIn),
    'x-csrf-token': (signedIn.body as { csrfToken: string }).csrfToken,
  };
}

beforeAll(async () => {
  if (!ADMIN_URL) return;
  const urls = await prepareTestDatabase(ADMIN_URL, DB_NAME);
  process.env['DATABASE_URL'] = urls.appDbUrl;
  process.env['OTP_SECRET'] = 'shop-link-e2e-otp-secret-0123456789';
  process.env['PLATFORM_DOMAIN'] = 'localhost';
  process.env['STOREFRONT_SECRET'] = SECRET;
  admin = new pg.Client({ connectionString: urls.adminDbUrl });
  await admin.connect();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(SMS_PROVIDER)
    .useValue(texts.provider)
    .compile();
  ({ app, port } = await listenOn(moduleRef));

  operatorEmail = `operator.${randomUUID().slice(0, 8)}@lytronix.internal`;
  await admin.query(
    'INSERT INTO control.operator_accounts (email, password_hash) VALUES ($1, $2)',
    [operatorEmail, await hash(OPERATOR_PASSWORD, 12)],
  );
  const signedIn = await postJson(port, '/auth/operator/signin', {
    email: operatorEmail,
    password: OPERATOR_PASSWORD,
  });
  const code = await generate({ secret: (signedIn.body as { secret: string }).secret });
  const enrolled = await postJson(port, '/auth/operator/enroll', {
    email: operatorEmail,
    password: OPERATOR_PASSWORD,
    code,
  });
  operator = {
    cookie: cookieFrom(enrolled),
    'x-csrf-token': (enrolled.body as { csrfToken: string }).csrfToken,
  };
}, 120_000);

afterAll(async () => {
  if (!ADMIN_URL) return;
  await app.close();
  await admin.end();
  delete process.env['STOREFRONT_SECRET'];
});

describeIfDatabase('the shop link card and the check (SLC-2, SLC-7)', () => {
  it('shows a link never changed: the owner may change it now, with the two settings at 30 and 90', async () => {
    const shop = await shopNamed();
    expect(await view(shop)).toEqual({
      slug: shop.slug,
      owner: true,
      nextChangeOn: null,
      olds: [],
      holdDays: 30,
      waitDays: 90,
    });
  });

  it('reads a typed name the seller way and answers each state', async () => {
    const shop = await shopNamed();
    const other = await shopNamed();
    const name = freshName();
    expect(await check(shop, name.toUpperCase())).toEqual({
      state: 'free',
      slug: name,
      suggestion: null,
    });
    expect(await check(shop, 'মেঘ ফ্যাশন  ঢাকা ঘর')).toMatchObject({
      state: 'free',
      slug: 'megh-fashion-dhaka-ghor',
    });
    expect(await check(shop, `https://${name}.localhost/p/12?v=1`)).toMatchObject({
      state: 'free',
      slug: name,
    });
    expect(await check(shop, 'meghfashion981@gmail.com')).toEqual({
      state: 'email',
      slug: null,
      suggestion: null,
    });
    expect(await check(shop, 'https://www.facebook.com/profile.php?id=1')).toMatchObject({
      state: 'email',
    });
    expect(await check(shop, 'mf')).toMatchObject({ state: 'short' });
    expect(await check(shop, '★★★')).toMatchObject({ state: 'none' });
    expect(await check(shop, '354')).toMatchObject({ state: 'free', slug: '354' });
    expect(await check(shop, shop.slug.replace(/-/g, ' ').toUpperCase())).toMatchObject({
      state: 'same',
    });
    expect(await check(shop, 'Support')).toEqual({
      state: 'reserved',
      slug: 'support',
      suggestion: null,
    });
    // Another shop's link: taken, with ONE free suggestion, sign-up's (base-2).
    expect(await check(shop, other.slug)).toEqual({
      state: 'taken',
      slug: other.slug,
      suggestion: `${other.slug}-2`,
    });
  });

  it('refuses staff the check and the change, even with the settings permission; they see the card (SLC-1)', async () => {
    const shop = await shopNamed();
    const staff = await staffOf(shop);
    const card = await getJson(port, '/shop/link', staff);
    expect(card.status).toBe(200);
    expect((card.body as View).owner).toBe(false);
    const checked = await getJson(port, `/shop/link/check?address=${freshName()}`, staff);
    expect(checked.status).toBe(403);
    expect(errorOf(checked).code).toBe('forbidden');
    const changed = await putJson(port, '/shop/link', { address: freshName() }, staff);
    expect(changed.status).toBe(403);
    // A new name typed by staff saves alone; taking the link along is the owner's.
    const along = await patchJson(
      port,
      '/shop-settings',
      { shopName: 'Staff name', address: freshName() },
      staff,
    );
    expect(along.status).toBe(403);
    const alone = await patchJson(port, '/shop-settings', { shopName: 'Staff name' }, staff);
    expect(alone.status).toBe(200);
    expect((await view(shop)).slug).toBe(shop.slug);
  });
});

describeIfDatabase('a change (SLC-3, SLC-9, SLC-10, SLC-17, SLC-18)', () => {
  it('changes the link, holds the old one for 30 days and starts the 90 days', async () => {
    const shop = await shopNamed();
    // The storefront key, registered for the old address before the change.
    const before = await context(`${shop.slug}.localhost`);
    expect(before.outcome).toBe('open');
    const name = freshName();
    const changed = await change(shop, name);
    expect(changed.status, JSON.stringify(changed.body)).toBe(200);
    expect(changed.body).toEqual({
      slug: name,
      owner: true,
      nextChangeOn: dayAfter(90),
      olds: [{ slug: shop.slug, lastDay: dayAfter(30) }],
      holdDays: 30,
      waitDays: 90,
    });

    const row = await admin.query<{
      slug: string;
      to_slug: string;
      kind: string;
      changed_by_kind: string;
    }>(
      'SELECT slug, to_slug, kind, changed_by_kind FROM control.tenant_slug_history WHERE tenant_id = $1',
      [shop.tenantId],
    );
    expect(row.rows).toEqual([
      { slug: shop.slug, to_slug: name, kind: 'change', changed_by_kind: 'owner' },
    ]);
    // SLC-18: the activity line.
    const activity = await admin.query<{ action: string; summary: Record<string, unknown> }>(
      `SELECT action, summary FROM tenant.activity_log WHERE tenant_id = $1 AND action = 'shop_link_changed'`,
      [shop.tenantId],
    );
    expect(activity.rows).toEqual([
      {
        action: 'shop_link_changed',
        summary: { from: shop.slug, to: name, takeBack: false, by: 'owner' },
      },
    ]);
    // SLC-17: the owner's bell (and push) and email.
    const bell = await admin.query<{ kind: string; link: string; words: { bn: { body: string } } }>(
      `SELECT kind, link, words FROM tenant.notifications WHERE tenant_id = $1`,
      [shop.tenantId],
    );
    expect(bell.rows.map((each) => [each.kind, each.link])).toContainEqual([
      'account_notice',
      '/settings/shop',
    ]);
    expect(bell.rows.some((each) => each.words.bn.body.includes(`${name}.localhost`))).toBe(true);
    // §5: the storefront key now also takes the new address, beside the old one.
    const keys = await admin.query<{ websites: string[] }>(
      `SELECT websites FROM control.api_keys WHERE tenant_id = $1 AND purpose = 'storefront'`,
      [shop.tenantId],
    );
    expect(keys.rows[0]?.websites).toEqual([
      `http://${shop.slug}.localhost`,
      `http://${name}.localhost`,
    ]);
    // SLC-21: both hosts' kept pages are purged.
    const purges = await admin.query<{ data: { tags: string[] } }>(
      `SELECT payload AS data FROM control.job_outbox WHERE queue_name = 'edge_purge' AND payload::text LIKE $1`,
      [`%${name}%`],
    );
    expect(purges.rows.some((each) => JSON.stringify(each.data).includes(shop.slug))).toBe(true);
  });

  it('leads the old link to the new one in one hop, and the dashboard on the old path finds the shop (SLC-3, SLC-15)', async () => {
    const shop = await shopNamed();
    const name = freshName();
    expect((await change(shop, name)).status).toBe(200);
    const old = await context(`${shop.slug}.localhost`);
    expect(old).toMatchObject({
      outcome: 'open',
      shop: {
        slug: name,
        mainHost: `${name}.localhost`,
        oldLink: true,
        publicOrigin: `http://${name}.localhost`,
      },
    });
    const now = await context(`${name}.localhost`);
    expect(now.shop).toMatchObject({ slug: name, mainHost: null, oldLink: false });
    // TEN-31: a tab still on app.lytro.app/<old>/... is answered as the shop, with its link now.
    const me = await getJson(port, '/me', on(shop, shop.slug));
    expect(me.status).toBe(200);
    expect((me.body as { tenant: { slug: string } }).tenant.slug).toBe(name);
    // Changing twice: each old link that still works leads straight to the newest, in one hop.
    await endWait(shop.tenantId);
    const third = freshName();
    expect((await change(shop, third, name)).status).toBe(200);
    expect((await context(`${shop.slug}.localhost`)).shop?.mainHost).toBe(`${third}.localhost`);
    expect((await context(`${name}.localhost`)).shop?.mainHost).toBe(`${third}.localhost`);
    expect((await view(shop, third)).olds.map((each) => each.slug)).toEqual([name, shop.slug]);
  });

  it('keeps the old link for this shop alone while it works: taken for any other shop, and for sign-up (SLC-4)', async () => {
    const shop = await shopNamed();
    const other = await shopNamed();
    expect((await change(shop, freshName())).status).toBe(200);
    expect(await check(other, shop.slug)).toMatchObject({
      state: 'taken',
      suggestion: `${shop.slug}-2`,
    });
    const refused = await change(other, shop.slug);
    expect(refused.status).toBe(400);
    expect(fieldsOf(refused)).toEqual({ address: 'taken' });
    const signUp = await getJson(
      port,
      `/shops/address-check?address=${shop.slug}`,
      other.headers(),
    );
    expect(JSON.stringify(signUp.body)).not.toContain('"ok":true');
  });

  it('refuses a second change inside the wait, but takes the old link back, the wait keeping its date (SLC-6, SLC-11)', async () => {
    const shop = await shopNamed();
    const name = freshName();
    expect((await change(shop, name)).status).toBe(200);
    const waiting = await change(shop, freshName(), name);
    expect(waiting.status).toBe(409);
    expect(errorOf(waiting).details).toMatchObject({ nextChangeOn: dayAfter(90) });
    // The take-back: allowed inside the wait; the link left this time is held; the wait keeps its date.
    expect(await check(shop, shop.slug, name)).toMatchObject({ state: 'own_old' });
    const back = await change(shop, shop.slug, name);
    expect(back.status, JSON.stringify(back.body)).toBe(200);
    expect(back.body).toMatchObject({
      slug: shop.slug,
      nextChangeOn: dayAfter(90),
      olds: [{ slug: name, lastDay: dayAfter(30) }],
    });
    const rows = await admin.query<{ slug: string; kind: string; ended: boolean; waits: boolean }>(
      `SELECT slug, kind, ended_at IS NOT NULL AS ended, wait_until IS NOT NULL AS waits
       FROM control.tenant_slug_history WHERE tenant_id = $1 ORDER BY changed_at, kind`,
      [shop.tenantId],
    );
    expect(rows.rows).toEqual([
      { slug: shop.slug, kind: 'change', ended: true, waits: true },
      { slug: name, kind: 'take_back', ended: false, waits: false },
    ]);
  });

  it('makes one change of two at once; the second is refused (§5)', async () => {
    const shop = await shopNamed();
    const answers = await Promise.all([change(shop, freshName()), change(shop, freshName())]);
    expect(answers.map((each) => each.status).sort()).toEqual([200, 409]);
    const rows = await admin.query(
      'SELECT 1 FROM control.tenant_slug_history WHERE tenant_id = $1',
      [shop.tenantId],
    );
    expect(rows.rowCount).toBe(1);
  });

  it("refuses the same link, Lytro's names and names that make no link, on the field (SLC-7)", async () => {
    const shop = await shopNamed();
    for (const [typed, problem] of [
      [shop.slug, 'not_allowed'],
      ['admin', 'not_allowed'],
      ['someone@gmail.com', 'invalid_format'],
      ['★★', 'invalid_format'],
      ['ab', 'too_short'],
    ] as const) {
      const refused = await change(shop, typed);
      expect(refused.status, typed).toBe(400);
      expect(fieldsOf(refused)).toEqual({ address: problem });
    }
  });
});

describeIfDatabase('after the old link stops (SLC-3, SLC-4, SLC-14)', () => {
  it('stops leading on, frees the name for any shop, and then opens that shop with no redirect', async () => {
    const shop = await shopNamed();
    const name = freshName();
    expect((await change(shop, name)).status).toBe(200);
    await stopOldLinks(shop.tenantId);
    expect((await context(`${shop.slug}.localhost`)).outcome).toBe('not_found');
    const other = await shopNamed();
    expect(await check(other, shop.slug)).toMatchObject({ state: 'free' });
    expect((await change(other, shop.slug)).status).toBe(200);
    expect((await context(`${shop.slug}.localhost`)).shop).toMatchObject({
      slug: shop.slug,
      mainHost: null,
      oldLink: false,
    });
  });

  it('still finds a tracking link sent with the old link, by its code, on whatever shop has the name now (Q6)', async () => {
    const shop = await shopNamed();
    await seedOrderFor(admin, shop.tenantId, randomUUID(), []);
    const tracking = (
      await admin.query<{ tracking_id: string }>(
        'SELECT tracking_id FROM tenant.orders WHERE tenant_id = $1',
        [shop.tenantId],
      )
    ).rows[0]?.tracking_id;
    const name = freshName();
    expect((await change(shop, name)).status).toBe(200);
    await stopOldLinks(shop.tenantId);
    const moved = (host: string, code: string) =>
      getJson(
        port,
        `/internal/storefront/moved-order?host=${encodeURIComponent(host)}&trackingId=${code}`,
        { host: 'localhost', 'x-lytro-storefront': SECRET },
      );
    expect((await moved(`${shop.slug}.localhost`, tracking ?? '')).body).toEqual({
      origin: `http://${name}.localhost`,
    });
    // Once another shop takes the name, the code still finds its own shop; a code no shop of it has finds nothing.
    const other = await shopNamed();
    expect((await change(other, shop.slug)).status).toBe(200);
    expect((await moved(`${shop.slug}.localhost`, (tracking ?? '').toLowerCase())).body).toEqual({
      origin: `http://${name}.localhost`,
    });
    expect((await moved(`${shop.slug}.localhost`, 'ZZZZZZZZ')).body).toEqual({ origin: null });
    expect((await moved(`${name}.localhost`, tracking ?? '')).body).toEqual({ origin: null });
  });
});

describeIfDatabase('a new name takes its link along (SLC-19)', () => {
  it('saves the name and the link as one, and counts toward the wait', async () => {
    const shop = await shopNamed();
    const name = freshName();
    const saved = await shop.patch('/shop-settings', {
      shopName: 'মেঘ ফ্যাশন হাউস',
      address: name,
    });
    expect(saved.status, JSON.stringify(saved.body)).toBe(200);
    expect((saved.body as { shopName: string }).shopName).toBe('মেঘ ফ্যাশন হাউস');
    expect(await view(shop, name)).toMatchObject({ slug: name, nextChangeOn: dayAfter(90) });
    // Inside the wait the name saves alone.
    const alone = await patchJson(port, '/shop-settings', { shopName: 'মেঘ' }, on(shop, name));
    expect(alone.status).toBe(200);
    const along = await patchJson(
      port,
      '/shop-settings',
      { shopName: 'মেঘ', address: freshName() },
      on(shop, name),
    );
    expect(along.status).toBe(409);
    const kept = await admin.query<{ shop_name: string; slug: string }>(
      'SELECT shop_name, slug FROM control.tenants WHERE id = $1',
      [shop.tenantId],
    );
    expect(kept.rows[0]).toEqual({ shop_name: 'মেঘ', slug: name });
  });

  it('saves nothing when the link is refused', async () => {
    const shop = await shopNamed();
    const other = await shopNamed();
    const refused = await shop.patch('/shop-settings', { shopName: 'Rahim', address: other.slug });
    expect(refused.status).toBe(400);
    const kept = await admin.query<{ shop_name: string }>(
      'SELECT shop_name FROM control.tenants WHERE id = $1',
      [shop.tenantId],
    );
    expect(kept.rows[0]?.shop_name).toBe(`Shop ${shop.slug}`);
  });
});

describeIfDatabase('the console (SLC-16)', () => {
  it("names the holder of a taken name, changes with a reason inside the shop's wait, and starts no wait", async () => {
    const shop = await shopNamed();
    const other = await shopNamed();
    const name = freshName();
    expect((await change(shop, name)).status).toBe(200);
    const taken = await getJson(
      port,
      `/operator/tenants/${shop.tenantId}/link/check?address=${other.slug}`,
      operator,
    );
    expect(taken.status).toBe(200);
    expect(taken.body).toMatchObject({
      state: 'taken',
      holder: { shopName: `Shop ${other.slug}`, slug: other.slug },
    });
    const third = freshName();
    const changed = await putJson(
      port,
      `/operator/tenants/${shop.tenantId}/link`,
      { address: third, reason: 'The seller asked on the phone' },
      operator,
    );
    expect(changed.status, JSON.stringify(changed.body)).toBe(200);
    expect(changed.body).toMatchObject({
      slug: third,
      lastChange: { by: 'operator', operatorEmail },
      olds: [{ slug: name }, { slug: shop.slug }],
    });
    // The shop's own wait still counts from its own change.
    expect((await view(shop, third)).nextChangeOn).toBe(dayAfter(90));
    const audit = await admin.query<{ action: string; summary: Record<string, unknown> }>(
      `SELECT action, summary FROM control.platform_audit_log WHERE target_id = $1 AND action = 'shop_link_changed'`,
      [shop.tenantId],
    );
    expect(audit.rows).toEqual([
      {
        action: 'shop_link_changed',
        summary: {
          from: name,
          to: third,
          takeBack: false,
          by: 'operator',
          reason: 'The seller asked on the phone',
        },
      },
    ]);
    const activity = await admin.query<{ actor_type: string }>(
      `SELECT actor_type FROM tenant.activity_log WHERE tenant_id = $1 AND action = 'shop_link_changed' ORDER BY created_at`,
      [shop.tenantId],
    );
    expect(activity.rows.map((each) => each.actor_type)).toEqual(['user', 'platform_support']);
  });

  it('renames a shop, its link following or kept', async () => {
    const shop = await shopNamed();
    const name = freshName();
    const renamed = await putJson(
      port,
      `/operator/tenants/${shop.tenantId}/name`,
      { shopName: 'Rahim Fashion House', address: name, reason: 'Assisted set-up' },
      operator,
    );
    expect(renamed.status, JSON.stringify(renamed.body)).toBe(200);
    expect(renamed.body).toMatchObject({ shopName: 'Rahim Fashion House', slug: name });
    const kept = await putJson(
      port,
      `/operator/tenants/${shop.tenantId}/name`,
      { shopName: 'Rahim', address: null, reason: 'Shorter' },
      operator,
    );
    expect(kept.body).toMatchObject({ shopName: 'Rahim', slug: name });
    const audit = await admin.query<{ summary: { from: string; to: string } }>(
      `SELECT summary FROM control.platform_audit_log WHERE target_id = $1 AND action = 'shop_renamed' ORDER BY id`,
      [shop.tenantId],
    );
    expect(audit.rows.map((each) => [each.summary.from, each.summary.to])).toEqual([
      [`Shop ${shop.slug}`, 'Rahim Fashion House'],
      ['Rahim Fashion House', 'Rahim'],
    ]);
    // A console change neither uses the owner's wait nor starts it.
    expect((await view(shop, name)).nextChangeOn).toBeNull();
  });

  it("finds a shop by an old link still working in the console's search (§5)", async () => {
    const shop = await shopNamed();
    expect((await change(shop, freshName())).status).toBe(200);
    const found = await getJson(port, `/operator/tenants?query=${shop.slug}`, operator);
    expect(found.status).toBe(200);
    expect(JSON.stringify(found.body)).toContain(shop.tenantId);
  });
});

describeIfDatabase('the settings and the reminder (SLC-5, SLC-12)', () => {
  it('applies a new hold only to links changed after it, and reminds once, 7 days before, never under 8 days', async () => {
    const early = await shopNamed();
    expect((await change(early, freshName())).status).toBe(200);
    const set = await patchJson(
      port,
      '/operator/settings/shop_link_hold_days',
      { value: 5, reason: 'Test' },
      operator,
    );
    expect(set.status, JSON.stringify(set.body)).toBe(200);
    const late = await shopNamed();
    const lateName = freshName();
    const changed = await change(late, lateName);
    expect((changed.body as View).olds).toEqual([{ slug: late.slug, lastDay: dayAfter(5) }]);
    expect((await view(early, (await view(early)).slug)).olds[0]?.lastDay).toBe(dayAfter(30));
    const reset = await patchJson(
      port,
      '/operator/settings/shop_link_hold_days',
      { value: 30, reason: 'Back' },
      operator,
    );
    expect(reset.status).toBe(200);

    // The early shop's old link stops in 6 days: its one reminder is due. The late one's hold was 5 days: none.
    await admin.query(
      `UPDATE control.tenant_slug_history
         SET works_until = date_trunc('day', now() AT TIME ZONE 'Asia/Dhaka') AT TIME ZONE 'Asia/Dhaka' + interval '6 days',
             changed_at = now() - interval '24 days'
       WHERE tenant_id = $1`,
      [early.tenantId],
    );
    const tick = app.get(ShopLinkTick);
    await tick.runTick(new Date());
    await tick.runTick(new Date());
    const reminders = async (tenantId: string) =>
      (
        await admin.query<{ words: { bn: { title: string; body: string } } }>(
          `SELECT words FROM tenant.notifications WHERE tenant_id = $1 AND words->'bn'->>'title' = 'শপের লিংক'`,
          [tenantId],
        )
      ).rows;
    const sent = await reminders(early.tenantId);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.words.bn.body).toContain(
      'পর্যন্ত কাজ করবে। ফেসবুক পেজ, পোস্ট এবং অ্যাডে সবসময় নতুন লিংক ব্যবহার করুন।',
    );
    expect(await reminders(late.tenantId)).toHaveLength(0);
  });

  it('marks an old link released once it stops, purging its pages (SLC-21)', async () => {
    const shop = await shopNamed();
    expect((await change(shop, freshName())).status).toBe(200);
    await stopOldLinks(shop.tenantId);
    await app.get(ShopLinkTick).runTick(new Date());
    const rows = await admin.query<{ released: boolean }>(
      'SELECT released_at IS NOT NULL AS released FROM control.tenant_slug_history WHERE tenant_id = $1',
      [shop.tenantId],
    );
    expect(rows.rows).toEqual([{ released: true }]);
  });
});
