import { Inject, Injectable, Logger } from '@nestjs/common';
import { NotificationKind, type Language } from '@lytronix/validators';
import { inLanguage } from '../../../common/i18n/bilingual';
import { PUSH_TEST_TEXT } from '../notification-words';
import type { Transaction } from '@lytronix/db';
import type { NotificationStore } from '../ports/notification-store';
import type { PhonePushProvider } from '../ports/phone-push-provider';
import type {
  PushMessage,
  PushOptions,
  PushOutcome,
  PushProvider,
  PushTarget,
} from '../ports/push-provider';
import {
  NOTIFICATION_STORE,
  NOTIFICATIONS_CLOCK,
  PHONE_PUSH_PROVIDER,
  PUSH_PROVIDER,
} from '../tokens';
import type { NotificationPushJob } from './notifications';

/** A subscription that failed this many pushes in a row is given up on and deleted. */
export const PUSH_FAILURES_BEFORE_REMOVAL = 10;
// A push still worth showing a day late; after that the bell has it.
const TTL_SECONDS = 24 * 60 * 60;
// The notices someone is waiting on are pushed at once; the rest may wait for a phone to wake (RFC 8030's urgency).
const URGENT: ReadonlySet<NotificationKind> = new Set([
  NotificationKind.OrderPlaced,
  NotificationKind.PaymentToVerify,
  NotificationKind.MoneyForClosedOrder,
]);

export interface PushResult {
  sent: number;
  gone: number;
  failed: number;
}

/** One place a push goes -- a browser or a phone -- and what is written down after each answer. */
interface PushPlace {
  failures: number;
  send(): Promise<PushOutcome>;
  pushed(tx: Transaction, at: Date): Promise<void>;
  failed(tx: Transaction): Promise<void>;
  remove(tx: Transaction): Promise<void>;
}

/**
 * NTF-02 (Phase 7 Slice 7.3): pushes one notification to every browser its person subscribed, in the language they chose
 * (Bangla until they choose). A browser the push service says is gone is deleted. A push that fails is counted against
 * its browser and not tried again: the bell already has the notice, and trying again could push it twice to the
 * browsers that took it. SELLER-APP-PLAN SA-8 (Slice SA.1): and to every phone the person's seller app is signed in on,
 * through Firebase, by the same rules -- while Lytro has a Firebase key.
 */
@Injectable()
export class PushSender {
  private readonly logger = new Logger('PushSender');

  constructor(
    @Inject(NOTIFICATION_STORE) private readonly store: NotificationStore,
    @Inject(PUSH_PROVIDER) private readonly provider: PushProvider,
    @Inject(PHONE_PUSH_PROVIDER) private readonly phones: PhonePushProvider,
    @Inject(NOTIFICATIONS_CLOCK) private readonly clock: () => Date,
  ) {}

  /** The key a browser subscribes with; null when push isn't set up. */
  get publicKey(): string | null {
    return this.provider.publicKey;
  }

  async send(job: NotificationPushJob): Promise<PushResult> {
    const found = await this.store.run(job.tenantId, (tx) =>
      this.store.findForPush(tx, job.tenantId, job.notificationId),
    );
    // Deleted by the nightly clean-up, or with its person, before its push went.
    if (!found) return { sent: 0, gone: 0, failed: 0 };
    const { notification, language } = found;
    const words = inLanguage(notification.words, language);
    const slug = await this.store.slugOf(job.tenantId);
    return this.pushTo(job.tenantId, notification.userId, {
      message: {
        title: words.title,
        body: words.body,
        url: this.urlOf(slug, notification.link),
        // NTF-02: its own, so a second new order doesn't silently replace the first on the phone.
        tag: notification.id,
        id: notification.id,
        // SA-31: what was ordered, beside the words; SA-8: the kind the seller app files it under.
        image: notification.imageUrl,
        kind: notification.kind,
      },
      options: {
        urgency: URGENT.has(notification.kind) ? 'high' : 'normal',
        ttlSeconds: TTL_SECONDS,
      },
    });
  }

  /** NTF-02: the test a person sends themselves, to each browser they subscribed. Not kept in the bell. */
  async test(tenantId: string, userId: string, language: Language): Promise<PushResult> {
    const slug = await this.store.slugOf(tenantId);
    const words = inLanguage(PUSH_TEST_TEXT, language);
    return this.pushTo(tenantId, userId, {
      message: {
        title: words.title,
        body: words.body,
        url: this.urlOf(slug, null),
        tag: 'test',
        id: null,
      },
      options: { urgency: 'normal', ttlSeconds: 60 * 60 },
    });
  }

  /**
   * LIVE-CHAT-PLAN LC-13: Lytro answered in the shop's chat while this person's dashboard may be closed. Not kept in the
   * bell; tapping it opens the dashboard straight into the chat. One tag, so a newer answer replaces the older one.
   */
  async chat(tenantId: string, userId: string, body: string): Promise<PushResult> {
    const slug = await this.store.slugOf(tenantId);
    return this.pushTo(tenantId, userId, {
      message: { title: 'Lytro', body, url: this.urlOf(slug, '?chat=open'), tag: 'chat', id: null },
      options: { urgency: 'high', ttlSeconds: 6 * 60 * 60 },
    });
  }

  private async pushTo(
    tenantId: string,
    userId: string,
    push: { message: PushMessage; options: PushOptions },
  ): Promise<PushResult> {
    const result: PushResult = { sent: 0, gone: 0, failed: 0 };
    const subscriptions = await this.store.run(tenantId, (tx) =>
      this.store.subscriptionsOf(tx, tenantId, userId),
    );
    for (const subscription of subscriptions) {
      const target: PushTarget = {
        endpoint: subscription.endpoint,
        p256dh: subscription.p256dh,
        auth: subscription.auth,
      };
      await this.deliver(tenantId, result, {
        failures: subscription.failures,
        send: () => this.provider.send(target, push.message, push.options),
        pushed: (tx, at) => this.store.markPushed(tx, tenantId, subscription.id, at),
        failed: (tx) => this.store.markPushFailure(tx, tenantId, subscription.id),
        remove: (tx) => this.store.removeSubscriptionById(tx, tenantId, subscription.id),
      });
    }
    // SA-8: no Firebase key yet, so the phones' tokens wait.
    if (!this.phones.enabled) return result;
    const { phones, unread } = await this.store.run(tenantId, async (tx) => ({
      phones: await this.store.phonesOf(tx, tenantId, userId),
      unread: await this.store.unreadCount(tx, tenantId, userId),
    }));
    // SELLER-APP-DESIGN §4: the icon's count rides on the alert, so it is right while the app is closed.
    const phoneOptions: PushOptions = { ...push.options, unread };
    for (const phone of phones) {
      await this.deliver(tenantId, result, {
        failures: phone.failures,
        send: () => this.phones.send(phone.token, push.message, phoneOptions),
        pushed: (tx, at) => this.store.markPhonePushed(tx, phone.id, at),
        failed: (tx) => this.store.markPhoneFailure(tx, phone.id),
        remove: (tx) => this.store.removePhoneById(tx, phone.id),
      });
    }
    return result;
  }

  /** One push to one browser or phone, and what its answer says of it. */
  private async deliver(tenantId: string, result: PushResult, place: PushPlace): Promise<void> {
    let answer: PushOutcome | null;
    try {
      answer = await place.send();
    } catch (error) {
      this.logger.warn(`a push could not be sent: ${(error as Error).message}`);
      answer = null;
    }
    // The push service having a bad moment says nothing about this browser, so it counts for nothing against it.
    if (answer !== null) {
      const heard = answer;
      await this.store.run(tenantId, async (tx) => {
        if (heard === 'sent') {
          await place.pushed(tx, this.clock());
        } else if (heard === 'gone' || place.failures + 1 >= PUSH_FAILURES_BEFORE_REMOVAL) {
          await place.remove(tx);
        } else {
          await place.failed(tx);
        }
      });
    }
    result[answer === 'sent' || answer === 'gone' ? answer : 'failed'] += 1;
  }

  /** The dashboard's path for the notice, inside the shop: `/<slug>/orders/<id>`, or the shop's home. */
  private urlOf(slug: string | null, link: string | null): string {
    if (slug === null) return '/';
    return `/${slug}${link ?? ''}`;
  }
}
