import { Inject, Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/api-error';
import { dhakaDayStart } from '../../../common/time';
import { ProductService } from '../../catalogue/services/product.service';
import { OrderService } from '../../orders/services/order.service';
import { TenantSummaries } from '../../tenancy/services/tenant-summaries.service';
import { VisitReads, type ShopVisitFigures } from '../../visits/services/visit-reads';

/** VC-10: a shop's visits card, with its orders over the same days and its products' names. */
export type OperatorShopVisitsView = Omit<ShopVisitFigures, 'products'> & {
  orders: number;
  products: { productId: string; name: string | null; views: number }[];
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
  ) {}

  async figures(tenantId: string, now: Date): Promise<OperatorShopVisitsView> {
    const shop = await this.tenants.findById(tenantId);
    if (!shop) throw new ApiError('not_found', 'ShopNotFound', {});
    const figures = await this.visits.figures(shop.id, now);
    const [orders, products] = await Promise.all([
      this.orders.countPlacedSince(shop.id, dhakaDayStart(figures.from)),
      Promise.all(
        figures.products.map(async (each) => ({
          ...each,
          name: await this.products
            .get(shop.id, each.productId)
            .then((product) => product.name)
            .catch(() => null),
        })),
      ),
    ]);
    return { ...figures, orders, products };
  }
}
