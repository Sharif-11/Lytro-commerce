import { describe, expect, it } from 'vitest';
import { deletionMoneyOf } from '../src/account/deletion-rules';
import { monthlyCreditOf, playPlanCardOf } from '../src/billing/rules';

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
