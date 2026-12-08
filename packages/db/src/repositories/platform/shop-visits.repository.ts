import { and, desc, eq, gte, inArray, lt, sql } from 'drizzle-orm';
import type { Executor } from '../../transactions';
import { shopVisitDays, shopVisitProducts } from '../../schema';

/** A flush's share of a shop's day: added to its row, the people never lowered (VISIT-COUNTER-PLAN §3). */
export interface ShopVisitDayAdd {
  tenantId: string;
  day: string;
  views: number;
  viewsHome: number;
  viewsProduct: number;
  viewsLanding: number;
  viewsCategory: number;
  viewsOffers: number;
  viewsSearch: number;
  viewsOther: number;
  fromFacebook: number;
  fromMessenger: number;
  fromInstagram: number;
  fromWhatsapp: number;
  fromGoogle: number;
  fromCopied: number;
  fromDirect: number;
  fromOther: number;
  facebookPreviews: number;
  /** The sketches' counts when flushed; null when there was none to ask. */
  people: number | null;
  people7d: number | null;
  /** MO-6: the steps' sketches when flushed; null when there was none to ask. */
  formPeople?: number | null;
  phonePeople?: number | null;
  confirmPeople?: number | null;
  lastVisitAt: Date | null;
  lastPreviewAt: Date | null;
}

export type ShopVisitDayRow = typeof shopVisitDays.$inferSelect;

/** A shop's figures over a span of days, as the console's list reads them. */
export interface ShopVisitSpan {
  tenantId: string;
  views: number;
  facebookPreviews: number;
  /** The most people the span's last days' 7-day sketches counted: the fallback when Redis has none. */
  people7d: number;
  lastVisitAt: Date | null;
  lastPreviewAt: Date | null;
}

// The counts a flush adds; everything else on the row is kept, raised, or the later of two.
const ADDED = [
  'views',
  'viewsHome',
  'viewsProduct',
  'viewsLanding',
  'viewsCategory',
  'viewsOffers',
  'viewsSearch',
  'viewsOther',
  'fromFacebook',
  'fromMessenger',
  'fromInstagram',
  'fromWhatsapp',
  'fromGoogle',
  'fromCopied',
  'fromDirect',
  'fromOther',
  'facebookPreviews',
] as const;

/** VC-5: each shop's daily visit figures, written by the hourly flush only, read by the console, kept 90 days. */
export class ShopVisitRepository {
  async add(db: Executor, row: ShopVisitDayAdd): Promise<void> {
    const people = row.people ?? 0;
    const people7d = row.people7d ?? 0;
    await db
      .insert(shopVisitDays)
      .values({
        tenantId: row.tenantId,
        day: row.day,
        views: row.views,
        viewsHome: row.viewsHome,
        viewsProduct: row.viewsProduct,
        viewsLanding: row.viewsLanding,
        viewsCategory: row.viewsCategory,
        viewsOffers: row.viewsOffers,
        viewsSearch: row.viewsSearch,
        viewsOther: row.viewsOther,
        fromFacebook: row.fromFacebook,
        fromMessenger: row.fromMessenger,
        fromInstagram: row.fromInstagram,
        fromWhatsapp: row.fromWhatsapp,
        fromGoogle: row.fromGoogle,
        fromCopied: row.fromCopied,
        fromDirect: row.fromDirect,
        fromOther: row.fromOther,
        facebookPreviews: row.facebookPreviews,
        people,
        people7d,
        formPeople: row.formPeople ?? 0,
        phonePeople: row.phonePeople ?? 0,
        confirmPeople: row.confirmPeople ?? 0,
        lastVisitAt: row.lastVisitAt,
        lastPreviewAt: row.lastPreviewAt,
      })
      .onConflictDoUpdate({
        target: [shopVisitDays.tenantId, shopVisitDays.day],
        set: {
          ...Object.fromEntries(
            ADDED.map((key) => [
              key,
              sql`${shopVisitDays[key]} + excluded.${sql.identifier(shopVisitDays[key].name)}`,
            ]),
          ),
          people: sql`GREATEST(${shopVisitDays.people}, excluded.people)`,
          people7d: sql`GREATEST(${shopVisitDays.people7d}, excluded.people_7d)`,
          formPeople: sql`GREATEST(${shopVisitDays.formPeople}, excluded.form_people)`,
          phonePeople: sql`GREATEST(${shopVisitDays.phonePeople}, excluded.phone_people)`,
          confirmPeople: sql`GREATEST(${shopVisitDays.confirmPeople}, excluded.confirm_people)`,
          lastVisitAt: sql`GREATEST(${shopVisitDays.lastVisitAt}, excluded.last_visit_at)`,
          lastPreviewAt: sql`GREATEST(${shopVisitDays.lastPreviewAt}, excluded.last_preview_at)`,
          updatedAt: sql`now()`,
        },
      });
  }

  async addProducts(
    db: Executor,
    tenantId: string,
    day: string,
    products: readonly { productId: string; views: number }[],
  ): Promise<void> {
    if (products.length === 0) return;
    await db
      .insert(shopVisitProducts)
      .values(products.map((each) => ({ tenantId, day, ...each })))
      .onConflictDoUpdate({
        target: [shopVisitProducts.tenantId, shopVisitProducts.day, shopVisitProducts.productId],
        set: { views: sql`${shopVisitProducts.views} + excluded.views` },
      });
  }

  /** VC-5: the rows before the day go, both tables. */
  async removeBefore(db: Executor, day: string): Promise<number> {
    const days = await db
      .delete(shopVisitDays)
      .where(lt(shopVisitDays.day, day))
      .returning({ day: shopVisitDays.day });
    await db.delete(shopVisitProducts).where(lt(shopVisitProducts.day, day));
    return days.length;
  }

  /** The shops' figures from the day on (the console's list). */
  async spans(db: Executor, tenantIds: readonly string[], from: string): Promise<ShopVisitSpan[]> {
    if (tenantIds.length === 0) return [];
    const rows = await db
      .select({
        tenantId: shopVisitDays.tenantId,
        views: sql<string>`coalesce(sum(${shopVisitDays.views}), 0)`,
        facebookPreviews: sql<string>`coalesce(sum(${shopVisitDays.facebookPreviews}), 0)`,
        people7d: sql<number>`coalesce(max(${shopVisitDays.people7d}), 0)`,
        lastVisitAt: sql<Date | null>`max(${shopVisitDays.lastVisitAt})`,
        lastPreviewAt: sql<Date | null>`max(${shopVisitDays.lastPreviewAt})`,
      })
      .from(shopVisitDays)
      .where(and(inArray(shopVisitDays.tenantId, [...tenantIds]), gte(shopVisitDays.day, from)))
      .groupBy(shopVisitDays.tenantId);
    return rows.map((row) => ({
      tenantId: row.tenantId,
      views: Number(row.views),
      facebookPreviews: Number(row.facebookPreviews),
      people7d: row.people7d,
      lastVisitAt: row.lastVisitAt === null ? null : new Date(row.lastVisitAt),
      lastPreviewAt: row.lastPreviewAt === null ? null : new Date(row.lastPreviewAt),
    }));
  }

  /** One shop's days from the day on, oldest first (the console's card). */
  days(db: Executor, tenantId: string, from: string): Promise<ShopVisitDayRow[]> {
    return db
      .select()
      .from(shopVisitDays)
      .where(and(eq(shopVisitDays.tenantId, tenantId), gte(shopVisitDays.day, from)))
      .orderBy(shopVisitDays.day);
  }

  /** One shop's most viewed products from the day on. */
  async products(
    db: Executor,
    tenantId: string,
    from: string,
  ): Promise<{ productId: string; views: number }[]> {
    const views = sql<string>`sum(${shopVisitProducts.views})`;
    const rows = await db
      .select({ productId: shopVisitProducts.productId, views })
      .from(shopVisitProducts)
      .where(and(eq(shopVisitProducts.tenantId, tenantId), gte(shopVisitProducts.day, from)))
      .groupBy(shopVisitProducts.productId)
      .orderBy(desc(views))
      .limit(20);
    return rows.map((row) => ({ productId: row.productId, views: Number(row.views) }));
  }
}

/** VC-10: the shops with a view from the day on, for the shop list's "ভিজিট আছে / নেই". */
export function shopsWithViewsSince(from: string) {
  return sql`(SELECT ${shopVisitDays.tenantId} FROM ${shopVisitDays} WHERE ${shopVisitDays.day} >= ${from} AND ${shopVisitDays.views} > 0)`;
}
