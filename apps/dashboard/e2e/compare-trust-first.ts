import type { Language, ShopState } from './support/mock-api';
import { TRUSTED_PLAN, trustedRejected, withTrusted } from './support/trust-first';

// TRUST-FIRST-PAYMENTS (sketch D1 to D8): the built screens beside the prototype's "Trust first" group, wired into
// compare.spec.ts's pairs.

/** The fields of compare.spec.ts's Pair these use. */
interface TrustPair {
  name: string;
  screen: string;
  device: 'phone' | 'tablet' | 'desktop';
  language: Language;
  path: string;
  state?: ShopState;
}

const pair = (
  screen: string,
  path: string,
  state: ShopState,
  language: Language = 'bn',
  device: TrustPair['device'] = 'phone',
): TrustPair => ({ name: screen, screen, device, language, path, state });

export function trustFirstPairs(): TrustPair[] {
  const on = { money: { payments: withTrusted(TRUSTED_PLAN) } };
  const back = { money: { payments: withTrusted(trustedRejected('bn')) } };
  return [
    pair('tf-return', '/plan?session_id=pay_9f2kq7x1&status=trusted', on),
    pair('tf-plan-on', '/plan', on),
    pair('tf-billing', `/billing/${TRUSTED_PLAN.id}`, on),
    pair('tf-billing', `/billing/${TRUSTED_PLAN.id}`, on, 'en', 'desktop'),
    pair('tf-plan-rejected', '/plan', back),
    pair('tf-billing-rejected', `/billing/${TRUSTED_PLAN.id}`, back),
    pair('tf-home-rejected', '', {
      money: {
        payments: withTrusted(trustedRejected('bn')),
        needing: {
          id: TRUSTED_PLAN.id,
          kind: 'purchase',
          amount: '449.00',
          state: 'rejected',
          trusted: true,
        },
      },
    }),
  ];
}
