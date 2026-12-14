import { describe, expect, it } from 'vitest';
import type { io } from 'socket.io-client';
import { CHAT_SOCKET_PATH, ChatSocketEvent, ShopSocketEvent } from '@lytronix/validators';
import { ShopConnection } from '../src/lib/shop-connection';

/** A socket as socket.io-client gives one, played by the test: it keeps its handlers and fires them on cue. */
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

function connection(): { live: ShopConnection; socket: FakeSocket; options: unknown[] } {
  const socket = new FakeSocket();
  const options: unknown[] = [];
  const open = ((given: unknown) => {
    options.push(given);
    return socket;
  }) as unknown as typeof io;
  return { live: new ShopConnection(open), socket, options };
}

// The live orders (the owner, 2026-12-13), case 7: one live connection per tab, shared by the chat and the orders.
describe("the shop's live connection (LC-3, the live orders)", () => {
  it("opens the shop's socket, WebSocket only, with the shop the page names", () => {
    const { live, options } = connection();
    live.connect('megh');
    expect(options).toEqual([
      expect.objectContaining({
        path: CHAT_SOCKET_PATH,
        transports: ['websocket'],
        auth: { side: 'shop', shop: 'megh' },
      }),
    ]);
  });

  it('tells every listener what it takes: orders, the bell, the chat and whether it is open', () => {
    const { live, socket } = connection();
    const heard: string[] = [];
    live.listen({
      onOrderPlaced: (id) => heard.push(`placed ${id}`),
      onOrderChanged: (id) => heard.push(`changed ${id}`),
      onBell: () => heard.push('bell'),
      onState: (up) => heard.push(up ? 'up' : 'down'),
    });
    live.listen({ onMessage: () => heard.push('chat'), onClosed: () => heard.push('closed') });
    live.connect('megh');
    socket.fire('connect');
    expect(live.connected).toBe(true);
    socket.fire(ShopSocketEvent.OrderPlaced, { orderId: 'o-1' });
    socket.fire(ShopSocketEvent.OrderChanged, { orderId: 'o-2' });
    socket.fire(ShopSocketEvent.Bell, {});
    socket.fire(ChatSocketEvent.Message, { id: 'm-1' });
    socket.fire(ChatSocketEvent.Closed, {});
    socket.fire('disconnect');
    expect(heard).toEqual(['up', 'placed o-1', 'changed o-2', 'bell', 'chat', 'closed', 'down']);
    expect(live.connected).toBe(false);
  });

  it('stops telling a listener that left, and says it is down once closed', () => {
    const { live, socket } = connection();
    const heard: string[] = [];
    const off = live.listen({ onBell: () => heard.push('bell') });
    live.listen({ onState: (up) => heard.push(up ? 'up' : 'down') });
    live.connect('megh');
    socket.fire('connect');
    off();
    socket.fire(ShopSocketEvent.Bell, {});
    live.close();
    expect(heard).toEqual(['up', 'down']);
    expect(socket.disconnected).toBe(true);
  });
});
