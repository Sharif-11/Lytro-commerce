import { sql } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import {
  GatewayResult,
  PaymentCancelReason,
  PlanPaymentKind,
  PlanPaymentPageFrom,
  PlanPaymentStatus,
  type PaymentMethod,
  type PaymentReviewReason,
  type PlanOverLimit,
} from '@lytronix/validators';
import { control, createdAt } from '../shared';
import { billingTerms } from './billing-terms';
import type { ManualEntryBefore } from './manual-payment-entries';
import { paymentEvidence } from './payment-evidence';
import { plans } from './plans';
import { tenants } from './tenancy';

// D2-1: a plan purchase, renewal, upgrade or balance top-up's confirmation row. Deliberately control-schema,
// not the tenant-schema tenant.payment_sessions/payments Phase 5 builds against tenant.orders -- a plan
// payment is the tenant paying the platform, not a shopper's checkout. Today's verified/rejected transition
// is an operator action (the /operator/payment-queue approve/reject pair) standing in for Phase 5's real
// hosted-page/gateway verification; only the confirmation trigger changes later, not this table's shape.
export const planPayments = control.table(
  'plan_payments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    kind: text('kind').$type<PlanPaymentKind>().notNull(),
    planId: uuid('plan_id').references(() => plans.id), // null for a top_up
    billingTermId: uuid('billing_term_id').references(() => billingTerms.id), // null for a top_up
    amount: numeric('amount', { precision: 10, scale: 2 }).notNull(), // BIL-09: the quoted price, held 30 min
    creditAmount: numeric('credit_amount', { precision: 10, scale: 2 }).notNull().default('0'),
    // PREPAID-PLAN PP-5/PP-8: the prepaid credits (in taka) this payment adds when its money is checked -- worked out when it
    // was quoted, from the plan's fee and the term. 0 for a plan with no credit, a top-up, an upgrade and an add-on.
    prepaidCredit: numeric('prepaid_credit', { precision: 10, scale: 2 }).notNull().default('0'),
    // OVER-QUOTA-ORDERS-DESIGN OQ-D2, RF-1: what this renewal or plan charges for the products, MB and seats held past the
    // plan, counted when it was quoted; and the whole taka of it in `amount` when credits didn't cover it (OQ-D4). Null
    // when nothing was past the plan.
    overLimit: jsonb('over_limit').$type<PlanOverLimit>(),
    quotedAt: timestamp('quoted_at', { withTimezone: true }).notNull().defaultNow(),
    status: text('status').$type<PlanPaymentStatus>().notNull().default(PlanPaymentStatus.Pending),
    senderNumber: text('sender_number'),
    transactionId: text('transaction_id'),
    verifiedBy: uuid('verified_by'), // operator account id
    // When it was decided: approved, paid from the balance, or rejected (BIL-19 reads it as the decision's time).
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    // BIL-19: when the shop submitted its transaction ID, and the operator's note on a rejection (ADM-06).
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    note: text('note'),
    // BIL-19: on a `cancelled` row, who closed it -- the shop, or its newer request of the same kind.
    cancelReason: text('cancel_reason').$type<PaymentCancelReason>(),
    // BIL-06 (Slice 5.6, agreed 2026-11-03): what the seller says they sent; what a receipt or the operator says arrived; and
    // why a receipt sent it to the operator.
    amountSent: numeric('amount_sent', { precision: 10, scale: 2 }),
    amountArrived: numeric('amount_arrived', { precision: 10, scale: 2 }),
    reviewReason: text('review_reason').$type<PaymentReviewReason>(),
    // ADM-14: marked "recorded by the platform": the operator's manual entry, not the shop's own payment.
    recordedByPlatform: boolean('recorded_by_platform').notNull().default(false),
    // ADM-17, D8-15: the seller's screenshot of the payment, when they added one.
    evidenceId: uuid('evidence_id').references(() => paymentEvidence.id),
    // PAYMENT-PAGE-DESIGN §8 (2026-11-09): paying on the payment page -- its address, when it runs out and where in the dashboard it
    // returns to; the wallet picked; how many times the ID was corrected (PAY-07); and bKash's own checkout, if the way is automatic.
    pageRef: varchar('page_ref', { length: 32 }),
    pageExpiresAt: timestamp('page_expires_at', { withTimezone: true }),
    pageFrom: text('page_from').$type<PlanPaymentPageFrom>(),
    payMethod: text('pay_method').$type<PaymentMethod>(),
    idChanges: integer('id_changes').notNull().default(0),
    gatewayPaymentId: text('gateway_payment_id'),
    gatewayUrl: text('gateway_url'),
    gatewayResult: text('gateway_result').$type<GatewayResult>(),
    test: boolean('test').notNull().default(false),
    // TRUST-FIRST-PAYMENTS (the owner, 2026-12-07): turned on when the seller typed the TrxID, before its check (TF-D1); what
    // the shop stood at before and what it was given, to confirm or undo it; when the check settled it, without which no
    // release that doesn't know trust first may verify or reject it (the guard trigger); and the listener's 15-minute flag.
    trustedAt: timestamp('trusted_at', { withTimezone: true }),
    trust: jsonb('trust').$type<TrustedPayment>(),
    trustSettledAt: timestamp('trust_settled_at', { withTimezone: true }),
    smsMissingAt: timestamp('sms_missing_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    // BIL-07: a transaction ID belongs to one payment -- but a rejected payment lets go of it, so the shop can submit
    // the same ID again once support's note is dealt with (decided 2026-10-23). An approval locks it for good in
    // used_transaction_ids. A reversed manual entry lets go of it too, for another manual entry only (D8-56).
    uniqueIndex('plan_payments_transaction_id_idx')
      .on(t.transactionId)
      .where(sql`${t.transactionId} IS NOT NULL AND ${t.status} NOT IN ('rejected', 'reversed')`),
    // UPG-08: one open upgrade per shop, held by the database so two taps at once cannot both open one.
    uniqueIndex('plan_payments_one_open_upgrade_idx')
      .on(t.tenantId)
      .where(sql`${t.kind} = 'upgrade' AND ${t.status} IN ('pending', 'needs_review')`),
    uniqueIndex('plan_payments_page_ref_idx')
      .on(t.pageRef)
      .where(sql`${t.pageRef} IS NOT NULL`),
    // VER-09: the minute pass -- bKash checkouts that ran out with no return.
    index('plan_payments_gateway_due_idx')
      .on(t.pageExpiresAt)
      .where(
        sql`${t.gatewayPaymentId} IS NOT NULL AND ${t.status} = 'pending' AND ${t.transactionId} IS NULL`,
      ),
    // BIL-19: a shop's payments, newest first.
    index('plan_payments_tenant_quoted_idx').on(t.tenantId, t.quotedAt),
  ],
);

/**
 * TRUST-FIRST-PAYMENTS §6: what a trusted payment changed. `before` is the shop as it stood (a manual entry's own shape, so
 * one undo puts both back); `after` the plan and period it was given, null for an add-on bought on its own; and that add-on's
 * purchase, null for a plan.
 */
export interface TrustedPayment {
  before: ManualEntryBefore | null;
  after: { planId: string; periodStart: string; periodEnd: string } | null;
  addonPurchaseId: string | null;
}

export type SelectPlanPayment = typeof planPayments.$inferSelect;
export type InsertPlanPayment = typeof planPayments.$inferInsert;

// BIL-07/BAL-05/PAY-16: a transaction ID, once used anywhere on the platform, is unusable forever -- even
// after the tenant that first used it is hard-deleted (LIF-19), so this table is append-only and excluded
// from tenant deletion (DAT-15). tenant_id is kept for audit only, deliberately not a foreign key.
export const usedTransactionIds = control.table('used_transaction_ids', {
  transactionId: text('transaction_id').primaryKey(),
  firstUsedAt: timestamp('first_used_at', { withTimezone: true }).notNull().defaultNow(),
  tenantId: uuid('tenant_id').notNull(),
});

export type SelectUsedTransactionId = typeof usedTransactionIds.$inferSelect;
export type InsertUsedTransactionId = typeof usedTransactionIds.$inferInsert;
