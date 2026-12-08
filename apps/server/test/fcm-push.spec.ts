import { createPublicKey, createVerify, generateKeyPairSync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { NotificationKind } from '@lytronix/validators';
import { BREAKER_FAILURES, CircuitOpen } from '../src/common/circuit-breaker';
import { EnvironmentParser } from '../src/config/env';
import {
  FcmPushProvider,
  FirebaseKeyReader,
  phoneChannelOf,
  type FirebaseServiceAccount,
} from '../src/modules/notifications/providers/fcm-push.provider';
import {
  ConsolePhonePushProvider,
  OffPhonePushProvider,
  phonePushProviderFor,
} from '../src/modules/notifications/providers/push-provider-choice';
import type { PushMessage, PushOptions } from '../src/modules/notifications/ports/push-provider';

// SELLER-APP-PLAN SA-8, SA-31 (Slice SA.1): the seller app's push through Firebase Cloud Messaging's HTTP v1 API, with
// Google's OAuth server and FCM played by a stand-in fetch. No database, so it always runs.

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const PEM = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const KEY_JSON = {
  type: 'service_account',
  project_id: 'lytro-test',
  private_key_id: 'abc123',
  private_key: PEM,
  client_email: 'fcm@lytro-test.iam.gserviceaccount.com',
  client_id: '1234567890',
  token_uri: 'https://oauth2.googleapis.com/token',
};
const KEY_BASE64 = Buffer.from(JSON.stringify(KEY_JSON)).toString('base64');

function account(): FirebaseServiceAccount {
  const read = new FirebaseKeyReader().read(KEY_BASE64);
  if (typeof read === 'string') throw new Error(read);
  return read;
}

const message: PushMessage = {
  title: 'নতুন অর্ডার 261201-0001',
  body: 'Rahima · ৳1250.00 · স্টোরফ্রন্ট',
  url: '/megh/orders/9f1c',
  tag: 'n-1',
  id: 'n-1',
  image: 'https://media.lytro.app/t/1/p.thumb.webp',
  kind: NotificationKind.OrderPlaced,
};
const urgent: PushOptions = { urgency: 'high', ttlSeconds: 86400 };

interface Call {
  url: string;
  init: RequestInit;
}

/** Google's token server and FCM, as the spec plays them: each answer in turn, a fresh access token by default. */
class FakeGoogle {
  readonly calls: Call[] = [];
  fcmAnswers: { status: number; body?: unknown }[] = [];
  tokenStatus = 200;
  private issued = 0;

  readonly fetch = (url: string, init: RequestInit): Promise<Response> => {
    this.calls.push({ url, init });
    if (url === 'https://oauth2.googleapis.com/token') {
      this.issued += 1;
      return Promise.resolve(
        new Response(
          JSON.stringify({ access_token: `access-${String(this.issued)}`, expires_in: 3599 }),
          { status: this.tokenStatus },
        ),
      );
    }
    const answer = this.fcmAnswers.shift() ?? {
      status: 200,
      body: { name: 'projects/x/messages/1' },
    };
    return Promise.resolve(
      new Response(answer.body === undefined ? null : JSON.stringify(answer.body), {
        status: answer.status,
      }),
    );
  };

  get exchanges(): Call[] {
    return this.calls.filter((call) => call.url === 'https://oauth2.googleapis.com/token');
  }

  get sends(): Call[] {
    return this.calls.filter((call) => call.url.startsWith('https://fcm.googleapis.com/'));
  }
}

describe('the Firebase key (SA-8): read from FIREBASE_SERVICE_ACCOUNT_BASE64, refused by a code alone', () => {
  it("reads the project, the account's address and its private key", () => {
    const read = account();
    expect(read.projectId).toBe('lytro-test');
    expect(read.clientEmail).toBe('fcm@lytro-test.iam.gserviceaccount.com');
  });

  it('answers a key it cannot use with a code, never anything of what it read', () => {
    const reader = new FirebaseKeyReader();
    expect(reader.read('not base64 at all!')).toBe('fcm_key_not_base64');
    expect(reader.read(Buffer.from('{"private_key": "-----BEGIN').toString('base64'))).toBe(
      'fcm_key_not_json',
    );
    const noEmail = { ...KEY_JSON, client_email: undefined };
    expect(reader.read(Buffer.from(JSON.stringify(noEmail)).toString('base64'))).toBe(
      'fcm_key_fields',
    );
    const brokenKey = { ...KEY_JSON, private_key: 'x'.repeat(120) };
    expect(reader.read(Buffer.from(JSON.stringify(brokenKey)).toString('base64'))).toBe(
      'fcm_key_fields',
    );
  });

  it('is optional in every environment, production included', () => {
    const env = new EnvironmentParser().parse({
      DATABASE_URL: 'postgres://db',
      OTP_SECRET: 'x'.repeat(40),
    });
    expect(env.FIREBASE_SERVICE_ACCOUNT_BASE64).toBeUndefined();
  });
});

describe('the phones provider follows the mode, as web push does (D7-22, SA-8)', () => {
  const fetchNone = (): Promise<Response> => Promise.reject(new Error('no call expected'));

  it('records in tests and logs in development unless forced', () => {
    const test = phonePushProviderFor(
      { NODE_ENV: 'test', PUSH_FORCE_REAL: false, FIREBASE_SERVICE_ACCOUNT_BASE64: KEY_BASE64 },
      fetchNone,
    );
    expect(test).toBeInstanceOf(ConsolePhonePushProvider);
    expect(test.enabled).toBe(true);
    expect(
      phonePushProviderFor(
        {
          NODE_ENV: 'development',
          PUSH_FORCE_REAL: false,
          FIREBASE_SERVICE_ACCOUNT_BASE64: undefined,
        },
        fetchNone,
      ),
    ).toBeInstanceOf(ConsolePhonePushProvider);
  });

  it('is off in production with no key, or one it cannot use, and sends with a good one', () => {
    const none = phonePushProviderFor(
      {
        NODE_ENV: 'production',
        PUSH_FORCE_REAL: false,
        FIREBASE_SERVICE_ACCOUNT_BASE64: undefined,
      },
      fetchNone,
    );
    expect(none).toBeInstanceOf(OffPhonePushProvider);
    expect(none.enabled).toBe(false);
    expect(
      phonePushProviderFor(
        { NODE_ENV: 'production', PUSH_FORCE_REAL: false, FIREBASE_SERVICE_ACCOUNT_BASE64: '   ' },
        fetchNone,
      ).enabled,
    ).toBe(false);
    expect(
      phonePushProviderFor(
        { NODE_ENV: 'production', PUSH_FORCE_REAL: false, FIREBASE_SERVICE_ACCOUNT_BASE64: 'e30=' },
        fetchNone,
      ).enabled,
    ).toBe(false);
    const real = phonePushProviderFor(
      {
        NODE_ENV: 'production',
        PUSH_FORCE_REAL: false,
        FIREBASE_SERVICE_ACCOUNT_BASE64: KEY_BASE64,
      },
      fetchNone,
    );
    expect(real).toBeInstanceOf(FcmPushProvider);
    expect(real.enabled).toBe(true);
  });
});

describe('a push to the seller app through FCM (SA-8, SA-31)', () => {
  it("signs in to Google with a JWT signed by the account's key, and sends with the token it gets", async () => {
    const google = new FakeGoogle();
    const fcm = new FcmPushProvider(account(), google.fetch);
    expect(await fcm.send('phone-token-1', message, urgent)).toBe('sent');

    const exchange = google.exchanges[0];
    const form = new URLSearchParams(exchange?.init.body as string);
    expect(form.get('grant_type')).toBe('urn:ietf:params:oauth:grant-type:jwt-bearer');
    const [header, payload, signature] = (form.get('assertion') ?? '').split('.');
    expect(JSON.parse(Buffer.from(header ?? '', 'base64url').toString())).toEqual({
      alg: 'RS256',
      typ: 'JWT',
    });
    const claims = JSON.parse(Buffer.from(payload ?? '', 'base64url').toString()) as Record<
      string,
      unknown
    >;
    expect(claims).toMatchObject({
      iss: 'fcm@lytro-test.iam.gserviceaccount.com',
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
    });
    expect((claims['exp'] as number) - (claims['iat'] as number)).toBe(3600);
    const verifier = createVerify('RSA-SHA256');
    verifier.update(`${header ?? ''}.${payload ?? ''}`);
    expect(
      verifier.verify(
        createPublicKey(publicKey.export({ type: 'spki', format: 'pem' })),
        Buffer.from(signature ?? '', 'base64url'),
      ),
    ).toBe(true);

    const send = google.sends[0];
    expect(send?.url).toBe('https://fcm.googleapis.com/v1/projects/lytro-test/messages:send');
    expect((send?.init.headers as Record<string, string>)['authorization']).toBe('Bearer access-1');
  });

  it('sends the words as a notification with the photo beside them, the data for the app, its urgency and lifetime', async () => {
    const google = new FakeGoogle();
    await new FcmPushProvider(account(), google.fetch).send('phone-token-1', message, urgent);
    const body = JSON.parse(google.sends[0]?.init.body as string) as { message: unknown };
    expect(body.message).toEqual({
      token: 'phone-token-1',
      notification: {
        title: message.title,
        body: message.body,
        image: 'https://media.lytro.app/t/1/p.thumb.webp',
      },
      data: {
        url: '/megh/orders/9f1c',
        tag: 'n-1',
        id: 'n-1',
        kind: 'order_placed',
        image: 'https://media.lytro.app/t/1/p.thumb.webp',
      },
      android: {
        priority: 'HIGH',
        ttl: '86400s',
        notification: { tag: 'n-1', channel_id: 'new_order_v1' },
      },
    });
  });

  it("leaves out a photo that isn't a public https address, and files Lytro's own under lytro", async () => {
    const google = new FakeGoogle();
    await new FcmPushProvider(account(), google.fetch).send(
      'phone-token-1',
      {
        title: 'Lytro',
        body: 'hi',
        url: '/megh?chat=open',
        tag: 'chat',
        id: null,
        image: 'http://x/p.webp',
      },
      { urgency: 'normal', ttlSeconds: 3600 },
    );
    const body = JSON.parse(google.sends[0]?.init.body as string) as {
      message: { notification: object; data: object; android: object };
    };
    expect(body.message.notification).toEqual({ title: 'Lytro', body: 'hi' });
    expect(body.message.data).toEqual({ url: '/megh?chat=open', tag: 'chat' });
    expect(body.message.android).toEqual({
      priority: 'NORMAL',
      ttl: '3600s',
      notification: { tag: 'chat', channel_id: 'lytro_chat_v1' },
    });
  });

  it('keeps the access token for later pushes, and signs in again once it nears its end', async () => {
    const google = new FakeGoogle();
    let now = Date.UTC(2026, 11, 1, 10);
    const fcm = new FcmPushProvider(account(), google.fetch, undefined, () => now);
    await Promise.all([
      fcm.send('a', message, urgent),
      fcm.send('b', message, urgent),
      fcm.send('c', message, urgent),
    ]);
    expect(google.exchanges).toHaveLength(1);
    now += 50 * 60 * 1000;
    await fcm.send('d', message, urgent);
    expect(google.exchanges).toHaveLength(1);
    now += 6 * 60 * 1000;
    await fcm.send('e', message, urgent);
    expect(google.exchanges).toHaveLength(2);
    expect((google.sends[4]?.init.headers as Record<string, string>)['authorization']).toBe(
      'Bearer access-2',
    );
  });

  it("reads FCM's answer: a token it no longer knows is gone, a push it won't take is refused", async () => {
    const google = new FakeGoogle();
    const fcm = new FcmPushProvider(account(), google.fetch);
    const unregistered = {
      error: {
        status: 'NOT_FOUND',
        details: [
          {
            '@type': 'type.googleapis.com/google.firebase.fcm.v1.FcmError',
            errorCode: 'UNREGISTERED',
          },
        ],
      },
    };
    google.fcmAnswers = [
      { status: 404, body: unregistered },
      {
        status: 400,
        body: {
          error: {
            status: 'INVALID_ARGUMENT',
            details: [
              {
                '@type': 'type.googleapis.com/google.firebase.fcm.v1.FcmError',
                errorCode: 'INVALID_ARGUMENT',
              },
              {
                '@type': 'type.googleapis.com/google.rpc.BadRequest',
                fieldViolations: [
                  { field: 'message.token', description: 'Invalid registration token' },
                ],
              },
            ],
          },
        },
      },
      {
        status: 403,
        body: {
          error: {
            status: 'PERMISSION_DENIED',
            details: [
              {
                '@type': 'type.googleapis.com/google.firebase.fcm.v1.FcmError',
                errorCode: 'SENDER_ID_MISMATCH',
              },
            ],
          },
        },
      },
      { status: 400, body: { error: { status: 'INVALID_ARGUMENT', details: [] } } },
      { status: 413 },
    ];
    expect(await fcm.send('t', message, urgent)).toBe('gone');
    expect(await fcm.send('t', message, urgent)).toBe('gone');
    expect(await fcm.send('t', message, urgent)).toBe('gone');
    expect(await fcm.send('t', message, urgent)).toBe('refused');
    expect(await fcm.send('t', message, urgent)).toBe('refused');
  });

  it("throws what is FCM's or Lytro's own trouble, never the phone's, and signs in again after a 401", async () => {
    const google = new FakeGoogle();
    const fcm = new FcmPushProvider(account(), google.fetch);
    google.fcmAnswers = [
      { status: 503 },
      { status: 429 },
      { status: 403, body: { error: { status: 'PERMISSION_DENIED', details: [] } } },
      { status: 401 },
    ];
    await expect(fcm.send('t', message, urgent)).rejects.toThrow(
      /could not take the push now \(503\)/,
    );
    await expect(fcm.send('t', message, urgent)).rejects.toThrow(/\(429\)/);
    await expect(fcm.send('t', message, urgent)).rejects.toThrow(/refused Lytro \(403\)/);
    await expect(fcm.send('t', message, urgent)).rejects.toThrow(/sign-in \(401\)/);
    expect(google.exchanges).toHaveLength(1);
    expect(await fcm.send('t', message, urgent)).toBe('sent');
    expect(google.exchanges).toHaveLength(2);
  });

  it("says nothing of Google's answer when the sign-in is refused", async () => {
    const google = new FakeGoogle();
    google.tokenStatus = 400;
    await expect(
      new FcmPushProvider(account(), google.fetch).send('t', message, urgent),
    ).rejects.toThrow("Google refused Lytro's push sign-in (400)");
  });

  it('PRF-05: five failures in a row open its circuit, and the next push makes no call', async () => {
    const google = new FakeGoogle();
    const fcm = new FcmPushProvider(account(), google.fetch);
    google.fcmAnswers = Array.from({ length: BREAKER_FAILURES }, () => ({ status: 500 }));
    for (let tries = 0; tries < BREAKER_FAILURES; tries += 1) {
      await expect(fcm.send('t', message, urgent)).rejects.toThrow(/could not take the push now/);
    }
    const made = google.calls.length;
    await expect(fcm.send('t', message, urgent)).rejects.toBeInstanceOf(CircuitOpen);
    expect(google.calls).toHaveLength(made);
  });

  it("files each kind under the app's four versioned channels, and Lytro's own under its chat (SELLER-APP-DESIGN §4.2)", () => {
    expect(phoneChannelOf(NotificationKind.OrderPlaced)).toBe('new_order_v1');
    expect(phoneChannelOf(NotificationKind.PaymentToVerify)).toBe('payment_v1');
    expect(phoneChannelOf(NotificationKind.ParcelAttention)).toBe('other_v1');
    expect(phoneChannelOf(null)).toBe('lytro_chat_v1');
    expect(phoneChannelOf(undefined)).toBe('lytro_chat_v1');
  });

  it("sends the person's unread count as Android's notification_count when it is given", async () => {
    const google = new FakeGoogle();
    await new FcmPushProvider(account(), google.fetch).send('phone-token-1', message, {
      ...urgent,
      unread: 4,
    });
    const body = JSON.parse(google.sends[0]?.init.body as string) as {
      message: { android: { notification: object } };
    };
    expect(body.message.android.notification).toEqual({
      tag: 'n-1',
      channel_id: 'new_order_v1',
      notification_count: 4,
    });
  });
});
