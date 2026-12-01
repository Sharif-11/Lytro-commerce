import { Inject, Injectable } from '@nestjs/common';
import type { PhonePushSubscriptionInput, PushSubscriptionInput } from '@lytronix/validators';
import type { NotificationStore } from '../ports/notification-store';
import { NOTIFICATION_STORE } from '../tokens';

const USER_AGENT_MAX = 300;

/** SA-8: the signed-in session a phone's token belongs to. */
export interface PhoneSession {
  id: string;
  subscriberId: string;
}

/**
 * NTF-02 (Phase 7 Slice 7.3): a person's browsers subscribed to push. Subscribing a browser again takes its new keys;
 * unsubscribing one it never had changes nothing. SELLER-APP-PLAN SA-8 (Slice SA.1): and the phones their seller app is
 * signed in on, each by the token Firebase gave it, held by the session that sent it -- so it hears every shop the
 * person belongs to, and goes when that session ends.
 */
@Injectable()
export class NotificationSubscriptions {
  constructor(@Inject(NOTIFICATION_STORE) private readonly store: NotificationStore) {}

  subscribe(
    tenantId: string,
    userId: string,
    input: PushSubscriptionInput,
    userAgent: string | null,
  ): Promise<void> {
    return this.store.run(tenantId, (tx) =>
      this.store.upsertSubscription(tx, {
        tenantId,
        userId,
        endpoint: input.endpoint,
        p256dh: input.keys.p256dh,
        auth: input.keys.auth,
        userAgent: userAgent === null ? null : userAgent.slice(0, USER_AGENT_MAX),
      }),
    );
  }

  /** NTF-02: whether that browser is subscribed for this person in this shop, whoever else's it has been. */
  holds(tenantId: string, userId: string, endpoint: string): Promise<boolean> {
    return this.store.run(tenantId, (tx) =>
      this.store.holdsSubscription(tx, tenantId, userId, endpoint),
    );
  }

  /** Whether that browser was subscribed. */
  unsubscribe(tenantId: string, userId: string, endpoint: string): Promise<boolean> {
    return this.store.run(tenantId, (tx) =>
      this.store.removeSubscription(tx, tenantId, userId, endpoint),
    );
  }

  /** SA-8: keeps the phone's token for this session; the same token sent by another session moves to it. */
  subscribePhone(
    tenantId: string,
    session: PhoneSession,
    input: PhonePushSubscriptionInput,
  ): Promise<void> {
    return this.store.run(tenantId, (tx) =>
      this.store.upsertPhone(tx, {
        token: input.token,
        sessionId: session.id,
        appVersion: input.appVersion ?? null,
      }),
    );
  }

  /** SA-8: whether this person's seller app on that phone is signed in to push. */
  holdsPhone(tenantId: string, subscriberId: string, token: string): Promise<boolean> {
    return this.store.run(tenantId, (tx) => this.store.holdsPhone(tx, token, subscriberId));
  }

  /** SA-8: stops pushing to that phone (the app's alerts switched off); whether it was. */
  unsubscribePhone(tenantId: string, subscriberId: string, token: string): Promise<boolean> {
    return this.store.run(tenantId, (tx) => this.store.removePhone(tx, token, subscriberId));
  }
}
