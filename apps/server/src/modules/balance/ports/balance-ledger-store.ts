import type { Transaction } from '@lytronix/db';
import type { CreditPot, LedgerEntryType } from '@lytronix/validators';
import type { LedgerEntry } from '../types/ledger-entry';

// No balance_after: the database fills it from the balance it locks, and moves the balance with it (BAL-02).
export interface NewLedgerEntry {
  tenantId: string;
  type: LedgerEntryType;
  amount: string; // signed, never zero
  units?: string | null;
  rateUsed?: string | null;
  reference?: unknown;
  /** PREPAID-PLAN §10.3: the pot it moves; top-up when left out, as every entry before the prepaid plan. */
  pot?: CreditPot;
}

export interface LedgerFilters {
  types?: LedgerEntryType[];
  dateFrom?: Date;
  dateTo?: Date;
}

/** Ledger rows of one tenant. Every method runs inside the caller's transaction (BAL-02). */
export interface BalanceLedgerStore {
  /** Runs the work in a transaction with the tenant context set. For a caller with no transaction open yet. */
  run<T>(tenantId: string, work: (tx: Transaction) => Promise<T>): Promise<T>;
  insert(tx: Transaction, entry: NewLedgerEntry): Promise<LedgerEntry>;
  /** WAL-21 (Slice 5.7): what open checkouts at a wallet hold of the balance. */
  feesHeld(tx: Transaction, tenantId: string): Promise<string>;
  /** PREPAID-PLAN §5.1: a charge's part on each pot it drew on. */
  partsOf(
    tx: Transaction,
    tenantId: string,
    entryId: number,
  ): Promise<{ id: number; pot: CreditPot; amount: string }[]>;
  /** RF-5: the whole entries that name this plan payment (its fee's lines and the credits it bought). */
  ofPlanPayment(
    tx: Transaction,
    tenantId: string,
    planPaymentId: string,
  ): Promise<{ id: number; type: LedgerEntryType; amount: string }[]>;
  /** PREPAID-PLAN §5.1: whether the prepaid credits were cancelled after this entry. */
  prepaidCancelledAfter(tx: Transaction, tenantId: string, entryId: number): Promise<boolean>;
  list(
    tx: Transaction,
    tenantId: string,
    filters: LedgerFilters,
    cursor: number | null,
    limit: number,
  ): Promise<LedgerEntry[]>;
  /** How many of the shop's entries of these types there were since `since`, and what they came to, signed. */
  tallySince(
    tx: Transaction,
    tenantId: string,
    types: LedgerEntryType[],
    since: Date,
  ): Promise<{ count: number; amount: string }>;
  /** What the shop's entries of these types came to since `since`, signed (a charge is negative). */
  sumSince(
    tx: Transaction,
    tenantId: string,
    types: LedgerEntryType[],
    since: Date,
  ): Promise<string>;
}
