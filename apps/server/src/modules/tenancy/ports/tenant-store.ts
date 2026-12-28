import type { PayAsYouGoShopRow } from '@lytronix/db';
import type { PlanStanding } from '@lytronix/db';
import type {
  BalanceRow,
  BillingInfoRow,
  ContactDetailsRow,
  DeletedShopRow,
  LapsingCandidateRow,
  LifecycleFactsRow,
  NewTenantValues,
  PaygCandidateRow,
  PlanSnapshotRow,
  RevocationCandidateRow,
  StageLengthsSnapshot,
  Transaction,
} from '@lytronix/db';
import type { KeptOverLimit, PlanLimits, TenantState } from '@lytronix/validators';

// Shop rows and the Trial/Pay-as-you-go plans, written inside the caller's transaction. Implemented in
// database/adapters.
export interface TenantStore {
  /** Opens a transaction for a caller that doesn't have one yet. control.tenants has no RLS, so no tenant
   * context to set -- this is a plain transaction, unlike balance's tenant-scoped `run`. */
  run<T>(work: (tx: Transaction) => Promise<T>): Promise<T>;
  /** D3, TRL-03: the plan a new shop starts on, with what it snapshots (PLN-05). */
  findTrialPlan(tx: Transaction): Promise<PlanSnapshotRow | null>;
  /** TRL-07: the plan a trial converts to at day 30 with no purchase. */
  findPayAsYouGoPlan(tx: Transaction): Promise<PlanSnapshotRow | null>;
  /** TRL-07: trials whose period has ended with no purchase. */
  findExpiredTrialIds(tx: Transaction, now: Date): Promise<string[]>;
  /** BIL-10/11: a transaction-scoped read for a purchase/renewal confirmation's extend-vs-restart decision. */
  findBillingInfo(tx: Transaction, tenantId: string): Promise<BillingInfoRow | null>;
  /** TRUST-FIRST-PAYMENTS TF-D7: when Lytro last turned trust first back on for the shop, and doing it. */
  trustRestoredAt(tx: Transaction, tenantId: string): Promise<Date | null>;
  restoreTrust(tx: Transaction, tenantId: string, at: Date): Promise<void>;
  /** ADM-04, D8-12: the shop's period ends later; `restore` brings a lapsed shop back to active. */
  extendPeriod(tx: Transaction, tenantId: string, periodEnd: Date, restore: boolean): Promise<void>;
  insertTenant(tx: Transaction, values: NewTenantValues): Promise<string>;
  /** Locks the tenant's balance row for the rest of the transaction (BAL-11). Null if the tenant does not exist. */
  lockBalanceForUpdate(tx: Transaction, tenantId: string): Promise<BalanceRow | null>;
  /** BAL-01: the balance as last committed, without a lock. Null if the tenant does not exist. */
  findBalance(tx: Transaction, tenantId: string): Promise<BalanceRow | null>;
  /** BAL-07/08/09: freezes or unfreezes the balance without touching its amount. */
  setBalanceFrozen(tx: Transaction, tenantId: string, frozen: boolean): Promise<void>;
  /** ADM-15, D8-48: everything a plan payment changes on a shop, held for the rest of the transaction. */
  planStanding(tx: Transaction, tenantId: string): Promise<PlanStanding | null>;
  restorePlanStanding(tx: Transaction, tenantId: string, standing: PlanStanding): Promise<void>;
  /** ONBOARDING-FLOW-DESIGN §7.2: takes the sample products out of the seller's preview, for good; true when removed. */
  removeSampleProducts(tx: Transaction, tenantId: string): Promise<boolean>;
  /** PYG-25 (PF-13): marks the storefront activated, once; true when this call marked it. */
  markStorefrontActivated(tx: Transaction, tenantId: string, at: Date): Promise<boolean>;
  /** PYG-25 (PF-13, PFQ-9): marks activated every shop that already paid; the ids marked. */
  markPaidShopsActivated(tx: Transaction, minTopUp: number, at: Date): Promise<string[]>;
  /** PYG-25 (PF-13): the trials ending before the horizon that would pause on pay-as-you-go. */
  findTrialsToWarn(
    tx: Transaction,
    now: Date,
    horizon: Date,
  ): Promise<{ id: string; periodEnd: Date }[]>;
  /** PYG-26 (PF-14): every live pay-as-you-go shop, for the day's API charge. */
  listPayAsYouGo(tx: Transaction): Promise<PayAsYouGoShopRow[]>;
  /** PYG-26 (PF-36): the shop's API spending cap a cycle. */
  setApiMonthlyCap(tx: Transaction, tenantId: string, cap: string): Promise<void>;
  /** PLN-17/TRL-07: activates a plan assignment with a normal snapshot; `state` is the caller's to decide. */
  applyPlanAssignment(
    tx: Transaction,
    tenantId: string,
    values: {
      planId: string;
      planSnapshot: PlanLimits;
      // PLN-05: the rest of the purchase snapshot ("plan ID and version, all limits and features"),
      // frozen alongside planSnapshot.
      planVersionSnapshot: number;
      featureSnapshot: Record<string, boolean>;
      periodStart: Date;
      periodEnd: Date | null;
      state: TenantState;
      billingTermId?: string | null;
    },
  ): Promise<void>;
  /** BIL-17: toggles the owner's own "renew automatically from balance" setting. */
  setAutoRenew(tx: Transaction, tenantId: string, enabled: boolean): Promise<void>;
  setPackAutoBuy(
    tx: Transaction,
    tenantId: string,
    values: { autoBuyRequests: boolean },
  ): Promise<void>;
  /** OQ-8, OQ-S4: the shop's switches past its limits. */
  setOverLimit(
    tx: Transaction,
    tenantId: string,
    values: {
      autoUnlockOverQuota?: boolean;
      autoPayStorage?: boolean;
    },
  ): Promise<void>;
  /** OQ-D11: what the shop keeps past its plan's limits since the operator lowered them; nothing kept is 0. */
  keptOverLimit(tx: Transaction, tenantId: string): Promise<Required<KeptOverLimit>>;
  /** OQ-D11: sets what the shop keeps past the limits named. */
  setKeptOverLimit(tx: Transaction, tenantId: string, kept: KeptOverLimit): Promise<void>;
  /** DWN-11: protects the tenant's pre-downgrade retention until `until`. */
  setRetentionFloor(
    tx: Transaction,
    tenantId: string,
    floor: { days: number; until: Date },
  ): Promise<void>;
  /** DWN-12: records the downgrade that just took effect, and the limits it left the shop over. */
  setDowngraded(
    tx: Transaction,
    tenantId: string,
    at: Date,
    overLimit: readonly string[],
  ): Promise<void>;
  /** DWN-14: the shops whose downgrade took effect by `before` and have had no final warning yet. */
  listDowngradeWarningsDue(tx: Transaction, before: Date): Promise<string[]>;
  setDowngradeFinalWarning(tx: Transaction, tenantId: string, at: Date): Promise<void>;
  /** D2-11: moves the cached last-activity timestamp. The balance itself moves only through a ledger entry. */
  touchActivity(tx: Transaction, tenantId: string, at: Date): Promise<void>;
  /** LIF-03/04/23, PYG-09: the state write; entering `archived` records `at`. Plan, period and balance are untouched. */
  setLifecycleState(tx: Transaction, tenantId: string, state: TenantState, at: Date): Promise<void>;
  /** PYG-09, LIF-24: back on pay-as-you-go after a suspension archived it, the idle clock restarting at `at`. */
  returnToPayAsYouGo(tx: Transaction, tenantId: string, at: Date): Promise<void>;
  /** LIF-26: freezes today's stage lengths onto the tenant the first tick it's found lapsing. */
  setLapseScheduleSnapshot(
    tx: Transaction,
    tenantId: string,
    snapshot: StageLengthsSnapshot,
  ): Promise<void>;
  /** LIF-24: an operator closing the public/dashboard side for cause, independent of `state` (checked directly). */
  setSuspension(tx: Transaction, tenantId: string, reason: string, at: Date): Promise<void>;
  /** LIF-15/24: lifts a suspension -- restore (any plan activation) and operator restore both call this. */
  clearSuspension(tx: Transaction, tenantId: string): Promise<void>;
  /** LIF-01: sets or clears the owner's own non-renewal intent; the state machine never reads this. */
  setCancellation(tx: Transaction, tenantId: string, cancelledAt: Date | null): Promise<void>;
  /** LIF-19, ADM-13: a deletion's point of no return, under the shop's row lock, before anything is deleted. */
  beginErasure(tx: Transaction, tenantId: string, at: Date): Promise<void>;
  /** LIF-19: the deletion job's own state/marker write, after the business-data deletion step. */
  markDeleted(tx: Transaction, tenantId: string, at: Date): Promise<void>;
  /** LIF-19: the shops whose deletion began and stopped before its last step. */
  findUnfinishedErasures(tx: Transaction): Promise<string[]>;
  /** LIF-21: deleted tenants whose 30-day subdomain reservation has lapsed and whose slug isn't already revoked. */
  findRevocationCandidates(tx: Transaction, now: Date): Promise<RevocationCandidateRow[]>;
  /** LIF-21: frees the literal slug string for reuse and clears the rest of the shop's identity/contact
   * fields -- everything LIF-20's survivor list (plan, payment history, invoices, balance) doesn't depend on. */
  revokeExpiredTenant(tx: Transaction, tenantId: string, mangledSlug: string): Promise<void>;
  /** LIF-03/04: every tenant whose lifecycle state is derived from a running period, not yet deleted. */
  findLapsingCandidates(tx: Transaction, now: Date): Promise<LapsingCandidateRow[]>;
  /** BIL-14: still-`active` tenants whose period ends within [now, horizon]. */
  findUpcomingRenewalCandidates(
    tx: Transaction,
    now: Date,
    horizon: Date,
  ): Promise<LapsingCandidateRow[]>;
  /** PYG-21: every pay-as-you-go tenant, not yet deleted -- the 23/30-day thresholds are the service's job. */
  findPaygInactiveCandidates(tx: Transaction): Promise<PaygCandidateRow[]>;
  /** PYG-21/LIF-19: tenants already archived by the inactivity pass, awaiting their own day-60 deletion. */
  findPaygArchivedCandidates(tx: Transaction): Promise<PaygCandidateRow[]>;
  /** LIF-12, LIF-19: one shop's lifecycle facts, for the date its business data would be deleted. */
  findLifecycleFacts(tx: Transaction, tenantId: string): Promise<LifecycleFactsRow | null>;
  /** LIF-20/21: an account's deleted shops, with whatever balance each still holds. */
  findDeletedShopsOf(tx: Transaction, subscriberId: string): Promise<DeletedShopRow[]>;
  /** TEN-30: the owner's own contact phone/email/business address. */
  findContactDetails(tx: Transaction, tenantId: string): Promise<ContactDetailsRow | null>;
  /** TEN-30: updates whichever fields the caller sent; an omitted key leaves its current value untouched. */
  updateContactDetails(
    tx: Transaction,
    tenantId: string,
    values: Partial<ContactDetailsRow>,
  ): Promise<void>;
  /** PST-01: sets the shop's business type, or clears it with null. */
  setBusinessType(tx: Transaction, tenantId: string, businessType: string | null): Promise<void>;
}
