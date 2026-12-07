import { Inject, Injectable } from '@nestjs/common';
import {
  TourStepRepository,
  TransactionRunner,
  UserRepository,
  type Transaction,
} from '@lytronix/db';
import type { TourChoice, TourStep } from '@lytronix/validators';
import type { TourStepStore } from '../../modules/tour-steps/ports/tour-step-store';
import { DatabaseService } from '../database.service';

/** ONBOARDING-FLOW-DESIGN §7.11: the tour's steps through TourStepRepository. */
@Injectable()
export class DrizzleTourStepStore implements TourStepStore {
  constructor(
    @Inject(DatabaseService) private readonly database: Pick<DatabaseService, 'handle'>,
    @Inject(TransactionRunner) private readonly transactions: TransactionRunner,
    @Inject(TourStepRepository) private readonly steps: TourStepRepository,
    @Inject(UserRepository) private readonly users: UserRepository,
  ) {}

  inShop<T>(tenantId: string, work: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.transactions.run(this.database.handle.db, async (tx) => {
      await this.transactions.setTenantContext(tx, tenantId);
      return work(tx);
    });
  }

  async ownerUserId(tx: Transaction, tenantId: string): Promise<string | null> {
    return (await this.users.findOwner(tx, tenantId))?.id ?? null;
  }

  record(
    tx: Transaction,
    row: { tenantId: string; userId: string; step: TourStep; choice: TourChoice },
  ): Promise<void> {
    return this.steps.record(tx, row);
  }
}
