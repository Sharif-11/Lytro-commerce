import { describe, expect, it } from 'vitest';
import { creditsOf, creditsText, monthlyCreditOf, termCreditOf } from '../src';

// PREPAID-PLAN PP-2/PP-7 and CR-1/CR-3 (the owner, 2026-12-03 and 2026-12-07): any plan's price splits into Lytro's fee
// and the seller's prepaid credits; a term gives the monthly credit x its months, its discount off the fee; 1 taka = 100
// credits, shown with Latin digits and commas.
describe('plan credits', () => {
  it('Basic: ৳149 less the ৳99 fee is ৳50 a month', () => {
    expect(monthlyCreditOf('99.00', '149.00')).toBe('50.00');
    expect(creditsOf(monthlyCreditOf('99.00', '149.00'))).toBe(5000);
  });

  it('no fee set, or no monthly price, gives no credit (every plan before)', () => {
    expect(monthlyCreditOf(null, '349.00')).toBe('0.00');
    expect(monthlyCreditOf('99.00', null)).toBe('0.00');
  });

  it('a fee above the price gives nothing, never a negative credit', () => {
    expect(monthlyCreditOf('200.00', '149.00')).toBe('0.00');
  });

  it('a 3-month term gives 3 months of credit, its discount coming off the fee', () => {
    expect(
      termCreditOf({
        platformFee: '99.00',
        monthlyPrice: '149.00',
        months: 3,
        termPrice: '420.00',
      }),
    ).toBe('150.00');
  });

  it("a term's credit is never more than the term's own price", () => {
    expect(
      termCreditOf({ platformFee: '0.00', monthlyPrice: '149.00', months: 3, termPrice: '400.00' }),
    ).toBe('400.00');
  });

  it('CR-3: whole credits with commas, in each language', () => {
    expect(creditsText('50.00', 'bn')).toBe('5,000 ক্রেডিট');
    expect(creditsText('17.95', 'en')).toBe('1,795 credits');
    expect(creditsText('0.01', 'en')).toBe('1 credit');
  });
});
