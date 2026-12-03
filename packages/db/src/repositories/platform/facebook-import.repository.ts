import { and, asc, desc, eq, gte, inArray, isNotNull, lt, ne, sql } from 'drizzle-orm';
import {
  aiImportCalls,
  facebookImportRuns,
  facebookPosts,
  media,
  mediaObjects,
  orderLines,
  products,
  type NewAiImportCall,
  type NewFacebookImportRun,
  type NewFacebookPost,
  type SelectFacebookImportRun,
  type SelectFacebookPost,
} from '../../schema';
import type { Executor } from '../../transactions';

/** FACEBOOK-CONNECT-PLAN FC-21: the runs a shop has open (one at a time). */
const OPEN = ['running', 'paused', 'stopped'] as const;

/** FC-44: one shop's AI reads in a month, for the console's spend report. */
export interface AiImportSpendRow {
  tenantId: string;
  posts: number;
  costUsd: string;
  costBdt: string;
  fromAllowanceBdt: string;
  fromBalanceBdt: string;
}

// FACEBOOK-CONNECT-PLAN FC-20 to FC-83: a shop's Facebook imports and its post records (held to the shop by row-level
// security), and Lytro's own record of each AI read (control.ai_import_calls).
export class FacebookImportRepository {
  async insertRun(db: Executor, values: NewFacebookImportRun): Promise<SelectFacebookImportRun> {
    const [row] = await db.insert(facebookImportRuns).values(values).returning();
    if (!row) throw new Error('facebook import run not inserted');
    return row;
  }

  async findRun(
    db: Executor,
    tenantId: string,
    runId: string,
  ): Promise<SelectFacebookImportRun | null> {
    const [row] = await db
      .select()
      .from(facebookImportRuns)
      .where(and(eq(facebookImportRuns.tenantId, tenantId), eq(facebookImportRuns.id, runId)))
      .limit(1);
    return row ?? null;
  }

  async lockRun(
    db: Executor,
    tenantId: string,
    runId: string,
  ): Promise<SelectFacebookImportRun | null> {
    const [row] = await db
      .select()
      .from(facebookImportRuns)
      .where(and(eq(facebookImportRuns.tenantId, tenantId), eq(facebookImportRuns.id, runId)))
      .for('update')
      .limit(1);
    return row ?? null;
  }

  async openRun(db: Executor, tenantId: string): Promise<SelectFacebookImportRun | null> {
    const [row] = await db
      .select()
      .from(facebookImportRuns)
      .where(
        and(
          eq(facebookImportRuns.tenantId, tenantId),
          inArray(facebookImportRuns.status, [...OPEN]),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  listRuns(db: Executor, tenantId: string, limit: number): Promise<SelectFacebookImportRun[]> {
    return db
      .select()
      .from(facebookImportRuns)
      .where(eq(facebookImportRuns.tenantId, tenantId))
      .orderBy(desc(facebookImportRuns.startedAt))
      .limit(limit);
  }

  /** FC-64: every paused run, for the resume once a top-up lands. Read by the worker in each shop's own context. */
  async pausedRuns(db: Executor, tenantId: string): Promise<SelectFacebookImportRun[]> {
    return db
      .select()
      .from(facebookImportRuns)
      .where(
        and(eq(facebookImportRuns.tenantId, tenantId), eq(facebookImportRuns.status, 'paused')),
      );
  }

  async updateRun(
    db: Executor,
    tenantId: string,
    runId: string,
    values: Partial<NewFacebookImportRun>,
  ): Promise<SelectFacebookImportRun | null> {
    const [row] = await db
      .update(facebookImportRuns)
      .set(values)
      .where(and(eq(facebookImportRuns.tenantId, tenantId), eq(facebookImportRuns.id, runId)))
      .returning();
    return row ?? null;
  }

  async findPost(
    db: Executor,
    tenantId: string,
    fbPostId: string,
  ): Promise<SelectFacebookPost | null> {
    const [row] = await db
      .select()
      .from(facebookPosts)
      .where(and(eq(facebookPosts.tenantId, tenantId), eq(facebookPosts.fbPostId, fbPostId)))
      .limit(1);
    return row ?? null;
  }

  async lockPost(
    db: Executor,
    tenantId: string,
    fbPostId: string,
  ): Promise<SelectFacebookPost | null> {
    const [row] = await db
      .select()
      .from(facebookPosts)
      .where(and(eq(facebookPosts.tenantId, tenantId), eq(facebookPosts.fbPostId, fbPostId)))
      .for('update')
      .limit(1);
    return row ?? null;
  }

  /** FC-34: a post seen for the first time is added as new; one already known keeps its row. */
  async addNewPost(db: Executor, values: NewFacebookPost): Promise<SelectFacebookPost | null> {
    const [row] = await db.insert(facebookPosts).values(values).onConflictDoNothing().returning();
    return row ?? null;
  }

  async updatePost(
    db: Executor,
    tenantId: string,
    fbPostId: string,
    values: Partial<NewFacebookPost>,
  ): Promise<SelectFacebookPost | null> {
    const [row] = await db
      .update(facebookPosts)
      .set({ ...values, updatedAt: new Date() })
      .where(and(eq(facebookPosts.tenantId, tenantId), eq(facebookPosts.fbPostId, fbPostId)))
      .returning();
    return row ?? null;
  }

  postsOfRun(db: Executor, tenantId: string, runId: string): Promise<SelectFacebookPost[]> {
    return db
      .select()
      .from(facebookPosts)
      .where(and(eq(facebookPosts.tenantId, tenantId), eq(facebookPosts.runId, runId)))
      .orderBy(desc(facebookPosts.postCreatedAt));
  }

  /** FC-21: the run's next posts still to read, newest first. */
  nextNewPosts(
    db: Executor,
    tenantId: string,
    runId: string,
    limit: number,
  ): Promise<SelectFacebookPost[]> {
    return db
      .select()
      .from(facebookPosts)
      .where(
        and(
          eq(facebookPosts.tenantId, tenantId),
          eq(facebookPosts.runId, runId),
          eq(facebookPosts.status, 'new'),
        ),
      )
      .orderBy(desc(facebookPosts.postCreatedAt), asc(facebookPosts.fbPostId))
      .limit(limit);
  }

  byProducts(
    db: Executor,
    tenantId: string,
    productIds: readonly string[],
  ): Promise<SelectFacebookPost[]> {
    if (productIds.length === 0) return Promise.resolve([]);
    return db
      .select()
      .from(facebookPosts)
      .where(
        and(
          eq(facebookPosts.tenantId, tenantId),
          inArray(facebookPosts.productId, [...productIds]),
        ),
      );
  }

  /** FC-28: which of these products an order already names; those are kept. */
  async productsWithOrders(
    db: Executor,
    tenantId: string,
    productIds: readonly string[],
  ): Promise<string[]> {
    if (productIds.length === 0) return [];
    const rows = await db
      .selectDistinct({ productId: orderLines.productId })
      .from(orderLines)
      .where(
        and(eq(orderLines.tenantId, tenantId), inArray(orderLines.productId, [...productIds])),
      );
    return rows.flatMap((row) => (row.productId ? [row.productId] : []));
  }

  /** FC-28: which of these products the seller changed after the import made them (a minute's grace). */
  async productsEditedSince(
    db: Executor,
    tenantId: string,
    productIds: readonly string[],
  ): Promise<string[]> {
    if (productIds.length === 0) return [];
    const rows = await db
      .select({ id: products.id })
      .from(products)
      .where(
        and(
          eq(products.tenantId, tenantId),
          inArray(products.id, [...productIds]),
          sql`${products.updatedAt} > ${products.createdAt} + interval '1 minute'`,
        ),
      );
    return rows.map((row) => row.id);
  }

  /** FC-28: what these media take in storage, in bytes. */
  async mediaBytes(db: Executor, tenantId: string, mediaIds: readonly string[]): Promise<number> {
    if (mediaIds.length === 0) return 0;
    const [row] = await db
      .select({ bytes: sql<string>`coalesce(sum(${mediaObjects.bytes}), 0)::text` })
      .from(mediaObjects)
      .innerJoin(
        media,
        and(eq(media.tenantId, mediaObjects.tenantId), eq(media.id, mediaObjects.mediaId)),
      )
      .where(
        and(eq(mediaObjects.tenantId, tenantId), inArray(mediaObjects.mediaId, [...mediaIds])),
      );
    return Number(row?.bytes ?? '0');
  }

  /** LIF-19: a shop's whole import history, with the shop. */
  async deletePostsOf(db: Executor, tenantId: string): Promise<void> {
    await db.delete(facebookPosts).where(eq(facebookPosts.tenantId, tenantId));
    await db.delete(facebookImportRuns).where(eq(facebookImportRuns.tenantId, tenantId));
  }

  /** FC-27: the shop's drafts, newest first. */
  drafts(db: Executor, tenantId: string): Promise<SelectFacebookPost[]> {
    return db
      .select()
      .from(facebookPosts)
      .where(and(eq(facebookPosts.tenantId, tenantId), eq(facebookPosts.status, 'draft')))
      .orderBy(desc(facebookPosts.postCreatedAt));
  }

  /** FC-23: an imported or drafted post with the same cleaned words, other than this one. */
  async sameText(
    db: Executor,
    tenantId: string,
    textHash: string,
    exceptPostId: string,
  ): Promise<SelectFacebookPost | null> {
    const [row] = await db
      .select()
      .from(facebookPosts)
      .where(
        and(
          eq(facebookPosts.tenantId, tenantId),
          eq(facebookPosts.textHash, textHash),
          ne(facebookPosts.fbPostId, exceptPostId),
          inArray(facebookPosts.status, ['imported', 'draft']),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  /** FC-23: every imported or drafted post's photo fingerprints, to find a re-post with the same photos. */
  printsOfKept(
    db: Executor,
    tenantId: string,
  ): Promise<Pick<SelectFacebookPost, 'fbPostId' | 'photoFingerprints'>[]> {
    return db
      .select({
        fbPostId: facebookPosts.fbPostId,
        photoFingerprints: facebookPosts.photoFingerprints,
      })
      .from(facebookPosts)
      .where(
        and(
          eq(facebookPosts.tenantId, tenantId),
          inArray(facebookPosts.status, ['imported', 'draft']),
        ),
      );
  }

  async byProduct(
    db: Executor,
    tenantId: string,
    productId: string,
  ): Promise<SelectFacebookPost | null> {
    const [row] = await db
      .select()
      .from(facebookPosts)
      .where(and(eq(facebookPosts.tenantId, tenantId), eq(facebookPosts.productId, productId)))
      .limit(1);
    return row ?? null;
  }

  /** FC-63: the shop's posts read by the AI in all (a trial's one). */
  async aiReadCount(db: Executor, tenantId: string): Promise<number> {
    const [row] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(facebookPosts)
      .where(and(eq(facebookPosts.tenantId, tenantId), isNotNull(facebookPosts.aiReadAt)));
    return row?.count ?? 0;
  }

  async insertCall(db: Executor, values: NewAiImportCall): Promise<void> {
    await db.insert(aiImportCalls).values(values);
  }

  /** FC-66: whether this post was already charged in this import, so a retry is never charged twice. */
  async chargedCallExists(db: Executor, runId: string, fbPostId: string): Promise<boolean> {
    const [row] = await db
      .select({ id: aiImportCalls.id })
      .from(aiImportCalls)
      .where(
        and(
          eq(aiImportCalls.runId, runId),
          eq(aiImportCalls.fbPostId, fbPostId),
          inArray(aiImportCalls.chargedFrom, ['allowance', 'balance', 'trial']),
        ),
      )
      .limit(1);
    return row !== undefined;
  }

  /** FC-26, FC-67: one import's AI reads, and what they were charged from where. */
  async runSpend(
    db: Executor,
    tenantId: string,
    runId: string,
  ): Promise<{
    aiRead: number;
    chargedBdt: number;
    fromAllowanceBdt: number;
    fromBalanceBdt: number;
  }> {
    const [row] = await db
      .select({
        aiRead: sql<number>`count(*) filter (where ${aiImportCalls.chargedFrom} in ('allowance', 'balance', 'trial', 'reused'))::int`,
        allowance: sql<string>`coalesce(sum(${aiImportCalls.chargedBdt}) filter (where ${aiImportCalls.chargedFrom} = 'allowance'), 0)::text`,
        balance: sql<string>`coalesce(sum(${aiImportCalls.chargedBdt}) filter (where ${aiImportCalls.chargedFrom} = 'balance'), 0)::text`,
      })
      .from(aiImportCalls)
      .where(and(eq(aiImportCalls.tenantId, tenantId), eq(aiImportCalls.runId, runId)));
    const fromAllowanceBdt = Number(row?.allowance ?? '0');
    const fromBalanceBdt = Number(row?.balance ?? '0');
    return {
      aiRead: row?.aiRead ?? 0,
      chargedBdt: fromAllowanceBdt + fromBalanceBdt,
      fromAllowanceBdt,
      fromBalanceBdt,
    };
  }

  /** FC-65: what every shop's AI reads cost Lytro since a moment, in $. */
  async spentUsdSince(db: Executor, since: Date): Promise<number> {
    const [row] = await db
      .select({ usd: sql<string>`coalesce(sum(${aiImportCalls.costUsd}), 0)::text` })
      .from(aiImportCalls)
      .where(gte(aiImportCalls.createdAt, since));
    return Number(row?.usd ?? '0');
  }

  /** FC-62: the plan's free taka a shop used since its billing month began. */
  async allowanceUsedSince(db: Executor, tenantId: string, since: Date): Promise<number> {
    const [row] = await db
      .select({ bdt: sql<string>`coalesce(sum(${aiImportCalls.chargedBdt}), 0)::text` })
      .from(aiImportCalls)
      .where(
        and(
          eq(aiImportCalls.tenantId, tenantId),
          eq(aiImportCalls.chargedFrom, 'allowance'),
          gte(aiImportCalls.createdAt, since),
        ),
      );
    return Number(row?.bdt ?? '0');
  }

  /** FC-44: per shop in a span -- posts read, real cost, and what was charged from where. */
  spendSince(db: Executor, since: Date, until: Date): Promise<AiImportSpendRow[]> {
    return db
      .select({
        tenantId: aiImportCalls.tenantId,
        posts: sql<number>`count(*) filter (where ${aiImportCalls.chargedFrom} <> 'reused')::int`,
        costUsd: sql<string>`coalesce(sum(${aiImportCalls.costUsd}), 0)::text`,
        costBdt: sql<string>`coalesce(sum(${aiImportCalls.costBdt}), 0)::text`,
        fromAllowanceBdt: sql<string>`coalesce(sum(${aiImportCalls.chargedBdt}) filter (where ${aiImportCalls.chargedFrom} = 'allowance'), 0)::text`,
        fromBalanceBdt: sql<string>`coalesce(sum(${aiImportCalls.chargedBdt}) filter (where ${aiImportCalls.chargedFrom} = 'balance'), 0)::text`,
      })
      .from(aiImportCalls)
      .where(and(gte(aiImportCalls.createdAt, since), lt(aiImportCalls.createdAt, until)))
      .groupBy(aiImportCalls.tenantId);
  }
}
