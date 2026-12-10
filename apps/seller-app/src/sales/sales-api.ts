import type { ApiClient } from '@lytronix/api-client';
import type { BestSellersRead, SalesBucket, SalesRanking, SalesRead } from './model';

/**
 * The dashboard API calls Sales makes (PR D: E-01…E-03), through the app's session: the ones the dashboard makes
 * (apps/dashboard/src/api/sales.ts). No route is new.
 */
export class SalesApi {
  constructor(private readonly api: ApiClient) {}

  /** GET /sales (STA-01, STA-03): a period split by week, month, quarter or year; one product's with `productId`. */
  sales(query: {
    from: string;
    to: string;
    bucket: SalesBucket;
    productId?: string;
  }): Promise<SalesRead> {
    const params = new URLSearchParams({
      dateFrom: query.from,
      dateTo: query.to,
      bucket: query.bucket,
      ...(query.productId ? { productId: query.productId } : {}),
    });
    return this.api.get<SalesRead>(`/sales?${params.toString()}`);
  }

  /** GET /sales/best-sellers (STA-02): the top by units or by revenue. */
  bestSellers(query: {
    from: string;
    to: string;
    by: SalesRanking;
    limit: number;
  }): Promise<BestSellersRead> {
    const params = new URLSearchParams({
      dateFrom: query.from,
      dateTo: query.to,
      by: query.by,
      limit: String(query.limit),
    });
    return this.api.get<BestSellersRead>(`/sales/best-sellers?${params.toString()}`);
  }
}
