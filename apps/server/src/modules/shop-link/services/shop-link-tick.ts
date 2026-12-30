import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  NotificationKind,
  SHOP_LINK_REMINDER_DAYS,
  SHOP_LINK_REMINDER_MIN_HOLD_DAYS,
} from '@lytronix/validators';
import { DAY_MS, HOUR_MS } from '../../../common/time';
import { NOTIFICATION_LINKS } from '../../notifications/notification-words';
import { Notifications } from '../../notifications/services/notifications';
import { EdgePurges } from '../../shared/edge-cache/services/edge-purges';
import { TenantCache } from '../../tenancy/services/tenant-cache';
import type { ShopLinkStore } from '../ports/shop-link-store';
import { SHOP_LINK_STORE } from '../tokens';
import { heldDays, lastDayOf } from './shop-link-days';
import { linkEndingText } from './shop-link-words';

/** SLC-12: the reminder goes at 10 in the morning, Dhaka time, never at midnight when the day turns. */
const REMINDER_HOUR = 10;

/**
 * SHOP-LINK-CHANGE-DESIGN SLC-12, SLC-21, run by the lifecycle tick (every 5 minutes): the one reminder, 7 days before an
 * old link stops (a bell notice and an app push to the owner, no SMS; none for a hold under 8 days), and, once an old
 * link has stopped, both its kept pages purged and the server's own host lookups dropped. Each is marked once; a run cut
 * short is finished by the next.
 */
@Injectable()
export class ShopLinkTick {
  private readonly logger = new Logger(ShopLinkTick.name);

  constructor(
    @Inject(SHOP_LINK_STORE) private readonly store: ShopLinkStore,
    @Inject(Notifications) private readonly notifications: Pick<Notifications, 'notifyWithin'>,
    @Inject(EdgePurges) private readonly edge: Pick<EdgePurges, 'links'>,
    @Inject(TenantCache) private readonly cache: Pick<TenantCache, 'invalidateTenant'>,
  ) {}

  async runTick(now: Date): Promise<void> {
    await this.remind(now);
    await this.release(now);
  }

  private async remind(now: Date): Promise<void> {
    // works_until is the start of a Dhaka day, so this lands at 10:00 Dhaka on the day 7 days before the link stops.
    const before = new Date(
      now.getTime() + SHOP_LINK_REMINDER_DAYS * DAY_MS - REMINDER_HOUR * HOUR_MS,
    );
    for (const due of await this.store.dueReminders(now, before)) {
      // Q4: a hold under 8 days gets no reminder at all.
      if (heldDays(due.changedAt, due.worksUntil) < SHOP_LINK_REMINDER_MIN_HOLD_DAYS) continue;
      try {
        await this.store.inShop(due.tenantId, async (tx) => {
          if (!(await this.store.markReminded(tx, due.id, now))) return;
          await this.notifications.notifyWithin(tx, {
            tenantId: due.tenantId,
            kind: NotificationKind.AccountNotice,
            text: linkEndingText(lastDayOf(due.worksUntil)),
            link: NOTIFICATION_LINKS.shopDetails,
            ownerOnly: true,
          });
        });
      } catch (error) {
        // One shop's trouble never stops the others'; the next tick tries it again.
        this.logger.error(`the shop link reminder ${due.id} was not sent: ${String(error)}`);
      }
    }
  }

  private async release(now: Date): Promise<void> {
    for (const due of await this.store.dueReleases(now)) {
      try {
        await this.store.inShop(due.tenantId, async (tx) => {
          await this.edge.links(tx, [due.slug]);
          await this.store.markReleased(tx, due.id, now);
        });
        this.cache.invalidateTenant(due.tenantId);
      } catch (error) {
        this.logger.error(`the old shop link ${due.id} was not released: ${String(error)}`);
      }
    }
  }
}
