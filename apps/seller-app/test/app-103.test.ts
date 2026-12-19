import { describe, expect, it } from 'vitest';
import { deletionMoneyOf } from '../src/account/deletion-rules';
import { monthlyCreditOf, playPlanCardOf } from '../src/billing/rules';
import { addOnPrice, addOnsLine, componentChipsOf, itemChipsOf } from '../src/hub/item-chips';
import type { OrderItem } from '../src/hub/model';

// 1.0.3: the 1.0.2 screens brought to the sketch (DL-03's money line, PL-02's monthly credits, PL-07's words).
const NOW = new Date('2026-12-15T06:00:00.000Z');

describe("DL-03: what the shop's deletion loses", () => {
  it("names the credits and the paid plan's days", () => {
    expect(
      deletionMoneyOf(
        {
          balance: '12.40',
          tenant: { state: 'active', planName: 'বেসিক', periodEnd: '2027-01-02T18:00:00.000Z' },
        },
        NOW,
      ),
    ).toEqual({ credits: '1,240', planLine: 'বেসিকের 19 দিন বাকি' });
  });

  it('says no plan days on a trial or a lapsed plan, and no credits without a balance', () => {
    const trial = { state: 'trial', planName: 'Trial', periodEnd: '2026-12-17T18:00:00.000Z' };
    expect(deletionMoneyOf({ balance: '0', tenant: trial }, NOW)).toEqual({
      credits: '0',
      planLine: null,
    });
    expect(deletionMoneyOf({ balance: null, tenant: { ...trial, state: 'grace' } }, NOW)).toEqual({
      credits: null,
      planLine: null,
    });
  });
});

describe("PL-02: what the shop's plan gives each month", () => {
  const plans = [
    { id: 'basic', platformFee: '99' },
    { id: 'starter', platformFee: null },
  ];
  it("is the month's price less Lytro's fee, for the plan the shop renews", () => {
    expect(
      monthlyCreditOf(plans, [
        { planId: 'basic', move: 'renewal', price: '149' },
        { planId: 'starter', move: 'upgrade', price: '349' },
      ]),
    ).toBe('50.00');
  });
  it('is nothing for a plan without credits, or before the prices come', () => {
    expect(
      monthlyCreditOf(plans, [{ planId: 'starter', move: 'renewal', price: '349' }]),
    ).toBeNull();
    expect(monthlyCreditOf(plans, [])).toBeNull();
  });
});

describe('PL-07: the Play card names the credits once', () => {
  it('says "1,795 ক্রেডিট বাতিল হবে", not "ক্রেডিট ক্রেডিট"', () => {
    const card = playPlanCardOf(
      {
        state: 'grace',
        planName: 'বেসিক',
        periodEnd: '2027-01-02T18:00:00.000Z',
        lapseStages: null,
        onTrialPlan: false,
        prepaid: '17.95',
        renewal: '149',
        cheapest: null,
      },
      new Date('2027-01-04T06:00:00.000Z'),
    );
    expect(card?.body).toBe('6 জানুয়ারির পর শপ রিড-অনলি হবে আর 1,795 ক্রেডিট বাতিল হবে।');
  });
});

// OC-01..OC-06 (APP-ORDER-CHIPS-DESIGN §2): an order line's chips in the web's order, the add-ons apart.
function line(extra: Partial<OrderItem>): OrderItem {
  return {
    id: 'l',
    short: '0',
    productId: null,
    variantId: 'v',
    productName: 'কটন টি-শার্ট',
    attributes: [],
    thumbnail: null,
    unitPrice: '630',
    quantity: '1',
    itemDiscount: '0',
    itemTotal: '630',
    captured: [],
    modifiers: [],
    components: [],
    returnedQuantity: '0',
    ...extra,
  };
}

describe('the order items as chips', () => {
  it('shows one piece without its add-ons, and the add-ons apart with their prices (OC-02)', () => {
    const view = itemChipsOf(
      line({
        sku: 'TS-L-BL',
        attributes: [
          { name: 'সাইজ', value: 'L', variantDefining: true },
          { name: 'ডিজাইন', value: 'সাদা', variantDefining: true, design: true },
        ],
        captured: [{ attributeId: 'a', name: 'বুকে নাম', value: 'রাহিম' }],
        modifiers: [
          { groupId: 'g', optionId: '1', optionName: 'গিফট র‍্যাপ', priceChange: '50' },
          { groupId: 'g', optionId: '2', optionName: 'নামের প্রিন্ট', priceChange: '80' },
          { groupId: 'g', optionId: '3', optionName: 'চিরকুট', priceChange: '0' },
        ],
      }),
    );
    expect(view.design).toEqual({ label: 'ডিজাইন', value: 'সাদা', photo: null });
    expect(view.sku).toBe('TS-L-BL');
    expect(view.quantity).toEqual({ amount: '1 পিস', each: '× ৳500' });
    expect(view.options).toEqual([{ name: 'সাইজ', value: 'L' }]);
    expect(view.typed).toEqual([{ name: 'বুকে নাম', value: 'রাহিম' }]);
    expect(view.addOns).toEqual({
      sum: '+৳130',
      list: [
        { name: 'গিফট র‍্যাপ', price: '+৳50' },
        { name: 'নামের প্রিন্ট', price: '+৳80' },
        { name: 'চিরকুট', price: 'ফ্রি' },
      ],
    });
  });

  it('counts an add-on on every piece, and a lowering add-on with its minus (OC-04, AQ-01)', () => {
    const view = itemChipsOf(
      line({
        quantity: '2',
        unitPrice: '2950',
        modifiers: [{ groupId: 'g', optionId: '1', optionName: 'ফলস', priceChange: '500' }],
      }),
    );
    expect(view.quantity.each).toBe('× ৳2,450');
    // The owner, 2026-12-19 (`AQ-01`): the add-on is on both pieces, so its chip and the box say what they come to.
    expect(view.addOns).toEqual({ sum: '+৳1,000', list: [{ name: 'ফলস × 2', price: '+৳1,000' }] });
    expect(addOnPrice('-20')).toBe('−৳20');
  });

  it("counts in the line's own unit, and a pack's total (OC-06)", () => {
    expect(
      itemChipsOf(line({ quantity: '1.5', unitPrice: '78', stockUnit: 'kg' })).quantity,
    ).toEqual({
      amount: '1.5 কেজি',
      each: '× ৳78',
    });
    expect(
      itemChipsOf(line({ quantity: '2', unitPrice: '850', stockUnit: 'liter', packAmount: '5' }))
        .quantity,
    ).toEqual({ amount: '2 পিস', each: '× ৳850 · মোট 10 লিটার' });
  });

  it('names a combo and the units inside it for every combo (OC-03)', () => {
    const part = {
      partPosition: 1,
      variantId: 'p',
      productName: 'হিজাব',
      quantity: '1',
      stockUnit: 'piece',
    };
    expect(itemChipsOf(line({ unitPrice: '1500', components: [part] })).quantity.amount).toBe(
      '1 কম্বো',
    );
    expect(componentChipsOf(part, 2).quantity).toEqual({
      amount: '2 পিস',
      each: 'প্রতি কম্বোতে 1',
    });
  });

  it('says how many came back (OC-05)', () => {
    expect(itemChipsOf(line({ returnedQuantity: '1' })).back).toBe(1);
  });
});

// The owner, 2026-12-19/20 ("WHY DON'T YOU COVER APPS"): New order's and Edit order's lines say each add-on with the line's
// count as it changes on the screen, as the order chips do (ADDON-QUANTITY-DESIGN).
describe("New order's and Edit order's add-on line", () => {
  const wrap = { name: 'গিফট র‍্যাপ', price: '50' };
  it('at one piece the price of one', () => {
    expect(addOnsLine([wrap], 1)).toBe('গিফট র‍্যাপ +৳50');
  });
  it('with the count and what they come to as the quantity rises', () => {
    expect(addOnsLine([wrap], 2)).toBe('গিফট র‍্যাপ × 2 +৳100');
    expect(addOnsLine([wrap, { name: 'চিরকুট', price: '0' }], 3)).toBe(
      'গিফট র‍্যাপ × 3 +৳150, চিরকুট × 3 ফ্রি',
    );
  });
  it('none says nothing', () => {
    expect(addOnsLine(undefined, 2)).toBe('');
  });
});
