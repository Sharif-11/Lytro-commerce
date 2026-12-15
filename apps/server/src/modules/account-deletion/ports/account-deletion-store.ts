import type {
  DeletedAccountShop,
  LiveOwnedShop,
  SelectAccountDeletion,
  Transaction,
} from '@lytronix/db';
import type { IdentityKind } from '@lytronix/validators';

/** PLAY-RELEASE-PLAN §1: the rows an account deletion reads and writes. */
export interface AccountDeletionStore {
  run<T>(work: (tx: Transaction) => Promise<T>): Promise<T>;
  /** Work in one shop's tenant schema (RLS): its staff rows. */
  inShop<T>(tenantId: string, work: (tx: Transaction) => Promise<T>): Promise<T>;
  findOpen(subscriberId: string): Promise<SelectAccountDeletion | null>;
  latestForShop(tenantId: string): Promise<SelectAccountDeletion | null>;
  insert(
    tx: Transaction,
    values: {
      subscriberId: string;
      shops: DeletedAccountShop[];
      requestedAt: Date;
      deletesAt: Date;
    },
  ): Promise<SelectAccountDeletion>;
  markCancelled(tx: Transaction, id: string, at: Date): Promise<void>;
  markReminded(id: string, at: Date): Promise<void>;
  markDone(id: string, at: Date): Promise<void>;
  listDue(now: Date): Promise<SelectAccountDeletion[]>;
  listToRemind(by: Date): Promise<SelectAccountDeletion[]>;
  liveOwnedShops(subscriberId: string): Promise<LiveOwnedShop[]>;
  /** The shop's active staff, its owner left out. */
  countStaff(tenantId: string): Promise<number>;
  endSessionsIn(tx: Transaction, tenantId: string, at: Date): Promise<void>;
  /** Every live session of the account ends (it may sign in again within the seven days, to cancel). */
  endSessionsOf(tx: Transaction, subscriberId: string, at: Date): Promise<void>;
  makeAnonymous(tx: Transaction, subscriberId: string, at: Date): Promise<void>;
  forgetStaffLogin(tenantId: string, userId: string, at: Date): Promise<void>;
  /** The account a sign-in way belongs to. */
  subscriberOf(kind: IdentityKind, value: string): Promise<string | null>;
  /** One of the account's sign-in ways of a kind (its phone, its email). */
  identityOf(subscriberId: string, kind: IdentityKind): Promise<string | null>;
  /** A staff row's own phone and name (the staff sign-in's own, TEN-31). */
  staffLoginOf(
    tenantId: string,
    userId: string,
  ): Promise<{ phone: string | null; email: string | null } | null>;
}
