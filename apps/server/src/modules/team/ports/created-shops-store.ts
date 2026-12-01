import type { CreatedShopRow, InsertOperatorCreatedShop, Transaction } from '@lytronix/db';

/**
 * OPERATOR-CREATED-SHOPS-PLAN (CS-1, CS-2, CS-3, CS-7, CS-11): the rows the console's created shops read and write. Each
 * method runs in the caller's transaction.
 */
export interface CreatedShopsStore {
  run<T>(work: (tx: Transaction) => Promise<T>): Promise<T>;
  /** CS-1: whether a phone is already any Lytro account's, verified or not. */
  phoneTaken(tx: Transaction, phone: string): Promise<boolean>;
  /** CS-1: the seller's account Lytro holds until the seller signs in: no password and no terms yet. */
  insertAccount(
    tx: Transaction,
    phone: string,
  ): Promise<{ subscriberId: string; identityId: string }>;
  insert(tx: Transaction, values: InsertOperatorCreatedShop): Promise<void>;
  list(tx: Transaction): Promise<CreatedShopRow[]>;
  view(tx: Transaction, tenantId: string): Promise<CreatedShopRow | null>;
  productCount(tx: Transaction, tenantId: string): Promise<number>;
  ownerOf(tx: Transaction, tenantId: string): Promise<{ subscriberId: string } | null>;
  insertLink(
    tx: Transaction,
    values: { tokenHash: string; tenantId: string; operatorId: string; expiresAt: Date },
  ): Promise<void>;
  /** CS-7: the temporary password, as its hash only. */
  setPassword(tx: Transaction, subscriberId: string, passwordHash: string): Promise<void>;
  markHandedOver(tx: Transaction, tenantId: string, at: Date): Promise<void>;
}
