import type {
  ComboPartStockRow,
  InsertOrder,
  InsertOrderLineComponent,
  SelectOrderLineComponent,
  NewOrderCall,
  NewOrderHistory,
  NewOrderPayment,
  OrderHomeCounts,
  SelectCourierEvent,
  SelectCourierParcel,
  OrderLinePatch,
  OrderListFilter,
  OrderPatch,
  StockVariantRow,
  Transaction,
} from '@lytronix/db';
import type { ParcelReading } from '@lytronix/validators';
import type {
  NewOrderLine,
  OrderCallRecord,
  OrderHistoryRecord,
  OrderLineRecord,
  OrderPaymentRecord,
  OrderRecord,
  OrderSummaryRow,
  UnnumberedOrder,
} from '../types/orders';

/**
 * ORD-01 to ORD-14, ORD-51: a shop's orders, their items, history and calls. Deleting an order that shipped or was paid
 * is refused by the database as an `OrderKept`; an order's number, tracking ID and source never change.
 */
export interface OrderStore {
  run<T>(tenantId: string, work: (tx: Transaction) => Promise<T>): Promise<T>;
  /** CRR-08 (Phase 6): the order's one live parcel, if it has one. */
  liveParcel(
    tx: Transaction,
    tenantId: string,
    orderId: string,
  ): Promise<SelectCourierParcel | null>;
  /** CRR-06, CRR-07: the order's newest parcel in any state, for its page. */
  latestParcel(
    tx: Transaction,
    tenantId: string,
    orderId: string,
  ): Promise<SelectCourierParcel | null>;
  /** CRR-12 (Slice 6.2): a parcel's news, newest first, up to `limit`. */
  listParcelEvents(
    tx: Transaction,
    tenantId: string,
    parcelId: string,
    limit: number,
  ): Promise<SelectCourierEvent[]>;
  /** Read agreed 2026-11-05: the courier's latest words about an order's live parcel, for its tracking. */
  latestCourierMessage(
    tx: Transaction,
    tenantId: string,
    orderId: string,
  ): Promise<SelectCourierEvent | null>;
  /** Slice 6.7: what an order's live parcel's courier status means here, for tracking's going-back line. */
  liveParcelReading(
    tx: Transaction,
    tenantId: string,
    orderId: string,
  ): Promise<ParcelReading | null>;
  /** The variants an item may name, with their products, as the stock ledger knows them. */
  findVariants(tx: Transaction, tenantId: string, variantIds: string[]): Promise<StockVariantRow[]>;
  /** ORD-04: the day's next number, gap-free; the day's counter stays locked until the transaction ends. */
  nextNumber(tx: Transaction, tenantId: string, day: string): Promise<number>;
  /** QTA-01, QTA-05: the shop's handling, counted one order at a time until the transaction ends. */
  lockHandling(tx: Transaction, tenantId: string): Promise<void>;
  /** QTA-01, QTA-04, QTA-05: the shop's orders handled at or after `since`, or ever when it is null. */
  countHandled(tx: Transaction, tenantId: string, since: Date | null): Promise<number>;
  /** OQ-1: the orders received through Lytro at or after `since` (ever when null); `openOnly` leaves out the locked. */
  countReceived(
    tx: Transaction,
    tenantId: string,
    since: Date | null,
    openOnly?: boolean,
  ): Promise<number>;
  /** OQ-3, OQ-7: the orders locked past the quota and not cancelled, oldest first (the first `limit`, or all). */
  quotaLockedIds(tx: Transaction, tenantId: string, limit: number | null): Promise<string[]>;
  /** OQ-12, OQ-14: how many orders are locked past the quota and not cancelled. */
  countQuotaLocked(tx: Transaction, tenantId: string, since?: Date | null): Promise<number>;
  /**
   * ORD-15, ORD-22: money recorded for an order, verified as it is recorded. A transaction ID on another live payment of
   * the shop is a `UniqueViolation('transactionId')`.
   */
  insertPayment(
    tx: Transaction,
    tenantId: string,
    values: NewOrderPayment,
  ): Promise<OrderPaymentRecord>;
  listPayments(tx: Transaction, tenantId: string, orderId: string): Promise<OrderPaymentRecord[]>;
  /** Slice 4.3b: one of the order's payments, held until the transaction ends. */
  lockPayment(
    tx: Transaction,
    tenantId: string,
    orderId: string,
    paymentId: string,
  ): Promise<OrderPaymentRecord | null>;
  /** Agreed 2026-10-30: a payment recorded by mistake, voided with its reason. */
  voidPayment(
    tx: Transaction,
    tenantId: string,
    paymentId: string,
    values: { voidedBy: string | null; voidReason: string },
  ): Promise<OrderPaymentRecord>;
  /** Agreed 2026-11-02 (Slice 5.4b read): a receipt holding this transaction ID is used by this payment. */
  markReceiptUsed(
    tx: Transaction,
    tenantId: string,
    transactionId: string,
    paymentId: string,
    sessionId: string | null,
  ): Promise<void>;
  /** Slice 5.4b: a voided payment's receipt is unclaimed again. */
  releaseReceiptOfPayment(tx: Transaction, tenantId: string, paymentId: string): Promise<void>;
  /** Agreed 2026-11-01: the order's payment page still awaiting money closed, the order being paid in full. */
  /**
   * The order's page awaiting payment closes. With `keepWalletTry`, one whose shopper is at a wallet's checkout stays for its
   * return, so money that moved there reaches staff; without, it closes too, and the wallet never takes it.
   */
  closeAwaitingPayment(
    tx: Transaction,
    tenantId: string,
    orderId: string,
    keepWalletTry?: boolean,
  ): Promise<void>;
  /** PAY-20, ORD-44 (Slice 5.3): a payment marked refunded with a note. */
  refundPayment(
    tx: Transaction,
    tenantId: string,
    paymentId: string,
    values: { refundedBy: string | null; refundNote: string },
  ): Promise<OrderPaymentRecord>;
  /** ORD-15: how the shop's order payments carry a transaction ID -- on a live one, only on voided ones, or none. */
  transactionUse(
    tx: Transaction,
    tenantId: string,
    transactionId: string,
  ): Promise<'live' | 'voided' | 'none'>;
  /**
   * ORD-15: registers a transaction ID platform-wide for the shop unless it is already registered; `claimed` when this
   * call registered it, else the shop that holds it.
   */
  claimTransactionId(
    tx: Transaction,
    tenantId: string,
    transactionId: string,
  ): Promise<{ claimed: boolean; tenantId: string }>;
  /** ORD-05: the order, not yet numbered, or null when its tracking ID is taken. */
  insertOrder(tx: Transaction, values: InsertOrder): Promise<UnnumberedOrder | null>;
  /** ORD-04: gives the new order its number, once. */
  numberOrder(
    tx: Transaction,
    tenantId: string,
    id: string,
    orderNumber: string,
  ): Promise<OrderRecord>;
  findOrder(
    tx: Transaction,
    tenantId: string,
    id: string,
    lock: boolean,
  ): Promise<OrderRecord | null>;
  /** ORD-18 (Slice 4.4b): a page of the shop's orders carrying this phone, newest first. */
  listForPhone(
    tx: Transaction,
    tenantId: string,
    phone: string,
    page: { offset: number; limit: number },
  ): Promise<{ rows: OrderRecord[]; total: number }>;
  /** ORD-17: the shop's order with this tracking ID. */
  findByTrackingId(
    tx: Transaction,
    tenantId: string,
    trackingId: string,
  ): Promise<OrderRecord | null>;
  updateOrder(
    tx: Transaction,
    tenantId: string,
    id: string,
    patch: OrderPatch,
  ): Promise<OrderRecord>;
  deleteOrder(tx: Transaction, tenantId: string, id: string): Promise<void>;
  insertLines(
    tx: Transaction,
    tenantId: string,
    orderId: string,
    rows: NewOrderLine[],
  ): Promise<OrderLineRecord[]>;
  updateLine(tx: Transaction, tenantId: string, id: string, patch: OrderLinePatch): Promise<void>;
  deleteLines(tx: Transaction, tenantId: string, ids: string[]): Promise<void>;
  listLines(tx: Transaction, tenantId: string, orderIds: string[]): Promise<OrderLineRecord[]>;
  /** CMB-03, CMB-04: a combo line's components as ordered, written with the line. */
  insertComponents(
    tx: Transaction,
    tenantId: string,
    rows: Omit<InsertOrderLineComponent, 'tenantId'>[],
  ): Promise<void>;
  listComponents(
    tx: Transaction,
    tenantId: string,
    orderLineIds: string[],
  ): Promise<SelectOrderLineComponent[]>;
  /** CMB-02, CMB-03, CMB-07: every allowed variant of these combos' parts, with its stock and weight. */
  listComboPartStock(
    tx: Transaction,
    tenantId: string,
    comboIds: string[],
  ): Promise<ComboPartStockRow[]>;
  insertHistory(tx: Transaction, tenantId: string, rows: NewOrderHistory[]): Promise<void>;
  listHistory(tx: Transaction, tenantId: string, orderId: string): Promise<OrderHistoryRecord[]>;
  insertCall(tx: Transaction, tenantId: string, values: NewOrderCall): Promise<OrderCallRecord>;
  listCalls(tx: Transaction, tenantId: string, orderId: string): Promise<OrderCallRecord[]>;
  listOrders(
    tx: Transaction,
    tenantId: string,
    filter: OrderListFilter,
    page: { offset: number; limit: number },
  ): Promise<{ rows: OrderSummaryRow[]; total: number }>;
  /** ORD-09 (Slice 4.8a): the couriers the shop has shipped with, the most recently used first. */
  recentCouriers(tx: Transaction, tenantId: string, limit: number): Promise<string[]>;
  /** PYG-22 (PF-25): how many orders are still locked. */
  countLocked(tx: Transaction, tenantId: string): Promise<number>;
  /** INV-25 (OB-11): how many orders still wait for stock. */
  countShort(tx: Transaction, tenantId: string): Promise<number>;
  /** PYG-24 (PF-33): every order not yet opened, opened free; their ids and phones. */
  openAll(
    tx: Transaction,
    tenantId: string,
  ): Promise<{ id: string; customerPhone: string | null; customerId: string | null }[]>;
  /** Slice 4.8b: Home's order figures. */
  homeCounts(
    tx: Transaction,
    tenantId: string,
    at: { now: Date; todayStart: Date; yesterdayStart: Date },
  ): Promise<OrderHomeCounts>;
  /** ADM-03: the shop's orders counted by their visible status; a status with none is left out. */
  countByStatus(tx: Transaction, tenantId: string): Promise<{ status: string; count: number }[]>;
  /** VISIT-COUNTER-PLAN VC-10: the orders placed since the moment, from any source. */
  countPlacedSince(tx: Transaction, tenantId: string, since: Date): Promise<number>;
  /** MO-6: the orders shoppers placed themselves since the time. */
  countShopperPlacedSince(tx: Transaction, tenantId: string, since: Date): Promise<number>;
  listForExport(
    tx: Transaction,
    tenantId: string,
    after: { createdAt: Date; id: string } | null,
    limit: number,
  ): Promise<OrderRecord[]>;
  deleteAllForTenant(tx: Transaction, tenantId: string): Promise<void>;
}
