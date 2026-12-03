import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * FACEBOOK-CONNECT-PLAN FC-15: Meta's signed request (the data-deletion and deauthorize callbacks), checked with the app
 * secret. Returns the app-scoped Facebook user it names, or null when it isn't Meta's.
 */
export class SignedRequest {
  read(signed: string, secret: string): { userId: string } | null {
    const [signature, payload] = signed.split('.', 2);
    if (!signature || !payload) return null;
    const expected = createHmac('sha256', secret).update(payload).digest();
    let given: Buffer;
    try {
      given = Buffer.from(signature, 'base64url');
    } catch {
      return null;
    }
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
    try {
      const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
        algorithm?: string;
        user_id?: unknown;
      };
      if (data.algorithm?.toUpperCase() !== 'HMAC-SHA256') return null;
      return typeof data.user_id === 'string' && data.user_id !== ''
        ? { userId: data.user_id }
        : null;
    } catch {
      return null;
    }
  }
}
