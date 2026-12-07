import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { QueueName } from '@lytronix/validators';
import {
  type FacebookImportJob,
  FacebookImportRunner,
  type FacebookImportVideoJob,
} from '../../../facebook-import/services/facebook-import-runner';
import { PgBossClient } from '../../queue/services/pg-boss-client';

// FC-66: a step that fails (Meta or the AI away) is tried again, a little later each time.
const RETRIES = 5;
const RETRY_DELAY_SECONDS = 60;
// FC-64: a paused import looks for a top-up this often.
const TOP_UP_CHECK_SECONDS = 10 * 60;
// FC-31: a video still processing is looked at again this often, this many times.
const VIDEO_CHECK_SECONDS = 60;
const VIDEO_CHECKS = 60;

/**
 * FACEBOOK-CONNECT-PLAN FC-21, FC-31, FC-64: the import job, a step at a time -- each step sends the next, a paused
 * import is looked at again for a top-up, and a post's video is attached to its product once processed. Held back
 * while degraded mode is on, as its work can wait.
 */
@Injectable()
export class FacebookImportWorker implements OnModuleInit {
  constructor(
    @Inject(PgBossClient) private readonly pgBoss: PgBossClient,
    @Inject(FacebookImportRunner) private readonly runner: FacebookImportRunner,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.pgBoss.boss.createQueue(QueueName.FacebookImportPost, {
      retryLimit: RETRIES,
      retryDelay: RETRY_DELAY_SECONDS,
      retryBackoff: true,
    });
    await this.pgBoss.workPausable<FacebookImportJob>(
      QueueName.FacebookImportPost,
      async (jobs) => {
        for (const job of jobs) {
          const next = await this.runner.step(job.data);
          if (next === 'continue')
            await this.pgBoss.boss.send(QueueName.FacebookImportPost, job.data);
          if (next === 'wait') {
            await this.pgBoss.boss.send(QueueName.FacebookImportPost, job.data, {
              startAfter: TOP_UP_CHECK_SECONDS,
            });
          }
        }
      },
    );

    await this.pgBoss.boss.createQueue(QueueName.FacebookImportVideo, {
      retryLimit: RETRIES,
      retryDelay: RETRY_DELAY_SECONDS,
      retryBackoff: true,
    });
    await this.pgBoss.workPausable<FacebookImportVideoJob & { checks?: number }>(
      QueueName.FacebookImportVideo,
      async (jobs) => {
        for (const job of jobs) {
          const next = await this.runner.attachVideo(job.data);
          const checks = (job.data.checks ?? 0) + 1;
          if (next === 'wait' && checks < VIDEO_CHECKS) {
            await this.pgBoss.boss.send(
              QueueName.FacebookImportVideo,
              { ...job.data, checks },
              { startAfter: VIDEO_CHECK_SECONDS },
            );
          }
        }
      },
    );
  }
}
