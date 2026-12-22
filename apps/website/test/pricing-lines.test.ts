import { describe, expect, it } from 'vitest';
import { PricingViewBuilder } from '../src/components/landing/pricing';
import type { PlanLine } from '../src/components/landing/pricing-cards';
import type { Plan, PlanCatalogue } from '../src/lib/api/plans-api';
import { Copy } from '../src/lib/i18n/copy';
import type { Language } from '../src/lib/i18n/language';
import type { AppUrls } from '../src/lib/urls';

const urls = { signIn: () => '#' } as unknown as AppUrls;
const builder = (language: Language) => new PricingViewBuilder(new Copy(language), urls);
const texts = (lines: readonly PlanLine[] | undefined) => (lines ?? []).map((line) => line.text);
const crossed = (lines: readonly PlanLine[] | undefined) =>
  (lines ?? []).filter((line) => !line.on).map((line) => line.text);

const MONTH = {
  id: 'month',
  labelBn: 'মাসিক',
  labelEn: 'Monthly',
  months: 1,
  visible: true,
  displayOrder: 1,
};

const plan = (
  name: string,
  rank: number,
  limits: Record<string, number | null>,
  extra: Partial<Plan> = {},
): Plan => ({
  id: name,
  name,
  description: null,
  rank,
  forSale: true,
  limits,
  ...extra,
});

const catalogueOf = (...plans: Plan[]): PlanCatalogue => ({
  plans,
  terms: [MONTH],
  prices: plans.map((each) => ({ planId: each.id, billingTermId: 'month', price: '449.00' })),
});

// The rates as seeded (0026, 0099, 0101), as GET /rates gives them.
const RATES = [
  { key: 'payg_order_fee_min', value: '20.0000' },
  { key: 'payg_order_fee_pct', value: '1.5000' },
  { key: 'payg_product_fee', value: '0.0000' },
  { key: 'listener_verification_pct', value: '0.1000' },
  { key: 'gateway_verification_pct', value: '1.0000' },
];

const SHARED_BN = [
  'স্টোরফ্রন্ট, অর্ডার, কুরিয়ার বুকিং, ফেক অর্ডার চেক',
  'বিকাশ-নগদ পেমেন্ট ম্যাচিং',
  'SMS আর পেইড ফিচারের জন্য ক্রেডিট টপ-আপ',
];

describe('what every plan shares, on every card', () => {
  it.each([
    ['bn', SHARED_BN],
    [
      'en',
      [
        'Storefront, orders, courier booking, fake-order check',
        'bKash and Nagad payment matching',
        'Top up credits for SMS and paid features',
      ],
    ],
  ] as const)(
    'opens every paid card, and follows the fees on pay-as-you-go, in %s',
    (language, shared) => {
      const catalogue = catalogueOf(
        plan('Starter', 1, { products: 100 }),
        plan('Growth', 2, { products: 1000 }),
      );
      const payg = plan('Pay-as-you-go', 0, { products: 25 }, { forSale: false });
      const { payg: paygCard, view } = builder(language).cards(catalogue, payg, RATES);
      for (const card of view?.plans ?? []) {
        expect(texts(card.lines).slice(0, 3)).toEqual(shared);
        expect(card.lines.slice(0, 3).every((line) => line.on)).toBe(true);
      }
      // PREPAID-PLAN PP-14: pay-as-you-go is retired -- no card for it.
      expect(paygCard).toBeNull();
      expect(JSON.stringify(view)).not.toMatch(/নিজের স্টোরফ্রন্ট সহ|Your own storefront included/);
    },
  );

  it('PP-14: draws no pay-as-you-go card, even with nothing read', () => {
    expect(builder('bn').cards(null, null, RATES).payg).toBeNull();
  });
});

describe("a plan's seats (STF-02: they count the owner)", () => {
  it.each([
    ['en', 1, '1 seat: just you'],
    ['en', 3, '3 seats: you + 2 staff'],
    ['bn', 3, '৩টি সিট: আপনি + ২ জন স্টাফ'],
    ['en', null, 'Unlimited staff'],
  ] as const)('in %s, %s seats read "%s"', (language, staff, line) => {
    const { view } = builder(language).cards(
      catalogueOf(plan('Starter', 1, { staff })),
      null,
      null,
    );
    expect(texts(view?.plans[0]?.lines)).toContain(line);
  });
});

describe("pay-as-you-go's fees and the verification note (PYG-01, PYG-02, RAT-15, RAT-16)", () => {
  const en = builder('en');

  it('charges an order when it is handed over, from the rates as they stand', () => {
    const lines = en.paygFees(RATES);
    expect(lines[0]).toBe(
      'Per order, once it is booked with a courier or shipped: 1.5% of it, at least ৳20',
    );
    expect(lines[1]).toBe('Adding products is free');
    expect(lines.join(' ')).not.toMatch(/delivered/);
  });

  it('names a product fee once there is one, keeping its paisa', () => {
    const rates = RATES.map((rate) =>
      rate.key === 'payg_product_fee' ? { ...rate, value: '0.5000' } : rate,
    );
    expect(en.paygFees(rates)[1]).toBe('৳0.50 for each new product');
    expect(builder('bn').paygFees(rates)[1]).toBe('প্রতিটি নতুন প্রোডাক্টে ৳0.50');
  });

  it('says it in words, with no figures and no product line, when the rates cannot be read', () => {
    expect(en.paygFees(null)).toEqual([
      'A small fee per order, only once it is booked with a courier or shipped',
    ]);
    expect(en.feesNote(null)).toMatch(/a small percentage of the payment\.$/);
  });

  it('gives the verification fee as the rates stand: the bKash checkout only, never the listener (decision 18)', () => {
    expect(en.feesNote(RATES)).toBe(
      'Payment verification works the same on every plan: checking by hand or by the listener is free. Automated bKash checkout costs 1% of the payment.',
    );
    expect(builder('bn').feesNote(RATES)).not.toMatch(/0\.1%/);
  });
});

// Staging's plans as GET /plans and GET /plans/pay-as-you-go gave them on 2026-11-13: only Starter on sale, a daily
// order cap, both SMS caps, no feature flags, and no plan marked as suggested yet.
const STAGING_STARTER = plan(
  'Starter',
  2,
  {
    products: 100,
    orders_total: null,
    orders_handled_monthly: null,
    orders_handled_daily: 60,
    staff: 1,
    paired_devices: 1,
    storage_mb: 2048,
    essential_sms_total: 4,
    essential_sms_monthly: 8,
    requests_monthly: 1_000_000,
    activity_retention_days: 90,
  },
  { id: '1ce400d6-8b29-4802-9fc5-679569db0853', description: 'most popular one', features: {} },
);
const STAGING_PAYG = plan(
  'Pay-as-you-go',
  1,
  {
    products: 25,
    orders_total: null,
    orders_handled_monthly: null,
    orders_handled_daily: null,
    staff: 1,
    paired_devices: 1,
    storage_mb: 500,
    essential_sms_total: 5,
    essential_sms_monthly: 3,
    requests_monthly: 200_000,
    activity_retention_days: 30,
  },
  { id: 'b2bce6a6-41c6-417c-9fb1-4e407956c75a', description: '', forSale: false, features: {} },
);

describe("staging's plans, as the cards read them", () => {
  const { payg, view } = builder('bn').cards(catalogueOf(STAGING_STARTER), STAGING_PAYG, RATES);

  it('lists every limit Starter sets, its daily order cap and both SMS caps among them', () => {
    expect(texts(view?.plans[0]?.lines)).toEqual([
      ...SHARED_BN,
      '১০০ প্রোডাক্ট',
      'দিনে ৬০ অর্ডার হ্যান্ডলিং',
      '১টি সিট: শুধু আপনি',
      'মাসে ৮টি ফ্রি SMS',
      'সব মিলিয়ে ৪টি ফ্রি SMS',
    ]);
    expect(texts(view?.plans[0]?.more)).toEqual([
      '২ GB স্টোরেজ',
      'আনলিমিটেড ব্যান্ডউইথ',
      'মাসে ১০,০০,০০০ API রিকোয়েস্ট',
      '১টি পেমেন্ট লিসেনার',
      '৯০ দিনের অ্যাক্টিভিটি লগ',
    ]);
  });

  it('PP-14: draws no pay-as-you-go card from the retired plan', () => {
    expect(payg).toBeNull();
  });

  it('shows no feature rows, nothing crossed out and no highlighted card', () => {
    expect(crossed(view?.plans[0]?.lines ?? [])).toEqual([]);
    expect(view?.plans[0]?.hot).toBe(false);
  });
});

describe('feature flags (PLN-02): every flag a shown card carries, on every card', () => {
  const catalogue = catalogueOf(
    plan('Starter', 1, {}, { features: { custom_domain: false } }),
    plan('Growth', 2, {}, { features: { custom_domain: true, priority_support: false } }),
    plan(
      'Pro',
      3,
      {},
      {
        features: {
          custom_domain: true,
          priority_support: true,
          brand_identity: true,
          beta_reports: true,
        },
      },
    ),
  );
  const payg = plan('Pay-as-you-go', 0, {}, { forSale: false, features: {} });
  const { payg: paygCard, view } = builder('bn').cards(catalogue, payg, RATES);
  const flagRows = (lines: readonly PlanLine[] | undefined) =>
    (lines ?? []).filter((line) =>
      ['নিজের ডোমেইন', 'সেম-ডে সাপোর্ট', 'ব্র্যান্ড আইডেন্টিটি: আপনার রং, ফন্ট আর লোগো'].includes(
        line.text,
      ),
    );

  it('ticks a flag the plan has and crosses out one it lacks or has off', () => {
    const [starter, growth, pro] = view?.plans ?? [];
    expect(flagRows(starter?.lines)).toEqual([
      { text: 'নিজের ডোমেইন', on: false },
      { text: 'সেম-ডে সাপোর্ট', on: false },
    ]);
    expect(flagRows(growth?.lines)).toEqual([
      { text: 'নিজের ডোমেইন', on: true },
      { text: 'সেম-ডে সাপোর্ট', on: false },
    ]);
    expect(flagRows(pro?.lines)).toEqual([
      { text: 'নিজের ডোমেইন', on: true },
      { text: 'সেম-ডে সাপোর্ট', on: true },
    ]);
    expect(flagRows(pro?.more)).toEqual([
      { text: 'ব্র্যান্ড আইডেন্টিটি: আপনার রং, ফন্ট আর লোগো', on: true },
    ]);
    expect(flagRows(starter?.more)).toEqual([
      { text: 'ব্র্যান্ড আইডেন্টিটি: আপনার রং, ফন্ট আর লোগো', on: false },
    ]);
  });

  it('never shows a flag without words', () => {
    expect(paygCard).toBeNull();
    expect(JSON.stringify(view)).not.toMatch(/beta_reports/);
  });
});

describe('limit values (PLN-19)', () => {
  it('crosses out a limit of 0, naming the thing', () => {
    const { view } = builder('bn').cards(
      catalogueOf(
        plan('Starter', 1, {
          products: 0,
          orders_handled_daily: 0,
          essential_sms_monthly: 0,
          storage_mb: 0,
          paired_devices: 0,
        }),
      ),
      null,
      null,
    );
    expect(crossed(view?.plans[0]?.lines)).toEqual(['প্রোডাক্ট', 'অর্ডার হ্যান্ডলিং', 'ফ্রি SMS']);
    expect(crossed(view?.plans[0]?.more)).toEqual(['স্টোরেজ', 'পেমেন্ট লিসেনার']);
  });

  it('says unlimited in the word sellers use', () => {
    const { view } = builder('bn').cards(
      catalogueOf(
        plan('Starter', 1, {
          products: null,
          orders_handled_monthly: null,
          essential_sms_monthly: null,
          essential_sms_total: null,
          storage_mb: null,
          paired_devices: null,
        }),
      ),
      null,
      null,
    );
    const all = texts([...(view?.plans[0]?.lines ?? []), ...(view?.plans[0]?.more ?? [])]);
    expect(all).toEqual(
      expect.arrayContaining([
        'আনলিমিটেড প্রোডাক্ট',
        'আনলিমিটেড অর্ডার হ্যান্ডলিং',
        'আনলিমিটেড ফ্রি SMS',
        'আনলিমিটেড স্টোরেজ',
        'আনলিমিটেড পেমেন্ট লিসেনার',
      ]),
    );
    expect(JSON.stringify(view)).not.toMatch(/সীমাহীন/);
  });

  it('reads a limit the plan does not set as LIMIT_WHEN_UNSET says', () => {
    const { view } = builder('en').cards(catalogueOf(plan('Old', 1, {})), null, null);
    expect(texts(view?.plans[0]?.lines).slice(3)).toEqual([
      'Unlimited products',
      'Unlimited orders handled',
      '1 seat: just you',
      'Unlimited free SMS',
    ]);
    expect(texts(view?.plans[0]?.more)).toEqual([
      'Unlimited storage',
      'Unlimited bandwidth',
      '20,000 API requests a month',
      '1 payment listener',
    ]);
  });

  it('writes figures as each language reads them, Bangla in lakhs', () => {
    const { view } = builder('bn').cards(
      catalogueOf(
        plan('Starter', 1, { products: 1000, requests_monthly: 200_000, paired_devices: 3 }),
      ),
      null,
      null,
    );
    expect(texts(view?.plans[0]?.lines)).toContain('১,০০০ প্রোডাক্ট');
    expect(texts(view?.plans[0]?.more)).toEqual(
      expect.arrayContaining(['মাসে ২,০০,০০০ API রিকোয়েস্ট', '৩টি পেমেন্ট লিসেনার']),
    );
  });
});

describe('the suggested plan (PLN-21)', () => {
  it('highlights the plan the operator marked, and only that one', () => {
    const { payg, view } = builder('en').cards(
      catalogueOf(
        plan('Starter', 1, {}, { suggested: true }),
        plan('Growth', 2, {}, { suggested: false }),
      ),
      plan('Pay-as-you-go', 0, {}, { forSale: false, suggested: false }),
      null,
    );
    expect(view?.plans.map((card) => card.hot)).toEqual([true, false]);
    expect(payg).toBeNull();
  });

  it('PP-14: never highlights the retired pay-as-you-go, even marked', () => {
    const { payg, view } = builder('en').cards(
      catalogueOf(plan('Starter', 1, {})),
      plan('Pay-as-you-go', 0, {}, { forSale: false, suggested: true }),
      null,
    );
    expect(payg).toBeNull();
    expect(view?.plans[0]?.hot).toBe(false);
  });

  it('highlights nothing when no plan is marked', () => {
    const { payg, view } = builder('en').cards(
      catalogueOf(plan('Starter', 1, {}), plan('Growth', 2, {})),
      plan('Pay-as-you-go', 0, {}, { forSale: false }),
      null,
    );
    expect(payg).toBeNull();
    expect(view?.plans.map((card) => card.hot)).toEqual([false, false]);
  });

  it('badges it in each language', () => {
    expect(builder('bn').suggestedBadge()).toBe('সাজেস্টেড প্ল্যান');
    expect(builder('en').suggestedBadge()).toBe('Suggested plan');
  });
});

describe('plan credits on the cards (PREPAID-PLAN PP-2, PP-15, §11)', () => {
  const basic = plan(
    'Basic',
    1,
    { products: 25 },
    { platformFee: '99.00', features: { usage_fees: true } },
  );
  const starter = plan('Starter', 2, { products: 100 }, { platformFee: null });
  const catalogue = {
    plans: [basic, starter],
    terms: [MONTH],
    prices: [
      { planId: 'Basic', billingTermId: 'month', price: '149.00' },
      { planId: 'Starter', billingTermId: 'month', price: '349.00' },
    ],
  };

  it("says how many credits a plan's price includes, and nothing on a plan with none", () => {
    const { view } = builder('bn').cards(catalogue, null, RATES);
    expect(view?.plans[0]?.credit).toBe('প্রতি মাসে ৫,০০০ ক্রেডিট পাবেন');
    expect(view?.plans[1]?.credit).toBeNull();
    expect(builder('en').cards(catalogue, null, RATES).view?.plans[0]?.credit).toBe(
      'Includes 5,000 credits every month',
    );
  });

  it('OVER-QUOTA decisions 16, 19: lists only what a plan includes -- no fee line, no extra price -- and the credit rules', () => {
    const { view } = builder('en').cards(catalogue, null, RATES);
    const basicLines = texts(view?.plans[0]?.lines);
    expect(basicLines.join(' ')).not.toMatch(/shipped order|new product|credits a|small fee/);
    expect(basicLines).toContain('Credits pay for SMS and paid features');
    expect(basicLines).not.toContain('Top up credits for SMS and paid features');
    expect(texts(view?.plans[0]?.more)).toContain(
      "Plan credits are non-refundable, can't pay for a plan, and are cancelled if you don't renew",
    );
    expect(texts(view?.plans[1]?.lines)).toContain('Top up credits for SMS and paid features');
    expect(texts(view?.plans[1]?.lines).join(' ')).not.toMatch(/shipped order/);
    expect(texts(builder('bn').cards(catalogue, null, RATES).view?.plans[0]?.lines)).toContain(
      'ক্রেডিট দিয়ে SMS আর পেইড ফিচার',
    );
  });

  it('§11: the lead starts from the cheapest monthly price', () => {
    expect(builder('en').lead(catalogue)).toMatch(/Then from .*149 a month\./);
    // The owner, 2026-12-15: without the live trial, the shared default (trial-days.ts), as the ads say.
    expect(builder('bn').lead(null)).toBe('সব প্ল্যান একই ৩ দিনের ফ্রি ট্রায়াল দিয়ে শুরু।');
  });
});

describe('the free-trial card (the owner, 2026-12-08)', () => {
  const trial = { limits: { products: null, staff: 5, storage_mb: 500 }, days: 3 };
  const catalogue = {
    plans: [plan('Basic', 1, {}, { platformFee: '99.00' })],
    terms: [MONTH],
    prices: [{ planId: 'Basic', billingTermId: 'month', price: '149.00' }],
  };

  it('comes first, from the live trial: its price, days, note, limits and the cheapest plan after it', () => {
    const card = builder('bn').cards(catalogue, null, RATES, trial).trial;
    expect(card?.name).toBe('ফ্রি ট্রায়াল');
    expect(card?.days).toBe('· ৩ দিন');
    expect(card?.note).toBe('সব ফিচার, পেমেন্ট লাগবে না');
    expect(texts(card?.lines).length).toBeGreaterThan(0);
    expect(texts(card?.more)).toEqual(['তারপর Basic ৳149 থেকে']);
    expect(card?.cta).toBe('ফ্রি শপ খুলুন');
  });

  // Small-fixes batch 5: the cheapest plan on sale by its own name, never a fixed "বেসিক".
  it('names whichever plan is cheapest by the month, in either language', () => {
    const others = {
      plans: [plan('Growth', 3, {}), plan('Starter', 2, {})],
      terms: [MONTH],
      prices: [
        { planId: 'Growth', billingTermId: 'month', price: '649.00' },
        { planId: 'Starter', billingTermId: 'month', price: '349.00' },
      ],
    };
    expect(texts(builder('bn').cards(others, null, RATES, trial).trial?.more)).toEqual([
      'তারপর Starter ৳349 থেকে',
    ]);
    expect(texts(builder('en').cards(others, null, RATES, trial).trial?.more)).toEqual([
      'Then Starter from ৳349 a month',
    ]);
  });

  it('reads the trial_days setting, in the card and the lead', () => {
    const short = { ...trial, days: 14 };
    expect(builder('en').cards(catalogue, null, RATES, short).trial?.days).toBe('· 14 days');
    expect(builder('en').lead(catalogue, 14)).toMatch(/free 14-day trial/);
  });

  it('is left out when the trial could not be read', () => {
    expect(builder('bn').cards(catalogue, null, RATES, null).trial).toBeNull();
  });
});
