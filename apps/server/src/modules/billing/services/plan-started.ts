import { Inject, Injectable } from '@nestjs/common';
import type { Transaction } from '@lytronix/db';
import { ActorType, TenantState, type PlanLimits } from '@lytronix/validators';
import { StorefrontActivation } from '../../balance/services/storefront-activation';
import { OrderAccessSteps } from '../../orders/services/order-access-steps';
import { QuotaLocks, quotaGrows } from '../../orders/services/quota-locks';
import { LoweredLimits } from './lowered-limits';

/**
 * OQ-7: the plan a shop moved from and the one it moved to, for the orders locked past the old one's quota; OQ-D11: the
 * same plan's newer version, for what the shop keeps past its lowered limits.
 */
export interface PlanChange {
  before: { planId: string | null; state: TenantState; planLimits: PlanLimits | null } | null;
  after: {
    planId: string;
    planLimits: PlanLimits | null;
    periodStart: Date | null;
    createdAt: Date;
  };
}

/**
 * PYG-24, PYG-25 (PAYG-FAIR-USE-PLAN PF-13, PF-33): what a plan starting means for pay-as-you-go fair use, in the
 * plan's own transaction. Every order the shop hadn't opened is opened free -- the plan covers them -- and a plan paid
 * for activates the storefront for good, so a later move to pay-as-you-go never pauses it.
 *
 * OVER-QUOTA-ORDERS-DESIGN OQ-7, OQ-9: an order locked past a plan's quota is not opened by that; a plan with a bigger
 * quota (or the first plan after a trial) opens the ones it has room for, oldest first, free. OQ-D11: the same plan again
 * (a renewal onto a version the operator lowered) leaves the shop what it holds past the lowered limits.
 */
@Injectable()
export class PlanStarted {
  constructor(
    @Inject(OrderAccessSteps) private readonly orders: OrderAccessSteps,
    @Inject(QuotaLocks) private readonly quota: QuotaLocks,
    @Inject(StorefrontActivation) private readonly activation: StorefrontActivation,
    @Inject(LoweredLimits) private readonly lowered: LoweredLimits,
  ) {}

  async within(
    tx: Transaction,
    tenantId: string,
    paid: boolean,
    now: Date,
    change: PlanChange | null = null,
  ): Promise<void> {
    await this.orders.openAllWithin(tx, tenantId);
    if (change?.before && quotaGrows(change.before, change.after)) {
      await this.quota.openWithinQuotaWithin(
        tx,
        { id: tenantId, state: TenantState.Active, ...change.after },
        { id: null, ip: null, type: ActorType.System },
        now,
      );
    }
    if (change?.before) await this.lowered.applyWithin(tx, tenantId, change.before, change.after);
    if (paid) await this.activation.planPaidWithin(tx, tenantId, now);
  }
}
