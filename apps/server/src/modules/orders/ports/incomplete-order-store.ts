import type { IncompleteDraft, IncompleteOrderRow, Transaction } from '@lytronix/db';

/** MORE-ORDERS-PLAN MO-4: where a shop's incomplete orders are kept, each in the shop's own row-level security. */
export interface IncompleteOrderStore {
  /** Runs the work in one of the shop's transactions. */
  run<T>(tenantId: string, work: (tx: Transaction) => Promise<T>): Promise<T>;
  keep(tx: Transaction, draft: IncompleteDraft): Promise<void>;
  visitKept(tx: Transaction, tenantId: string, visitKey: string): Promise<boolean>;
  countForPhoneSince(
    tx: Transaction,
    tenantId: string,
    phone: string,
    since: Date,
  ): Promise<number>;
  forgetVisit(tx: Transaction, tenantId: string, visitKey: string): Promise<void>;
  settle(
    tx: Transaction,
    tenantId: string,
    phone: string,
    from: { id: string; orderId: string } | null,
  ): Promise<void>;
  listVisible(
    tx: Transaction,
    tenantId: string,
    window: { quietSince: Date; keptSince: Date },
  ): Promise<IncompleteOrderRow[]>;
  find(tx: Transaction, tenantId: string, id: string): Promise<IncompleteOrderRow | null>;
  dismiss(tx: Transaction, tenantId: string, id: string): Promise<boolean>;
  countConvertedSince(tx: Transaction, tenantId: string, since: Date): Promise<number>;
  purgeBefore(tx: Transaction, tenantId: string, before: Date): Promise<number>;
  /** Every live shop, for the nightly purge. */
  listShopIds(): Promise<string[]>;
}
