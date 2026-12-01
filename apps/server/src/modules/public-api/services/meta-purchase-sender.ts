import { Inject, Injectable } from '@nestjs/common';
import { LocationService } from '../../delivery/services/location.service';
import type { MetaOrderMatchStore } from '../../meta-signals/ports/meta-order-match-store';
import { META_ORDER_MATCH_STORE } from '../../meta-signals/tokens';
import { OrderTracking } from '../../orders/services/order-tracking';
import { purchaseEventOf, shopperMatchOf } from './meta-purchase-event';
import { ShopPixelSender } from './shop-pixel-sender';

// LND-16: how often, and from how far apart (backing off), Meta is tried again for one purchase.
export const META_PURCHASE_RETRIES = 8;
export const META_PURCHASE_RETRY_DELAY_SECONDS = 60;

/** LND-16: the job queued in a shopper's order's own transaction. */
export interface MetaPurchasePayload {
  tenantId: string;
  orderId: string;
}

/**
 * LND-16, PRF-05, SEC-11, MO-1: tells Meta of a shopper's order from the job queue, apart from the order, so Meta being
 * away never delays or touches it. Once the order, the Pixel ID or the token is gone, nothing is sent. The buyer is named
 * by what the order kept of their visit (MO-1), when it kept any.
 */
@Injectable()
export class MetaPurchaseSender {
  constructor(
    @Inject(ShopPixelSender) private readonly pixel: ShopPixelSender,
    @Inject(OrderTracking) private readonly orders: OrderTracking,
    @Inject(LocationService) private readonly locations: LocationService,
    @Inject(META_ORDER_MATCH_STORE) private readonly matches: MetaOrderMatchStore,
  ) {}

  async send(job: MetaPurchasePayload): Promise<void> {
    if (!(await this.pixel.sends(job.tenantId))) return;
    const found = await this.orders.orderWithLines(job.tenantId, job.orderId);
    if (!found) return;
    const { order, lines } = found;
    const district =
      order.locationId !== null ? await this.locations.zillaNameOf(order.locationId) : null;
    const match = shopperMatchOf(await this.matches.find(job.tenantId, order.id));
    await this.pixel.send(job.tenantId, [purchaseEventOf(order, lines, district, match)], {
      action: 'purchase_sent',
      orderId: order.id,
      about: `order ${order.orderNumber}`,
    });
  }
}
