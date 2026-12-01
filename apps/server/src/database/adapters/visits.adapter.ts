import { Inject, Injectable } from '@nestjs/common';
import {
  ShopVisitRepository,
  TransactionRunner,
  type ShopVisitDayAdd,
  type ShopVisitDayRow,
  type ShopVisitSpan,
} from '@lytronix/db';
import type { VisitDaysStore } from '../../modules/visits/ports/visit-days-store';
import { DatabaseService } from '../database.service';

/** VISIT-COUNTER-PLAN VC-5: the visit figures' two tables, Lytro's own, read across shops by the console. */
@Injectable()
export class DrizzleVisitDaysStore implements VisitDaysStore {
  constructor(
    @Inject(DatabaseService) private readonly database: Pick<DatabaseService, 'handle'>,
    @Inject(TransactionRunner) private readonly transactions: TransactionRunner,
    @Inject(ShopVisitRepository) private readonly visits: ShopVisitRepository,
  ) {}

  add(
    day: ShopVisitDayAdd,
    products: readonly { productId: string; views: number }[],
  ): Promise<void> {
    return this.transactions.run(this.database.handle.db, async (tx) => {
      await this.visits.add(tx, day);
      await this.visits.addProducts(tx, day.tenantId, day.day, products);
    });
  }

  removeBefore(day: string): Promise<number> {
    return this.visits.removeBefore(this.database.handle.db, day);
  }

  spans(tenantIds: readonly string[], from: string): Promise<ShopVisitSpan[]> {
    return this.visits.spans(this.database.handle.db, tenantIds, from);
  }

  days(tenantId: string, from: string): Promise<ShopVisitDayRow[]> {
    return this.visits.days(this.database.handle.db, tenantId, from);
  }

  products(tenantId: string, from: string): Promise<{ productId: string; views: number }[]> {
    return this.visits.products(this.database.handle.db, tenantId, from);
  }
}
