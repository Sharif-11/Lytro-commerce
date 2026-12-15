import { describe, expect, it } from 'vitest';
import type { Plan, PlanCatalogue } from '@/lib/api/plans-api';
import { Copy } from '@/lib/i18n/copy';
import { feeAnswer, startingOffer, trialPromise } from '@/lib/pricing/starting-offer';

// PREPAID-PLAN §11 (the owner, 2026-12-08): FAQ 01 and the trial promise read the cheapest plan's price and credits from
// the live plans, never written into the page; with no plan priced, they say it with no figures.
const MONTH = {
  id: 'month',
  labelBn: 'মাসিক',
  labelEn: 'Monthly',
  months: 1,
  visible: true,
  displayOrder: 1,
};
const plan = (name: string, rank: number, extra: Partial<Plan> = {}): Plan => ({
  id: name,
  name,
  description: null,
  rank,
  forSale: true,
  limits: {},
  ...extra,
});
const catalogue = (prices: [Plan, string][]): PlanCatalogue => ({
  plans: prices.map(([p]) => p),
  terms: [MONTH],
  prices: prices.map(([p, price]) => ({ planId: p.id, billingTermId: 'month', price })),
});

describe('the starting offer on lytro.app (§11)', () => {
  const live = catalogue([
    [plan('Basic', 1, { platformFee: '99.00' }), '149.00'],
    [plan('Starter', 2), '349.00'],
  ]);

  it('reads the cheapest monthly price and that plan’s credits', () => {
    expect(startingOffer(live)).toEqual({ price: 149, credits: 5000 });
  });

  it('writes FAQ 01 and the trial promise from it', () => {
    const bn = new Copy('bn');
    expect(feeAnswer(bn, startingOffer(live))).toContain('৫,০০০ ক্রেডিট');
    expect(trialPromise(new Copy('en'), startingOffer(live))).toMatch(/from .*149 a month/);
  });

  it('leaves the credits out when the cheapest plan gives none', () => {
    const plain = catalogue([[plan('Starter', 2), '349.00']]);
    const answer = feeAnswer(new Copy('en'), startingOffer(plain));
    expect(answer).toMatch(/349 a month\.$/);
    expect(answer).not.toMatch(/credits/);
  });

  it('says it with no figures when no plan is priced', () => {
    expect(startingOffer(null)).toBeNull();
    expect(feeAnswer(new Copy('en'), null)).not.toMatch(/৳|credit/);
    expect(trialPromise(new Copy('bn'), null)).toBe(
      '৩ দিন সব ফিচারসহ ফ্রি। তারপর শপ চালু রাখতে একটা প্ল্যান নিন।',
    );
  });

  // The owner, 2026-12-15 ("change lytro.app to match the ad"): the trial's days come from the trial_days setting,
  // 3 when the page couldn't read it, never written into the words.
  it('names the trial days it is given, and 3 without them', () => {
    const bn = new Copy('bn');
    expect(feeAnswer(bn, startingOffer(live))).toMatch(/^৩ দিনের ফ্রি ট্রায়ালের পর/);
    expect(feeAnswer(new Copy('en'), null, 7)).toMatch(/^After the free 7-day trial, yes:/);
    expect(trialPromise(bn, startingOffer(live), 14)).toMatch(/^১৪ দিন সব ফিচারসহ ফ্রি।/);
    expect(trialPromise(new Copy('en'), null)).toMatch(/^3 days free with everything\./);
    for (const answer of [feeAnswer(bn, null), trialPromise(bn, null)]) {
      expect(answer).not.toMatch(/৩০|30/);
    }
  });
});
