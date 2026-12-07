import { drawnPayments, REVIEW_RENEWAL, UPGRADE } from './console-data';
import type { ConsoleState } from './mock-api';

// TRUST-FIRST-PAYMENTS (sketch O1 to O13): the drawn queue with Sadia's renewal on since its TrxID, and Arif's upgrade
// flagged "SMS not found"; Rahim Fashion's trust taken away by a rejection. Shared by trust-first.spec.ts and the pairs.

const MINUTE = 60 * 1000;
const ago = (ms: number): string => new Date(Date.now() - ms).toISOString();

export function trustedQueue(): NonNullable<ConsoleState['payments']> {
  return drawnPayments().map((each) =>
    each.id === REVIEW_RENEWAL
      ? {
          ...each,
          trustedAt: ago(30 * MINUTE),
          trustBefore: {
            state: 'grace',
            planId: 'p-starter',
            periodEnd: '2026-10-19T00:00:00+06:00',
          },
        }
      : each.id === UPGRADE
        ? {
            ...each,
            trustedAt: ago(30 * MINUTE),
            smsMissingAt: ago(10 * MINUTE),
            trustBefore: {
              state: 'active',
              planId: 'p-growth',
              periodEnd: '2026-12-01T00:00:00+06:00',
            },
          }
        : each,
  );
}

export function trustTakenAway(): NonNullable<ConsoleState['shopTrust']> {
  return {
    'ten-0001': {
      on: false,
      rejected: {
        id: 'pay-1',
        kind: 'renewal',
        amount: '449.00',
        transactionId: 'BKH5X0P3Z9',
        note: 'No money in the bKash statement',
        rejectedAt: ago(60 * MINUTE),
      },
      restoredAt: null,
    },
  };
}
