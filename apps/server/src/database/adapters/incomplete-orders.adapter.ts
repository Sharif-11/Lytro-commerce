import { Inject, Injectable } from '@nestjs/common';
import {
  IncompleteOrderRepository,
  TenantRepository,
  TransactionRunner,
  type IncompleteDraft,
  type IncompleteOrderRow,
  type Transaction,
} from '@lytronix/db';
import type { IncompleteOrderStore } from '../../modules/orders/ports/incomplete-order-store';
import { DatabaseService } from '../database.service';

/** MORE-ORDERS-PLAN MO-4: the shop's incomplete orders through IncompleteOrderRepository, in the shop's own context. */
@Injectable()
export class DrizzleIncompleteOrderStore implements IncompleteOrderStore {
  constructor(
    @Inject(DatabaseService) private readonly database: Pick<DatabaseService, 'handle'>,
    @Inject(TransactionRunner) private readonly transactions: TransactionRunner,
    @Inject(IncompleteOrderRepository) private readonly drafts: IncompleteOrderRepository,
    @Inject(TenantRepository) private readonly tenants: TenantRepository,
  ) {}

  run<T>(tenantId: string, work: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.transactions.run(this.database.handle.db, async (tx) => {
      await this.transactions.setTenantContext(tx, tenantId);
      return work(tx);
    });
  }

  keep(tx: Transaction, draft: IncompleteDraft): Promise<void> {
    return this.drafts.keep(tx, draft);
  }

  visitKept(tx: Transaction, tenantId: string, visitKey: string): Promise<boolean> {
    return this.drafts.visitKept(tx, tenantId, visitKey);
  }

  countForPhoneSince(
    tx: Transaction,
    tenantId: string,
    phone: string,
    since: Date,
  ): Promise<number> {
    return this.drafts.countForPhoneSince(tx, tenantId, phone, since);
  }

  forgetVisit(tx: Transaction, tenantId: string, visitKey: string): Promise<void> {
    return this.drafts.forgetVisit(tx, tenantId, visitKey);
  }

  settle(
    tx: Transaction,
    tenantId: string,
    phone: string,
    from: { id: string; orderId: string } | null,
  ): Promise<void> {
    return this.drafts.settle(tx, tenantId, phone, from);
  }

  listVisible(
    tx: Transaction,
    tenantId: string,
    window: { quietSince: Date; keptSince: Date },
  ): Promise<IncompleteOrderRow[]> {
    return this.drafts.listVisible(tx, tenantId, window);
  }

  find(tx: Transaction, tenantId: string, id: string): Promise<IncompleteOrderRow | null> {
    return this.drafts.find(tx, tenantId, id);
  }

  dismiss(tx: Transaction, tenantId: string, id: string): Promise<boolean> {
    return this.drafts.dismiss(tx, tenantId, id);
  }

  countConvertedSince(tx: Transaction, tenantId: string, since: Date): Promise<number> {
    return this.drafts.countConvertedSince(tx, tenantId, since);
  }

  purgeBefore(tx: Transaction, tenantId: string, before: Date): Promise<number> {
    return this.drafts.purgeBefore(tx, tenantId, before);
  }

  listShopIds(): Promise<string[]> {
    return this.tenants.listLiveIds(this.database.handle.db);
  }
}
