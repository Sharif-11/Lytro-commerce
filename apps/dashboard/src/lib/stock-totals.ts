import type { ProductStock } from '@/types/attribute';

/** What a product holds, as its Stock card and its page's key facts say it. */
export interface StockTotals {
  canSell: number;
  waiting: number;
  onHand: number;
  missing: number;
}

/** The figures of what a product holds: its shared stock's, or its variants' together. */
export function stockTotalsOf(stock: ProductStock): StockTotals {
  if (stock.shared) {
    return {
      canSell: Number(stock.shared.available),
      waiting: Number(stock.shared.reserved),
      onHand: Number(stock.shared.onHand),
      missing: 0,
    };
  }
  const sum = (pick: (each: ProductStock['variants'][number]) => string | number | null) =>
    stock.variants.reduce((total, each) => total + Number(pick(each) ?? 0), 0);
  return {
    canSell: sum((each) => each.available),
    waiting: sum((each) => each.reserved),
    onHand: sum((each) => each.onHand),
    missing: sum((each) => each.missingSerials),
  };
}
