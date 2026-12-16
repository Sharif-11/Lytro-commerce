import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { QueueName } from '@lytronix/validators';
import { OfferService } from '../../../catalogue/services/offer.service';
import { PgBossClient } from '../../queue/services/pg-boss-client';

// QUANTITY-DISCOUNT-DESIGN OD-2: every minute, so an offer starts or ends within a minute of its time.
const OFFER_SCHEDULE_CRON = '* * * * *';

/** Registers the offer schedule pass (OD-2), a cron like the card facts pass. Safe to run twice. */
@Injectable()
export class OfferScheduleTickWorker implements OnModuleInit {
  private readonly logger = new Logger('OfferScheduleTick');

  constructor(
    @Inject(PgBossClient) private readonly pgBoss: PgBossClient,
    @Inject(OfferService) private readonly offers: OfferService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.pgBoss.boss.createQueue(QueueName.OfferScheduleTick);
    await this.pgBoss.boss.schedule(QueueName.OfferScheduleTick, OFFER_SCHEDULE_CRON, {});
    await this.pgBoss.workOnce(QueueName.OfferScheduleTick, async () => {
      const done = await this.offers.runSchedule(new Date());
      if (done.started + done.ended + done.failed > 0) {
        this.logger.log(
          `offers on schedule: ${String(done.started)} started, ${String(done.ended)} ended` +
            (done.failed > 0 ? `, ${String(done.failed)} failed` : ''),
        );
      }
    });
  }
}
