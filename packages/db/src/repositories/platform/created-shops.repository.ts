import { and, count, desc, eq, gt, isNull, sql } from 'drizzle-orm';
import type { Executor, Transaction, TransactionRunner } from '../../transactions';
import {
  categories,
  operatorAccounts,
  operatorCreatedShops,
  plans,
  products,
  setupLinks,
  subscriberIdentities,
  tenants,
  type InsertOperatorCreatedShop,
  type SelectOperatorCreatedShop,
} from '../../schema';

/** One shop Lytro created, as the console's list and shop page read it (CS-11). */
export interface CreatedShopRow {
  tenantId: string;
  shopName: string;
  slug: string;
  state: string;
  phone: string | null;
  /** Batch 4 (plan §5): a code has reached the owner's phone; a seller who signs in with the temporary password hasn't. */
  phoneVerified: boolean;
  planName: string;
  planDays: number;
  createdAt: Date;
  createdBy: string;
  createdByEmail: string | null;
  ordersPaused: boolean;
  hiddenFromSearch: boolean;
  sellerSignedInAt: Date | null;
  handedOverAt: Date | null;
  linkOpens: number;
}

/** CS-3: what a spent setup link names. */
export interface SpentSetupLink {
  tenantId: string;
  operatorId: string;
}

// OPERATOR-CREATED-SHOPS-PLAN (CS-1 to CS-12): the shops Lytro made for a seller, and the one-time links that open
// setup mode in them. Control-schema rows, read before any shop context is set.
export class CreatedShopRepository {
  constructor(private readonly transactions: TransactionRunner) {}

  async insert(db: Executor, values: InsertOperatorCreatedShop): Promise<void> {
    await db.insert(operatorCreatedShops).values(values);
  }

  async find(db: Executor, tenantId: string): Promise<SelectOperatorCreatedShop | null> {
    const [row] = await db
      .select()
      .from(operatorCreatedShops)
      .where(eq(operatorCreatedShops.tenantId, tenantId))
      .limit(1);
    return row ?? null;
  }

  /** CS-11: every shop Lytro created and has not deleted, newest first, with the owner's phone. */
  async list(db: Executor): Promise<CreatedShopRow[]> {
    return this.rows(db, isNull(tenants.deletedAt));
  }

  /** CS-11: one shop Lytro created, for its console page; null for a shop that signed up by itself. */
  async view(db: Executor, tenantId: string): Promise<CreatedShopRow | null> {
    const [row] = await this.rows(db, eq(operatorCreatedShops.tenantId, tenantId));
    return row ?? null;
  }

  /** CS-11: how many products a shop holds, for the list. */
  async productCount(tx: Transaction, tenantId: string): Promise<number> {
    await this.transactions.setTenantContext(tx, tenantId);
    const [row] = await tx
      .select({ n: count() })
      .from(products)
      .where(and(eq(products.tenantId, tenantId), isNull(products.deletedAt)));
    return row?.n ?? 0;
  }

  /** CS-8: how many categories a shop holds, for the seller's welcome. */
  async categoryCount(tx: Transaction, tenantId: string): Promise<number> {
    await this.transactions.setTenantContext(tx, tenantId);
    const [row] = await tx
      .select({ n: count() })
      .from(categories)
      .where(eq(categories.tenantId, tenantId));
    return row?.n ?? 0;
  }

  /**
   * CS-6, CS-9, CS-10: the seller's first sign-in, once: stamps it and lifts both safeguards. True only for the sign-in
   * that did it, so the caller starts the plan's period and ends setup mode exactly once.
   */
  async markSellerSignedIn(tx: Transaction, tenantId: string, at: Date): Promise<boolean> {
    const rows = await tx
      .update(operatorCreatedShops)
      .set({ sellerSignedInAt: at, ordersPaused: false, hiddenFromSearch: false })
      .where(
        and(
          eq(operatorCreatedShops.tenantId, tenantId),
          isNull(operatorCreatedShops.sellerSignedInAt),
        ),
      )
      .returning({ tenantId: operatorCreatedShops.tenantId });
    return rows.length > 0;
  }

  /** CS-7: a temporary password was made at hand-over. */
  async markHandedOver(tx: Transaction, tenantId: string, at: Date): Promise<void> {
    await tx
      .update(operatorCreatedShops)
      .set({ handedOverAt: at })
      .where(eq(operatorCreatedShops.tenantId, tenantId));
  }

  /**
   * CS-9, CS-10, CS-11: what the shop's public pages read: both safeguards and whether opens are counted, all off once
   * the seller first signed in, and for a shop that signed up by itself.
   */
  async publicFlags(
    db: Executor,
    tenantId: string,
  ): Promise<{ ordersPaused: boolean; hiddenFromSearch: boolean; countsOpens: boolean }> {
    const [row] = await db
      .select({
        ordersPaused: operatorCreatedShops.ordersPaused,
        hiddenFromSearch: operatorCreatedShops.hiddenFromSearch,
        sellerSignedInAt: operatorCreatedShops.sellerSignedInAt,
      })
      .from(operatorCreatedShops)
      .where(eq(operatorCreatedShops.tenantId, tenantId))
      .limit(1);
    if (!row || row.sellerSignedInAt !== null) {
      return { ordersPaused: false, hiddenFromSearch: false, countsOpens: false };
    }
    return {
      ordersPaused: row.ordersPaused,
      hiddenFromSearch: row.hiddenFromSearch,
      countsOpens: true,
    };
  }

  /** CS-11: the storefront was opened once more before the seller's first sign-in. */
  async countOpen(db: Executor, tenantId: string): Promise<void> {
    await db
      .update(operatorCreatedShops)
      .set({ linkOpens: sql`${operatorCreatedShops.linkOpens} + 1` })
      .where(
        and(
          eq(operatorCreatedShops.tenantId, tenantId),
          isNull(operatorCreatedShops.sellerSignedInAt),
        ),
      );
  }

  /** CS-13: the shop's owner account, its phone identity (null while the shop has no phone) and that phone. */
  async ownerPhoneOf(
    db: Executor,
    tenantId: string,
  ): Promise<{ subscriberId: string; identityId: string | null; phone: string | null } | null> {
    const [row] = await db
      .select({
        subscriberId: tenants.subscriberId,
        identityId: tenants.ownerIdentityId,
        phone: subscriberIdentities.value,
      })
      .from(tenants)
      .leftJoin(subscriberIdentities, eq(subscriberIdentities.id, tenants.ownerIdentityId))
      .where(eq(tenants.id, tenantId))
      .limit(1);
    return row ?? null;
  }

  /** CS-13: the phone identity a shop made without one now signs in with. */
  async setOwnerIdentity(tx: Transaction, tenantId: string, identityId: string): Promise<void> {
    await tx.update(tenants).set({ ownerIdentityId: identityId }).where(eq(tenants.id, tenantId));
  }

  /** CS-13: "বদলান" before the seller's first sign-in -- the number changes and stays unproven until a code sign-in. */
  async replacePhone(tx: Transaction, identityId: string, phone: string): Promise<void> {
    await tx
      .update(subscriberIdentities)
      .set({ value: phone, verifiedAt: null })
      .where(eq(subscriberIdentities.id, identityId));
  }

  /** CS-3: the shop's owner account and its address. */
  async ownerOf(
    db: Executor,
    tenantId: string,
  ): Promise<{ subscriberId: string; slug: string; shopName: string } | null> {
    const [row] = await db
      .select({
        subscriberId: tenants.subscriberId,
        slug: tenants.slug,
        shopName: tenants.shopName,
      })
      .from(tenants)
      .where(eq(tenants.id, tenantId))
      .limit(1);
    return row ?? null;
  }

  async insertLink(
    db: Executor,
    values: { tokenHash: string; tenantId: string; operatorId: string; expiresAt: Date },
  ): Promise<void> {
    await db.insert(setupLinks).values(values);
  }

  /** CS-3: spends a link that is unused and still good, once; null for any other. */
  async spendLink(tx: Transaction, tokenHash: string, at: Date): Promise<SpentSetupLink | null> {
    const [row] = await tx
      .update(setupLinks)
      .set({ usedAt: at })
      .where(
        and(
          eq(setupLinks.tokenHash, tokenHash),
          isNull(setupLinks.usedAt),
          gt(setupLinks.expiresAt, at),
        ),
      )
      .returning({ tenantId: setupLinks.tenantId, operatorId: setupLinks.operatorId });
    return row ?? null;
  }

  private rows(db: Executor, where: ReturnType<typeof eq>): Promise<CreatedShopRow[]> {
    return db
      .select({
        tenantId: operatorCreatedShops.tenantId,
        shopName: tenants.shopName,
        slug: tenants.slug,
        state: sql<string>`${tenants.state}::text`,
        phone: sql<string | null>`(
          select ${subscriberIdentities.value} from ${subscriberIdentities}
          where ${subscriberIdentities.subscriberId} = ${tenants.subscriberId}
            and ${subscriberIdentities.kind} = 'phone'
          limit 1
        )`,
        phoneVerified: sql<boolean>`exists (
          select 1 from ${subscriberIdentities}
          where ${subscriberIdentities.subscriberId} = ${tenants.subscriberId}
            and ${subscriberIdentities.kind} = 'phone'
            and ${subscriberIdentities.verifiedAt} is not null
        )`,
        planName: plans.name,
        planDays: operatorCreatedShops.planDays,
        createdAt: operatorCreatedShops.createdAt,
        createdBy: operatorCreatedShops.createdBy,
        createdByEmail: operatorAccounts.email,
        ordersPaused: operatorCreatedShops.ordersPaused,
        hiddenFromSearch: operatorCreatedShops.hiddenFromSearch,
        sellerSignedInAt: operatorCreatedShops.sellerSignedInAt,
        handedOverAt: operatorCreatedShops.handedOverAt,
        linkOpens: operatorCreatedShops.linkOpens,
      })
      .from(operatorCreatedShops)
      .innerJoin(tenants, eq(tenants.id, operatorCreatedShops.tenantId))
      .innerJoin(plans, eq(plans.id, operatorCreatedShops.planId))
      .leftJoin(operatorAccounts, eq(operatorAccounts.id, operatorCreatedShops.createdBy))
      .where(where)
      .orderBy(desc(operatorCreatedShops.createdAt));
  }
}
