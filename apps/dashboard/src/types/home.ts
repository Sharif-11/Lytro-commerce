import type {
  BillingPaymentState,
  PlanPaymentKind,
  TutorialsHead,
  VisitChannel,
} from '@lytronix/validators';

/**
 * Mirrors `homeViewSchema` in apps/server/src/modules/team/dto/home-response.dto.ts (GET /home,
 * TENANT-DASHBOARD-DESIGN §7.1). Each part is null when the person may not see it (STF-11).
 */
export interface BeingChecked {
  count: number;
  amount: string;
}

export interface HomeView {
  products: { total: number; active: number } | null;
  /** `short`: products holding more for orders than is on hand (INV-15). */
  stock: { low: number; out: number; expiringBatches: number; short?: number } | null;
  /** Slice 4.8b: the orders' jobs and figures, for someone who may read orders. */
  orders: {
    toConfirm: number;
    callsDue: number;
    toShip: number;
    today: number;
    yesterday: number;
    monthSales: string;
  } | null;
  balance: { amount: string; low: boolean; freeSms: { used: number; limit: number | null } } | null;
  topUpsBeingChecked: BeingChecked | null;
  paymentsBeingChecked: BeingChecked | null;
  /** Slice 5.8, part 3: transaction IDs shoppers typed, waiting for staff. */
  paymentsToVerify: number | null;
  /** BIL-19: the rejected or lapsed payment to Lytro to act on, if any. */
  paymentNeedingYou: {
    id: string;
    kind: PlanPaymentKind;
    amount: string;
    state: BillingPaymentState;
    /** TRUST-FIRST-PAYMENTS: it was on before its check, so its rejection put the shop back. */
    trusted?: boolean;
  } | null;
  staffWithoutPassword: number | null;
  fastSpendAlertedAt: string | null;
  checklist: {
    /** The two zones' charges, and the home area they are named after ("Inside Dhaka city"). */
    deliveryCharges: { area: { en: string; bn: string }; inside: string; outside: string };
    firstProduct: boolean;
    logo: boolean;
    linkShared: boolean;
    /** A payment method is on with an active account. */
    wallet: boolean;
    /** A listener phone is paired and not cancelled. */
    smsEvents: boolean;
    listenerPhone: boolean;
    apiKey: boolean;
    /** Batch 4: the shop has its WhatsApp; while it has none, the owner's phone to offer with one tap. */
    whatsapp: boolean;
    whatsappOffer: string | null;
    /** §7.35 (2026-12-03): the owner has a phone for their SMS; without one, the checklist asks for it. */
    ownerPhone: boolean;
  } | null;
  /** §7.49a: the set-up card's videos for the owner -- the next one large, one line once the four are watched, or none. */
  tutorialsHead: TutorialsHead | null;
  /** MORE-ORDERS-PLAN MO-4: the incomplete orders to call, one per phone -- orders:read. */
  incompleteOrders?: number | null;
  /** MO-6: the funnel from visit to order, today and over 7 days -- orders:read. */
  funnel?: HomeFunnel | null;
}

/** MO-6: one span's funnel. */
export interface HomeFunnelFigures {
  people: number;
  form: number;
  phone: number;
  confirm: number;
  orders: number;
}

/** MO-6: Home's card. */
export interface HomeFunnel {
  today: HomeFunnelFigures;
  week: HomeFunnelFigures;
  topChannel: VisitChannel | null;
}
