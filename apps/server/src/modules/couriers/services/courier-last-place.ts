import { Inject, Injectable } from '@nestjs/common';
import { orderListQuerySchema, type CourierKey } from '@lytronix/validators';
import { ApiError } from '../../../common/api-error';
import { OrderFulfilment } from '../../orders/services/order-fulfilment';
import { OrderService } from '../../orders/services/order.service';
import type { CourierStore } from '../ports/courier-store';
import { COURIER_STORE } from '../tokens';
import { CourierAreaList } from './courier-area-list';
import { placeOfCode } from './courier-place';
import { CourierRegistry } from './courier-registry';

// How many of the customer's latest orders are looked through for their last parcel with this courier.
const RECENT_ORDERS = 10;

/**
 * ONBOARDING-FLOW-DESIGN §7.2: where a courier last took this customer's parcel. RedX's area with its zilla, or Pathao's city,
 * zone and area, whose names its own lists give.
 */
export interface LastCourierPlace {
  areaCode: string;
  name: string | null;
  zillaId: number | null;
  cityId: string | null;
  zoneId: string | null;
}

/**
 * ONBOARDING-FLOW-DESIGN §7.2 (the sketch's `oe-book`): an order carrying only a written address has staff pick the courier's
 * area while booking; the pick is remembered for the same customer's next order. It is read back from the customer's latest
 * parcel with this courier, so nothing new is kept: an area the courier no longer lists is not offered.
 */
@Injectable()
export class CourierLastPlace {
  constructor(
    @Inject(COURIER_STORE) private readonly store: CourierStore,
    @Inject(CourierRegistry) private readonly registry: CourierRegistry,
    @Inject(CourierAreaList) private readonly areas: CourierAreaList,
    @Inject(OrderFulfilment) private readonly fulfilment: OrderFulfilment,
    @Inject(OrderService) private readonly orders: OrderService,
  ) {}

  async of(
    tenantId: string,
    orderId: string,
    courierKey: CourierKey,
  ): Promise<LastCourierPlace | null> {
    const adapter = this.registry.of(courierKey);
    if (!adapter) throw new ApiError('not_found', 'CourierNotAvailable', {});
    const { customerId } = await this.fulfilment.placeOf(tenantId, orderId);
    if (customerId === null) return null;
    const recent = await this.orders.list(
      tenantId,
      orderListQuerySchema.parse({ customerId, limit: RECENT_ORDERS }),
    );
    const earlier = recent.orders.filter(
      (row) => row.id !== orderId && row.parcel?.courierKey === courierKey,
    );
    for (const row of earlier) {
      const parcel = await this.store.run(tenantId, (tx) =>
        this.store.latestParcel(tx, tenantId, row.id),
      );
      if (parcel?.courierKey !== courierKey || parcel.areaCode === null) continue;
      const place = placeOfCode(parcel.areaCode);
      if (place !== null) {
        if (adapter.deliveryPlaces === undefined) continue;
        return {
          areaCode: place.areaId,
          name: null,
          zillaId: null,
          cityId: place.cityId,
          zoneId: place.zoneId,
        };
      }
      if (!adapter.needsArea) continue;
      const live = await this.areas.liveArea(courierKey, parcel.areaCode);
      if (live !== null) return { ...live, cityId: null, zoneId: null };
    }
    return null;
  }
}
