import type { ShopVisitDayAdd, ShopVisitDayRow, ShopVisitSpan } from '@lytronix/db';

export type { ShopVisitDayAdd, ShopVisitDayRow, ShopVisitSpan };

/** VC-5: the daily figures in PostgreSQL, written by the hourly flush only. */
export interface VisitDaysStore {
  /** One flush's share of a shop's day, its row and its products together. */
  add(
    day: ShopVisitDayAdd,
    products: readonly { productId: string; views: number }[],
  ): Promise<void>;
  /** VC-5: the days before this one go. */
  removeBefore(day: string): Promise<number>;
  spans(tenantIds: readonly string[], from: string): Promise<ShopVisitSpan[]>;
  days(tenantId: string, from: string): Promise<ShopVisitDayRow[]>;
  products(tenantId: string, from: string): Promise<{ productId: string; views: number }[]>;
}
