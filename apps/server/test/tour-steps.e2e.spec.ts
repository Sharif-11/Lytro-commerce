import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app/app.module';
import { SMS_PROVIDER } from '../src/modules/shared/messaging/tokens';
import { TOUR_MARKS_PER_MINUTE } from '../src/modules/tour-steps/services/tour-step-log';
import { listenOn } from './support/bootstrap';
import { prepareTestDatabase } from './support/database';
import { postJson } from './support/http';
import { openShop, staffWith, type ShopClient } from './support/shop-client';
import { SmsCapture } from './support/sms-capture';

// ONBOARDING-FLOW-DESIGN §7.11 (the owner, 2026-12-07): the new shop's tour records which steps its owner reached and
// what they chose -- once each, in the shop's own rows, never for staff or a Lytro setup session, never past a minute's
// worth, and never in another shop (SEC-02). Runs only when DATABASE_TEST_ADMIN_URL is set.
const ADMIN_URL = process.env['DATABASE_TEST_ADMIN_URL'];
const DB_NAME = 'lytronix_tour_steps_test';
const describeIfDatabase = ADMIN_URL ? describe : describe.skip;

let app: INestApplication;
let port: number;
let admin: pg.Client;
const texts = new SmsCapture();

beforeAll(async () => {
  if (!ADMIN_URL) return;
  const urls = await prepareTestDatabase(ADMIN_URL, DB_NAME);
  process.env['DATABASE_URL'] = urls.appDbUrl;
  process.env['OTP_SECRET'] = 'tour-steps-e2e-otp-secret-0123456789abcdef';
  admin = new pg.Client({ connectionString: urls.adminDbUrl });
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

async function rowsOf(
  shop: ShopClient,
): Promise<{ step: string; choice: string; owner: boolean }[]> {
  const rows = await admin.query<{ step: string; choice: string; owner: boolean }>(
    `SELECT s.step, s.choice, u.is_owner AS owner FROM tenant.tour_steps s
     JOIN tenant.users u ON u.tenant_id = s.tenant_id AND u.id = s.user_id
     WHERE s.tenant_id = $1 ORDER BY s.step, s.choice`,
    [shop.tenantId],
  );
  return rows.rows;
}

describeIfDatabase("the tour's steps (§7.11)", () => {
  it("records the owner's step once, however often it is told", async () => {
    const shop = await openShop(port, texts, 'tour');
    for (let i = 0; i < 3; i += 1) {
      const marked = await shop.post('/tour/steps', { step: 'logo', choice: 'shown' });
      expect(marked.status, JSON.stringify(marked.body)).toBe(200);
      expect(marked.body).toEqual({ ok: true });
    }
    expect((await shop.post('/tour/steps', { step: 'logo', choice: 'later' })).status).toBe(200);
    expect(await rowsOf(shop)).toEqual([
      { step: 'logo', choice: 'later', owner: true },
      { step: 'logo', choice: 'shown', owner: true },
    ]);
  });

  it("refuses a step that isn't one, or a choice another step makes", async () => {
    const shop = await openShop(port, texts, 'tour-bad');
    expect((await shop.post('/tour/steps', { step: 'nowhere', choice: 'shown' })).status).toBe(400);
    expect((await shop.post('/tour/steps', { step: 'logo', choice: 'hello' })).status).toBe(400);
    expect((await shop.post('/tour/steps', { step: 'logo', choice: 'x'.repeat(200) })).status).toBe(
      400,
    );
    expect(await rowsOf(shop)).toEqual([]);
  });

  it("never lands in another shop: another shop's slug answers 404 (SEC-02)", async () => {
    const mine = await openShop(port, texts, 'tour-mine');
    const theirs = await openShop(port, texts, 'tour-theirs');
    const crossed = await postJson(
      port,
      '/tour/steps',
      { step: 'shop', choice: 'shown' },
      mine.headers({ 'x-lytro-shop': theirs.slug }),
    );
    expect(crossed.status).toBe(404);
    expect(await rowsOf(theirs)).toEqual([]);
    expect(await rowsOf(mine)).toEqual([]);
  });

  it("takes a staff member's mark and records nothing: the tour is the owner's", async () => {
    const shop = await openShop(port, texts, 'tour-staff');
    const staff = await staffWith(port, texts, admin, shop, ['products:read']);
    const marked = await postJson(port, '/tour/steps', { step: 'support', choice: 'hello' }, staff);
    expect(marked.status, JSON.stringify(marked.body)).toBe(200);
    expect(await rowsOf(shop)).toEqual([]);
  });

  it('records nothing from a Lytro setup session (CS-4)', async () => {
    const shop = await openShop(port, texts, 'tour-setup');
    const operator = await admin.query<{ id: string }>(
      `INSERT INTO control.operator_accounts (email, password_hash) VALUES ($1, 'x') RETURNING id`,
      [`setup-${randomUUID().slice(0, 8)}@lytro.app`],
    );
    const sessionCookie = shop.headers()['cookie'] ?? '';
    const token = sessionCookie.slice(sessionCookie.indexOf('=') + 1);
    await admin.query(
      `UPDATE control.sessions SET setup_operator_id = $1
       WHERE id = (SELECT id FROM control.sessions WHERE tenant_id = $2 ORDER BY created_at DESC LIMIT 1)`,
      [operator.rows[0]?.id, shop.tenantId],
    );
    const marked = await postJson(
      port,
      '/tour/steps',
      { step: 'install', choice: 'offer' },
      shop.headers({ cookie: `lytronix_setup=${token}` }),
    );
    expect(marked.status, JSON.stringify(marked.body)).toBe(200);
    expect(await rowsOf(shop)).toEqual([]);
  });

  it("drops marks past a minute's worth, quietly", async () => {
    const shop = await openShop(port, texts, 'tour-many');
    for (let i = 0; i < TOUR_MARKS_PER_MINUTE; i += 1) {
      await shop.post('/tour/steps', { step: 'done', choice: 'shown' });
    }
    const past = await shop.post('/tour/steps', { step: 'first_landing', choice: 'reached' });
    expect(past.status).toBe(200);
    expect(await rowsOf(shop)).toEqual([{ step: 'done', choice: 'shown', owner: true }]);
  });
});
