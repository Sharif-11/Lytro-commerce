import { and, eq, gt, inArray, isNull, ne } from 'drizzle-orm';
import {
  metaConnections,
  metaConnectStates,
  type NewMetaConnection,
  type SelectMetaConnection,
  type SelectMetaConnectState,
  tenants,
} from '../../schema';
import type { Executor } from '../../transactions';

/** FACEBOOK-CONNECT-PLAN FC-3: the statuses a page counts as taken in. */
const LIVE = ['setting_up', 'active'] as const;

// FACEBOOK-CONNECT-PLAN FC-1 to FC-15: a shop's connection to its own Facebook page, and the one-time states Meta's window
// hands back. Lytro's own tables, outside any shop's row-level security (the daily check and Meta's data-deletion
// request reach every shop's row).
export class MetaConnectionRepository {
  async find(db: Executor, tenantId: string): Promise<SelectMetaConnection | null> {
    const [row] = await db
      .select()
      .from(metaConnections)
      .where(eq(metaConnections.tenantId, tenantId))
      .limit(1);
    return row ?? null;
  }

  async lock(db: Executor, tenantId: string): Promise<SelectMetaConnection | null> {
    const [row] = await db
      .select()
      .from(metaConnections)
      .where(eq(metaConnections.tenantId, tenantId))
      .for('update')
      .limit(1);
    return row ?? null;
  }

  /** FC-3: the live connection holding a page in another shop, if any. */
  async livePageElsewhere(
    db: Executor,
    pageId: string,
    tenantId: string,
  ): Promise<SelectMetaConnection | null> {
    const [row] = await db
      .select()
      .from(metaConnections)
      .where(
        and(
          eq(metaConnections.pageId, pageId),
          ne(metaConnections.tenantId, tenantId),
          inArray(metaConnections.status, [...LIVE]),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  async save(db: Executor, row: NewMetaConnection): Promise<SelectMetaConnection> {
    const [saved] = await db
      .insert(metaConnections)
      .values(row)
      .onConflictDoUpdate({
        target: metaConnections.tenantId,
        set: { ...row, updatedAt: new Date() },
      })
      .returning();
    if (!saved) throw new Error('the Meta connection was not saved');
    return saved;
  }

  async update(
    db: Executor,
    tenantId: string,
    values: Partial<NewMetaConnection>,
  ): Promise<SelectMetaConnection | null> {
    const [row] = await db
      .update(metaConnections)
      .set({ ...values, updatedAt: new Date() })
      .where(eq(metaConnections.tenantId, tenantId))
      .returning();
    return row ?? null;
  }

  /** FC-10: every connection the daily check looks at. */
  async listLive(db: Executor): Promise<SelectMetaConnection[]> {
    return db
      .select()
      .from(metaConnections)
      .where(inArray(metaConnections.status, [...LIVE]));
  }

  /** FC-15: the connections one Facebook user made, for Meta's data-deletion request. */
  async listByFacebookUser(db: Executor, fbUserId: string): Promise<SelectMetaConnection[]> {
    return db.select().from(metaConnections).where(eq(metaConnections.fbUserId, fbUserId));
  }

  async keepState(
    db: Executor,
    row: { state: string; tenantId: string; userId: string; expiresAt: Date },
  ): Promise<void> {
    await db.insert(metaConnectStates).values(row);
  }

  /** FC-1: spends a state once, while it's fresh; null when it's unknown, spent or expired. */
  async spendState(db: Executor, state: string, now: Date): Promise<SelectMetaConnectState | null> {
    const [row] = await db
      .update(metaConnectStates)
      .set({ consumedAt: now })
      .where(
        and(
          eq(metaConnectStates.state, state),
          isNull(metaConnectStates.consumedAt),
          gt(metaConnectStates.expiresAt, now),
        ),
      )
      .returning();
    return row ?? null;
  }

  /** FC-14, FC-40: the shop's link and state, for who sees connect and whether it may connect. */
  async shopOf(db: Executor, tenantId: string): Promise<{ slug: string; state: string } | null> {
    const [row] = await db
      .select({ slug: tenants.slug, state: tenants.state })
      .from(tenants)
      .where(eq(tenants.id, tenantId))
      .limit(1);
    return row ? { slug: row.slug, state: row.state } : null;
  }
}
