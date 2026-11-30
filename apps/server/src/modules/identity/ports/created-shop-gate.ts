import type { SpentSetupLink, Transaction } from '@lytronix/db';

/** CS-6: what the seller's first sign-in reads of a shop Lytro created. */
export interface CreatedShopStanding {
  sellerSignedInAt: Date | null;
  planDays: number;
}

/**
 * OPERATOR-CREATED-SHOPS-PLAN (CS-3, CS-6 to CS-8): what sign-in, setup mode and the first password read and write of a
 * shop Lytro created for its seller. Every method runs in the caller's transaction.
 */
export interface CreatedShopGate {
  run<T>(work: (tx: Transaction) => Promise<T>): Promise<T>;
  /** Null for a shop that signed up by itself. */
  standing(tx: Transaction, tenantId: string): Promise<CreatedShopStanding | null>;
  /** CS-6: stamps the first sign-in and lifts the safeguards; true only for the call that did it. */
  markSellerSignedIn(tx: Transaction, tenantId: string, at: Date): Promise<boolean>;
  /** CS-6: ends every Lytro setup session in the shop. */
  endSetupSessions(tx: Transaction, tenantId: string, at: Date): Promise<void>;
  /** CS-12: the plan's period runs from now. */
  startPeriod(tx: Transaction, tenantId: string, start: Date, end: Date): Promise<void>;
  /** CS-7: the temporary password ends. */
  clearPassword(tx: Transaction, subscriberId: string): Promise<void>;
  /** CS-8: whether the account accepted the terms yet. */
  hasAcceptedTerms(tx: Transaction, subscriberId: string): Promise<boolean>;
  /** CS-3: spends a one-time setup link. */
  spendLink(tx: Transaction, tokenHash: string, at: Date): Promise<SpentSetupLink | null>;
  /** CS-3: the shop's owner account and its address, for the setup session it opens. */
  shopOf(
    tx: Transaction,
    tenantId: string,
  ): Promise<{ subscriberId: string; slug: string; shopName: string } | null>;
  /** CS-8: what the seller's welcome counts. */
  counts(tx: Transaction, tenantId: string): Promise<{ products: number; categories: number }>;
  /** CS-4: the operator's name for the setup bar (their email's name part). */
  operatorName(tx: Transaction, operatorId: string): Promise<string | null>;
}
