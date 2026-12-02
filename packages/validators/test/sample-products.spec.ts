import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  MIXED_SAMPLE_SET,
  SAMPLE_SETS,
  SAMPLE_SET_OF_TYPE,
  STARTING_THEME,
  StockState,
  isSampleId,
  sampleCategoryId,
  sampleChoiceId,
  sampleLineAttributes,
  sampleOfProduct,
  sampleOfVariant,
  sampleOptionId,
  samplePhotoUrl,
  sampleProductId,
  sampleSaving,
  sampleSetKeyFor,
  sampleSetOf,
  sampleStock,
  sampleVariantId,
  sampleVariantOf,
  sampleVariants,
  type SampleSet,
} from '../src';

// ONBOARDING-FLOW-DESIGN §7.2 (the owner, 2026-12-02: "must be looked like a real full shop"): the sample catalogue is
// data; these keep every set whole -- a full shop for every shop type -- as it grows.
const ROOT = join(__dirname, '../../..');
const STOREFRONT_PUBLIC = join(ROOT, 'apps/storefront/public');
const SOURCES = readFileSync(
  join(ROOT, 'docs/brand/sample-photos/onboarding-samples/SOURCES.md'),
  'utf8',
);
const sets = Object.values(SAMPLE_SETS);
const products = sets.flatMap((set) => set.products);
const categories = sets.flatMap((set) => set.categories);
const setOf = (key: string): SampleSet => {
  const set = SAMPLE_SETS[key];
  if (!set) throw new Error(`no set ${key}`);
  return set;
};

/** The shop types the platform offers: the keys control.business_type_presets is seeded with (PST-01). */
function presetKeys(): string[] {
  const drizzle = join(ROOT, 'packages/db/drizzle');
  const keys: string[] = [];
  for (const file of readdirSync(drizzle).filter((name) => name.endsWith('.sql'))) {
    const sql = readFileSync(join(drizzle, file), 'utf8');
    for (const insert of sql.split('INSERT INTO control.business_type_presets').slice(1)) {
      const values = insert.slice(0, insert.indexOf(') AS p'));
      for (const match of values.matchAll(/^\s*\('([a-z_]+)', '/gmu)) keys.push(match[1] ?? '');
    }
  }
  return keys;
}

describe('the sample sets', () => {
  const types = presetKeys();

  it('gives every shop type its own set; a skipped type, "other" and an unknown one the mixed set', () => {
    expect(types).toContain('clothing');
    expect(types).toContain('other');
    expect(types.length).toBeGreaterThanOrEqual(11);
    for (const type of types.filter((each) => each !== 'other')) {
      const key = sampleSetKeyFor(type);
      expect(key, type).not.toBe(MIXED_SAMPLE_SET);
      expect(sampleSetOf(key)?.key, type).toBe(key);
    }
    // Each type's set is its own: no two types share one.
    const owned = Object.values(SAMPLE_SET_OF_TYPE);
    expect(new Set(owned).size).toBe(owned.length);
    expect(sampleSetKeyFor('other')).toBe(MIXED_SAMPLE_SET);
    expect(sampleSetKeyFor(null)).toBe(MIXED_SAMPLE_SET);
    expect(sampleSetKeyFor('somewhere_new')).toBe(MIXED_SAMPLE_SET);
    for (const type of Object.keys(STARTING_THEME)) {
      expect(sampleSetOf(sampleSetKeyFor(type)), type).not.toBeNull();
    }
    expect(sampleSetOf('gone')).toBeNull();
    expect(sampleSetOf(null)).toBeNull();
  });

  it('fills every set like a real shop: 16 to 20 products in 5 or 6 categories, 3 or more in each', () => {
    for (const set of sets) {
      expect(set.products.length, set.key).toBeGreaterThanOrEqual(16);
      expect(set.products.length, set.key).toBeLessThanOrEqual(20);
      expect(set.categories.length, set.key).toBeGreaterThanOrEqual(5);
      expect(set.categories.length, set.key).toBeLessThanOrEqual(6);
      for (const category of set.categories) {
        const count = set.products.filter((product) => product.category === category.key).length;
        expect(count, `${set.key} ${category.key}`).toBeGreaterThanOrEqual(3);
      }
      const own = new Set(set.categories.map((category) => category.key));
      for (const product of set.products) expect(own.has(product.category), product.key).toBe(true);
    }
  });

  it('gives every set something on sale, something with choices, something low, something out and some new', () => {
    for (const set of sets) {
      const states = set.products.map(sampleStock);
      expect(states, set.key).toContain(StockState.Out);
      expect(states, set.key).toContain(StockState.Low);
      const onSale = set.products.some((product) =>
        sampleVariants(product).some((variant) => sampleSaving(variant) > 0),
      );
      expect(onSale, set.key).toBe(true);
      expect(
        set.products.some((product) => product.option !== undefined),
        set.key,
      ).toBe(true);
      // Some are under PRODUCT_NEW_DAYS (নতুন), the rest older, so the home's rows differ.
      const fresh = set.products.filter((product) => product.addedDaysAgo < 14);
      expect(fresh.length, set.key).toBeGreaterThanOrEqual(3);
    }
  });

  it('draws the mixed set from the other sets, the same products and categories', () => {
    const mixed = setOf(MIXED_SAMPLE_SET);
    const others = sets.filter((set) => set.key !== MIXED_SAMPLE_SET);
    const from = new Set(
      mixed.products.map(
        (product) => others.find((set) => set.products.includes(product))?.key ?? 'none',
      ),
    );
    expect(from.has('none')).toBe(false);
    expect(from.size).toBeGreaterThanOrEqual(5);
    for (const category of mixed.categories) {
      expect(others.some((set) => set.categories.includes(category))).toBe(true);
    }
  });

  it('keeps every key unique, the same key always the same data', () => {
    const byKey = new Map<string, unknown>();
    for (const each of [...products, ...categories]) {
      const held = byKey.get(each.key);
      if (held !== undefined) expect(held, each.key).toBe(each);
      byKey.set(each.key, each);
    }
    for (const product of products) {
      const choices = product.option?.choices ?? [];
      expect(new Set(choices.map((choice) => choice.key)).size, product.key).toBe(choices.length);
      for (const choice of choices) expect(choice.key, product.key).toMatch(/^[a-z0-9-]+$/u);
    }
  });

  it('prices each sample above nothing, a regular price above its price, a priced choice as the product says', () => {
    for (const product of products) {
      expect(product.price, product.key).toBeGreaterThan(0);
      if (product.regularPrice !== null) {
        expect(product.regularPrice, product.key).toBeGreaterThan(product.price);
      }
      for (const variant of sampleVariants(product)) {
        expect(variant.price, product.key).toBeGreaterThan(0);
        if (variant.regularPrice !== null) {
          expect(variant.regularPrice, product.key).toBeGreaterThan(variant.price);
        }
      }
      // Choices priced apart: the product's own price and regular price are its first choice's.
      const first = product.option?.choices[0];
      if (first?.price !== undefined) {
        expect(product.price, product.key).toBe(first.price);
        expect(product.regularPrice, product.key).toBe(first.regularPrice ?? null);
      }
      for (const choice of product.option?.choices ?? []) {
        if (choice.color !== undefined)
          expect(choice.color, product.key).toMatch(/^#[0-9a-f]{6}$/u);
      }
      expect(product.name.bn.length * product.name.en.length, product.key).toBeGreaterThan(0);
      expect(product.description.bn.length * product.description.en.length).toBeGreaterThan(0);
    }
  });

  it('serves every photo it names as WebP of about 100 KB, and serves no photo it does not name', () => {
    const named = new Set([...products, ...categories].map((each) => each.photo));
    for (const photo of named) {
      expect(photo, photo).toMatch(/\.webp$/u);
      const file = join(STOREFRONT_PUBLIC, samplePhotoUrl(photo));
      expect(existsSync(file), photo).toBe(true);
      expect(statSync(file).size, photo).toBeLessThanOrEqual(125_000);
    }
    const root = join(STOREFRONT_PUBLIC, 'samples');
    let total = 0;
    for (const folder of readdirSync(root)) {
      for (const file of readdirSync(join(root, folder))) {
        expect(named.has(`${folder}/${file}`), `${folder}/${file} is named nowhere`).toBe(true);
        total += statSync(join(root, folder, file)).size;
      }
    }
    expect(total).toBeLessThanOrEqual(15_000_000);
  });

  it('lists every photo in SOURCES.md with its source page and licence', () => {
    const rows = new Map(
      SOURCES.split('\n')
        .filter((line) => line.startsWith('| ') && !line.startsWith('| File'))
        .map((line) => {
          const cells = line.split('|').map((cell) => cell.trim());
          return [cells[1] ?? '', cells] as const;
        }),
    );
    for (const photo of new Set([...products, ...categories].map((each) => each.photo))) {
      const row = rows.get(photo);
      expect(row, `${photo} has no SOURCES.md row`).toBeDefined();
      expect(row?.[3], photo).toMatch(/^https:\/\/(bonikai\.shop|www\.pexels\.com)\//u);
      expect(row?.[4], photo).toMatch(/Pexels licence|bonikai\.shop/u);
    }
  });

  // The owner, 2026-11-30: স্যাম্পল, never নমুনা. And a sample never names a maker: its words are generic.
  it('never says নমুনা, nor names a brand', () => {
    expect(JSON.stringify(SAMPLE_SETS)).not.toContain('নমুনা');
    const brands =
      /\b(apple|iphone|samsung|xiaomi|redmi|realme|oppo|vivo|huawei|nokia|sony|jbl|philips|walton|nike|adidas|puma|gucci|dior|chanel|casio|nivea|pran|radhuni|beximco|youtube|netflix|facebook)\b/iu;
    for (const product of products) {
      expect(`${product.name.en} ${product.description.en}`, product.key).not.toMatch(brands);
    }
  });
});

describe('the sample IDs', () => {
  it('are fixed by the key, distinct, and shaped like any other ID', () => {
    const unique = [...new Set(products)];
    const ids = [
      ...unique.map((product) => sampleProductId(product.key)),
      ...unique.flatMap((product) => sampleVariants(product).map((variant) => variant.id)),
      ...unique.flatMap((product) =>
        (product.option?.choices ?? []).map((choice) => sampleChoiceId(product.key, choice.key)),
      ),
      ...unique
        .filter((product) => product.option !== undefined)
        .map((product) => sampleOptionId(product.key)),
      ...[...new Set(categories)].map((category) => sampleCategoryId(category.key)),
    ];
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u);
      expect(isSampleId(id)).toBe(true);
    }
    expect(sampleProductId('clothing-kids-hoodie')).toBe(sampleProductId('clothing-kids-hoodie'));
    expect(isSampleId('0b7c2c6e-1b0a-4f7e-9c1d-2a3b4c5d6e7f')).toBe(false);
  });

  it("find a set's own product by its ID or any of its variants, and nothing of another set", () => {
    const clothing = setOf('clothing');
    const cosmetics = setOf('cosmetics');
    const panjabi = clothing.products.find((p) => p.key === 'clothing-embroidered-panjabi');
    const khimar = clothing.products.find((p) => p.key === 'clothing-georgette-khimar');
    if (!panjabi || !khimar) throw new Error('the samples');
    expect(sampleOfProduct(clothing, sampleProductId(panjabi.key))).toBe(panjabi);
    // A product without choices has its one variant; one with choices a variant per choice, and none of its own.
    expect(sampleOfVariant(clothing, sampleVariantId(khimar.key).toUpperCase())).toBe(khimar);
    expect(sampleOfVariant(clothing, sampleVariantId(panjabi.key, 'xl'))).toBe(panjabi);
    expect(sampleOfVariant(clothing, sampleVariantId(panjabi.key))).toBeNull();
    expect(sampleOfVariant(cosmetics, sampleVariantId(panjabi.key, 'xl'))).toBeNull();
    expect(sampleOfProduct(clothing, sampleVariantId(khimar.key))).toBeNull();
    expect(sampleVariantOf(clothing, 'not-an-id')).toBeNull();
  });
});

describe('a sample with choices', () => {
  const grocery = setOf('grocery');
  const clothing = setOf('clothing');
  const find = (set: SampleSet, key: string) => {
    const found = set.products.find((product) => product.key === key);
    if (!found) throw new Error(key);
    return found;
  };
  const rice = find(grocery, 'grocery-miniket-rice');
  const panjabi = find(clothing, 'clothing-embroidered-panjabi');
  const romper = find(clothing, 'clothing-baby-romper');
  const khimar = find(clothing, 'clothing-georgette-khimar');

  it('prices each choice as written, on sale only where it says so', () => {
    const priced = sampleVariants(rice).map((variant) => [
      variant.choice?.name.bn,
      variant.price,
      variant.regularPrice,
    ]);
    expect(priced).toEqual([
      ['৫ কেজি', 420, 450],
      ['১০ কেজি', 820, null],
      ['২৫ কেজি', 2000, null],
    ]);
    // Choices at the product's own price share its regular price.
    expect(sampleVariants(panjabi).every((variant) => variant.price === 1650)).toBe(true);
    expect(sampleVariants(panjabi).every((variant) => variant.regularPrice === 1950)).toBe(true);
    expect(sampleSaving({ price: 1650, regularPrice: 1950 })).toBe(15);
  });

  it('says a choice with few left is low, one with none out, and the sample out only when all are', () => {
    const states = Object.fromEntries(
      sampleVariants(panjabi).map((variant): [string, StockState] => [
        variant.choice?.key ?? '',
        variant.stockState,
      ]),
    );
    expect(states).toEqual({ m: 'in', l: 'in', xl: 'in', xxl: 'low' });
    expect(sampleStock(panjabi)).toBe(StockState.Low);
    expect(sampleVariants(romper).every((variant) => variant.stockState === StockState.Out)).toBe(
      true,
    );
    expect(sampleStock(romper)).toBe(StockState.Out);
  });

  it("keeps the choice on an order line as a real line's attribute", () => {
    const xl = sampleVariants(panjabi).find((variant) => variant.choice?.key === 'xl');
    const [kg5] = sampleVariants(rice);
    const [only] = sampleVariants(khimar);
    if (!xl || !kg5 || !only) throw new Error('the variants');
    expect(sampleLineAttributes(panjabi, xl, 'bn')).toEqual([
      { name: 'সাইজ', value: 'XL', dataType: 'enum_single', unitKind: null, variantDefining: true },
    ]);
    expect(sampleLineAttributes(rice, kg5, 'en')[0]).toMatchObject({
      name: 'Weight',
      value: '5 kg',
    });
    expect(sampleLineAttributes(khimar, only, 'bn')).toEqual([]);
  });
});
