/**
 * Sales as the dashboard API gives them (PR D: E-01…E-03). Each mirrors the web's own type
 * (apps/dashboard/src/types/sales.ts), field for field.
 */

/** How a period is split (SalesBucket). */
export type SalesBucket = 'week' | 'month' | 'quarter' | 'year';

/** How the best sellers are ranked (SalesRanking). */
export type SalesRanking = 'units' | 'revenue';

/** INV-18, D3-9: only for someone who may see costs; `unknownCost` the sales with no cost recorded. */
export interface SalesProfit {
  revenueLessTax: string;
  costOfGoods: string;
  profit: string;
  unknownCost: number;
}

/** STA-01, STA-04: what a stretch of days came to. */
export interface SalesFigure {
  orders: number;
  units: { unit: string; quantity: string }[];
  revenue: string;
  tax: string;
  /** Null on one product's trend. */
  deliveryCharges: string | null;
  courierCharges: string | null;
  unknownCourierCharges: number | null;
  profit?: SalesProfit;
}

export interface SalesBucketRow extends SalesFigure {
  from: string;
  to: string;
}

/** GET /sales (STA-01, STA-03). */
export interface SalesRead {
  dateFrom: string;
  dateTo: string;
  bucket: SalesBucket;
  productId: string | null;
  buckets: SalesBucketRow[];
  totals: SalesFigure;
}

/** STA-02: `productId` is null for a product since deleted for good. */
export interface BestSeller {
  productId: string | null;
  name: string;
  kind: string;
  stockUnit: string;
  units: string;
  revenue: string;
  orders: number;
}

export interface BestSellersRead {
  dateFrom: string;
  dateTo: string;
  by: SalesRanking;
  products: BestSeller[];
}

/** The periods Sales offers (the web's sales-period.ts), on Dhaka's calendar, both ends included. */
export type PeriodKey = 'thisMonth' | 'lastMonth' | 'last3' | 'thisYear' | 'custom';

export interface SalesPeriod {
  key: PeriodKey;
  /** YYYY-MM-DD. */
  from: string;
  to: string;
}
