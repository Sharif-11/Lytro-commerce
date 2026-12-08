import { Inject, Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/api-error';
import { dhakaDayStart } from '../../../common/time';
import { ProductService } from '../../catalogue/services/product.service';
import { IncompleteOrders } from '../../orders/services/incomplete-orders';
import { OrderService } from '../../orders/services/order.service';
import { TenantSummaries } from '../../tenancy/services/tenant-summaries.service';
import {
  VisitReads,
  type FunnelFigures,
  type ShopVisitFigures,
} from '../../visits/services/visit-reads';

/** VC-10: a shop's visits card, with its orders over the same days and its products' names. */
export type OperatorShopVisitsView = Omit<ShopVisitFigures, 'products' | 'funnel'> & {
  orders: number;
  products: { productId: string; name: string | null; views: number }[];
  /** MORE-ORDERS-PLAN MO-6: the funnel over the same days, ending with the orders shoppers placed. */
  funnel: FunnelFigures & { orders: number };
  /** MO-4: the incomplete orders the seller has to call now, and those made into orders over the same days. */
  incomplete: { now: number; converted: number };
};

/**
 * VISIT-COUNTER-PLAN VC-10: the console's visits card. The visits come from the counter's own figures; the orders placed
 * over the same days and the products' names are read through the modules that own them, inside the shop's own
 * row-level security, as the shop page's other figures are (D8-8). A deleted product has no name.
 */
@Injectable()
export class OperatorShopVisits {
  constructor(
    @Inject(TenantSummaries) private readonly tenants: TenantSummaries,
    @Inject(VisitReads) private readonly visits: VisitReads,
    @Inject(OrderService) private readonly orders: OrderService,
    @Inject(ProductService) private readonly products: ProductService,
    @Inject(IncompleteOrders) private readonly incomplete: IncompleteOrders,
  ) {}

  async figures(tenantId: string, now: Date): Promise<OperatorShopVisitsView> {
    const shop = await this.tenants.findById(tenantId);
    if (!shop) throw new ApiError('not_found', 'ShopNotFound', {});
    const figures = await this.visits.figures(shop.id, now);
    const since = dhakaDayStart(figures.from);
    const [orders, products, shopperOrders, incompleteNow, converted] = await Promise.all([
      this.orders.countPlacedSince(shop.id, since),
      Promise.all(
        figures.products.map(async (each) => ({
          ...each,
          name: await this.products
            .get(shop.id, each.productId)
            .then((product) => product.name)
            .catch(() => null),
        })),
      ),
      this.orders.countShopperPlacedSince(shop.id, since),
      this.incomplete.count(shop.id, now),
      this.incomplete.convertedSince(shop.id, since),
    ]);
    return {
      ...figures,
      orders,
      products,
      funnel: { ...figures.funnel, orders: shopperOrders },
      incomplete: { now: incompleteNow, converted },
    };
  }
}
