import { describe, expect, it } from 'vitest';
import type { SelectNotification, Transaction } from '@lytronix/db';
import {
  NotificationKind,
  OrderSource,
  newOrdersPushTag,
  type Language,
} from '@lytronix/validators';
import {
  newOrdersText,
  orderPlacedText,
  type NewOrderLine,
} from '../src/modules/notifications/notification-words';
import type { NotificationStore } from '../src/modules/notifications/ports/notification-store';
import type { PushMessage } from '../src/modules/notifications/ports/push-provider';
import { PushSender } from '../src/modules/notifications/services/push-sender';

// C-11g (the owner, 2026-12-13): while the seller app is closed, a shop's new orders are one notice, replaced as each
// arrives -- how many wait, a line for each of the newest three, then how many more; a single order keeps its own words.
// No database: the store, the browsers' push and the phones' are stand-ins.

const TENANT = '8a6e4c1e-0000-4000-8000-000000000001';
const SABRINA: NewOrderLine = {
  orderNumber: '261213-0009',
  customerName: 'সাবরিনা ইসলাম',
  grandTotal: '1570.00',
  firstItem: 'থ্রি-পিস – কোড ৫৫৪',
  locked: false,
};
const RUMANA: NewOrderLine = {
  orderNumber: '261213-0008',
  customerName: 'রুমানা আক্তার',
  grandTotal: '1320.00',
  firstItem: 'চিকনকারি কুর্তি',
  locked: false,
};
const NASRIN: NewOrderLine = {
  orderNumber: '261213-0007',
  customerName: 'নাসরিন হক',
  grandTotal: '980.00',
  firstItem: 'সুতি শাড়ি',
  locked: false,
};

describe('the one new-orders notice, in words (C-11g)', () => {
  it('counts three and names each, newest first, a line each', () => {
    const text = newOrdersText({ total: 3, newest: [SABRINA, RUMANA, NASRIN] });
    expect(text.bn.title).toBe('3টা নতুন অর্ডার');
    expect(text.bn.body.split('\n')).toEqual([
      'সাবরিনা ইসলাম · ৳1,570 · থ্রি-পিস – কোড ৫৫৪',
      'রুমানা আক্তার · ৳1,320 · চিকনকারি কুর্তি',
      'নাসরিন হক · ৳980 · সুতি শাড়ি',
    ]);
    expect(text.en.title).toBe('3 new orders');
    expect(text.en.body.split('\n')).toEqual([
      'সাবরিনা ইসলাম · 1,570 TK · থ্রি-পিস – কোড ৫৫৪',
      'রুমানা আক্তার · 1,320 TK · চিকনকারি কুর্তি',
      'নাসরিন হক · 980 TK · সুতি শাড়ি',
    ]);
  });

  it('names three of five, then says how many more', () => {
    const text = newOrdersText({ total: 5, newest: [SABRINA, RUMANA, NASRIN] });
    expect(text.bn.title).toBe('5টা নতুন অর্ডার');
    expect(text.bn.body.split('\n')).toHaveLength(4);
    expect(text.bn.body.split('\n').at(-1)).toBe('আরও 2টা');
    expect(text.en.title).toBe('5 new orders');
    expect(text.en.body.split('\n').at(-1)).toBe('2 more');
  });

  it('names a locked order by its number, never its customer, and leaves out what an order lacks', () => {
    const text = newOrdersText({
      total: 2,
      newest: [
        { ...SABRINA, locked: true },
        { ...RUMANA, customerName: null, firstItem: null },
      ],
    });
    expect(text.bn.body).not.toContain('সাবরিনা');
    expect(text.bn.body.split('\n')).toEqual([
      'অর্ডার 261213-0009 · ৳1,570 · থ্রি-পিস – কোড ৫৫৪',
      'একজন কাস্টমার · ৳1,320',
    ]);
    expect(text.en.body.split('\n')[0]).toBe('Order 261213-0009 · 1,570 TK · থ্রি-পিস – কোড ৫৫৪');
  });
});

/** The parts of the store a push reads, with the shop's waiting orders as each test sets them. */
class FakeStore {
  waiting = { total: 0, newest: [] as NewOrderLine[] };
  phones = [{ id: 'p-1', token: 'fcm-token', failures: 0 }];
  browsers: { id: string; endpoint: string; p256dh: string; auth: string; failures: number }[] = [
    { id: 'b-1', endpoint: 'https://push.example/1', p256dh: 'k', auth: 'a', failures: 0 },
  ];
  waitingAsked: { since: Date; limit: number }[] = [];
  language: Language | null = null;

  constructor(private readonly notification: SelectNotification) {}

  run<T>(_tenantId: string, work: (tx: Transaction) => Promise<T>): Promise<T> {
    return work({} as Transaction);
  }

  findForPush(): Promise<{ notification: SelectNotification; language: Language | null }> {
    return Promise.resolve({ notification: this.notification, language: this.language });
  }

  slugOf(): Promise<string> {
    return Promise.resolve('megh');
  }

  subscriptionsOf(): Promise<typeof this.browsers> {
    return Promise.resolve(this.browsers);
  }

  phonesOf(): Promise<typeof this.phones> {
    return Promise.resolve(this.phones);
  }

  unreadCount(): Promise<number> {
    return Promise.resolve(4);
  }

  waitingOrders(
    _tx: Transaction,
    _tenantId: string,
    since: Date,
    limit: number,
  ): Promise<typeof this.waiting> {
    this.waitingAsked.push({ since, limit });
    return Promise.resolve(this.waiting);
  }

  markPushed(): Promise<void> {
    return Promise.resolve();
  }

  markPhonePushed(): Promise<void> {
    return Promise.resolve();
  }
}

/** A push service that takes everything and keeps what it was given. */
class Taken {
  readonly publicKey = 'key';
  readonly enabled = true;
  readonly sent: PushMessage[] = [];

  send(_target: unknown, message: PushMessage): Promise<'sent'> {
    this.sent.push(message);
    return Promise.resolve('sent');
  }
}

const NOW = new Date('2026-12-13T04:42:00.000Z');

function setUp(): { store: FakeStore; browsers: Taken; phones: Taken; sender: PushSender } {
  const words = orderPlacedText({
    orderNumber: SABRINA.orderNumber,
    customerName: SABRINA.customerName,
    grandTotal: SABRINA.grandTotal,
    source: OrderSource.Storefront,
  });
  const notification = {
    id: 'n-9',
    tenantId: TENANT,
    userId: 'u-1',
    kind: NotificationKind.OrderPlaced,
    words,
    link: '/orders/o-9',
    imageUrl: 'https://media.lytro.app/t/1/p.thumb.webp',
  } as unknown as SelectNotification;
  const store = new FakeStore(notification);
  const browsers = new Taken();
  const phones = new Taken();
  const sender = new PushSender(store as unknown as NotificationStore, browsers, phones, () => NOW);
  return { store, browsers, phones, sender };
}

describe("the phones' one notice for a shop's new orders (C-11g)", () => {
  it("counts and lists the waiting orders under the shop's one tag, and opens কনফার্ম বাকি", async () => {
    const { store, browsers, phones, sender } = setUp();
    store.waiting = { total: 5, newest: [SABRINA, RUMANA, NASRIN] };
    await sender.send({ tenantId: TENANT, notificationId: 'n-9', newOrder: true });
    const [phone] = phones.sent;
    expect(phone).toMatchObject({
      title: '5টা নতুন অর্ডার',
      url: '/megh/orders?tab=pending',
      tag: newOrdersPushTag(TENANT),
      image: null,
      kind: NotificationKind.OrderPlaced,
    });
    expect(phone?.body.split('\n').at(-1)).toBe('আরও 2টা');
    // The last 24 hours, the newest three.
    expect(store.waitingAsked).toEqual([
      { since: new Date(NOW.getTime() - 24 * 60 * 60 * 1000), limit: 3 },
    ]);
    // A browser keeps a notice per order: one replaced there would come silently.
    expect(browsers.sent[0]).toMatchObject({ tag: 'n-9', url: '/megh/orders/o-9' });
  });

  it("is in the person's own language", async () => {
    const { store, phones, sender } = setUp();
    store.language = 'en';
    store.waiting = { total: 3, newest: [SABRINA, RUMANA, NASRIN] };
    await sender.send({ tenantId: TENANT, notificationId: 'n-9', newOrder: true });
    expect(phones.sent[0]?.title).toBe('3 new orders');
  });

  it("keeps one order's own words, still under the shop's tag so the next replaces it", async () => {
    const { store, phones, sender } = setUp();
    store.waiting = { total: 1, newest: [SABRINA] };
    await sender.send({ tenantId: TENANT, notificationId: 'n-9', newOrder: true });
    expect(phones.sent[0]).toMatchObject({
      title: `নতুন অর্ডার ${SABRINA.orderNumber}`,
      url: '/megh/orders/o-9',
      tag: newOrdersPushTag(TENANT),
      image: 'https://media.lytro.app/t/1/p.thumb.webp',
    });
  });

  it('leaves any other notice as it was, and reads no orders for it', async () => {
    const { store, phones, sender } = setUp();
    store.waiting = { total: 4, newest: [SABRINA, RUMANA, NASRIN] };
    await sender.send({ tenantId: TENANT, notificationId: 'n-9' });
    expect(phones.sent[0]).toMatchObject({ tag: 'n-9', url: '/megh/orders/o-9' });
    expect(store.waitingAsked).toEqual([]);
  });

  it('reads no orders for a person without a phone', async () => {
    const { store, phones, sender } = setUp();
    store.phones = [];
    await sender.send({ tenantId: TENANT, notificationId: 'n-9', newOrder: true });
    expect(phones.sent).toEqual([]);
    expect(store.waitingAsked).toEqual([]);
  });
});
