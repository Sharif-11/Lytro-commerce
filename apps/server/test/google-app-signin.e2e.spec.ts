import 'dotenv/config';
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OauthProvider, PUBLISHED_TERMS_VERSIONS } from '@lytronix/validators';
import { AppModule } from '../src/app/app.module';
import type { OauthProfile, OauthProviderPort } from '../src/modules/identity/ports/oauth-provider';
import { GoogleIdTokens } from '../src/modules/identity/services/google-id-tokens';
import { GOOGLE_ID_TOKENS, GOOGLE_PROVIDER, OAUTH_PROVIDERS } from '../src/modules/identity/tokens';
import { MAIL_PROVIDER } from '../src/modules/shared/mail/tokens';
import { SMS_PROVIDER } from '../src/modules/shared/messaging/tokens';
import { listenOn } from './support/bootstrap';
import { prepareTestDatabase } from './support/database';
import { TEST_GOOGLE_CLIENT_ID, TestGoogle } from './support/google-tokens';
import { cookieFrom, deleteJson, getJson, postJson, type HttpResult } from './support/http';
import { MailCapture } from './support/mail-capture';
import { SmsCapture } from './support/sms-capture';

// SELLER-APP-DESIGN §3.6 (O-01d): the seller app's Google sign-in, over real HTTP and the real database. Google is the
// tests' own (TestGoogle): its key signs the ID tokens and GoogleIdTokens checks them with it, as it checks Google's
// certificates in production. The web's redirect flow uses a fake provider, for adding Google to an account (AUTH-26).
// Runs only with DATABASE_TEST_ADMIN_URL.
const ADMIN_URL = process.env['DATABASE_TEST_ADMIN_URL'];
const DB_NAME = 'lytronix_google_app_test';
const describeIfDatabase = ADMIN_URL ? describe : describe.skip;

/** The web's Google redirect, faked: the code names the account (AUTH-26's adding, from the web's account page). */
class FakeWebGoogle implements OauthProviderPort {
  readonly provider = OauthProvider.Google;

  authorizeUrl(input: { state: string; codeChallenge: string; redirectUri: string }): string {
    return `https://fake.example/google?state=${input.state}`;
  }

  exchange(input: { code: string }): Promise<OauthProfile> {
    return Promise.resolve({ accountId: input.code, email: null, emailVerified: true });
  }
}

let app: INestApplication;
let port: number;
let admin: pg.Client;
const google = new TestGoogle();
const mail = new MailCapture();
const sms = new SmsCapture();
const PLATFORM = { host: 'localhost' };

const fresh = (): string => Math.random().toString(36).slice(2, 10);

async function nonce(): Promise<string> {
  const issued = await postJson(port, '/auth/google/nonce', {});
  expect(issued.status).toBe(200);
  return (issued.body as { nonce: string }).nonce;
}

function signIn(idToken: string): Promise<HttpResult> {
  return postJson(port, '/auth/google/id-token', { idToken });
}

/** A whole app sign-in: a nonce, Google's token for the account `sub` with it, the server's answer. */
async function appSignIn(sub: string, claims: Record<string, unknown> = {}): Promise<HttpResult> {
  return signIn(google.token({ sub, nonce: await nonce(), ...claims }));
}

function sessionOf(signed: HttpResult): Record<string, string> {
  return {
    ...PLATFORM,
    cookie: cookieFrom(signed),
    'x-csrf-token': (signed.body as { csrfToken: string }).csrfToken,
  };
}

async function kindsOf(headers: Record<string, string>): Promise<string[]> {
  const listed = await getJson(port, '/me/identities', headers);
  return (listed.body as { identities: { kind: string }[] }).identities.map((i) => i.kind).sort();
}

async function googleAccounts(sub: string): Promise<number> {
  const rows = await admin.query<{ n: number }>(
    "SELECT count(*)::int AS n FROM control.subscriber_identities WHERE kind = 'google' AND value = $1",
    [sub],
  );
  return rows.rows[0]?.n ?? 0;
}

beforeAll(async () => {
  if (!ADMIN_URL) return;
  const { adminDbUrl, appDbUrl } = await prepareTestDatabase(ADMIN_URL, DB_NAME);
  process.env['DATABASE_URL'] = appDbUrl;
  process.env['OTP_SECRET'] = 'google-app-e2e-otp-secret-0123456789abcdef';
  process.env['PLATFORM_DOMAIN'] = 'localhost';

  admin = new pg.Client({ connectionString: adminDbUrl });
  await admin.connect();

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(GOOGLE_PROVIDER)
    .useValue(new FakeWebGoogle())
    .overrideProvider(OAUTH_PROVIDERS)
    .useFactory({
      factory: (web: OauthProviderPort) => [web],
      inject: [GOOGLE_PROVIDER],
    })
    .overrideProvider(GOOGLE_ID_TOKENS)
    .useValue(new GoogleIdTokens(TEST_GOOGLE_CLIENT_ID, google))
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

describeIfDatabase("the seller app's Google sign-in (O-01d, AUTH-24)", () => {
  it('names the web client the app asks Google for', async () => {
    const response = await getJson(port, '/auth/providers');
    expect(response.body).toEqual({
      providers: ['google'],
      appGoogleClientId: TEST_GOOGLE_CLIENT_ID,
    });
  });

  it('signs a new Google account in with a good token: no password, no phone step, straight to Create shop', async () => {
    const sub = `g-${fresh()}`;
    const response = await appSignIn(sub);
    expect(response.status).toBe(200);
    // AUTH-28 as amended 2026-12-03: no phone step after a Google sign-up.
    expect(response.body).toMatchObject({ next: 'create-shop', tenantId: null, recovery: null });
    expect(response.headers['set-cookie']).toBeDefined();
    const account = await admin.query<{
      password_hash: string | null;
      terms_version: string | null;
    }>(
      `SELECT s.password_hash, s.terms_version FROM control.subscribers s
       JOIN control.subscriber_identities i ON i.subscriber_id = s.id
       WHERE i.kind = 'google' AND i.value = $1`,
      [sub],
    );
    expect(account.rows).toHaveLength(1);
    expect(account.rows[0]?.password_hash).toBeNull();
    // LEG-01: the app's ticked terms box, accepted as the web's Google sign-up accepts them.
    expect(account.rows[0]?.terms_version).toBe(
      PUBLISHED_TERMS_VERSIONS[PUBLISHED_TERMS_VERSIONS.length - 1],
    );
  });

  it('signs the same Google account back into the same subscriber', async () => {
    const sub = `g-${fresh()}`;
    expect((await appSignIn(sub)).status).toBe(200);
    expect((await appSignIn(sub)).status).toBe(200);
    expect(await googleAccounts(sub)).toBe(1);
  });

  it('refuses a token for another client (aud), and leaves its nonce unspent', async () => {
    const issued = await nonce();
    const wrong = await signIn(
      google.token({
        sub: `g-${fresh()}`,
        nonce: issued,
        aud: 'someone-else.apps.googleusercontent.com',
      }),
    );
    expect(wrong.status).toBe(401);
    expect(wrong.body).toMatchObject({ error: { code: 'unauthenticated' } });
    // A forged or misdirected token can't use up a seller's nonce.
    expect((await signIn(google.token({ sub: `g-${fresh()}`, nonce: issued }))).status).toBe(200);
  });

  it('refuses an expired token', async () => {
    const hoursAgo = new Date(Date.now() - 3 * 3600 * 1000);
    const response = await signIn(
      google.token({ sub: `g-${fresh()}`, nonce: await nonce() }, { now: hoursAgo }),
    );
    expect(response.status).toBe(401);
    expect(response.body).toMatchObject({ error: { code: 'unauthenticated' } });
  });

  it('refuses a reused nonce, and one it never issued', async () => {
    const issued = await nonce();
    const sub = `g-${fresh()}`;
    expect((await signIn(google.token({ sub, nonce: issued }))).status).toBe(200);
    // The same token again, or a new token with the spent nonce: a replay.
    const replayed = await signIn(google.token({ sub, nonce: issued }));
    expect(replayed.status).toBe(400);
    expect(replayed.body).toMatchObject({
      error: {
        code: 'validation_error',
        details: { fields: [{ field: 'idToken', problem: 'expired' }] },
      },
    });
    expect((await signIn(google.token({ sub, nonce: 'never-issued-nonce' }))).status).toBe(400);
  });

  it("refuses a web sign-in's state as a nonce, and an app nonce as a web state", async () => {
    const started = await getJson(port, '/auth/oauth/google/start');
    const state = new URL((started.body as { url: string }).url).searchParams.get('state') ?? '';
    expect((await signIn(google.token({ sub: `g-${fresh()}`, nonce: state }))).status).toBe(400);
    const issued = await nonce();
    const callback = await getJson(
      port,
      `/auth/oauth/google/callback?code=g-${fresh()}&state=${encodeURIComponent(issued)}`,
    );
    expect(callback.status).toBe(400);
  });

  it('refuses an email Google has not verified', async () => {
    const response = await appSignIn(`g-${fresh()}`, { email_verified: false });
    expect(response.status).toBe(401);
    expect(response.body).toMatchObject({ error: { code: 'unauthenticated' } });
  });

  it('refuses a forged signature', async () => {
    const response = await signIn(
      google.token({ sub: `g-${fresh()}`, nonce: await nonce() }, { forged: true }),
    );
    expect(response.status).toBe(401);
  });

  it("refuses a token too long to be Google's (SEC-12), and a missing one", async () => {
    const long = await signIn('x'.repeat(4097));
    expect(long.status).toBe(400);
    expect(long.body).toMatchObject({
      error: { details: { fields: [{ field: 'idToken', problem: 'too_long' }] } },
    });
    expect((await postJson(port, '/auth/google/id-token', {})).status).toBe(400);
  });
});

describeIfDatabase(
  "a shop opened from the app's Google sign-in (AUTH-28 amended 2026-12-03, TVR-01)",
  () => {
    it('opens the shop with no phone: no shop-ready text, no owner phone, so cash on delivery only', async () => {
      const signed = await appSignIn(`g-${fresh()}`);
      const headers = sessionOf(signed);
      const texts = sms.sent.length;
      const name = `App Google ${fresh()}`;
      const shop = await postJson(
        port,
        '/shops',
        { ownerName: 'App Owner', shopName: name },
        headers,
      );
      expect(shop.status).toBe(201);
      expect(shop.body).toMatchObject({ next: 'set-password' });
      expect(sms.sent.length).toBe(texts);
      const slug = (shop.body as { address: string }).address;
      const owner = await admin.query<{ phone: string | null; kind: string }>(
        `SELECT users.phone, identity.kind::text AS kind FROM control.tenants shop
       JOIN control.subscriber_identities identity ON identity.id = shop.owner_identity_id
       JOIN tenant.users users ON users.tenant_id = shop.id AND users.is_owner
       WHERE shop.slug = $1`,
        [slug],
      );
      // TVR-01: no verified owner phone, so the shop's shoppers get cash on delivery only until one is added.
      expect(owner.rows[0]).toEqual({ phone: null, kind: 'google' });
      const me = await getJson(port, '/me', headers);
      expect((me.body as { needsPhone: boolean }).needsPhone).toBe(false);
    });
  },
);

describeIfDatabase("the app's Google sign-in and the account's ways in (AUTH-26)", () => {
  it('refuses to remove the only way in of an account the app made', async () => {
    const headers = sessionOf(await appSignIn(`g-${fresh()}`));
    const listed = await getJson(port, '/me/identities', headers);
    const only = (listed.body as { identities: { id: string }[] }).identities[0]?.id ?? '';
    const refused = await deleteJson(port, `/me/identities/${only}`, headers);
    expect(refused.status).toBe(409);
    expect(refused.body).toMatchObject({ error: { code: 'conflict' } });
  });

  it('signs into the account that added this Google account on the web', async () => {
    const email = `app.${fresh()}@example.com`;
    await postJson(port, '/auth/email/code', { email });
    const emailHeaders = sessionOf(
      await postJson(port, '/auth/email/verify', { email, code: mail.codeFor(email) }),
    );
    const sub = `g-${fresh()}`;
    const started = await postJson(port, '/me/identities/oauth/google/start', {}, emailHeaders);
    const state = new URL((started.body as { url: string }).url).searchParams.get('state') ?? '';
    const attached = await getJson(port, `/auth/oauth/google/callback?code=${sub}&state=${state}`);
    expect(attached.body).toEqual({ attached: 'google' });

    const signed = await appSignIn(sub);
    expect(signed.status).toBe(200);
    expect(await kindsOf(sessionOf(signed))).toEqual(['email', 'google']);
    expect(await googleAccounts(sub)).toBe(1);
  });

  it('lets the account really used take the Google sign-in of a forgotten one the app made', async () => {
    const sub = `g-${fresh()}`;
    // The app's Google door makes the account at once; a seller who stops before Create shop leaves it holding only that.
    const forgotten = await appSignIn(sub);
    expect(forgotten.body).toMatchObject({ next: 'create-shop' });

    const email = `real.${fresh()}@example.com`;
    await postJson(port, '/auth/email/code', { email });
    const real = sessionOf(
      await postJson(port, '/auth/email/verify', { email, code: mail.codeFor(email) }),
    );
    const started = await postJson(port, '/me/identities/oauth/google/start', {}, real);
    const state = new URL((started.body as { url: string }).url).searchParams.get('state') ?? '';
    const attached = await getJson(port, `/auth/oauth/google/callback?code=${sub}&state=${state}`);
    expect(attached.body).toEqual({ attached: 'google' });

    // The app's Google sign-in now opens the real account; the forgotten one's session is over.
    expect(await kindsOf(sessionOf(await appSignIn(sub)))).toEqual(['email', 'google']);
    expect((await getJson(port, '/me/identities', sessionOf(forgotten))).status).toBe(401);
  });

  it('still refuses adding a Google account the app signed into an account with another way in', async () => {
    const sub = `g-${fresh()}`;
    const holder = sessionOf(await appSignIn(sub));
    // The holder adds an email: now it has another way in, and keeps its Google sign-in.
    const email = `holder.${fresh()}@example.com`;
    await postJson(port, '/me/identities/code', { kind: 'email', value: email }, holder);
    const added = await postJson(
      port,
      '/me/identities/verify',
      { kind: 'email', value: email, code: mail.codeFor(email) },
      holder,
    );
    expect(added.status).toBe(200);

    const otherEmail = `other.${fresh()}@example.com`;
    await postJson(port, '/auth/email/code', { email: otherEmail });
    const other = sessionOf(
      await postJson(port, '/auth/email/verify', {
        email: otherEmail,
        code: mail.codeFor(otherEmail),
      }),
    );
    const started = await postJson(port, '/me/identities/oauth/google/start', {}, other);
    const state = new URL((started.body as { url: string }).url).searchParams.get('state') ?? '';
    const refused = await getJson(port, `/auth/oauth/google/callback?code=${sub}&state=${state}`);
    // AUTH-26: neutral words, the account kept where it is (§3.5).
    expect(refused.status).toBe(409);
    expect(refused.body).toMatchObject({ error: { code: 'conflict' } });
    expect(await kindsOf(sessionOf(await appSignIn(sub)))).toEqual(['email', 'google']);
  });
});

// The seller app's polish (owner 2026-12-10, O-26's কানেক্ট): the same ID token and nonce add Google to the SIGNED-IN
// account, natively, instead of the web's redirect in a browser.
describeIfDatabase("adding Google from the app's account page (AUTH-26, O-26)", () => {
  async function emailAccount(): Promise<Record<string, string>> {
    const email = `link.${fresh()}@example.com`;
    await postJson(port, '/auth/email/code', { email });
    return sessionOf(
      await postJson(port, '/auth/email/verify', { email, code: mail.codeFor(email) }),
    );
  }

  async function linkNonce(headers: Record<string, string>): Promise<string> {
    const issued = await postJson(port, '/me/identities/google/nonce', {}, headers);
    expect(issued.status, JSON.stringify(issued.body)).toBe(200);
    return (issued.body as { nonce: string }).nonce;
  }

  function link(headers: Record<string, string>, idToken: string): Promise<HttpResult> {
    return postJson(port, '/me/identities/google/id-token', { idToken }, headers);
  }

  it('adds the Google account to the signed-in account, which it then signs into', async () => {
    const headers = await emailAccount();
    const sub = `g-${fresh()}`;
    const added = await link(headers, google.token({ sub, nonce: await linkNonce(headers) }));
    expect(added.status, JSON.stringify(added.body)).toBe(200);
    expect(added.body).toEqual({ attached: 'google' });
    expect(await kindsOf(headers)).toEqual(['email', 'google']);
    // The app's Google sign-in now opens this same account.
    expect(await kindsOf(sessionOf(await appSignIn(sub)))).toEqual(['email', 'google']);
    expect(await googleAccounts(sub)).toBe(1);
  });

  it("refuses a Google account another person holds, in AUTH-26's words", async () => {
    const sub = `g-${fresh()}`;
    const holder = sessionOf(await appSignIn(sub));
    // The holder has another way in, so it keeps its Google sign-in (§3.5).
    const email = `holder.${fresh()}@example.com`;
    await postJson(port, '/me/identities/code', { kind: 'email', value: email }, holder);
    await postJson(
      port,
      '/me/identities/verify',
      { kind: 'email', value: email, code: mail.codeFor(email) },
      holder,
    );
    const other = await emailAccount();
    const refused = await link(other, google.token({ sub, nonce: await linkNonce(other) }));
    expect(refused.status).toBe(409);
    expect(refused.body).toMatchObject({
      error: {
        code: 'conflict',
        message: 'এই অ্যাকাউন্টটি যুক্ত করা যাচ্ছে না। অন্য একটি ব্যবহার করুন।',
      },
    });
    expect(await kindsOf(other)).toEqual(['email']);
    expect(await kindsOf(sessionOf(await appSignIn(sub)))).toEqual(['email', 'google']);
  });

  it("takes a forgotten account's Google sign-in, as the web's adding does", async () => {
    const sub = `g-${fresh()}`;
    const forgotten = await appSignIn(sub);
    expect(forgotten.body).toMatchObject({ next: 'create-shop' });
    const real = await emailAccount();
    expect((await link(real, google.token({ sub, nonce: await linkNonce(real) }))).status).toBe(
      200,
    );
    expect(await kindsOf(sessionOf(await appSignIn(sub)))).toEqual(['email', 'google']);
  });

  it("never mixes the nonces: a sign-in's can't add, an adding one can't sign in or add to another account", async () => {
    const headers = await emailAccount();
    const sub = `g-${fresh()}`;
    const signInNonce = await nonce();
    const viaSignIn = await link(headers, google.token({ sub, nonce: signInNonce }));
    expect(viaSignIn.status).toBe(400);
    expect(viaSignIn.body).toMatchObject({
      error: { details: { fields: [{ field: 'idToken', problem: 'expired' }] } },
    });
    const addingNonce = await linkNonce(headers);
    expect((await signIn(google.token({ sub, nonce: addingNonce }))).status).toBe(400);
    const someoneElse = await emailAccount();
    const theirs = await linkNonce(someoneElse);
    expect((await link(headers, google.token({ sub, nonce: theirs }))).status).toBe(400);
    expect(await kindsOf(headers)).toEqual(['email']);
    expect(await kindsOf(someoneElse)).toEqual(['email']);
  });

  it('refuses a forged token before spending the nonce, and a missing or overlong one (SEC-12)', async () => {
    const headers = await emailAccount();
    const issued = await linkNonce(headers);
    const forged = await link(
      headers,
      google.token({ sub: `g-${fresh()}`, nonce: issued }, { forged: true }),
    );
    expect(forged.status).toBe(401);
    expect((await link(headers, google.token({ sub: `g-${fresh()}`, nonce: issued }))).status).toBe(
      200,
    );
    expect((await postJson(port, '/me/identities/google/id-token', {}, headers)).status).toBe(400);
    const long = await link(headers, 'x'.repeat(4097));
    expect(long.body).toMatchObject({
      error: { details: { fields: [{ field: 'idToken', problem: 'too_long' }] } },
    });
  });

  it("writes the adding to the shop's activity log", async () => {
    const headers = await emailAccount();
    const shop = await postJson(
      port,
      '/shops',
      { ownerName: 'Link Owner', shopName: `Link ${fresh()}` },
      headers,
    );
    expect(shop.status).toBe(201);
    const slug = (shop.body as { address: string }).address;
    const inShop = { ...headers, 'x-lytro-shop': slug };
    const added = await link(
      inShop,
      google.token({ sub: `g-${fresh()}`, nonce: await linkNonce(inShop) }),
    );
    expect(added.status).toBe(200);
    const logged = await admin.query<{ summary: unknown }>(
      `SELECT log.summary FROM tenant.activity_log log JOIN control.tenants shop ON shop.id = log.tenant_id
       WHERE shop.slug = $1 AND log.action = 'sign_in_way_added'`,
      [slug],
    );
    expect(logged.rows.map((row) => row.summary)).toEqual([{ kind: 'google' }]);
  });

  it('needs a signed-in account', async () => {
    expect((await postJson(port, '/me/identities/google/nonce', {}, PLATFORM)).status).toBe(401);
  });
});
