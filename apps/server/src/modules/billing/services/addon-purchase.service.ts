import { Inject, Injectable } from '@nestjs/common';
import { EdgePurges } from '../../shared/edge-cache/services/edge-purges';
import type { BillingInfoRow, Transaction } from '@lytronix/db';
import {
  ActorType,
  ADDON_OFFER_QUANTITIES,
  ADDON_WARNING_DAYS,
  AddonKind,
  AddonPurchaseStatus,
  AddonRenewal,
  AuditAction,
  AuditResult,
  BRAND_IDENTITY_ADDON,
  BUYABLE_ADDON_KINDS,
  featureOn,
  InvoiceKind,
  isUsageLimitKey,
  LedgerEntryType,
  limitOf,
  paidByOf,
  PlanPaymentKind,
  PlanPaymentStatus,
  TenantState,
  type PlanLimits,
  type AddonPriceQuery,
  type QuoteAddonInput,
} from '@lytronix/validators';
import { NotificationKind } from '@lytronix/validators';
import { ApiError } from '../../../common/api-error';
import type { Bilingual } from '../../../common/i18n/bilingual';
import type { MessageKey } from '../../../common/i18n/message-key';
import { DAY_MS, daysUntil, HOUR_MS } from '../../../common/time';
import { AuditService } from '../../audit/services/audit.service';
import { BalanceService } from '../../balance/services/balance.service';
import { InvoicesService } from '../../payments/services/invoices.service';
import { PlanPaymentsService } from '../../payments/services/plan-payments.service';
import type { InvoiceRecord } from '../../payments/types/invoice';
import type { PlanPaymentRecord, WalletSubmission } from '../../payments/types/plan-payment';
import { MessagingService } from '../../shared/messaging/services/messaging.service';
import { StaffService } from '../../staff/services/staff.service';
import { TenantCache } from '../../tenancy/services/tenant-cache';
import { TenantService } from '../../tenancy/services/tenant.service';
import type { AddonsStore } from '../ports/addons-store';
import { ADDONS_STORE, CLOCK } from '../tokens';
import type {
  ActiveAddon,
  AddonOffer,
  AddonPriceView,
  AddonPurchaseRecord,
  AddonPurchaseResult,
  AddonQuote,
  AddonRecord,
  RenewingAddon,
  ShopAddons,
} from '../types/addon';
import { canTake, periodEndFor } from './addon-eligibility';
import { AddonPackService, packPrice } from './addon-pack.service';
import { addonPrice, allowanceUnitUses, renewalPrice, type AddonPeriod } from './addon-price';
import {
  AddonRenewalService,
  carriedUnitSize,
  NOT_RENEWING,
  type OwnPeriod,
} from './addon-renewal.service';
import { assertAmountHeld, assertAmountSeen } from './amount-seen';
import { ADDON_NOT_TAKEN, addonPaymentToBalanceWords, countedName } from './billing-notice-words';
import { BillingTermsService } from './billing-terms.service';
import { addonLine } from './plan-invoicing.service';
import { ShopLimitsService } from './shop-limits.service';
import { TopUpInvoicing } from './top-up-invoicing';
import { AccountNotices } from '../../notifications/services/account-notices';
import { NOTIFICATION_LINKS } from '../../notifications/notification-words';

// BIL-09: an add-on's quote is held for 30 minutes, as a plan's is.
const QUOTE_HOLD_MS = HOUR_MS / 2;

// PLN-14: the least an add-on costs, so a purchase on a period's last day still charges something.
const MIN_PRICE = 1;

// PLN-14: what the owner is told when an approved wallet payment could not add its add-on, by why it could not.
const NOT_TAKEN: Partial<Record<MessageKey, Bilingual<string>>> = {
  AddonNotAvailable: ADDON_NOT_TAKEN.notAvailable,
  AddonAlreadyActive: ADDON_NOT_TAKEN.alreadyActive,
  AddonLimitUnlimited: ADDON_NOT_TAKEN.unlimited,
};

/** The running period an add-on would be bought into, and the shop it belongs to. */
interface Buying {
  info: BillingInfoRow;
  period: AddonPeriod;
}

/**
 * What decides whether an add-on can be taken: the shop's limits, its add-ons, its plan's features, and whether it is in
 * a paid period (PLN-20).
 */
interface Holdings {
  limits: PlanLimits | null;
  active: ActiveAddon[];
  features: Record<string, boolean> | null;
  paidPeriod: boolean;
}

/** A quoted add-on payment's purchase, its item, and the shop as it stands at payment. */
interface Paying {
  purchase: AddonPurchaseRecord;
  addon: AddonRecord;
  info: BillingInfoRow | null;
}

/**
 * PLN-14: why the shop cannot take this add-on, whatever the catalogue now says of it: a feature it already has, or a
 * limit that is already unlimited (PLN-19). Null when it can.
 */
function takeRefusal(addon: AddonRecord, holdings: Holdings): ApiError | null {
  if (addon.kind === AddonKind.Feature) {
    return featureOn(addon.key, holdings)
      ? new ApiError('conflict', 'AddonAlreadyActive', {})
      : null;
  }
  // PLN-20 (Phase 7 Slice 7.6): an allowance covers uses for a paid period, so a shop with none -- pay-as-you-go, a
  // no-expiry plan -- isn't offered one; it pays per use from the balance.
  if (addon.kind === AddonKind.Allowance) {
    return holdings.paidPeriod
      ? null
      : new ApiError('plan_feature_unavailable', 'AddonNotAvailable', {});
  }
  if (
    addon.limitKey === null ||
    !isUsageLimitKey(addon.limitKey) ||
    limitOf(holdings.limits, addon.limitKey) === null
  ) {
    return new ApiError('conflict', 'AddonLimitUnlimited', {});
  }
  return null;
}

/** 1, 2, ... up to `most`: the quantities one request may buy. */
function upTo(most: number): number[] {
  return Array.from({ length: most }, (_, index) => index + 1);
}

/**
 * PLN-14: why `quantity` of this add-on cannot be bought now, or null when it can: an item no longer for sale, more than
 * one of a feature, or one the shop cannot take.
 */
function refusalOf(addon: AddonRecord, quantity: number, holdings: Holdings): ApiError | null {
  if (addon.retiredAt || !BUYABLE_ADDON_KINDS.includes(addon.kind)) {
    return new ApiError('not_found', 'AddonNotFound', {});
  }
  if (addon.kind === AddonKind.Feature && quantity !== 1) {
    return new ApiError('validation_error', 'AddonOnlyOne', {});
  }
  return takeRefusal(addon, holdings);
}

/**
 * PLN-13, PLN-14, BRN-05: buying add-ons. An add-on is bought into the shop's running paid period and ends with it,
 * priced for what is left of it; it is quoted like a plan (a held `plan_payments` row with a pending purchase) and
 * paid from the balance at once, or by wallet, activated when an operator approves the payment (BIL-02). The
 * pay-as-you-go and no-expiry periods follow in Slice 10a.2's second part; a trial or a lapsed shop buys none.
 */
@Injectable()
export class AddonPurchaseService {
  constructor(
    @Inject(ADDONS_STORE) private readonly store: AddonsStore,
    @Inject(TenantService) private readonly tenants: TenantService,
    @Inject(BillingTermsService) private readonly terms: BillingTermsService,
    @Inject(ShopLimitsService) private readonly shopLimits: ShopLimitsService,
    @Inject(AddonRenewalService) private readonly renewals: AddonRenewalService,
    @Inject(AddonPackService) private readonly packs: AddonPackService,
    @Inject(PlanPaymentsService) private readonly payments: PlanPaymentsService,
    @Inject(BalanceService) private readonly balance: BalanceService,
    @Inject(TopUpInvoicing) private readonly topUps: TopUpInvoicing,
    @Inject(InvoicesService) private readonly invoices: InvoicesService,
    @Inject(StaffService) private readonly staff: StaffService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(MessagingService) private readonly sms: MessagingService,
    @Inject(AccountNotices) private readonly notices: AccountNotices,
    @Inject(TenantCache) private readonly tenantCache: TenantCache,
    @Inject(CLOCK) private readonly clock: () => Date,
    @Inject(EdgePurges) private readonly edge: EdgePurges,
  ) {}

  /**
   * PLN-13, PLN-14: every add-on for sale, with what it costs for the rest of the period -- for each quantity one request
   * buys, worked out as that request would be (BIL-09) -- its days left, and what a whole next period of one costs. Where
   * the shop can't buy it now, no price and the reason its quote would give: no running paid period, an unlimited limit,
   * a feature it already has.
   */
  async offers(tenantId: string): Promise<AddonOffer[]> {
    const now = this.clock();
    const [catalogue, buying] = await Promise.all([
      this.store.run((tx) => this.store.list(tx, false)),
      this.buyingOf(tenantId, now),
    ]);
    const holdings = buying ? await this.holdingsOf(tenantId, buying.info) : null;
    return catalogue.flatMap((addon): AddonOffer[] => {
      const pack = addon.kind === AddonKind.Pack;
      if (!pack && !BUYABLE_ADDON_KINDS.includes(addon.kind)) return [];
      const blockedBy: MessageKey | null =
        !buying || !holdings
          ? 'AddonNotAvailable'
          : pack
            ? null
            : (refusalOf(addon, 1, holdings)?.messageKey ?? null);
      if (blockedBy !== null || !buying) {
        return [
          {
            addon,
            price: null,
            expiresAt: null,
            blockedBy,
            amounts: [],
            uses: null,
            daysLeft: null,
            renewalPrice: null,
          },
        ];
      }
      // PLN-15: a pack's price is fixed and it has no end; it is bought by `POST /addons/packs`.
      if (pack) {
        const amounts = upTo(ADDON_OFFER_QUANTITIES).map((quantity) =>
          Number(packPrice(addon, quantity)),
        );
        const price = amounts[0] ?? null;
        return [
          {
            addon,
            price,
            expiresAt: null,
            blockedBy,
            amounts,
            uses: null,
            daysLeft: null,
            renewalPrice: null,
          },
        ];
      }
      const most = addon.kind === AddonKind.Feature ? 1 : ADDON_OFFER_QUANTITIES;
      const amounts = upTo(most).map((quantity) =>
        this.priceOf(addon, quantity, buying.period, now),
      );
      return [
        {
          addon,
          price: amounts[0] ?? null,
          expiresAt: buying.period.end,
          blockedBy,
          amounts,
          // D7-64: the uses each quantity buys, exactly as its purchase would keep them (quantity times one unit's).
          uses:
            addon.kind === AddonKind.Allowance && addon.unitSize !== null
              ? amounts.map(
                  (amount, index) =>
                    (index + 1) *
                    allowanceUnitUses(
                      addon.unitSize ?? 0,
                      addon.price,
                      index + 1,
                      amount.toFixed(2),
                    ),
                )
              : null,
          daysLeft: daysUntil(now, buying.period.end),
          renewalPrice: Number(renewalPrice(addon.price, 1, buying.period.months ?? 1)),
        },
      ];
    });
  }

  /**
   * PLN-14 (UI/UX batch 2): what `quantity` of an add-on costs now, held nowhere -- the buy sheet asks it for a quantity
   * past the offer's first ADDON_OFFER_QUANTITIES. Refused as a quote of that quantity would be; a pack's price is fixed.
   */
  async price(tenantId: string, input: AddonPriceQuery): Promise<AddonPriceView> {
    const now = this.clock();
    const buying = await this.buyingOf(tenantId, now);
    if (!buying) throw new ApiError('plan_feature_unavailable', 'AddonNotAvailable', {});
    const addon = await this.store.run((tx) => this.store.findById(tx, input.addonId));
    if (!addon) throw new ApiError('not_found', 'AddonNotFound', {});
    if (addon.kind === AddonKind.Pack) {
      if (addon.retiredAt) throw new ApiError('not_found', 'AddonNotFound', {});
      const amount = packPrice(addon, input.quantity);
      assertAmountHeld(amount);
      return { quantity: input.quantity, amount: Number(amount), uses: null };
    }
    const refusal = refusalOf(addon, input.quantity, await this.holdingsOf(tenantId, buying.info));
    if (refusal) throw refusal;
    const amount = this.priceOf(addon, input.quantity, buying.period, now);
    assertAmountHeld(amount.toFixed(2));
    const uses =
      addon.kind === AddonKind.Allowance && addon.unitSize !== null
        ? input.quantity *
          allowanceUnitUses(addon.unitSize, addon.price, input.quantity, amount.toFixed(2))
        : null;
    return { quantity: input.quantity, amount, uses };
  }

  /**
   * PLN-14, BIL-09: prices the add-on to the period's end and holds the price for 30 minutes -- the request, made when
   * the seller commits, refused when the price is no longer the one shown (`assertAmountSeen`).
   */
  async quote(tenantId: string, input: QuoteAddonInput): Promise<AddonQuote> {
    const now = this.clock();
    const buying = await this.buyingOf(tenantId, now);
    if (!buying) throw new ApiError('plan_feature_unavailable', 'AddonNotAvailable', {});
    const addon = await this.store.run((tx) => this.store.findById(tx, input.addonId));
    if (!addon) throw new ApiError('not_found', 'AddonNotFound', {});
    const refusal = refusalOf(addon, input.quantity, await this.holdingsOf(tenantId, buying.info));
    if (refusal) throw refusal;

    const amount = this.priceOf(addon, input.quantity, buying.period, now).toFixed(2);
    assertAmountHeld(amount);
    assertAmountSeen(input.amount, amount);
    return this.store.run(async (tx) => {
      const payment = await this.payments.quote(
        tx,
        {
          tenantId,
          kind: PlanPaymentKind.Addon,
          planId: null,
          billingTermId: null,
          amount,
          creditAmount: '0',
        },
        now,
      );
      // It keeps what the catalogue says now, so a later edit never changes what was bought (PLN-13).
      await this.store.insertPurchase(tx, {
        tenantId,
        addonId: addon.id,
        kind: addon.kind,
        limitKey: addon.limitKey,
        // D7-64: an allowance's uses follow what this purchase paid for; a limit's size is the catalogue's.
        unitSize:
          addon.kind === AddonKind.Allowance && addon.unitSize !== null
            ? allowanceUnitUses(addon.unitSize, addon.price, input.quantity, amount)
            : addon.unitSize,
        quantity: input.quantity,
        price: amount,
        paidFrom: 'balance',
        planPaymentId: payment.id,
        expiresAt: buying.period.end,
        renews: input.renews,
      });
      return { payment, addon, quantity: input.quantity, expiresAt: buying.period.end };
    });
  }

  /**
   * PLN-14, BIL-08: pays a quoted add-on from the balance -- atomic and instant: the charge, the add-on counting from
   * now, its invoice (BIL-12) and the shop's activity entry, together or not at all. Nothing is charged for an add-on
   * the shop can no longer take.
   */
  async confirmFromBalance(
    paymentId: string,
    tenantId: string,
    ip?: string | null,
  ): Promise<AddonPurchaseResult> {
    const now = this.clock();
    const result = await this.tenants.runStandalone(async (tx) => {
      const payment = await this.payments.findForUpdate(tx, paymentId);
      if (!payment || payment.tenantId !== tenantId || payment.kind !== PlanPaymentKind.Addon) {
        throw new ApiError('not_found', 'PlanPaymentNotFound', {});
      }
      if (payment.status !== PlanPaymentStatus.Pending) {
        throw new ApiError('conflict', 'PlanPaymentNotPending', {});
      }
      if (now.getTime() - payment.quotedAt.getTime() > QUOTE_HOLD_MS) {
        throw new ApiError('conflict', 'QuoteExpired', {});
      }
      const refusal = await this.refusalAt(await this.payingOf(tx, payment), now);
      if (refusal) throw refusal;

      await this.balance.charge(tx, {
        tenantId,
        type: LedgerEntryType.Addon,
        amount: payment.amount,
        reference: { planPaymentId: payment.id },
      });
      await this.payments.markVerifiedDirect(tx, payment.id, now);
      return {
        payment: { ...payment, status: PlanPaymentStatus.Verified, verifiedAt: now },
        invoice: await this.activate(tx, payment, now, ip),
      };
    });
    // The storefront's cached shop carries its limits; the new one applies from the next request.
    this.tenantCache.invalidateTenant(tenantId);
    await this.edge.shopLater(tenantId); // D9-32: and the pages Cloudflare keeps.
    return result;
  }

  /** BIL-02: the tenant's "I have paid" wallet submission -- enters the operator's queue; nothing activates yet. */
  submitWalletPayment(
    paymentId: string,
    tenantId: string,
    input: WalletSubmission,
  ): Promise<PlanPaymentRecord> {
    return this.payments.submitWalletPayment(paymentId, tenantId, input, [PlanPaymentKind.Addon]);
  }

  /**
   * PLN-14: a paid add-on takes effect, in the payment's transaction -- from the balance, or approved from the queue
   * (D2-1). It runs into the paid period running now, never shorter than quoted and never re-priced. When the shop can
   * take no add-on any more -- its period ended, the limit became unlimited, the feature is already on -- the money
   * already paid goes to its balance instead, the owner is told, and there is no invoice: null.
   */
  async activate(
    tx: Transaction,
    payment: PlanPaymentRecord,
    now: Date,
    ip?: string | null,
    actorType: ActorType = ActorType.User,
  ): Promise<InvoiceRecord | null> {
    const paying = await this.payingOf(tx, payment);
    const refusal = await this.refusalAt(paying, now);
    if (refusal || !paying.info) {
      await this.creditInstead(tx, payment, paying, refusal, ip);
      return null;
    }
    return this.finish(
      tx,
      payment,
      paying,
      await this.turnOn(tx, payment, paying, now),
      ip,
      actorType,
    );
  }

  /**
   * TRUST-FIRST-PAYMENTS: whether a paid add-on can be taken now. One that can't turns into a balance credit at its check
   * (PLN-14), and an unchecked credit is never trusted (TF-D4), so such a payment waits for its check.
   */
  async canTurnOn(tx: Transaction, payment: PlanPaymentRecord, now: Date): Promise<boolean> {
    const paying = await this.payingOf(tx, payment);
    return paying.info !== null && (await this.refusalAt(paying, now)) === null;
  }

  /** TRUST-FIRST-PAYMENTS: the add-on a payment buys, by name and count, as a notice names it. */
  async nameOfPayment(tx: Transaction, payment: PlanPaymentRecord): Promise<Bilingual<string>> {
    const { purchase, addon } = await this.payingOf(tx, payment);
    return countedName({ bn: addon.labelBn, en: addon.labelEn }, purchase.quantity);
  }

  /** TRUST-FIRST-PAYMENTS: the half of `activate` that switches the add-on on, with no invoice yet; its id. */
  async turnOnTrusted(tx: Transaction, payment: PlanPaymentRecord, now: Date): Promise<string> {
    const paying = await this.payingOf(tx, payment);
    await this.turnOn(tx, payment, paying, now);
    return paying.purchase.id;
  }

  /** TRUST-FIRST-PAYMENTS: a trusted add-on's check: its invoice and the shop's log, for the window it was given. */
  async finishTrusted(
    tx: Transaction,
    payment: PlanPaymentRecord,
    ip?: string | null,
  ): Promise<InvoiceRecord | null> {
    const paying = await this.payingOf(tx, payment);
    const { startsAt, expiresAt } = paying.purchase;
    if (!paying.info || startsAt === null) return null;
    return this.finish(tx, payment, paying, { startsAt, expiresAt }, ip, ActorType.User);
  }

  /** The add-on's window: a renewal's own, else from now to the shop's period end, never shorter than quoted. */
  private async turnOn(
    tx: Transaction,
    payment: PlanPaymentRecord,
    paying: Paying,
    now: Date,
  ): Promise<{ startsAt: Date; expiresAt: Date }> {
    const { purchase, info } = paying;
    if (!info) throw new Error('an add-on turned on for a shop with no billing info');
    // A renewal for another period keeps its own window; a fresh purchase runs from now to the shop's period end, or
    // its own 30 days, never shorter than quoted.
    const startsAt = purchase.startsAt ?? now;
    const runsTo = purchase.startsAt ? purchase.expiresAt : periodEndFor(info, now);
    const expiresAt = runsTo > purchase.expiresAt ? runsTo : purchase.expiresAt;
    const paidByWallet = payment.transactionId !== null;
    await this.store.activatePurchase(tx, purchase.id, {
      startsAt,
      expiresAt,
      paidFrom: paidByWallet ? 'wallet' : 'balance',
    });
    return { startsAt, expiresAt };
  }

  /** The half of `activate` that comes with the money's check: the invoice and the shop's log. */
  private async finish(
    tx: Transaction,
    payment: PlanPaymentRecord,
    paying: Paying,
    window: { startsAt: Date; expiresAt: Date },
    ip: string | null | undefined,
    actorType: ActorType,
  ): Promise<InvoiceRecord> {
    const { purchase, addon, info } = paying;
    const { startsAt, expiresAt } = window;
    if (!info) throw new Error('an add-on finished for a shop with no billing info');

    const owner = await this.staff.ownerContactIn(tx, payment.tenantId);
    const invoice = await this.invoices.issue(
      tx,
      {
        tenantId: payment.tenantId,
        kind: InvoiceKind.Addon,
        planSnapshot: null,
        amount: payment.amount,
        creditAmount: '0',
        billingTermLabel: null,
        shopName: info.shopName,
        ownerName: owner?.name ?? null,
        planName: null,
        planVersion: null,
        periodStart: startsAt,
        periodEnd: expiresAt,
        discountAmount: '0',
        paymentMethod: paidByOf(payment.transactionId, payment.payMethod),
        paymentReference: payment.transactionId,
        planPaymentId: payment.id,
      },
      [addonLine(addon.labelEn, purchase.quantity, payment.amount, expiresAt)],
    );

    await this.audit.record(tx, {
      tenantId: payment.tenantId,
      actorType,
      actorId: null,
      action: AuditAction.AddonPurchased,
      ip: ip ?? null,
      targetType: 'addon_purchase',
      targetId: purchase.id,
      result: AuditResult.Success,
      summary: {
        key: addon.key,
        quantity: purchase.quantity,
        amount: payment.amount,
        expiresAt,
        invoiceNumber: invoice.number,
      },
    });
    return invoice;
  }

  /**
   * PLN-14, BRN-05: the add-ons the shop has now, how each will renew and whether it ends within the warning days without
   * renewing (the dashboard's banner), and whether its brand identity may be on.
   */
  async mine(tenantId: string): Promise<ShopAddons> {
    const now = this.clock();
    const [addons, info] = await Promise.all([
      this.store.run((tx) => this.store.listActive(tx, tenantId)),
      this.tenants.runStandalone((tx) => this.tenants.findBillingInfo(tx, tenantId)),
    ]);
    const outlook = await this.renewals.outlook(
      tenantId,
      info,
      addons.map((addon) => ({ ...addon, price: addon.monthlyPrice })),
      now,
    );
    const warnFrom = Math.max(...ADDON_WARNING_DAYS) * DAY_MS;
    return {
      addons: addons.map((addon) => {
        const renewal = outlook.get(addon.id) ?? AddonRenewal.WithPlan;
        const endsIn = addon.expiresAt.getTime() - now.getTime();
        return { ...addon, renewal, endsSoon: NOT_RENEWING.has(renewal) && endsIn <= warnFrom };
      }),
      brandIdentity: featureOn(BRAND_IDENTITY_ADDON, {
        active: addons,
        features: info?.featureSnapshot ?? null,
      }),
      packs: await this.packs.packsOf(tenantId),
    };
  }

  /**
   * PLN-14: an add-on that does not renew with the plan, renewed from the balance for its next period (the lifecycle
   * tick): its own payment, charge and invoice, continuing the add-on it renews. Throws when the balance is short
   * (`quota_exceeded`), and nothing is kept.
   */
  async renewFromBalance(from: RenewingAddon, next: OwnPeriod, now: Date): Promise<void> {
    const tenantId = from.tenantId;
    await this.tenants.runStandalone(async (tx) => {
      const payment = await this.payments.quote(tx, {
        tenantId,
        kind: PlanPaymentKind.Addon,
        planId: null,
        billingTermId: null,
        amount: next.price,
        creditAmount: '0',
      });
      await this.store.insertPurchase(tx, {
        tenantId,
        addonId: from.addonId,
        kind: from.kind,
        limitKey: from.limitKey,
        unitSize: carriedUnitSize(from, next.price),
        quantity: from.quantity,
        price: next.price,
        paidFrom: 'balance',
        planPaymentId: payment.id,
        startsAt: next.start,
        expiresAt: next.end,
        continuesId: from.id,
      });
      await this.balance.charge(tx, {
        tenantId,
        type: LedgerEntryType.Addon,
        amount: next.price,
        reference: { planPaymentId: payment.id },
      });
      await this.payments.markVerifiedDirect(tx, payment.id, now);
      await this.activate(tx, payment, now, null, ActorType.System);
    });
  }

  /** PLN-14: the owner switches one add-on's renewal on or off, until it ends. The add-ons as they now stand. */
  async setRenewal(
    tenantId: string,
    purchaseId: string,
    renews: boolean,
    ip?: string | null,
  ): Promise<ShopAddons> {
    const now = this.clock();
    await this.tenants.runStandalone(async (tx) => {
      const purchase = await this.store.findPurchaseForTenantForUpdate(tx, tenantId, purchaseId);
      if (
        !purchase ||
        purchase.status === AddonPurchaseStatus.Pending ||
        purchase.status === AddonPurchaseStatus.Cancelled
      ) {
        throw new ApiError('not_found', 'AddonNotFound', {});
      }
      if (purchase.status === AddonPurchaseStatus.Lapsed || purchase.expiresAt <= now) {
        throw new ApiError('conflict', 'AddonEnded', {});
      }
      if (purchase.renews === renews) return;
      await this.store.setRenews(tx, purchase.id, renews);
      await this.audit.record(tx, {
        tenantId,
        actorType: ActorType.User,
        actorId: null,
        action: AuditAction.AddonRenewalSet,
        ip: ip ?? null,
        targetType: 'addon_purchase',
        targetId: purchase.id,
        result: AuditResult.Success,
        summary: { renews },
      });
    });
    return this.mine(tenantId);
  }

  /** PLN-14: the shop's running paid period, or null when it can buy no add-on now. */
  private async buyingOf(tenantId: string, now: Date): Promise<Buying | null> {
    const info = await this.tenants.runStandalone((tx) =>
      this.tenants.findBillingInfo(tx, tenantId),
    );
    if (!canTake(info, now)) return null;
    if (info.periodStart && info.periodEnd) {
      const months = info.billingTermId
        ? (await this.terms.findById(info.billingTermId)).months
        : null;
      return { info, period: { start: info.periodStart, end: info.periodEnd, months } };
    }
    // PLN-14: nothing to align with -- the add-on runs its own 30 days, at the full monthly price.
    return { info, period: { start: now, end: periodEndFor(info, now), months: 1 } };
  }

  private async holdingsOf(tenantId: string, info: BillingInfoRow): Promise<Holdings> {
    const [limits, active] = await Promise.all([
      this.shopLimits.of(tenantId, info.planSnapshot),
      this.store.run((tx) => this.store.listActive(tx, tenantId)),
    ]);
    return {
      limits,
      active,
      features: info.featureSnapshot,
      paidPeriod:
        info.state === TenantState.Active && info.periodStart !== null && info.periodEnd !== null,
    };
  }

  /** The purchase a quoted add-on payment pays for, locked, with its item and the shop as it stands now. */
  private async payingOf(tx: Transaction, payment: PlanPaymentRecord): Promise<Paying> {
    const purchase = await this.store.findPurchaseByPaymentForUpdate(tx, payment.id);
    const addon = purchase && (await this.store.findById(tx, purchase.addonId));
    if (!purchase || !addon) throw new Error('an add-on payment has no purchase');
    return { purchase, addon, info: await this.tenants.findBillingInfo(tx, payment.tenantId) };
  }

  /**
   * PLN-14: why the shop cannot take a paid add-on now -- no running paid period, or nothing left for it to raise or
   * switch on. A paid add-on whose item has since been retired is still taken: what was bought runs (PLN-13).
   */
  private async refusalAt(paying: Paying, now: Date): Promise<ApiError | null> {
    if (!canTake(paying.info, now)) {
      return new ApiError('plan_feature_unavailable', 'AddonNotAvailable', {});
    }
    return takeRefusal(paying.addon, await this.holdingsOf(paying.purchase.tenantId, paying.info));
  }

  /**
   * PLN-14: an approved wallet payment the shop can no longer use: the purchase is cancelled and the amount credited to
   * its balance as a top-up, with no refund (BAL-01) -- and the owner is told why, by SMS and email, as a confirmed
   * payment is (BIL-05).
   */
  private async creditInstead(
    tx: Transaction,
    payment: PlanPaymentRecord,
    { purchase, addon }: Paying,
    refusal: ApiError | null,
    ip?: string | null,
  ): Promise<void> {
    const tenantId = payment.tenantId;
    await this.store.cancelPurchase(tx, purchase.id);
    // D8-40: money that came by a wallet is a top-up now, as BIL-06's is, so the revenue report counts it once, when the
    // balance is spent, and not also as an add-on paid for.
    // Slice 9.8: that top-up is invoiced as every top-up is. Money paid from the balance just goes back to it, with no invoice.
    if (payment.transactionId !== null) {
      const topUp = await this.payments.asTopUpWithin(tx, payment, payment.amount, this.clock());
      await this.topUps.creditWithin(tx, topUp, payment.amount);
    } else {
      await this.balance.credit(tx, {
        tenantId,
        type: LedgerEntryType.TopUp,
        amount: payment.amount,
        reference: { planPaymentId: payment.id },
      });
    }
    await this.audit.record(tx, {
      tenantId,
      actorType: ActorType.User,
      actorId: null,
      action: AuditAction.BalanceToppedUp,
      ip: ip ?? null,
      targetType: 'plan_payment',
      targetId: payment.id,
      result: AuditResult.Success,
      summary: { amount: payment.amount, addon: addon.key, notTaken: refusal?.messageKey ?? null },
    });
    const why = (refusal && NOT_TAKEN[refusal.messageKey]) ?? ADDON_NOT_TAKEN.notAvailable;
    const words = addonPaymentToBalanceWords(
      payment.amount,
      { bn: addon.labelBn, en: addon.labelEn },
      why,
    );
    const owner = await this.staff.ownerContactIn(tx, tenantId);
    // The SMS keeps its English words (KNOWN-GAPS §127); the email goes in the owner's language.
    if (owner?.phone) {
      await this.sms.queueLifecycleNotice(tx, owner.phone, words.en.body, tenantId);
    }
    await this.notices.send(
      tx,
      tenantId,
      NotificationKind.AccountNotice,
      words,
      NOTIFICATION_LINKS.balance,
    );
  }

  private priceOf(addon: AddonRecord, quantity: number, period: AddonPeriod, now: Date): number {
    return Math.max(addonPrice(addon.price, quantity, period, now), MIN_PRICE);
  }
}
