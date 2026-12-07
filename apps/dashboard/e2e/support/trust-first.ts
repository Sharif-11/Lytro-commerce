import { ONE_MONTH, STARTER } from './catalogue';
import { CHECKING_TOP_UP, NOTE, drawnPayments, payment, type PaymentFixture } from './payments';

// TRUST-FIRST-PAYMENTS (sketch D1 to D8): a trial shop's first Starter month, paid by Nagad and turned on at its TrxID
// while Lytro checks it; and the same payment rejected, the plan back as it was. Shared by trust-first.spec.ts and the
// compare pairs.

const MINUTE = 60 * 1000;
const ago = (ms: number): string => new Date(Date.now() - ms).toISOString();

export const TRUSTED_PLAN = payment({
  ...CHECKING_TOP_UP,
  id: 'pay_9f2kq7x1',
  kind: 'purchase',
  planId: STARTER,
  billingTermId: ONE_MONTH,
  billingTerm: { labelEn: '1 month', labelBn: '1 মাস', months: 1 },
  planName: 'Starter',
  amount: '449.00',
  status: 'pending',
  state: 'checking',
  transactionId: '9F2KQ7X1',
  senderNumber: '01711000231',
  payMethod: 'nagad',
  quotedAt: ago(5 * MINUTE),
  submittedAt: ago(3 * MINUTE),
  trustedAt: ago(3 * MINUTE),
});

export function trustedRejected(language: 'bn' | 'en'): PaymentFixture {
  return payment({
    ...TRUSTED_PLAN,
    state: 'rejected',
    status: 'rejected',
    note: NOTE[language],
    verifiedAt: ago(MINUTE),
  });
}

/** Billing's list with the trusted payment on top, the drawn ones after it. */
export function withTrusted(first: PaymentFixture): PaymentFixture[] {
  return [first, ...drawnPayments().slice(1)];
}
