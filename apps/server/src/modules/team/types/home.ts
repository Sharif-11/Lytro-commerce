import type { TutorialsHead, VisitChannel } from '@lytronix/validators';
import type { OrderHomeView } from '../../orders/types/orders';
import type { PaymentNeedingAttention } from '../../payments/types/plan-payment';

/** BAL-03, BIL-04: payments the shop submitted that the operator is still checking. */
export interface BeingChecked {
  count: number;
  amount: string;
}

/**
 * SUP-01: the set-up checklist's items the server can tell. "Shop created" and the delivery charges are done from the
 * start (the home-area defaults, DLV-01), shown with their amounts; the items that wait for later work (a courier,
 * SMS events, a listener phone) are the dashboard's to grey out.
 */
export interface SetupChecklist {
  /** The two zones' charges, and the home area they are named after ("Inside Dhaka city"). */
  deliveryCharges: { area: { en: string; bn: string }; inside: string; outside: string };
  firstProduct: boolean;
  logo: boolean;
  linkShared: boolean;
  /** A payment method is on with an active account. */
  wallet: boolean;
  /** A listener phone is paired and not cancelled (Slice 5.8, part 4). */
  smsEvents: boolean;
  listenerPhone: boolean;
  apiKey: boolean;
  /** Batch 4 (the owner, 2026-12-02): the shop has its WhatsApp, and while it has none, the owner's phone to offer. */
  whatsapp: boolean;
  whatsappOffer: string | null;
  /**
   * TENANT-DASHBOARD-DESIGN §7.35 (the owner, 2026-12-03): the owner has a phone for their SMS. An owner who signed up
   * with Google, Facebook or email has none until they give one, and Home's checklist asks for it.
   */
  ownerPhone: boolean;
}

/**
 * The Home screen in one read (TENANT-DASHBOARD-DESIGN §7.1). Each part is null when the caller may not see it, so a
 * staff member's Home holds only their own jobs (STF-11); the checklist is the owner's alone.
 */
export interface HomeView {
  /** PRD-12: products not archived, and the active ones -- products:read. */
  products: { total: number; active: number } | null;
  /** INV-08, INV-13: active products low or out of stock, and batches expiring soon -- inventory:read. */
  stock: { low: number; out: number; expiringBatches: number; short: number } | null;
  /** Slice 4.8b: the orders to confirm, calls due, deliveries to ship, today's and yesterday's, the month's sales. */
  orders: OrderHomeView | null;
  /** BAL-01, BAL-13, AUTH-21: the balance, whether it is low, and this cycle's free SMS -- balance:read. */
  balance: { amount: string; low: boolean; freeSms: { used: number; limit: number | null } } | null;
  /** BAL-03: top-ups being checked -- balance:read. */
  topUpsBeingChecked: BeingChecked | null;
  /** BIL-04, PLN-14: plan and add-on payments being checked -- payments:read. */
  paymentsBeingChecked: BeingChecked | null;
  /** Slice 5.8, part 3: transaction IDs shoppers typed, waiting for staff -- payments:read. */
  paymentsToVerify: number | null;
  /**
   * BIL-19: the rejected or lapsed payment to act on, until the shop pays again or the attention days pass -- a
   * top-up with balance:read, the rest with payments:read; null also when there is none.
   */
  paymentNeedingYou: PaymentNeedingAttention | null;
  /** STF-13, AUTH-31: active staff who have not yet chosen their own password -- staff:read. */
  staffWithoutPassword: number | null;
  /** RTE-12: this cycle's last fast-spend alert -- keys:manage; null also when there was none. */
  fastSpendAlertedAt: Date | null;
  checklist: SetupChecklist | null;
  /**
   * TENANT-DASHBOARD-DESIGN §7.49a: the head of the set-up card -- the next video large, or one line once the first four
   * are watched -- for the owner while the card is open and the shop has had no order; null otherwise.
   */
  tutorialsHead: TutorialsHead | null;
  /** MORE-ORDERS-PLAN MO-4: the incomplete orders to call, one per phone -- orders:read. */
  incompleteOrders: number | null;
  /** MO-6: the funnel from visit to order, today and over 7 days, with the 7 days' main channel -- orders:read. */
  funnel: HomeFunnel | null;
}

/** MO-6: one span's funnel: who opened the shop, the form, gave a phone, tapped confirm, and the orders placed. */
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
