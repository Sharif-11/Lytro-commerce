import { Inject, Injectable } from '@nestjs/common';
import type { PlanStanding, Transaction, TrustedPayment } from '@lytronix/db';
import {
  AuditResult,
  NotificationKind,
  PaymentWay,
  PlanPaymentKind,
  PlanPaymentStatus,
  PlatformActorType,
  PlatformAuditAction,
  PlatformSettingKey,
  TenantState,
} from '@lytronix/validators';
import type { Bilingual } from '../../../common/i18n/bilingual';
import { dhakaDay } from '../../../common/i18n/dates';
import { ApiError } from '../../../common/api-error';
import { PlatformAuditService } from '../../audit/services/platform-audit.service';
import { NOTIFICATION_LINKS } from '../../notifications/notification-words';
import { AccountNotices } from '../../notifications/services/account-notices';
import { PlanPaymentsService } from '../../payments/services/plan-payments.service';
import type { PlanPaymentRecord } from '../../payments/types/plan-payment';
import { PlatformSettingsService } from '../../platform-settings/services/platform-settings.service';
import { TenantService } from '../../tenancy/services/tenant.service';
import { CLOCK } from '../tokens';
import { AddonPurchaseService } from './addon-purchase.service';
import { AddonRenewalService } from './addon-renewal.service';
import { trustedPaymentRejectedWords, trustedPaymentVerifiedWords } from './billing-notice-words';
import { PlanStandings } from './plan-standings';
import { PlansService } from './plans.service';
import { PurchaseService } from './purchase.service';
import { OverLimitFees } from './over-limit-fees';
import { UpgradeService } from './upgrade.service';

/** TF-D1: the kinds that turn on at their TrxID. A top-up never does (TF-D4). */
const TRUSTED_KINDS: readonly PlanPaymentKind[] = [
  PlanPaymentKind.Purchase,
  PlanPaymentKind.Renewal,
  PlanPaymentKind.Upgrade,
  PlanPaymentKind.Addon,
];
/** TF-D5: only a method checked by Lytro's phone or by hand; one on automatic verifies at once through its checkout. */
const TRUSTED_WAYS: readonly (PaymentWay | null)[] = [PaymentWay.Listener, PaymentWay.Manual];

/**
 * Why a payment waits for its check instead of turning on at its TrxID: trust first is off, the kind or way never trusts,
 * the seller typed less than the price (TF-06), the shop is being deleted (TF-18), another trusted payment is still open
 * (TF-04), the shop had a payment rejected (TF-05), or an add-on it can no longer take (its money would go to the balance).
 */
export type TrustRefusal =
  'off' | 'kind' | 'way' | 'amount' | 'shop' | 'open' | 'rejected' | 'addon';

/** TF-D7: whether trust first is on for a shop, and the rejection that took it away. */
export interface ShopTrust {
  on: boolean;
  rejected: PlanPaymentRecord | null;
  restoredAt: Date | null;
}

const takaOf = (amount: string): string =>
  Number(amount).toLocaleString('en-US', { maximumFractionDigits: 2 });

/**
 * TRUST-FIRST-PAYMENTS (the owner, 2026-12-07): a plan or add-on paid by a method on the listener or manual way turns on
 * at its TrxID. The check that follows only confirms it -- the invoice comes then -- and a rejection puts the shop back
 * as it stood, or takes back only this payment's own part when the plan has moved on since (TF-20).
 */
@Injectable()
export class TrustFirstPayments {
  constructor(
    @Inject(PlanPaymentsService) private readonly payments: PlanPaymentsService,
    @Inject(TenantService) private readonly tenants: TenantService,
    @Inject(PlanStandings) private readonly standings: PlanStandings,
    @Inject(PurchaseService) private readonly purchase: PurchaseService,
    @Inject(UpgradeService) private readonly upgrade: UpgradeService,
    @Inject(AddonPurchaseService) private readonly addons: AddonPurchaseService,
    @Inject(AddonRenewalService) private readonly renewals: AddonRenewalService,
    @Inject(PlansService) private readonly plans: PlansService,
    @Inject(PlatformSettingsService) private readonly settings: PlatformSettingsService,
    @Inject(AccountNotices) private readonly notices: AccountNotices,
    @Inject(PlatformAuditService) private readonly platformAudit: PlatformAuditService,
    @Inject(CLOCK) private readonly clock: () => Date,
    @Inject(OverLimitFees) private readonly fees: OverLimitFees,
  ) {}

  /** TF-D1, TF-D5: whether trust first is switched on (on unless the console turned it off). */
  async enabled(): Promise<boolean> {
    const setting = await this.settings.current(PlatformSettingKey.TrustFirstPayments);
    return setting?.value !== false;
  }

  /**
   * The payment, its TrxID just typed, turns on now unless something holds it back; null when it did. `way` is how its
   * method is checked. Runs in the transaction that recorded the TrxID.
   */
  async trustWithin(
    tx: Transaction,
    payment: PlanPaymentRecord,
    way: PaymentWay | null,
    now: Date,
  ): Promise<TrustRefusal | null> {
    // The shop's row, as the queue's check holds it: one payment at a time changes its plan (TF-D3).
    await this.tenants.lockBalanceForUpdate(tx, payment.tenantId);
    const refusal = await this.refusalWithin(tx, payment, way, now);
    if (refusal !== null) return refusal;
    const before = await this.standings.before(tx, payment.tenantId, payment.kind);
    let trust: TrustedPayment;
    if (payment.kind === PlanPaymentKind.Addon) {
      trust = {
        before: null,
        after: null,
        addonPurchaseId: await this.addons.turnOnTrusted(tx, payment, now),
      };
    } else {
      const on =
        payment.kind === PlanPaymentKind.Upgrade
          ? await this.upgrade.turnOn(tx, payment, now)
          : await this.purchase.turnOn(tx, payment, now);
      trust = {
        before,
        after: {
          planId: on.plan.id,
          periodStart: on.periodStart.toISOString(),
          periodEnd: on.periodEnd.toISOString(),
        },
        addonPurchaseId: null,
      };
    }
    await this.payments.setTrustedWithin(tx, payment.id, now, trust);
    return null;
  }

  /** Why `payment` may not turn on at its TrxID; null when it may (every TF-D rule, in the doc's order). */
  async refusalWithin(
    tx: Transaction,
    payment: PlanPaymentRecord,
    way: PaymentWay | null,
    now: Date,
  ): Promise<TrustRefusal | null> {
    if (!(await this.enabled())) return 'off';
    if (!TRUSTED_KINDS.includes(payment.kind)) return 'kind';
    if (!TRUSTED_WAYS.includes(way) || way === null) return 'way';
    // TF-06, TF-D9: a smaller amount typed lands in review at once; the seller told us they paid less.
    if (payment.status !== PlanPaymentStatus.Pending) return 'amount';
    const info = await this.tenants.findBillingInfo(tx, payment.tenantId);
    if (!info || info.deletedAt !== null) return 'shop';
    if (await this.payments.hasOpenTrustedWithin(tx, payment.tenantId, payment.id)) return 'open';
    if ((await this.lastRejectionWithin(tx, payment.tenantId)) !== null) return 'rejected';
    if (
      payment.kind === PlanPaymentKind.Addon &&
      !(await this.addons.canTurnOn(tx, payment, now))
    ) {
      return 'addon';
    }
    return null;
  }

  /**
   * TF-D8: a trusted payment's check found the money. `payment` is already marked verified (its trust settled): the
   * invoice for what it was given comes now, and the seller is told.
   */
  async confirmWithin(
    tx: Transaction,
    payment: PlanPaymentRecord,
    ip: string | null,
  ): Promise<void> {
    const trust = payment.trust;
    if (!trust) throw new Error('a trusted payment has no record of what it turned on');
    let what: Bilingual<string>;
    if (payment.kind === PlanPaymentKind.Addon) {
      await this.addons.finishTrusted(tx, payment, ip);
      what = await this.addons.nameOfPayment(tx, payment);
    } else {
      if (!trust.after) throw new Error('a trusted plan payment has no period');
      if (payment.kind === PlanPaymentKind.Upgrade) {
        await this.upgrade.finishTrusted(
          tx,
          payment,
          trust.after,
          trust.before?.standing.planId ?? null,
          ip,
        );
      } else {
        await this.purchase.finishTrusted(tx, payment, trust.after, ip);
      }
      const plan = await this.plans.findById(trust.after.planId);
      what = { bn: plan.name, en: plan.name };
    }
    await this.notices.send(
      tx,
      payment.tenantId,
      NotificationKind.AccountNotice,
      trustedPaymentVerifiedWords(takaOf(payment.amount), what),
      NOTIFICATION_LINKS.billing,
    );
  }

  /**
   * TF-01 to TF-09, TF-20: a trusted payment rejected (or its money put on the balance instead, TF-10): what it turned on
   * goes off at once. Runs before the payment row changes, so its kind and plan are still the ones it was trusted with.
   */
  async undoWithin(tx: Transaction, payment: PlanPaymentRecord, now: Date): Promise<void> {
    const trust = payment.trust;
    if (!trust) throw new Error('a trusted payment has no record of what it turned on');
    if (payment.kind === PlanPaymentKind.Addon) {
      // The add-on bought on its own is the payment's own purchase: it ends as a reversed entry's add-ons do.
      await this.renewals.undoFor(tx, payment.id);
      const name = await this.addons.nameOfPayment(tx, payment);
      await this.tellRejected(tx, payment, { addon: name });
      return;
    }
    if (!trust.before || !trust.after) throw new Error('a trusted plan payment has no standing');
    // OVER-QUOTA-ORDERS-DESIGN RF-5: what its fee took comes back, and the credits it bought for the fee go.
    await this.fees.undoWithin(tx, payment);
    const standing = await this.tenants.planStanding(tx, payment.tenantId);
    if (!standing) throw new ApiError('not_found', 'ShopNotFound', {});
    if (standing.planId === trust.after.planId && standing.periodEnd === trust.after.periodEnd) {
      await this.standings.putBack(tx, payment.tenantId, payment.id, trust.before);
      await this.tellRejected(tx, payment, { back: this.backWords(trust.before.standing) });
      return;
    }
    // TF-20: the plan moved on since (a payment from the balance, an extension, a downgrade): the newer standing is kept,
    // and only the days this payment gave are taken back, while the shop is still on the plan it bought.
    await this.renewals.undoFor(tx, payment.id);
    if (standing.planId === trust.after.planId && standing.periodEnd !== null) {
      const given =
        new Date(trust.after.periodEnd).getTime() - new Date(trust.after.periodStart).getTime();
      const end = new Date(new Date(standing.periodEnd).getTime() - given);
      await this.tenants.restorePlanStanding(tx, payment.tenantId, {
        ...standing,
        periodEnd: end.toISOString(),
      });
      await this.tellRejected(tx, payment, { back: end > now ? this.until(standing, end) : null });
      return;
    }
    await this.tellRejected(tx, payment, { back: null });
  }

  /** TF-D6, TF-D7: whether trust first is on for the shop, and the rejection that took it away. */
  async shopTrust(tenantId: string): Promise<ShopTrust> {
    return this.tenants.runStandalone(async (tx) => {
      const rejected = await this.lastRejectionWithin(tx, tenantId);
      const restoredAt = await this.tenants.trustRestoredAt(tx, tenantId);
      return { on: rejected === null, rejected, restoredAt };
    });
  }

  /** TF-D7: the operator turns trust first back on for a shop, with a reason, in the platform audit. */
  async restore(
    tenantId: string,
    operatorId: string,
    reason: string,
    ip: string | null,
  ): Promise<ShopTrust> {
    const now = this.clock();
    await this.tenants.runStandalone(async (tx) => {
      const info = await this.tenants.findBillingInfo(tx, tenantId);
      if (!info) throw new ApiError('not_found', 'ShopNotFound', {});
      await this.tenants.restoreTrust(tx, tenantId, now);
      await this.platformAudit.recordWithin(tx, {
        actorType: PlatformActorType.Operator,
        actorId: operatorId,
        action: PlatformAuditAction.TrustFirstRestored,
        targetType: 'tenant',
        targetId: tenantId,
        result: AuditResult.Success,
        ip,
        summary: { tenantId, reason },
      });
    });
    return this.shopTrust(tenantId);
  }

  /** TF-D6: the newest rejection that counts -- from trust first's start day, and after the last "turn back on". */
  private async lastRejectionWithin(
    tx: Transaction,
    tenantId: string,
  ): Promise<PlanPaymentRecord | null> {
    const since = await this.settings.current(PlatformSettingKey.TrustFirstSince);
    const start = typeof since?.value === 'string' ? new Date(since.value) : new Date(0);
    const restored = await this.tenants.trustRestoredAt(tx, tenantId);
    const from = restored !== null && restored > start ? new Date(restored.getTime() + 1) : start;
    return this.payments.lastRejectedSinceWithin(tx, tenantId, from);
  }

  private async tellRejected(
    tx: Transaction,
    payment: PlanPaymentRecord,
    outcome: { back: Bilingual<string> | null } | { addon: Bilingual<string> },
  ): Promise<void> {
    await this.notices.send(
      tx,
      payment.tenantId,
      NotificationKind.AccountNotice,
      trustedPaymentRejectedWords(takaOf(payment.amount), outcome),
      NOTIFICATION_LINKS.billing,
    );
  }

  /** "the trial, until 16 Nov" or "Starter, until 9 Dec": what the shop went back to, when it still runs. */
  private backWords(standing: PlanStanding): Bilingual<string> | null {
    if (standing.periodEnd === null) return null;
    const end = new Date(standing.periodEnd);
    if (end <= this.clock()) return null;
    return this.until(standing, end);
  }

  private until(standing: PlanStanding, end: Date): Bilingual<string> | null {
    if (standing.state === TenantState.Trial) {
      return {
        bn: `ট্রায়াল, ${dhakaDay(end, 'bn')} পর্যন্ত`,
        en: `the trial, until ${dhakaDay(end, 'en')}`,
      };
    }
    if (standing.state !== TenantState.Active) return null;
    return {
      bn: `${dhakaDay(end, 'bn')} পর্যন্ত`,
      en: `until ${dhakaDay(end, 'en')}`,
    };
  }
}
