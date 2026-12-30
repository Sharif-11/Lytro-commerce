import { and, desc, eq, gt, inArray, isNull, lte, ne, sql } from 'drizzle-orm';
import type { TenantState } from '@lytronix/validators';
import { apiKeys, operatorAccounts, tenantSlugHistory, tenants } from '../../schema';
import type { InsertTenantSlugHistory, SelectTenantSlugHistory } from '../../schema';
import type { Executor, Transaction } from '../../transactions';

/** The shop a link change locks: its link, its name and what state it is in. */
export interface LinkShopRow {
  id: string;
  slug: string;
  shopName: string;
  state: TenantState;
  suspendedAt: Date | null;
  deletedAt: Date | null;
}

/** An old link still working (or, for a reminder or a release, one about to stop or just stopped). */
export type SlugHistoryRow = SelectTenantSlugHistory;

/** SLC-16: the newest change of a shop's link, with the operator's email when an operator made it. */
export interface LastLinkChangeRow {
  changedAt: Date;
  changedByKind: SlugHistoryRow['changedByKind'];
  operatorEmail: string | null;
}

/**
 * SHOP-LINK-CHANGE-DESIGN §8: a shop's link changes, and the links it left. Every write runs in the caller's transaction,
 * which holds the shop's row (`lockShop`), so two changes at once make one change (§5, "two requests at once").
 */
export class ShopLinkRepository {
  /** The shop's row, locked for the rest of the transaction; null when there is no such shop. */
  async lockShop(tx: Transaction, tenantId: string): Promise<LinkShopRow | null> {
    const rows = await tx
      .select({
        id: tenants.id,
        slug: tenants.slug,
        shopName: tenants.shopName,
        state: tenants.state,
        suspendedAt: tenants.suspendedAt,
        deletedAt: tenants.deletedAt,
      })
      .from(tenants)
      .where(eq(tenants.id, tenantId))
      .for('update');
    return rows[0] ?? null;
  }

  /**
   * Waits for any other change aiming at the same name (two shops after one free name), for the rest of the
   * transaction. The unique slug is still the final word.
   */
  async lockName(tx: Transaction, slug: string): Promise<void> {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended(${`shop_link:${slug}`}, 0))`,
    );
  }

  /**
   * TEN-19 as amended by SLC-3: writes the shop's new link (and, for a new name taking its link along, the name), with
   * the one transaction-local setting the slug trigger lets through (migration 0177).
   */
  async setSlug(
    tx: Transaction,
    tenantId: string,
    slug: string,
    shopName: string | null,
  ): Promise<void> {
    await tx.execute(sql`SELECT set_config('lytro.shop_link_change', 'on', true)`);
    await tx
      .update(tenants)
      .set(shopName === null ? { slug } : { slug, shopName })
      .where(eq(tenants.id, tenantId));
    await tx.execute(sql`SELECT set_config('lytro.shop_link_change', 'off', true)`);
  }

  /** SLC-16: a rename from the console that keeps the shop's link. */
  async setName(tx: Transaction, tenantId: string, shopName: string): Promise<void> {
    await tx.update(tenants).set({ shopName }).where(eq(tenants.id, tenantId));
  }

  /** The shop's row as it stands, unlocked. */
  async shop(db: Executor, tenantId: string): Promise<LinkShopRow | null> {
    const rows = await db
      .select({
        id: tenants.id,
        slug: tenants.slug,
        shopName: tenants.shopName,
        state: tenants.state,
        suspendedAt: tenants.suspendedAt,
        deletedAt: tenants.deletedAt,
      })
      .from(tenants)
      .where(eq(tenants.id, tenantId))
      .limit(1);
    return rows[0] ?? null;
  }

  /** The shop whose link this is now, if any (a deleted shop within LIF-21's 30 days included). */
  async liveHolder(db: Executor, slug: string): Promise<LinkShopRow | null> {
    const rows = await db
      .select({
        id: tenants.id,
        slug: tenants.slug,
        shopName: tenants.shopName,
        state: tenants.state,
        suspendedAt: tenants.suspendedAt,
        deletedAt: tenants.deletedAt,
      })
      .from(tenants)
      .where(eq(tenants.slug, slug))
      .limit(1);
    return rows[0] ?? null;
  }

  async insert(tx: Transaction, row: InsertTenantSlugHistory): Promise<SlugHistoryRow> {
    const [made] = await tx.insert(tenantSlugHistory).values(row).returning();
    if (!made) throw new Error('the link change was not recorded');
    return made;
  }

  /** SLC-11: the shop took this old link back, so it no longer leads anywhere: it is the shop's link again. */
  async end(tx: Transaction, tenantId: string, slug: string, at: Date): Promise<void> {
    await tx
      .update(tenantSlugHistory)
      .set({ endedAt: at })
      .where(
        and(
          eq(tenantSlugHistory.tenantId, tenantId),
          eq(tenantSlugHistory.slug, slug),
          isNull(tenantSlugHistory.endedAt),
          gt(tenantSlugHistory.worksUntil, at),
        ),
      );
  }

  /** SLC-10: the shop's old links still working, newest first. */
  async working(db: Executor, tenantId: string, now: Date): Promise<SlugHistoryRow[]> {
    return db
      .select()
      .from(tenantSlugHistory)
      .where(
        and(
          eq(tenantSlugHistory.tenantId, tenantId),
          isNull(tenantSlugHistory.endedAt),
          gt(tenantSlugHistory.worksUntil, now),
        ),
      )
      .orderBy(desc(tenantSlugHistory.changedAt));
  }

  /** SLC-4: which of these names are old links still working, and for which shop. */
  async heldNames(db: Executor, slugs: string[], now: Date): Promise<Map<string, string>> {
    if (slugs.length === 0) return new Map();
    const rows = await db
      .select({ slug: tenantSlugHistory.slug, tenantId: tenantSlugHistory.tenantId })
      .from(tenantSlugHistory)
      .where(
        and(
          inArray(tenantSlugHistory.slug, slugs),
          isNull(tenantSlugHistory.endedAt),
          gt(tenantSlugHistory.worksUntil, now),
        ),
      );
    return new Map(rows.map((row) => [row.slug, row.tenantId]));
  }

  /** SLC-6: when the shop's newest own change lets the next one be made; null when it never changed its link. */
  async waitUntil(db: Executor, tenantId: string): Promise<Date | null> {
    const rows = await db
      .select({ waitUntil: tenantSlugHistory.waitUntil })
      .from(tenantSlugHistory)
      .where(
        and(
          eq(tenantSlugHistory.tenantId, tenantId),
          eq(tenantSlugHistory.kind, 'change'),
          eq(tenantSlugHistory.changedByKind, 'owner'),
        ),
      )
      .orderBy(desc(tenantSlugHistory.changedAt))
      .limit(1);
    return rows[0]?.waitUntil ?? null;
  }

  /** SLC-16: the shop's newest change, by the owner or by an operator (named by email). */
  async lastChange(db: Executor, tenantId: string): Promise<LastLinkChangeRow | null> {
    const rows = await db
      .select({
        changedAt: tenantSlugHistory.changedAt,
        changedByKind: tenantSlugHistory.changedByKind,
        operatorEmail: operatorAccounts.email,
      })
      .from(tenantSlugHistory)
      .leftJoin(
        operatorAccounts,
        and(
          eq(tenantSlugHistory.changedByKind, 'operator'),
          eq(operatorAccounts.id, tenantSlugHistory.changedById),
        ),
      )
      .where(eq(tenantSlugHistory.tenantId, tenantId))
      .orderBy(desc(tenantSlugHistory.changedAt))
      .limit(1);
    return rows[0] ?? null;
  }

  /**
   * SLC-14 (Q6): the shops that once had this link, the newest first, apart from the one that has it now -- where a
   * tracking or payment link sent with it looks for its order once the link stopped working.
   */
  async formerHolders(db: Executor, slug: string): Promise<string[]> {
    const rows = await db
      .select({ tenantId: tenantSlugHistory.tenantId, changedAt: tenantSlugHistory.changedAt })
      .from(tenantSlugHistory)
      .innerJoin(tenants, eq(tenants.id, tenantSlugHistory.tenantId))
      .where(and(eq(tenantSlugHistory.slug, slug), ne(tenants.slug, slug)))
      .orderBy(desc(tenantSlugHistory.changedAt));
    return [...new Set(rows.map((row) => row.tenantId))];
  }

  /** SLC-13: every link the shop has left, so an own domain verified naming one of them keeps working. */
  async formerSlugs(db: Executor, tenantId: string): Promise<string[]> {
    const rows = await db
      .selectDistinct({ slug: tenantSlugHistory.slug })
      .from(tenantSlugHistory)
      .where(eq(tenantSlugHistory.tenantId, tenantId));
    return rows.map((row) => row.slug);
  }

  /** SLC-12: old links that stop within `before` and still owe their one reminder. */
  async dueReminders(db: Executor, now: Date, before: Date): Promise<SlugHistoryRow[]> {
    return db
      .select()
      .from(tenantSlugHistory)
      .where(
        and(
          isNull(tenantSlugHistory.endedAt),
          isNull(tenantSlugHistory.remindedAt),
          gt(tenantSlugHistory.worksUntil, now),
          lte(tenantSlugHistory.worksUntil, before),
        ),
      );
  }

  async markReminded(tx: Transaction, id: string, at: Date): Promise<boolean> {
    const rows = await tx
      .update(tenantSlugHistory)
      .set({ remindedAt: at })
      .where(and(eq(tenantSlugHistory.id, id), isNull(tenantSlugHistory.remindedAt)))
      .returning({ id: tenantSlugHistory.id });
    return rows.length === 1;
  }

  /** SLC-21: old links that stopped working and whose pages haven't been cleared since. */
  async dueReleases(db: Executor, now: Date): Promise<SlugHistoryRow[]> {
    return db
      .select()
      .from(tenantSlugHistory)
      .where(
        and(
          isNull(tenantSlugHistory.endedAt),
          isNull(tenantSlugHistory.releasedAt),
          lte(tenantSlugHistory.worksUntil, now),
        ),
      );
  }

  async markReleased(tx: Transaction, id: string, at: Date): Promise<void> {
    await tx
      .update(tenantSlugHistory)
      .set({ releasedAt: at })
      .where(and(eq(tenantSlugHistory.id, id), isNull(tenantSlugHistory.releasedAt)));
  }

  /**
   * §5 ("the seller's own API keys listing the old origin"): every live key of the shop registered for the old address
   * is registered for the new one beside it; the storefront's own key among them.
   */
  async addWebsite(
    tx: Transaction,
    tenantId: string,
    oldOrigin: string,
    newOrigin: string,
  ): Promise<string[]> {
    const rows = await tx
      .update(apiKeys)
      .set({ websites: sql`array_append(${apiKeys.websites}, ${newOrigin}::text)` })
      .where(
        and(
          eq(apiKeys.tenantId, tenantId),
          isNull(apiKeys.revokedAt),
          sql`${oldOrigin}::text = ANY(${apiKeys.websites})`,
          sql`NOT (${newOrigin}::text = ANY(${apiKeys.websites}))`,
        ),
      )
      .returning({ keyHash: apiKeys.keyHash });
    return rows.map((row) => row.keyHash);
  }
}
