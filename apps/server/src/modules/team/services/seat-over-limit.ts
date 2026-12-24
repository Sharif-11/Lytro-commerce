import { Inject, Injectable } from '@nestjs/common';
import type { Transaction } from '@lytronix/db';
import { creditsOf, UsageMetric, type OverLimitAccept } from '@lytronix/validators';
import { ApiError } from '../../../common/api-error';
import { OverLimitCharges } from '../../balance/services/over-limit-charges';
import type { SeatPastPlan } from '../../staff/services/staff.service';

/**
 * OVER-QUOTA-ORDERS-DESIGN decision 22 (the owner, 2026-12-22: "staff seats cost 4900 credit extra"): a staff member
 * added (or reactivated) past the plan's seats is never refused for it -- the seat costs credits, once, with the add; and
 * at every renewal while it stays extra (RF-1). Without the seller's yes the add answers `plan_limit_reached` with the
 * sheet's figures; staff who may not spend the shop's credits are asked to tell the owner.
 */
@Injectable()
export class SeatOverLimit {
  constructor(@Inject(OverLimitCharges) private readonly charges: OverLimitCharges) {}

  /** What a seat past the plan does for this request: who may pay, and what they said yes to. */
  handler(tenantId: string, canPay: boolean, accept: OverLimitAccept | undefined): SeatPastPlan {
    return async (tx: Transaction, staffId: string) => {
      const charge = { kind: 'seat' as const, staffId };
      const amount = await this.charges.priceOf(charge);
      const credits = creditsOf(amount);
      if (credits === 0) return;
      if (!canPay) throw new ApiError('forbidden', 'SeatOverLimitOwnerOnly', { limit: 'staff' });
      const held = await this.charges.heldWithin(tx, tenantId);
      const sheet = { credits, balance: creditsOf(held.amount) };
      // LIM-01: named by its metric, the refusal carries the shop's `suggestions` (LimitSuggestionsInterceptor).
      if (!accept) {
        throw new ApiError('plan_limit_reached', 'SeatOverPayment', {
          metric: UsageMetric.Seats,
          ...sheet,
        });
      }
      if (accept.credits < credits) {
        throw new ApiError('conflict', 'OverLimitAmountChanged', sheet);
      }
      await this.charges.chargeWithin(tx, tenantId, charge);
    };
  }
}
