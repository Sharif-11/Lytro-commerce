import 'dotenv/config';
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app/app.module';
import { SMS_PROVIDER } from '../src/modules/shared/messaging/tokens';
import { listenOn } from './support/bootstrap';
import { prepareTestDatabase } from './support/database';
import { SmsCapture } from './support/sms-capture';
import {
  cookieFrom,
  deleteJson,
  getJson,
  type HttpResult,
  patchJson,
  postJson,
} from './support/http';
import { passFirstSignIn } from './support/shop-client';

// Staff accounts and seats over real HTTP and the real database (STF-01 to STF-05, STF-12, AUTH-19 staff case
// is not covered here). Runs only when DATABASE_TEST_ADMIN_URL is set.
const ADMIN_URL = process.env['DATABASE_TEST_ADMIN_URL'];
const DB_NAME = 'lytronix_staff_test';
const describeIfDatabase = ADMIN_URL ? describe : describe.skip;
const PASSWORD = 'correct-horse-9';
const PLATFORM = { host: 'localhost' };

let app: INestApplication;
let port: number;
let admin: pg.Client;
const texts = new SmsCapture();

const post = (path: string, payload: unknown, headers: Record<string, string> = {}) =>
  postJson(port, path, payload, headers);
const get = (path: string, headers: Record<string, string> = {}) => getJson(port, path, headers);
const del = (path: string, headers: Record<string, string> = {}) => deleteJson(port, path, headers);

const freshSlug = (): string => `s${randomUUID().replace(/-/g, '').slice(0, 10)}`;

interface Owner {
  phone: string;
  slug: string;
  cookie: string;
  csrfToken: string;
}

/** An owner with a shop and a password, signed in by code. The shop starts on the Trial plan. */
async function owner(): Promise<Owner> {
  const phone = texts.freshPhone();
  const slug = freshSlug();
  await post('/auth/phone/code', { phone });
  const entered = await post('/auth/phone/verify', { phone, code: texts.codeFor(phone) });
  const session = {
    cookie: cookieFrom(entered),
    csrfToken: (entered.body as { csrfToken: string }).csrfToken,
  };
  const headers = { cookie: session.cookie, 'x-csrf-token': session.csrfToken };
  const shop = await post(
    '/shops',
    { ownerName: 'Owner', shopName: `Shop ${slug}`, address: slug },
    headers,
  );
  expect(shop.status).toBe(201);
  const set = await post('/auth/password', { newPassword: PASSWORD }, headers);
  expect(set.status).toBe(200);
  return { phone, slug, ...session };
}

/** Shop routes are called on the shop's own host, so the dashboard guard matches the session's shop. */
function shopCall(who: Owner): Record<string, string> {
  return {
    cookie: who.cookie,
    'x-csrf-token': who.csrfToken,
    host: 'localhost',
    'x-lytro-shop': who.slug,
  };
}

async function moveToPlan(slug: string, planName: string): Promise<void> {
  await admin.query(
    `UPDATE control.tenants
       SET plan_id = (SELECT id FROM control.plans WHERE name = $1), plan_snapshot = (SELECT limits FROM control.plans WHERE name = $1)
     WHERE slug = $2`,
    [planName, slug],
  );
}

/** PLN-19: a one-off, not-for-sale plan with unlimited seats, so a test moving a tenant onto it never
    collides with the shared Starter/Growth rows other tests in this file depend on. */
async function moveToUnlimitedSeatsPlan(slug: string): Promise<void> {
  const name = `unlimited-seats-${randomUUID()}`;
  const planId = (
    await admin.query<{ id: string }>(
      `INSERT INTO control.plans (name, rank, for_sale, limits)
       VALUES ($1, 999, false, '{"staff": null}'::jsonb)
       RETURNING id`,
      [name],
    )
  ).rows[0]?.id;
  await admin.query(
    'UPDATE control.tenants SET plan_id = $1, plan_snapshot = (SELECT limits FROM control.plans WHERE id = $1) WHERE slug = $2',
    [planId, slug],
  );
}

async function addStaff(who: Owner, phone: string): Promise<HttpResult> {
  return post('/staff', { phone, password: PASSWORD, name: 'Staff' }, shopCall(who));
}

async function listStaff(who: Owner): Promise<HttpResult> {
  return get('/staff', shopCall(who));
}

async function setActive(who: Owner, id: string, active: boolean): Promise<HttpResult> {
  return patchJson(port, `/staff/${id}`, { active }, shopCall(who));
}

/** Failures come back as { error: { code, message, details } }. */
function errorOf(result: HttpResult): unknown {
  return (result.body as { error?: unknown }).error;
}

interface StaffBody {
  id: string;
  active: boolean;
  isOwner: boolean;
  phone: string;
}

beforeAll(async () => {
  if (!ADMIN_URL) return;
  const { adminDbUrl, appDbUrl } = await prepareTestDatabase(ADMIN_URL, DB_NAME);
  process.env['DATABASE_URL'] = appDbUrl;
  process.env['OTP_SECRET'] = 'staff-e2e-otp-secret-0123456789abcdefgh';
  process.env['PLATFORM_DOMAIN'] = 'localhost';

  admin = new pg.Client({ connectionString: adminDbUrl });
  await admin.connect();

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(SMS_PROVIDER)
    .useValue(texts.provider)
    .compile();
  ({ app, port } = await listenOn(moduleRef));
});

afterAll(async () => {
  if (!ADMIN_URL) return;
  await app.close();
  await admin.end();
});

describeIfDatabase('staff seats on the Trial plan (STF-02)', () => {
  it('shows the owner as the only seat in use', async () => {
    const who = await owner();
    const response = await listStaff(who);
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      seats: { used: 1, total: 1 },
      staff: [{ isOwner: true, active: true }],
    });
  });

  it('offers a trial only a plan above its seat limit, never credits (§3a)', async () => {
    const who = await owner();
    const response = await addStaff(who, texts.freshPhone());
    expect(response.status).toBe(402);
    // OVER-QUOTA-ORDERS-DESIGN §3a (the owner, 2026-12-25): a trial is offered a plan only -- no seat for credits.
    expect(errorOf(response)).toMatchObject({
      code: 'plan_limit_reached',
      details: { trial: true, limit: 'staff', metric: 'seats', seats: 1 },
    });
    expect((errorOf(response) as { details: object }).details).not.toHaveProperty('credits');
    // A yes sent anyway is refused the same way.
    const anyway = await post(
      '/staff',
      { phone: texts.freshPhone(), password: PASSWORD, overLimit: { credits: 4900 } },
      shopCall(who),
    );
    expect(errorOf(anyway)).toMatchObject({ details: { trial: true, limit: 'staff' } });
  });

  it('PLN-11: a per-tenant override raises the seat limit above what Trial alone allows', async () => {
    const who = await owner();
    await admin.query(
      `INSERT INTO control.plan_limit_overrides (tenant_id, limit_key, value, reason, set_by)
       VALUES ((SELECT id FROM control.tenants WHERE slug = $1), 'staff', '3', 'goodwill credit', $2)`,
      [who.slug, randomUUID()],
    );

    // Trial's own cap is 1 (owner only) -- without the override both of these would be refused.
    const first = await addStaff(who, texts.freshPhone());
    expect(first.status).toBe(201);
    const second = await addStaff(who, texts.freshPhone());
    expect(second.status).toBe(201);

    const list = await listStaff(who);
    expect(list.body).toMatchObject({ seats: { used: 3, total: 3 } });

    // The override's own ceiling (3 total) still counts -- on the trial a 4th seat is offered a plan only (§3a).
    const third = await addStaff(who, texts.freshPhone());
    expect(third.status).toBe(402);
    expect(errorOf(third)).toMatchObject({
      code: 'plan_limit_reached',
      details: { trial: true, limit: 'staff', seats: 3 },
    });
  });
});

describeIfDatabase('staff on the Starter plan (STF-01, STF-02, STF-03, STF-04)', () => {
  it('creates staff with a normalised phone, then refuses the next one at the limit', async () => {
    const who = await owner();
    await moveToPlan(who.slug, 'Starter');
    const phone = texts.freshPhone();

    const created = await post(
      '/staff',
      { phone: `+88${phone}`, password: PASSWORD, name: 'Rahim' },
      shopCall(who),
    );
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ phone, name: 'Rahim', isOwner: false, active: true });
    expect(JSON.stringify(created.body)).not.toContain(PASSWORD);

    // Still on its trial (Starter's limits laid on it): offered a plan only (§3a).
    const refused = await addStaff(who, texts.freshPhone());
    expect(refused.status).toBe(402);
    expect(errorOf(refused)).toMatchObject({
      code: 'plan_limit_reached',
      details: { trial: true, limit: 'staff', seats: 2 },
    });

    const list = await listStaff(who);
    expect(list.body).toMatchObject({ seats: { used: 2, total: 2 } });
  });

  it('frees a seat on deactivation and refuses reactivation while the shop is full', async () => {
    const who = await owner();
    await moveToPlan(who.slug, 'Starter');
    const first = await addStaff(who, texts.freshPhone());
    expect(first.status).toBe(201);
    const staffId = (first.body as StaffBody).id;

    const off = await setActive(who, staffId, false);
    expect(off.status).toBe(200);
    expect(off.body).toMatchObject({ id: staffId, active: false });

    const replacement = await addStaff(who, texts.freshPhone());
    expect(replacement.status).toBe(201);

    const back = await setActive(who, staffId, true);
    expect(back.status).toBe(402);
    expect(errorOf(back)).toMatchObject({ code: 'plan_limit_reached' });
  });

  it('answers conflict for a phone already used in the shop, even by an inactive staff member', async () => {
    const who = await owner();
    await moveToPlan(who.slug, 'Starter');
    const phone = texts.freshPhone();
    const first = await addStaff(who, phone);
    expect(first.status).toBe(201);
    await setActive(who, (first.body as StaffBody).id, false);

    const again = await addStaff(who, phone);
    expect(again.status).toBe(409);
    expect(errorOf(again)).toMatchObject({
      code: 'conflict',
      details: { fields: [{ field: 'phone', problem: 'taken' }] },
    });
  });
});

describeIfDatabase('renaming a staff member (STF-03, Slice 11.6)', () => {
  it('renames them, and clears the name with null', async () => {
    const who = await owner();
    await moveToPlan(who.slug, 'Starter');
    const hired = await addStaff(who, texts.freshPhone());
    const id = (hired.body as StaffBody).id;

    const renamed = await patchJson(
      port,
      `/staff/${id}`,
      { name: ' Kamal Hossain ' },
      shopCall(who),
    );
    expect(renamed.status).toBe(200);
    expect(renamed.body).toMatchObject({ name: 'Kamal Hossain' });
    const cleared = await patchJson(port, `/staff/${id}`, { name: null }, shopCall(who));
    expect(cleared.body).toMatchObject({ name: null });
    expect((await patchJson(port, `/staff/${id}`, { name: '  ' }, shopCall(who))).status).toBe(400);
  });
});

describeIfDatabase('an unlimited-seats plan never refuses a new seat (PLN-19)', () => {
  it('adds staff past what a numeric Starter-sized limit would have refused', async () => {
    const who = await owner();
    await moveToUnlimitedSeatsPlan(who.slug);

    for (let i = 0; i < 3; i++) {
      const created = await addStaff(who, texts.freshPhone());
      expect(created.status).toBe(201);
    }

    const list = await listStaff(who);
    expect(list.body).toMatchObject({ seats: { used: 4, total: null } });
  });
});

describeIfDatabase('owner row and unknown staff (STF-12, not_found)', () => {
  it('will not deactivate the owner row', async () => {
    const who = await owner();
    const list = await listStaff(who);
    const ownerRow = (list.body as { staff: StaffBody[] }).staff.find((s) => s.isOwner);
    expect(ownerRow).toBeDefined();
    const response = await setActive(who, ownerRow?.id ?? '', false);
    expect(response.status).toBe(403);
    expect(errorOf(response)).toMatchObject({ code: 'forbidden' });
  });

  it("will not change the owner row's roles either (P1-E24)", async () => {
    const who = await owner();
    await moveToPlan(who.slug, 'Starter');
    const role = (await createRole(who, 'Stock', ['products:manage'])).body as { id: string };
    const list = await listStaff(who);
    const ownerRow = (list.body as { staff: StaffBody[] }).staff.find((s) => s.isOwner);
    expect(ownerRow).toBeDefined();

    const response = await patchJson(
      port,
      `/staff/${ownerRow?.id ?? ''}`,
      { roleIds: [role.id] },
      shopCall(who),
    );
    expect(response.status).toBe(403);
    expect(errorOf(response)).toMatchObject({ code: 'forbidden' });
  });

  it('answers not_found for an id that is not a staff member of the shop', async () => {
    const who = await owner();
    const unknown = await setActive(who, randomUUID(), false);
    expect(unknown.status).toBe(404);
    const malformed = await setActive(who, 'not-an-id', false);
    expect(malformed.status).toBe(404);
  });

  it('answers not_found when another shop tries to change a staff member (TEN-03)', async () => {
    const ours = await owner();
    const theirs = await owner();
    await moveToPlan(ours.slug, 'Starter');
    const created = await addStaff(ours, texts.freshPhone());
    expect(created.status).toBe(201);
    const response = await setActive(theirs, (created.body as StaffBody).id, false);
    expect(response.status).toBe(404);
    const stillActive = await listStaff(ours);
    expect((stillActive.body as { staff: StaffBody[] }).staff.every((s) => s.active)).toBe(true);
  });

  it('refuses staff management without a session', async () => {
    const response = await get('/staff', { host: 'localhost' });
    expect(response.status).toBe(401);
    const platform = await post('/staff', { phone: '01712345678', password: PASSWORD }, PLATFORM);
    expect(platform.status).toBe(401);
  });
});

async function createRole(who: Owner, name: string, permissions: string[]): Promise<HttpResult> {
  return post('/roles', { name, permissions }, shopCall(who));
}

describeIfDatabase('roles built from the permission list (STF-07, STF-08, STF-09)', () => {
  it('creates a role from listed permissions and shows it with no holders', async () => {
    const who = await owner();
    const created = await createRole(who, 'Sales', ['orders:read', 'orders:manage']);
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({
      name: 'Sales',
      permissions: ['orders:read', 'orders:manage'],
    });

    const list = await get('/roles', shopCall(who));
    expect(list.status).toBe(200);
    expect(list.body).toEqual([expect.objectContaining({ name: 'Sales', holders: 0 })]);
  });

  it('refuses a permission outside the platform list', async () => {
    const who = await owner();
    const response = await createRole(who, 'Launch', ['orders:launch']);
    expect(response.status).toBe(400);
    expect(errorOf(response)).toMatchObject({ code: 'validation_error' });
  });

  it('refuses a second role with the same name in the shop', async () => {
    const who = await owner();
    expect((await createRole(who, 'Cashier', ['orders:read'])).status).toBe(201);
    const again = await createRole(who, 'Cashier', ['payments:read']);
    expect(again.status).toBe(409);
    expect(errorOf(again)).toMatchObject({
      code: 'conflict',
      details: { fields: [{ field: 'name', problem: 'taken' }] },
    });
  });

  it('edits a role and keeps the change', async () => {
    const who = await owner();
    const role = (await createRole(who, 'Support', ['chat:read'])).body as { id: string };
    const edited = await patchJson(
      port,
      `/roles/${role.id}`,
      { permissions: ['chat:read', 'chat:reply'] },
      shopCall(who),
    );
    expect(edited.status).toBe(200);
    expect(edited.body).toMatchObject({ id: role.id, permissions: ['chat:read', 'chat:reply'] });
  });

  it('has no cap on the number of roles', async () => {
    const who = await owner();
    for (let i = 0; i < 50; i += 1) {
      const response = await createRole(who, `Role ${String(i)}`, ['orders:read']);
      expect(response.status).toBe(201);
    }
    const list = await get('/roles', shopCall(who));
    expect((list.body as unknown[]).length).toBe(50);
  });

  it('refuses to delete a role someone holds, and deletes it once they no longer hold it', async () => {
    const who = await owner();
    await moveToPlan(who.slug, 'Starter');
    const role = (await createRole(who, 'Stock', ['products:manage'])).body as { id: string };
    const hired = await post(
      '/staff',
      { phone: texts.freshPhone(), password: PASSWORD, name: 'Karim', roleIds: [role.id] },
      shopCall(who),
    );
    expect(hired.status).toBe(201);
    expect(hired.body).toMatchObject({ roleIds: [role.id] });
    const staffId = (hired.body as StaffBody).id;

    const held = await del(`/roles/${role.id}`, shopCall(who));
    expect(held.status).toBe(409);
    expect(errorOf(held)).toMatchObject({ code: 'conflict', details: { holders: 1 } });

    const moved = await patchJson(port, `/staff/${staffId}`, { roleIds: [] }, shopCall(who));
    expect(moved.status).toBe(200);
    expect(moved.body).toMatchObject({ roleIds: [] });

    const removed = await del(`/roles/${role.id}`, shopCall(who));
    expect(removed.status).toBe(200);
    const list = await get('/roles', shopCall(who));
    expect(list.body).toEqual([]);
  });

  it('refuses a staff member with a role that is not in this shop', async () => {
    const who = await owner();
    await moveToPlan(who.slug, 'Starter');
    const response = await post(
      '/staff',
      { phone: texts.freshPhone(), password: PASSWORD, roleIds: [randomUUID()] },
      shopCall(who),
    );
    expect(response.status).toBe(400);
    expect(errorOf(response)).toMatchObject({
      code: 'validation_error',
      details: { fields: [{ field: 'roleIds', problem: 'not_found' }] },
    });
  });

  it('answers not_found for an unknown or malformed role id', async () => {
    const who = await owner();
    const patched = await patchJson(
      port,
      `/roles/${randomUUID()}`,
      { name: 'Ghost' },
      shopCall(who),
    );
    expect(patched.status).toBe(404);
    const deleted = await del('/roles/not-an-id', shopCall(who));
    expect(deleted.status).toBe(404);
  });
});

describeIfDatabase('roles of another shop (TEN-03)', () => {
  it('answers not_found when another shop changes or deletes a role', async () => {
    const ours = await owner();
    const theirs = await owner();
    const role = (await createRole(ours, 'Ours', ['orders:read'])).body as { id: string };
    const patched = await patchJson(port, `/roles/${role.id}`, { name: 'Taken' }, shopCall(theirs));
    expect(patched.status).toBe(404);
    const deleted = await del(`/roles/${role.id}`, shopCall(theirs));
    expect(deleted.status).toBe(404);
    const list = await get('/roles', shopCall(ours));
    expect(list.body).toEqual([expect.objectContaining({ name: 'Ours' })]);
  });
});

describeIfDatabase('staff accounts and phones across the platform (STF-06, AUTH-08)', () => {
  it('refuses a staff phone that belongs to a shop owner', async () => {
    const ours = await owner();
    const theirs = await owner();
    await moveToPlan(theirs.slug, 'Starter');
    const response = await addStaff(theirs, ours.phone);
    expect(response.status).toBe(409);
    expect(errorOf(response)).toMatchObject({
      code: 'conflict',
      details: { fields: [{ field: 'phone', problem: 'taken' }] },
    });
  });

  it('refuses a phone that is already staff in another shop', async () => {
    const first = await owner();
    const second = await owner();
    await moveToPlan(first.slug, 'Starter');
    await moveToPlan(second.slug, 'Starter');
    const phone = texts.freshPhone();
    expect((await addStaff(first, phone)).status).toBe(201);
    const again = await addStaff(second, phone);
    expect(again.status).toBe(409);
    expect(errorOf(again)).toMatchObject({ code: 'conflict' });
  });

  it('creates a pending platform account for a new staff phone, linked to the staff row', async () => {
    const who = await owner();
    await moveToPlan(who.slug, 'Starter');
    const phone = texts.freshPhone();
    const created = await addStaff(who, phone);
    expect(created.status).toBe(201);

    const identity = await admin.query(
      `SELECT verified_at FROM control.subscriber_identities WHERE kind = 'phone' AND value = $1`,
      [phone],
    );
    expect(identity.rows).toEqual([{ verified_at: null }]);
    const linked = await admin.query<{ subscriber_id: string | null }>(
      `SELECT subscriber_id FROM tenant.users WHERE id = $1`,
      [(created.body as StaffBody).id],
    );
    expect(linked.rows[0]?.subscriber_id).toEqual(expect.any(String));
  });
});

describeIfDatabase('a staff phone is proven by its first code sign-in', () => {
  it('marks the pending phone verified when the staff member signs in by code', async () => {
    const who = await owner();
    await moveToPlan(who.slug, 'Starter');
    const phone = texts.freshPhone();
    expect((await addStaff(who, phone)).status).toBe(201);

    await post('/auth/phone/code', { phone });
    const signedIn = await post(
      '/auth/phone/verify',
      { phone, code: texts.codeFor(phone) },
      PLATFORM,
    );
    expect(signedIn.status).toBe(200);

    const identity = await admin.query<{ verified_at: Date | null }>(
      `SELECT verified_at FROM control.subscriber_identities WHERE kind = 'phone' AND value = $1`,
      [phone],
    );
    expect(identity.rows[0]?.verified_at).toEqual(expect.any(Date));
  });
});

const STAFF_PASSWORD = 'staff-pass-2468';

async function addStaffWithPassword(
  who: Owner,
  phone: string,
  password: string,
): Promise<HttpResult> {
  return post('/staff', { phone, password, name: 'Staff' }, shopCall(who));
}

/** AUTH-31: staff sign in at app.lytro.app/staff-sign-in; the phone finds their shop, so no shop is named. */
async function staffSignIn(phone: string, password: string): Promise<HttpResult> {
  return post('/auth/staff/signin', { phone, password }, PLATFORM);
}

/** A staff sign-in past AUTH-31's first-password step (the same password chosen), ready to call routes. */
async function staffReady(phone: string, password: string): Promise<HttpResult> {
  const signedIn = await staffSignIn(phone, password);
  expect(signedIn.status).toBe(200);
  await passFirstSignIn(port, signedIn, password, PLATFORM);
  return signedIn;
}

/** A staff session's request on one shop's dashboard page (TEN-31). */
function onShop(cookie: string, slug: string): Record<string, string> {
  return { cookie, host: 'localhost', 'x-lytro-shop': slug };
}

describeIfDatabase('staff sign-in on the staff page (AUTH-31, AUTH-12, AUTH-13, STF-05)', () => {
  it('asks a new staff member for their own password first, then opens their shop and no other', async () => {
    const who = await owner();
    const stranger = await owner();
    await moveToPlan(who.slug, 'Starter');
    const phone = texts.freshPhone();
    const hired = await addStaffWithPassword(who, phone, STAFF_PASSWORD);
    expect(hired.status).toBe(201);
    // STF-13: the owner's list says so until the member chooses their own.
    expect(hired.body).toMatchObject({ mustSetPassword: true });

    // AUTH-31: the owner chose this first password, so the first sign-in asks for the member's own before anything.
    const signedIn = await staffSignIn(phone, STAFF_PASSWORD);
    expect(signedIn.status).toBe(200);
    expect(signedIn.body).toMatchObject({ next: 'set-password' });
    const cookie = cookieFrom(signedIn);
    const pending = {
      ...onShop(cookie, who.slug),
      'x-csrf-token': (signedIn.body as { csrfToken: string }).csrfToken,
    };
    const blocked = await get('/me', onShop(cookie, who.slug));
    expect(blocked.status).toBe(403);
    expect(errorOf(blocked)).toMatchObject({ details: { next: 'set-password' } });
    // A forced change needs no current password.
    expect(
      (await post('/auth/staff/password', { newPassword: 'their-own-1357' }, pending)).status,
    ).toBe(200);
    const listed = (await listStaff(who)).body as {
      staff: { phone: string; mustSetPassword: boolean }[];
    };
    expect(listed.staff.find((member) => member.phone === phone)).toMatchObject({
      mustSetPassword: false,
    });
    // The next sign-in, with their own password, goes straight to the dashboard.
    expect((await staffSignIn(phone, 'their-own-1357')).body).toMatchObject({ next: 'dashboard' });

    const me = await get('/me', onShop(cookie, who.slug));
    expect(me.status).toBe(200);
    expect(me.body).toMatchObject({
      isOwner: false,
      tenant: { slug: who.slug },
      shops: [{ slug: who.slug, role: 'staff' }],
    });

    // Another shop's page answers exactly like a shop that doesn't exist (TEN-31).
    expect((await get('/me', onShop(cookie, stranger.slug))).status).toBe(404);
    // A page with no shop in its path works on the shop the sign-in opened.
    expect(await get('/me', { cookie, host: 'localhost' })).toMatchObject({
      status: 200,
      body: { tenant: { slug: who.slug } },
    });
  });

  it("refuses the owner's account password, a wrong password and an unknown phone alike", async () => {
    const who = await owner();
    await moveToPlan(who.slug, 'Starter');
    const phone = texts.freshPhone();
    expect((await addStaffWithPassword(who, phone, STAFF_PASSWORD)).status).toBe(201);

    for (const attempt of [
      await staffSignIn(phone, PASSWORD),
      await staffSignIn(phone, 'not-the-password'),
      await staffSignIn(texts.freshPhone(), STAFF_PASSWORD),
    ]) {
      expect(attempt.status).toBe(401);
      expect(errorOf(attempt)).toMatchObject({ code: 'unauthenticated' });
    }
  });

  it('refuses a deactivated staff member, and a shop that is locked', async () => {
    const who = await owner();
    await moveToPlan(who.slug, 'Starter');
    const phone = texts.freshPhone();
    const created = await addStaffWithPassword(who, phone, STAFF_PASSWORD);
    await setActive(who, (created.body as StaffBody).id, false);
    const deactivated = await staffSignIn(phone, STAFF_PASSWORD);
    expect(deactivated.status).toBe(401);

    const other = await owner();
    await moveToPlan(other.slug, 'Starter');
    const otherPhone = texts.freshPhone();
    expect((await addStaffWithPassword(other, otherPhone, STAFF_PASSWORD)).status).toBe(201);
    await admin.query(`UPDATE control.tenants SET state = 'locked' WHERE slug = $1`, [other.slug]);
    const locked = await staffSignIn(otherPhone, STAFF_PASSWORD);
    expect(locked.status).toBe(403);
    expect(errorOf(locked)).toMatchObject({ code: 'tenant_offline' });
  });

  it('refuses staff entirely on a suspended shop, unlike the owner’s narrow access (LIF-24)', async () => {
    const who = await owner();
    await moveToPlan(who.slug, 'Starter');
    const phone = texts.freshPhone();
    expect((await addStaffWithPassword(who, phone, STAFF_PASSWORD)).status).toBe(201);
    await admin.query('UPDATE control.tenants SET suspended_at = now() WHERE slug = $1', [
      who.slug,
    ]);
    const suspended = await staffSignIn(phone, STAFF_PASSWORD);
    expect(suspended.status).toBe(403);
    expect(errorOf(suspended)).toMatchObject({ code: 'tenant_offline' });
  });

  it('lets a staff member sign in during grace, and refuses them once archived or deleted (P1-E16)', async () => {
    const who = await owner();
    await moveToPlan(who.slug, 'Starter');
    const phone = texts.freshPhone();
    expect((await addStaffWithPassword(who, phone, STAFF_PASSWORD)).status).toBe(201);

    await admin.query(`UPDATE control.tenants SET state = 'grace' WHERE slug = $1`, [who.slug]);
    const duringGrace = await staffSignIn(phone, STAFF_PASSWORD);
    expect(duringGrace.status).toBe(200);

    await admin.query(`UPDATE control.tenants SET state = 'archived' WHERE slug = $1`, [who.slug]);
    const archived = await staffSignIn(phone, STAFF_PASSWORD);
    expect(archived.status).toBe(403);
    expect(errorOf(archived)).toMatchObject({ code: 'tenant_offline' });

    await admin.query(`UPDATE control.tenants SET state = 'deleted' WHERE slug = $1`, [who.slug]);
    const deleted = await staffSignIn(phone, STAFF_PASSWORD);
    expect(deleted.status).toBe(403);
    expect(errorOf(deleted)).toMatchObject({ code: 'tenant_offline' });
  });
});

describeIfDatabase("/me reflects who is signed in (D32's permission-gated nav)", () => {
  it('gives the owner isOwner: true and an empty permissions list, regardless of roles', async () => {
    const who = await owner();
    const me = await get('/me', shopCall(who));
    expect(me.status).toBe(200);
    expect(me.body).toMatchObject({ isOwner: true, permissions: [] });
  });

  it('gives a staff member isOwner: false and the permissions of the role(s) they hold', async () => {
    const who = await owner();
    await moveToPlan(who.slug, 'Starter');
    const role = (await createRole(who, 'Analyst', ['orders:read', 'payments:read'])).body as {
      id: string;
    };
    const phone = texts.freshPhone();
    const hired = await post(
      '/staff',
      { phone, password: STAFF_PASSWORD, roleIds: [role.id] },
      shopCall(who),
    );
    expect(hired.status).toBe(201);

    const signedIn = await staffReady(phone, STAFF_PASSWORD);
    const me = await get('/me', {
      cookie: cookieFrom(signedIn),
      host: 'localhost',
      'x-lytro-shop': who.slug,
    });
    expect(me.status).toBe(200);
    expect(me.body).toMatchObject({
      isOwner: false,
      permissions: expect.arrayContaining(['orders:read', 'payments:read']) as unknown,
    });
  });
});

/** Staff of `employer`, who then signs in with their own phone code and opens a shop of their own. */
async function staffWhoOwnsAShop(): Promise<{
  employer: Owner;
  phone: string;
  own: { slug: string; cookie: string };
}> {
  const employer = await owner();
  await moveToPlan(employer.slug, 'Starter');
  const phone = texts.freshPhone();
  expect((await addStaffWithPassword(employer, phone, STAFF_PASSWORD)).status).toBe(201);

  await post('/auth/phone/code', { phone }, PLATFORM);
  const entered = await post('/auth/phone/verify', { phone, code: texts.codeFor(phone) }, PLATFORM);
  const cookie = cookieFrom(entered);
  const csrfToken = (entered.body as { csrfToken: string }).csrfToken;
  const slug = `own-${randomUUID().replace(/-/g, '').slice(0, 10)}`;
  const shop = await post(
    '/shops',
    { ownerName: 'Staff Owner', shopName: `Shop ${slug}`, address: slug },
    { cookie, 'x-csrf-token': csrfToken, host: 'localhost' },
  );
  expect(shop.status).toBe(201);
  return { employer, phone, own: { slug, cookie } };
}

describeIfDatabase('one sign-in across a person’s shops (TEN-31)', () => {
  it("calls the person's own sign-in `own` on either shop's page, and the staff page's `staff`, with the roles held", async () => {
    const { employer, phone, own } = await staffWhoOwnsAShop();
    expect((await get('/me', onShop(own.cookie, own.slug))).body).toMatchObject({
      signIn: 'own',
      isOwner: true,
      roles: [],
      phone: null,
    });
    expect((await get('/me', onShop(own.cookie, employer.slug))).body).toMatchObject({
      signIn: 'own',
      isOwner: false,
    });

    const role = (await createRole(employer, 'Billing staff', ['balance:read'])).body as {
      id: string;
    };
    const list = await get('/staff', shopCall(employer));
    const member = (list.body as { staff: { id: string; isOwner: boolean }[] }).staff.find(
      (row) => !row.isOwner,
    );
    await patchJson(port, `/staff/${member?.id ?? ''}`, { roleIds: [role.id] }, shopCall(employer));
    const cookie = cookieFrom(await staffReady(phone, STAFF_PASSWORD));
    expect((await get('/me', onShop(cookie, employer.slug))).body).toMatchObject({
      signIn: 'staff',
      isOwner: false,
      roles: ['Billing staff'],
      // The one thing the staff sign-in's Account shows of it.
      phone,
    });
  });

  it("the person's own sign-in opens both shops: their own as owner, the other as staff", async () => {
    const { employer, own } = await staffWhoOwnsAShop();

    const asOwner = await get('/me', onShop(own.cookie, own.slug));
    expect(asOwner.body).toMatchObject({ isOwner: true, tenant: { slug: own.slug } });
    const asStaff = await get('/me', onShop(own.cookie, employer.slug));
    expect(asStaff.body).toMatchObject({ isOwner: false, tenant: { slug: employer.slug } });
    expect((asStaff.body as { shops: unknown[] }).shops).toEqual([
      { slug: own.slug, shopName: `Shop ${own.slug}`, role: 'owner' },
      expect.objectContaining({ slug: employer.slug, role: 'staff' }),
    ]);
  });

  it('a staff sign-in, with the password the employer set, never opens the shop the person owns', async () => {
    const { employer, phone, own } = await staffWhoOwnsAShop();

    const cookie = cookieFrom(await staffReady(phone, STAFF_PASSWORD));
    expect((await get('/me', onShop(cookie, employer.slug))).status).toBe(200);
    expect((await get('/me', onShop(cookie, own.slug))).status).toBe(404);
    expect((await get('/me', onShop(cookie, employer.slug))).body).toMatchObject({
      shops: [{ slug: employer.slug, role: 'staff' }],
    });
  });

  it('a deactivated staff member keeps their own shop but loses the other one (STF-05)', async () => {
    const { employer, own } = await staffWhoOwnsAShop();
    const list = await get('/staff', shopCall(employer));
    const member = (list.body as { staff: { id: string; isOwner: boolean }[] }).staff.find(
      (row) => !row.isOwner,
    );
    await setActive(employer, member?.id ?? '', false);

    expect((await get('/me', onShop(own.cookie, own.slug))).status).toBe(200);
    expect((await get('/me', onShop(own.cookie, employer.slug))).status).toBe(404);
  });
});

describeIfDatabase(
  "a staff sign-in never changes the person's own account (TEN-31, AUTH-20, AUTH-26)",
  () => {
    // The employer knows the staff password -- it set the first one, and sets another on every reset (STF-13) -- so a
    // staff sign-in may act in the employer's shop only, never on the account the person signs in to their own shops with.
    it("an employer's reset password cannot set the person's own account password", async () => {
      const { employer, phone } = await staffWhoOwnsAShop();
      const list = await get('/staff', shopCall(employer));
      const member = (list.body as { staff: { id: string; isOwner: boolean }[] }).staff.find(
        (row) => !row.isOwner,
      );
      const reset = await post(
        `/staff/${member?.id ?? ''}/password`,
        { newPassword: 'reset-by-employer-1' },
        shopCall(employer),
      );
      expect(reset.status).toBe(200);
      const signedIn = await staffSignIn(phone, 'reset-by-employer-1');
      expect(signedIn.body).toMatchObject({ next: 'set-password' });
      const pending = {
        cookie: cookieFrom(signedIn),
        'x-csrf-token': (signedIn.body as { csrfToken: string }).csrfToken,
        host: 'localhost',
      };

      const refused = await post('/auth/password', { newPassword: 'taken-over-2468' }, pending);
      expect(refused.status).toBe(403);
      expect(errorOf(refused)).toMatchObject({ code: 'forbidden' });
      // The person's own account is untouched: that password signs nobody in.
      expect(
        (await post('/auth/signin', { phone, password: 'taken-over-2468' }, PLATFORM)).status,
      ).toBe(401);
      // The staff password is still set on its own route.
      expect(
        (await post('/auth/staff/password', { newPassword: 'staff-own-1357' }, pending)).status,
      ).toBe(200);
    });

    it("cannot read, add or remove the person's sign-in methods, nor open a shop in their name", async () => {
      const { employer, phone, own } = await staffWhoOwnsAShop();
      const signed = await staffReady(phone, STAFF_PASSWORD);
      const call = {
        ...onShop(cookieFrom(signed), employer.slug),
        'x-csrf-token': (signed.body as { csrfToken: string }).csrfToken,
      };
      for (const attempt of [
        await get('/me/identities', call),
        await post('/me/identities/code', { kind: 'email', value: 'employer@example.com' }, call),
        await post(
          '/me/identities/verify',
          { kind: 'email', value: 'employer@example.com', code: '123456' },
          call,
        ),
        await post('/me/identities/oauth/google/start', {}, call),
        await del(`/me/identities/${randomUUID()}`, call),
        await post('/auth/password', { newPassword: 'taken-over-2468' }, call),
        await post(
          '/shops',
          { ownerName: 'Not Them', shopName: 'Not Theirs', address: freshSlug() },
          call,
        ),
      ]) {
        expect(attempt.status).toBe(403);
        expect(errorOf(attempt)).toMatchObject({ code: 'forbidden' });
      }
      // The person's own sign-in still reaches their account, on either shop's page.
      expect((await get('/me/identities', onShop(own.cookie, employer.slug))).status).toBe(200);
      expect((await get('/me/identities', onShop(own.cookie, own.slug))).status).toBe(200);
    });
  },
);

describeIfDatabase('permissions checked on each request (STF-10, STF-11)', () => {
  /** A staff member holding one viewing role, signed in on the shop host. */
  async function viewerSession(
    who: Owner,
    permissions: string[],
  ): Promise<{ call: Record<string, string>; roleId: string; staffId: string }> {
    const role = (await createRole(who, `Viewer ${randomUUID().slice(0, 6)}`, permissions))
      .body as { id: string };
    const phone = texts.freshPhone();
    const hired = await post(
      '/staff',
      { phone, password: STAFF_PASSWORD, roleIds: [role.id] },
      shopCall(who),
    );
    expect(hired.status).toBe(201);
    const signed = await staffReady(phone, STAFF_PASSWORD);
    return {
      call: {
        cookie: cookieFrom(signed),
        'x-csrf-token': (signed.body as { csrfToken: string }).csrfToken,
        host: 'localhost',
        'x-lytro-shop': who.slug,
      },
      roleId: role.id,
      staffId: (hired.body as StaffBody).id,
    };
  }

  it('allows what the role grants and refuses the rest with the permission named', async () => {
    const who = await owner();
    await moveToPlan(who.slug, 'Starter');
    const viewer = await viewerSession(who, ['staff:read']);

    expect((await get('/staff', viewer.call)).status).toBe(200);
    expect((await get('/roles', viewer.call)).status).toBe(200);

    const denied = await post(
      '/staff',
      { phone: texts.freshPhone(), password: STAFF_PASSWORD },
      viewer.call,
    );
    expect(denied.status).toBe(403);
    expect(errorOf(denied)).toMatchObject({
      code: 'forbidden',
      details: { permission: 'staff:manage' },
    });
    const deniedRole = await post('/roles', { name: 'Nope', permissions: [] }, viewer.call);
    expect(deniedRole.status).toBe(403);
  });

  it('applies a change to the role on the next request, without a new sign-in', async () => {
    const who = await owner();
    await moveToPlan(who.slug, 'Starter');
    const viewer = await viewerSession(who, ['staff:read']);
    expect((await get('/staff', viewer.call)).status).toBe(200);

    const edited = await patchJson(
      port,
      `/roles/${viewer.roleId}`,
      { permissions: [] },
      shopCall(who),
    );
    expect(edited.status).toBe(200);

    const after = await get('/staff', viewer.call);
    expect(after.status).toBe(403);
    expect(errorOf(after)).toMatchObject({ details: { permission: 'staff:read' } });
  });

  it("ends a deactivated staff member's session at once", async () => {
    const who = await owner();
    await moveToPlan(who.slug, 'Starter');
    const viewer = await viewerSession(who, ['staff:read']);
    expect((await setActive(who, viewer.staffId, false)).status).toBe(200);
    const response = await get('/staff', viewer.call);
    expect(response.status).toBe(401);
  });
});

describeIfDatabase('staff passwords (STF-13, AUTH-19, AUTH-20)', () => {
  it('ends the old sessions on reset, and holds the staff member to a new password before the dashboard', async () => {
    const who = await owner();
    await moveToPlan(who.slug, 'Starter');
    const phone = texts.freshPhone();
    const hired = await addStaffWithPassword(who, phone, STAFF_PASSWORD);
    const staffId = (hired.body as StaffBody).id;
    const before = await staffSignIn(phone, STAFF_PASSWORD);
    const oldCall = {
      cookie: cookieFrom(before),
      'x-csrf-token': (before.body as { csrfToken: string }).csrfToken,
      host: 'localhost',
      'x-lytro-shop': who.slug,
    };

    const reset = await post(
      `/staff/${staffId}/password`,
      { newPassword: 'reset-pass-1357' },
      shopCall(who),
    );
    expect(reset.status).toBe(200);
    expect((await get('/staff', oldCall)).status).toBe(401);
    expect((await staffSignIn(phone, STAFF_PASSWORD)).status).toBe(401);

    const again = await staffSignIn(phone, 'reset-pass-1357');
    expect(again.status).toBe(200);
    expect(again.body).toMatchObject({ next: 'set-password' });
    const pending = {
      cookie: cookieFrom(again),
      'x-csrf-token': (again.body as { csrfToken: string }).csrfToken,
      host: 'localhost',
      'x-lytro-shop': who.slug,
    };
    const blocked = await get('/staff', pending);
    expect(blocked.status).toBe(403);
    expect(errorOf(blocked)).toMatchObject({ details: { next: 'set-password' } });

    const chosen = await post('/auth/staff/password', { newPassword: 'chosen-pass-2468' }, pending);
    expect(chosen.status).toBe(200);
    // The block is gone: the next answer is the permission check, since this member holds no role yet.
    const after = await get('/staff', pending);
    expect(after.status).toBe(403);
    expect(errorOf(after)).toMatchObject({ details: { permission: 'staff:read' } });
  });

  it('needs the current password for a normal change, and refuses a wrong one', async () => {
    const who = await owner();
    await moveToPlan(who.slug, 'Starter');
    const phone = texts.freshPhone();
    expect((await addStaffWithPassword(who, phone, STAFF_PASSWORD)).status).toBe(201);
    const signed = await staffReady(phone, STAFF_PASSWORD);
    const call = {
      cookie: cookieFrom(signed),
      'x-csrf-token': (signed.body as { csrfToken: string }).csrfToken,
      host: 'localhost',
      'x-lytro-shop': who.slug,
    };

    const missing = await post('/auth/staff/password', { newPassword: 'another-pass-1' }, call);
    expect(missing.status).toBe(400);
    expect(errorOf(missing)).toMatchObject({
      details: { fields: [{ field: 'currentPassword' }] },
    });

    const wrong = await post(
      '/auth/staff/password',
      { currentPassword: 'not-it-12345', newPassword: 'another-pass-1' },
      call,
    );
    expect(wrong.status).toBe(400);

    const right = await post(
      '/auth/staff/password',
      { currentPassword: STAFF_PASSWORD, newPassword: 'another-pass-1' },
      call,
    );
    expect(right.status).toBe(200);
    expect((await staffSignIn(phone, 'another-pass-1')).status).toBe(200);

    // AUD-01/AUD-02: a staff member's own password change is itself auditable, with a real source IP -- this
    // write used to be dead code (unreachable after an early `return`), so this also guards against that bug.
    const entries = await admin.query<{ ip: string | null }>(
      `SELECT ip FROM tenant.activity_log
       WHERE tenant_id = (SELECT id FROM control.tenants WHERE slug = $1) AND action = 'password_changed'
       ORDER BY created_at DESC LIMIT 1`,
      [who.slug],
    );
    expect(entries.rowCount).toBe(1);
    expect(entries.rows[0]?.ip).toBeTruthy();
  });

  it('lets only a holder of staff:manage reset a password', async () => {
    const who = await owner();
    await moveToPlan(who.slug, 'Starter');
    const role = (await createRole(who, `Reader ${randomUUID().slice(0, 6)}`, ['staff:read']))
      .body as { id: string };
    const readerPhone = texts.freshPhone();
    expect(
      (
        await post(
          '/staff',
          { phone: readerPhone, password: STAFF_PASSWORD, roleIds: [role.id] },
          shopCall(who),
        )
      ).status,
    ).toBe(201);
    const reader = await staffReady(readerPhone, STAFF_PASSWORD);
    const readerCall = {
      cookie: cookieFrom(reader),
      'x-csrf-token': (reader.body as { csrfToken: string }).csrfToken,
      host: 'localhost',
      'x-lytro-shop': who.slug,
    };
    const target = (await addStaffWithPassword(who, texts.freshPhone(), STAFF_PASSWORD))
      .body as StaffBody;
    const denied = await post(
      `/staff/${target.id}/password`,
      { newPassword: 'nope-pass-1234' },
      readerCall,
    );
    expect(denied.status).toBe(403);
    expect(errorOf(denied)).toMatchObject({ details: { permission: 'staff:manage' } });
  });
});

describeIfDatabase('staff passwords of another shop (TEN-03)', () => {
  it('answers not_found when another shop resets a staff password', async () => {
    const ours = await owner();
    const theirs = await owner();
    await moveToPlan(ours.slug, 'Starter');
    const created = await addStaffWithPassword(ours, texts.freshPhone(), STAFF_PASSWORD);
    const response = await post(
      `/staff/${(created.body as StaffBody).id}/password`,
      { newPassword: 'taken-pass-1234' },
      shopCall(theirs),
    );
    expect(response.status).toBe(404);
  });
});
