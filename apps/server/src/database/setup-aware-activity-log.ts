import type { Transaction, TransactionRunner } from '@lytronix/db';
import { ActivityLogRepository, type InsertActivityLog } from '@lytronix/db';
import { ActorType } from '@lytronix/validators';
import type { RequestContext } from '../common/request-id/request-context';

/**
 * OPERATOR-CREATED-SHOPS-PLAN CS-4: in a Lytro setup session every change goes to the shop's Activity as Lytro's, the
 * existing `platform_support` actor with the operator's id, whoever the session acts as. One place, so no write in the
 * dashboard's many routes can record it as the seller's own.
 */
export class SetupAwareActivityLog extends ActivityLogRepository {
  constructor(
    transactions: TransactionRunner,
    private readonly context: RequestContext,
  ) {
    super(transactions);
  }

  override insert(tx: Transaction, values: InsertActivityLog): Promise<void> {
    const operatorId = this.context.setupOperatorId();
    if (operatorId === undefined) return super.insert(tx, values);
    return super.insert(tx, {
      ...values,
      actorType: ActorType.PlatformSupport,
      actorId: operatorId,
    });
  }
}
