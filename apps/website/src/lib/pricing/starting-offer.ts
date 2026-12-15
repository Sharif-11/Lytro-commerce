import { creditsOf, monthlyCreditOf } from '@lytronix/validators';
import type { PlanCatalogue } from '@/lib/api/plans-api';
import type { Copy } from '@/lib/i18n/copy';
import { formatTaka, PricingModel } from './pricing-model';
import { DEFAULT_TRIAL_DAYS } from './trial-days';

/**
 * PREPAID-PLAN §11 (the owner, 2026-12-08: prices are set in the console, never written into the page): the cheapest
 * monthly price a plan is sold at, and the credits that plan gives each month -- read from the live plan catalogue, as
 * the plan cards and the pricing lead are. Null when no plan has a monthly price.
 */
export interface StartingOffer {
  price: number;
  credits: number;
}

export function startingOffer(catalogue: PlanCatalogue | null): StartingOffer | null {
  if (!catalogue) return null;
  const model = new PricingModel(catalogue);
  let best: StartingOffer | null = null;
  for (const { plan, terms } of model.plans) {
    const monthly = terms.find((p) => p.term.months === 1);
    if (!monthly) continue;
    if (best === null || monthly.price < best.price) {
      best = {
        price: monthly.price,
        credits: creditsOf(monthlyCreditOf(plan.platformFee ?? null, monthly.price)),
      };
    }
  }
  return best;
}

// The trial's days come from the trial_days setting (trial-days.ts), never written here.
const text = {
  // FAQ 01, with the cheapest plan's price, and its credits when it gives some.
  fee: {
    bn: '{days} দিনের ফ্রি ট্রায়ালের পর, হ্যাঁ: প্ল্যান মাসে {price} থেকে।',
    en: 'After the free {days}-day trial, yes: plans start at {price} a month.',
  },
  feeCredits: {
    bn: ' তাতে প্রতি মাসে {credits} ক্রেডিট পাবেন SMS আর ছোট ফি-র জন্য।',
    en: ' That includes {credits} credits a month for SMS and small fees.',
  },
  // With no price to read: the same answer with no figures.
  feePlain: {
    bn: '{days} দিনের ফ্রি ট্রায়ালের পর, হ্যাঁ: শপ চালু রাখতে একটা প্ল্যান নিন। প্রতিটা প্ল্যানের দাম ওপরের প্রাইসিং-এ আছে।',
    en: 'After the free {days}-day trial, yes: pick a plan to keep the shop running. Each plan’s price is in the pricing above.',
  },
  // The zero-risk promise about the trial.
  trial: {
    bn: '{days} দিন সব ফিচারসহ ফ্রি। তারপর শপ চালু রাখতে একটা প্ল্যান নিন, মাসে {price} থেকে।',
    en: '{days} days free with everything. Then pick a plan, from {price} a month, to keep the shop running.',
  },
  trialPlain: {
    bn: '{days} দিন সব ফিচারসহ ফ্রি। তারপর শপ চালু রাখতে একটা প্ল্যান নিন।',
    en: '{days} days free with everything. Then pick a plan to keep the shop running.',
  },
} as const;

/** FAQ 01's answer from the live offer and trial days, or with no price when there is no offer. */
export function feeAnswer(
  copy: Copy,
  offer: StartingOffer | null,
  days: number = DEFAULT_TRIAL_DAYS,
): string {
  const trial = copy.count(days);
  if (offer === null) return copy.of(text.feePlain).replace('{days}', trial);
  const head = copy
    .of(text.fee)
    .replace('{days}', trial)
    .replace('{price}', formatTaka(offer.price));
  if (offer.credits <= 0) return head;
  return head + copy.of(text.feeCredits).replace('{credits}', copy.number(offer.credits));
}

/** The zero-risk trial promise from the live offer and trial days, or with no price when there is no offer. */
export function trialPromise(
  copy: Copy,
  offer: StartingOffer | null,
  days: number = DEFAULT_TRIAL_DAYS,
): string {
  const trial = copy.count(days);
  if (offer === null) return copy.of(text.trialPlain).replace('{days}', trial);
  return copy.of(text.trial).replace('{days}', trial).replace('{price}', formatTaka(offer.price));
}
