import { and, eq, isNull, lt } from 'drizzle-orm';
import { metaOrderMatches, type NewMetaOrderMatch, type SelectMetaOrderMatch } from '../../schema';
import type { Executor } from '../../transactions';

/** MORE-ORDERS-PLAN MO-2: the news of an order told to Meta, each at most once. */
export type MetaOrderNews = 'confirmed' | 'delivered' | 'cancelled';

const SENT_COLUMN = {
  confirmed: metaOrderMatches.confirmedSentAt,
  delivered: metaOrderMatches.deliveredSentAt,
  cancelled: metaOrderMatches.cancelledSentAt,
} as const;

const SENT_FIELD = {
  confirmed: 'confirmedSentAt',
  delivered: 'deliveredSentAt',
  cancelled: 'cancelledSentAt',
} as const;

// MO-1, MO-2: what Meta matches a shopper's order by, kept from its placing; Lytro's own table, outside any shop's
// row-level security.
export class MetaOrderMatchRepository {
  /** Kept in the order's own transaction; a second keeping of the same order changes nothing. */
  async insert(db: Executor, row: NewMetaOrderMatch): Promise<void> {
    await db.insert(metaOrderMatches).values(row).onConflictDoNothing();
  }

  async find(
    db: Executor,
    tenantId: string,
    orderId: string,
  ): Promise<SelectMetaOrderMatch | null> {
    const [row] = await db
      .select()
      .from(metaOrderMatches)
      .where(and(eq(metaOrderMatches.tenantId, tenantId), eq(metaOrderMatches.orderId, orderId)))
      .limit(1);
    return row ?? null;
  }

  /**
   * Claims one news of the order in the caller's transaction: true only the first time, and only for an order with a
   * row (one a shopper placed while its shop sent server events).
   */
  async claim(
    db: Executor,
    tenantId: string,
    orderId: string,
    news: MetaOrderNews,
    at: Date,
  ): Promise<boolean> {
    const rows = await db
      .update(metaOrderMatches)
      .set({ [SENT_FIELD[news]]: at })
      .where(
        and(
          eq(metaOrderMatches.tenantId, tenantId),
          eq(metaOrderMatches.orderId, orderId),
          isNull(SENT_COLUMN[news]),
        ),
      )
      .returning({ orderId: metaOrderMatches.orderId });
    return rows.length > 0;
  }

  /** The nightly clean-up: every row kept since before `before`; how many went. */
  async purgeBefore(db: Executor, before: Date): Promise<number> {
    const rows = await db
      .delete(metaOrderMatches)
      .where(lt(metaOrderMatches.createdAt, before))
      .returning({ orderId: metaOrderMatches.orderId });
    return rows.length;
  }
}
