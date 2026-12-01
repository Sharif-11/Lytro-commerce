import { Module } from '@nestjs/common';
import { DrizzleMetaOrderMatchStore } from '../../database/adapters/meta-order-matches.adapter';
import { QueueModule } from '../shared/queue/queue.module';
import { MetaOrderNews } from './services/meta-order-news';
import { META_ORDER_MATCH_STORE } from './tokens';

// MORE-ORDERS-PLAN MO-1, MO-2: the queue side of a shop's server events about its orders, alone, so orders can queue
// one without reaching Meta's client or the public API.
@Module({
  imports: [QueueModule],
  providers: [
    { provide: META_ORDER_MATCH_STORE, useClass: DrizzleMetaOrderMatchStore },
    MetaOrderNews,
  ],
  exports: [MetaOrderNews, META_ORDER_MATCH_STORE],
})
export class MetaSignalsModule {}
