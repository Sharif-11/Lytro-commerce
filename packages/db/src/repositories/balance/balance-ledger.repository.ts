import { and, count, desc, eq, gte, inArray, lt, lte, sql } from 'drizzle-orm';
import { CreditPot, type LedgerEntryType } from '@lytronix/validators';
import { balanceLedger, type InsertBalanceLedger, type SelectBalanceLedger } from '../../schema';
import type { Transaction, TransactionRunner } from '../../transactions';

export interface LedgerFilters {
  types?: LedgerEntryType[];
  dateFrom?: Date;
  dateTo?: Date;
}

// The last row the caller saw, for keyset pagination (never OFFSET).
export interface LedgerCursor {
  id: number;
}

// BAL-02: the only writer of tenant.balance_ledger. Insert-only for every role (triggers reusing
// tenant.reject_mutation()); the insert trigger moves the tenant's balance and fills balance_after, so an insert is
// the whole balance change and this repository never updates or deletes a row it inserted.
export class BalanceLedgerRepository {
  constructor(private readonly transactions: TransactionRunner) {}

  async insert(tx: Transaction, values: InsertBalanceLedger): Promise<SelectBalanceLedger> {
    await this.transactions.setTenantContext(tx, values.tenantId);
    const [row] = await tx.insert(balanceLedger).values(values).returning();
    if (!row) throw new Error('insert returned no ledger row');
    return row;
  }

  /**
   * PREPAID-PLAN §5.1: a charge's parts, one per pot it drew on -- the entry itself and, when it was split, the entry naming
   * it as `splitOf` -- so a reversal gives each part back to the pot it came from.
   */
  async partsOf(
    tx: Transaction,
    tenantId: string,
    entryId: number,
  ): Promise<{ id: number; pot: SelectBalanceLedger['pot']; amount: string }[]> {
    await this.transactions.setTenantContext(tx, tenantId);
    return tx
      .select({ id: balanceLedger.id, pot: balanceLedger.pot, amount: balanceLedger.amount })
      .from(balanceLedger)
      .where(
        and(
          eq(balanceLedger.tenantId, tenantId),
          sql`(${balanceLedger.id} = ${entryId} OR ${balanceLedger.reference}->>'splitOf' = ${String(entryId)})`,
        ),
      );
  }

  /**
   * OVER-QUOTA-ORDERS-DESIGN RF-5: the entries a plan payment's fee wrote -- its lines, and the credits its payment
   * bought -- whole charges only (a split's second part is reversed with its first), for a rejection to give back.
   */
  async ofPlanPayment(
    tx: Transaction,
    tenantId: string,
    planPaymentId: string,
  ): Promise<{ id: number; type: SelectBalanceLedger['type']; amount: string }[]> {
    await this.transactions.setTenantContext(tx, tenantId);
    return tx
      .select({ id: balanceLedger.id, type: balanceLedger.type, amount: balanceLedger.amount })
      .from(balanceLedger)
      .where(
        and(
          eq(balanceLedger.tenantId, tenantId),
          sql`${balanceLedger.reference}->>'planPaymentId' = ${planPaymentId}`,
          sql`${balanceLedger.reference}->>'splitOf' IS NULL`,
        ),
      );
  }

  /** PREPAID-PLAN §5.1: whether the shop's prepaid credits were cancelled after this entry, so its prepaid part is gone. */
  async prepaidCancelledAfter(
    tx: Transaction,
    tenantId: string,
    entryId: number,
  ): Promise<boolean> {
    await this.transactions.setTenantContext(tx, tenantId);
    const rows = await tx
      .select({ id: balanceLedger.id })
      .from(balanceLedger)
      .where(
        and(
          eq(balanceLedger.tenantId, tenantId),
          eq(balanceLedger.pot, CreditPot.Prepaid),
          sql`${balanceLedger.id} > ${entryId}`,
          sql`${balanceLedger.reference}->>'kind' = 'prepaid_cancelled'`,
        ),
      )
      .limit(1);
    return rows.length > 0;
  }

  /** What the shop's entries of these types came to since `since`, as a signed amount (a charge is negative). */
  /** How many of the shop's entries of these types there were since `since`, and what they came to, signed. */
  async tallySince(
    tx: Transaction,
    tenantId: string,
    types: LedgerEntryType[],
    since: Date,
  ): Promise<{ count: number; amount: string }> {
    await this.transactions.setTenantContext(tx, tenantId);
    const [row] = await tx
      .select({
        count: count(),
        amount: sql<string>`coalesce(sum(${balanceLedger.amount}), 0)::numeric(14, 2)::text`,
      })
      .from(balanceLedger)
      .where(
        and(
          eq(balanceLedger.tenantId, tenantId),
          inArray(balanceLedger.type, types),
          gte(balanceLedger.createdAt, since),
        ),
      );
    return { count: row?.count ?? 0, amount: row?.amount ?? '0.00' };
  }

  async sumSince(
    tx: Transaction,
    tenantId: string,
    types: LedgerEntryType[],
    since: Date,
  ): Promise<string> {
    await this.transactions.setTenantContext(tx, tenantId);
    const [row] = await tx
      .select({
        total: sql<string>`coalesce(sum(${balanceLedger.amount}), 0)::numeric(14, 2)::text`,
      })
      .from(balanceLedger)
      .where(
        and(
          eq(balanceLedger.tenantId, tenantId),
          inArray(balanceLedger.type, types),
          gte(balanceLedger.createdAt, since),
        ),
      );
    return row?.total ?? '0.00';
  }

  /**
   * D8-9, D8-40 (Phase 8 Slice 8.4): the shop's entries between the two times by type: what it was charged (in taka,
   * as a positive amount) and what entries gave back.
   */
  async totalsBetween(
    tx: Transaction,
    tenantId: string,
    from: Date,
    to: Date,
  ): Promise<{ type: LedgerEntryType; charged: string; returned: string }[]> {
    await this.transactions.setTenantContext(tx, tenantId);
    return tx
      .select({
        type: balanceLedger.type,
        charged: sql<string>`coalesce(-sum(${balanceLedger.amount}) filter (where ${balanceLedger.amount} < 0), 0)::numeric(14, 2)::text`,
        returned: sql<string>`coalesce(sum(${balanceLedger.amount}) filter (where ${balanceLedger.amount} > 0), 0)::numeric(14, 2)::text`,
      })
      .from(balanceLedger)
      .where(
        and(
          eq(balanceLedger.tenantId, tenantId),
          gte(balanceLedger.createdAt, from),
          lt(balanceLedger.createdAt, to),
        ),
      )
      .groupBy(balanceLedger.type);
  }

  /** Newest first, keyset-paginated on id (BAL-14's statement). */
  async list(
    tx: Transaction,
    tenantId: string,
    filters: LedgerFilters,
    cursor: LedgerCursor | null,
    limit: number,
  ): Promise<SelectBalanceLedger[]> {
    await this.transactions.setTenantContext(tx, tenantId);
    const conditions = [eq(balanceLedger.tenantId, tenantId)];
    if (filters.types?.length) conditions.push(inArray(balanceLedger.type, filters.types));
    if (filters.dateFrom) conditions.push(gte(balanceLedger.createdAt, filters.dateFrom));
    if (filters.dateTo) conditions.push(lte(balanceLedger.createdAt, filters.dateTo));
    if (cursor) conditions.push(lt(balanceLedger.id, cursor.id));
    return tx
      .select()
      .from(balanceLedger)
      .where(and(...conditions))
      .orderBy(desc(balanceLedger.id))
      .limit(limit);
  }
}
