import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { QueueName } from '@lytronix/validators';
import { VisitFlush } from '../../../visits/services/visit-flush';
import { PgBossClient } from '../../queue/services/pg-boss-client';

// VISIT-COUNTER-PLAN VC-5 (the owner, 2026-12-01: "What if we run the flush every hours only"): at five past each hour
// in Asia/Dhaka. The 00:05 run writes yesterday's last hour, as the counts are kept by day.
const VISIT_FLUSH_CRON = '5 * * * *';
// VC-5: the figures past their 90 days, once a night, clear of the other clean-ups (04:25, 04:40).
const VISIT_PURGE_CRON = '50 4 * * *';
const VISIT_TZ = 'Asia/Dhaka';

/** VC-5: the hourly flush of the visit counts into the daily figures, and the nightly purge. Both safe to run twice. */
@Injectable()
export class VisitFlushTickWorker implements OnModuleInit {
  private readonly logger = new Logger('VisitFlush');

  constructor(
    @Inject(PgBossClient) private readonly pgBoss: PgBossClient,
    @Inject(VisitFlush) private readonly visits: VisitFlush,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.pgBoss.boss.createQueue(QueueName.VisitFlushTick);
    await this.pgBoss.boss.schedule(
      QueueName.VisitFlushTick,
      VISIT_FLUSH_CRON,
      {},
      { tz: VISIT_TZ },
    );
    await this.pgBoss.workOnce(QueueName.VisitFlushTick, async () => {
      const done = await this.visits.flush(new Date());
      if (done.written > 0 || done.kept > 0) {
        this.logger.log(
          `shop-days written: ${String(done.written)}, kept for the next run: ${String(done.kept)}`,
        );
      }
    });
    await this.pgBoss.boss.createQueue(QueueName.VisitPurgeTick);
    await this.pgBoss.boss.schedule(
      QueueName.VisitPurgeTick,
      VISIT_PURGE_CRON,
      {},
      { tz: VISIT_TZ },
    );
    await this.pgBoss.workOnce(QueueName.VisitPurgeTick, async () => {
      const removed = await this.visits.purge(new Date());
      if (removed > 0) this.logger.log(`visit days past 90 removed: ${String(removed)}`);
    });
  }
}
