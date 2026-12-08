import 'dotenv/config';
import { randomBytes, randomUUID } from 'node:crypto';
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import pg from 'pg';
import webpush from 'web-push';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  NotificationKind,
  OrderSource,
  PaymentMethod,
  Permission,
  PlatformSettingKey,
} from '@lytronix/validators';
import { AppModule } from '../src/app/app.module';
import {
  BellOrderNotifier,
  BellPaymentNotifier,
} from '../src/modules/notifications/notifiers/bell-notifiers';
import type { PhonePushProvider } from '../src/modules/notifications/ports/phone-push-provider';
import type {
  PushMessage,
  PushOptions,
  PushOutcome,
  PushProvider,
  PushTarget,
} from '../src/modules/notifications/ports/push-provider';
import type { NotificationPushJob } from '../src/modules/notifications/services/notifications';
import { PushSender } from '../src/modules/notifications/services/push-sender';
import { PHONE_PUSH_PROVIDER, PUSH_PROVIDER } from '../src/modules/notifications/tokens';
import { PlatformSettingsService } from '../src/modules/platform-settings/services/platform-settings.service';
import { MAIL_PROVIDER } from '../src/modules/shared/mail/tokens';
import { SMS_PROVIDER } from '../src/modules/shared/messaging/tokens';
import { listenOn } from './support/bootstrap';
import { prepareTestDatabase } from './support/database';
import { getJson, postJson, sendExact, type HttpResult } from './support/http';
import { MailCapture } from './support/mail-capture';
import { errorOf, fieldsOf, openShop, staffWith, type ShopClient } from './support/shop-client';
import { SmsCapture } from './support/sms-capture';

// SELLER-APP-PLAN SA-8, SA-16, SA-31 (Slice SA.1): the seller app's push over real HTTP and the real database. A phone
// gives the token Firebase made for it through the browsers' own subscribe route; it is held by the session that sent
// it, so it hears every notice its person hears, goes when that session ends, and moves when someone else signs in on
// the phone. Firebase is the one thing faked. Runs only when DATABASE_TEST_ADMIN_URL is set.
const ADMIN_URL = process.env['DATABASE_TEST_ADMIN_URL'];
const DB_NAME = 'lytronix_phone_push_test';
const describeIfDatabase = ADMIN_URL ? describe : describe.skip;

/** A token as Firebase writes one: about 160 letters, digits, `-`, `_` and a `:`. */
function phoneToken(): string {
  return `${randomBytes(11).toString('base64url')}:APA91b${randomBytes(100).toString('base64url')}`;
}

/** Firebase, as the spec plays it: keeps each push, and answers what it's told to for a token. */
class PhoneCapture implements PhonePushProvider {
  /** False plays a server with no Firebase key. */
  enabled = true;
  readonly sent: { token: string; message: PushMessage; options: PushOptions }[] = [];
  readonly answerFor = new Map<string, PushOutcome>();

  send(token: string, message: PushMessage, options: PushOptions): Promise<PushOutcome> {
    this.sent.push({ token, message, options });
    return Promise.resolve(this.answerFor.get(token) ?? 'sent');
  }

  to(token: string): { message: PushMessage; options: PushOptions }[] {
    return this.sent.filter((each) => each.token === token);
  }
}

/** The browsers' push service: nothing here subscribes a browser, so it only keeps what it's given. */
class BrowserCapture implements PushProvider {
  readonly publicKey = webpush.generateVAPIDKeys().publicKey;
  readonly sent: PushTarget[] = [];

  send(target: PushTarget): Promise<PushOutcome> {
    this.sent.push(target);
    return Promise.resolve('sent');
  }
}

let app: INestApplication;
let port: number;
let admin: pg.Client;
const texts = new SmsCapture();
const mail = new MailCapture();
const phones = new PhoneCapture();
const browsers = new BrowserCapture();

describeIfDatabase('the seller app on a phone, over the real stack (SA-8)', () => {
  let shop: ShopClient;
  const pushed = new Set<string>();

  beforeAll(async () => {
    if (!ADMIN_URL) return;
    const urls = await prepareTestDatabase(ADMIN_URL, DB_NAME);
    process.env['DATABASE_URL'] = urls.appDbUrl;
    process.env['OTP_SECRET'] = 'phone-push-e2e-otp-secret-0123456789abcd';
    process.env['PLATFORM_DOMAIN'] = 'localhost';
    admin = new pg.Client({ connectionString: urls.adminDbUrl });
    await admin.connect();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SMS_PROVIDER)
      .useValue(texts.provider)
      .overrideProvider(MAIL_PROVIDER)
      .useValue(mail.provider)
      .overrideProvider(PUSH_PROVIDER)
      .useValue(browsers)
      .overrideProvider(PHONE_PUSH_PROVIDER)
      .useValue(phones)
      .compile();
    ({ app, port } = await listenOn(moduleRef));
    shop = await openShop(port, texts, 'phone');
  });

  afterAll(async () => {
    if (!ADMIN_URL) return;
    await app.close();
    await admin.end();
  });

  /** Sends every push queued for the shop that this spec hasn't sent yet, as the worker would. */
  async function sendPushes(tenantId: string): Promise<void> {
    const { rows } = await admin.query<{ job: string; payload: NotificationPushJob }>(
      `SELECT id::text AS job, payload FROM control.job_outbox
       WHERE queue_name = 'notification_push' AND payload->>'tenantId' = $1 ORDER BY id`,
      [tenantId],
    );
    for (const row of rows) {
      if (pushed.has(row.job)) continue;
      pushed.add(row.job);
      await app.get(PushSender).send(row.payload);
    }
  }

  /** A shopper's order in the shop, told as the public order route tells it. */
  async function orderPlaced(
    tenantId: string,
    orderNumber: string,
    photo: string | null = null,
  ): Promise<void> {
    await app.get(BellOrderNotifier).orderPlaced({
      tenantId,
      orderId: randomUUID(),
      orderNumber,
      source: OrderSource.Storefront,
      customerName: 'Rahima',
      grandTotal: '1250.00',
      photo,
    });
    await sendPushes(tenantId);
  }

  async function tokenRow(
    token: string,
  ): Promise<{ session_id: string; app_version: string | null; failures: number } | undefined> {
    const { rows } = await admin.query<{
      session_id: string;
      app_version: string | null;
      failures: number;
    }>('SELECT session_id, app_version, failures FROM control.phone_push_tokens WHERE token = $1', [
      token,
    ]);
    return rows[0];
  }

  function remove(headers: Record<string, string>, body: unknown): Promise<HttpResult> {
    return sendExact(port, 'DELETE', '/api/v1/push/subscriptions', body, headers);
  }

  it('takes a phone through the subscribe route, held by the session that sent it, with the app version', async () => {
    const token = phoneToken();
    const taken = await shop.post('/push/subscriptions', {
      kind: 'fcm',
      token,
      appVersion: '1.0.2',
    });
    expect(taken.status).toBe(200);
    expect(taken.body).toEqual({ subscribed: true });
    const row = await tokenRow(token);
    expect(row?.app_version).toBe('1.0.2');
    const { rows } = await admin.query<{ subscriber_id: string; revoked_at: Date | null }>(
      'SELECT subscriber_id, revoked_at FROM control.sessions WHERE id = $1',
      [row?.session_id],
    );
    expect(rows[0]?.revoked_at).toBeNull();
    expect((await shop.post('/push/subscriptions/check', { token })).body).toEqual({
      subscribed: true,
    });
    // Sending it again changes nothing but the version.
    await shop.post('/push/subscriptions', { kind: 'fcm', token, appVersion: '1.0.3' });
    expect((await tokenRow(token))?.app_version).toBe('1.0.3');
    expect(
      (await admin.query('SELECT 1 FROM control.phone_push_tokens WHERE token = $1', [token]))
        .rowCount,
    ).toBe(1);
  });

  it("names each mistake in a phone's body field by field, and a browser's as before", async () => {
    const short = await shop.post('/push/subscriptions', { kind: 'fcm', token: 'abc' });
    expect(short.status).toBe(400);
    expect(fieldsOf(short)).toHaveProperty('token');
    const oddVersion = await shop.post('/push/subscriptions', {
      kind: 'fcm',
      token: phoneToken(),
      appVersion: 'one',
    });
    expect(fieldsOf(oddVersion)).toHaveProperty('appVersion');
    const wrongKind = await shop.post('/push/subscriptions', { kind: 'apns', token: phoneToken() });
    expect(fieldsOf(wrongKind)).toHaveProperty('kind');
    const extra = await shop.post('/push/subscriptions', {
      kind: 'fcm',
      token: phoneToken(),
      endpoint: 'https://fcm.googleapis.com/fcm/send/x',
    });
    expect(fieldsOf(extra)).toHaveProperty('endpoint');
    // A browser's subscription is checked as its own shape, as before.
    const browser = await shop.post('/push/subscriptions', {
      endpoint: 'https://example.com/push/abc',
      keys: { p256dh: 'a'.repeat(20), auth: 'b'.repeat(20) },
    });
    expect(browser.status).toBe(400);
    expect(Object.keys(fieldsOf(browser))).toEqual(['endpoint']);
  });

  it("pushes a shopper's order to the phone, with the photo of what was ordered and its kind (SA-31)", async () => {
    const token = phoneToken();
    await shop.post('/push/subscriptions', { kind: 'fcm', token });
    const photo = 'https://media.lytro.app/t/1/p.thumb.webp';
    await orderPlaced(shop.tenantId, '261201-0001', photo);
    const got = phones.to(token);
    expect(got).toHaveLength(1);
    expect(got[0]?.message).toMatchObject({
      title: 'নতুন অর্ডার 261201-0001',
      image: photo,
      kind: NotificationKind.OrderPlaced,
    });
    expect(got[0]?.message.url).toMatch(new RegExp(`^/${shop.slug}/orders/[0-9a-f-]{36}$`));
    expect(got[0]?.options).toMatchObject({ urgency: 'high', ttlSeconds: 86400 });
    // SELLER-APP-DESIGN §4: the icon's count -- this order's notice is unread.
    expect(got[0]?.options.unread).toBeGreaterThanOrEqual(1);
    // The bell's row keeps the photo its push showed.
    const { rows } = await admin.query<{ image_url: string | null }>(
      `SELECT image_url FROM tenant.notifications WHERE tenant_id = $1 AND kind = 'order_placed'
       ORDER BY created_at DESC LIMIT 1`,
      [shop.tenantId],
    );
    expect(rows[0]?.image_url).toBe(photo);
    // An order with no photo goes without one.
    await orderPlaced(shop.tenantId, '261201-0002');
    expect(phones.to(token)[1]?.message.image).toBeNull();
    // The test push reaches the phone too.
    expect((await shop.post('/push/test', {})).status).toBe(200);
    expect(phones.to(token).at(-1)?.message.tag).toBe('test');
  });

  it("reaches a staff member's phone through their own account, for the notices their role hears", async () => {
    const ordersStaff = await staffWith(port, texts, admin, shop, [Permission.OrdersRead]);
    const ordersPhone = phoneToken();
    const taken = await postJson(
      port,
      '/push/subscriptions',
      { kind: 'fcm', token: ordersPhone },
      ordersStaff,
    );
    expect(taken.status, JSON.stringify(taken.body)).toBe(200);
    await orderPlaced(shop.tenantId, '261201-0003');
    expect(phones.to(ordersPhone).map((each) => each.message.title)).toEqual([
      'নতুন অর্ডার 261201-0003',
    ]);
    // A payment to verify is not theirs to hear.
    const before = phones.to(ordersPhone).length;
    await app.get(BellPaymentNotifier).paymentToVerify({
      tenantId: shop.tenantId,
      sessionId: randomUUID(),
      orderNumber: '261201-0003',
      method: PaymentMethod.Bkash,
      amount: '500.00',
      transactionId: 'TX261201',
    });
    await sendPushes(shop.tenantId);
    expect(phones.to(ordersPhone)).toHaveLength(before);
  });

  it('moves a phone to whoever signs in on it next, and never pushes the first one to it again', async () => {
    const other = await openShop(port, texts, 'phone2');
    const token = phoneToken();
    await shop.post('/push/subscriptions', { kind: 'fcm', token });
    await other.post('/push/subscriptions', { kind: 'fcm', token });
    expect((await shop.post('/push/subscriptions/check', { token })).body).toEqual({
      subscribed: false,
    });
    expect((await other.post('/push/subscriptions/check', { token })).body).toEqual({
      subscribed: true,
    });
    await orderPlaced(shop.tenantId, '261201-0004');
    expect(phones.to(token)).toHaveLength(0);
    await orderPlaced(other.tenantId, '261201-0005');
    expect(phones.to(token).map((each) => each.message.title)).toEqual(['নতুন অর্ডার 261201-0005']);
    // The first one can't switch it off for the one who has it now.
    expect((await remove(shop.headers(), { token })).body).toEqual({ subscribed: false });
    expect(await tokenRow(token)).toBeDefined();
  });

  it('stops a phone when its alerts are switched off, and forgets one Firebase says is gone', async () => {
    const off = phoneToken();
    await shop.post('/push/subscriptions', { kind: 'fcm', token: off });
    const removed = await remove(shop.headers(), { token: off });
    expect(removed.status).toBe(200);
    expect(removed.body).toEqual({ subscribed: false });
    expect(await tokenRow(off)).toBeUndefined();

    const gone = phoneToken();
    await shop.post('/push/subscriptions', { kind: 'fcm', token: gone });
    const refused = phoneToken();
    await shop.post('/push/subscriptions', { kind: 'fcm', token: refused });
    phones.answerFor.set(gone, 'gone');
    phones.answerFor.set(refused, 'refused');
    try {
      await orderPlaced(shop.tenantId, '261201-0006');
    } finally {
      phones.answerFor.clear();
    }
    expect(await tokenRow(gone)).toBeUndefined();
    expect((await tokenRow(refused))?.failures).toBe(1);
    // A push it takes starts its count over.
    await orderPlaced(shop.tenantId, '261201-0007');
    expect((await tokenRow(refused))?.failures).toBe(0);
  });

  it('forgets the phone when its session signs out, and pushes nothing to a session ended any other way', async () => {
    const signedIn = await openShop(port, texts, 'phone3');
    const token = phoneToken();
    await signedIn.post('/push/subscriptions', { kind: 'fcm', token });
    expect(await tokenRow(token)).toBeDefined();
    expect((await signedIn.post('/auth/signout', {})).status).toBe(200);
    expect(await tokenRow(token)).toBeUndefined();

    // A session ended outside the sign-out route (an operator's "sign out everywhere", a password changed elsewhere)
    // is never pushed to, even before its row is cleared.
    const another = await openShop(port, texts, 'phone4');
    const kept = phoneToken();
    await another.post('/push/subscriptions', { kind: 'fcm', token: kept });
    const row = await tokenRow(kept);
    await admin.query('UPDATE control.sessions SET revoked_at = now() WHERE id = $1', [
      row?.session_id,
    ]);
    await orderPlaced(another.tenantId, '261201-0008');
    expect(phones.to(kept)).toHaveLength(0);
  });

  it('keeps a phone while push is off for want of a Firebase key, and sends nothing to it', async () => {
    const token = phoneToken();
    await shop.post('/push/subscriptions', { kind: 'fcm', token });
    phones.enabled = false;
    try {
      await orderPlaced(shop.tenantId, '261201-0009');
    } finally {
      phones.enabled = true;
    }
    expect(phones.to(token)).toHaveLength(0);
    expect(await tokenRow(token)).toBeDefined();
  });

  it('refuses a phone from a Lytro setup session, which is never the seller (CS-4)', async () => {
    const setup = await openShop(port, texts, 'phone5');
    const operator = await admin.query<{ id: string }>(
      `INSERT INTO control.operator_accounts (email, password_hash) VALUES ($1, 'x') RETURNING id`,
      [`setup-${randomUUID().slice(0, 8)}@lytro.app`],
    );
    // Its session acts as a Lytro setup session from here on, read from the setup cookie as the console's would be.
    const sessionCookie = setup.headers()['cookie'] ?? '';
    const token = sessionCookie.slice(sessionCookie.indexOf('=') + 1);
    await admin.query(
      `UPDATE control.sessions SET setup_operator_id = $1
       WHERE id = (SELECT id FROM control.sessions WHERE tenant_id = $2 ORDER BY created_at DESC LIMIT 1)`,
      [operator.rows[0]?.id, setup.tenantId],
    );
    const refused = await postJson(
      port,
      '/push/subscriptions',
      { kind: 'fcm', token: phoneToken() },
      setup.headers({ cookie: `lytronix_setup=${token}` }),
    );
    expect(refused.status, JSON.stringify(refused.body)).toBe(403);
    expect(errorOf(refused).code).toBe('forbidden');
  });

  it('names the oldest seller app version served on GET /me, the operator raising it (SA-16)', async () => {
    const me = await getJson(port, '/me', shop.headers());
    expect((me.body as { sellerApp: unknown }).sellerApp).toEqual({ minVersion: '1.0.0' });
    const settings = app.get(PlatformSettingsService);
    await settings.set(PlatformSettingKey.SellerAppMinVersion, '1.2.0', randomUUID());
    try {
      const raised = await getJson(port, '/me', shop.headers());
      expect((raised.body as { sellerApp: unknown }).sellerApp).toEqual({ minVersion: '1.2.0' });
      await expect(
        settings.set(PlatformSettingKey.SellerAppMinVersion, 'latest', randomUUID()),
      ).rejects.toThrow();
    } finally {
      await settings.set(PlatformSettingKey.SellerAppMinVersion, '1.0.0', randomUUID());
    }
  });
});
