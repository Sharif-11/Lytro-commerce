import { verify } from 'node:crypto';
import { z } from 'zod';
import { ApiError } from '../../../common/api-error';
import type { GoogleSigningKeys } from '../ports/google-signing-keys';
import type { OauthProfile } from '../ports/oauth-provider';

// Google signs its ID tokens with RS256 only; anything else, "none" included, is refused before a key is looked up.
const headerSchema = z.object({ alg: z.literal('RS256'), kid: z.string().min(1).max(128) });

const claimsSchema = z.object({
  iss: z.enum(['https://accounts.google.com', 'accounts.google.com']),
  aud: z.string(),
  sub: z.string().min(1).max(255),
  exp: z.number(),
  iat: z.number(),
  nonce: z.string().min(1).max(128),
  email: z.string().optional(),
  // Older tokens carried it as a string.
  email_verified: z.union([z.boolean(), z.enum(['true', 'false'])]).optional(),
});

/** How far Google's clock and ours may disagree on `exp` and `iat`, as Google's own libraries allow. */
export const GOOGLE_CLOCK_SKEW_SECONDS = 300;

/** A token Google signed for Lytro: the account it names and the nonce it carries. */
export interface GoogleIdTokenIdentity {
  profile: OauthProfile;
  nonce: string;
}

function jsonOf(part: string): unknown {
  try {
    return JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) as unknown;
  } catch {
    return null;
  }
}

/**
 * SELLER-APP-DESIGN §3.6 (O-01d): the seller app's Google sign-in hands over the ID token Android's Credential Manager
 * got from Google. It counts only when Google signed it (its certificates, RS256), for Lytro's web client (`aud`),
 * from Google (`iss`), unexpired (`exp`, `iat`), for a verified email, and carrying a nonce. The nonce itself is checked
 * against the one-time ones the server issued (GoogleAppSignIn), so a token can't be replayed. Any failure is Google's
 * "did not confirm your sign-in", as on the web.
 */
export class GoogleIdTokens {
  constructor(
    readonly clientId: string,
    private readonly keys: GoogleSigningKeys,
  ) {}

  async verify(idToken: string, now: Date): Promise<GoogleIdTokenIdentity> {
    const refused = (): ApiError => new ApiError('unauthenticated', 'GoogleSignInNotConfirmed', {});
    const [head, body, signature, ...extra] = idToken.split('.');
    if (head === undefined || body === undefined || signature === undefined || extra.length > 0)
      throw refused();
    const header = headerSchema.safeParse(jsonOf(head));
    if (!header.success) throw refused();
    const key = await this.keys.keyFor(header.data.kid);
    if (key === null) throw refused();
    const signed = verify(
      'sha256',
      Buffer.from(`${head}.${body}`),
      key,
      Buffer.from(signature, 'base64url'),
    );
    if (!signed) throw refused();

    const claims = claimsSchema.safeParse(jsonOf(body));
    if (!claims.success) throw refused();
    const token = claims.data;
    const seconds = now.getTime() / 1000;
    if (token.aud !== this.clientId) throw refused();
    if (token.exp + GOOGLE_CLOCK_SKEW_SECONDS < seconds) throw refused();
    if (token.iat - GOOGLE_CLOCK_SKEW_SECONDS > seconds) throw refused();
    if (token.email_verified !== true && token.email_verified !== 'true') throw refused();
    return {
      profile: { accountId: token.sub, email: token.email ?? null, emailVerified: true },
      nonce: token.nonce,
    };
  }
}
