import 'dotenv/config';
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app/app.module';
import { MAIL_PROVIDER } from '../src/modules/shared/mail/tokens';
import { SMS_PROVIDER } from '../src/modules/shared/messaging/tokens';
import { listenOn } from './support/bootstrap';
import { prepareTestDatabase } from './support/database';
import { cookieFrom, getJson, postJson, putJson, type HttpResult } from './support/http';
import { MailCapture } from './support/mail-capture';
import { errorOf, fieldsOf, passFirstSignIn } from './support/shop-client';
import { SmsCapture } from './support/sms-capture';

// SELLER-APP-DESIGN F-36 (the seller app's polish, owner 2026-12-10): "সব ডিভাইস থেকে লগআউট" and the person's own name,
// over real HTTP and the database. Runs only with DATABASE_TEST_ADMIN_URL.
const ADMIN_URL = process.env['DATABASE_TEST_ADMIN_URL'];
const DB_NAME = 'lytronix_me_account_test';
const describeIfDatabase = ADMIN_URL ? describe : describe.skip;
const STAFF_PASSWORD = 'staff-pass-1357';
const OWN_PASSWORD = 'own-pass-2468';

let app: INestApplication;
let port: number;
let admin: pg.Client;
const mail = new MailCapture();
const sms = new SmsCapture();

interface Signed {
  phone: string;
  slug: string;
  headers: Record<string, string>;
}

function headersOf(signed: HttpResult, slug: string | null): Record<string, string> {
  return {
    host: 'localhost',
    cookie: cookieFrom(signed),
    'x-csrf-token': (signed.body as { csrfToken: string }).csrfToken,
    ...(slug === null ? {} : { 'x-lytro-shop': slug }),
  };
}

/** A phone sign-in of the number: a new session each time. */
async function phoneSession(phone: string): Promise<HttpResult> {
  await postJson(port, '/auth/phone/code', { phone }, { host: 'localhost' });
  const signed = await postJson(
    port,
    '/auth/phone/verify',
    { phone, code: sms.codeFor(phone) },
    { host: 'localhost' },
  );
  expect(signed.status).toBe(200);
  return signed;
}

/** A password sign-in of the number (one with a password set): a new session each time. */
async function passwordSession(phone: string): Promise<HttpResult> {
  const signed = await postJson(
    port,
    '/auth/signin',
    { phone, password: OWN_PASSWORD },
    { host: 'localhost' },
  );
  expect(signed.status, JSON.stringify(signed.body)).toBe(200);
  return signed;
}

/** Sets the account's password from a fresh code sign-in (AUTH-20), before any other session exists. */
async function setPassword(headers: Record<string, string>): Promise<void> {
  const set = await postJson(port, '/auth/password', { newPassword: OWN_PASSWORD }, headers);
  expect(set.status, JSON.stringify(set.body)).toBe(200);
}

/** A new owner with a shop and a password, signed in. */
async function owner(): Promise<Signed> {
  const phone = sms.freshPhone();
  const slug = `acct-s${randomUUID().replace(/-/g, '').slice(0, 9)}`;
  const signed = await phoneSession(phone);
  const shop = await postJson(
    port,
    '/shops',
    { ownerName: 'Owner', shopName: `Shop ${slug}`, address: slug },
    headersOf(signed, null),
  );
  expect(shop.status).toBe(201);
  await setPassword(headersOf(signed, null));
  return { phone, slug, headers: headersOf(signed, slug) };
}

async function ownerName(slug: string): Promise<string | null> {
  const row = await admin.query<{ name: string | null }>(
    `SELECT users.name FROM tenant.users users JOIN control.tenants shop ON shop.id = users.tenant_id
     WHERE shop.slug = $1 AND users.is_owner`,
    [slug],
  );
  return row.rows[0]?.name ?? null;
}

async function hire(employer: Signed, phone: string): Promise<void> {
  await admin.query(
    `UPDATE control.tenants SET plan_id = (SELECT id FROM control.plans WHERE name = 'Starter'),
       plan_snapshot = (SELECT limits FROM control.plans WHERE name = 'Starter') WHERE slug = $1`,
    [employer.slug],
  );
  const role = await postJson(
    port,
    '/roles',
    { name: `Role ${randomUUID().slice(0, 6)}`, permissions: [] },
    employer.headers,
  );
  const hired = await postJson(
    port,
    '/staff',
    { phone, password: STAFF_PASSWORD, roleIds: [(role.body as { id: string }).id] },
    employer.headers,
  );
  expect(hired.status, JSON.stringify(hired.body)).toBe(201);
}

/** A staff member's sign-in on the staff page (TEN-31), past its first password. */
async function staffPageSession(employer: Signed): Promise<Record<string, string>> {
  const phone = sms.freshPhone();
  await hire(employer, phone);
  const signed = await postJson(
    port,
    '/auth/staff/signin',
    { phone, password: STAFF_PASSWORD },
    { host: 'localhost', 'x-lytro-shop': employer.slug },
  );
  await passFirstSignIn(port, signed, STAFF_PASSWORD, {
    host: 'localhost',
    'x-lytro-shop': employer.slug,
  });
  return headersOf(signed, employer.slug);
}

beforeAll(async () => {
  if (!ADMIN_URL) return;
  const { adminDbUrl, appDbUrl } = await prepareTestDatabase(ADMIN_URL, DB_NAME);
  process.env['DATABASE_URL'] = appDbUrl;
  process.env['OTP_SECRET'] = 'me-account-e2e-otp-secret-0123456789abcdef';
  process.env['PLATFORM_DOMAIN'] = 'localhost';

  admin = new pg.Client({ connectionString: adminDbUrl });
  await admin.connect();

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(MAIL_PROVIDER)
    .useValue(mail.provider)
    .overrideProvider(SMS_PROVIDER)
    .useValue(sms.provider)
    .compile();
  ({ app, port } = await listenOn(moduleRef));
});

afterAll(async () => {
  if (!ADMIN_URL) return;
  await app.close();
  await admin.end();
});

describeIfDatabase('signing out on every other device (F-36)', () => {
  it("ends the account's other sessions, keeps this one, and writes it to the shop's activity log", async () => {
    const me = await owner();
    const laptop = headersOf(await passwordSession(me.phone), me.slug);
    const tablet = headersOf(await passwordSession(me.phone), me.slug);

    const ended = await postJson(port, '/me/signout-everywhere', {}, me.headers);
    expect(ended.status, JSON.stringify(ended.body)).toBe(200);
    expect(ended.body).toEqual({ ended: 2 });

    expect((await getJson(port, '/me', me.headers)).status).toBe(200);
    expect((await getJson(port, '/me', laptop)).status).toBe(401);
    expect((await getJson(port, '/me', tablet)).status).toBe(401);

    const logged = await admin.query<{ summary: unknown; actor_id: string | null }>(
      `SELECT log.summary, log.actor_id FROM tenant.activity_log log
       JOIN control.tenants shop ON shop.id = log.tenant_id
       WHERE shop.slug = $1 AND log.action = 'signed_out_everywhere'`,
      [me.slug],
    );
    expect(logged.rows).toHaveLength(1);
    expect(logged.rows[0]?.summary).toEqual({ ended: 2 });
    expect(logged.rows[0]?.actor_id).not.toBeNull();
  });

  it("never touches another account's sessions", async () => {
    const me = await owner();
    const someone = await owner();
    expect((await postJson(port, '/me/signout-everywhere', {}, me.headers)).body).toEqual({
      ended: 0,
    });
    expect((await getJson(port, '/me', someone.headers)).status).toBe(200);
  });

  it('works with no shop open yet', async () => {
    const phone = sms.freshPhone();
    const first = await phoneSession(phone);
    await setPassword(headersOf(first, null));
    const second = await passwordSession(phone);
    const ended = await postJson(port, '/me/signout-everywhere', {}, headersOf(first, null));
    expect(ended.body).toEqual({ ended: 1 });
    expect((await getJson(port, '/me', headersOf(second, null))).status).toBe(401);
  });

  it('refuses a sign-in made on the staff page (TEN-31)', async () => {
    const employer = await owner();
    const staff = await staffPageSession(employer);
    const refused = await postJson(port, '/me/signout-everywhere', {}, staff);
    expect(refused.status).toBe(403);
    expect(errorOf(refused).code).toBe('forbidden');
    expect((await getJson(port, '/me', employer.headers)).status).toBe(200);
  });

  it('holds an account to ten an hour', async () => {
    const me = await owner();
    for (let i = 0; i < 10; i += 1) {
      expect((await postJson(port, '/me/signout-everywhere', {}, me.headers)).status).toBe(200);
    }
    const limited = await postJson(port, '/me/signout-everywhere', {}, me.headers);
    expect(limited.status).toBe(429);
    expect(errorOf(limited).code).toBe('rate_limited');
  });
});

describeIfDatabase("the person's own name (F-36)", () => {
  it("keeps the owner's own name, trimmed, and /me reads it", async () => {
    const me = await owner();
    const saved = await putJson(port, '/me/name', { name: '  রুমানা আক্তার  ' }, me.headers);
    expect(saved.status, JSON.stringify(saved.body)).toBe(200);
    expect(saved.body).toEqual({ name: 'রুমানা আক্তার' });
    expect(await ownerName(me.slug)).toBe('রুমানা আক্তার');
    expect((await getJson(port, '/me', me.headers)).body).toMatchObject({ name: 'রুমানা আক্তার' });
  });

  it("renames the person's own row in the shop the call names only", async () => {
    const employer = await owner();
    const phone = sms.freshPhone();
    await hire(employer, phone);
    // The person's own sign-in (by code, not the staff page), on the employer's page: their staff row there.
    const there = headersOf(await phoneSession(phone), employer.slug);
    const saved = await putJson(port, '/me/name', { name: 'Sadia' }, there);
    expect(saved.status, JSON.stringify(saved.body)).toBe(200);
    expect((await getJson(port, '/me', there)).body).toMatchObject({ name: 'Sadia' });
    expect((await getJson(port, '/me', employer.headers)).body).toMatchObject({ name: 'Owner' });
    expect(await ownerName(employer.slug)).toBe('Owner');
  });

  it('refuses an empty name and one too long (SEC-12)', async () => {
    const me = await owner();
    const empty = await putJson(port, '/me/name', { name: '   ' }, me.headers);
    expect(empty.status).toBe(400);
    expect(Object.keys(fieldsOf(empty))).toEqual(['name']);
    const long = await putJson(port, '/me/name', { name: 'ক'.repeat(61) }, me.headers);
    expect(long.status).toBe(400);
    expect(fieldsOf(long)).toEqual({ name: 'too_long' });
    expect(await ownerName(me.slug)).toBe('Owner');
  });

  it('needs a shop, and refuses a sign-in made on the staff page', async () => {
    const phone = sms.freshPhone();
    const noShop = await putJson(
      port,
      '/me/name',
      { name: 'Nobody' },
      headersOf(await phoneSession(phone), null),
    );
    expect(noShop.status).toBe(403);
    const employer = await owner();
    const staff = await staffPageSession(employer);
    expect((await putJson(port, '/me/name', { name: 'Staff' }, staff)).status).toBe(403);
  });
});
