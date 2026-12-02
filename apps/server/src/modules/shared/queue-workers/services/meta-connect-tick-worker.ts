import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { QueueName } from '@lytronix/validators';
import { MetaConnectService } from '../../../meta-connect/services/meta-connect.service';
import { PgBossClient } from '../../queue/services/pg-boss-client';

// FC-10: in the small hours in Asia/Dhaka. FC-5: a failed setup step is tried again every 5 minutes.
const CHECK_TICK_CRON = '20 4 * * *';
const RETRY_TICK_CRON = '*/5 * * * *';
const TICK_TZ = 'Asia/Dhaka';

/**
 * FACEBOOK-CONNECT-PLAN FC-5, FC-10: once a day each live Facebook connection's key is checked, and one that no longer
 * works ends (server events stop; the Pixel keeps working). Every 5 minutes, a new connection's setup steps that
 * failed are tried again for its first hour; what succeeded stays. Safe to run twice.
 */
@Injectable()
export class MetaConnectTickWorker implements OnModuleInit {
  private readonly logger = new Logger(MetaConnectTickWorker.name);

  constructor(
    @Inject(PgBossClient) private readonly pgBoss: PgBossClient,
    @Inject(MetaConnectService) private readonly connect: MetaConnectService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.pgBoss.boss.createQueue(QueueName.MetaConnectCheckTick);
    await this.pgBoss.boss.schedule(
      QueueName.MetaConnectCheckTick,
      CHECK_TICK_CRON,
      {},
      { tz: TICK_TZ },
    );
    await this.pgBoss.workOnce(QueueName.MetaConnectCheckTick, async () => {
      const result = await this.connect.checkAll();
      this.logger.log(
        `facebook connections checked: ${String(result.checked)}, ended: ${String(result.ended)}`,
      );
    });
    await this.pgBoss.boss.createQueue(QueueName.MetaConnectRetryTick);
    await this.pgBoss.boss.schedule(
      QueueName.MetaConnectRetryTick,
      RETRY_TICK_CRON,
      {},
      { tz: TICK_TZ },
    );
    await this.pgBoss.workOnce(QueueName.MetaConnectRetryTick, async () => {
      await this.connect.retryPending();
    });
  }
}
