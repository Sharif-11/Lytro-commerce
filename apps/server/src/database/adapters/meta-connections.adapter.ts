import { Inject, Injectable } from '@nestjs/common';
import {
  MetaConnectionRepository,
  type NewMetaConnection,
  type SelectMetaConnection,
  type SelectMetaConnectState,
  type Transaction,
  TransactionRunner,
} from '@lytronix/db';
import type {
  MetaConnectionStore,
  MetaShop,
} from '../../modules/meta-connect/ports/meta-connection-store';
import { DatabaseService } from '../database.service';

/** FACEBOOK-CONNECT-PLAN §7: Lytro's own tables, outside any shop's row-level security. */
@Injectable()
export class DrizzleMetaConnectionStore implements MetaConnectionStore {
  constructor(
    @Inject(DatabaseService) private readonly database: Pick<DatabaseService, 'handle'>,
    @Inject(TransactionRunner) private readonly transactions: TransactionRunner,
    @Inject(MetaConnectionRepository) private readonly connections: MetaConnectionRepository,
  ) {}

  run<T>(work: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.transactions.run(this.database.handle.db, work);
  }

  find(tx: Transaction, tenantId: string): Promise<SelectMetaConnection | null> {
    return this.connections.find(tx, tenantId);
  }

  lock(tx: Transaction, tenantId: string): Promise<SelectMetaConnection | null> {
    return this.connections.lock(tx, tenantId);
  }

  livePageElsewhere(
    tx: Transaction,
    pageId: string,
    tenantId: string,
  ): Promise<SelectMetaConnection | null> {
    return this.connections.livePageElsewhere(tx, pageId, tenantId);
  }

  save(tx: Transaction, row: NewMetaConnection): Promise<SelectMetaConnection> {
    return this.connections.save(tx, row);
  }

  update(
    tx: Transaction,
    tenantId: string,
    values: Partial<NewMetaConnection>,
  ): Promise<SelectMetaConnection | null> {
    return this.connections.update(tx, tenantId, values);
  }

  listLive(tx: Transaction): Promise<SelectMetaConnection[]> {
    return this.connections.listLive(tx);
  }

  listByFacebookUser(tx: Transaction, fbUserId: string): Promise<SelectMetaConnection[]> {
    return this.connections.listByFacebookUser(tx, fbUserId);
  }

  keepState(
    tx: Transaction,
    row: { state: string; tenantId: string; userId: string; expiresAt: Date },
  ): Promise<void> {
    return this.connections.keepState(tx, row);
  }

  spendState(tx: Transaction, state: string, now: Date): Promise<SelectMetaConnectState | null> {
    return this.connections.spendState(tx, state, now);
  }

  shopOf(tx: Transaction, tenantId: string): Promise<MetaShop | null> {
    return this.connections.shopOf(tx, tenantId);
  }
}
