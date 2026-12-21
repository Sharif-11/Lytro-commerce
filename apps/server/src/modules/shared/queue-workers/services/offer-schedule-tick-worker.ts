import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { NotificationKind, QueueName } from '@lytronix/validators';
import { Notifications } from '../../../notifications/services/notifications';
import {
  NOTIFICATION_LINKS,
  offerEndedText,
  offerNotStartedText,
  offerStartedText,
} from '../../../notifications/notification-words';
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
    @Inject(Notifications) private readonly notifications: Notifications,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.pgBoss.boss.createQueue(QueueName.OfferScheduleTick);
    await this.pgBoss.boss.schedule(QueueName.OfferScheduleTick, OFFER_SCHEDULE_CRON, {});
    await this.pgBoss.workOnce(QueueName.OfferScheduleTick, async () => {
      const done = await this.offers.runSchedule(new Date());
      // OD-2: the shop hears each start and end (after the change committed; a notice never throws).
      for (const each of done.changed) {
        await this.notifications.notify({
          tenantId: each.tenantId,
          kind: each.action === 'end' ? NotificationKind.OfferEnded : NotificationKind.OfferStarted,
          text:
            each.action === 'end'
              ? offerEndedText(each.name)
              : each.action === 'refused'
                ? offerNotStartedText(each.name)
                : offerStartedText(each.name, each.leftOut),
          link: NOTIFICATION_LINKS.offer(each.offerId),
        });
      }
      if (done.started + done.ended + done.failed > 0) {
        this.logger.log(
          `offers on schedule: ${String(done.started)} started, ${String(done.ended)} ended` +
            (done.failed > 0 ? `, ${String(done.failed)} failed` : ''),
        );
      }
    });
  }
}
