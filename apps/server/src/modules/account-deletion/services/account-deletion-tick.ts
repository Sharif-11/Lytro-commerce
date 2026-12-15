import { Inject, Injectable, Logger } from '@nestjs/common';
import { IdentityKind } from '@lytronix/validators';
import { DAY_MS } from '../../../common/time';
import { dhakaDay } from '../../../common/i18n/dates';
import { LifecycleService } from '../../billing/services/lifecycle.service';
import { MessagingService } from '../../shared/messaging/services/messaging.service';
import { accountDeletionTomorrowText } from '../../shared/messaging/sms-words';
import type { AccountDeletionStore } from '../ports/account-deletion-store';
import { ACCOUNT_DELETION_STORE } from '../tokens';
import { AccountEraser } from './account-eraser';

/**
 * PLAY-RELEASE-PLAN §1.1 case 1, run by the lifecycle tick: the SMS the day before, then on day 7 each shop's data goes
 * by the day-60 deletion's own steps (LIF-19, which needs the shop still archived -- a cancel makes it not), and the
 * account is made anonymous. Each step is safe to repeat; a run cut short is finished by the next.
 */
@Injectable()
export class AccountDeletionTick {
  private readonly logger = new Logger(AccountDeletionTick.name);

  constructor(
    @Inject(ACCOUNT_DELETION_STORE) private readonly store: AccountDeletionStore,
    @Inject(LifecycleService) private readonly lifecycle: LifecycleService,
    @Inject(AccountEraser) private readonly eraser: AccountEraser,
    @Inject(MessagingService) private readonly messaging: MessagingService,
  ) {}

  async runTick(now: Date): Promise<void> {
    for (const due of await this.store.listToRemind(new Date(now.getTime() + DAY_MS))) {
      const phone = await this.store.identityOf(due.subscriberId, IdentityKind.Phone);
      const first = due.shops[0];
      if (phone !== null && first && due.deletesAt > now) {
        await this.store.run((tx) =>
          this.messaging.queueLifecycleNotice(
            tx,
            phone,
            accountDeletionTomorrowText(dhakaDay(due.deletesAt, 'bn')),
            first.tenantId,
          ),
        );
      }
      await this.store.markReminded(due.id, now);
    }
    for (const due of await this.store.listDue(now)) {
      try {
        for (const shop of due.shops) await this.lifecycle.eraseRequested(shop.tenantId);
        await this.eraser.erase(due.subscriberId);
        await this.store.markDone(due.id, now);
      } catch (error) {
        // The next tick tries again; one account's trouble never stops the others'.
        this.logger.error(`account deletion ${due.id} stopped: ${String(error)}`);
      }
    }
  }
}
