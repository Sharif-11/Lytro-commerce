import { Inject, Injectable } from '@nestjs/common';
import {
  NotificationRepository,
  OrderRepository,
  PhonePushTokenRepository,
  PushSubscriptionRepository,
  TenantRepository,
  TransactionRunner,
  type NewNotification,
  type NewPhonePushToken,
  type NewPushSubscription,
  type PhonePushTarget,
  type NotificationRecipient,
  type SelectNotification,
  type SelectPushSubscription,
  type Transaction,
} from '@lytronix/db';
import {
  OrderAccess,
  OrderStatus,
  type Language,
  type NotificationKind,
} from '@lytronix/validators';
import type { NewOrderLine } from '../../modules/notifications/notification-words';
import type { NotificationStore } from '../../modules/notifications/ports/notification-store';
import { DatabaseService } from '../database.service';

/** NTF-01 to NTF-04: notifications, switches and push subscriptions, through their repositories. */
@Injectable()
export class DrizzleNotificationStore implements NotificationStore {
  constructor(
    @Inject(DatabaseService) private readonly database: Pick<DatabaseService, 'handle'>,
    @Inject(TransactionRunner) private readonly transactions: TransactionRunner,
    @Inject(NotificationRepository) private readonly notifications: NotificationRepository,
    @Inject(PushSubscriptionRepository) private readonly subscriptions: PushSubscriptionRepository,
    @Inject(PhonePushTokenRepository) private readonly phones: PhonePushTokenRepository,
    @Inject(TenantRepository) private readonly tenants: TenantRepository,
    @Inject(OrderRepository) private readonly orders: OrderRepository,
  ) {}

  run<T>(tenantId: string, work: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.transactions.run(this.database.handle.db, async (tx) => {
      await this.transactions.setTenantContext(tx, tenantId);
      return work(tx);
    });
  }

  recipients(
    tx: Transaction,
    tenantId: string,
    input: { permission: string | null; kind: NotificationKind; switchable: boolean },
  ): Promise<NotificationRecipient[]> {
    return this.notifications.recipients(tx, tenantId, input);
  }

  ownerUserId(tx: Transaction, tenantId: string): Promise<string | null> {
    return this.notifications.ownerUserId(tx, tenantId);
  }

  insertMany(
    tx: Transaction,
    tenantId: string,
    rows: readonly NewNotification[],
  ): Promise<{ id: string; userId: string }[]> {
    return this.notifications.insertMany(tx, tenantId, rows);
  }

  list(
    tx: Transaction,
    tenantId: string,
    userId: string,
    page: { limit: number; before?: string | undefined },
  ): Promise<SelectNotification[]> {
    return this.notifications.list(tx, tenantId, userId, page);
  }

  unreadCount(tx: Transaction, tenantId: string, userId: string): Promise<number> {
    return this.notifications.unreadCount(tx, tenantId, userId);
  }

  markRead(
    tx: Transaction,
    tenantId: string,
    userId: string,
    which: readonly string[] | 'all',
    at: Date,
  ): Promise<number> {
    return this.notifications.markRead(tx, tenantId, userId, which, at);
  }

  findForPush(
    tx: Transaction,
    tenantId: string,
    id: string,
  ): Promise<{ notification: SelectNotification; language: Language | null } | null> {
    return this.notifications.findForPush(tx, tenantId, id);
  }

  purgeBefore(tx: Transaction, tenantId: string, before: Date): Promise<number> {
    return this.notifications.purgeBefore(tx, tenantId, before);
  }

  offKinds(tx: Transaction, tenantId: string, userId: string): Promise<NotificationKind[]> {
    return this.notifications.offKinds(tx, tenantId, userId);
  }

  setOff(
    tx: Transaction,
    tenantId: string,
    userId: string,
    kinds: readonly NotificationKind[],
  ): Promise<void> {
    return this.notifications.setOff(tx, tenantId, userId, kinds);
  }

  listShopIds(): Promise<string[]> {
    return this.tenants.listLiveIds(this.database.handle.db);
  }

  async slugOf(tenantId: string): Promise<string | null> {
    return (await this.tenants.findSummaryById(this.database.handle.db, tenantId))?.slug ?? null;
  }

  shopsOwnedByEmail(email: string): Promise<string[]> {
    return this.notifications.shopsOwnedByEmail(this.database.handle.db, email);
  }

  upsertSubscription(tx: Transaction, row: NewPushSubscription): Promise<void> {
    return this.subscriptions.upsert(tx, row);
  }

  removeSubscription(
    tx: Transaction,
    tenantId: string,
    userId: string,
    endpoint: string,
  ): Promise<boolean> {
    return this.subscriptions.remove(tx, tenantId, userId, endpoint);
  }

  holdsSubscription(
    tx: Transaction,
    tenantId: string,
    userId: string,
    endpoint: string,
  ): Promise<boolean> {
    return this.subscriptions.holds(tx, tenantId, userId, endpoint);
  }

  subscriptionsOf(
    tx: Transaction,
    tenantId: string,
    userId: string,
  ): Promise<SelectPushSubscription[]> {
    return this.subscriptions.listForUser(tx, tenantId, userId);
  }

  removeSubscriptionById(tx: Transaction, tenantId: string, id: string): Promise<void> {
    return this.subscriptions.removeById(tx, tenantId, id);
  }

  markPushed(tx: Transaction, tenantId: string, id: string, at: Date): Promise<void> {
    return this.subscriptions.markPushed(tx, tenantId, id, at);
  }

  markPushFailure(tx: Transaction, tenantId: string, id: string): Promise<void> {
    return this.subscriptions.markFailure(tx, tenantId, id);
  }

  upsertPhone(tx: Transaction, row: NewPhonePushToken): Promise<void> {
    return this.phones.upsert(tx, row);
  }

  holdsPhone(tx: Transaction, token: string, subscriberId: string): Promise<boolean> {
    return this.phones.holds(tx, token, subscriberId);
  }

  removePhone(tx: Transaction, token: string, subscriberId: string): Promise<boolean> {
    return this.phones.remove(tx, token, subscriberId);
  }

  phonesOf(tx: Transaction, tenantId: string, userId: string): Promise<PhonePushTarget[]> {
    return this.phones.listForUser(tx, tenantId, userId);
  }

  removePhoneById(tx: Transaction, id: string): Promise<void> {
    return this.phones.removeById(tx, id);
  }

  markPhonePushed(tx: Transaction, id: string, at: Date): Promise<void> {
    return this.phones.markPushed(tx, id, at);
  }

  markPhoneFailure(tx: Transaction, id: string): Promise<void> {
    return this.phones.markFailure(tx, id);
  }

  // C-11g: the list's own page of pending orders (the app's কনফার্ম বাকি tab), so the notice counts what the tab shows.
  async waitingOrders(
    tx: Transaction,
    tenantId: string,
    since: Date,
    limit: number,
  ): Promise<{ total: number; newest: NewOrderLine[] }> {
    const page = await this.orders.listOrders(
      tx,
      tenantId,
      {
        status: OrderStatus.Pending,
        paymentStatus: null,
        fulfillmentStatus: null,
        source: null,
        cancelReason: null,
        from: since,
        before: null,
        search: null,
        customerId: null,
        holdingVariantId: null,
        attention: false,
      },
      { offset: 0, limit },
    );
    return {
      total: page.total,
      newest: page.rows.map((row) => ({
        orderNumber: row.orderNumber,
        customerName: row.customerName,
        grandTotal: row.grandTotal,
        firstItem: row.firstItem,
        locked: row.access === OrderAccess.Locked,
      })),
    };
  }
}
