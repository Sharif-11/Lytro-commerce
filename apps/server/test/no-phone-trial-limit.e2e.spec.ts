import 'dotenv/config';
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OauthProvider } from '@lytronix/validators';
import { AppModule } from '../src/app/app.module';
import type { OauthProfile, OauthProviderPort } from '../src/modules/identity/ports/oauth-provider';
import {
  FACEBOOK_PROVIDER,
  GOOGLE_PROVIDER,
  OAUTH_PROVIDERS,
} from '../src/modules/identity/tokens';
import { SMS_PROVIDER } from '../src/modules/shared/messaging/tokens';
import { listenOn } from './support/bootstrap';
import { prepareTestDatabase } from './support/database';
import { cookieFrom, getJson, postJson, type HttpResult } from './support/http';
import { SmsCapture } from './support/sms-capture';

// AUTH-09 as amended 2026-12-03 (TENANT-DASHBOARD-DESIGN §7.35): an owner who signed up with Google, Facebook or email
// opens a shop with no phone, so the free-trial limit counts them by the account's sign-up identity, and the limit per
// internet connection still stops new Google accounts from the same connection. Every call here shares one loopback
// address, so the address cap is raised to two, as trial-limit.e2e does. Runs only when DATABASE_TEST_ADMIN_URL is set.
const ADMIN_URL = process.env['DATABASE_TEST_ADMIN_URL'];
const DB_NAME = 'lytronix_no_phone_trial_test';
const IP_CAP = 2;
const IDENTITY_CAP = 1;
const describeIfDatabase = ADMIN_URL ? describe : describe.skip;

class FakeGoogle implements OauthProviderPort {
  readonly provider = OauthProvider.Google;

  authorizeUrl(input: { state: string }): string {
    return `https://fake.example/google?state=${input.state}`;
  }

  exchange(input: { code: string }): Promise<OauthProfile> {
    return Promise.resolve({
      accountId: `google-${input.code}`,
      email: `${input.code}@example.com`,
      emailVerified: true,
    });
  }
}

let app: INestApplication;
let port: number;
let admin: pg.Client;
const texts = new SmsCapture();

interface Session {
  cookie: string;
  csrfToken: string;
}

function errorOf(result: HttpResult): unknown {
  return (result.body as { error?: unknown }).error;
}

/** A fresh Google account signed in, with no phone and no shop. */
async function signUpWithGoogle(account: string): Promise<Session> {
  const started = await getJson(port, '/auth/oauth/google/start');
  const state = new URL((started.body as { url: string }).url).searchParams.get('state') ?? '';
  const signed = await getJson(
    port,
    `/auth/oauth/google/callback?code=${encodeURIComponent(account)}&state=${state}`,
  );
  expect(signed.body).toMatchObject({ next: 'create-shop' });
  return {
    cookie: cookieFrom(signed),
    csrfToken: (signed.body as { csrfToken: string }).csrfToken,
  };
}

function createShop(session: Session, shopName: string): Promise<HttpResult> {
  return postJson(
    port,
    '/shops',
    { ownerName: 'Owner', shopName, address: `shop-${randomUUID().slice(0, 8)}` },
    { host: 'localhost', cookie: session.cookie, 'x-csrf-token': session.csrfToken },
  );
}

async function googleIdentityOf(account: string): Promise<string> {
  const row = await admin.query<{ id: string }>(
    "SELECT id FROM control.subscriber_identities WHERE kind = 'google' AND value = $1",
    [`google-${account}`],
  );
  const id = row.rows[0]?.id;
  if (!id) throw new Error(`no Google identity for ${account}`);
  return id;
}

beforeAll(async () => {
  if (!ADMIN_URL) return;
  const { adminDbUrl, appDbUrl } = await prepareTestDatabase(ADMIN_URL, DB_NAME);
  process.env['DATABASE_URL'] = appDbUrl;
  process.env['OTP_SECRET'] = 'no-phone-trial-e2e-otp-secret-0123456789abc';
  process.env['PLATFORM_DOMAIN'] = 'localhost';
  process.env['TRIAL_LIMIT_PER_IP'] = String(IP_CAP);
  process.env['TRIAL_LIMIT_PER_IDENTITY'] = String(IDENTITY_CAP);

  admin = new pg.Client({ connectionString: adminDbUrl });
  await admin.connect();

  const google = new FakeGoogle();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(GOOGLE_PROVIDER)
    .useValue(google)
    .overrideProvider(FACEBOOK_PROVIDER)
    .useValue(google)
    .overrideProvider(OAUTH_PROVIDERS)
    .useValue([google])
    .overrideProvider(SMS_PROVIDER)
    .useValue(texts.provider)
    .compile();
  ({ app, port } = await listenOn(moduleRef));
});

afterAll(async () => {
  if (!ADMIN_URL) return;
  await app.close();
  await admin.end();
  delete process.env['TRIAL_LIMIT_PER_IP'];
  delete process.env['TRIAL_LIMIT_PER_IDENTITY'];
});

describeIfDatabase(
  'the free-trial limit for owners with no phone (AUTH-09 as amended 2026-12-03)',
  () => {
    it('counts a no-phone owner by their Google account, and the connection still stops new accounts', async () => {
      // Per identity: a Google account that already had a trial (a row from another address, as a deleted shop leaves).
      const seeded = await signUpWithGoogle('seeded-owner');
      await admin.query('INSERT INTO control.trial_creations (identity_id, ip) VALUES ($1, $2)', [
        await googleIdentityOf('seeded-owner'),
        '203.0.113.9',
      ]);
      const blockedByIdentity = await createShop(seeded, 'Blocked By Google Account');
      expect(blockedByIdentity.status).toBe(429);
      expect(errorOf(blockedByIdentity)).toMatchObject({ code: 'rate_limited' });

      // Two fresh Google accounts, each its own first trial, take the connection's two places.
      const first = await signUpWithGoogle('first-owner');
      expect((await createShop(first, 'No Phone One')).status).toBe(201);
      const second = await signUpWithGoogle('second-owner');
      expect((await createShop(second, 'No Phone Two')).status).toBe(201);

      // Each trial is recorded against its Google account, never a phone.
      const recorded = await admin.query<{ kind: string }>(
        `SELECT identity.kind::text AS kind FROM control.trial_creations trial
       JOIN control.subscriber_identities identity ON identity.id = trial.identity_id
       WHERE identity.value IN ('google-first-owner', 'google-second-owner')`,
      );
      expect(recorded.rows.map((row) => row.kind)).toEqual(['google', 'google']);

      // A third new Google account from the same connection is refused: the connection has had its two.
      const third = await signUpWithGoogle('third-owner');
      const blockedByConnection = await createShop(third, 'Blocked By Connection');
      expect(blockedByConnection.status).toBe(429);
      expect(errorOf(blockedByConnection)).toMatchObject({ code: 'rate_limited' });
    });
  },
);
