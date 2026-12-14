import { io, type Socket } from 'socket.io-client';
import {
  CHAT_SOCKET_PATH,
  ChatSocketEvent,
  ShopSocketEvent,
  type ChatMessageView,
  type ShopOrderEvent,
} from '@lytronix/validators';

/** What the shop's live connection tells the page. */
export interface ShopConnectionEvents {
  /** A new message in the shop's chat with Lytro (sent only while the shop has the chat). */
  onMessage: (message: ChatMessageView) => void;
  /** The chat was switched off for the shop (LC-2): close it. The connection stays for the orders. */
  onClosed: () => void;
  /** A shopper placed an order (the live orders, 2026-12-13). */
  onOrderPlaced: (orderId: string) => void;
  /** An order was made by hand or changed. */
  onOrderChanged: (orderId: string) => void;
  /** Someone in the shop has a new notice in the bell. */
  onBell: () => void;
  /** Whether the socket is open now; while it isn't, the page reads as it always has. */
  onState: (connected: boolean) => void;
}

/** One part of the page listening: the events it takes. */
export type ShopConnectionListener = Partial<ShopConnectionEvents>;

/**
 * LC-3, §6, and the live orders (the owner, 2026-12-13): the shop's one live connection per tab -- every shop's now, its
 * chat's or not -- shared by the chat and the orders. WebSocket only; the session cookie and the shop the page names are
 * the handshake. It only tells; it reconnects by itself, and the page reads what it missed when it comes back (onState).
 */
export class ShopConnection {
  private socket: Socket | null = null;
  private readonly listeners = new Set<ShopConnectionListener>();
  private up = false;

  constructor(private readonly open: typeof io = io) {}

  /** Whether the socket is open now. */
  get connected(): boolean {
    return this.up;
  }

  connect(slug: string): void {
    this.close();
    const socket = this.open({
      path: CHAT_SOCKET_PATH,
      transports: ['websocket'],
      withCredentials: true,
      auth: { side: 'shop', shop: slug },
      reconnectionDelay: 2_000,
      reconnectionDelayMax: 30_000,
    });
    socket.on('connect', () => {
      this.state(true);
    });
    socket.on('disconnect', () => {
      this.state(false);
    });
    socket.on('connect_error', () => {
      this.state(false);
    });
    socket.on(ChatSocketEvent.Message, (message: ChatMessageView) => {
      this.each((listener) => listener.onMessage?.(message));
    });
    socket.on(ChatSocketEvent.Closed, () => {
      this.each((listener) => listener.onClosed?.());
    });
    socket.on(ShopSocketEvent.OrderPlaced, (event: ShopOrderEvent) => {
      this.each((listener) => listener.onOrderPlaced?.(event.orderId));
    });
    socket.on(ShopSocketEvent.OrderChanged, (event: ShopOrderEvent) => {
      this.each((listener) => listener.onOrderChanged?.(event.orderId));
    });
    socket.on(ShopSocketEvent.Bell, () => {
      this.each((listener) => listener.onBell?.());
    });
    this.socket = socket;
  }

  /** A part of the page listens until the answer is called. */
  listen(listener: ShopConnectionListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  close(): void {
    this.socket?.removeAllListeners();
    this.socket?.disconnect();
    this.socket = null;
    if (this.up) this.state(false);
  }

  private state(connected: boolean): void {
    this.up = connected;
    this.each((listener) => listener.onState?.(connected));
  }

  private each(tell: (listener: ShopConnectionListener) => void): void {
    for (const listener of [...this.listeners]) tell(listener);
  }
}
