import { describe, expect, it } from 'vitest';
import {
  DeliveryFreeBy,
  DeliveryMode,
  FulfilmentType,
  PaymentPolicy,
  QuantityRuleKind,
  type QuantityRule,
} from '@lytronix/validators';
import { priceOrder, type PricingLine } from '../src/modules/orders/services/order-pricing';

// QUANTITY-DISCOUNT-DESIGN QD-3..QD-22, OD-7, OD-8: each product's rule and the free delivery offer, priced by the one
// pricing function every order, quote and estimate uses -- checked without a database.

const SAREE = 'saree';
const KURTI = 'kurti';

function line(
  productId: string,
  rule: QuantityRule | null,
  overrides: Partial<PricingLine> = {},
): PricingLine {
  return {
    unitPrice: '1000.00',
    quantity: '1.000',
    itemDiscount: '0.00',
    weightKg: null,
    ownDeliveryCharge: null,
    deliveryMode: DeliveryMode.Default,
    paymentPolicy: PaymentPolicy.None,
    policyAdvance: null,
    taxRate: null,
    rule: { productId, productName: productId, stockUnit: 'piece', quantityRule: rule },
    ...overrides,
  };
}

const taka = (minQuantity: number, amount: number): QuantityRule => ({
  minQuantity,
  kind: QuantityRuleKind.Taka,
  amount,
});
const percent = (minQuantity: number, amount: number): QuantityRule => ({
  minQuantity,
  kind: QuantityRuleKind.Percent,
  amount,
});
const free = (minQuantity: number): QuantityRule => ({
  minQuantity,
  kind: QuantityRuleKind.FreeDelivery,
  amount: null,
});

function price(
  lines: PricingLine[],
  extra: {
    byHand?: string;
    removed?: string[];
    offer?: { minOrder: string | null } | null;
    zone?: string;
    discount?: string;
  } = {},
) {
  return priceOrder({
    fulfilmentType: FulfilmentType.Delivery,
    zoneCharge: extra.zone ?? '130.00',
    extraChargePerKg: '0.00',
    lines,
    discount: extra.discount ?? '0.00',
    deliveryChargeByHand: extra.byHand ?? null,
    removedRules: extra.removed ?? [],
    freeDeliveryOffer: extra.offer ?? null,
  });
}

describe('the quantity rule (QUANTITY-DISCOUNT-DESIGN)', () => {
  it('QD-5: ৳500 off once at 4 or more, not per piece -- 8 sarees still get ৳500', () => {
    const four = price([line(SAREE, taka(4, 500), { quantity: '4.000', unitPrice: '850.00' })]);
    expect(four.subtotal).toBe('2900.00');
    expect(four.lines[0]?.ruleDiscount).toBe('500.00');
    const eight = price([line(SAREE, taka(4, 500), { quantity: '8.000' })]);
    expect(eight.lines[0]?.ruleDiscount).toBe('500.00');
    expect(eight.quantityRules[0]).toMatchObject({ met: true, pieces: '8.000', cut: '500.00' });
  });

  it('QD-4: one short takes nothing and says it is not met', () => {
    const three = price([line(SAREE, taka(4, 500), { quantity: '3.000' })]);
    expect(three.lines[0]?.ruleDiscount).toBe('0.00');
    expect(three.quantityRules[0]).toMatchObject({ met: false, cut: '0.00' });
  });

  it("QD-3, QD-13: a product's designs and sizes count together, and the ৳ cut is shared by their totals", () => {
    const priced = price([
      line(KURTI, taka(3, 300), { quantity: '2.000', unitPrice: '1200.00' }),
      line(KURTI, taka(3, 300), { quantity: '1.000', unitPrice: '1300.00' }),
    ]);
    const cuts = priced.lines.map((each) => Number(each.ruleDiscount));
    expect(cuts.reduce((sum, cut) => sum + cut, 0)).toBe(300);
    expect(cuts[0]).toBeGreaterThan(cuts[1] ?? 0);
    expect(priced.subtotal).toBe('3400.00');
  });

  it("QD-6: z% off the product's lines together, rounded down to whole taka (5 x ৳1,450 at 8% = ৳580)", () => {
    const priced = price([line(KURTI, percent(5, 8), { quantity: '5.000', unitPrice: '1450.00' })]);
    expect(priced.lines[0]?.ruleDiscount).toBe('580.00');
    expect(priced.subtotal).toBe('6670.00');
  });

  it('QD-25: a ৳ cut is capped at the line, never below ৳0', () => {
    const priced = price([line(KURTI, taka(3, 500), { quantity: '3.000', unitPrice: '120.00' })]);
    expect(priced.lines[0]?.ruleDiscount).toBe('360.00');
    expect(priced.lines[0]?.itemTotal).toBe('0.00');
  });

  it('QD-7: a met free delivery rule makes the whole delivery ৳0 and records what was waived', () => {
    const priced = price([line(KURTI, free(3), { quantity: '3.000' })]);
    expect(priced.deliveryCharge).toBe('0.00');
    expect(priced.deliveryWaived).toBe('130.00');
    expect(priced.deliveryFreeBy).toBe(DeliveryFreeBy.Rule);
    expect(priced.grandTotal).toBe('3000.00');
    expect(priced.codAmount).toBe('3000.00');
  });

  it('QD-8: several products, each rule on its own', () => {
    const priced = price([
      line(KURTI, free(3), { quantity: '3.000' }),
      line(SAREE, taka(4, 500), { quantity: '4.000' }),
    ]);
    expect(priced.deliveryCharge).toBe('0.00');
    expect(priced.lines[1]?.ruleDiscount).toBe('500.00');
    expect(priced.quantityRules).toHaveLength(2);
  });

  it('QD-9: the offer price first, then the rule on top (4 x ৳2,880 less ৳500)', () => {
    const priced = price([line(SAREE, taka(4, 500), { quantity: '4.000', unitPrice: '2880.00' })]);
    expect(priced.subtotal).toBe('11020.00');
  });

  it('QD-11: a rule removed on this order takes nothing, and its copy says so', () => {
    const priced = price([line(SAREE, taka(4, 500), { quantity: '4.000' })], { removed: [SAREE] });
    expect(priced.lines[0]?.ruleDiscount).toBe('0.00');
    expect(priced.quantityRules[0]).toMatchObject({ met: true, removed: true, cut: '0.00' });
  });

  it('QD-19: a delivery charge set by hand wins over the rule', () => {
    const priced = price([line(KURTI, free(3), { quantity: '3.000' })], { byHand: '70.00' });
    expect(priced.deliveryCharge).toBe('70.00');
    expect(priced.deliveryWaived).toBe('0.00');
    expect(priced.deliveryFreeBy).toBeNull();
  });

  it('QD-21: a zone already at ৳0 has nothing to waive', () => {
    const priced = price([line(KURTI, free(3), { quantity: '3.000' })], { zone: '0.00' });
    expect(priced.deliveryWaived).toBe('0.00');
    expect(priced.deliveryFreeBy).toBeNull();
  });

  it('QD-26a: a measured quantity meets a whole-number rule (2.5 kg meets 2 kg)', () => {
    const priced = price([line('cake', taka(2, 100), { quantity: '2.500', unitPrice: '900.00' })]);
    expect(priced.lines[0]?.ruleDiscount).toBe('100.00');
  });

  it('QD-29: an advance is never more than the line after its cut', () => {
    const priced = price([
      line(SAREE, taka(2, 500), {
        quantity: '2.000',
        unitPrice: '400.00',
        paymentPolicy: PaymentPolicy.PartialAdvance,
        policyAdvance: '500.00',
      }),
    ]);
    expect(priced.lines[0]?.itemTotal).toBe('300.00');
    expect(priced.lines[0]?.advance).toBe('300.00');
  });

  it('a line without a rule, and a rule-less order, price as before', () => {
    const priced = price([line(KURTI, null, { quantity: '9.000' })]);
    expect(priced.lines[0]?.ruleDiscount).toBe('0.00');
    expect(priced.quantityRules).toEqual([]);
    expect(priced.deliveryCharge).toBe('130.00');
  });
});

describe('the free delivery offer (OD-7, OD-8, QD-20)', () => {
  it('makes delivery free, named before a rule', () => {
    const priced = price([line(KURTI, free(3), { quantity: '3.000' })], {
      offer: { minOrder: null },
    });
    expect(priced.deliveryCharge).toBe('0.00');
    expect(priced.deliveryFreeBy).toBe(DeliveryFreeBy.Offer);
  });

  it('checks its least order against the goods after every cut, before delivery', () => {
    const short = price([line(KURTI, null, { quantity: '1.000' })], {
      offer: { minOrder: '2000.00' },
    });
    expect(short.deliveryCharge).toBe('130.00');
    const enough = price([line(KURTI, null, { quantity: '2.000' })], {
      offer: { minOrder: '2000.00' },
    });
    expect(enough.deliveryCharge).toBe('0.00');
    const discounted = price([line(KURTI, null, { quantity: '2.000' })], {
      offer: { minOrder: '2000.00' },
      discount: '1.00',
    });
    expect(discounted.deliveryCharge).toBe('130.00');
  });
});
