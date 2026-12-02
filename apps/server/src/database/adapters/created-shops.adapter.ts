import { Inject, Injectable } from '@nestjs/common';
import {
  AccountRepository,
  CreatedShopRepository,
  OperatorAccountRepository,
  SessionRepository,
  TenantRepository,
  TransactionRunner,
  UserRepository,
  type CreatedShopRow,
  type InsertOperatorCreatedShop,
  type SpentSetupLink,
  type Transaction,
} from '@lytronix/db';
import { IdentityKind } from '@lytronix/validators';
import type { CreatedShopsStore } from '../../modules/team/ports/created-shops-store';
import type { CreatedShopPublicFlags } from '../../modules/public-api/ports/created-shop-flags';
import type {
  CreatedShopGate,
  CreatedShopStanding,
} from '../../modules/identity/ports/created-shop-gate';
import { DatabaseService } from '../database.service';

/** OPERATOR-CREATED-SHOPS-PLAN: a shop Lytro created, as sign-in, setup mode and the first password see it. */
@Injectable()
export class DrizzleCreatedShopGate implements CreatedShopGate {
  constructor(
    @Inject(DatabaseService) private readonly database: Pick<DatabaseService, 'handle'>,
    @Inject(TransactionRunner) private readonly transactions: TransactionRunner,
    @Inject(CreatedShopRepository) private readonly shops: CreatedShopRepository,
    @Inject(SessionRepository) private readonly sessions: SessionRepository,
    @Inject(AccountRepository) private readonly accounts: AccountRepository,
    @Inject(TenantRepository) private readonly tenants: TenantRepository,
    @Inject(OperatorAccountRepository) private readonly operators: OperatorAccountRepository,
  ) {}

  run<T>(work: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.transactions.run(this.database.handle.db, work);
  }

  async standing(tx: Transaction, tenantId: string): Promise<CreatedShopStanding | null> {
    const row = await this.shops.find(tx, tenantId);
    return row ? { sellerSignedInAt: row.sellerSignedInAt, planDays: row.planDays } : null;
  }

  markSellerSignedIn(tx: Transaction, tenantId: string, at: Date): Promise<boolean> {
    return this.shops.markSellerSignedIn(tx, tenantId, at);
  }

  endSetupSessions(tx: Transaction, tenantId: string, at: Date): Promise<void> {
    return this.sessions.revokeSetupSessionsOf(tx, tenantId, at);
  }

  async startPeriod(tx: Transaction, tenantId: string, start: Date, end: Date): Promise<void> {
    const standing = await this.tenants.planStanding(tx, tenantId);
    if (!standing) return;
    await this.tenants.restorePlanStanding(tx, tenantId, {
      ...standing,
      periodStart: start.toISOString(),
      periodEnd: end.toISOString(),
    });
  }

  clearPassword(tx: Transaction, subscriberId: string): Promise<void> {
    return this.accounts.clearPasswordHash(tx, subscriberId);
  }

  hasAcceptedTerms(tx: Transaction, subscriberId: string): Promise<boolean> {
    return this.accounts.hasAcceptedTerms(tx, subscriberId);
  }

  spendLink(tx: Transaction, tokenHash: string, at: Date): Promise<SpentSetupLink | null> {
    return this.shops.spendLink(tx, tokenHash, at);
  }

  shopOf(
    tx: Transaction,
    tenantId: string,
  ): Promise<{ subscriberId: string; slug: string; shopName: string } | null> {
    return this.shops.ownerOf(tx, tenantId);
  }

  async counts(
    tx: Transaction,
    tenantId: string,
  ): Promise<{ products: number; categories: number }> {
    return {
      products: await this.shops.productCount(tx, tenantId),
      categories: await this.shops.categoryCount(tx, tenantId),
    };
  }

  async operatorName(tx: Transaction, operatorId: string): Promise<string | null> {
    const operator = await this.operators.findById(tx, operatorId);
    if (!operator) return null;
    const name = operator.email.split('@')[0] ?? '';
    return name === '' ? null : name;
  }
}

/** OPERATOR-CREATED-SHOPS-PLAN: the console's created shops, their seller accounts and their setup links. */
@Injectable()
export class DrizzleCreatedShopsStore implements CreatedShopsStore {
  constructor(
    @Inject(DatabaseService) private readonly database: Pick<DatabaseService, 'handle'>,
    @Inject(TransactionRunner) private readonly transactions: TransactionRunner,
    @Inject(CreatedShopRepository) private readonly shops: CreatedShopRepository,
    @Inject(AccountRepository) private readonly accounts: AccountRepository,
    @Inject(UserRepository) private readonly users: UserRepository,
  ) {}

  run<T>(work: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.transactions.run(this.database.handle.db, work);
  }

  async phoneTaken(tx: Transaction, phone: string): Promise<boolean> {
    return (await this.accounts.findSubscriberByIdentity(tx, IdentityKind.Phone, phone)) !== null;
  }

  async insertAccount(
    tx: Transaction,
    phone: string | null,
  ): Promise<{ subscriberId: string; identityId: string | null }> {
    const subscriberId = await this.accounts.insertSubscriber(tx);
    if (phone === null) return { subscriberId, identityId: null };
    return { subscriberId, identityId: await this.insertPhone(tx, subscriberId, phone) };
  }

  ownerPhoneOf(
    tx: Transaction,
    tenantId: string,
  ): Promise<{ subscriberId: string; identityId: string | null; phone: string | null } | null> {
    return this.shops.ownerPhoneOf(tx, tenantId);
  }

  async setOwnerPhone(
    tx: Transaction,
    tenantId: string,
    owner: { subscriberId: string; identityId: string | null },
    phone: string,
  ): Promise<void> {
    if (owner.identityId === null) {
      const identityId = await this.insertPhone(tx, owner.subscriberId, phone);
      await this.shops.setOwnerIdentity(tx, tenantId, identityId);
    } else {
      await this.shops.replacePhone(tx, owner.identityId, phone);
    }
    await this.users.setOwnerPhone(tx, tenantId, phone);
  }

  /** Unverified until the seller signs in by code (the staff onboarding rule), so it is only a label till then. */
  private insertPhone(tx: Transaction, subscriberId: string, phone: string): Promise<string> {
    return this.accounts.insertIdentity(tx, {
      subscriberId,
      kind: IdentityKind.Phone,
      value: phone,
      verifiedAt: null,
    });
  }

  insert(tx: Transaction, values: InsertOperatorCreatedShop): Promise<void> {
    return this.shops.insert(tx, values);
  }

  list(tx: Transaction): Promise<CreatedShopRow[]> {
    return this.shops.list(tx);
  }

  view(tx: Transaction, tenantId: string): Promise<CreatedShopRow | null> {
    return this.shops.view(tx, tenantId);
  }

  productCount(tx: Transaction, tenantId: string): Promise<number> {
    return this.shops.productCount(tx, tenantId);
  }

  ownerOf(tx: Transaction, tenantId: string): Promise<{ subscriberId: string } | null> {
    return this.shops.ownerOf(tx, tenantId);
  }

  insertLink(
    tx: Transaction,
    values: { tokenHash: string; tenantId: string; operatorId: string; expiresAt: Date },
  ): Promise<void> {
    return this.shops.insertLink(tx, values);
  }

  setPassword(tx: Transaction, subscriberId: string, passwordHash: string): Promise<void> {
    return this.accounts.setPasswordHash(tx, subscriberId, passwordHash);
  }

  markHandedOver(tx: Transaction, tenantId: string, at: Date): Promise<void> {
    return this.shops.markHandedOver(tx, tenantId, at);
  }
}

/** OPERATOR-CREATED-SHOPS-PLAN CS-9 to CS-11: the safeguards a shop's public pages and orders read. */
@Injectable()
export class DrizzleCreatedShopPublicFlags implements CreatedShopPublicFlags {
  constructor(
    @Inject(DatabaseService) private readonly database: Pick<DatabaseService, 'handle'>,
    @Inject(CreatedShopRepository) private readonly shops: CreatedShopRepository,
  ) {}

  flags(
    tenantId: string,
  ): Promise<{ ordersPaused: boolean; hiddenFromSearch: boolean; countsOpens: boolean }> {
    return this.shops.publicFlags(this.database.handle.db, tenantId);
  }

  countOpen(tenantId: string): Promise<void> {
    return this.shops.countOpen(this.database.handle.db, tenantId);
  }
}
