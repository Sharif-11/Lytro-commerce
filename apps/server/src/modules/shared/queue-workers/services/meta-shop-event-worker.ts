import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { QueueName } from '@lytronix/validators';
import type { MetaOrderMatchStore } from '../../../meta-signals/ports/meta-order-match-store';
import { META_ORDER_MATCH_STORE } from '../../../meta-signals/tokens';
import type { MetaShopJob } from '../../../meta-signals/types/meta-signals';
import {
  META_SHOP_EVENT_RETRIES,
  META_SHOP_EVENT_RETRY_DELAY_SECONDS,
  MetaShopEventSender,
} from '../../../public-api/services/meta-shop-event-sender';
import { DAY_MS } from '../../../../common/time';
import { PgBossClient } from '../../queue/services/pg-boss-client';

// MO-1: in the small hours in Asia/Dhaka; an order's match is kept 45 days, past any delivery's news.
const PURGE_TICK_CRON = '50 3 * * *';
const PURGE_TICK_TZ = 'Asia/Dhaka';
const MATCH_KEPT_DAYS = 45;

/**
 * MORE-ORDERS-PLAN MO-1, MO-2: tells a shop's own Meta pixel of a shopper's copied browser event or an order's later
 * news, enqueued where it happened (SCL-08); Meta being away fails the try, and the job tries again later. Once a day,
 * the order matches kept past their 45 days go -- the shopper's address and browser with them. Safe to run twice.
 */
@Injectable()
export class MetaShopEventWorker implements OnModuleInit {
  private readonly logger = new Logger('MetaConversions');

  constructor(
    @Inject(PgBossClient) private readonly pgBoss: PgBossClient,
    @Inject(MetaShopEventSender) private readonly sender: MetaShopEventSender,
    @Inject(META_ORDER_MATCH_STORE) private readonly matches: MetaOrderMatchStore,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.pgBoss.boss.createQueue(QueueName.MetaShopEvent, {
      retryLimit: META_SHOP_EVENT_RETRIES,
      retryDelay: META_SHOP_EVENT_RETRY_DELAY_SECONDS,
      retryBackoff: true,
      notify: true,
    });
    // DAT-38: held back while degraded mode is on, as its retries can wait.
    await this.pgBoss.workPausable<MetaShopJob>(QueueName.MetaShopEvent, async (jobs) => {
      for (const job of jobs) {
        await this.sender.send(job.data);
      }
    });
    await this.pgBoss.boss.createQueue(QueueName.MetaMatchPurgeTick);
    await this.pgBoss.boss.schedule(
      QueueName.MetaMatchPurgeTick,
      PURGE_TICK_CRON,
      {},
      { tz: PURGE_TICK_TZ },
    );
    await this.pgBoss.workOnce(QueueName.MetaMatchPurgeTick, async () => {
      const gone = await this.matches.purgeBefore(new Date(Date.now() - MATCH_KEPT_DAYS * DAY_MS));
      this.logger.log(
        `order matches purge: ${String(gone)} past their ${String(MATCH_KEPT_DAYS)} days removed`,
      );
    });
  }
}
