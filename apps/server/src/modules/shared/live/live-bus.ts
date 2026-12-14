import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import type { Redis } from 'ioredis';
import type { ChatMessageView, ChatReaderKind } from '@lytronix/validators';
import { LIMITS_REDIS } from '../limits/tokens';

/** What one process tells every process with a live connection of a shop's chat (LC-3, §6). */
export type ChatEvent =
  | { type: 'message'; tenantId: string; shopName: string; message: ChatMessageView }
  | { type: 'read'; tenantId: string; readerKind: ChatReaderKind; readerId: string }
  | { type: 'closed'; tenantId: string };

/**
 * The owner, 2026-12-13 (C-11d…C-11g): what a shop's own screens hear besides its chat -- a shopper's order placed, an
 * order made by hand or changed, a new notice in the bell. Only IDs: each screen reads the rest over HTTPS.
 */
export type ShopEvent =
  | { type: 'order-placed'; tenantId: string; orderId: string }
  | { type: 'order-changed'; tenantId: string; orderId: string }
  | { type: 'bell'; tenantId: string };

export type LiveEvent = ChatEvent | ShopEvent;

export type LiveListener = (event: LiveEvent) => void;

// The chat's own channel since LC-3: a release before the live orders listens on it too, so during a deploy both
// releases' processes still hear each other's chat (an event of a type a process doesn't know, it leaves alone).
const CHANNEL = 'lytro:chat';

/**
 * LC-3, §6, and the live orders (2026-12-13): the live connection's fan-out. Two API containers, each with several
 * workers, and the job worker all write messages and orders; each process holds only its own sockets. So every event
 * goes through one Redis channel that every process with sockets listens on -- the Redis already running, never the
 * database. Without REDIS_URL (development, tests) or while Redis doesn't answer, an event still reaches this process's
 * own sockets.
 */
@Injectable()
export class LiveBus implements OnModuleDestroy {
  private readonly logger = new Logger('LiveBus');
  private readonly listeners = new Set<LiveListener>();
  private subscriber: Redis | null = null;

  constructor(@Inject(LIMITS_REDIS) private readonly redis: Redis | null) {}

  async publish(event: LiveEvent): Promise<void> {
    if (this.redis !== null) {
      try {
        await this.redis.publish(CHANNEL, JSON.stringify(event));
        return;
      } catch (error) {
        this.logger.warn(`a live event went to this process only: ${(error as Error).message}`);
      }
    }
    this.deliver(event);
  }

  /** A process with sockets listens; one Redis connection of its own, in subscriber mode. */
  listen(listener: LiveListener): void {
    this.listeners.add(listener);
    if (this.redis === null || this.subscriber !== null) return;
    const subscriber = this.redis.duplicate({
      enableOfflineQueue: true,
      commandTimeout: undefined,
    });
    this.subscriber = subscriber;
    subscriber.on('message', (channel: string, payload: string) => {
      if (channel !== CHANNEL) return;
      try {
        this.deliver(JSON.parse(payload) as LiveEvent);
      } catch (error) {
        this.logger.warn(`a live event could not be read: ${(error as Error).message}`);
      }
    });
    void subscriber.subscribe(CHANNEL).catch((error: unknown) => {
      this.logger.warn(`the live channel could not be joined yet: ${(error as Error).message}`);
    });
  }

  onModuleDestroy(): void {
    this.listeners.clear();
    this.subscriber?.disconnect();
    this.subscriber = null;
  }

  private deliver(event: LiveEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch (error) {
        this.logger.warn(`a live listener failed: ${(error as Error).message}`);
      }
    }
  }
}
