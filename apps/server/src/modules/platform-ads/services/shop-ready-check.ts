import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Transaction } from '@lytronix/db';
import type { PlatformAdStore } from '../ports/platform-ad-store';
import { PLATFORM_AD_STORE } from '../tokens';
import { PlatformAdEvents } from './platform-ad-events';

/**
 * MORE-ORDERS-PLAN (the owner, 2026-12-01): Lytro's own `ShopReady` event, at a shop's first product a shopper can
 * order. Asked after each change to a shop's catalogue, in that change's transaction, until the shop has been told of;
 * a shop Lytro made for its seller never is. A failure here is logged and never fails the seller's change.
 */
@Injectable()
export class ShopReadyCheck {
  private readonly logger = new Logger('PlatformAdEvents');

  constructor(
    @Inject(PlatformAdEvents) private readonly events: PlatformAdEvents,
    @Inject(PLATFORM_AD_STORE) private readonly store: PlatformAdStore,
  ) {}

  async afterChangeWithin(tx: Transaction, tenantId: string): Promise<void> {
    if (this.events.readyTold(tenantId)) return;
    let ready = false;
    try {
      ready = await tx.transaction((point) => this.store.readyWithin(point, tenantId));
    } catch (error) {
      this.logger.warn(
        `ShopReady not checked (${error instanceof Error ? error.message : 'error'})`,
      );
      return;
    }
    if (ready) await this.events.productReadyWithin(tx, tenantId);
  }
}
