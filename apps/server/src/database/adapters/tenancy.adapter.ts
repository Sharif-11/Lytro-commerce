import type { PayAsYouGoShopRow } from '@lytronix/db';
import type { PlanStanding } from '@lytronix/db';
import { Inject, Injectable } from '@nestjs/common';
import {
  AddonPurchaseRepository,
  PAYG_PLAN_NAME,
  SlugRepository,
  TenantRepository,
  TRIAL_PLAN_NAME,
  TransactionRunner,
  type BalanceRow,
  type BillingInfoRow,
  type ContactDetailsRow,
  type DeletedShopRow,
  type LapsingCandidateRow,
  type LifecycleFactsRow,
  type StageLengthsSnapshot,
  type PaygCandidateRow,
  type PlanSnapshotRow,
  type RevocationCandidateRow,
  type TenantOperatorFactsRow,
  type TenantSearchRow,
  type Transaction,
} from '@lytronix/db';
import {
  CUSTOM_DOMAIN_FEATURE,
  featureOn,
  TenantSort,
  type KeptOverLimit,
  type TenantState,
} from '@lytronix/validators';
import { UniqueViolation } from '../../common/errors/unique-violation';
import type { CachedTenant } from '../../modules/tenancy/types/cached-tenant';
import type { TenantDirectory } from '../../modules/tenancy/ports/tenant-directory';
import type { SlugAvailability } from '../../modules/tenancy/ports/slug-availability';
import type {
  TenantSearchCursor,
  TenantSearchFilters,
  TenantSearchPage,
  TenantSummaryStore,
} from '../../modules/tenancy/ports/tenant-summary-store';
import type { TenantSummary } from '../../modules/tenancy/types/tenant-summary';
import type { TenantStore } from '../../modules/tenancy/ports/tenant-store';
import { DatabaseService } from '../database.service';

/** Host lookups for the resolver (TEN-7a). */
@Injectable()
export class DrizzleTenantDirectory implements TenantDirectory {
  constructor(
    @Inject(DatabaseService) private readonly database: Pick<DatabaseService, 'handle'>,
    @Inject(TenantRepository) private readonly tenants: TenantRepository,
    @Inject(AddonPurchaseRepository) private readonly addonPurchases: AddonPurchaseRepository,
  ) {}

  findBySlug(slug: string): Promise<CachedTenant | null> {
    return this.tenants.findBySlug(this.database.handle.db, slug);
  }

  /** TEN-24, DWN-10: an active domain answers for its shop only while the shop's plan (or an add-on) includes one. */
  async findByActiveDomain(hostname: string): Promise<CachedTenant | null> {
    const db = this.database.handle.db;
    const tenant = await this.tenants.findByActiveDomain(db, hostname);
    if (!tenant) return null;
    const info = await this.tenants.findBillingInfo(db, tenant.id);
    const active = await this.addonPurchases.listActive(db, tenant.id);
    return featureOn(CUSTOM_DOMAIN_FEATURE, { features: info?.featureSnapshot ?? null, active })
      ? tenant
      : null;
  }
}

/** Slug availability: taken by a shop, or reserved (AUTH-11, TEN-26). */
@Injectable()
export class DrizzleSlugAvailability implements SlugAvailability {
  constructor(
    @Inject(DatabaseService) private readonly database: Pick<DatabaseService, 'handle'>,
    @Inject(SlugRepository) private readonly slugs: SlugRepository,
  ) {}

  findUnavailable(slugs: string[]): Promise<Set<string>> {
    return this.slugs.findUnavailable(this.database.handle.db, slugs);
  }
}

/** Shop rows, written inside the caller's transaction. A duplicate address becomes UniqueViolation('address'). */
@Injectable()
export class DrizzleTenantStore implements TenantStore {
  constructor(
    @Inject(DatabaseService) private readonly database: Pick<DatabaseService, 'handle'>,
    @Inject(TenantRepository) private readonly tenants: TenantRepository,
    @Inject(TransactionRunner) private readonly transactions: TransactionRunner,
  ) {}

  run<T>(work: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.transactions.run(this.database.handle.db, work);
  }

  findTrialPlan(tx: Transaction): Promise<PlanSnapshotRow | null> {
    return this.tenants.findPlanByName(tx, TRIAL_PLAN_NAME, false);
  }

  findPayAsYouGoPlan(tx: Transaction): Promise<PlanSnapshotRow | null> {
    return this.tenants.findPlanByName(tx, PAYG_PLAN_NAME, false);
  }

  findExpiredTrialIds(tx: Transaction, now: Date): Promise<string[]> {
    return this.tenants.findExpiredTrialIds(tx, now);
  }

  planStanding(tx: Transaction, tenantId: string) {
    return this.tenants.planStanding(tx, tenantId);
  }

  restorePlanStanding(tx: Transaction, tenantId: string, standing: PlanStanding): Promise<void> {
    return this.tenants.restorePlanStanding(tx, tenantId, standing);
  }

  findBillingInfo(tx: Transaction, tenantId: string): Promise<BillingInfoRow | null> {
    return this.tenants.findBillingInfo(tx, tenantId);
  }

  trustRestoredAt(tx: Transaction, tenantId: string): Promise<Date | null> {
    return this.tenants.trustRestoredAt(tx, tenantId);
  }

  restoreTrust(tx: Transaction, tenantId: string, at: Date): Promise<void> {
    return this.tenants.restoreTrust(tx, tenantId, at);
  }

  extendPeriod(
    tx: Transaction,
    tenantId: string,
    periodEnd: Date,
    restore: boolean,
  ): Promise<void> {
    return this.tenants.extendPeriod(tx, tenantId, periodEnd, restore);
  }

  async insertTenant(
    tx: Transaction,
    values: Parameters<TenantStore['insertTenant']>[1],
  ): Promise<string> {
    try {
      return await this.tenants.insert(tx, values);
    } catch (error) {
      if (this.transactions.isUniqueViolation(error, 'tenants_slug')) {
        throw new UniqueViolation('address');
      }
      // TEN-15: the identity already holds a live shop -- a race the create-shop check lost.
      if (this.transactions.isUniqueViolation(error, 'tenants_owner_identity_live')) {
        throw new UniqueViolation('phone');
      }
      throw error;
    }
  }

  lockBalanceForUpdate(tx: Transaction, tenantId: string): Promise<BalanceRow | null> {
    return this.tenants.lockBalanceForUpdate(tx, tenantId);
  }

  findBalance(tx: Transaction, tenantId: string): Promise<BalanceRow | null> {
    return this.tenants.findBalance(tx, tenantId);
  }

  setBalanceFrozen(tx: Transaction, tenantId: string, frozen: boolean): Promise<void> {
    return this.tenants.setBalanceFrozen(tx, tenantId, frozen);
  }

  removeSampleProducts(tx: Transaction, tenantId: string): Promise<boolean> {
    return this.tenants.removeSampleProducts(tx, tenantId);
  }

  markStorefrontActivated(tx: Transaction, tenantId: string, at: Date): Promise<boolean> {
    return this.tenants.markStorefrontActivated(tx, tenantId, at);
  }

  markPaidShopsActivated(tx: Transaction, minTopUp: number, at: Date): Promise<string[]> {
    return this.tenants.markPaidShopsActivated(tx, minTopUp, at);
  }

  findTrialsToWarn(
    tx: Transaction,
    now: Date,
    horizon: Date,
  ): Promise<{ id: string; periodEnd: Date }[]> {
    return this.tenants.findTrialsToWarn(tx, now, horizon);
  }

  listPayAsYouGo(tx: Transaction): Promise<PayAsYouGoShopRow[]> {
    return this.tenants.listPayAsYouGo(tx);
  }

  setApiMonthlyCap(tx: Transaction, tenantId: string, cap: string): Promise<void> {
    return this.tenants.setApiMonthlyCap(tx, tenantId, cap);
  }

  applyPlanAssignment(
    tx: Transaction,
    tenantId: string,
    values: Parameters<TenantStore['applyPlanAssignment']>[2],
  ): Promise<void> {
    return this.tenants.applyPlanAssignment(tx, tenantId, values);
  }

  setAutoRenew(tx: Transaction, tenantId: string, enabled: boolean): Promise<void> {
    return this.tenants.setAutoRenew(tx, tenantId, enabled);
  }

  setPackAutoBuy(
    tx: Transaction,
    tenantId: string,
    values: { autoBuyRequests: boolean },
  ): Promise<void> {
    return this.tenants.setPackAutoBuy(tx, tenantId, values);
  }

  setOverLimit(
    tx: Transaction,
    tenantId: string,
    values: {
      autoUnlockOverQuota?: boolean;
      autoPayStorage?: boolean;
    },
  ): Promise<void> {
    return this.tenants.setOverLimit(tx, tenantId, values);
  }

  keptOverLimit(tx: Transaction, tenantId: string): Promise<Required<KeptOverLimit>> {
    return this.tenants.keptOverLimit(tx, tenantId);
  }

  setKeptOverLimit(tx: Transaction, tenantId: string, kept: KeptOverLimit): Promise<void> {
    return this.tenants.setKeptOverLimit(tx, tenantId, kept);
  }

  setRetentionFloor(
    tx: Transaction,
    tenantId: string,
    floor: { days: number; until: Date },
  ): Promise<void> {
    return this.tenants.setRetentionFloor(tx, tenantId, floor);
  }

  setDowngraded(
    tx: Transaction,
    tenantId: string,
    at: Date,
    overLimit: readonly string[],
  ): Promise<void> {
    return this.tenants.setDowngraded(tx, tenantId, at, overLimit);
  }

  listDowngradeWarningsDue(tx: Transaction, before: Date): Promise<string[]> {
    return this.tenants.listDowngradeWarningsDue(tx, before);
  }

  setDowngradeFinalWarning(tx: Transaction, tenantId: string, at: Date): Promise<void> {
    return this.tenants.setDowngradeFinalWarning(tx, tenantId, at);
  }

  touchActivity(tx: Transaction, tenantId: string, at: Date): Promise<void> {
    return this.tenants.touchActivity(tx, tenantId, at);
  }

  setLifecycleState(
    tx: Transaction,
    tenantId: string,
    state: TenantState,
    at: Date,
  ): Promise<void> {
    return this.tenants.setLifecycleState(tx, tenantId, state, at);
  }

  returnToPayAsYouGo(tx: Transaction, tenantId: string, at: Date): Promise<void> {
    return this.tenants.returnToPayAsYouGo(tx, tenantId, at);
  }

  setLapseScheduleSnapshot(
    tx: Transaction,
    tenantId: string,
    snapshot: StageLengthsSnapshot,
  ): Promise<void> {
    return this.tenants.setLapseScheduleSnapshot(tx, tenantId, snapshot);
  }

  setSuspension(tx: Transaction, tenantId: string, reason: string, at: Date): Promise<void> {
    return this.tenants.setSuspension(tx, tenantId, reason, at);
  }

  clearSuspension(tx: Transaction, tenantId: string): Promise<void> {
    return this.tenants.clearSuspension(tx, tenantId);
  }

  setCancellation(tx: Transaction, tenantId: string, cancelledAt: Date | null): Promise<void> {
    return this.tenants.setCancellation(tx, tenantId, cancelledAt);
  }

  beginErasure(tx: Transaction, tenantId: string, at: Date): Promise<void> {
    return this.tenants.beginErasure(tx, tenantId, at);
  }

  markDeleted(tx: Transaction, tenantId: string, at: Date): Promise<void> {
    return this.tenants.markDeleted(tx, tenantId, at);
  }

  findUnfinishedErasures(tx: Transaction): Promise<string[]> {
    return this.tenants.findUnfinishedErasures(tx);
  }

  findRevocationCandidates(tx: Transaction, now: Date): Promise<RevocationCandidateRow[]> {
    return this.tenants.findRevocationCandidates(tx, now);
  }

  revokeExpiredTenant(tx: Transaction, tenantId: string, mangledSlug: string): Promise<void> {
    return this.tenants.revokeExpiredTenant(tx, tenantId, mangledSlug);
  }

  findLapsingCandidates(tx: Transaction, now: Date): Promise<LapsingCandidateRow[]> {
    return this.tenants.findLapsingCandidates(tx, now);
  }

  findLifecycleFacts(tx: Transaction, tenantId: string): Promise<LifecycleFactsRow | null> {
    return this.tenants.findLifecycleFacts(tx, tenantId);
  }

  findUpcomingRenewalCandidates(
    tx: Transaction,
    now: Date,
    horizon: Date,
  ): Promise<LapsingCandidateRow[]> {
    return this.tenants.findUpcomingRenewalCandidates(tx, now, horizon);
  }

  findPaygInactiveCandidates(tx: Transaction): Promise<PaygCandidateRow[]> {
    return this.tenants.findPaygInactiveCandidates(tx);
  }

  findPaygArchivedCandidates(tx: Transaction): Promise<PaygCandidateRow[]> {
    return this.tenants.findPaygArchivedCandidates(tx);
  }

  findDeletedShopsOf(tx: Transaction, subscriberId: string): Promise<DeletedShopRow[]> {
    return this.tenants.findDeletedShopsOf(tx, subscriberId);
  }

  findContactDetails(tx: Transaction, tenantId: string): Promise<ContactDetailsRow | null> {
    return this.tenants.findContactDetails(tx, tenantId);
  }

  updateContactDetails(
    tx: Transaction,
    tenantId: string,
    values: Partial<ContactDetailsRow>,
  ): Promise<void> {
    return this.tenants.updateContactDetails(tx, tenantId, values);
  }

  setBusinessType(tx: Transaction, tenantId: string, businessType: string | null): Promise<void> {
    return this.tenants.setBusinessType(tx, tenantId, businessType);
  }
}

/** Shop summaries for the dashboard (AUTH-22, AUTH-23), plus the operator's own search (LIF-24). */
@Injectable()
export class DrizzleTenantSummaryStore implements TenantSummaryStore {
  constructor(
    @Inject(DatabaseService) private readonly database: Pick<DatabaseService, 'handle'>,
    @Inject(TenantRepository) private readonly tenants: TenantRepository,
  ) {}

  findSummary(tenantId: string): Promise<TenantSummary | null> {
    return this.tenants.findSummaryById(this.database.handle.db, tenantId);
  }

  findSummaryBySlug(slug: string): Promise<TenantSummary | null> {
    return this.tenants.findSummaryBySlug(this.database.handle.db, slug);
  }

  operatorFacts(tenantId: string): Promise<TenantOperatorFactsRow | null> {
    return this.tenants.findOperatorFacts(this.database.handle.db, tenantId);
  }

  async search(
    filters: TenantSearchFilters,
    sort: TenantSort,
    cursor: TenantSearchCursor | null,
    limit: number,
  ): Promise<TenantSearchPage> {
    // One extra row decides whether a next page exists, without a second round trip (never OFFSET) --
    // the same trick AuditService.list uses for the activity log.
    const rows = await this.tenants.search(
      this.database.handle.db,
      filters,
      sort,
      cursor,
      limit + 1,
    );
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const last = page[page.length - 1];
    const nextCursor = hasMore && last ? this.cursorAt(sort, last) : null;
    // Each row's sort key rides along to the response, whose schema leaves it out.
    return { entries: page, nextCursor };
  }

  /** Where the next page starts: the last row's key in the list's own order. */
  private cursorAt(sort: TenantSort, row: TenantSearchRow): TenantSearchCursor {
    if (sort === TenantSort.Name) return { sort, name: row.sortName, id: row.id };
    if (sort === TenantSort.PeriodEnd) return { sort, periodEnd: row.periodEnd, id: row.id };
    return { sort: TenantSort.Newest, createdAt: row.createdAt, id: row.id };
  }
}
