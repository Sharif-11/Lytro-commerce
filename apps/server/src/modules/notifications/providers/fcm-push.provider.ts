import { createPrivateKey, createSign, type KeyObject } from 'node:crypto';
import { z } from 'zod';
import { NOTIFICATION_KINDS, type NotificationKind } from '@lytronix/validators';
import { CircuitBreaker } from '../../../common/circuit-breaker';
import type { PhonePushProvider } from '../ports/phone-push-provider';
import type { PushMessage, PushOptions, PushOutcome } from '../ports/push-provider';
import type { PushFetch } from './web-push.provider';

/** The parts of Lytro's Firebase service account key that FCM needs. Never logged. */
export interface FirebaseServiceAccount {
  projectId: string;
  clientEmail: string;
  privateKey: KeyObject;
}

/** Why the key can't be used: a code only, never the key or a parser's own message, which can quote what it read. */
export type FirebaseKeyProblem = 'fcm_key_not_base64' | 'fcm_key_not_json' | 'fcm_key_fields';

const BASE64 = /^[A-Za-z0-9+/=\s]+$/;
const serviceAccountSchema = z.object({
  project_id: z.string().regex(/^[a-z0-9-]{4,40}$/),
  client_email: z.email(),
  private_key: z.string().min(100),
});

/**
 * SA-8: reads the service account key from FIREBASE_SERVICE_ACCOUNT_BASE64 -- the JSON file Firebase gives, base64 on one
 * line (deploy/scripts/firebase-key.sh). Whatever goes wrong is answered with a code.
 */
export class FirebaseKeyReader {
  read(base64: string): FirebaseServiceAccount | FirebaseKeyProblem {
    if (!BASE64.test(base64)) return 'fcm_key_not_base64';
    let parsed: unknown;
    try {
      parsed = JSON.parse(Buffer.from(base64, 'base64').toString('utf8'));
    } catch {
      return 'fcm_key_not_json';
    }
    const fields = serviceAccountSchema.safeParse(parsed);
    if (!fields.success) return 'fcm_key_fields';
    let privateKey: KeyObject;
    try {
      privateKey = createPrivateKey(fields.data.private_key);
    } catch {
      return 'fcm_key_fields';
    }
    return {
      projectId: fields.data.project_id,
      clientEmail: fields.data.client_email,
      privateKey,
    };
  }
}

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
const TIMEOUT_MS = 10_000;
// A Google access token lasts an hour; a new one is fetched five minutes before it would run out.
const TOKEN_MARGIN_SECONDS = 5 * 60;

/**
 * SA-8: the short-lived access token FCM's HTTP v1 API takes, from Google's OAuth 2.0 server: a JWT signed with the
 * service account's key (RS256), exchanged for a token kept until shortly before it runs out. One exchange at a time.
 */
export class FcmAccessTokens {
  private cached: { token: string; until: number } | null = null;
  private pending: Promise<string> | null = null;

  constructor(
    private readonly account: FirebaseServiceAccount,
    private readonly fetchToken: PushFetch,
    private readonly clock: () => number = Date.now,
  ) {}

  get(): Promise<string> {
    if (this.cached !== null && this.clock() < this.cached.until) {
      return Promise.resolve(this.cached.token);
    }
    this.pending ??= this.exchange().finally(() => {
      this.pending = null;
    });
    return this.pending;
  }

  /** FCM said the token was refused: the next push signs in again. */
  forget(): void {
    this.cached = null;
  }

  private async exchange(): Promise<string> {
    const now = Math.floor(this.clock() / 1000);
    const assertion = this.signed({
      iss: this.account.clientEmail,
      scope: SCOPE,
      aud: TOKEN_URL,
      iat: now,
      exp: now + 3600,
    });
    const response = await this.fetchToken(TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }).toString(),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`Google refused Lytro's push sign-in (${String(response.status)})`);
    }
    const body = (await response.json()) as { access_token?: unknown; expires_in?: unknown };
    if (typeof body.access_token !== 'string') {
      throw new Error("Google's push sign-in gave no token");
    }
    const lifetime = typeof body.expires_in === 'number' ? body.expires_in : 3600;
    this.cached = {
      token: body.access_token,
      until: this.clock() + Math.max(0, lifetime - TOKEN_MARGIN_SECONDS) * 1000,
    };
    return body.access_token;
  }

  private signed(claims: Record<string, string | number>): string {
    const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
    const signer = createSign('RSA-SHA256');
    signer.update(`${header}.${payload}`);
    return `${header}.${payload}.${signer.sign(this.account.privateKey).toString('base64url')}`;
  }
}

/** FCM's answer to a send it refused, as much of it as is read. */
interface FcmErrorBody {
  error?: {
    status?: string;
    details?: {
      '@type'?: string;
      errorCode?: string;
      fieldViolations?: { field?: string }[];
    }[];
  };
}

/**
 * SELLER-APP-DESIGN §4.2: the seller app's four Android channels, each with its own sound. A channel's sound can't
 * change once Android has made it, so the ids carry a version; a new sound means a new id here and in the app.
 */
export const PHONE_CHANNELS = {
  newOrder: 'new_order_v1',
  payment: 'payment_v1',
  lytroChat: 'lytro_chat_v1',
  other: 'other_v1',
} as const;

/**
 * SA-8, SELLER-APP-DESIGN §4.2: the channel an alert is filed under. New orders get Lytro's own sharp tone, payments a
 * softer one, Lytro's chat answers and tests the phone's message sound, and couriers, stock, media and account the
 * phone's default.
 */
export function phoneChannelOf(kind: NotificationKind | null | undefined): string {
  if (!kind) return PHONE_CHANNELS.lytroChat;
  switch (NOTIFICATION_KINDS[kind].group) {
    case 'orders':
      return PHONE_CHANNELS.newOrder;
    case 'payments':
      return PHONE_CHANNELS.payment;
    default:
      return PHONE_CHANNELS.other;
  }
}

/**
 * SELLER-APP-PLAN SA-8, SA-31 (Slice SA.1): a push to the seller app through Firebase Cloud Messaging's HTTP v1 API. The
 * words go as a notification, so Android shows the alert even while the app isn't running, with the photo beside them
 * (SA-31), the push's tag (a newer one of the same tag replaces it), its urgency (high wakes the phone) and how long it
 * may wait; the data -- the notice's ID, where it leads and its kind -- goes with it for the app to open. Through the
 * server's own fetch and the circuit breaker, as web push is.
 */
export class FcmPushProvider implements PhonePushProvider {
  readonly enabled = true;
  private readonly tokens: FcmAccessTokens;
  private readonly breaker: CircuitBreaker;

  constructor(
    private readonly account: FirebaseServiceAccount,
    private readonly fetchPush: PushFetch,
    breaker: CircuitBreaker = new CircuitBreaker({ service: 'fcm' }),
    clock: () => number = Date.now,
  ) {
    this.tokens = new FcmAccessTokens(account, fetchPush, clock);
    this.breaker = breaker;
  }

  send(token: string, message: PushMessage, options: PushOptions): Promise<PushOutcome> {
    return this.breaker.call('push:fcm', async () => {
      const access = await this.tokens.get();
      const response = await this.fetchPush(
        `https://fcm.googleapis.com/v1/projects/${this.account.projectId}/messages:send`,
        {
          method: 'POST',
          headers: {
            authorization: `Bearer ${access}`,
            'content-type': 'application/json; charset=utf-8',
          },
          body: JSON.stringify({ message: this.messageFor(token, message, options) }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        },
      );
      return this.outcomeOf(response);
    });
  }

  private messageFor(token: string, message: PushMessage, options: PushOptions): object {
    // Android fetches the photo itself, so only a public https address is sent.
    const image = message.image?.startsWith('https://') ? message.image : null;
    const data: Record<string, string> = { url: message.url, tag: message.tag };
    if (message.id !== null) data['id'] = message.id;
    if (message.kind) data['kind'] = message.kind;
    if (image !== null) data['image'] = image;
    return {
      token,
      notification: {
        title: message.title,
        body: message.body,
        ...(image !== null ? { image } : {}),
      },
      data,
      android: {
        priority: options.urgency === 'high' ? 'HIGH' : 'NORMAL',
        ttl: `${String(options.ttlSeconds)}s`,
        notification: {
          tag: message.tag,
          channel_id: phoneChannelOf(message.kind),
          // SELLER-APP-DESIGN §4: the icon's count while the app is closed.
          ...(options.unread !== undefined ? { notification_count: options.unread } : {}),
        },
      },
    };
  }

  private async outcomeOf(response: Response): Promise<PushOutcome> {
    if (response.ok) return 'sent';
    const status = response.status;
    // UNREGISTERED: the app was removed, or the token replaced.
    if (status === 404) return 'gone';
    if (status === 401) {
      this.tokens.forget();
      throw new Error('FCM refused the sign-in (401)');
    }
    if (status === 400 || status === 403) {
      const body = (await response.json().catch(() => ({}))) as FcmErrorBody;
      const details = body.error?.details ?? [];
      const codes = details.map((detail) => detail.errorCode);
      // A token Firebase doesn't know, or one another Firebase project gave: this phone is gone for Lytro.
      if (codes.includes('UNREGISTERED') || codes.includes('SENDER_ID_MISMATCH')) return 'gone';
      const badToken = details.some((detail) =>
        (detail.fieldViolations ?? []).some((violation) => violation.field === 'message.token'),
      );
      if (status === 400) return badToken ? 'gone' : 'refused';
      // 403 otherwise: Lytro's own key may not send -- not the phone's doing.
      throw new Error('FCM refused Lytro (403)');
    }
    if (status === 413) return 'refused';
    // 429, 5xx: FCM couldn't take it now.
    throw new Error(`FCM could not take the push now (${String(status)})`);
  }
}
