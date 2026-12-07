import { and, desc, eq, gte, isNotNull, isNull, lt, lte, sql } from 'drizzle-orm';
import type {
  DeliveryChoice,
  DraftPageKind,
  IncompleteLine,
  VisitChannel,
} from '@lytronix/validators';
import type { Transaction } from '../../transactions';
import { incompleteOrders, type IncompleteOrderRow } from '../../schema';

/** MO-4: a draft as the storefront's server last sent it, its lines read from the shop's catalogue. */
export interface IncompleteDraft {
  tenantId: string;
  visitKey: string;
  phone: string;
  name: string | null;
  delivery: DeliveryChoice | null;
  address: string | null;
  lines: IncompleteLine[];
  pageKind: DraftPageKind;
  channel: VisitChannel;
  confirmTapped: boolean;
  at: Date;
}

/**
 * MORE-ORDERS-PLAN MO-4: a shop's incomplete orders, its own rows under row-level security -- the caller's transaction
 * holds the shop. Kept per visit, shown per phone, settled by an order from the same phone, purged after 7 days.
 */
export class IncompleteOrderRepository {
  /** The visit's draft, made or brought up to date; confirm, once tapped, stays tapped. */
  async keep(tx: Transaction, draft: IncompleteDraft): Promise<void> {
    await tx
      .insert(incompleteOrders)
      .values({
        tenantId: draft.tenantId,
        visitKey: draft.visitKey,
        phone: draft.phone,
        name: draft.name,
        delivery: draft.delivery,
        address: draft.address,
        lines: draft.lines,
        pageKind: draft.pageKind,
        channel: draft.channel,
        confirmTapped: draft.confirmTapped,
        createdAt: draft.at,
        updatedAt: draft.at,
      })
      .onConflictDoUpdate({
        target: [incompleteOrders.tenantId, incompleteOrders.visitKey],
        set: {
          phone: draft.phone,
          name: draft.name,
          delivery: draft.delivery,
          address: draft.address,
          lines: draft.lines,
          pageKind: draft.pageKind,
          channel: draft.channel,
          confirmTapped: sql`${incompleteOrders.confirmTapped} OR excluded.confirm_tapped`,
          updatedAt: draft.at,
        },
        // A draft already made into an order is left as it is.
        setWhere: isNull(incompleteOrders.convertedOrderId),
      });
  }

  /** The visit's draft already kept, if any (a draft for the same visit is updated, never counted again). */
  async visitKept(tx: Transaction, tenantId: string, visitKey: string): Promise<boolean> {
    const [row] = await tx
      .select({ id: incompleteOrders.id })
      .from(incompleteOrders)
      .where(and(eq(incompleteOrders.tenantId, tenantId), eq(incompleteOrders.visitKey, visitKey)))
      .limit(1);
    return row !== undefined;
  }

  /** The drafts this phone made at the shop since the time: the daily cap's count. */
  async countForPhoneSince(
    tx: Transaction,
    tenantId: string,
    phone: string,
    since: Date,
  ): Promise<number> {
    const [row] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(incompleteOrders)
      .where(
        and(
          eq(incompleteOrders.tenantId, tenantId),
          eq(incompleteOrders.phone, phone),
          gte(incompleteOrders.createdAt, since),
        ),
      );
    return row?.count ?? 0;
  }

  /** The shopper cleared the phone: the visit's draft goes, unless it was made into an order. */
  async forgetVisit(tx: Transaction, tenantId: string, visitKey: string): Promise<void> {
    await tx
      .delete(incompleteOrders)
      .where(
        and(
          eq(incompleteOrders.tenantId, tenantId),
          eq(incompleteOrders.visitKey, visitKey),
          isNull(incompleteOrders.convertedOrderId),
        ),
      );
  }

  /**
   * An order from this phone was made at the shop: the one it was made from (অর্ডার বানান) is marked with it, and every
   * other draft of the phone goes.
   */
  async settle(
    tx: Transaction,
    tenantId: string,
    phone: string,
    from: { id: string; orderId: string } | null,
  ): Promise<void> {
    if (from !== null) {
      await tx
        .update(incompleteOrders)
        .set({ convertedOrderId: from.orderId })
        .where(
          and(
            eq(incompleteOrders.tenantId, tenantId),
            eq(incompleteOrders.id, from.id),
            isNull(incompleteOrders.convertedOrderId),
          ),
        );
    }
    await tx
      .delete(incompleteOrders)
      .where(
        and(
          eq(incompleteOrders.tenantId, tenantId),
          eq(incompleteOrders.phone, phone),
          isNull(incompleteOrders.convertedOrderId),
        ),
      );
  }

  /** The incomplete orders the seller sees: past their 10 minutes, within their days, not made into orders; newest first. */
  async listVisible(
    tx: Transaction,
    tenantId: string,
    window: { quietSince: Date; keptSince: Date },
  ): Promise<IncompleteOrderRow[]> {
    return tx
      .select()
      .from(incompleteOrders)
      .where(
        and(
          eq(incompleteOrders.tenantId, tenantId),
          isNull(incompleteOrders.convertedOrderId),
          lte(incompleteOrders.updatedAt, window.quietSince),
          gte(incompleteOrders.updatedAt, window.keptSince),
        ),
      )
      .orderBy(desc(incompleteOrders.updatedAt), desc(incompleteOrders.id));
  }

  async find(tx: Transaction, tenantId: string, id: string): Promise<IncompleteOrderRow | null> {
    const [row] = await tx
      .select()
      .from(incompleteOrders)
      .where(and(eq(incompleteOrders.tenantId, tenantId), eq(incompleteOrders.id, id)))
      .limit(1);
    return row ?? null;
  }

  /** বাদ দিন: the draft and every other one of its phone go; false when there was none to take away. */
  async dismiss(tx: Transaction, tenantId: string, id: string): Promise<boolean> {
    const row = await this.find(tx, tenantId, id);
    if (row === null || row.convertedOrderId !== null) return false;
    await tx
      .delete(incompleteOrders)
      .where(
        and(
          eq(incompleteOrders.tenantId, tenantId),
          eq(incompleteOrders.phone, row.phone),
          isNull(incompleteOrders.convertedOrderId),
        ),
      );
    return true;
  }

  /** The console's line: drafts made into orders since the time. */
  async countConvertedSince(tx: Transaction, tenantId: string, since: Date): Promise<number> {
    const [row] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(incompleteOrders)
      .where(
        and(
          eq(incompleteOrders.tenantId, tenantId),
          isNotNull(incompleteOrders.convertedOrderId),
          gte(incompleteOrders.updatedAt, since),
        ),
      );
    return row?.count ?? 0;
  }

  /** PR 2 decision 1: every draft untouched since the time goes; how many went. */
  async purgeBefore(tx: Transaction, tenantId: string, before: Date): Promise<number> {
    const gone = await tx
      .delete(incompleteOrders)
      .where(and(eq(incompleteOrders.tenantId, tenantId), lt(incompleteOrders.updatedAt, before)))
      .returning({ id: incompleteOrders.id });
    return gone.length;
  }
}
