import { describe, expect, it, vi } from 'vitest';
import type { io } from 'socket.io-client';
import { CHAT_SOCKET_PATH, newOrdersPushTag, ShopSocketEvent } from '@lytronix/validators/common';

// The live orders (the owner, 2026-12-13, C-11d…C-11g): the rules behind Home's stack, the live connection and the one
// new-orders notice, as the screens use them.
vi.mock('../src/i18n', () => ({ currentLanguage: () => 'bn' }));

const { flipped, orderStackOf, stackActions } = await import('../src/hub/rules');
const { routeOf } = await import('../src/hub/links');
const { hw } = await import('../src/hub/words');
const alerts = await import('../src/push/new-order-alerts');
const { ShopLive } = await import('../src/push/shop-live');

const SHOP = '8a6e4c1e-0000-4000-8000-000000000001';
const owner = { isOwner: true, permissions: [] };

describe("C-11d: Home's stack of the orders waiting for confirmation", () => {
  it('draws nothing for none, the single card for one, and edges with "+N" for more', () => {
    expect(orderStackOf([], 0, 0)).toBeNull();
    expect(orderStackOf(['a'], 1, 0)).toEqual({ top: 'a', at: 0, edges: 0, more: 0 });
    expect(orderStackOf(['a', 'b'], 2, 0)).toEqual({ top: 'a', at: 0, edges: 1, more: 1 });
    expect(orderStackOf(['a', 'b', 'c', 'd'], 4, 0)).toEqual({
      top: 'a',
      at: 0,
      edges: 2,
      more: 3,
    });
  });

  it('counts every waiting order in the pill, the ones not read too', () => {
    expect(orderStackOf(['a', 'b', 'c'], 25, 0)?.more).toBe(24);
    // A count read before the newest arrived never says fewer than are on the stack.
    expect(orderStackOf(['a', 'b', 'c'], 2, 0)?.more).toBe(2);
  });

  it('flips through on a swipe, wrapping round, and keeps the place when the top one is confirmed', () => {
    expect(flipped(0, 4, 'next')).toBe(1);
    expect(flipped(3, 4, 'next')).toBe(0);
    expect(flipped(0, 4, 'back')).toBe(3);
    expect(flipped(0, 0, 'next')).toBe(0);
    // C-11f: the second was on top and confirmed; the next older lifts into its place.
    expect(orderStackOf(['a', 'c', 'd'], 3, 1)?.top).toBe('c');
    // The last one confirmed: the newest comes back on top.
    expect(orderStackOf(['a', 'b'], 2, 2)?.top).toBe('a');
  });

  it("offers কল and কনফার্ম by the viewer's own permissions (case 9)", () => {
    const order = { customerPhone: '01711234567', access: 'open' as const };
    expect(stackActions(order, owner)).toEqual({ call: true, confirm: true });
    expect(stackActions(order, { isOwner: false, permissions: ['orders:read'] })).toEqual({
      call: false,
      confirm: false,
    });
    expect(
      stackActions(order, { isOwner: false, permissions: ['orders:read', 'orders:manage'] }),
    ).toEqual({ call: true, confirm: true });
    expect(stackActions({ customerPhone: null, access: 'open' }, owner).call).toBe(false);
    expect(stackActions({ customerPhone: '01711234567', access: 'locked' }, owner)).toEqual({
      call: false,
      confirm: false,
    });
  });

  it('says "+N টি আরও" with Latin digits, and the glowing line', () => {
    expect(hw('stackMore', { count: 3 })).toBe('+3টি আরও');
    expect(hw('justNewOrder')).toBe('এইমাত্র নতুন অর্ডার!');
  });
});

describe("C-11e, C-11g: a new order's push while the app is open, and the one notice", () => {
  it("knows the shop's new-orders push by its tag", () => {
    expect(
      alerts.isNewOrdersPush({ tag: newOrdersPushTag(SHOP), url: '/megh/orders?tab=pending' }),
    ).toBe(true);
    expect(alerts.isNewOrdersPush({ tag: 'chat', url: '/megh?chat=open' })).toBe(false);
    expect(alerts.isNewOrdersPush({ tag: 'n-1', kind: 'order_placed' })).toBe(false);
    expect(alerts.isNewOrdersPush(null)).toBe(false);
  });

  it('shows no banner and keeps nothing in the list; it rings only when the live connection did not', () => {
    expect(alerts.newOrderAlertLook(true)).toEqual({
      shouldPlaySound: false,
      shouldSetBadge: false,
      shouldShowBanner: false,
      shouldShowList: false,
    });
    expect(alerts.newOrderAlertLook(false)).toMatchObject({
      shouldPlaySound: true,
      shouldShowBanner: false,
      shouldShowList: false,
    });
    expect(alerts.isNewOrderRing({ ring: alerts.NEW_ORDER_RING })).toBe(true);
    expect(alerts.isNewOrderRing({ tag: 'chat' })).toBe(false);
  });

  it('finds the new-orders notices to clear, shown open or closed, and leaves the rest', () => {
    const tag = newOrdersPushTag(SHOP);
    const closed = `expo-notifications://foreign_notifications?tag=${encodeURIComponent(tag)}&id=0`;
    expect(
      alerts.newOrdersNoticeIds([
        tag,
        closed,
        'chat',
        'expo-notifications://foreign_notifications?tag=chat&id=0',
        'expo-notifications://foreign_notifications?id=7',
      ]),
    ).toEqual([tag, closed]);
  });

  it('tells each listener of a new order pushed while open, until it leaves', () => {
    const news = new alerts.NewOrderAlerts();
    const heard: number[] = [];
    const off = news.listen((at) => heard.push(at));
    news.arrived(1);
    off();
    news.arrived(2);
    expect(heard).toEqual([1]);
  });

  it('opens Orders on কনফার্ম বাকি from the notice, and any tab a link names', () => {
    expect(routeOf('megh', '/megh/orders?tab=pending')).toEqual({
      screen: 'Orders',
      tab: 'pending',
    });
    expect(routeOf('megh', '/megh/orders?tab=shipped')).toEqual({
      screen: 'Orders',
      tab: 'shipped',
    });
    expect(routeOf('megh', '/megh/orders?tab=nonsense')).toEqual({ screen: 'Orders' });
    expect(routeOf('megh', '/megh/orders')).toEqual({ screen: 'Orders' });
  });
});

/** A socket as socket.io-client gives one, played by the test. */
class FakeSocket {
  readonly handlers = new Map<string, (payload?: unknown) => void>();
  disconnected = false;

  on(name: string, handler: (payload?: unknown) => void): this {
    this.handlers.set(name, handler);
    return this;
  }

  fire(name: string, payload?: unknown): void {
    this.handlers.get(name)?.(payload);
  }

  removeAllListeners(): this {
    this.handlers.clear();
    return this;
  }

  disconnect(): this {
    this.disconnected = true;
    return this;
  }
}

describe("the app's live connection (C-11e)", () => {
  it("opens the dashboard's socket for the shop and tells of orders, the bell and its state", () => {
    const socket = new FakeSocket();
    const opened: unknown[] = [];
    const open = ((host: string, options: unknown) => {
      opened.push([host, options]);
      return socket;
    }) as unknown as typeof io;
    const live = new ShopLive('https://app.lytro.app', open);
    const heard: string[] = [];
    live.connect('megh', {
      onOrderPlaced: (id) => heard.push(`placed ${id}`),
      onOrderChanged: (id) => heard.push(`changed ${id}`),
      onBell: () => heard.push('bell'),
      onState: (up) => heard.push(up ? 'up' : 'down'),
    });
    expect(opened).toEqual([
      [
        'https://app.lytro.app',
        expect.objectContaining({
          path: CHAT_SOCKET_PATH,
          transports: ['websocket'],
          auth: { side: 'shop', shop: 'megh' },
        }),
      ],
    ]);
    socket.fire('connect');
    socket.fire(ShopSocketEvent.OrderPlaced, { orderId: 'o-1' });
    socket.fire(ShopSocketEvent.OrderChanged, { orderId: 'o-2' });
    socket.fire(ShopSocketEvent.Bell, {});
    socket.fire('connect_error');
    expect(heard).toEqual(['up', 'placed o-1', 'changed o-2', 'bell', 'down']);
    live.close();
    expect(socket.disconnected).toBe(true);
  });
});
