import { Inject, Injectable } from '@nestjs/common';
import type { Transaction } from '@lytronix/db';
import {
  heldMbOf,
  LedgerEntryType,
  limitOf,
  overLimitFee,
  overLimitPayment,
  withAddons,
  withKept,
  type PlanLimits,
  type PlanOverLimit,
} from '@lytronix/validators';
import { ApiError } from '../../../common/api-error';
import { BalanceService } from '../../balance/services/balance.service';
import { OverLimitCharges, PLAN_FEE_POTS } from '../../balance/services/over-limit-charges';
import { toPaisa } from '../../balance/services/money';
import { ProductService } from '../../catalogue/services/product.service';
import { MediaService } from '../../media/services/media.service';
import type { PlanPaymentRecord } from '../../payments/types/plan-payment';
import { StaffService } from '../../staff/services/staff.service';
import { AddonRenewalService } from './addon-renewal.service';
import { LoweredLimits } from './lowered-limits';

/** The plan a renewal or a move lands on: its limits and features, as the plan holds them. */
export interface FeePlan {
  id: string;
  limits: PlanLimits | null;
  features: Record<string, boolean>;
}

/**
 * OVER-QUOTA-ORDERS-DESIGN §3d, §3e (approved by the owner 2026-12-22): the fee a renewal, a move to a smaller plan and
 * the first plan after a trial carry for what the shop holds past the plan -- products (archived too), MB rounded up and
 * staff seats, each at its rate x the term's months, counted at that moment (OQ-D2, OQ-D7, RF-1).
 *
 * - **Quoted** with the payment: credits that cover the whole fee pay it at the activation, and the payment is the plan's
 *   price alone; short, the whole fee rounded up to a taka joins the one payment (OQ-D4, OQ-D5, RF-4).
 * - **Charged** when the plan turns on (trust first: at the TrxID): the taka the payment carried for it arrive as credits
 *   first, then each line is taken (RF-5, RF-6).
 * - **Given back** when that payment is rejected (RF-5).
 * - **Past what the shop keeps** (OQ-D11): on its own plan, a limit the operator lowered counts past what the shop held
 *   when that version reached it, never past the lower limit alone.
 */
@Injectable()
export class OverLimitFees {
  constructor(
    @Inject(ProductService) private readonly products: ProductService,
    @Inject(MediaService) private readonly media: MediaService,
    @Inject(StaffService) private readonly staff: StaffService,
    @Inject(AddonRenewalService) private readonly renewals: AddonRenewalService,
    @Inject(OverLimitCharges) private readonly charges: OverLimitCharges,
    @Inject(BalanceService) private readonly balance: BalanceService,
    @Inject(LoweredLimits) private readonly lowered: LoweredLimits,
  ) {}

  /**
   * OQ-D2, OQ-D4, OQ-D7: the fee for holding what the shop holds now on `plan` for `months`, with how it would be paid --
   * null when it fits. The plan's limits are the shop's on it: its overrides laid on, and the limit add-ons that renew onto
   * it at `periodEnd` added (a +500 products add-on kept raises the limit first). On the shop's own plan, what it keeps
   * past a limit the operator lowered is added last (OQ-D11).
   */
  async quote(
    tenantId: string,
    plan: FeePlan,
    months: number,
    periodEnd: Date | null,
  ): Promise<PlanOverLimit | null> {
    const onto = await this.renewals.planFor(tenantId, plan);
    const renewing = periodEnd ? await this.renewals.renewingUnits(tenantId, periodEnd, onto) : [];
    const [products, storage, seats, rates, balance, own] = await Promise.all([
      this.products.liveCount(tenantId),
      this.media.usage(tenantId),
      this.staff.seatsUsed(tenantId),
      this.charges.rates4(),
      this.balance.current(tenantId),
      this.lowered.keptPlan(tenantId),
    ]);
    const kept =
      own && own.planId === plan.id
        ? await this.lowered.keptOn(tenantId, own, plan.limits, {
            products,
            storage_mb: heldMbOf(storage.usedBytes),
            staff: seats,
          })
        : {};
    const limits = withKept(withAddons(onto.limits, renewing), kept);
    const fee = overLimitFee(
      { products, storageBytes: storage.usedBytes, seats },
      {
        products: limitOf(limits, 'products'),
        storageMb: limitOf(limits, 'storage_mb'),
        seats: limitOf(limits, 'staff'),
      },
      rates,
      months,
    );
    if (fee.lines.length === 0) return null;
    // Decision 23: only the top-up credits count toward the fee, never the plan's own included credits.
    const spendable =
      toPaisa(balance.amount) -
      toPaisa(balance.held) -
      (PLAN_FEE_POTS === 'topup' ? toPaisa(balance.prepaid) : 0n);
    const credits =
      balance.frozen || spendable < 0n ? '0.00' : (Number(spendable) / 100).toFixed(2);
    return { ...fee, credits, payTaka: overLimitPayment(fee.total, credits).payTaka };
  }

  /**
   * RF-5, RF-6: the fee, when the plan the payment pays for turns on: the taka it carried for the fee arrive as credits
   * ("রিনিউয়ের পেমেন্ট থেকে"), then a line a kind is taken from the credits. Nothing when it carried no fee.
   */
  async chargeWithin(tx: Transaction, payment: PlanPaymentRecord): Promise<void> {
    const fee = payment.overLimit;
    if (!fee) return;
    if (toPaisa(fee.payTaka) > 0n) {
      await this.balance.credit(tx, {
        tenantId: payment.tenantId,
        // A top-up's kind, to the top-up pot: they are the seller's own money.
        type: LedgerEntryType.TopUp,
        amount: fee.payTaka,
        reference: { kind: OVER_LIMIT_PAYMENT, planPaymentId: payment.id },
      });
    }
    for (const line of fee.lines) {
      await this.charges.chargePlanLineWithin(tx, payment.tenantId, line, payment.id, fee.months);
    }
  }

  /**
   * RF-4 (decision 23), BIL-08: a payment from the balance pays the plan from the top-up credits first; the fee the quote
   * found them covering must still be covered whole after that, in the same transaction -- a fee is never split, so short
   * of it the payment is refused (a wallet payment then carries the fee). A payment that carries the fee's taka needs
   * nothing more.
   */
  async requireCoveredWithin(tx: Transaction, payment: PlanPaymentRecord): Promise<void> {
    const fee = payment.overLimit;
    if (!fee || toPaisa(fee.payTaka) > 0n) return;
    const held = await this.charges.planFeeCreditsWithin(tx, payment.tenantId);
    if (held.frozen || toPaisa(held.amount) < toPaisa(fee.total)) {
      throw new ApiError('quota_exceeded', 'InsufficientBalance', {
        balance: held.amount,
        needed: fee.total,
      });
    }
  }

  /** RF-5: a rejected payment gives back what its fee took, and takes back the credits it bought. */
  undoWithin(tx: Transaction, payment: PlanPaymentRecord): Promise<void> {
    if (!payment.overLimit) return Promise.resolve();
    return this.charges.undoPlanPaymentWithin(tx, payment.tenantId, payment.id);
  }
}

/** RF-6: the reference kind of the credits a payment bought for its fee. */
export const OVER_LIMIT_PAYMENT = 'over_limit_payment';
