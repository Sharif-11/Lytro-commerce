import { createPublicKey, type KeyObject } from 'node:crypto';
import { z } from 'zod';
import { HOUR_MS, MINUTE_MS } from '../../../common/time';
import type { GoogleSigningKeys } from '../ports/google-signing-keys';
import { OauthCalls } from './oauth-calls';

// Google's ID-token keys as a JSON Web Key Set (https://developers.google.com/identity/gsi/web/guides/verify-google-id-token).
const CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';

const keySet = z.object({
  keys: z.array(
    z.object({
      kid: z.string().min(1),
      kty: z.literal('RSA'),
      n: z.string().min(1),
      e: z.string().min(1),
    }),
  ),
});

// Google says how long its keys hold in Cache-Control's max-age (hours); without it an hour, and never past a day.
const DEFAULT_FRESH_MS = HOUR_MS;
const LONGEST_FRESH_MS = 24 * HOUR_MS;
// A token naming a key not in the set (Google rotated it in) reads the set again, at most once a minute.
const REREAD_AFTER_MS = MINUTE_MS;

function freshFor(cacheControl: string | null): number {
  const seconds = /max-age=(\d+)/.exec(cacheControl ?? '')?.[1];
  return seconds === undefined
    ? DEFAULT_FRESH_MS
    : Math.min(Number(seconds) * 1000, LONGEST_FRESH_MS);
}

/**
 * Google's certificates, read through its circuit (PRF-05) and kept as long as Google says. Google away or answering
 * nonsense is "Google isn't answering" (OauthCalls), so a sign-in is never let through on keys it couldn't read.
 */
export class GoogleCertsKeys implements GoogleSigningKeys {
  private keys = new Map<string, KeyObject>();
  private readAt = Number.NEGATIVE_INFINITY;
  private freshUntil = Number.NEGATIVE_INFINITY;
  private reading: Promise<void> | null = null;

  constructor(
    private readonly calls: OauthCalls = new OauthCalls('google'),
    private readonly now: () => number = Date.now,
  ) {}

  async keyFor(kid: string): Promise<KeyObject | null> {
    const now = this.now();
    if (now >= this.freshUntil || (!this.keys.has(kid) && now - this.readAt >= REREAD_AFTER_MS)) {
      this.reading ??= this.read().finally(() => {
        this.reading = null;
      });
      await this.reading;
    }
    return this.keys.get(kid) ?? null;
  }

  private async read(): Promise<void> {
    const response = await this.calls.send(CERTS_URL);
    const body = keySet.safeParse(await response.json().catch(() => null));
    if (!response.ok || !body.success) {
      // A 4xx from Google's own key address is Google failing, as a 5xx is: the sign-in can't be checked now.
      throw this.calls.notAnswering();
    }
    const now = this.now();
    this.keys = new Map(
      body.data.keys.map((key) => [
        key.kid,
        createPublicKey({ key: { kty: 'RSA', n: key.n, e: key.e }, format: 'jwk' }),
      ]),
    );
    this.readAt = now;
    this.freshUntil = now + freshFor(response.headers.get('cache-control'));
  }
}
