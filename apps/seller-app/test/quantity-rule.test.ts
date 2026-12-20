import { describe, expect, it, vi } from 'vitest';
import { QuantityRuleKind, type OrderQuantityRule } from '@lytronix/validators';

// The words read the app's language from i18n.ts, which reaches Expo's storage; the tests read Bangla.
vi.mock('../src/i18n', () => ({ currentLanguage: () => 'bn' }));

const catalogue = await import('../src/catalogue/rules');
const hub = await import('../src/hub/rules');
type Order = import('../src/hub/model').Order;

// QUANTITY-DISCOUNT-DESIGN QD-01..QD-15 in the seller app: the form's row and save, and an order's working rules.

const rule = (patch: Partial<OrderQuantityRule>): OrderQuantityRule => ({
  productId: 'kurti',
  productName: 'চিকনকারি কুর্তি',
  minQuantity: 4,
  kind: QuantityRuleKind.Taka,
  amount: 500,
  stockUnit: 'piece',
  pieces: '4.000',
  cut: '500.00',
  met: true,
  removed: false,
  ...patch,
});

describe('the product form (QD-01, QD-07, QD-16)', () => {
  it('the row is quiet when unset and says the rule in the product unit when set', () => {
    expect(catalogue.ruleRowText({ min: '', kind: null, amount: '' }, 'piece')).toEqual({
      text: 'সেট করা নেই · যেমন 3 পিস নিলে ডেলিভারি ফ্রি',
      set: false,
    });
    expect(
      catalogue.ruleRowText({ min: '3', kind: QuantityRuleKind.FreeDelivery, amount: '' }, 'piece'),
    ).toEqual({ text: '3 পিস বা বেশি নিলে ডেলিভারি চার্জ ফ্রি', set: true });
    expect(
      catalogue.ruleRowText({ min: '2', kind: QuantityRuleKind.Taka, amount: '100' }, 'kg').text,
    ).toBe('2 কেজি বা বেশি নিলে ৳100 ছাড়');
  });

  it('a new product saves a complete rule; an edit sends it changed or removed', () => {
    const form = {
      ...catalogue.NEW_PRODUCT,
      name: 'হিজাব সেট – জর্জেট',
      price: '850',
      quantityRule: { min: '4', kind: QuantityRuleKind.Taka, amount: '500' },
    };
    expect(catalogue.createBody(form, new Map())).toMatchObject({
      quantityRule: { minQuantity: 4, kind: QuantityRuleKind.Taka, amount: 500 },
    });
    const emptied = { ...form, quantityRule: { min: '', kind: null, amount: '' } };
    const parts = catalogue.changedParts(form, emptied, new Map(), false);
    expect(parts.find((part) => part.part === 'fields')?.body).toMatchObject({
      quantityRule: null,
    });
  });
});

describe("an order's rules (QD-12..QD-15)", () => {
  it('only the rules that took a cut or made delivery free work on the order', () => {
    const order = {
      quantityRules: [
        rule({}),
        rule({ productId: 'polo', kind: QuantityRuleKind.FreeDelivery, amount: null, cut: '0.00' }),
        rule({ productId: 'saree', met: false, cut: '0.00' }),
        rule({ productId: 'tee', removed: true, cut: '0.00' }),
      ],
    } as unknown as Order;
    expect(hub.workingRules(order).map((each) => each.productId)).toEqual(['kurti', 'polo']);
  });
});
