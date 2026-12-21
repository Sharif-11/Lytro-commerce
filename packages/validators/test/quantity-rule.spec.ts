import { describe, expect, it } from 'vitest';
import {
  OfferCutKind,
  QuantityRuleKind,
  StockUnit,
  createOfferSchema,
  createProductSchema,
  quantityRuleFromColumns,
  quantityRuleSchema,
  ruleNudgeText,
  ruleMetText,
  ruleTagText,
  ruleText,
  type QuantityRule,
} from '../src';

// QUANTITY-DISCOUNT-DESIGN: the rule's one definition -- its bounds (QD-23..QD-25), its words in the product's unit
// (QD-26, the owner 2026-12-15: "x unit nile, not x nile") and the offer's schedule fields (OD-1, OD-4, OD-8).

const free: QuantityRule = { minQuantity: 3, kind: QuantityRuleKind.FreeDelivery, amount: null };
const taka: QuantityRule = { minQuantity: 4, kind: QuantityRuleKind.Taka, amount: 500 };
const pct: QuantityRule = { minQuantity: 5, kind: QuantityRuleKind.Percent, amount: 8 };

describe('the quantity rule', () => {
  it('takes x from 2 to 999, a percent from 1 to 90, and no amount for free delivery', () => {
    expect(quantityRuleSchema.safeParse({ minQuantity: 1, kind: 'taka', amount: 5 }).success).toBe(
      false,
    );
    expect(
      quantityRuleSchema.safeParse({ minQuantity: 2, kind: 'percent', amount: 95 }).success,
    ).toBe(false);
    expect(quantityRuleSchema.safeParse({ minQuantity: 3, kind: 'free_delivery' }).success).toBe(
      true,
    );
    expect(
      quantityRuleSchema.safeParse({ minQuantity: 3, kind: 'free_delivery', amount: 5 }).success,
    ).toBe(false);
  });

  it('QD-25: a product refuses a ৳ cut above what x pieces cost at its price', () => {
    const base = { name: 'Saree', basePrice: 850 };
    expect(
      createProductSchema.safeParse({ ...base, quantityRule: { ...taka, amount: 3400 } }).success,
    ).toBe(true);
    expect(
      createProductSchema.safeParse({ ...base, quantityRule: { ...taka, amount: 3401 } }).success,
    ).toBe(false);
  });

  it('reads back from its three columns, none for an empty or unknown one', () => {
    expect(
      quantityRuleFromColumns({ qtyRuleMin: 4, qtyRuleKind: 'taka', qtyRuleAmount: 500 }),
    ).toEqual(taka);
    expect(
      quantityRuleFromColumns({ qtyRuleMin: null, qtyRuleKind: null, qtyRuleAmount: null }),
    ).toBeNull();
    expect(
      quantityRuleFromColumns({ qtyRuleMin: 2, qtyRuleKind: 'ladder', qtyRuleAmount: 1 }),
    ).toBeNull();
  });

  it("QD-26: says the product's own unit everywhere", () => {
    expect(ruleText(free, StockUnit.Piece, 'bn')).toBe('3 পিস বা বেশি নিলে ডেলিভারি চার্জ ফ্রি');
    expect(ruleText(taka, StockUnit.Piece, 'bn')).toBe('4 পিস বা বেশি নিলে ৳500 ছাড়');
    expect(ruleText(pct, StockUnit.Piece, 'bn')).toBe('5 পিস বা বেশি নিলে 8% ছাড়');
    expect(
      ruleText({ minQuantity: 2, kind: QuantityRuleKind.Taka, amount: 100 }, StockUnit.Kg, 'bn'),
    ).toBe('2 কেজি বা বেশি নিলে ৳100 ছাড়');
    expect(ruleTagText(free, StockUnit.Piece, 'bn')).toBe('3 পিস নিলে ডেলিভারি ফ্রি');
    expect(ruleTagText(taka, StockUnit.Piece, 'bn')).toBe('4 পিস নিলে ৳500 ছাড়');
    expect(ruleTagText(taka, StockUnit.Piece, 'en')).toBe('Buy 4 pcs: ৳500 off');
    expect(ruleMetText(taka, StockUnit.Piece, 4, 'bn')).toBe('4 পিস নিয়েছেন: ৳500 ছাড় পেয়েছেন');
    expect(ruleMetText(free, StockUnit.Piece, 3, 'en')).toBe('3 pcs in the cart: free delivery');
    expect(ruleNudgeText(free, StockUnit.Piece, 2, 'bn')).toBe('আর 2 পিস নিলে ডেলিভারি চার্জ ফ্রি');
    expect(ruleText(free, 'unknown', 'en')).toBe('Buy 3 pcs or more: free delivery');
  });
});

describe('the offer schedule (OD-1, OD-4, OD-8, OD-9)', () => {
  const items = [{ productId: '7c9e6679-7425-40de-944b-e07fc1f90ae7', designId: null }];

  it('refuses an end before the start', () => {
    const parsed = createOfferSchema.safeParse({
      name: 'Eid',
      cut: { kind: OfferCutKind.Percent, amount: 10 },
      items,
      start: false,
      startsAt: '2026-12-20T10:00:00+06:00',
      endsAt: '2026-12-19T10:00:00+06:00',
    });
    expect(parsed.success).toBe(false);
  });

  it('takes a free delivery offer on every product with a least order, and no products', () => {
    const parsed = createOfferSchema.safeParse({
      name: 'Free delivery',
      cut: { kind: OfferCutKind.FreeDelivery },
      items: [],
      start: true,
      minOrder: 2000,
      wholeShop: true,
    });
    expect(parsed.success).toBe(true);
  });

  it('keeps the least order and every product to free delivery offers', () => {
    const parsed = createOfferSchema.safeParse({
      name: 'Eid',
      cut: { kind: OfferCutKind.Taka, amount: 100 },
      items,
      start: true,
      minOrder: 2000,
    });
    expect(parsed.success).toBe(false);
  });
});
