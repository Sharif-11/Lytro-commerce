import { io, type Socket } from 'socket.io-client';
import {
  CHAT_SOCKET_PATH,
  ShopSocketEvent,
  type ShopOrderEvent,
} from '@lytronix/validators/common';

/** What the shop's live connection tells the app. */
export interface ShopLiveEvents {
  /** A shopper placed an order: Home's stack takes it on top, with the new-order sound (C-11e). */
  onOrderPlaced: (orderId: string) => void;
  /** An order was made by hand or changed: the stack and the lists read again, quietly. */
  onOrderChanged: (orderId: string) => void;
  /** The bell has something new: its count reads again. */
  onBell: () => void;
  /** Whether it is open now; each time it opens, the screens read what they may have missed. */
  onState: (connected: boolean) => void;
}

/**
 * The live orders (the owner, 2026-12-13): the shop's live connection while the app is in front -- the dashboard's own
 * (CHAT_SOCKET_PATH under the dashboard's host, WebSocket only). Its handshake is the app's session: Android's WebSocket
 * sends the app's cookies and the host's origin, as the dashboard's tab does. It only tells (IDs only); every read and
 * write stays HTTPS. It reconnects by itself; while it can't, the screens read as before (on focus, pull to refresh), and
 * Firebase's push still tells the app in the background.
 */
export class ShopLive {
  private socket: Socket | null = null;

  constructor(
    private readonly host: string,
    private readonly open: typeof io = io,
  ) {}

  connect(slug: string, events: ShopLiveEvents): void {
    this.close();
    const socket = this.open(this.host, {
      path: CHAT_SOCKET_PATH,
      transports: ['websocket'],
      auth: { side: 'shop', shop: slug },
      reconnectionDelay: 2_000,
      reconnectionDelayMax: 30_000,
    });
    socket.on('connect', () => {
      events.onState(true);
    });
    socket.on('disconnect', () => {
      events.onState(false);
    });
    socket.on('connect_error', () => {
      events.onState(false);
    });
    socket.on(ShopSocketEvent.OrderPlaced, (event: ShopOrderEvent) => {
      events.onOrderPlaced(event.orderId);
    });
    socket.on(ShopSocketEvent.OrderChanged, (event: ShopOrderEvent) => {
      events.onOrderChanged(event.orderId);
    });
    socket.on(ShopSocketEvent.Bell, () => {
      events.onBell();
    });
    this.socket = socket;
  }

  close(): void {
    this.socket?.removeAllListeners();
    this.socket?.disconnect();
    this.socket = null;
  }
}
