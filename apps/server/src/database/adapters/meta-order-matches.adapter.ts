import { Inject, Injectable } from '@nestjs/common';
import {
  MetaOrderMatchRepository,
  type NewMetaOrderMatch,
  type SelectMetaOrderMatch,
  type Transaction,
  TransactionRunner,
} from '@lytronix/db';
import type { MetaOrderMatchStore } from '../../modules/meta-signals/ports/meta-order-match-store';
import type { MetaOrderNews } from '../../modules/meta-signals/types/meta-signals';
import { DatabaseService } from '../database.service';

/** MO-1, MO-2: what Meta matches a shopper's order by; Lytro's own table, outside any shop's row-level security. */
@Injectable()
export class DrizzleMetaOrderMatchStore implements MetaOrderMatchStore {
  constructor(
    @Inject(DatabaseService) private readonly database: Pick<DatabaseService, 'handle'>,
    @Inject(TransactionRunner) private readonly transactions: TransactionRunner,
    @Inject(MetaOrderMatchRepository) private readonly matches: MetaOrderMatchRepository,
  ) {}

  keepWithin(tx: Transaction, row: NewMetaOrderMatch): Promise<void> {
    return this.matches.insert(tx, row);
  }

  claimWithin(
    tx: Transaction,
    tenantId: string,
    orderId: string,
    news: MetaOrderNews,
    at: Date,
  ): Promise<boolean> {
    return this.matches.claim(tx, tenantId, orderId, news, at);
  }

  find(tenantId: string, orderId: string): Promise<SelectMetaOrderMatch | null> {
    return this.transactions.run(this.database.handle.db, (tx) =>
      this.matches.find(tx, tenantId, orderId),
    );
  }

  purgeBefore(before: Date): Promise<number> {
    return this.transactions.run(this.database.handle.db, (tx) =>
      this.matches.purgeBefore(tx, before),
    );
  }
}
