import type { TrustedPayment } from '@lytronix/db';
import type {
  BillingPaymentState,
  PaymentCancelReason,
  GatewayResult,
  PaidByMethod,
  PaymentMethod,
  PaymentReviewReason,
  PlanPaymentKind,
  PlanPaymentPageFrom,
  PlanPaymentStatus,
  PlanOverLimit,
} from '@lytronix/validators';

export interface PlanPaymentRecord {
  id: string;
  tenantId: string;
  kind: PlanPaymentKind;
  planId: string | null;
  billingTermId: string | null;
  amount: string;
  creditAmount: string;
  /** PREPAID-PLAN PP-5/PP-8: the prepaid credits (taka) given when its money is checked -- never at a trusted TrxID. */
  prepaidCredit: string;
  /** OVER-QUOTA-ORDERS-DESIGN OQ-D2, RF-1: the fee for what the shop holds past the plan, as quoted; null when none. */
  overLimit: PlanOverLimit | null;
  quotedAt: Date;
  status: PlanPaymentStatus;
  senderNumber: string | null;
  transactionId: string | null;
  verifiedBy: string | null;
  verifiedAt: Date | null;
  /** BIL-19: when the shop submitted its transaction ID; null until it does. */
  submittedAt: Date | null;
  /** ADM-06, BIL-19: the operator's note on a rejection; null otherwise. */
  note: string | null;
  /** BIL-19: on a cancelled request, who closed it -- the shop, or its newer request of the same kind. */
  cancelReason: PaymentCancelReason | null;
  /** BIL-06 (Slice 5.6): what the seller says they sent; what a receipt or the operator says arrived; why it waits. */
  amountSent: string | null;
  amountArrived: string | null;
  reviewReason: PaymentReviewReason | null;
  /** ADM-14: marked "recorded by the platform". */
  recordedByPlatform: boolean;
  /** ADM-17, D8-15: the seller's screenshot of the payment, when they added one. */
  evidenceId: string | null;
  /** PAYMENT-PAGE-DESIGN §8: paying on the payment page, and bKash's own checkout when the way is automatic. */
  pageRef: string | null;
  pageExpiresAt: Date | null;
  pageFrom: PlanPaymentPageFrom | null;
  payMethod: PaymentMethod | null;
  idChanges: number;
  gatewayPaymentId: string | null;
  gatewayUrl: string | null;
  gatewayResult: GatewayResult | null;
  test: boolean;
  /**
   * TRUST-FIRST-PAYMENTS: turned on at its TrxID, before its check; what it changed; when the check settled it; and the
   * listener's 15-minute flag (TF-D10).
   */
  trustedAt: Date | null;
  trust: TrustedPayment | null;
  trustSettledAt: Date | null;
  smsMissingAt: Date | null;
  createdAt: Date;
}

/** BIL-02, BAL-03, ADM-17: what a seller's "I have paid" says; a screenshot is optional (D8-15). */
export interface WalletSubmission {
  transactionId: string;
  senderNumber: string;
  amountPaid: string;
  evidenceId?: string | null;
}

/** BIL-19: a payment as the shop reads it in Billing: its state, how it was paid, what it names, and its invoice. */
export interface TenantPaymentRecord extends PlanPaymentRecord {
  state: BillingPaymentState;
  /**
   * 'wallet' once a transaction ID was submitted, 'bank' when it was a bank transfer's reference, 'balance' when paid
   * from the balance, null before any.
   */
  method: PaidByMethod | null;
  planName: string | null;
  billingTerm: { labelEn: string; labelBn: string; months: number } | null;
  invoice: { id: string; number: number } | null;
  /** ADM-17, D8-15: when the seller's screenshot of it was sent; null when none was. */
  evidenceSentAt: Date | null;
  /** Slice 8.8 (the owner, 2026-11-11): the screenshot's type and size, which Billing shows; no file name is kept. */
  evidenceType: string | null;
  evidenceBytes: number | null;
}

/** BIL-19: the rejected or lapsed payment the shop should act on, as Home shows it. */
export interface PaymentNeedingAttention {
  id: string;
  kind: PlanPaymentKind;
  amount: string;
  state: BillingPaymentState;
  /** TRUST-FIRST-PAYMENTS: it was on before its check, so a rejection put the shop back. */
  trusted: boolean;
}

/** ADM-06: a payment as the operator's queue reads it, with its shop and the wallet a receipt says it arrived on. */
export type QueuedPlanPayment = PlanPaymentRecord & {
  shopName: string;
  shopSlug: string;
  wallet: PaymentMethod | null;
};
