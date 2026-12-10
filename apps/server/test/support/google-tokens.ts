import { generateKeyPairSync, sign, type KeyObject } from 'node:crypto';
import type { GoogleSigningKeys } from '../../src/modules/identity/ports/google-signing-keys';

/** The web client the tests' tokens are for, as GOOGLE_CLIENT_ID would name it. */
export const TEST_GOOGLE_CLIENT_ID = '123456789-web.apps.googleusercontent.com';

/**
 * Google's side of the seller app's sign-in, for the tests (SELLER-APP-DESIGN §3.6): a key pair of its own, published
 * under a key ID as Google's certificates are, and ID tokens signed with it.
 */
export class TestGoogle implements GoogleSigningKeys {
  readonly kid = 'test-google-key';
  private readonly pair = generateKeyPairSync('rsa', { modulusLength: 2048 });
  /** Another key, not published: a token signed with it is a forgery. */
  private readonly stranger = generateKeyPairSync('rsa', { modulusLength: 2048 });

  keyFor(kid: string): Promise<KeyObject | null> {
    return Promise.resolve(kid === this.kid ? this.pair.publicKey : null);
  }

  /**
   * A token as Google signs it for Credential Manager: Lytro's web client as the audience, an hour to live, a verified
   * email. `claims` changes or removes (undefined) any of them; `header` changes the header; `forged` signs it with the
   * unpublished key.
   */
  token(
    claims: Record<string, unknown>,
    options: { header?: Record<string, unknown>; forged?: boolean; now?: Date } = {},
  ): string {
    const seconds = Math.floor((options.now ?? new Date()).getTime() / 1000);
    const body = {
      iss: 'https://accounts.google.com',
      azp: '123456789-android.apps.googleusercontent.com',
      aud: TEST_GOOGLE_CLIENT_ID,
      sub: '110000000000000000001',
      email: 'seller@example.com',
      email_verified: true,
      iat: seconds,
      exp: seconds + 3600,
      ...claims,
    };
    const head = { alg: 'RS256', kid: this.kid, typ: 'JWT', ...options.header };
    const part = (value: unknown): string =>
      Buffer.from(JSON.stringify(value)).toString('base64url');
    const signed = `${part(head)}.${part(body)}`;
    const key = options.forged ? this.stranger.privateKey : this.pair.privateKey;
    return `${signed}.${sign('sha256', Buffer.from(signed), key).toString('base64url')}`;
  }
}
