import 'dotenv/config';
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app/app.module';
import { AccountDeletionTick } from '../src/modules/account-deletion/services/account-deletion-tick';
import { MAIL_PROVIDER } from '../src/modules/shared/mail/tokens';
import { SMS_PROVIDER } from '../src/modules/shared/messaging/tokens';
import { listenOn } from './support/bootstrap';
import { prepareTestDatabase } from './support/database';
import { cookieFrom, getJson, postJson, type HttpResult } from './support/http';
import { MailCapture } from './support/mail-capture';
import { errorOf, passFirstSignIn } from './support/shop-client';
import { SmsCapture } from './support/sms-capture';

// PLAY-RELEASE-PLAN §1 (the owner, 2026-12-14/15): deleting an account, from the app and from lytro.app/delete-account,
// over real HTTP and the database. Runs only with DATABASE_TEST_ADMIN_URL.
const ADMIN_URL = process.env['DATABASE_TEST_ADMIN_URL'];
const DB_NAME = 'lytronix_account_deletion_test';
const describeIfDatabase = ADMIN_URL ? describe : describe.skip;
const STAFF_PASSWORD = 'staff-pass-1357';
const DAY_MS = 24 * 3_600_000;

let app: INestApplication;
let port: number;
let admin: pg.Client;
const mail = new MailCapture();
const sms = new SmsCapture();
const host = { host: 'localhost' };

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

async function phoneSession(phone: string): Promise<HttpResult> {
  // A second sign-in within the minute would wait out AUTH-07's resend gap; the test moves the last code back.
  await admin.query(
    "UPDATE control.verification_challenges SET created_at = created_at - interval '2 minutes' WHERE destination = $1",
    [phone],
  );
  await postJson(port, '/auth/phone/code', { phone }, host);
  const signed = await postJson(
    port,
    '/auth/phone/verify',
    { phone, code: sms.codeFor(phone) },
    host,
  );
  expect(signed.status, JSON.stringify(signed.body)).toBe(200);
  return signed;
}

async function owner(): Promise<Signed> {
  const phone = sms.freshPhone();
  const slug = `del-s${randomUUID().replace(/-/g, '').slice(0, 9)}`;
  const signed = await phoneSession(phone);
  const shop = await postJson(
    port,
    '/shops',
    { ownerName: 'Owner', shopName: `Shop ${slug}`, address: slug },
    headersOf(signed, null),
  );
  expect(shop.status, JSON.stringify(shop.body)).toBe(201);
  return { phone, slug, headers: headersOf(signed, slug) };
}

async function stateOf(slug: string): Promise<{ state: string; deleted: boolean }> {
  const row = await admin.query<{ state: string; deleted_at: Date | null }>(
    'SELECT state, deleted_at FROM control.tenants WHERE slug = $1',
    [slug],
  );
  return { state: row.rows[0]?.state ?? '', deleted: row.rows[0]?.deleted_at !== null };
}

async function staffLogin(
  employer: Signed,
): Promise<{ phone: string; headers: Record<string, string> }> {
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
  const phone = sms.freshPhone();
  const hired = await postJson(
    port,
    '/staff',
    { phone, password: STAFF_PASSWORD, roleIds: [(role.body as { id: string }).id] },
    employer.headers,
  );
  expect(hired.status, JSON.stringify(hired.body)).toBe(201);
  const shopHost = { host: 'localhost', 'x-lytro-shop': employer.slug };
  const signed = await postJson(
    port,
    '/auth/staff/signin',
    { phone, password: STAFF_PASSWORD },
    shopHost,
  );
  await passFirstSignIn(port, signed, STAFF_PASSWORD, shopHost);
  return { phone, headers: headersOf(signed, employer.slug) };
}

/** The newest deletion code texted to a number, however the account stores it (01…, 8801…). */
function deletionCodeFor(phone: string): string {
  const tail = phone.slice(-10);
  const last = [...sms.sent]
    .reverse()
    .find((text) => text.toPhone.endsWith(tail) && text.body.includes('ডিলিট'));
  return /(\d{6})/.exec(last?.body ?? '')?.[1] ?? '';
}

/** Sends the deletion code and confirms it, as the app does. */
async function deleteWithCode(headers: Record<string, string>, phone: string): Promise<HttpResult> {
  const sent = await postJson(port, '/me/deletion/code', {}, headers);
  expect(sent.status, JSON.stringify(sent.body)).toBe(200);
  return postJson(port, '/me/deletion', { code: deletionCodeFor(phone) }, headers);
}

beforeAll(async () => {
  if (!ADMIN_URL) return;
  const { adminDbUrl, appDbUrl } = await prepareTestDatabase(ADMIN_URL, DB_NAME);
  process.env['DATABASE_URL'] = appDbUrl;
  process.env['OTP_SECRET'] = 'account-deletion-e2e-otp-secret-0123456789abc';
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

describeIfDatabase("an owner's account (DL-03 to DL-08)", () => {
  it('says what would go, with the code masked to the account phone', async () => {
    const me = await owner();
    const view = await getJson(port, '/me/deletion', me.headers);
    expect(view.status, JSON.stringify(view.body)).toBe(200);
    expect(view.body).toMatchObject({
      role: 'owner',
      deletesAt: null,
      shops: [{ slug: me.slug }],
      staffCount: 0,
      to: `${me.phone.slice(0, 3)}•••••${me.phone.slice(-3)}`,
    });
  });

  it('refuses a wrong code and changes nothing', async () => {
    const me = await owner();
    await postJson(port, '/me/deletion/code', {}, me.headers);
    const wrong = deletionCodeFor(me.phone) === '000000' ? '111111' : '000000';
    const refused = await postJson(port, '/me/deletion', { code: wrong }, me.headers);
    expect(refused.status).toBe(400);
    expect((await stateOf(me.slug)).state).not.toBe('archived');
  });

  it('takes the shop offline at once, ends the sessions, and a sign-in within 7 days cancels it', async () => {
    const me = await owner();
    const started = await deleteWithCode(me.headers, me.phone);
    expect(started.status, JSON.stringify(started.body)).toBe(200);
    const deletesAt = (started.body as { deletesAt: string }).deletesAt;
    expect(new Date(deletesAt).getTime() - Date.now()).toBeGreaterThan(6.9 * DAY_MS);
    expect((await stateOf(me.slug)).state).toBe('archived');
    expect((await getJson(port, '/me', me.headers)).status).toBe(401);

    const again = headersOf(await phoneSession(me.phone), me.slug);
    const window = await getJson(port, '/me/deletion', again);
    expect(window.body).toMatchObject({ role: 'owner', deletesAt });
    const cancelled = await postJson(port, '/me/deletion/cancel', {}, again);
    expect(cancelled.status, JSON.stringify(cancelled.body)).toBe(200);
    expect((await stateOf(me.slug)).state).not.toBe('archived');
    expect((await getJson(port, '/me/deletion', again)).body).toMatchObject({ deletesAt: null });
    const logged = await admin.query<{ action: string }>(
      `SELECT log.action FROM tenant.activity_log log JOIN control.tenants shop ON shop.id = log.tenant_id
       WHERE shop.slug = $1 AND log.action LIKE 'account_deletion_%' ORDER BY log.created_at`,
      [me.slug],
    );
    expect(logged.rows.map((row) => row.action)).toEqual([
      'account_deletion_requested',
      'account_deletion_cancelled',
    ]);
  });

  it('on day 7 deletes the shop and the account; the phone may then open a new one', async () => {
    const me = await owner();
    expect((await deleteWithCode(me.headers, me.phone)).status).toBe(200);
    await app.get(AccountDeletionTick).runTick(new Date(Date.now() + 8 * DAY_MS));
    expect((await stateOf(me.slug)).deleted).toBe(true);
    const done = await admin.query<{ done_at: Date | null }>(
      `SELECT d.done_at FROM control.account_deletions d
       JOIN control.tenants shop ON d.shops @> jsonb_build_array(jsonb_build_object('tenantId', shop.id::text))
       WHERE shop.slug = $1`,
      [me.slug],
    );
    expect(done.rows[0]?.done_at).not.toBeNull();
    const freed = await admin.query(
      'SELECT 1 FROM control.subscriber_identities WHERE value = $1',
      [me.phone],
    );
    expect(freed.rows).toHaveLength(0);
    // Case 12: the number signs up as a new person.
    const fresh = await phoneSession(me.phone);
    expect((await getJson(port, '/me/deletion', headersOf(fresh, null))).body).toMatchObject({
      role: 'none',
      shops: [],
    });
  });
});

describeIfDatabase('a staff login (DL-09 to DL-11)', () => {
  it('goes at once, only itself; the shop is untouched', async () => {
    const employer = await owner();
    const staff = await staffLogin(employer);
    expect((await getJson(port, '/me/deletion', staff.headers)).body).toMatchObject({
      role: 'staff',
    });
    const done = await deleteWithCode(staff.headers, staff.phone);
    expect(done.status, JSON.stringify(done.body)).toBe(200);
    expect(done.body).toEqual({ role: 'staff', deletesAt: null });
    expect((await getJson(port, '/me', staff.headers)).status).toBe(401);
    expect((await getJson(port, '/me', employer.headers)).status).toBe(200);
    expect((await stateOf(employer.slug)).state).not.toBe('archived');
    const row = await admin.query<{ name: string; phone: string | null; active: boolean }>(
      `SELECT users.name, users.phone, users.active FROM tenant.users users
       JOIN control.tenants shop ON shop.id = users.tenant_id WHERE shop.slug = $1 AND NOT users.is_owner`,
      [employer.slug],
    );
    expect(row.rows[0]).toEqual({ name: 'সাবেক স্টাফ', phone: null, active: false });
  });

  it('may not cancel an owner deletion', async () => {
    const employer = await owner();
    const staff = await staffLogin(employer);
    expect((await postJson(port, '/me/deletion/cancel', {}, staff.headers)).status).toBe(403);
  });
});

describeIfDatabase('lytro.app/delete-account (case 13)', () => {
  it('answers every number alike and texts only an account', async () => {
    const me = await owner();
    const nobody = sms.freshPhone();
    const forAccount = await postJson(port, '/account-deletion/code', { phone: me.phone }, host);
    const forNobody = await postJson(port, '/account-deletion/code', { phone: nobody }, host);
    expect(forAccount.status).toBe(200);
    expect(forNobody.status).toBe(200);
    expect(forNobody.body).toEqual(forAccount.body);
    expect(sms.countFor(nobody)).toBe(0);

    const wrongForNobody = await postJson(
      port,
      '/account-deletion/check',
      { phone: nobody, code: '123456' },
      host,
    );
    const code = deletionCodeFor(me.phone);
    const wrongForAccount = await postJson(
      port,
      '/account-deletion/check',
      { phone: me.phone, code: code === '123456' ? '654321' : '123456' },
      host,
    );
    expect(wrongForNobody.status).toBe(wrongForAccount.status);
    expect(errorOf(wrongForNobody)).toEqual(errorOf(wrongForAccount));
  });

  it('checks the code, shows the shops, and the ticket starts the deletion', async () => {
    const me = await owner();
    await postJson(port, '/account-deletion/code', { phone: me.phone }, host);
    const checked = await postJson(
      port,
      '/account-deletion/check',
      { phone: me.phone, code: deletionCodeFor(me.phone) },
      host,
    );
    expect(checked.status, JSON.stringify(checked.body)).toBe(200);
    expect(checked.body).toMatchObject({ role: 'owner', shops: [{ slug: me.slug }] });
    const forged = await postJson(port, '/account-deletion/confirm', { ticket: 'x.1.y' }, host);
    expect(forged.status).toBe(409);
    const confirmed = await postJson(
      port,
      '/account-deletion/confirm',
      { ticket: (checked.body as { ticket: string }).ticket },
      host,
    );
    expect(confirmed.status, JSON.stringify(confirmed.body)).toBe(200);
    expect(confirmed.body).toMatchObject({ role: 'owner' });
    expect((await stateOf(me.slug)).state).toBe('archived');
  });

  it("keeps the codes' limits: a second code within the minute waits", async () => {
    const me = await owner();
    expect((await postJson(port, '/account-deletion/code', { phone: me.phone }, host)).status).toBe(
      200,
    );
    const again = await postJson(port, '/account-deletion/code', { phone: me.phone }, host);
    expect(again.status).toBe(429);
    expect(errorOf(again).code).toBe('rate_limited');
  });
});
