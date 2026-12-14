import { Module } from '@nestjs/common';
import { LiveBus } from './live-bus';
import { ShopLive } from './shop-live';

/**
 * LC-3 and the live orders (the owner, 2026-12-13): the live connection's fan-out across processes, and what a shop's
 * screens are told on it. A leaf: it needs only the shared Redis (LimitsModule, global), so the chat, the notifications
 * and the orders can all import it with no cycle.
 */
@Module({
  providers: [LiveBus, ShopLive],
  exports: [LiveBus, ShopLive],
})
export class LiveModule {}
