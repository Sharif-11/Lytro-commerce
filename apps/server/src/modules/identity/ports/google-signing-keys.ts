import type { KeyObject } from 'node:crypto';

/**
 * Google's public keys for its ID tokens, by key ID (SELLER-APP-DESIGN §3.6). The real one reads Google's certificates;
 * the e2e suite signs tokens with a key of its own.
 */
export interface GoogleSigningKeys {
  keyFor(kid: string): Promise<KeyObject | null>;
}
