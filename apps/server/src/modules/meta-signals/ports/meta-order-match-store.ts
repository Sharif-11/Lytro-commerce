import type { NewMetaOrderMatch, SelectMetaOrderMatch, Transaction } from '@lytronix/db';
import type { MetaOrderNews } from '../types/meta-signals';

/** MO-1, MO-2: what Meta matches a shopper's order by, and which of its news are told. */
export interface MetaOrderMatchStore {
  /** Kept in the order's own transaction. */
  keepWithin(tx: Transaction, row: NewMetaOrderMatch): Promise<void>;
  /** Claims one news in the caller's transaction: true only the first time, and only for an order with a row. */
  claimWithin(
    tx: Transaction,
    tenantId: string,
    orderId: string,
    news: MetaOrderNews,
    at: Date,
  ): Promise<boolean>;
  find(tenantId: string, orderId: string): Promise<SelectMetaOrderMatch | null>;
  /** The nightly clean-up: rows kept since before `before`; how many went. */
  purgeBefore(before: Date): Promise<number>;
}
