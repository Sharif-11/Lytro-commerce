import { Inject, Injectable } from '@nestjs/common';
import { TenantState } from '@lytronix/validators';
import { usageCycleStart } from '../../../common/time';
import { BalanceService } from '../../balance/services/balance.service';
import { BillingTermsService } from '../../billing/services/billing-terms.service';
import { OverLimitFees } from '../../billing/services/over-limit-fees';
import { PlansService } from '../../billing/services/plans.service';
import { QuotaLocks } from '../../orders/services/quota-locks';
import { TenantService } from '../../tenancy/services/tenant.service';
import type { TenantSummary } from '../../tenancy/types/tenant-summary';
import type { OperatorOverQuota } from '../types/operator-shop';

/** The shops that pay a fee for what they hold past their plan: on a plan, never a trial or pay-as-you-go (OQ-D10). */
const FEE_STATES: ReadonlySet<TenantState> = new Set([
  TenantState.Active,
  TenantState.Grace,
  TenantState.ReadOnly,
  TenantState.Locked,
  TenantState.Archived,
]);

/**
 * OVER-QUOTA-ORDERS-DESIGN §4 (the operator console, approved by the owner 2026-12-22): a shop past its plan's limits,
 * as the operator's shop page shows it -- the orders locked past the quota (all of them, and those of this usage cycle),
 * the unlocks charged this cycle, and what the shop holds past its own plan now with the fee that comes to for its period
 * (RF-1, counted past what it keeps of a lowered limit, OQ-D11). Read through the modules that own each figure.
 */
@Injectable()
export class OperatorOverQuotaReads {
  constructor(
    @Inject(QuotaLocks) private readonly quota: QuotaLocks,
    @Inject(BalanceService) private readonly balance: BalanceService,
    @Inject(OverLimitFees) private readonly fees: OverLimitFees,
    @Inject(PlansService) private readonly plans: PlansService,
    @Inject(BillingTermsService) private readonly terms: BillingTermsService,
    @Inject(TenantService) private readonly tenants: TenantService,
  ) {}

  async of(shop: TenantSummary, now: Date): Promise<OperatorOverQuota> {
    const [locked, unlocks, extra] = await Promise.all([
      this.quota.lockedFigures(shop, now),
      this.balance.unlocksSince(shop.id, usageCycleStart(shop, now)),
      this.extraOf(shop),
    ]);
    return { locked: locked.locked, lockedThisCycle: locked.thisCycle, unlocks, extra };
  }

  /** RF-1: what the shop holds past its own plan now, and the fee for its term's months; null when it fits. */
  private async extraOf(shop: TenantSummary): Promise<OperatorOverQuota['extra']> {
    if (!shop.planId || !FEE_STATES.has(shop.state)) return null;
    const plan = await this.plans.findById(shop.planId);
    const info = await this.tenants.runStandalone((tx) =>
      this.tenants.findBillingInfo(tx, shop.id),
    );
    const termId = info?.billingTermId ?? null;
    const months = termId ? (await this.terms.findById(termId)).months : 1;
    const fee = await this.fees.quote(shop.id, plan, months, shop.periodEnd);
    return fee ? { months: fee.months, lines: fee.lines, total: fee.total } : null;
  }
}
