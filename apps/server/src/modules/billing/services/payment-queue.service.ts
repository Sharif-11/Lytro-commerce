import { Inject, Injectable } from '@nestjs/common';
import {
  ActorType,
  AuditAction,
  AuditResult,
  PlanPaymentKind,
  PlatformActorType,
  PlatformAuditAction,
} from '@lytronix/validators';
import type { Transaction } from '@lytronix/db';
import { ApiError } from '../../../common/api-error';
import { AuditService } from '../../audit/services/audit.service';
import { PlatformAuditService } from '../../audit/services/platform-audit.service';
import { PlanPaymentsService } from '../../payments/services/plan-payments.service';
import type { PlanPaymentRecord } from '../../payments/types/plan-payment';
import { TenantService } from '../../tenancy/services/tenant.service';
import { CLOCK } from '../tokens';
import type { QueuedPayment } from '../types/addon';
import { AddonPurchaseService } from './addon-purchase.service';
import { AddonRenewalService } from './addon-renewal.service';
import { PurchaseService } from './purchase.service';
import { TopUpInvoicing } from './top-up-invoicing';
import { TrustFirstPayments } from './trust-first.service';
import { UpgradeService } from './upgrade.service';

/**
 * D2-1/ADM-06: the operator's one queue for every pending plan_payments row. Approving a top-up credits the balance and
 * issues its invoice (Slice 9.8); approving a purchase/renewal/upgrade activates the plan via `PurchaseService.activate`,
 * and an add-on via `AddonPurchaseService.activate` (PLN-14) -- each in the same transaction as
 * `PlanPaymentsService.approve`'s state-machine change and transaction-ID registration, so a rejected/failed activation
 * never leaves a verified-but-not-applied payment behind.
 */
@Injectable()
export class PaymentQueueService {
  constructor(
    @Inject(PlanPaymentsService) private readonly payments: PlanPaymentsService,
    @Inject(PurchaseService) private readonly purchase: PurchaseService,
    @Inject(UpgradeService) private readonly upgrade: UpgradeService,
    @Inject(AddonPurchaseService) private readonly addons: AddonPurchaseService,
    @Inject(AddonRenewalService) private readonly renewals: AddonRenewalService,
    @Inject(TopUpInvoicing) private readonly topUps: TopUpInvoicing,
    @Inject(TenantService) private readonly tenants: TenantService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(PlatformAuditService) private readonly platformAudit: PlatformAuditService,
    @Inject(CLOCK) private readonly clock: () => Date,
    @Inject(TrustFirstPayments) private readonly trust: TrustFirstPayments,
  ) {}

  /**
   * ADM-06: each payment waiting, with the add-ons it pays for, so the operator sees what the money is for; one shop's
   * alone for its page (ADM-03).
   */
  async listPending(kind?: PlanPaymentKind, tenantId?: string): Promise<QueuedPayment[]> {
    const pending = await this.payments.listPending(kind, tenantId);
    const addons = await this.renewals.forPayments(pending.map((payment) => payment.id));
    return pending.map((payment) => {
      const before = payment.trust?.before?.standing ?? null;
      return {
        ...payment,
        addons: addons.get(payment.id) ?? [],
        // TRUST-FIRST-PAYMENTS: what rejecting it would put the shop back to, for the reject panel to say.
        trustBefore:
          payment.trustSettledAt === null && before !== null
            ? { state: before.state, planId: before.planId, periodEnd: before.periodEnd }
            : null,
      };
    });
  }

  /**
   * ADM-06, BIL-06: the operator approves a payment, saying what arrived when it is not what a receipt says or what was
   * quoted. What the seller typed is never credited on its own say-so (agreed 2026-11-03).
   */
  approve(
    paymentId: string,
    operatorId: string,
    ip?: string | null,
    amountArrived?: string,
  ): Promise<PlanPaymentRecord> {
    const now = this.clock();
    return this.tenants.runStandalone((tx) =>
      this.verifyWithin(tx, paymentId, operatorId, now, ip ?? null, amountArrived),
    );
  }

  /**
   * BIL-05, PAY-21 (Slice 5.6): a payment verified in the caller's transaction, by the operator or (null) by Lytro's own
   * phone: the plan activated or the balance credited -- a top-up with what arrived, once anyone says, else what was
   * quoted (BAL-03, agreed 2026-11-03). No fee: it is Lytro's own money (WAL-20).
   */
  async verifyWithin(
    tx: Transaction,
    paymentId: string,
    operatorId: string | null,
    now: Date,
    ip: string | null,
    amountArrived?: string,
    reusingTransactionId = false,
  ): Promise<PlanPaymentRecord> {
    let payment = await this.payments.approve(
      tx,
      paymentId,
      operatorId,
      now,
      amountArrived,
      reusingTransactionId,
    );
    // The shop's row, held as an extension, the lifecycle tick and a deletion hold it: the activation below works from the
    // shop as it stands, and none of them works from a period this payment moves.
    await this.tenants.lockBalanceForUpdate(tx, payment.tenantId);
    // TRUST-FIRST-PAYMENTS TF-D8: turned on at its TrxID already: its check only issues the invoice and tells the seller.
    if (payment.trustedAt !== null) {
      await this.trust.confirmWithin(tx, payment, ip);
      await this.platformAudit.recordWithin(tx, {
        actorType: operatorId === null ? PlatformActorType.System : PlatformActorType.Operator,
        actorId: operatorId,
        action: PlatformAuditAction.PlanPaymentVerified,
        targetType: 'plan_payment',
        targetId: payment.id,
        result: AuditResult.Success,
        ip,
        summary: {
          kind: payment.kind,
          amount: payment.amount,
          tenantId: payment.tenantId,
          trusted: true,
        },
      });
      return payment;
    }
    const shop = await this.tenants.findBillingInfo(tx, payment.tenantId);
    if (
      shop?.deletedAt != null &&
      (payment.kind === PlanPaymentKind.Purchase ||
        payment.kind === PlanPaymentKind.Renewal ||
        payment.kind === PlanPaymentKind.Upgrade)
    ) {
      // LIF-19: a shop whose deletion has begun is never brought back by a payment. Its money is kept as the shop's
      // balance, which moves on with the owner's account (LIF-20), and the add-ons it carried are cancelled.
      await this.renewals.cancelFor(tx, payment.id);
      payment = await this.payments.asTopUpWithin(
        tx,
        payment,
        payment.amountArrived ?? payment.amount,
        now,
      );
    }

    if (payment.kind === PlanPaymentKind.TopUp) {
      const credited = payment.amountArrived ?? payment.amount;
      await this.topUps.creditWithin(tx, payment, credited);
      await this.audit.record(tx, {
        tenantId: payment.tenantId,
        actorType: ActorType.User,
        actorId: null,
        action: AuditAction.BalanceToppedUp,
        ip,
        targetType: 'plan_payment',
        targetId: payment.id,
        result: AuditResult.Success,
        summary: { amount: credited },
      });
    } else if (payment.kind === PlanPaymentKind.Upgrade) {
      await this.upgrade.activate(tx, payment, now, ip);
    } else if (
      payment.kind === PlanPaymentKind.Purchase ||
      payment.kind === PlanPaymentKind.Renewal
    ) {
      await this.purchase.activate(tx, payment, now, ip);
    } else {
      // PLN-14: the last kind, an add-on's own payment.
      await this.addons.activate(tx, payment, now, ip);
    }

    await this.platformAudit.recordWithin(tx, {
      actorType: operatorId === null ? PlatformActorType.System : PlatformActorType.Operator,
      actorId: operatorId,
      action: PlatformAuditAction.PlanPaymentVerified,
      targetType: 'plan_payment',
      targetId: payment.id,
      result: AuditResult.Success,
      ip,
      summary: { kind: payment.kind, amount: payment.amount, tenantId: payment.tenantId },
    });

    return payment;
  }

  /**
   * BIL-06 (Slice 5.6, agreed 2026-11-03): money for a plan, upgrade or add-on at the wrong amount, put on the seller's balance
   * instead of activating it: what the operator says arrived, else what a receipt says. The add-ons it carried are cancelled.
   */
  creditInstead(
    paymentId: string,
    operatorId: string,
    ip: string | null,
    amount?: string,
  ): Promise<PlanPaymentRecord> {
    const now = this.clock();
    return this.tenants.runStandalone(async (tx) => {
      const held = await this.payments.findForUpdate(tx, paymentId);
      if (!held) throw new ApiError('not_found', 'PlanPaymentNotFound', {});
      const arrived = amount ?? held.amountArrived;
      if (arrived === null) throw new ApiError('validation_error', 'PaymentAmountNeeded', {});
      // TF-10: a trusted plan or add-on goes off first, while the row still names what it was trusted with.
      if (held.trustedAt !== null && held.trustSettledAt === null) {
        await this.tenants.lockBalanceForUpdate(tx, held.tenantId);
        await this.trust.undoWithin(tx, held, now);
      }
      const payment = await this.payments.creditInsteadWithin(
        tx,
        paymentId,
        operatorId,
        arrived,
        now,
      );
      await this.renewals.cancelFor(tx, payment.id);
      await this.topUps.creditWithin(tx, payment, arrived);
      await this.audit.record(tx, {
        tenantId: payment.tenantId,
        actorType: ActorType.PlatformSupport,
        actorId: null,
        action: AuditAction.BalanceToppedUp,
        ip,
        targetType: 'plan_payment',
        targetId: payment.id,
        result: AuditResult.Success,
        summary: { amount: arrived, was: held.kind },
      });
      await this.platformAudit.recordWithin(tx, {
        actorType: PlatformActorType.Operator,
        actorId: operatorId,
        action: PlatformAuditAction.PlanPaymentCredited,
        targetType: 'plan_payment',
        targetId: payment.id,
        result: AuditResult.Success,
        ip,
        summary: {
          was: held.kind,
          quoted: held.amount,
          amount: arrived,
          tenantId: payment.tenantId,
        },
      });
      return payment;
    });
  }

  async reject(
    paymentId: string,
    operatorId: string,
    note: string,
    ip?: string | null,
  ): Promise<PlanPaymentRecord> {
    const now = this.clock();
    return this.tenants.runStandalone(async (tx) => {
      const held = await this.payments.findForUpdate(tx, paymentId);
      // TRUST-FIRST-PAYMENTS TF-01 to TF-09, TF-20: what a trusted payment turned on goes off at once.
      if (held && held.trustedAt !== null && held.trustSettledAt === null) {
        await this.tenants.lockBalanceForUpdate(tx, held.tenantId);
        await this.trust.undoWithin(tx, held, now);
      }
      const payment = await this.payments.reject(tx, paymentId, operatorId, now, note);
      // PLN-14: a payment turned down activates nothing; the add-ons it carried are cancelled with it.
      await this.renewals.cancelFor(tx, payment.id);
      // AUD-08, ADM-04: the shop learns its payment was turned down, and why, as "Platform support".
      await this.audit.record(tx, {
        tenantId: payment.tenantId,
        actorType: ActorType.PlatformSupport,
        actorId: null,
        action: AuditAction.PlanPaymentRejected,
        ip: ip ?? null,
        targetType: 'plan_payment',
        targetId: payment.id,
        result: AuditResult.Success,
        summary: { kind: payment.kind, amount: payment.amount, note },
      });
      await this.platformAudit.recordWithin(tx, {
        actorType: PlatformActorType.Operator,
        actorId: operatorId,
        action: PlatformAuditAction.PlanPaymentRejected,
        targetType: 'plan_payment',
        targetId: payment.id,
        result: AuditResult.Success,
        ip: ip ?? null,
        summary: { kind: payment.kind, tenantId: payment.tenantId, note },
      });
      return payment;
    });
  }
}
