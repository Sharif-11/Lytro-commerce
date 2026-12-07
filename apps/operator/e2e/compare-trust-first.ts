import type { ConsoleState } from './support/mock-api';
import { trustedQueue, trustTakenAway } from './support/trust-first';

// TRUST-FIRST-PAYMENTS (sketch O1, O7, O8, O11): the queue with payments on and one flagged, Settings with the switch, and
// the shop page's trust card, beside the sketch's "Trust first" group. compare.spec.ts takes these.

export interface TrustPair {
  screen: string;
  path: string;
  state?: ConsoleState;
  only?: ('phone' | 'tablet' | 'desktop')[];
}

export const TRUST_FIRST_PAIRS: TrustPair[] = [
  { screen: 'tf-queue-nosms', path: '/queue', state: { payments: trustedQueue() } },
  { screen: 'tf-settings', path: '/settings', only: ['desktop'] },
  { screen: 'tf-shop-trust', path: '/shops/ten-0001', state: { shopTrust: trustTakenAway() } },
];
