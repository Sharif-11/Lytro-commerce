import { Inject, Injectable } from '@nestjs/common';
import type { ManualEntryBefore, Transaction } from '@lytronix/db';
import { PlanPaymentKind } from '@lytronix/validators';
import { ApiError } from '../../../common/api-error';
import { TenantService } from '../../tenancy/services/tenant.service';
import { AddonRenewalService } from './addon-renewal.service';
import { DowngradeService } from './downgrade.service';

/**
 * ADM-15, D8-48, TRUST-FIRST-PAYMENTS: the shop as it stood before a plan payment changed it, and putting it back. A
 * manual entry's reversal and a trusted payment's rejection undo a plan payment the same way, from this one definition.
 */
@Injectable()
export class PlanStandings {
  constructor(
    @Inject(TenantService) private readonly tenants: TenantService,
    @Inject(DowngradeService) private readonly downgrade: DowngradeService,
    @Inject(AddonRenewalService) private readonly renewals: AddonRenewalService,
  ) {}

  /** The shop's plan standing and the scheduled plan change an activation cancels; null for a top-up or an add-on. */
  async before(
    tx: Transaction,
    tenantId: string,
    kind: PlanPaymentKind,
  ): Promise<ManualEntryBefore | null> {
    const standing = await this.tenants.planStanding(tx, tenantId);
    if (!standing) throw new ApiError('not_found', 'ShopNotFound', {});
    if (kind === PlanPaymentKind.TopUp || kind === PlanPaymentKind.Addon) return null;
    const scheduled = await this.downgrade.scheduledWithin(tx, tenantId);
    return {
      standing,
      scheduled: scheduled
        ? {
            kind: scheduled.kind,
            targetPlanId: scheduled.targetPlanId,
            effectiveAt: scheduled.effectiveAt.toISOString(),
          }
        : null,
    };
  }

  /** The payment's add-ons end, and the shop's plan, period and scheduled change are as `before` held them. */
  async putBack(
    tx: Transaction,
    tenantId: string,
    paymentId: string,
    before: ManualEntryBefore,
  ): Promise<void> {
    await this.renewals.undoFor(tx, paymentId);
    await this.tenants.restorePlanStanding(tx, tenantId, before.standing);
    const scheduled = before.scheduled;
    if (scheduled) {
      await this.downgrade.restoreWithin(tx, tenantId, {
        kind: scheduled.kind,
        targetPlanId: scheduled.targetPlanId,
        effectiveAt: new Date(scheduled.effectiveAt),
      });
    }
  }
}
