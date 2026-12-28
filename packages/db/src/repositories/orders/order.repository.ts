import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  gt,
  gte,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lt,
  ne,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import {
  CallOutcome,
  FulfilmentType,
  ORDER_STATUS_RULES,
  OrderAccess,
  OrderLockReason,
  OrderStatus,
  ReservationStatus,
  type CancelReason,
  type CourierKey,
  type FulfillmentStatus,
  type OrderPaymentStatus,
  OrderSource,
  RECEIVED_ORDER_SOURCES,
  StatusOverride,
  type ParcelAttention,
  type ParcelReading,
  type ParcelState,
  type OrderCourierFilter,
  type OrderPaymentFilter,
} from '@lytronix/validators';
import {
  courierParcels,
  orderCalls,
  orderCounters,
  orderLines,
  orderPayments,
  orders,
  orderStatusHistory,
  paymentSessions,
  stockReservations,
  stockShortfalls,
  type InsertOrder,
  type InsertOrderLine,
  type InsertOrderPayment,
  type SelectOrder,
  type SelectOrderCall,
  type SelectOrderHistory,
  type SelectOrderLine,
  type SelectOrderPayment,
} from '../../schema';
import type { Transaction, TransactionRunner } from '../../transactions';
import { escapeLike } from '../like';

const RECEIVED_SOURCES = [...RECEIVED_ORDER_SOURCES];

/** OQ-3: an order locked past the plan's quota and not cancelled. */
function quotaLockedWhere(tenantId: string): SQL | undefined {
  return and(
    eq(orders.tenantId, tenantId),
    eq(orders.access, OrderAccess.Locked),
    eq(orders.lockReason, OrderLockReason.Quota),
    or(isNull(orders.statusOverride), ne(orders.statusOverride, StatusOverride.Cancelled)),
  );
}
import { isEmptyPatch } from '../patch';

/** ORD-13, ORD-45, ORD-52: what the order list is narrowed by; null leaves a filter out. */

/** INV-25 (OB-11): an order with a line still waiting for stock. */
function shortOrderSql(): SQL {
  return sql`EXISTS (SELECT 1 FROM ${stockShortfalls} s WHERE s.tenant_id = ${orders.tenantId} AND s.order_id = ${orders.id})`;
}
export interface OrderListFilter {
  status: OrderStatus | null;
  paymentStatus: OrderPaymentStatus | null;
  fulfillmentStatus: FulfillmentStatus | null;
  source: OrderSource | null;
  cancelReason: CancelReason | null;
  /** Made at or after this moment, and before `before`. */
  from: Date | null;
  before: Date | null;
  /** Part of the customer's name or phone, or of the order number. */
  search: string | null;
  /** CUS-02: one customer's orders. */
  customerId: string | null;
  /** INV-15: the orders with an active hold on this variant's stock. */
  holdingVariantId: string | null;
  /** §7.4c: only the orders with a line of this product. */
  productId?: string | null;
  /** Slice 6.7: only the orders with a parcel a courier reported something on that staff haven't marked seen. */
  attention: boolean;
  /** PYG-22 (PF-25): only the pay-as-you-go orders still locked. */
  lockedOnly?: boolean;
  /** INV-25 (ORDERS-BEYOND-STOCK OB-11): only the orders with a line still waiting for stock. */
  shortOnly?: boolean;
  /** OB-10: only these orders, as a fill notice links to them. */
  ids?: string[] | null;
  /** The seller app's C-13: only the orders booked with this courier, or shipped by hand. */
  courier?: OrderCourierFilter | null;
  /** C-13: only cash on delivery so far, an advance taken, or a transaction ID waiting to be verified. */
  payment?: OrderPaymentFilter | null;
}

/** C-13: a booking out with its courier (booking, booked or lost) stands for the order, as in the list's parcel. */
function liveParcelSql(courier: string | null): SQL {
  return sql`EXISTS (SELECT 1 FROM ${courierParcels} p
    WHERE p.tenant_id = ${orders.tenantId} AND p.order_id = ${orders.id}
      AND p.state IN ('booking', 'booked', 'unknown')${courier === null ? sql`` : sql` AND p.courier_key = ${courier}`})`;
}

/** C-13: a live payment that isn't the cash a delivery collected: an advance, by hand, a link or a checkout. */
function advanceSql(): SQL {
  return sql`EXISTS (SELECT 1 FROM ${orderPayments} pm
    WHERE pm.tenant_id = ${orders.tenantId} AND pm.order_id = ${orders.id}
      AND pm.method <> 'cash_on_delivery' AND pm.voided_at IS NULL AND pm.refunded_at IS NULL)`;
}

/** C-13: a typed transaction ID waiting for staff, the listener or the gateway (the payments page's ভেরিফাই বাকি). */
function toVerifySql(): SQL {
  return sql`EXISTS (SELECT 1 FROM ${paymentSessions} s
    WHERE s.tenant_id = ${orders.tenantId} AND s.order_id = ${orders.id}
      AND s.transaction_id IS NOT NULL AND s.state IN ('checking', 'needs_review'))`;
}

/** Slice 6.7: an order's live parcel as its list row shows it. */
export interface OrderListParcel {
  courierKey: CourierKey;
  state: ParcelState;
  reading: ParcelReading | null;
}

/**
 * An order with its number. Every committed order has one (migration 0083's deferred check); only the transaction
 * making an order sees it without, between its insert and `numberOrder`.
 */
export type OrderRow = Omit<SelectOrder, 'orderNumber'> & { orderNumber: string };

/** An order as its list shows it, with how many items it holds and how many calls went unanswered (ORD-51). */
export interface OrderSummaryRow extends OrderRow {
  items: number;
  unansweredCalls: number;
  /** Slice 6.7: its live parcel (CRR-08 allows one), and what a courier reported that staff should look at, on any of its parcels. */
  parcel: OrderListParcel | null;
  attention: ParcelAttention | null;
  /** INV-25 (OB-11): how many units its lines still wait for, in what was ordered; 0 when it waits for none. */
  short: string;
  /** OB-20: the photos its first lines were ordered with (a line's pinned photo), at most 3, in line order. */
  thumbs: string[];
  /** The seller app's row (C-12): its first line's product name; the rest are `items` - 1. */
  firstItem: string | null;
}

/** Home's order figures (Slice 4.8b): what waits, and what was placed today and yesterday. */
export interface OrderHomeCounts {
  toConfirm: number;
  callsDue: number;
  toShip: number;
  today: number;
  yesterday: number;
}

function numbered(row: SelectOrder): OrderRow {
  const { orderNumber } = row;
  if (orderNumber === null) throw new Error('an order is numbered before it is read');
  return { ...row, orderNumber };
}

/** What an order's update may change. */
export type OrderPatch = Partial<
  Omit<
    SelectOrder,
    'id' | 'tenantId' | 'orderNumber' | 'trackingId' | 'source' | 'createdAt' | 'createdBy'
  >
>;

/** What an item's update may change. */
export type OrderLinePatch = Partial<
  Pick<
    SelectOrderLine,
    | 'position'
    | 'unitPrice'
    | 'quantity'
    | 'itemDiscount'
    | 'itemTotal'
    | 'taxAmount'
    | 'deliveryCharge'
    | 'advance'
    | 'capturedValues'
    | 'returnedQuantity'
  >
>;

export type NewOrderLine = Omit<InsertOrderLine, 'tenantId' | 'orderId'>;
export type NewOrderPayment = Omit<
  InsertOrderPayment,
  | 'id'
  | 'tenantId'
  | 'verifiedAt'
  | 'voidedAt'
  | 'voidedBy'
  | 'voidReason'
  | 'refundedAt'
  | 'refundedBy'
  | 'refundNote'
>;
export type NewOrderHistory = Omit<
  typeof orderStatusHistory.$inferInsert,
  'id' | 'tenantId' | 'changedAt'
>;
export type NewOrderCall = Omit<typeof orderCalls.$inferInsert, 'id' | 'tenantId' | 'calledAt'>;

/**
 * ORD-41: the visible status in SQL, built from the same rows `visibleOrderStatus` reads, so the list's filter and
 * every response always agree. A manual override shows first; the last rule holds always.
 */
function visibleStatusSql(): SQL {
  const branches = ORDER_STATUS_RULES.map((rule) => {
    const conditions: SQL[] = [];
    if (rule.fulfillment) conditions.push(inArray(orders.fulfillmentStatus, [...rule.fulfillment]));
    if (rule.payment) conditions.push(inArray(orders.paymentStatus, [...rule.payment]));
    if (rule.confirmed) conditions.push(isNotNull(orders.confirmedAt));
    const status = sql`${rule.status}::text`;
    return conditions.length > 0
      ? sql`WHEN ${and(...conditions)} THEN ${status}`
      : sql`ELSE ${status}`;
  });
  return sql`(CASE WHEN ${orders.statusOverride} IS NOT NULL THEN ${orders.statusOverride}::text ${sql.join(branches, sql` `)} END)`;
}

// ORD-01 to ORD-14, ORD-51: a shop's orders, their items, history and calls, and the daily counters that number them.
// Every method sets the shop's tenant context. The database keeps an order's number, tracking ID and source, refuses
// to delete one that shipped or was paid, and keeps its history and calls as written (migration 0083).
export class OrderRepository {
  constructor(private readonly transactions: TransactionRunner) {}

  /**
   * ORD-04: the shop's next number on this day (Asia/Dhaka). The day's counter row stays locked until the transaction
   * ends, so two orders made at once take consecutive numbers; a rollback gives the number back.
   */
  async nextNumber(tx: Transaction, tenantId: string, day: string): Promise<number> {
    await this.transactions.setTenantContext(tx, tenantId);
    const [row] = await tx
      .insert(orderCounters)
      .values({ tenantId, day, lastNumber: 1 })
      .onConflictDoUpdate({
        target: [orderCounters.tenantId, orderCounters.day],
        set: { lastNumber: sql`${orderCounters.lastNumber} + 1` },
      })
      .returning({ lastNumber: orderCounters.lastNumber });
    if (!row) throw new Error('the order counter returned no number');
    return row.lastNumber;
  }

  /**
   * ORD-05: the order, still without its number, or null when its tracking ID is already taken anywhere on the platform
   * (draw another).
   */
  async insertOrder(tx: Transaction, values: InsertOrder): Promise<SelectOrder | null> {
    await this.transactions.setTenantContext(tx, values.tenantId);
    const [row] = await tx
      .insert(orders)
      .values(values)
      .onConflictDoNothing({ target: orders.trackingId })
      .returning();
    return row ?? null;
  }

  /** One order; `lock` holds its row until the transaction ends. */
  async findOrder(
    tx: Transaction,
    tenantId: string,
    id: string,
    lock: boolean,
  ): Promise<OrderRow | null> {
    await this.transactions.setTenantContext(tx, tenantId);
    const query = tx
      .select()
      .from(orders)
      .where(and(eq(orders.tenantId, tenantId), eq(orders.id, id)));
    const [row] = lock ? await query.for('update') : await query;
    return row ? numbered(row) : null;
  }

  /** ORD-17: the shop's order with this tracking ID, if it has one. */
  async findByTrackingId(
    tx: Transaction,
    tenantId: string,
    trackingId: string,
  ): Promise<OrderRow | null> {
    await this.transactions.setTenantContext(tx, tenantId);
    const [row] = await tx
      .select()
      .from(orders)
      .where(and(eq(orders.tenantId, tenantId), eq(orders.trackingId, trackingId)));
    return row ? numbered(row) : null;
  }

  /** ORD-04: gives a new order its number, once; the database keeps it from then on. */
  async numberOrder(
    tx: Transaction,
    tenantId: string,
    id: string,
    orderNumber: string,
  ): Promise<OrderRow> {
    await this.transactions.setTenantContext(tx, tenantId);
    const [row] = await tx
      .update(orders)
      .set({ orderNumber })
      .where(and(eq(orders.tenantId, tenantId), eq(orders.id, id)))
      .returning();
    if (!row) throw new Error('the order to number is gone');
    return numbered(row);
  }

  /** Changes the order and marks it updated, even when only its items changed (an empty patch). */
  async updateOrder(
    tx: Transaction,
    tenantId: string,
    id: string,
    patch: OrderPatch,
  ): Promise<OrderRow> {
    await this.transactions.setTenantContext(tx, tenantId);
    const [row] = await tx
      .update(orders)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(eq(orders.tenantId, tenantId), eq(orders.id, id)))
      .returning();
    if (!row) throw new Error('the order to update is gone');
    return numbered(row);
  }

  /** ORD-12: the order with its items, history and calls. The database refuses one that shipped or was paid. */
  async deleteOrder(tx: Transaction, tenantId: string, id: string): Promise<void> {
    await this.transactions.setTenantContext(tx, tenantId);
    await tx.delete(orders).where(and(eq(orders.tenantId, tenantId), eq(orders.id, id)));
  }

  async insertLines(
    tx: Transaction,
    tenantId: string,
    orderId: string,
    rows: NewOrderLine[],
  ): Promise<SelectOrderLine[]> {
    await this.transactions.setTenantContext(tx, tenantId);
    if (rows.length === 0) return [];
    return tx
      .insert(orderLines)
      .values(rows.map((row) => ({ ...row, tenantId, orderId })))
      .returning();
  }

  async updateLine(
    tx: Transaction,
    tenantId: string,
    id: string,
    patch: OrderLinePatch,
  ): Promise<void> {
    if (isEmptyPatch(patch)) return;
    await this.transactions.setTenantContext(tx, tenantId);
    await tx
      .update(orderLines)
      .set(patch)
      .where(and(eq(orderLines.tenantId, tenantId), eq(orderLines.id, id)));
  }

  async deleteLines(tx: Transaction, tenantId: string, ids: string[]): Promise<void> {
    await this.transactions.setTenantContext(tx, tenantId);
    if (ids.length === 0) return;
    await tx
      .delete(orderLines)
      .where(and(eq(orderLines.tenantId, tenantId), inArray(orderLines.id, ids)));
  }

  /** These orders' items, each order's in the order they were entered. */
  async listLines(
    tx: Transaction,
    tenantId: string,
    orderIds: string[],
  ): Promise<SelectOrderLine[]> {
    await this.transactions.setTenantContext(tx, tenantId);
    if (orderIds.length === 0) return [];
    return tx
      .select()
      .from(orderLines)
      .where(and(eq(orderLines.tenantId, tenantId), inArray(orderLines.orderId, orderIds)))
      .orderBy(asc(orderLines.orderId), asc(orderLines.position));
  }

  async insertHistory(tx: Transaction, tenantId: string, rows: NewOrderHistory[]): Promise<void> {
    await this.transactions.setTenantContext(tx, tenantId);
    if (rows.length === 0) return;
    await tx.insert(orderStatusHistory).values(rows.map((row) => ({ ...row, tenantId })));
  }

  /** ORD-14: the order's history, oldest first. */
  async listHistory(
    tx: Transaction,
    tenantId: string,
    orderId: string,
  ): Promise<SelectOrderHistory[]> {
    await this.transactions.setTenantContext(tx, tenantId);
    return tx
      .select()
      .from(orderStatusHistory)
      .where(
        and(eq(orderStatusHistory.tenantId, tenantId), eq(orderStatusHistory.orderId, orderId)),
      )
      .orderBy(asc(orderStatusHistory.changedAt), asc(orderStatusHistory.id));
  }

  async insertCall(
    tx: Transaction,
    tenantId: string,
    values: NewOrderCall,
  ): Promise<SelectOrderCall> {
    await this.transactions.setTenantContext(tx, tenantId);
    const [row] = await tx
      .insert(orderCalls)
      .values({ ...values, tenantId })
      .returning();
    if (!row) throw new Error('insert returned no call row');
    return row;
  }

  /** ORD-51: the calls made about the order, oldest first. */
  async listCalls(tx: Transaction, tenantId: string, orderId: string): Promise<SelectOrderCall[]> {
    await this.transactions.setTenantContext(tx, tenantId);
    return tx
      .select()
      .from(orderCalls)
      .where(and(eq(orderCalls.tenantId, tenantId), eq(orderCalls.orderId, orderId)))
      .orderBy(asc(orderCalls.calledAt), asc(orderCalls.id));
  }

  /** ORD-13: a page of the shop's orders, newest first, with how many match in all. */
  async listOrders(
    tx: Transaction,
    tenantId: string,
    filter: OrderListFilter,
    page: { offset: number; limit: number },
  ): Promise<{ rows: OrderSummaryRow[]; total: number }> {
    await this.transactions.setTenantContext(tx, tenantId);
    const conditions: (SQL | undefined)[] = [eq(orders.tenantId, tenantId)];
    if (filter.status !== null) conditions.push(sql`${visibleStatusSql()} = ${filter.status}`);
    if (filter.paymentStatus !== null)
      conditions.push(eq(orders.paymentStatus, filter.paymentStatus));
    if (filter.fulfillmentStatus !== null)
      conditions.push(eq(orders.fulfillmentStatus, filter.fulfillmentStatus));
    if (filter.source !== null) conditions.push(eq(orders.source, filter.source));
    if (filter.cancelReason !== null) conditions.push(eq(orders.cancelReason, filter.cancelReason));
    if (filter.customerId !== null) conditions.push(eq(orders.customerId, filter.customerId));
    if (filter.productId) {
      conditions.push(
        exists(
          tx
            .select({ one: sql`1` })
            .from(orderLines)
            .where(
              and(
                eq(orderLines.tenantId, orders.tenantId),
                eq(orderLines.orderId, orders.id),
                eq(orderLines.productId, filter.productId),
              ),
            ),
        ),
      );
    }
    if (filter.holdingVariantId !== null) {
      conditions.push(
        exists(
          tx
            .select({ one: sql`1` })
            .from(stockReservations)
            .where(
              and(
                eq(stockReservations.tenantId, orders.tenantId),
                eq(stockReservations.orderId, orders.id),
                eq(stockReservations.variantId, filter.holdingVariantId),
                eq(stockReservations.status, ReservationStatus.Active),
              ),
            ),
        ),
      );
    }
    if (filter.attention) {
      // A cancelled parcel can carry it too: delivered after its booking was called off.
      conditions.push(
        exists(
          tx
            .select({ one: sql`1` })
            .from(courierParcels)
            .where(
              and(
                eq(courierParcels.tenantId, orders.tenantId),
                eq(courierParcels.orderId, orders.id),
                isNotNull(courierParcels.attention),
              ),
            ),
        ),
      );
    }
    if (filter.from !== null) conditions.push(gte(orders.createdAt, filter.from));
    if (filter.before !== null) conditions.push(lt(orders.createdAt, filter.before));
    if (filter.lockedOnly === true) conditions.push(eq(orders.access, OrderAccess.Locked));
    if (filter.shortOnly === true) conditions.push(shortOrderSql());
    if (filter.ids && filter.ids.length > 0) conditions.push(inArray(orders.id, filter.ids));
    if (filter.courier === 'hand') {
      conditions.push(and(isNotNull(orders.courierName), sql`NOT ${liveParcelSql(null)}`));
    } else if (filter.courier) {
      conditions.push(liveParcelSql(filter.courier));
    }
    if (filter.payment === 'cod') conditions.push(sql`NOT ${advanceSql()}`);
    if (filter.payment === 'advance') conditions.push(advanceSql());
    if (filter.payment === 'to_verify') conditions.push(toVerifySql());
    if (filter.search !== null) {
      const pattern = `%${escapeLike(filter.search)}%`;
      // PYG-22 (PF-26): a locked order is found by its number only, so searching names and numbers reveals no one.
      const reachable = ne(orders.access, OrderAccess.Locked);
      conditions.push(
        or(
          and(reachable, ilike(orders.customerName, pattern)),
          and(reachable, ilike(orders.customerPhone, pattern)),
          ilike(orders.orderNumber, pattern),
        ),
      );
    }
    const where = and(...conditions);
    const items = tx
      .select({ orderId: orderLines.orderId, items: sql<number>`count(*)::int`.as('items') })
      .from(orderLines)
      .where(eq(orderLines.tenantId, tenantId))
      .groupBy(orderLines.orderId)
      .as('items');
    const rows = await tx
      .select({
        order: orders,
        items: sql<number>`coalesce(${items.items}, 0)`,
        unansweredCalls: sql<number>`(SELECT count(*)::int FROM ${orderCalls} c
          WHERE c.tenant_id = ${orders.tenantId} AND c.order_id = ${orders.id} AND c.outcome = ${CallOutcome.NoAnswer})`,
        parcel: sql<OrderListParcel | null>`(SELECT json_build_object('courierKey', p.courier_key, 'state', p.state, 'reading', p.reading)
          FROM ${courierParcels} p
          WHERE p.tenant_id = ${orders.tenantId} AND p.order_id = ${orders.id} AND p.state IN ('booking', 'booked', 'unknown')
          ORDER BY p.created_at DESC LIMIT 1)`,
        attention: sql<ParcelAttention | null>`(SELECT p.attention FROM ${courierParcels} p
          WHERE p.tenant_id = ${orders.tenantId} AND p.order_id = ${orders.id} AND p.attention IS NOT NULL
          ORDER BY p.updated_at DESC LIMIT 1)`,
        // INV-25 (OB-11): what its lines still wait for.
        short: sql<string>`(SELECT coalesce(sum(s.quantity), 0)::text FROM ${stockShortfalls} s
          WHERE s.tenant_id = ${orders.tenantId} AND s.order_id = ${orders.id})`,
        // OB-20: the photos its first three lines were ordered with, read per row of this page by the line index.
        thumbs: sql<
          string[]
        >`(SELECT coalesce(array_agg(t.thumbnail_url ORDER BY t.position), ARRAY[]::text[]) FROM (
          SELECT l.thumbnail_url, l.position FROM ${orderLines} l
          WHERE l.tenant_id = ${orders.tenantId} AND l.order_id = ${orders.id} AND l.thumbnail_url IS NOT NULL
          ORDER BY l.position LIMIT 3) t)`,
        // The seller app's row (C-12): the first line's product name, as the order kept it.
        firstItem: sql<string | null>`(SELECT l.product_name FROM ${orderLines} l
          WHERE l.tenant_id = ${orders.tenantId} AND l.order_id = ${orders.id}
          ORDER BY l.position LIMIT 1)`,
      })
      .from(orders)
      .leftJoin(items, eq(items.orderId, orders.id))
      .where(where)
      .orderBy(desc(orders.createdAt), desc(orders.id))
      .offset(page.offset)
      .limit(page.limit);
    const counted = await tx.select({ total: count() }).from(orders).where(where);
    return {
      rows: rows.map((row) => ({
        ...numbered(row.order),
        items: row.items,
        unansweredCalls: row.unansweredCalls,
        parcel: row.parcel,
        attention: row.attention,
        short: row.short,
        thumbs: row.thumbs,
        firstItem: row.firstItem,
      })),
      total: counted[0]?.total ?? 0,
    };
  }

  /** ORD-09 (Slice 4.8a): the couriers the shop has shipped with, the most recently used first. */
  async recentCouriers(tx: Transaction, tenantId: string, limit: number): Promise<string[]> {
    await this.transactions.setTenantContext(tx, tenantId);
    const rows = await tx
      .select({ name: orders.courierName })
      .from(orders)
      .where(and(eq(orders.tenantId, tenantId), isNotNull(orders.courierName)))
      .groupBy(orders.courierName)
      .orderBy(sql`max(${orders.shippedAt}) DESC NULLS LAST`)
      .limit(limit);
    return rows.flatMap((row) => (row.name === null ? [] : [row.name]));
  }

  /**
   * PYG-13 as amended (PF-38): the shop's orders from Lytro since `from` -- received, opened (phone shown), confirmed --
   * for the operator's fair-use report.
   */
  async fairUseCounts(
    tx: Transaction,
    tenantId: string,
    from: Date,
  ): Promise<{ received: number; opened: number; confirmed: number }> {
    await this.transactions.setTenantContext(tx, tenantId);
    const [row] = await tx
      .select({
        received: sql<number>`count(*)::int`,
        opened: sql<number>`count(*) FILTER (WHERE ${orders.phoneShownAt} IS NOT NULL OR ${orders.access} IN ('phone', 'confirmed'))::int`,
        confirmed: sql<number>`count(*) FILTER (WHERE ${orders.access} = 'confirmed')::int`,
      })
      .from(orders)
      .where(
        and(
          eq(orders.tenantId, tenantId),
          ne(orders.source, OrderSource.Dashboard),
          gte(orders.createdAt, from),
        ),
      );
    return row ?? { received: 0, opened: 0, confirmed: 0 };
  }

  /** INV-25 (OB-11): how many of the shop's orders still wait for stock, for the "স্টক কম" chip. */
  async countShort(tx: Transaction, tenantId: string): Promise<number> {
    await this.transactions.setTenantContext(tx, tenantId);
    const [row] = await tx
      .select({ total: count() })
      .from(orders)
      .where(and(eq(orders.tenantId, tenantId), shortOrderSql()));
    return row?.total ?? 0;
  }

  /** PYG-22 (PF-25): how many of the shop's orders are still locked, for the order list's top line. */
  async countLocked(tx: Transaction, tenantId: string): Promise<number> {
    await this.transactions.setTenantContext(tx, tenantId);
    const [row] = await tx
      .select({ total: count() })
      .from(orders)
      .where(and(eq(orders.tenantId, tenantId), eq(orders.access, OrderAccess.Locked)));
    return row?.total ?? 0;
  }

  /**
   * PYG-24 (PF-33): a pay-as-you-go shop that bought a plan has every order it hasn't opened opened free; their ids and
   * phones, so each one's customer is made as a phone shown would make it (PF-27).
   */
  async openAll(
    tx: Transaction,
    tenantId: string,
  ): Promise<{ id: string; customerPhone: string | null; customerId: string | null }[]> {
    await this.transactions.setTenantContext(tx, tenantId);
    return tx
      .update(orders)
      .set({ access: OrderAccess.Open, updatedAt: new Date() })
      .where(
        and(
          eq(orders.tenantId, tenantId),
          inArray(orders.access, [OrderAccess.Locked, OrderAccess.Phone]),
          // OVER-QUOTA-ORDERS-DESIGN OQ-9: an order locked past the plan's quota stays locked when a plan is paid for;
          // only a bigger quota opens it (OQ-7).
          or(isNull(orders.lockReason), ne(orders.lockReason, OrderLockReason.Quota)),
        ),
      )
      .returning({
        id: orders.id,
        customerPhone: orders.customerPhone,
        customerId: orders.customerId,
      });
  }

  /**
   * Slice 4.8b: Home's figures -- the orders to confirm, those on hold whose call is due, the confirmed deliveries to
   * ship, and how many were placed today and yesterday.
   */
  async homeCounts(
    tx: Transaction,
    tenantId: string,
    at: { now: Date; todayStart: Date; yesterdayStart: Date },
  ): Promise<OrderHomeCounts> {
    await this.transactions.setTenantContext(tx, tenantId);
    const status = visibleStatusSql();
    const [row] = await tx
      .select({
        toConfirm: sql<number>`count(*) FILTER (WHERE ${status} = ${OrderStatus.Pending})::int`,
        callsDue: sql<number>`count(*) FILTER (WHERE ${status} = ${OrderStatus.Hold} AND ${orders.holdUntil} <= ${at.now})::int`,
        toShip: sql<number>`count(*) FILTER (WHERE ${status} = ${OrderStatus.Confirmed} AND ${orders.fulfilmentType} = ${FulfilmentType.Delivery})::int`,
        today: sql<number>`count(*) FILTER (WHERE ${orders.createdAt} >= ${at.todayStart})::int`,
        yesterday: sql<number>`count(*) FILTER (WHERE ${orders.createdAt} >= ${at.yesterdayStart} AND ${orders.createdAt} < ${at.todayStart})::int`,
      })
      .from(orders)
      .where(eq(orders.tenantId, tenantId));
    return row ?? { toConfirm: 0, callsDue: 0, toShip: 0, today: 0, yesterday: 0 };
  }

  /**
   * ADM-03 (Slice 8.2): how many of the shop's orders stand at each status, the visible one the seller's list filters by
   * (ORD-41); a status with none is left out.
   */
  async countByStatus(
    tx: Transaction,
    tenantId: string,
  ): Promise<{ status: string; count: number }[]> {
    await this.transactions.setTenantContext(tx, tenantId);
    const status = visibleStatusSql();
    return (
      tx
        .select({ status: sql<string>`${status}`, count: sql<number>`count(*)::int` })
        .from(orders)
        .where(eq(orders.tenantId, tenantId))
        // By position: the status is built with parameters, and Postgres reads a second copy as a different expression.
        .groupBy(sql`1`)
    );
  }

  /** VISIT-COUNTER-PLAN VC-10: how many orders the shop has had placed since the moment, from any source. */
  /** MORE-ORDERS-PLAN MO-6: the orders shoppers placed themselves since the time (the storefront and its order pages). */
  async countShopperPlacedSince(tx: Transaction, tenantId: string, since: Date): Promise<number> {
    await this.transactions.setTenantContext(tx, tenantId);
    const [row] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(orders)
      .where(
        and(
          eq(orders.tenantId, tenantId),
          gte(orders.createdAt, since),
          inArray(orders.source, [OrderSource.Storefront, OrderSource.LandingPage]),
        ),
      );
    return row?.count ?? 0;
  }

  async countPlacedSince(tx: Transaction, tenantId: string, since: Date): Promise<number> {
    await this.transactions.setTenantContext(tx, tenantId);
    const [row] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(orders)
      .where(and(eq(orders.tenantId, tenantId), gte(orders.createdAt, since)));
    return row?.count ?? 0;
  }

  /** ORD-18 (Slice 4.4b): a page of the shop's orders carrying this phone, newest first, from any source. */
  async listForPhone(
    tx: Transaction,
    tenantId: string,
    phone: string,
    page: { offset: number; limit: number },
  ): Promise<{ rows: OrderRow[]; total: number }> {
    await this.transactions.setTenantContext(tx, tenantId);
    const where = and(eq(orders.tenantId, tenantId), eq(orders.customerPhone, phone));
    const rows = await tx
      .select()
      .from(orders)
      .where(where)
      .orderBy(desc(orders.createdAt), desc(orders.id))
      .offset(page.offset)
      .limit(page.limit);
    const counted = await tx.select({ total: count() }).from(orders).where(where);
    return { rows: rows.map(numbered), total: counted[0]?.total ?? 0 };
  }

  /** LIF-16: the shop's orders, oldest first, a batch at a time after the order `afterId` names (null: the first). */
  async listForExport(
    tx: Transaction,
    tenantId: string,
    after: { createdAt: Date; id: string } | null,
    limit: number,
  ): Promise<OrderRow[]> {
    await this.transactions.setTenantContext(tx, tenantId);
    const conditions: (SQL | undefined)[] = [eq(orders.tenantId, tenantId)];
    if (after !== null) {
      conditions.push(
        or(
          gt(orders.createdAt, after.createdAt),
          and(eq(orders.createdAt, after.createdAt), gt(orders.id, after.id)),
        ),
      );
    }
    return tx
      .select()
      .from(orders)
      .where(and(...conditions))
      .orderBy(asc(orders.createdAt), asc(orders.id))
      .limit(limit)
      .then((rows) => rows.map(numbered));
  }

  /**
   * QTA-01, QTA-05: the shop's handling is counted one order at a time, so two orders handled at once cannot both pass
   * the last place under a limit. Held until the transaction ends.
   */
  async lockHandling(tx: Transaction, tenantId: string): Promise<void> {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended(${`order_handling:${tenantId}`}, 0))`,
    );
  }

  /**
   * OVER-QUOTA-ORDERS-DESIGN OQ-1: the orders the shop received -- from its storefront, its landing pages and its public
   * key, never the ones staff typed -- at or after `since`, or ever when it is null; cancelled ones too, as they arrived.
   * With `openOnly`, only those not locked now (OQ-7: what a bigger quota leaves room beside).
   */
  async countReceived(
    tx: Transaction,
    tenantId: string,
    since: Date | null,
    openOnly = false,
  ): Promise<number> {
    await this.transactions.setTenantContext(tx, tenantId);
    const [row] = await tx
      .select({ received: count() })
      .from(orders)
      .where(
        and(
          eq(orders.tenantId, tenantId),
          inArray(orders.source, RECEIVED_SOURCES),
          since === null ? undefined : gte(orders.createdAt, since),
          openOnly ? ne(orders.access, OrderAccess.Locked) : undefined,
        ),
      );
    return row?.received ?? 0;
  }

  /**
   * OQ-3, OQ-7, OQ-12: the shop's orders still locked past the quota and not cancelled, oldest first -- every one, or the
   * first `limit`.
   */
  async quotaLockedIds(tx: Transaction, tenantId: string, limit: number | null): Promise<string[]> {
    await this.transactions.setTenantContext(tx, tenantId);
    const query = tx
      .select({ id: orders.id })
      .from(orders)
      .where(quotaLockedWhere(tenantId))
      .orderBy(asc(orders.createdAt), asc(orders.id));
    const rows = limit === null ? await query : await query.limit(limit);
    return rows.map((row) => row.id);
  }

  /** OQ-12, OQ-14: how many orders are locked past the quota and not cancelled. */
  /** OQ-2: the shop's orders locked past a quota now; with `since`, those of them placed at or after it. */
  async countQuotaLocked(
    tx: Transaction,
    tenantId: string,
    since: Date | null = null,
  ): Promise<number> {
    await this.transactions.setTenantContext(tx, tenantId);
    const [row] = await tx
      .select({ locked: count() })
      .from(orders)
      .where(
        since === null
          ? quotaLockedWhere(tenantId)
          : and(quotaLockedWhere(tenantId), gte(orders.createdAt, since)),
      );
    return row?.locked ?? 0;
  }

  /** QTA-01, QTA-04, QTA-05: the shop's orders handled at or after `since`, or ever when it is null. */
  async countHandled(tx: Transaction, tenantId: string, since: Date | null): Promise<number> {
    await this.transactions.setTenantContext(tx, tenantId);
    const [row] = await tx
      .select({ handled: count() })
      .from(orders)
      .where(
        and(
          eq(orders.tenantId, tenantId),
          since === null ? isNotNull(orders.handledAt) : gte(orders.handledAt, since),
        ),
      );
    return row?.handled ?? 0;
  }

  /** ORD-15, ORD-22: money recorded for an order. */
  async insertPayment(
    tx: Transaction,
    tenantId: string,
    values: NewOrderPayment,
  ): Promise<SelectOrderPayment> {
    await this.transactions.setTenantContext(tx, tenantId);
    const [row] = await tx
      .insert(orderPayments)
      .values({ ...values, tenantId })
      .returning();
    if (!row) throw new Error('insert returned no payment');
    return row;
  }

  /** Slice 4.3b: one of an order's payments, held until the transaction ends. */
  async lockPayment(
    tx: Transaction,
    tenantId: string,
    orderId: string,
    paymentId: string,
  ): Promise<SelectOrderPayment | null> {
    await this.transactions.setTenantContext(tx, tenantId);
    const [row] = await tx
      .select()
      .from(orderPayments)
      .where(
        and(
          eq(orderPayments.tenantId, tenantId),
          eq(orderPayments.orderId, orderId),
          eq(orderPayments.id, paymentId),
        ),
      )
      .for('update');
    return row ?? null;
  }

  /**
   * ORD-15, agreed 2026-10-30: how the shop's order payments carry this transaction ID -- on a live payment, only on
   * voided ones, or on none.
   */
  async transactionUse(
    tx: Transaction,
    tenantId: string,
    transactionId: string,
  ): Promise<'live' | 'voided' | 'none'> {
    await this.transactions.setTenantContext(tx, tenantId);
    const rows = await tx
      .select({ voidedAt: orderPayments.voidedAt })
      .from(orderPayments)
      .where(
        and(eq(orderPayments.tenantId, tenantId), eq(orderPayments.transactionId, transactionId)),
      );
    if (rows.length === 0) return 'none';
    return rows.some((row) => row.voidedAt === null) ? 'live' : 'voided';
  }

  /** Agreed 2026-10-30: a payment recorded by mistake, voided with its reason. */
  async voidPayment(
    tx: Transaction,
    tenantId: string,
    paymentId: string,
    values: { voidedBy: string | null; voidReason: string },
  ): Promise<SelectOrderPayment> {
    await this.transactions.setTenantContext(tx, tenantId);
    const [row] = await tx
      .update(orderPayments)
      .set({ ...values, voidedAt: new Date() })
      .where(and(eq(orderPayments.tenantId, tenantId), eq(orderPayments.id, paymentId)))
      .returning();
    if (!row) throw new Error('update returned no payment');
    return row;
  }

  /** PAY-20, ORD-44 (Slice 5.3): a payment marked refunded with a note; the database keeps it so, once. */
  async refundPayment(
    tx: Transaction,
    tenantId: string,
    paymentId: string,
    values: { refundedBy: string | null; refundNote: string },
  ): Promise<SelectOrderPayment> {
    await this.transactions.setTenantContext(tx, tenantId);
    const [row] = await tx
      .update(orderPayments)
      .set({ ...values, refundedAt: new Date() })
      .where(and(eq(orderPayments.tenantId, tenantId), eq(orderPayments.id, paymentId)))
      .returning();
    if (!row) throw new Error('update returned no payment');
    return row;
  }

  /** ORD-14: an order's payments, oldest first. */
  async listPayments(
    tx: Transaction,
    tenantId: string,
    orderId: string,
  ): Promise<SelectOrderPayment[]> {
    await this.transactions.setTenantContext(tx, tenantId);
    return tx
      .select()
      .from(orderPayments)
      .where(and(eq(orderPayments.tenantId, tenantId), eq(orderPayments.orderId, orderId)))
      .orderBy(asc(orderPayments.verifiedAt), asc(orderPayments.id));
  }

  /**
   * LIF-19: the shop's orders with their items, history and calls, and its counters. The database lets this through
   * only for a shop that is archived or deleted; the stock held for them and the serials sold to them go first.
   */
  async deleteAllForTenant(tx: Transaction, tenantId: string): Promise<void> {
    await this.transactions.setTenantContext(tx, tenantId);
    await tx.execute(sql`SELECT set_config('app.erasing_tenant', ${tenantId}, true)`);
    await tx.delete(orders).where(eq(orders.tenantId, tenantId));
    await tx.delete(orderCounters).where(eq(orderCounters.tenantId, tenantId));
  }
}
