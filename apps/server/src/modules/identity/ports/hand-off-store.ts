import type { HandOffTarget } from '@lytronix/validators';

/**
 * ONBOARDING-FLOW-DESIGN §7.7: what one hand-off link stands for -- the session that asked for it, the person and the
 * shop it opens, and where Chrome lands. Kept under the token's hash only; the link holds the one copy of the token.
 */
export interface HandOffGrant {
  sessionId: string;
  subscriberId: string;
  tenantId: string;
  slug: string;
  /** The staff user the session acts as in that shop; null for its owner. */
  userId: string | null;
  to: HandOffTarget;
}

/** §7.7: hand-off grants while their two minutes last. Taking one removes it, in one step: a token is good once. */
export interface HandOffStore {
  put(key: string, grant: HandOffGrant, ttlMs: number): Promise<void>;
  /** The grant, removed as it is read; null for one never put, already taken, or past its time. */
  take(key: string): Promise<HandOffGrant | null>;
}
