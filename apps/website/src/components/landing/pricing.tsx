import { creditsOf, monthlyCreditOf, PlanCardLines } from '@lytronix/validators';
import type { Plan, PlanCatalogue, PlatformRate, TrialPlan } from '@/lib/api/plans-api';
import { Copy } from '@/lib/i18n/copy';
import type { Language } from '@/lib/i18n/language';
import { formatTaka, PricingModel } from '@/lib/pricing/pricing-model';
import type { AppUrls } from '@/lib/urls';
import {
  PricingCards,
  type PaygView,
  type PricingPlanView,
  type TrialView,
  type PricingView,
} from './pricing-cards';

const text = {
  eyebrow: { bn: 'প্রাইসিং', en: 'Pricing' },
  title: {
    bn: 'আগে কাজ করে কিনা দেখুন, তারপর সিদ্ধান্ত নিন',
    en: 'See it work first, then decide',
  },
  // PREPAID-PLAN §11 (the owner, 2026-12-03): the trial, then a plan from the cheapest monthly price.
  lead: {
    bn: 'সব প্ল্যান একই {days} দিনের ফ্রি ট্রায়াল দিয়ে শুরু। তারপর মাসে {from} থেকে।',
    en: 'Every plan starts with the same free {days}-day trial. Then from {from} a month.',
  },
  leadPlain: {
    bn: 'সব প্ল্যান একই {days} দিনের ফ্রি ট্রায়াল দিয়ে শুরু।',
    en: 'Every plan starts with the same free {days}-day trial.',
  },
  // The owner, 2026-12-08 (sketch 32-trial-card): the free trial's card.
  trialName: { bn: 'ফ্রি ট্রায়াল', en: 'Free trial' },
  trialWho: {
    bn: 'কিছু দেওয়ার আগে সব চালিয়ে দেখুন',
    en: 'Try everything before you pay anything',
  },
  trialDays: { bn: '· {days} দিন', en: '· {days} days' },
  trialNote: { bn: 'সব ফিচার, পেমেন্ট লাগবে না', en: 'Every feature, no payment needed' },
  // Small-fixes batch 5: the cheapest plan by its own name, as its card names it (was a fixed "বেসিক").
  trialThen: { bn: 'তারপর {plan} {from} থেকে', en: 'Then {plan} from {from} a month' },
  trialThenPlain: { bn: 'তারপর একটা প্ল্যান নিন', en: 'Then pick a plan' },
  trialCta: { bn: 'ফ্রি শপ খুলুন', en: 'Open a free shop' },
  // PP-2, CR-1: a plan whose price includes credits says how many it gives a month.
  credit: {
    bn: 'প্রতি মাসে {credits} ক্রেডিট পাবেন',
    en: 'Includes {credits} credits every month',
  },
  // PP-15: a plan that charges usage fees from credits says what they are.
  usageFees: {
    bn: 'ক্রেডিট থেকে SMS আর ছোট ফি: শিপ করা অর্ডারে ১.৫% (কমপক্ষে ২,০০০ ক্রেডিট), নতুন প্রোডাক্টে ১,০০০ ক্রেডিট',
    en: 'SMS and small fees from credits: 1.5% of a shipped order (at least 2,000 credits), 1,000 credits a new product',
  },
  // The same, from the rates as they stand (GET /rates), the minimum and product fee in credits (CR-1).
  usageFeesRated: {
    bn: 'ক্রেডিট থেকে SMS আর ছোট ফি: শিপ করা অর্ডারে {pct} (কমপক্ষে {min} ক্রেডিট){product}',
    en: 'SMS and small fees from credits: {pct} of a shipped order (at least {min} credits){product}',
  },
  usageProduct: { bn: ', নতুন প্রোডাক্টে {fee} ক্রেডিট', en: ', {fee} credits a new product' },
  creditRules: {
    bn: 'প্ল্যানের ক্রেডিট ফেরতযোগ্য নয়, প্ল্যানের দাম দেওয়া যায় না, রিনিউ না করলে বাতিল হয়',
    en: "Plan credits are non-refundable, can't pay for a plan, and are cancelled if you don't renew",
  },
  // PLN-21: the badge on the plan the operator marked as suggested.
  suggested: { bn: 'সাজেস্টেড প্ল্যান', en: 'Suggested plan' },
  paygName: { bn: 'পে-অ্যাজ-ইউ-গো', en: 'Pay-as-you-go' },
  paygDescription: {
    bn: 'যে দোকান আগে দেখে তারপর দিতে চায়',
    en: 'For a shop that wants to try before paying',
  },
  paygCta: { bn: 'ফ্রি দোকান খুলুন', en: 'Open a free shop' },
  unavailable: {
    bn: 'প্ল্যানের দাম এই মুহূর্তে দেখানো যাচ্ছে না। সাইন-আপের পর ড্যাশবোর্ডে সব প্ল্যান আর দাম দেখবেন।',
    en: 'Plan prices cannot be shown right now. After sign-up you will see every plan and price in the dashboard.',
  },
  note: {
    bn: 'দাম টাকায়। কুরিয়ার আপনার নিজের অ্যাকাউন্টে বুক হয়, তাই ডেলিভারি চার্জ কুরিয়ারকে যায়, আমাদের না। প্ল্যানের লিমিট লঞ্চের প্রস্তাব, রিলিজের আগে বদলাতে পারে।',
    en: 'Prices in Taka. Couriers are booked on your own courier account, so delivery charges go to the courier, not to us. Plan limits are the launch proposal and may change before release.',
  },
  // RAT-15, RAT-16: the verification fees as the rates stand, or in words when the rates can't be read.
  fees: {
    bn: 'সব প্ল্যানে পেমেন্ট যাচাইয়ের নিয়ম একই: হাতে যাচাই ফ্রি। লিসেনারে নিজে থেকে মিললে পেমেন্টের {listener}, ওয়ালেট চেকআউটে {gateway}।',
    en: 'Payment verification works the same on every plan: checking by hand is free. Automatic matching by the listener costs {listener} of the payment, a wallet checkout {gateway}.',
  },
  feesSoft: {
    bn: 'সব প্ল্যানে পেমেন্ট যাচাইয়ের নিয়ম একই: হাতে যাচাই ফ্রি। লিসেনার বা ওয়ালেট চেকআউটে নিজে থেকে মিললে পেমেন্টের ওপর ছোট একটা পার্সেন্টেজ।',
    en: 'Payment verification works the same on every plan: checking by hand is free. Automatic matching by the listener or a wallet checkout costs a small percentage of the payment.',
  },
} as const;

/** The pricing section's cards: the free trial first, then each plan for sale. */
export interface PricingCardsView {
  /** PREPAID-PLAN PP-14: pay-as-you-go is retired, so always null. */
  payg: PaygView | null;
  /** The owner, 2026-12-08: the free trial's card; null when GET /plans/trial couldn't be read. */
  trial: TrialView | null;
  view: PricingView | null;
}

/**
 * Every plan card from the plans as the operator set them (PLN-02, PLN-12, PLN-21): the same rules for every card,
 * pay-as-you-go included. A card lists what every plan shares, then each limit the plan has (an unset one read as
 * LIMIT_WHEN_UNSET says, unlimited in words, 0 crossed out), then every feature flag a card shown carries, ticked or
 * crossed out. The plan marked as suggested is the highlighted one.
 */
export class PricingViewBuilder {
  // PLN-02 (UI/UX batch 2): what each card lists, one definition shared with the dashboard's plan screen.
  private readonly lines: PlanCardLines;

  constructor(
    private readonly copy: Copy,
    private readonly urls: AppUrls,
  ) {
    this.lines = new PlanCardLines(copy.language, (value) => copy.number(value));
  }

  cards(
    catalogue: PlanCatalogue | null,
    paygPlan: Plan | null,
    rates: readonly PlatformRate[] | null,
    trialPlan: TrialPlan | null = null,
  ): PricingCardsView {
    const model = catalogue ? new PricingModel(catalogue) : null;
    const defaultTermId = model?.defaultTermId() ?? null;
    const priced = model && defaultTermId ? model.plans : [];
    const flags = this.lines.flagsOf([
      ...priced.map((item) => item.plan),
      ...(paygPlan ? [paygPlan] : []),
    ]);

    // PREPAID-PLAN PP-14: pay-as-you-go is retired -- no card for it; Basic is a plan card like the others.
    const payg: PaygView | null = null;
    const trial = this.trialCard(trialPlan, catalogue);
    if (!model || !defaultTermId || priced.length === 0) return { payg, trial, view: null };

    const terms = model.terms.map((term) => ({
      id: term.id,
      label: this.copy.language === 'bn' ? term.labelBn : term.labelEn,
      months: term.months,
      savingPercent: Math.max(
        0,
        ...priced.flatMap((plan) =>
          plan.terms.filter((p) => p.term.id === term.id).map((p) => p.savingPercent),
        ),
      ),
    }));

    const plans = priced.map(({ plan, terms: planTerms }): PricingPlanView => {
      const prices: PricingPlanView['prices'] = {};
      const signInUrls: PricingPlanView['signInUrls'] = {};
      for (const item of planTerms) {
        prices[item.term.id] = { total: formatTaka(item.price), monthly: formatTaka(item.monthly) };
        signInUrls[item.term.id] = this.urls.signIn({ planId: plan.id, termId: item.term.id });
      }
      const card = this.lines.card(plan, flags);
      const monthly = planTerms.find((p) => p.term.months === 1)?.price ?? null;
      const credits = creditsOf(monthlyCreditOf(plan.platformFee ?? null, monthly));
      const fees = plan.features?.['usage_fees'] === true;
      return {
        id: plan.id,
        name: plan.name,
        description: plan.description,
        hot: plan.suggested === true,
        lines: [...(fees ? [{ text: this.usageFees(rates), on: true }] : []), ...card.lines],
        more: [
          ...card.more,
          ...(credits > 0 ? [{ text: this.copy.of(text.creditRules), on: true }] : []),
        ],
        prices,
        signInUrls,
        credit:
          credits > 0
            ? this.copy.of(text.credit).replace('{credits}', this.copy.number(credits))
            : null,
      };
    });

    return { payg, trial, view: { terms, defaultTermId, plans } };
  }

  /** PP-15: what a plan that charges usage fees takes from credits, from the rates as they stand or in fixed words. */
  usageFees(rates: readonly PlatformRate[] | null): string {
    const pct = rateOf(rates, 'payg_order_fee_pct');
    const min = rateOf(rates, 'payg_order_fee_min');
    if (pct === null || min === null) return this.copy.of(text.usageFees);
    const product = rateOf(rates, 'payg_product_fee') ?? 0;
    return this.copy
      .of(text.usageFeesRated)
      .replace('{pct}', percent(pct))
      .replace('{min}', this.copy.number(creditsOf(min)))
      .replace(
        '{product}',
        product > 0
          ? this.copy.of(text.usageProduct).replace('{fee}', this.copy.number(creditsOf(product)))
          : '',
      );
  }

  /** §11: the section's lead -- the trial's days, then a plan from the cheapest monthly price shown. */
  lead(catalogue: PlanCatalogue | null, days = DEFAULT_TRIAL_DAYS): string {
    const from = cheapestMonthly(catalogue);
    const daysText = this.copy.number(days);
    if (from === null) return this.copy.of(text.leadPlain).replace('{days}', daysText);
    return this.copy.of(text.lead).replace('{days}', daysText).replace('{from}', formatTaka(from));
  }

  /** The owner, 2026-12-08: the free trial's card from its live limits and days; null without them. */
  trialCard(trial: TrialPlan | null, catalogue: PlanCatalogue | null): TrialView | null {
    if (!trial) return null;
    const card = this.lines.card({ limits: trial.limits }, this.lines.flagsOf([]));
    const cheapest = cheapestPlan(catalogue);
    return {
      name: this.copy.of(text.trialName),
      description: this.copy.of(text.trialWho),
      price: formatTaka(0),
      days: this.copy.of(text.trialDays).replace('{days}', this.copy.number(trial.days)),
      note: this.copy.of(text.trialNote),
      lines: card.lines,
      more: [
        {
          text:
            cheapest === null
              ? this.copy.of(text.trialThenPlain)
              : this.copy
                  .of(text.trialThen)
                  .replace('{plan}', cheapest.name)
                  .replace('{from}', formatTaka(cheapest.monthly)),
          on: true,
        },
      ],
      cta: this.copy.of(text.trialCta),
      signInUrl: this.urls.signIn(),
    };
  }

  /** The badge on the highlighted card. */
  suggestedBadge(): string {
    return this.copy.of(text.suggested);
  }

  /** PYG-01, PYG-02: pay-as-you-go's fees, as the rates stand (`GET /rates`) or in words without them. */
  paygFees(rates: readonly PlatformRate[] | null): string[] {
    return this.lines.paygFees(rates);
  }

  /** RAT-15, RAT-16: the note under the cards, with the verification fees as the rates stand. */
  feesNote(rates: readonly PlatformRate[] | null): string {
    const listener = rateOf(rates, 'listener_verification_pct');
    const gateway = rateOf(rates, 'gateway_verification_pct');
    if (listener === null || gateway === null) return this.copy.of(text.feesSoft);
    return this.copy
      .of(text.fees)
      .replace('{listener}', percent(listener))
      .replace('{gateway}', percent(gateway));
  }
}

/** The free trial's length when the site couldn't read it: the server's own default (TRL-01). */
const DEFAULT_TRIAL_DAYS = 30;

/** The cheapest monthly price a plan is sold at, or null when none is priced. */
function cheapestMonthly(catalogue: PlanCatalogue | null): number | null {
  return cheapestPlan(catalogue)?.monthly ?? null;
}

/** The plan sold cheapest by the month, and that price (the first in the plans' order on a tie); null for none. */
function cheapestPlan(catalogue: PlanCatalogue | null): { name: string; monthly: number } | null {
  const model = catalogue ? new PricingModel(catalogue) : null;
  let cheapest: { name: string; monthly: number } | null = null;
  for (const { plan, terms } of model?.plans ?? []) {
    for (const priced of terms.filter((p) => p.term.months === 1)) {
      if (cheapest === null || priced.price < cheapest.monthly) {
        cheapest = { name: plan.name, monthly: priced.price };
      }
    }
  }
  return cheapest;
}

/** A rate's value as a number, or null when the rates weren't read or don't hold it. */
function rateOf(rates: readonly PlatformRate[] | null, key: string): number | null {
  const value = rates?.find((rate) => rate.key === key)?.value;
  if (value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

/** "1.5%", "0.1%": a stored percent without its trailing zeros. */
function percent(value: number): string {
  return `${value.toLocaleString('en-US', { maximumFractionDigits: 2 })}%`;
}

export function Pricing({
  language,
  catalogue,
  paygPlan,
  trial = null,
  rates,
  urls,
}: {
  language: Language;
  catalogue: PlanCatalogue | null;
  /** PYG-01: pay-as-you-go's own limits, for its card; null when they couldn't be read. */
  paygPlan: Plan | null;
  /** The owner, 2026-12-08: the free trial's limits and days, for its card and the lead; null when unread. */
  trial?: TrialPlan | null;
  rates: readonly PlatformRate[] | null;
  urls: AppUrls;
}) {
  const copy = new Copy(language);
  const builder = new PricingViewBuilder(copy, urls);
  const { payg, trial: trialView, view } = builder.cards(catalogue, paygPlan, rates, trial);

  // The sketch's section head; the cards add the term toggle under it, since the toggle and the cards share a state.
  const head = (
    <>
      <span className="eyebrow">
        <i />
        <span>{copy.of(text.eyebrow)}</span>
      </span>
      <h2>{copy.of(text.title)}</h2>
      <p>{builder.lead(catalogue, trial?.days)}</p>
    </>
  );

  return (
    <section className="sec tint" id="pricing">
      <div className="wrap">
        <PricingCards
          language={language}
          head={head}
          badge={builder.suggestedBadge()}
          payg={payg}
          trial={trialView}
          view={view}
        />
        {!view ? <p className="pwarn">{copy.of(text.unavailable)}</p> : null}
        <p className="pnote">{builder.feesNote(rates)}</p>
        <p className="pnote">{copy.of(text.note)}</p>
      </div>
    </section>
  );
}
