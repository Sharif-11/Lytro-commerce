import type {
  ActiveAddonRow,
  AddonActivation,
  AddonEdit,
  AddonPurchaseRow,
  AddonRow,
  AddonUnits,
  NewAddonPurchaseValues,
  NewAddonValues,
  PaymentAddonRow,
  RenewingAddonRow,
} from '@lytronix/db';
import type { AddonRenewal, TenantState, UsageMetric } from '@lytronix/validators';
import type { MessageKey } from '../../../common/i18n/message-key';
import type { PlanPaymentRecord, QueuedPlanPayment } from '../../payments/types/plan-payment';
import type { InvoiceRecord } from '../../payments/types/invoice';

// The stored rows, as aliases of the shared types (ENGINEERING-STANDARDS §4), never copies.
export type AddonRecord = AddonRow;

/** PLN-13: an item as the operator's catalogue shows it. */
export interface OperatorAddonRecord extends AddonRecord {
  running: number;
  boughtThisMonth: number;
}
export type AddonPurchaseRecord = AddonPurchaseRow;
export type ActiveAddon = ActiveAddonRow;
export type RenewingAddon = RenewingAddonRow;
export type PaymentAddon = PaymentAddonRow;
export type { AddonActivation, AddonEdit, AddonUnits, NewAddonPurchaseValues, NewAddonValues };

/** PLN-14, UPG-14: one add-on carried into a new period -- the purchase it continues, and what carrying it costs. */
export interface AddonCarry {
  from: RenewingAddon;
  /** Whole taka, as a money string. */
  price: string;
}

/** PLN-13, PLN-14: an add-on for sale, with what one costs for the rest of the shop's period. */
export interface AddonOffer {
  addon: AddonRecord;
  /** Whole taka for one, prorated to the period's end (PLN-14); null when the shop can't buy it now. */
  price: number | null;
  /** Until when it would run: the plan period's end; null with no price. */
  expiresAt: Date | null;
  /**
   * Why the shop can't buy it now -- no running paid period (a trial, grace, a lapsed shop), a limit already unlimited,
   * a feature it already has -- as the quote would refuse it; null when it can (Slice 11.5c).
   */
  blockedBy: MessageKey | null;
  /**
   * BIL-09: whole taka for 1, 2, ... up to the most one request buys (one of a feature), each worked out on its own total
   * as its request would be -- the price is rounded once, so two are not always twice one. Empty with no price.
   */
  amounts: number[];
  /**
   * PLN-20, D7-64: for an allowance, the uses 1, 2, ... units buy now, beside `amounts` -- its monthly uses for each
   * month paid for, prorated as each total's own price -- so the buy sheet shows what a purchase really gives. Null for
   * anything else, or with no price.
   */
  uses: number[] | null;
  /** The days left to its end that the price is for; null for a pack, which never ends, or with no price. */
  daysLeft: number | null;
  /**
   * PLN-14, UPG-14: whole taka one costs for a whole next period -- the term's months when it renews with the plan, its
   * own 30 days otherwise; null for a pack or with no price.
   */
  renewalPrice: number | null;
}

/** PLN-14: a quoted add-on, held like a plan quote (BIL-09), paid by confirming its payment. */
/** PLN-14 (UI/UX batch 2): what a quantity of an add-on costs now -- held nowhere, and an allowance's uses for it. */
export interface AddonPriceView {
  quantity: number;
  amount: number;
  uses: number | null;
}

export interface AddonQuote {
  payment: PlanPaymentRecord;
  addon: AddonRecord;
  quantity: number;
  expiresAt: Date;
}

/**
 * PLN-14: an add-on paid for: its payment and its invoice (BIL-12) -- or, for a wallet payment waiting in the
 * operator's queue, no invoice yet.
 */
export interface AddonPurchaseResult {
  payment: PlanPaymentRecord;
  invoice: InvoiceRecord | null;
}

/**
 * PLN-14: an add-on the shop has, how it will renew, and whether it ends within the warning days without renewing --
 * what the dashboard's banner shows.
 */
export type ShopAddon = ActiveAddon & { renewal: AddonRenewal; endsSoon: boolean };

/** RTE-11, PLN-15: what is left of the shop's packs for one metric, and whether auto-buy is on for it. */
export interface ShopPack {
  metric: UsageMetric.Requests;
  /** In the metric's own unit: requests. */
  left: number;
  autoBuy: boolean;
}

/** PLN-14, BRN-05, PLN-15: what the shop has now, what that switches on, and its packs. */
export interface ShopAddons {
  addons: ShopAddon[];
  brandIdentity: boolean;
  packs: ShopPack[];
}

/** ADM-06: a payment waiting in the operator's queue, with its shop and the add-ons it pays for. */
export type QueuedPayment = QueuedPlanPayment & {
  addons: PaymentAddon[];
  /** TRUST-FIRST-PAYMENTS: the shop's standing a rejection would put back; null when it was not trusted. */
  trustBefore: { state: TenantState; planId: string | null; periodEnd: string | null } | null;
};
