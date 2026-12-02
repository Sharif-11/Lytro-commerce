import { sql } from 'drizzle-orm';
import type { Executor } from '../../transactions';

// MORE-ORDERS-PLAN (the owner, 2026-12-01): whether a shop is "ready" for Lytro's own `ShopReady` ad event.
export class ShopReadinessRepository {
  /**
   * True when the shop has a product a shopper can order -- active, not deleted, with a photo and a variant priced
   * above nothing -- and is not a shop Lytro made for its seller (OPERATOR-CREATED-SHOPS-PLAN), whose products the
   * operator added. Read in the caller's transaction, so a product saved there counts.
   */
  async readyWithin(db: Executor, tenantId: string): Promise<boolean> {
    const result = await db.execute<{ ready: boolean }>(sql`
      SELECT (
        NOT EXISTS (SELECT 1 FROM control.operator_created_shops o WHERE o.tenant_id = ${tenantId})
        AND EXISTS (
          SELECT 1 FROM tenant.products p
          WHERE p.tenant_id = ${tenantId} AND p.active AND p.deleted_at IS NULL
            AND EXISTS (
              SELECT 1 FROM tenant.product_images i
              WHERE i.tenant_id = p.tenant_id AND i.product_id = p.id
            )
            AND EXISTS (
              SELECT 1 FROM tenant.product_variants v
              WHERE v.tenant_id = p.tenant_id AND v.product_id = p.id AND v.active AND v.deleted_at IS NULL
                AND COALESCE(v.price, p.base_price) > 0
            )
        )
      ) AS ready
    `);
    return result.rows[0]?.ready === true;
  }
}
