import type { PlanOverLimit } from '@lytronix/validators/common';

/**
 * What the dashboard API answers for Lytro's own money (PR F): credits, plans, billing, usage, add-ons, invoices and the
 * payment page as the app draws it. Each mirrors the dashboard's own type (apps/dashboard/src/types/billing.ts,
 * balance.ts) as far as the app's screens read it.
 */

/** GET /balance: money is taka; credits are only how it is shown (PREPAID-PLAN CR-1). */
export interface Balance {
  amount: string;
  /** The credits a plan gave, part of `amount`: they never pay for a plan (PREPAID-PLAN A2). */
  prepaid?: string;
  held: string;
  frozen: boolean;
  topUpMin: number;
  topUpMax: number;
}

export interface LedgerEntry {
  id: number;
  type: string;
  amount: string;
  units: string | null;
  rateUsed: string | null;
  reference: unknown;
  balanceAfter: string;
  createdAt: string;
}

export interface LedgerPage {
  entries: LedgerEntry[];
  nextCursor: number | null;
}

export type PaymentKind = 'purchase' | 'renewal' | 'upgrade' | 'top_up' | 'addon';

export type BillingState =
  'awaiting' | 'checking' | 'paid' | 'rejected' | 'expired' | 'cancelled' | 'reversed';

/** BIL-19: one of the shop's payments to Lytro, as Billing lists it. */
export interface BillingPayment {
  id: string;
  kind: PaymentKind;
  planId: string | null;
  billingTermId: string | null;
  amount: string;
  state: BillingState;
  /** How it was paid: from credits (`balance`), a wallet, or a bank; null while nothing was sent. */
  method: string | null;
  transactionId: string | null;
  senderNumber: string | null;
  quotedAt: string;
  submittedAt?: string | null;
  note?: string | null;
  trustedAt?: string | null;
  planName: string | null;
  billingTerm: { labelEn: string; labelBn: string; months: number } | null;
  invoice: { id: string; number: number } | null;
  addons: { labelEn: string; labelBn: string; quantity: number }[];
  earlierShop: boolean;
}

export interface BillingPaymentPage {
  payments: BillingPayment[];
  page: number;
  pages: number;
  total: number;
}

export interface Plan {
  id: string;
  name: string;
  description: string | null;
  rank: number;
  forSale: boolean;
  limits: Record<string, number | null>;
  features?: Record<string, boolean>;
  suggested?: boolean;
  /** PREPAID-PLAN: Lytro's fee in a month's price; the rest comes back as credits. Null: no credits. */
  platformFee?: string | null;
}

export interface BillingTerm {
  id: string;
  labelBn: string;
  labelEn: string;
  months: number;
  visible: boolean;
  displayOrder: number;
}

export type PriceMove = 'renewal' | 'purchase' | 'upgrade' | 'downgrade';

/** BIL-09: what a plan costs this shop now on a term, and the one thing the shop can do with it. */
export interface PlanPriceOption {
  planId: string;
  planName: string;
  move: PriceMove;
  price: string;
  /** What is due now (an upgrade less the unused days' credit); null when it can't be worked out. */
  amount: string | null;
  credit: string | null;
  blockedBy: string | null;
  /**
   * OVER-QUOTA-ORDERS-DESIGN OQ-D2…OQ-D4, RF-2: what the shop holds past THIS plan on the term (lines × months), and
   * the whole taka the one payment adds when the credits don't cover it ('0.00' when they do; `amount` includes it).
   * Null when nothing is extra; absent from an older server.
   */
  overLimit?: PlanOverLimit | null;
}

/** A quoted or paid payment (PlanPayment): its id is what the next step names. */
export interface PlanPayment {
  id: string;
  kind: PaymentKind;
  amount: string;
  status: string;
  periodEnd?: string;
}

export interface Invoice {
  id: string;
  number: number;
  kind: string;
  amount: string;
  issuedAt: string;
  planName?: string | null;
  billingTermLabel: string | null;
  paymentMethod?: string | null;
}

export interface UsageFigure {
  metric: string;
  used: number;
  limit: number | null;
  unit: 'count' | 'bytes';
  perCycle: boolean;
}

export interface UsageView {
  cycleStart: string;
  cycleEnd: string;
  metrics: UsageFigure[];
}

export interface RateValue {
  key: string;
  value: string;
}

export interface AddonOffer {
  addon: {
    id: string;
    key: string;
    kind: 'limit' | 'pack' | 'feature' | 'allowance';
    limitKey: string | null;
    unitSize: number | null;
    price: string;
    labelEn: string;
    labelBn: string;
  };
  /** One, to the period's end, in taka. */
  price: number | null;
  expiresAt: string | null;
  blockedBy: string | null;
  /** Taka due now for 1, 2, … of it. */
  amounts: number[];
  daysLeft: number | null;
  renewalPrice: number | null;
}

export interface AddonQuote {
  payment: PlanPayment;
}

export interface Cancellation {
  cancelledAt: string | null;
}

/** The shop's state and plan as `/me` tells them (the dashboard's MeTenant, the parts PR F reads). */
export type TenantState =
  'trial' | 'active' | 'grace' | 'read_only' | 'locked' | 'archived' | 'deleted' | 'pay_as_you_go';

export interface LapseStages {
  grace: number;
  readOnly: number;
  locked: number;
  archived: number;
}

/** The payment page's state (PaymentSessionState). */
export type PayState =
  | 'awaiting_payment'
  | 'checking'
  | 'verified'
  | 'needs_review'
  | 'failed'
  | 'expired'
  | 'cancelled';

export type PayWay = 'automated' | 'listener' | 'manual';

/** One method Lytro takes now, with its console way and Lytro's account. */
export interface PayMethod {
  method: string;
  kind: 'wallet' | 'bank';
  way: PayWay;
  accountName: string;
  number: string | null;
  bank: {
    bankName: string;
    accountNumber: string;
    branch: string | null;
    routingNumber: string | null;
    swiftCode: string | null;
    instructions: string | null;
  } | null;
}

/** GET /billing/payments/:id/pay (or a top-up's): the payment page as the app draws it (G-40…G-56). */
export interface PayView {
  paymentId: string;
  kind: PaymentKind;
  label: string;
  amount: string;
  state: PayState;
  expiresAt: string;
  method: string | null;
  methods: PayMethod[];
  listenerOnline: boolean;
  idChangesLeft: number;
  gatewayResult: 'cancelled' | 'failed' | null;
  submitted: {
    method: string;
    transactionId: string;
    senderNumber: string | null;
    submittedAt: string;
  } | null;
  rejected: { note: string | null } | null;
  review: { reason: 'amount' | 'sender' | 'other' } | null;
  trust: {
    what: 'plan' | 'addon' | 'top_up';
    on: boolean;
    until: string | null;
    waits: 'open' | 'rejected' | null;
  } | null;
  pageUrl: string | null;
}
