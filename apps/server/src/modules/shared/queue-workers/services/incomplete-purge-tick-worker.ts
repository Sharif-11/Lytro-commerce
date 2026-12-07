import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { QueueName } from '@lytronix/validators';
import { IncompleteOrders } from '../../../orders/services/incomplete-orders';
import { PgBossClient } from '../../queue/services/pg-boss-client';

// MORE-ORDERS-PLAN MO-4 (PR 2 decision 1): once a night, in the quiet hours of Asia/Dhaka, clear of the other clean-ups.
const INCOMPLETE_PURGE_CRON = '55 4 * * *';
const INCOMPLETE_PURGE_TZ = 'Asia/Dhaka';

/** MO-4: every shop's incomplete orders untouched for 7 days are deleted. Safe to run twice. */
@Injectable()
export class IncompletePurgeTickWorker implements OnModuleInit {
  private readonly logger = new Logger('IncompletePurgeTick');

  constructor(
    @Inject(PgBossClient) private readonly pgBoss: PgBossClient,
    @Inject(IncompleteOrders) private readonly incomplete: IncompleteOrders,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.pgBoss.boss.createQueue(QueueName.IncompletePurgeTick);
    await this.pgBoss.boss.schedule(
      QueueName.IncompletePurgeTick,
      INCOMPLETE_PURGE_CRON,
      {},
      { tz: INCOMPLETE_PURGE_TZ },
    );
    await this.pgBoss.workOnce(QueueName.IncompletePurgeTick, async () => {
      const removed = await this.incomplete.purge(new Date());
      if (removed > 0) this.logger.log(`incomplete orders past 7 days removed: ${String(removed)}`);
    });
  }
}
