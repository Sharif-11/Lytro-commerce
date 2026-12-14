import { Inject, Injectable, Logger } from '@nestjs/common';
import { LiveBus, type ShopEvent } from './live-bus';

/**
 * The owner, 2026-12-13 (C-11d…C-11g): tells a shop's open screens -- the dashboard and the seller app -- that an order
 * was placed or changed, or that the bell has something new, once the change has committed. Never throws: a screen
 * that misses it reads as it always has, so a write never fails for it.
 */
@Injectable()
export class ShopLive {
  private readonly logger = new Logger('ShopLive');

  constructor(@Inject(LiveBus) private readonly bus: Pick<LiveBus, 'publish'>) {}

  /** A shopper's order: Home's stack, the orders and the bell read again, with the new-order sound. */
  orderPlaced(tenantId: string, orderId: string): Promise<void> {
    return this.tell({ type: 'order-placed', tenantId, orderId });
  }

  /** An order made by hand or changed: the lists read again, quietly. */
  orderChanged(tenantId: string, orderId: string): Promise<void> {
    return this.tell({ type: 'order-changed', tenantId, orderId });
  }

  /** A new notice in the bell for someone in the shop. */
  bell(tenantId: string): Promise<void> {
    return this.tell({ type: 'bell', tenantId });
  }

  private async tell(event: ShopEvent): Promise<void> {
    try {
      await this.bus.publish(event);
    } catch (error) {
      this.logger.warn(`a shop's ${event.type} wasn't told live: ${(error as Error).message}`);
    }
  }
}
