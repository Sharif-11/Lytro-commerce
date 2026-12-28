import { Inject, Injectable } from '@nestjs/common';
import type { Transaction } from '@lytronix/db';
import {
  ActorType,
  AuditAction,
  AuditResult,
  PlatformActorType,
  PlatformAuditAction,
  TenantState,
  FieldProblemCode,
} from '@lytronix/validators';
import { ApiError, FieldsError } from '../../../common/api-error';
import { AuditService } from '../../audit/services/audit.service';
import { PlanStarted } from './plan-started';
import { PlatformAuditService } from '../../audit/services/platform-audit.service';
import { TenantService } from '../../tenancy/services/tenant.service';
import type { PlanAssignmentsStore } from '../ports/plan-assignments-store';
import type { PlansStore } from '../ports/plans-store';
import { PLAN_ASSIGNMENTS_STORE, PLANS_STORE } from '../tokens';
import type { PlanAssignmentRecord } from '../types/plan-assignment';

export interface AssignPlanInput {
  tenantId: string;
  planId: string;
  expiry: Date | null;
  reason: string;
  operatorId: string;
  ip?: string | null;
}

/**
 * PLN-17/18: assigns a not-for-sale plan directly to a tenant, no payment step, taking effect immediately
 * with a normal snapshot -- exactly as a purchase would. Operator-caused but changes the tenant's own plan,
 * so it writes both the tenant's activity log and the platform audit log (D2-5, PLN-17's own wording).
 */
@Injectable()
export class PlanAssignmentService {
  constructor(
    @Inject(PLAN_ASSIGNMENTS_STORE) private readonly assignments: PlanAssignmentsStore,
    @Inject(PLANS_STORE) private readonly plans: PlansStore,
    @Inject(TenantService) private readonly tenants: TenantService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(PlatformAuditService) private readonly platformAudit: PlatformAuditService,
    @Inject(PlanStarted) private readonly planStarted: PlanStarted,
  ) {}

  async assign(input: AssignPlanInput): Promise<PlanAssignmentRecord> {
    if (input.reason.trim().length === 0) {
      throw new FieldsError([{ field: 'reason', problem: FieldProblemCode.Required }]);
    }

    // ADM-08: the assignment, the shop's new plan, and both audit entries commit together or not at all -- never an
    // assignment recorded but not applied, nor one applied with no record of who did it.
    return this.tenants.runStandalone((tx: Transaction) => this.assignWithin(tx, input));
  }

  /**
   * The same, in the caller's transaction (OPERATOR-CREATED-SHOPS-PLAN CS-2: a shop Lytro creates starts on its plan in
   * the transaction that makes it). `periodEnd` null leaves the period open until something sets it (CS-12).
   */
  async assignWithin(tx: Transaction, input: AssignPlanInput): Promise<PlanAssignmentRecord> {
    const plan = await this.plans.findById(tx, input.planId);
    if (!plan) throw new ApiError('not_found', 'PlanNotFound', {});
    const assignment = await this.assignments.insert(tx, {
      tenantId: input.tenantId,
      planId: input.planId,
      expiry: input.expiry,
      reason: input.reason,
      assignedBy: input.operatorId,
    });
    const before = await this.tenants.findBillingInfo(tx, input.tenantId);
    await this.tenants.applyPlanAssignment(tx, input.tenantId, {
      planId: input.planId,
      planSnapshot: plan.limits,
      planVersionSnapshot: plan.version,
      featureSnapshot: plan.features,
      periodStart: new Date(),
      periodEnd: input.expiry,
      state: TenantState.Active,
    });
    // PF-33: a plan the operator gives opens the shop's locked orders too; it pays nothing, so it activates nothing.
    await this.planStarted.within(tx, input.tenantId, false, new Date(), {
      before: before
        ? { planId: before.planId, state: before.state, planLimits: before.planSnapshot }
        : null,
      after: {
        planId: plan.id,
        planLimits: plan.limits,
        periodStart: new Date(),
        createdAt: before?.createdAt ?? new Date(),
      },
    });
    await this.audit.record(tx, {
      tenantId: input.tenantId,
      actorType: ActorType.PlatformSupport,
      actorId: null,
      action: AuditAction.PlanAssigned,
      ip: input.ip ?? null,
      targetType: 'plan',
      targetId: input.planId,
      result: AuditResult.Success,
      summary: { reason: input.reason, expiry: input.expiry },
    });
    await this.platformAudit.recordWithin(tx, {
      actorType: PlatformActorType.Operator,
      actorId: input.operatorId,
      action: PlatformAuditAction.PlanAssigned,
      targetType: 'tenant',
      targetId: input.tenantId,
      result: AuditResult.Success,
      ip: input.ip ?? null,
      summary: { planId: input.planId, reason: input.reason, expiry: input.expiry },
    });
    return assignment;
  }
}
