import { generateKeyPairSync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../src/common/api-error';
import { CircuitBreaker } from '../src/common/circuit-breaker';
import { GoogleCertsKeys } from '../src/modules/identity/providers/google-signing-keys.provider';
import { OauthCalls } from '../src/modules/identity/providers/oauth-calls';
import { GoogleIdTokens } from '../src/modules/identity/services/google-id-tokens';
import { EnvironmentParser } from '../src/config/env';
import { TEST_GOOGLE_CLIENT_ID, TestGoogle } from './support/google-tokens';

// SELLER-APP-DESIGN §3.6 (O-01d): the seller app's Google ID token, checked before its nonce is spent.
const google = new TestGoogle();
const tokens = new GoogleIdTokens(TEST_GOOGLE_CLIENT_ID, google);
const NOW = new Date('2026-12-10T06:00:00.000Z');

async function refusal(token: string): Promise<unknown> {
  return tokens.verify(token, NOW).then(
    () => null,
    (error: unknown) => error,
  );
}

function notConfirmed(error: unknown): boolean {
  return error instanceof ApiError && error.messageKey === 'GoogleSignInNotConfirmed';
}

describe("the app's Google ID token (GoogleIdTokens)", () => {
  it('takes a token Google signed for the web client, naming the account and its nonce', async () => {
    const answer = await tokens.verify(google.token({ nonce: 'n-1' }, { now: NOW }), NOW);
    expect(answer).toEqual({
      profile: {
        accountId: '110000000000000000001',
        email: 'seller@example.com',
        emailVerified: true,
      },
      nonce: 'n-1',
    });
  });

  it('refuses a token for another client, or from another issuer', async () => {
    expect(
      notConfirmed(
        await refusal(
          google.token({ nonce: 'n', aud: 'other.apps.googleusercontent.com' }, { now: NOW }),
        ),
      ),
    ).toBe(true);
    expect(
      notConfirmed(
        await refusal(google.token({ nonce: 'n', iss: 'https://evil.example' }, { now: NOW })),
      ),
    ).toBe(true);
  });

  it("refuses an expired token, and one issued in the future, beyond Google's five minutes of clock skew", async () => {
    const hourAgo = new Date(NOW.getTime() - 2 * 3600 * 1000);
    expect(notConfirmed(await refusal(google.token({ nonce: 'n' }, { now: hourAgo })))).toBe(true);
    const later = new Date(NOW.getTime() + 10 * 60 * 1000);
    expect(notConfirmed(await refusal(google.token({ nonce: 'n' }, { now: later })))).toBe(true);
    // Four minutes out is the clocks disagreeing, not a bad token.
    const soon = new Date(NOW.getTime() + 4 * 60 * 1000);
    expect(await refusal(google.token({ nonce: 'n' }, { now: soon }))).toBeNull();
  });

  it('refuses an email Google has not verified, and a token without a nonce', async () => {
    expect(
      notConfirmed(
        await refusal(google.token({ nonce: 'n', email_verified: false }, { now: NOW })),
      ),
    ).toBe(true);
    expect(
      notConfirmed(
        await refusal(google.token({ nonce: 'n', email_verified: undefined }, { now: NOW })),
      ),
    ).toBe(true);
    expect(notConfirmed(await refusal(google.token({}, { now: NOW })))).toBe(true);
  });

  it('refuses a forged signature, an unknown key, another algorithm, and a token in pieces', async () => {
    expect(
      notConfirmed(await refusal(google.token({ nonce: 'n' }, { now: NOW, forged: true }))),
    ).toBe(true);
    expect(
      notConfirmed(
        await refusal(google.token({ nonce: 'n' }, { now: NOW, header: { kid: 'gone' } })),
      ),
    ).toBe(true);
    expect(
      notConfirmed(
        await refusal(google.token({ nonce: 'n' }, { now: NOW, header: { alg: 'none' } })),
      ),
    ).toBe(true);
    const [head, body] = google.token({ nonce: 'n' }, { now: NOW }).split('.');
    expect(notConfirmed(await refusal(`${head ?? ''}.${body ?? ''}.`))).toBe(true);
    expect(notConfirmed(await refusal('not-a-token'))).toBe(true);
  });

  it('refuses a token whose claims were changed after Google signed it', async () => {
    const [head, , signature] = google.token({ nonce: 'n' }, { now: NOW }).split('.');
    const body = Buffer.from(
      JSON.stringify({
        iss: 'https://accounts.google.com',
        aud: TEST_GOOGLE_CLIENT_ID,
        sub: 'someone-else',
        email_verified: true,
        iat: 0,
        exp: 9e9,
        nonce: 'n',
      }),
    ).toString('base64url');
    expect(notConfirmed(await refusal(`${head ?? ''}.${body}.${signature ?? ''}`))).toBe(true);
  });
});

describe("Google's certificates (GoogleCertsKeys)", () => {
  const jwk = generateKeyPairSync('rsa', { modulusLength: 2048 }).publicKey.export({
    format: 'jwk',
  });

  function keysAnswering(
    answer: () => Response,
    clock: { now: number },
  ): { keys: GoogleCertsKeys; reads: () => number } {
    let reads = 0;
    const calls = new OauthCalls('google', new CircuitBreaker({ service: 'google' }), () => {
      reads += 1;
      return Promise.resolve(answer());
    });
    return { keys: new GoogleCertsKeys(calls, () => clock.now), reads: () => reads };
  }

  it('keeps the keys as long as Google says, and reads again for a key it has not seen, at most once a minute', async () => {
    const clock = { now: 0 };
    const { keys, reads } = keysAnswering(
      () =>
        new Response(JSON.stringify({ keys: [{ ...jwk, kid: 'a', alg: 'RS256', use: 'sig' }] }), {
          headers: { 'cache-control': 'public, max-age=20000, must-revalidate' },
        }),
      clock,
    );
    expect(await keys.keyFor('a')).not.toBeNull();
    expect(await keys.keyFor('a')).not.toBeNull();
    expect(reads()).toBe(1);
    expect(await keys.keyFor('b')).toBeNull();
    expect(reads()).toBe(1);
    clock.now = 61_000;
    expect(await keys.keyFor('b')).toBeNull();
    expect(reads()).toBe(2);
    // max-age=20000 from the second read, at 61 seconds.
    clock.now = 20_062_000;
    await keys.keyFor('a');
    expect(reads()).toBe(3);
  });

  it("says Google isn't answering when its certificates can't be read", async () => {
    const { keys } = keysAnswering(() => new Response('nope', { status: 404 }), { now: 0 });
    const error = await keys.keyFor('a').then(
      () => null,
      (failure: unknown) => failure,
    );
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).messageKey).toBe('SignInProviderNotAnswering');
  });
});

describe("the app's Google switch (GOOGLE_APP_SIGN_IN_ENABLED)", () => {
  const base = { DATABASE_URL: 'postgres://db', OTP_SECRET: 'x'.repeat(32) };

  it("is off by default, and needs the web's Google sign-in on", () => {
    expect(new EnvironmentParser().parse(base).GOOGLE_APP_SIGN_IN_ENABLED).toBe(false);
    expect(() =>
      new EnvironmentParser().parse({ ...base, GOOGLE_APP_SIGN_IN_ENABLED: 'true' }),
    ).toThrow(/GOOGLE_APP_SIGN_IN_ENABLED/);
    expect(
      new EnvironmentParser().parse({
        ...base,
        GOOGLE_SIGN_IN_ENABLED: 'true',
        GOOGLE_CLIENT_ID: TEST_GOOGLE_CLIENT_ID,
        GOOGLE_CLIENT_SECRET: 'secret',
        GOOGLE_APP_SIGN_IN_ENABLED: 'true',
      }).GOOGLE_APP_SIGN_IN_ENABLED,
    ).toBe(true);
  });
});
