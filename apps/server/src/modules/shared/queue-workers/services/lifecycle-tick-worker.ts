import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { QueueName } from '@lytronix/validators';
import { AccountDeletionTick } from '../../../account-deletion/services/account-deletion-tick';
import { AddonLifecycleService } from '../../../billing/services/addon-lifecycle.service';
import { DowngradeService } from '../../../billing/services/downgrade.service';
import { LifecycleService } from '../../../billing/services/lifecycle.service';
import { TrialLifecycleService } from '../../../billing/services/trial-lifecycle.service';
import { ChatPush } from '../../../live-chat/services/chat-push';
import { TrustSmsCheck } from '../../../lytro-payments/services/trust-sms-check';
import { PlanPaymentsService } from '../../../payments/services/plan-payments.service';
import { ShopLinkTick } from '../../../shop-link/services/shop-link-tick';
import { PgBossClient } from '../../queue/services/pg-boss-client';

// LIF-03: within 15 minutes of each boundary -- every 5 minutes comfortably clears that SLA.
const LIFECYCLE_TICK_CRON = '*/5 * * * *';

/**
 * Registers the recurring lifecycle tick (D2-6). The first use of pg-boss's own `boss.schedule()` in this
 * codebase -- every other job here is a one-shot, routed through the transactional outbox (JobRelay); this
 * one has no single business transaction to anchor to, so it is a true cron instead.
 *
 * Five independent due-date scans share this one tick, each its own `WHERE ... <= now` query against its
 * own candidate list (TRL-01/07, DWN-06/08/15/17, the lifecycle job's own LIF/BIL-14/PYG-21 passes,
 * BIL-15's stale-quote sweep, and PLN-14's add-on passes) -- not separate schedules, since they all need the
 * same cadence. The add-ons' runs last: it reads the periods and quotes the others just changed.
 */
@Injectable()
export class LifecycleTickWorker implements OnModuleInit {
  constructor(
    @Inject(PgBossClient) private readonly pgBoss: PgBossClient,
    @Inject(LifecycleService) private readonly lifecycle: LifecycleService,
    @Inject(TrialLifecycleService) private readonly trials: TrialLifecycleService,
    @Inject(DowngradeService) private readonly downgrade: DowngradeService,
    @Inject(PlanPaymentsService) private readonly planPayments: PlanPaymentsService,
    @Inject(AddonLifecycleService) private readonly addons: AddonLifecycleService,
    @Inject(TrustSmsCheck) private readonly trustSms: TrustSmsCheck,
    @Inject(ChatPush) private readonly operatorPush: ChatPush,
    @Inject(AccountDeletionTick) private readonly accountDeletions: AccountDeletionTick,
    @Inject(ShopLinkTick) private readonly shopLinks: ShopLinkTick,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.pgBoss.boss.createQueue(QueueName.LifecycleTick);
    await this.pgBoss.boss.schedule(QueueName.LifecycleTick, LIFECYCLE_TICK_CRON, {});
    await this.pgBoss.workOnce(QueueName.LifecycleTick, async () => {
      const now = new Date();
      await this.trials.convertExpiredTrials();
      await this.downgrade.applyDueChanges(now);
      await this.downgrade.sendFinalWarnings(now);
      await this.lifecycle.runTick(now);
      await this.planPayments.expireStalePending(now);
      // TRUST-FIRST-PAYMENTS TF-D10: a trusted payment the listener hasn't seen 15 minutes on is flagged, with one push.
      for (const push of await this.trustSms.flagDue(now))
        await this.operatorPush.toOperators(push);
      // PLN-14: after the plans' own renewals and lapses, and the quotes they expired.
      await this.addons.runTick(now);
      // PLAY-RELEASE-PLAN §1.1: an account deletion's reminder the day before, and its day-7 step.
      await this.accountDeletions.runTick(now);
      // SHOP-LINK-CHANGE-DESIGN SLC-12, SLC-21: the old link's reminder 7 days before it stops, and its pages purged after.
      await this.shopLinks.runTick(now);
    });
  }
}
