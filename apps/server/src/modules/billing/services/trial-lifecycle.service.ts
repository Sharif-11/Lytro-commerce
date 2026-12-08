import { Inject, Injectable } from '@nestjs/common';
import { ActorType, AuditAction, AuditResult, TenantState } from '@lytronix/validators';
import { AuditService } from '../../audit/services/audit.service';
import { TenantService } from '../../tenancy/services/tenant.service';
import { CLOCK } from '../tokens';

/**
 * TRL-07 (replaced by PREPAID-PLAN §7): ends a trial that reached its `periodEnd` with no purchase into grace, with no data
 * loss -- nothing here ever touches a product, order or customer row, only the tenant's own plan/state
 * columns. Filtering by `state = Trial` is what excludes a tenant who already bought a plan during their
 * trial (TRL-06): a purchase moves state to Active before this ever runs, so there is nothing else to check.
 *
 * Called from `LifecycleTickWorker` on the same recurring 5-minute tick as `LifecycleService.runTick`
 * (D2-6) -- also callable directly, the SRS's own "JOB" verification type.
 */
@Injectable()
export class TrialLifecycleService {
  constructor(
    @Inject(TenantService) private readonly tenants: TenantService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(CLOCK) private readonly clock: () => Date,
  ) {}

  /**
   * PREPAID-PLAN §7 (TRL-07 replaced, the owner 2026-12-03): a trial that ended with no purchase goes into grace, on the
   * lapse ladder like any unpaid plan -- grace, then read-only with the storefront offline, locked, archived, deleted --
   * until the seller buys a plan. The trial's own end is the period end the ladder counts from; nothing becomes
   * pay-as-you-go any more. Returns how many trials ended, for the caller to log.
   */
  async convertExpiredTrials(): Promise<number> {
    const now = this.clock();
    const expiredIds = await this.tenants.runStandalone((tx) =>
      this.tenants.findExpiredTrialIds(tx, now),
    );

    for (const tenantId of expiredIds) {
      await this.tenants.runStandalone(async (tx) => {
        await this.tenants.setLifecycleState(tx, tenantId, TenantState.Grace, now);
        await this.audit.record(tx, {
          tenantId,
          actorType: ActorType.System,
          actorId: null,
          action: AuditAction.LifecycleStateChanged,
          targetType: 'tenant',
          targetId: tenantId,
          result: AuditResult.Success,
          summary: { from: TenantState.Trial, to: TenantState.Grace, reason: 'trial_ended' },
        });
      });
    }

    return expiredIds.length;
  }
}
