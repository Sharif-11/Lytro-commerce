import type { SampleSet } from '../sample-products';
import { BOOKS_STATIONERY_SET } from './books-stationery';
import { CLOTHING_SET } from './clothing';
import { COSMETICS_SET } from './cosmetics';
import { ELECTRONICS_SET } from './electronics';
import { FOOD_BAKERY_SET } from './food-bakery';
import { GROCERY_SET } from './grocery';
import { HOME_DECOR_SET } from './home-decor';
import { MIXED_SAMPLE_SET, MIXED_SET } from './mixed';
import { MOBILES_GADGETS_SET } from './mobiles-gadgets';
import { PHARMACY_SET } from './pharmacy';
import { SHOES_BAGS_SET } from './shoes-bags';

export { MIXED_SAMPLE_SET } from './mixed';

// ONBOARDING-FLOW-DESIGN §7.2 (the owner, 2026-12-02: "must be looked like a real full shop"): a set for every shop type,
// each a shop's worth of products in six categories, shown in the theme that type starts on (STARTING_THEME).
const ALL: readonly SampleSet[] = [
  CLOTHING_SET,
  SHOES_BAGS_SET,
  COSMETICS_SET,
  ELECTRONICS_SET,
  MOBILES_GADGETS_SET,
  GROCERY_SET,
  FOOD_BAKERY_SET,
  BOOKS_STATIONERY_SET,
  PHARMACY_SET,
  HOME_DECOR_SET,
  MIXED_SET,
];

/** Every set, by its key. */
export const SAMPLE_SETS: Readonly<Record<string, SampleSet>> = Object.fromEntries(
  ALL.map((set) => [set.key, set]),
);

/**
 * Which set each shop type (a `control.business_type_presets` key) shows: its own, named the same. A type not named
 * here -- a skipped one, "other", or one added later -- shows the mixed set.
 */
export const SAMPLE_SET_OF_TYPE: Readonly<Record<string, string>> = {
  clothing: CLOTHING_SET.key,
  shoes_bags: SHOES_BAGS_SET.key,
  cosmetics: COSMETICS_SET.key,
  electronics: ELECTRONICS_SET.key,
  mobiles_gadgets: MOBILES_GADGETS_SET.key,
  grocery: GROCERY_SET.key,
  food_bakery: FOOD_BAKERY_SET.key,
  books_stationery: BOOKS_STATIONERY_SET.key,
  pharmacy: PHARMACY_SET.key,
  home_decor: HOME_DECOR_SET.key,
};

/** The set a shop of this type shows. */
export function sampleSetKeyFor(businessType: string | null): string {
  return (businessType ? SAMPLE_SET_OF_TYPE[businessType] : undefined) ?? MIXED_SAMPLE_SET;
}

/** A set by its key; null for none, or one no longer here. */
export function sampleSetOf(key: string | null | undefined): SampleSet | null {
  return key ? (SAMPLE_SETS[key] ?? null) : null;
}
