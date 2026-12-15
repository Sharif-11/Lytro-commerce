import { Inject, Injectable } from '@nestjs/common';
import {
  AccountDeletionRepository,
  AccountRepository,
  TransactionRunner,
  UserRepository,
  type DeletedAccountShop,
  type LiveOwnedShop,
  type SelectAccountDeletion,
  type Transaction,
} from '@lytronix/db';
import type { IdentityKind } from '@lytronix/validators';
import type { AccountDeletionStore } from '../../modules/account-deletion/ports/account-deletion-store';
import { DatabaseService } from '../database.service';

/** PLAY-RELEASE-PLAN §1: an account deletion's rows through AccountDeletionRepository. */
@Injectable()
export class DrizzleAccountDeletionStore implements AccountDeletionStore {
  constructor(
    @Inject(DatabaseService) private readonly database: Pick<DatabaseService, 'handle'>,
    @Inject(TransactionRunner) private readonly transactions: TransactionRunner,
    @Inject(AccountDeletionRepository) private readonly deletions: AccountDeletionRepository,
    @Inject(AccountRepository) private readonly accounts: AccountRepository,
    @Inject(UserRepository) private readonly users: UserRepository,
  ) {}

  private get db() {
    return this.database.handle.db;
  }

  run<T>(work: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.transactions.run(this.db, work);
  }

  inShop<T>(tenantId: string, work: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.transactions.run(this.db, async (tx) => {
      await this.transactions.setTenantContext(tx, tenantId);
      return work(tx);
    });
  }

  findOpen(subscriberId: string): Promise<SelectAccountDeletion | null> {
    return this.deletions.findOpen(this.db, subscriberId);
  }

  latestForShop(tenantId: string): Promise<SelectAccountDeletion | null> {
    return this.deletions.latestForShop(this.db, tenantId);
  }

  insert(
    tx: Transaction,
    values: {
      subscriberId: string;
      shops: DeletedAccountShop[];
      requestedAt: Date;
      deletesAt: Date;
    },
  ): Promise<SelectAccountDeletion> {
    return this.deletions.insert(tx, values);
  }

  markCancelled(tx: Transaction, id: string, at: Date): Promise<void> {
    return this.deletions.markCancelled(tx, id, at);
  }

  markReminded(id: string, at: Date): Promise<void> {
    return this.deletions.markReminded(this.db, id, at);
  }

  markDone(id: string, at: Date): Promise<void> {
    return this.deletions.markDone(this.db, id, at);
  }

  listDue(now: Date): Promise<SelectAccountDeletion[]> {
    return this.deletions.listDue(this.db, now);
  }

  listToRemind(by: Date): Promise<SelectAccountDeletion[]> {
    return this.deletions.listToRemind(this.db, by);
  }

  liveOwnedShops(subscriberId: string): Promise<LiveOwnedShop[]> {
    return this.deletions.liveOwnedShops(this.db, subscriberId);
  }

  async countStaff(tenantId: string): Promise<number> {
    // STF-02 counts the owner among the active users; the deletion page names the others.
    const active = await this.run((tx) => this.users.countActive(tx, tenantId));
    return Math.max(0, active - 1);
  }

  endSessionsIn(tx: Transaction, tenantId: string, at: Date): Promise<void> {
    return this.deletions.endSessionsIn(tx, tenantId, at);
  }

  endSessionsOf(tx: Transaction, subscriberId: string, at: Date): Promise<void> {
    return this.deletions.endSessionsOf(tx, subscriberId, at);
  }

  makeAnonymous(tx: Transaction, subscriberId: string, at: Date): Promise<void> {
    return this.deletions.makeAnonymous(tx, subscriberId, at);
  }

  forgetStaffLogin(tenantId: string, userId: string, at: Date): Promise<void> {
    return this.inShop(tenantId, (tx) => this.deletions.forgetStaffLogin(tx, tenantId, userId, at));
  }

  async subscriberOf(kind: IdentityKind, value: string): Promise<string | null> {
    return (
      (await this.accounts.findSubscriberByIdentity(this.db, kind, value))?.subscriberId ?? null
    );
  }

  async identityOf(subscriberId: string, kind: IdentityKind): Promise<string | null> {
    return (await this.accounts.findIdentityOf(this.db, subscriberId, kind))?.value ?? null;
  }

  async staffLoginOf(
    tenantId: string,
    userId: string,
  ): Promise<{ phone: string | null; email: string | null } | null> {
    const row = await this.run((tx) => this.users.findUser(tx, tenantId, userId));
    return row && !row.isOwner ? { phone: row.phone, email: row.email } : null;
  }
}
