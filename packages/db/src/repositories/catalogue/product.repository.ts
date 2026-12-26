import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  notExists,
  exists,
  sql,
  type SQL,
} from 'drizzle-orm';
import { ProductKind, StockState, StockTracking, type StockUnit } from '@lytronix/validators';
import {
  attributeOptions,
  catalogueState,
  media,
  orderLines,
  productDeliveryZones,
  productAttributes,
  productAttributeValues,
  productCategories,
  productSlugRedirects,
  productVariants,
  stockLevels,
  products,
  type InsertProduct,
  type SelectProduct,
  type SelectProductAttribute,
  type SelectProductAttributeValue,
} from '../../schema';
import type { Transaction, TransactionRunner } from '../../transactions';
import { escapeLike } from '../like';

export type ProductPatch = Partial<
  Omit<InsertProduct, 'id' | 'tenantId' | 'slug' | 'createdAt' | 'minPrice' | 'maxPrice'>
>;

/**
 * PRD-12, INV-08, PRD-13: a shop's products not archived, the active ones, the active ones low or out of stock, and
 * the archived ones.
 */
export interface ProductStateCounts {
  total: number;
  active: number;
  low: number;
  out: number;
  archived: number;
}

export interface ProductListFilter {
  search?: string;
  /** A category id, or 'uncategorized' for products filed in none (PRD-03). */
  categoryId?: string;
  /** PRD-13: the archived ones instead of the rest. */
  archived?: boolean;
  /** PRD-12: the active ones, or the inactive ones; both when left out. */
  active?: boolean;
  /** INV-08: the ones in this stock state, a product's being its best variant's (CCH-08). */
  stockState?: SelectProduct['stockState'];
  /** CMB-01 (Slice 4.8c): one kind only; its counts follow, so a chip says what its list shows. */
  kind?: SelectProduct['kind'];
  /** INV-15 (Slice 4.8c): only these products; none at all when empty. */
  ids?: readonly string[];
  /**
   * The Stock page (Slice 11.9): products out of stock first, then those low or with a variant on sale low or out,
   * then the rest, each in the usual order.
   */
  attentionFirst?: boolean;
  offset: number;
  limit: number;
}

export interface ProductListRow {
  product: SelectProduct;
  variantCount: number;
  /** ATR-19: its live designs, for the seller app's row ("3টি ডিজাইন"). */
  designCount: number;
  /**
   * INV-01: what it can sell now, its live variants' available together (a shared stock's, held by its own variant,
   * INV-24); null for one that counts no stock, and for a combo, whose units are what its parts make (CMB-02).
   */
  available: string | null;
}

/** LIF-16: a product as the shop's export lists it. */
export interface ProductExportRow {
  id: string;
  name: string;
  slug: string;
  kind: ProductKind;
  active: boolean;
  basePrice: string;
  stockUnit: StockUnit;
}

/** LIF-16: a variant as the shop's export lists it. */
export interface ProductVariantExportRow {
  id: string;
  productId: string;
  sku: string | null;
  barcode: string | null;
  price: string | null;
  active: boolean;
  onHand: string | null;
}

// PRD-01 to PRD-05, PRD-15, LND-04, CCH-02: a shop's products, the categories they are filed in, their
// attributes, their link slugs and the catalogue version. Every method runs inside a transaction that carries
// the shop's tenant context, so row-level security applies.
export class ProductRepository {
  constructor(private readonly transactions: TransactionRunner) {}

  /**
   * Locks the shop's catalogue for the rest of the transaction, so two product creations count against the plan
   * limit one after the other (PRD-04) rather than both seeing room for one more.
   */
  async lockCatalogue(tx: Transaction, tenantId: string): Promise<void> {
    await this.transactions.setTenantContext(tx, tenantId);
    await tx.insert(catalogueState).values({ tenantId }).onConflictDoNothing();
    await tx.execute(
      sql`SELECT 1 FROM tenant.catalogue_state WHERE tenant_id = ${tenantId} FOR UPDATE`,
    );
  }

  /** CCH-02: one more catalogue version, in the transaction of the write that changed public output. */
  async bumpVersion(tx: Transaction, tenantId: string): Promise<number> {
    await this.transactions.setTenantContext(tx, tenantId);
    const rows = await tx
      .insert(catalogueState)
      .values({ tenantId, version: 1 })
      .onConflictDoUpdate({
        target: catalogueState.tenantId,
        set: { version: sql`${catalogueState.version} + 1` },
      })
      .returning({ version: catalogueState.version });
    return rows[0]?.version ?? 1;
  }

  async catalogueVersion(tx: Transaction, tenantId: string): Promise<number> {
    await this.transactions.setTenantContext(tx, tenantId);
    const rows = await tx
      .select({ version: catalogueState.version })
      .from(catalogueState)
      .where(eq(catalogueState.tenantId, tenantId));
    return rows[0]?.version ?? 1;
  }

  /** PRD-04: products that count against the plan limit. Archived ones do not. */
  /**
   * PRD-04, OVER-QUOTA-ORDERS-DESIGN OQ-P11 (the owner, 2026-12-21): the products the plan's limit counts -- every one the
   * shop holds, archived ones too; only deleting one for good frees its place.
   */
  async countHeldProducts(tx: Transaction, tenantId: string): Promise<number> {
    await this.transactions.setTenantContext(tx, tenantId);
    const rows = await tx
      .select({ total: count() })
      .from(products)
      .where(eq(products.tenantId, tenantId));
    return rows[0]?.total ?? 0;
  }

  /**
   * OQ-P8, OQ-P9: of these media, the product photos and videos kept past the plan's storage and not paid for yet --
   * their ids and their bytes past the limit together.
   */
  async storageDue(
    tx: Transaction,
    tenantId: string,
    mediaIds: readonly string[],
  ): Promise<{ ids: string[]; bytes: number }> {
    if (mediaIds.length === 0) return { ids: [], bytes: 0 };
    await this.transactions.setTenantContext(tx, tenantId);
    const rows = await tx
      .select({ id: media.id, bytes: media.storageDueBytes })
      .from(media)
      .where(
        and(
          eq(media.tenantId, tenantId),
          inArray(media.id, [...mediaIds]),
          isNotNull(media.storageDueBytes),
        ),
      );
    return {
      ids: rows.map((row) => row.id),
      bytes: rows.reduce((sum, row) => sum + (row.bytes ?? 0), 0),
    };
  }

  /** OQ-P8, OQ-P9: these media's storage past the plan is paid, with their product's save. */
  async markStoragePaid(
    tx: Transaction,
    tenantId: string,
    mediaIds: readonly string[],
  ): Promise<void> {
    if (mediaIds.length === 0) return;
    await this.transactions.setTenantContext(tx, tenantId);
    await tx
      .update(media)
      .set({ storageDueBytes: null })
      .where(and(eq(media.tenantId, tenantId), inArray(media.id, [...mediaIds])));
  }

  /**
   * PRD-12, INV-08: the shop's products not archived, how many are active, and how many active ones are low or out of
   * stock (a product's state is its best variant's, CCH-08) -- the counts Home shows -- and how many are archived.
   */
  async countByState(tx: Transaction, tenantId: string): Promise<ProductStateCounts> {
    await this.transactions.setTenantContext(tx, tenantId);
    return this.stateCounts(tx, eq(products.tenantId, tenantId));
  }

  /**
   * The counts by state of the products `where` picks, archived or not: Home's, and the Products page's segments
   * (PRD-12, PRD-13).
   */
  private async stateCounts(tx: Transaction, where: SQL | undefined): Promise<ProductStateCounts> {
    const live = sql`${products.deletedAt} IS NULL`;
    const rows = await tx
      .select({
        total: sql<number>`count(*) FILTER (WHERE ${live})::int`,
        active: sql<number>`count(*) FILTER (WHERE ${live} AND ${products.active})::int`,
        low: sql<number>`count(*) FILTER (WHERE ${live} AND ${products.active} AND ${products.stockState} = 'low')::int`,
        out: sql<number>`count(*) FILTER (WHERE ${live} AND ${products.active} AND ${products.stockState} = 'out')::int`,
        archived: sql<number>`count(*) FILTER (WHERE ${products.deletedAt} IS NOT NULL)::int`,
      })
      .from(products)
      .where(where);
    return rows[0] ?? { total: 0, active: 0, low: 0, out: 0, archived: 0 };
  }

  /** PRD-02, LND-04: every slug that is `base` or `base-<n>`, current or kept as a redirect. */
  async slugsLike(tx: Transaction, tenantId: string, base: string): Promise<string[]> {
    await this.transactions.setTenantContext(tx, tenantId);
    const pattern = `${escapeLike(base)}-%`;
    const result = await tx.execute<{ slug: string }>(sql`
      SELECT slug FROM tenant.products
      WHERE tenant_id = ${tenantId} AND (slug = ${base} OR slug LIKE ${pattern})
      UNION
      SELECT old_slug FROM tenant.product_slug_redirects
      WHERE tenant_id = ${tenantId} AND (old_slug = ${base} OR old_slug LIKE ${pattern})`);
    return result.rows.map((row) => row.slug);
  }

  /** Which product holds a slug, as its current link or a kept old one (LND-04). */
  async slugHolder(
    tx: Transaction,
    tenantId: string,
    slug: string,
  ): Promise<{ productId: string; current: boolean } | null> {
    await this.transactions.setTenantContext(tx, tenantId);
    const current = await tx
      .select({ productId: products.id })
      .from(products)
      .where(and(eq(products.tenantId, tenantId), eq(products.slug, slug)));
    if (current[0]) return { productId: current[0].productId, current: true };
    const kept = await tx
      .select({ productId: productSlugRedirects.productId })
      .from(productSlugRedirects)
      .where(
        and(eq(productSlugRedirects.tenantId, tenantId), eq(productSlugRedirects.oldSlug, slug)),
      );
    return kept[0] ? { productId: kept[0].productId, current: false } : null;
  }

  async insertProduct(
    tx: Transaction,
    values: InsertProduct & { tenantId: string },
  ): Promise<SelectProduct> {
    await this.transactions.setTenantContext(tx, values.tenantId);
    const rows = await tx.insert(products).values(values).returning();
    const row = rows[0];
    if (!row) throw new Error('insert returned no product row');
    return row;
  }

  async findProduct(
    tx: Transaction,
    tenantId: string,
    id: string,
    includeArchived: boolean,
  ): Promise<SelectProduct | null> {
    await this.transactions.setTenantContext(tx, tenantId);
    const rows = await tx
      .select()
      .from(products)
      .where(
        and(
          eq(products.tenantId, tenantId),
          eq(products.id, id),
          includeArchived ? undefined : isNull(products.deletedAt),
        ),
      );
    return rows[0] ?? null;
  }

  async updateProduct(
    tx: Transaction,
    tenantId: string,
    id: string,
    patch: ProductPatch & { slug?: string },
  ): Promise<SelectProduct | null> {
    await this.transactions.setTenantContext(tx, tenantId);
    const rows = await tx
      .update(products)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(eq(products.tenantId, tenantId), eq(products.id, id)))
      .returning();
    return rows[0] ?? null;
  }

  /** ATR-15: whether any order names the product; once one does, which attributes split it is fixed. */
  async hasOrders(tx: Transaction, tenantId: string, productId: string): Promise<boolean> {
    await this.transactions.setTenantContext(tx, tenantId);
    const rows = await tx
      .select({ id: orderLines.id })
      .from(orderLines)
      .where(and(eq(orderLines.tenantId, tenantId), eq(orderLines.productId, productId)))
      .limit(1);
    return rows.length > 0;
  }

  /** PRD-13: removes the product for good; its variants, attributes, filing and old slugs go with it. */
  async deleteProduct(tx: Transaction, tenantId: string, id: string): Promise<void> {
    await this.transactions.setTenantContext(tx, tenantId);
    await tx.delete(products).where(and(eq(products.tenantId, tenantId), eq(products.id, id)));
  }

  /**
   * PRD-12, PRD-13: the dashboard's list, newest first within the shop's own order, archived ones left out unless they
   * are asked for; with the counts by state of every product the search and category pick, whatever `archived`,
   * `active` and `stockState` narrow the rows to.
   */
  async listProducts(
    tx: Transaction,
    tenantId: string,
    filter: ProductListFilter,
  ): Promise<{ rows: ProductListRow[]; total: number; counts: ProductStateCounts }> {
    await this.transactions.setTenantContext(tx, tenantId);
    const conditions: (SQL | undefined)[] = [eq(products.tenantId, tenantId)];
    if (filter.search) {
      conditions.push(sql`${products.name} ILIKE ${`%${escapeLike(filter.search)}%`}`);
    }
    const filed = tx
      .select({ one: sql`1` })
      .from(productCategories)
      .where(
        and(
          eq(productCategories.tenantId, products.tenantId),
          eq(productCategories.productId, products.id),
          filter.categoryId && filter.categoryId !== 'uncategorized'
            ? eq(productCategories.categoryId, filter.categoryId)
            : undefined,
        ),
      );
    if (filter.categoryId === 'uncategorized') conditions.push(notExists(filed));
    else if (filter.categoryId) conditions.push(exists(filed));
    if (filter.kind) conditions.push(eq(products.kind, filter.kind));
    const counted = and(...conditions);
    if (filter.ids) {
      conditions.push(filter.ids.length > 0 ? inArray(products.id, [...filter.ids]) : sql`false`);
    }
    conditions.push(filter.archived ? isNotNull(products.deletedAt) : isNull(products.deletedAt));
    if (filter.active !== undefined) conditions.push(eq(products.active, filter.active));
    if (filter.stockState) conditions.push(eq(products.stockState, filter.stockState));
    const where = and(...conditions);

    const counts = await this.stateCounts(tx, counted);
    const totals = await tx.select({ total: count() }).from(products).where(where);
    const usual = [asc(products.sortOrder), desc(products.createdAt), asc(products.id)];
    // A size sold out while another keeps the product in stock still wants seeing to (CCH-08 keeps each variant's).
    const wanting = tx
      .select({ one: sql`1` })
      .from(productVariants)
      .where(
        and(
          eq(productVariants.tenantId, products.tenantId),
          eq(productVariants.productId, products.id),
          isNull(productVariants.deletedAt),
          eq(productVariants.active, true),
          eq(productVariants.isStockHolder, false),
          inArray(productVariants.stockState, [StockState.Low, StockState.Out]),
        ),
      );
    const rows = await tx
      .select()
      .from(products)
      .where(where)
      .orderBy(
        ...(filter.attentionFirst
          ? [
              sql`CASE WHEN ${products.stockState} = 'out' THEN 0 WHEN ${products.stockState} = 'low' OR (${products.stockTracking} = 'tracked' AND ${exists(wanting)}) THEN 1 ELSE 2 END`,
              ...usual,
            ]
          : usual),
      )
      .limit(filter.limit)
      .offset(filter.offset);
    const variantCounts =
      rows.length === 0
        ? []
        : await tx
            .select({ productId: productVariants.productId, total: count() })
            .from(productVariants)
            .where(
              and(
                eq(productVariants.tenantId, tenantId),
                inArray(
                  productVariants.productId,
                  rows.map((row) => row.id),
                ),
                isNull(productVariants.deletedAt),
                eq(productVariants.isStockHolder, false),
              ),
            )
            .groupBy(productVariants.productId);
    const variantsOf = new Map(variantCounts.map((row) => [row.productId, row.total]));
    const ids = rows.map((row) => row.id);
    const designCounts =
      ids.length === 0
        ? []
        : await tx
            .select({ productId: attributeOptions.productId, total: count() })
            .from(attributeOptions)
            .where(
              and(
                eq(attributeOptions.tenantId, tenantId),
                inArray(attributeOptions.productId, ids),
                isNull(attributeOptions.retiredAt),
              ),
            )
            .groupBy(attributeOptions.productId);
    const designsOf = new Map(designCounts.map((row) => [row.productId, row.total]));
    // INV-01, INV-24: what each tracked product can sell, where it keeps its stock: its variants, or a shared stock's.
    const tracked = rows.filter(
      (row) => row.stockTracking === StockTracking.Tracked && row.kind === ProductKind.Standard,
    );
    const availability =
      tracked.length === 0
        ? []
        : await tx
            .select({
              productId: productVariants.productId,
              holder: productVariants.isStockHolder,
              available: sql<string>`COALESCE(SUM(${stockLevels.available}), 0)::text`,
            })
            .from(productVariants)
            .leftJoin(
              stockLevels,
              and(
                eq(stockLevels.tenantId, productVariants.tenantId),
                eq(stockLevels.variantId, productVariants.id),
              ),
            )
            .where(
              and(
                eq(productVariants.tenantId, tenantId),
                inArray(
                  productVariants.productId,
                  tracked.map((row) => row.id),
                ),
                isNull(productVariants.deletedAt),
              ),
            )
            .groupBy(productVariants.productId, productVariants.isStockHolder);
    const availableOf = (product: SelectProduct): string | null => {
      if (!tracked.includes(product)) return null;
      const found = availability.find(
        (row) => row.productId === product.id && row.holder === product.sharedStock,
      );
      return Number(found?.available ?? 0).toFixed(3);
    };
    return {
      rows: rows.map((product) => ({
        product,
        variantCount: variantsOf.get(product.id) ?? 0,
        designCount: designsOf.get(product.id) ?? 0,
        available: availableOf(product),
      })),
      total: totals[0]?.total ?? 0,
      counts,
    };
  }

  /** PRD-15: the categories each product is filed under. */
  async listCategoryLinks(
    tx: Transaction,
    tenantId: string,
    productIds: string[],
  ): Promise<{ productId: string; categoryId: string }[]> {
    await this.transactions.setTenantContext(tx, tenantId);
    if (productIds.length === 0) return [];
    return tx
      .select({ productId: productCategories.productId, categoryId: productCategories.categoryId })
      .from(productCategories)
      .where(
        and(
          eq(productCategories.tenantId, tenantId),
          inArray(productCategories.productId, productIds),
        ),
      );
  }

  /** DLV-07: the zones each product may be delivered to; a product with none goes wherever the shop delivers. */
  /** LIF-16: a page of the shop's products for its export, by id; one deleted for good is no longer the shop's. */
  async listForExport(
    tx: Transaction,
    tenantId: string,
    afterId: string | null,
    limit: number,
  ): Promise<ProductExportRow[]> {
    await this.transactions.setTenantContext(tx, tenantId);
    return tx
      .select({
        id: products.id,
        name: products.name,
        slug: products.slug,
        kind: products.kind,
        active: products.active,
        basePrice: products.basePrice,
        stockUnit: products.stockUnit,
      })
      .from(products)
      .where(
        and(
          eq(products.tenantId, tenantId),
          isNull(products.deletedAt),
          afterId === null ? undefined : gt(products.id, afterId),
        ),
      )
      .orderBy(asc(products.id))
      .limit(limit);
  }

  /** LIF-16: those products' variants, each with what it holds; a shared stock's hidden holder is not one. */
  async listVariantsForExport(
    tx: Transaction,
    tenantId: string,
    productIds: string[],
  ): Promise<ProductVariantExportRow[]> {
    if (productIds.length === 0) return [];
    await this.transactions.setTenantContext(tx, tenantId);
    return tx
      .select({
        id: productVariants.id,
        productId: productVariants.productId,
        sku: productVariants.sku,
        barcode: productVariants.barcode,
        price: productVariants.price,
        active: productVariants.active,
        onHand: stockLevels.onHand,
      })
      .from(productVariants)
      .leftJoin(
        stockLevels,
        and(
          eq(stockLevels.tenantId, productVariants.tenantId),
          eq(stockLevels.variantId, productVariants.id),
        ),
      )
      .where(
        and(
          eq(productVariants.tenantId, tenantId),
          inArray(productVariants.productId, productIds),
          isNull(productVariants.deletedAt),
          eq(productVariants.isStockHolder, false),
        ),
      )
      .orderBy(asc(productVariants.productId), asc(productVariants.id));
  }

  async listDeliveryZoneIds(
    tx: Transaction,
    tenantId: string,
    productId: string,
  ): Promise<string[]> {
    await this.transactions.setTenantContext(tx, tenantId);
    const rows = await tx
      .select({ zoneId: productDeliveryZones.zoneId })
      .from(productDeliveryZones)
      .where(
        and(
          eq(productDeliveryZones.tenantId, tenantId),
          eq(productDeliveryZones.productId, productId),
        ),
      );
    return rows.map((row) => row.zoneId);
  }

  /** DLV-07: replaces the product's zone limit. A zone of another shop is refused by the foreign key. */
  async replaceDeliveryZones(
    tx: Transaction,
    tenantId: string,
    productId: string,
    zoneIds: string[],
  ): Promise<void> {
    await this.transactions.setTenantContext(tx, tenantId);
    await tx
      .delete(productDeliveryZones)
      .where(
        and(
          eq(productDeliveryZones.tenantId, tenantId),
          eq(productDeliveryZones.productId, productId),
        ),
      );
    if (zoneIds.length === 0) return;
    await tx
      .insert(productDeliveryZones)
      .values(zoneIds.map((zoneId) => ({ tenantId, productId, zoneId })));
  }

  async replaceCategoryLinks(
    tx: Transaction,
    tenantId: string,
    productId: string,
    categoryIds: string[],
  ): Promise<void> {
    await this.transactions.setTenantContext(tx, tenantId);
    await tx
      .delete(productCategories)
      .where(
        and(eq(productCategories.tenantId, tenantId), eq(productCategories.productId, productId)),
      );
    if (categoryIds.length === 0) return;
    await tx
      .insert(productCategories)
      .values(categoryIds.map((categoryId) => ({ tenantId, productId, categoryId })));
  }

  /** ATL-02: the attributes several products use, each product's in its own order (the Stock page, Slice 11.9). */
  async listProductAttributesOf(
    tx: Transaction,
    tenantId: string,
    productIds: string[],
  ): Promise<SelectProductAttribute[]> {
    await this.transactions.setTenantContext(tx, tenantId);
    if (productIds.length === 0) return [];
    return tx
      .select()
      .from(productAttributes)
      .where(
        and(
          eq(productAttributes.tenantId, tenantId),
          inArray(productAttributes.productId, productIds),
        ),
      )
      .orderBy(asc(productAttributes.productId), asc(productAttributes.sortOrder));
  }

  /** ATL-02: the attributes a product uses, with each one's role, in order. */
  async listProductAttributes(
    tx: Transaction,
    tenantId: string,
    productId: string,
  ): Promise<SelectProductAttribute[]> {
    await this.transactions.setTenantContext(tx, tenantId);
    return tx
      .select()
      .from(productAttributes)
      .where(
        and(eq(productAttributes.tenantId, tenantId), eq(productAttributes.productId, productId)),
      )
      .orderBy(asc(productAttributes.sortOrder));
  }

  async listAttributeValues(
    tx: Transaction,
    tenantId: string,
    productId: string,
  ): Promise<SelectProductAttributeValue[]> {
    await this.transactions.setTenantContext(tx, tenantId);
    return tx
      .select()
      .from(productAttributeValues)
      .where(
        and(
          eq(productAttributeValues.tenantId, tenantId),
          eq(productAttributeValues.productId, productId),
        ),
      );
  }

  async insertProductAttributes(
    tx: Transaction,
    rows: (typeof productAttributes.$inferInsert & { tenantId: string })[],
  ): Promise<void> {
    const first = rows[0];
    if (!first) return;
    await this.transactions.setTenantContext(tx, first.tenantId);
    await tx.insert(productAttributes).values(rows);
  }

  async setAttributeOrder(
    tx: Transaction,
    tenantId: string,
    productId: string,
    attributeId: string,
    sortOrder: number,
  ): Promise<void> {
    await this.transactions.setTenantContext(tx, tenantId);
    await tx
      .update(productAttributes)
      .set({ sortOrder })
      .where(
        and(
          eq(productAttributes.tenantId, tenantId),
          eq(productAttributes.productId, productId),
          eq(productAttributes.attributeId, attributeId),
        ),
      );
  }

  /** Removes attributes from a product; their informational values go with them. */
  async deleteProductAttributes(
    tx: Transaction,
    tenantId: string,
    productId: string,
    attributeIds: string[],
  ): Promise<void> {
    await this.transactions.setTenantContext(tx, tenantId);
    if (attributeIds.length === 0) return;
    await tx
      .delete(productAttributes)
      .where(
        and(
          eq(productAttributes.tenantId, tenantId),
          eq(productAttributes.productId, productId),
          inArray(productAttributes.attributeId, attributeIds),
        ),
      );
  }

  async insertAttributeValues(
    tx: Transaction,
    rows: (typeof productAttributeValues.$inferInsert & { tenantId: string })[],
  ): Promise<void> {
    const first = rows[0];
    if (!first) return;
    await this.transactions.setTenantContext(tx, first.tenantId);
    await tx.insert(productAttributeValues).values(rows);
  }

  /** LND-04: keeps an old slug pointing at its product after a deliberate change. */
  async insertRedirect(
    tx: Transaction,
    tenantId: string,
    oldSlug: string,
    productId: string,
  ): Promise<void> {
    await this.transactions.setTenantContext(tx, tenantId);
    await tx.insert(productSlugRedirects).values({ tenantId, oldSlug, productId });
  }

  /** A product taking one of its own old slugs back no longer needs it kept as a redirect. */
  async deleteRedirect(tx: Transaction, tenantId: string, oldSlug: string): Promise<void> {
    await this.transactions.setTenantContext(tx, tenantId);
    await tx
      .delete(productSlugRedirects)
      .where(
        and(eq(productSlugRedirects.tenantId, tenantId), eq(productSlugRedirects.oldSlug, oldSlug)),
      );
  }

  async listRedirects(tx: Transaction, tenantId: string, productId: string): Promise<string[]> {
    await this.transactions.setTenantContext(tx, tenantId);
    const rows = await tx
      .select({ oldSlug: productSlugRedirects.oldSlug })
      .from(productSlugRedirects)
      .where(
        and(
          eq(productSlugRedirects.tenantId, tenantId),
          eq(productSlugRedirects.productId, productId),
        ),
      )
      .orderBy(asc(productSlugRedirects.createdAt));
    return rows.map((row) => row.oldSlug);
  }

  /**
   * CCH-11: the product's lowest and highest price over its live, active variants (a variant without a price of
   * its own sells at the product's). SB-10, SB-21: with them, the regular price struck through beside the lowest
   * price (the lowest of those its variants at that price are on sale from; null when none is on sale), and the
   * biggest saving of any variant in whole percent rounded down (`discountPercent`; 0 for none). A variant is on sale
   * when that saving is at least 1%; one without a regular price of its own takes the product's. Answers whether the
   * product went on sale or came off it (the storefront's অফার link shows only while something is on sale).
   */
  async refreshPriceRange(tx: Transaction, tenantId: string, productId: string): Promise<boolean> {
    await this.transactions.setTenantContext(tx, tenantId);
    const result = await tx.execute<{ flipped: boolean }>(sql`
      WITH priced AS (
        SELECT coalesce(v.price, pp.base_price) AS price,
          coalesce(v.regular_price, pp.regular_price) AS regular
        FROM tenant.products pp
        LEFT JOIN tenant.product_variants v
          ON v.tenant_id = pp.tenant_id AND v.product_id = pp.id AND v.deleted_at IS NULL AND v.active
            AND NOT v.is_stock_holder
        WHERE pp.tenant_id = ${tenantId} AND pp.id = ${productId}
      ), e AS (
        SELECT price, regular,
          CASE WHEN regular > price THEN floor((regular - price) * 100 / regular) ELSE 0 END AS discount
        FROM priced
      ), r AS (
        SELECT min(price) AS low, max(price) AS high, coalesce(max(discount), 0) AS discount FROM e
      ), was AS (
        SELECT best_discount FROM tenant.products WHERE tenant_id = ${tenantId} AND id = ${productId}
      )
      UPDATE tenant.products p SET
        min_price = r.low, max_price = r.high,
        min_regular_price = (SELECT min(e.regular) FROM e WHERE e.price = r.low AND e.discount >= 1),
        best_discount = r.discount
      FROM r, was
      WHERE p.tenant_id = ${tenantId} AND p.id = ${productId}
      RETURNING (was.best_discount > 0) <> (p.best_discount > 0) AS flipped`);
    return result.rows[0]?.flipped === true;
  }
}
