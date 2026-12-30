import { and, gt, inArray, isNull, sql } from 'drizzle-orm';
import type { Database } from '../../client';
import { reservedSlugs, tenantSlugHistory, tenants } from '../../schema';

// AUTH-11, TEN-26: a slug is unavailable when a shop holds it, it is reserved, or (SHOP-LINK-CHANGE-DESIGN SLC-4) it is
// a shop's old link still working. One round trip for a batch of candidates, so suffix suggestions do not cost one
// query each.
export class SlugRepository {
  async findUnavailable(db: Database, slugs: string[]): Promise<Set<string>> {
    if (slugs.length === 0) return new Set();

    const [taken, reserved, held] = await Promise.all([
      db.select({ slug: tenants.slug }).from(tenants).where(inArray(tenants.slug, slugs)),
      this.reservedRows(db, slugs),
      db
        .select({ slug: tenantSlugHistory.slug })
        .from(tenantSlugHistory)
        .where(
          and(
            inArray(tenantSlugHistory.slug, slugs),
            isNull(tenantSlugHistory.endedAt),
            gt(tenantSlugHistory.worksUntil, sql`now()`),
          ),
        ),
    ]);

    return new Set([...taken, ...reserved, ...held].map((row) => row.slug));
  }

  /** TEN-26: which of these names are Lytro's own (SLC-7's "এই নামটা নেওয়া যাবে না"). */
  async findReserved(db: Database, slugs: string[]): Promise<Set<string>> {
    if (slugs.length === 0) return new Set();
    return new Set((await this.reservedRows(db, slugs)).map((row) => row.slug));
  }

  private reservedRows(db: Database, slugs: string[]) {
    return db
      .select({ slug: reservedSlugs.slug })
      .from(reservedSlugs)
      .where(inArray(reservedSlugs.slug, slugs));
  }
}
