import { Inject, Injectable } from '@nestjs/common';
import type { Transaction } from '@lytronix/db';
import {
  AuditResult,
  PlatformActorType,
  PlatformAuditAction,
  ServerFieldProblemCode,
} from '@lytronix/validators';
import { ApiError, FieldsError } from '../../../common/api-error';
import { UniqueViolation } from '../../../common/errors/unique-violation';
import { PlatformAuditService } from '../../audit/services/platform-audit.service';
import type { NewPlanValues, PlanEditValues, PlansStore } from '../ports/plans-store';
import { PLANS_STORE } from '../tokens';
import type { OperatorPlanRecord, PlanRecord, PlanVersionRecord } from '../types/plan';

/** The operator making a plan change, as the platform audit log names them (ADM-08). */
export interface PlanOperator {
  operatorId: string;
  ip: string | null;
}

/**
 * control.plans and control.plan_versions (PLN-01 to PLN-12, PLN-16). ADM-08: every operator change to a plan is in
 * the platform audit log, committed with the change or not at all.
 */
@Injectable()
export class PlansService {
  constructor(
    @Inject(PLANS_STORE) private readonly store: PlansStore,
    @Inject(PlatformAuditService) private readonly platformAudit: PlatformAuditService,
  ) {}

  async create(values: NewPlanValues, operator: PlanOperator): Promise<PlanRecord> {
    try {
      return await this.store.run(async (tx) => {
        const created = await this.store.create(tx, values);
        await this.audit(tx, operator, PlatformAuditAction.PlanCreated, created.id, {
          oldValue: null,
          newValue: values,
        });
        return created;
      });
    } catch (error) {
      if (error instanceof UniqueViolation && error.target === 'rank') {
        throw new FieldsError([
          { field: 'rank', problem: ServerFieldProblemCode.Taken, messageKey: 'PlanRankTaken' },
        ]);
      }
      throw error;
    }
  }

  /** PLN-10: for-sale plans only -- the only thing a tenant-facing or public caller ever sees. */
  listForSale(): Promise<PlanRecord[]> {
    return this.store.run((tx) => this.store.listForSale(tx));
  }

  /** Includes not-for-sale plans, for the operator's own list. */
  listAll(): Promise<PlanRecord[]> {
    return this.store.run((tx) => this.store.listAll(tx));
  }

  /** The operator's list: how many shops sit on each version (PLN-02), and whether it can still go (PLN-08). */
  listForOperator(): Promise<OperatorPlanRecord[]> {
    return this.store.run(async (tx) => {
      const plans = await this.store.listAll(tx);
      const counts = await this.store.shopsByVersion(tx);
      const rows: OperatorPlanRecord[] = [];
      for (const plan of plans) {
        rows.push({
          ...plan,
          shopsByVersion: counts
            .filter((each) => each.planId === plan.id)
            .map(({ version, shops }) => ({ version, shops })),
          deletable: !(await this.store.isReferenced(tx, plan.id)),
          // PLN-21: the console's suggested-plan switch reads these; the plan names stay the server's to know.
          trial: this.store.isPlatformPlan(plan.name) && !this.store.isPayAsYouGo(plan.name),
          onPricingPage: this.onPricingPage(plan),
        });
      }
      return rows;
    });
  }

  /** PYG-01: the plan a pay-as-you-go shop is on, never for sale, whose limits are shown beside the plans that are. */
  async findPayAsYouGo(): Promise<PlanRecord> {
    const plan = await this.store.run((tx) => this.store.findPayAsYouGo(tx));
    if (!plan) throw new ApiError('not_found', 'PlanNotFound', {});
    return plan;
  }

  /** The owner, 2026-12-08 (the trial card): the Trial plan -- Lytro's own plan that isn't pay-as-you-go. */
  async findTrial(): Promise<PlanRecord> {
    const plans = await this.listAll();
    const trial = plans.find(
      (plan) => this.store.isPlatformPlan(plan.name) && !this.store.isPayAsYouGo(plan.name),
    );
    if (!trial) throw new ApiError('not_found', 'PlanNotFound', {});
    return trial;
  }

  async findById(id: string): Promise<PlanRecord> {
    const plan = await this.store.run((tx) => this.store.findById(tx, id));
    if (!plan) throw new ApiError('not_found', 'PlanNotFound', {});
    return plan;
  }

  /** PLN-02/D2-3: snapshots the prior version, then applies the edit, atomically, with its audit entry. */
  async update(id: string, edit: PlanEditValues, operator: PlanOperator): Promise<PlanRecord> {
    try {
      return await this.store.run(async (tx) => {
        const current = await this.store.findById(tx, id);
        if (!current) throw new ApiError('not_found', 'PlanNotFound', {});
        // Lytro's own plans (Trial, Pay-as-you-go) are given by Lytro and found by name: found on staging 2026-11-12, one
        // put on sale stopped every new shop. Their limits may change; nothing else here.
        if (
          this.store.isPlatformPlan(current.name) &&
          (edit.forSale === true || (edit.name !== undefined && edit.name !== current.name))
        ) {
          throw new ApiError('conflict', 'PlatformPlanFixed', {});
        }
        const edited = await this.store.update(tx, id, edit);
        if (!edited) throw new ApiError('not_found', 'PlanNotFound', {});
        // PLN-21: a plan that leaves the pricing page takes its mark with it.
        const unmarked = edited.suggested && !this.onPricingPage(edited);
        const updated = unmarked
          ? ((await this.store.setSuggested(tx, id, false)) ?? edited)
          : edited;
        // Only the fields the caller set: Zod fills the others in as an explicit `undefined`.
        const changed = Object.fromEntries(
          Object.entries(edit).filter(([, value]) => value !== undefined),
        );
        await this.audit(tx, operator, PlatformAuditAction.PlanUpdated, id, {
          newValue: unmarked ? { ...changed, suggested: false } : changed,
          version: updated.version,
        });
        return updated;
      });
    } catch (error) {
      if (error instanceof UniqueViolation && error.target === 'rank') {
        throw new FieldsError([
          { field: 'rank', problem: ServerFieldProblemCode.Taken, messageKey: 'PlanRankTaken' },
        ]);
      }
      throw error;
    }
  }

  /**
   * PLN-21: marks the plan the pricing page highlights, clearing any other's mark, or unmarks it. Only a plan the
   * pricing page shows (for sale, or Pay-as-you-go) can be marked; unmarking always works. Mark changes run one at a
   * time with the plan row locked, so two operators at once leave exactly one mark, and a plan retired meanwhile is
   * refused. Not a plan edit: no new version. Audited with the change or not at all (ADM-08).
   */
  async setSuggested(id: string, suggested: boolean, operator: PlanOperator): Promise<PlanRecord> {
    return this.store.run(async (tx) => {
      await this.store.lockSuggestion(tx);
      const plan = await this.store.findByIdForUpdate(tx, id);
      if (!plan) throw new ApiError('not_found', 'PlanNotFound', {});
      if (suggested && !this.onPricingPage(plan)) {
        throw new ApiError('conflict', 'PlanNotOnPricingPage', {});
      }
      if (plan.suggested === suggested) return plan;
      const updated = await this.store.setSuggested(tx, id, suggested);
      if (!updated) throw new ApiError('not_found', 'PlanNotFound', {});
      await this.audit(tx, operator, PlatformAuditAction.PlanUpdated, id, {
        newValue: { suggested },
        version: updated.version,
      });
      return updated;
    });
  }

  listVersions(planId: string): Promise<PlanVersionRecord[]> {
    return this.store.run((tx) => this.store.listVersions(tx, planId));
  }

  /** PLN-08: retiring hides a plan from purchase without deleting it; never fails. */
  retire(id: string, operator: PlanOperator): Promise<PlanRecord> {
    return this.update(id, { forSale: false }, operator);
  }

  /** PLN-08: a plan referenced by any snapshot or assignment isn't deletable, only retired. */
  async delete(id: string, operator: PlanOperator): Promise<void> {
    await this.store.run(async (tx) => {
      const plan = await this.store.findById(tx, id);
      if (!plan) throw new ApiError('not_found', 'PlanNotFound', {});
      if (this.store.isPlatformPlan(plan.name)) {
        throw new ApiError('conflict', 'PlatformPlanFixed', {});
      }
      if (await this.store.isReferenced(tx, id)) {
        throw new ApiError('conflict', 'PlanInUse', {});
      }
      await this.store.delete(tx, id);
      await this.audit(tx, operator, PlatformAuditAction.PlanDeleted, id, {
        oldValue: { name: plan.name, rank: plan.rank },
      });
    });
  }

  /** PLN-21, PYG-01: the pricing page shows the plans for sale and Pay-as-you-go. */
  private onPricingPage(plan: PlanRecord): boolean {
    return plan.forSale || this.store.isPayAsYouGo(plan.name);
  }

  private audit(
    tx: Transaction,
    operator: PlanOperator,
    action: PlatformAuditAction,
    planId: string,
    summary: Record<string, unknown>,
  ): Promise<void> {
    return this.platformAudit.recordWithin(tx, {
      actorType: PlatformActorType.Operator,
      actorId: operator.operatorId,
      action,
      targetType: 'plan',
      targetId: planId,
      result: AuditResult.Success,
      ip: operator.ip,
      summary,
    });
  }
}
