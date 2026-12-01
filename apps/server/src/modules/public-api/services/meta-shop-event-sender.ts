import { Inject, Injectable, Logger } from '@nestjs/common';
import { DAY_MS } from '../../../common/time';
import { LocationService } from '../../delivery/services/location.service';
import type { MetaOrderMatchStore } from '../../meta-signals/ports/meta-order-match-store';
import { META_ORDER_MATCH_STORE } from '../../meta-signals/tokens';
import type { MetaShopJob } from '../../meta-signals/types/meta-signals';
import { OrderTracking } from '../../orders/services/order-tracking';
import { browserCopyEventOf, orderNewsEventOf, shopperMatchOf } from './meta-purchase-event';
import { ShopPixelSender } from './shop-pixel-sender';

// MO-1, MO-2: how often, and from how far apart (backing off), Meta is tried again for one event.
export const META_SHOP_EVENT_RETRIES = 8;
export const META_SHOP_EVENT_RETRY_DELAY_SECONDS = 60;
// Meta takes an event at most 7 days after it happened; an older one, held up in the queue (an outage), is let go.
const META_EVENT_MAX_AGE_MS = 7 * DAY_MS;

/**
 * MORE-ORDERS-PLAN MO-1, MO-2 (the owner, 2026-12-01): sends a shop's queued server events to its own Meta pixel, apart
 * from the shopper's page and the order's change: a shopper's AddToCart or InitiateCheckout copied from the browser, and
 * an order's later news -- confirmed, delivered, cancelled -- as the same buyer its purchase named. A shop that no longer
 * sends server events, an order since deleted, or an event past Meta's 7 days sends nothing.
 */
@Injectable()
export class MetaShopEventSender {
  private readonly logger = new Logger('MetaConversions');

  constructor(
    @Inject(ShopPixelSender) private readonly pixel: ShopPixelSender,
    @Inject(OrderTracking) private readonly orders: OrderTracking,
    @Inject(LocationService) private readonly locations: LocationService,
    @Inject(META_ORDER_MATCH_STORE) private readonly matches: MetaOrderMatchStore,
  ) {}

  async send(job: MetaShopJob): Promise<void> {
    const age = Date.now() - job.eventTime * 1000;
    if (age > META_EVENT_MAX_AGE_MS) {
      this.logger.warn(
        `tenant ${job.tenantId}: a ${job.kind === 'news' ? job.news : job.event} event older than Meta's 7 days was let go`,
      );
      return;
    }
    if (job.kind === 'browser') {
      await this.pixel.send(job.tenantId, [browserCopyEventOf(job)], {
        action: 'event_sent',
        orderId: null,
        about: job.event,
      });
      return;
    }
    if (!(await this.pixel.sends(job.tenantId))) return;
    const found = await this.orders.orderWithLines(job.tenantId, job.orderId);
    if (!found) return;
    const { order, lines } = found;
    const district =
      order.locationId !== null ? await this.locations.zillaNameOf(order.locationId) : null;
    const match = shopperMatchOf(await this.matches.find(job.tenantId, order.id));
    await this.pixel.send(
      job.tenantId,
      [orderNewsEventOf(job.news, job.eventTime, order, lines, district, match)],
      {
        action: 'order_news_sent',
        orderId: order.id,
        about: `order ${order.orderNumber} ${job.news}`,
      },
    );
  }
}
