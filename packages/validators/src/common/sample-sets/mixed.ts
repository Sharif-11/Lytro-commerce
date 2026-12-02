import type { SampleCategory, SampleProduct, SampleSet } from '../sample-products';
import { CLOTHING_SET } from './clothing';
import { COSMETICS_SET } from './cosmetics';
import { FOOD_BAKERY_SET } from './food-bakery';
import { HOME_DECOR_SET } from './home-decor';
import { MOBILES_GADGETS_SET } from './mobiles-gadgets';
import { SHOES_BAGS_SET } from './shoes-bags';

/** A skipped shop type, "other", and any type without a set of its own get this one (§7.2). */
export const MIXED_SAMPLE_SET = 'mixed';

const SOURCES = [
  CLOTHING_SET,
  COSMETICS_SET,
  SHOES_BAGS_SET,
  MOBILES_GADGETS_SET,
  HOME_DECOR_SET,
  FOOD_BAKERY_SET,
];
const products = SOURCES.flatMap((set) => set.products);
const categories = SOURCES.flatMap((set) => set.categories);

/** The other sets' own products and categories, the same objects (so the same IDs), in the order named. */
function picked<T extends SampleProduct | SampleCategory>(
  from: readonly T[],
  keys: readonly string[],
): T[] {
  return keys.flatMap((key) => from.filter((each) => each.key === key));
}

// The general set: a general store's six departments, three of each, in the Bold theme a skipped type starts on.
export const MIXED_SET: SampleSet = {
  key: MIXED_SAMPLE_SET,
  categories: picked(categories, [
    'clothing-three-piece',
    'shoes-ladies-bags',
    'cosmetics-body-care',
    'gadgets-watches',
    'home-dining',
    'food-honey',
  ]),
  products: picked(products, [
    'gadgets-smartwatch',
    'clothing-embroidered-three-piece',
    'shoes-handbag',
    'food-sundarban-honey',
    'cosmetics-body-lotion',
    'home-tea-cup-set',
    'clothing-unstitched-three-piece',
    'gadgets-smartwatch-pink',
    'shoes-shoulder-bag',
    'cosmetics-turmeric-body-oil',
    'food-mustard-honey',
    'home-dinner-set',
    'clothing-printed-three-piece',
    'shoes-clutch',
    'food-cane-jaggery',
    'home-jute-basket',
    'gadgets-round-smartwatch',
    'cosmetics-body-scrub',
  ]),
};
