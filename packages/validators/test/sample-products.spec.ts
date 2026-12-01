import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  MIXED_SAMPLE_SET,
  SAMPLE_SETS,
  STARTING_THEME,
  isSampleId,
  sampleCategoryId,
  sampleOfProduct,
  sampleOfVariant,
  samplePhotoUrl,
  sampleProductId,
  sampleSetKeyFor,
  sampleSetOf,
  sampleVariantId,
} from '../src';

// ONBOARDING-FLOW-DESIGN §7.2: the sample catalogue is data; these keep it whole as it grows.
const STOREFRONT_PUBLIC = join(__dirname, '../../../apps/storefront/public');
const sets = Object.values(SAMPLE_SETS);
const products = sets.flatMap((set) => set.products);
const categories = sets.flatMap((set) => set.categories);

describe('the sample sets', () => {
  it('gives each shop type its own set, and the mixed set to a skipped type, "other" and the types without one', () => {
    expect(sampleSetKeyFor('clothing')).toBe('clothing');
    expect(sampleSetKeyFor('cosmetics')).toBe('cosmetics');
    expect(sampleSetKeyFor(null)).toBe(MIXED_SAMPLE_SET);
    expect(sampleSetKeyFor('other')).toBe(MIXED_SAMPLE_SET);
    for (const type of Object.keys(STARTING_THEME)) {
      expect(sampleSetOf(sampleSetKeyFor(type)), type).not.toBeNull();
    }
    expect(sampleSetOf('gone')).toBeNull();
    expect(sampleSetOf(null)).toBeNull();
  });

  it('names a category of its own set on every product, and no key twice with different data', () => {
    for (const set of sets) {
      const own = new Set(set.categories.map((category) => category.key));
      for (const product of set.products) expect(own.has(product.category), product.key).toBe(true);
    }
    const byKey = new Map<string, unknown>();
    for (const each of [...products, ...categories]) {
      const held = byKey.get(each.key);
      if (held !== undefined) expect(held, each.key).toBe(each);
      byKey.set(each.key, each);
    }
  });

  it('prices each product above nothing, its regular price above its price when on sale', () => {
    for (const product of products) {
      expect(product.price, product.key).toBeGreaterThan(0);
      if (product.regularPrice !== null) {
        expect(product.regularPrice, product.key).toBeGreaterThan(product.price);
      }
      expect(product.name.bn.length * product.name.en.length, product.key).toBeGreaterThan(0);
      expect(product.description.bn.length * product.description.en.length).toBeGreaterThan(0);
    }
  });

  it('serves every photo it names from the storefront', () => {
    for (const each of [...products, ...categories]) {
      expect(existsSync(join(STOREFRONT_PUBLIC, samplePhotoUrl(each.photo))), each.photo).toBe(
        true,
      );
    }
  });

  // The owner, 2026-11-30: স্যাম্পল, never নমুনা.
  it('never says নমুনা', () => {
    expect(JSON.stringify(SAMPLE_SETS)).not.toContain('নমুনা');
  });
});

describe('the sample IDs', () => {
  it('are fixed by the key, distinct, and shaped like any other ID', () => {
    const ids = [
      ...products.map((product) => sampleProductId(product.key)),
      ...products.map((product) => sampleVariantId(product.key)),
      ...categories.map((category) => sampleCategoryId(category.key)),
    ];
    const unique = new Set(ids);
    // The mixed set shares the others' products and categories, by the same IDs.
    expect(unique.size).toBe(
      new Set(products.map((p) => p.key)).size * 2 + new Set(categories.map((c) => c.key)).size,
    );
    for (const id of unique) {
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
      expect(isSampleId(id)).toBe(true);
    }
    expect(sampleProductId('clothing-kids-hoodie')).toBe(sampleProductId('clothing-kids-hoodie'));
    expect(isSampleId('0b7c2c6e-1b0a-4f7e-9c1d-2a3b4c5d6e7f')).toBe(false);
  });

  it("find a set's own product by its ID or its variant, and nothing of another set", () => {
    const clothing = SAMPLE_SETS['clothing'];
    const cosmetics = SAMPLE_SETS['cosmetics'];
    if (!clothing || !cosmetics) throw new Error('the sets');
    const hoodie = clothing.products.find((product) => product.key === 'clothing-kids-hoodie');
    expect(sampleOfProduct(clothing, sampleProductId('clothing-kids-hoodie'))).toBe(hoodie);
    expect(sampleOfVariant(clothing, sampleVariantId('clothing-kids-hoodie').toUpperCase())).toBe(
      hoodie,
    );
    expect(sampleOfVariant(cosmetics, sampleVariantId('clothing-kids-hoodie'))).toBeNull();
    expect(sampleOfProduct(clothing, sampleVariantId('clothing-kids-hoodie'))).toBeNull();
  });
});
