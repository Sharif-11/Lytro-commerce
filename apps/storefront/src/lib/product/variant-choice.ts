import type { ProductOption, ProductVariant, PublicProduct } from '../api/storefront-api';

/** Batch 4: a product with no variant that can be bought -- every one switched off -- has no page; its link is gone. */
export function nothingToOrder(product: Pick<PublicProduct, 'variants'>): boolean {
  return product.variants.every((variant) => !variant.available);
}

/** The value picked for each variant-defining attribute, by attribute id. */
export type Selection = Readonly<Record<string, string>>;

// SFT-04, ATR-07: which variant a shopper's picks name, which values lead nowhere they can buy, and what is still to
// pick. A product's variants each name one value of every option attribute (or none, for a product without options, which
// has exactly one variant). The owner, 2026-12-21: "initially all variants and design and add on is unselected, customer
// needs to choose each one explicitly so that he knows what he orders" -- so nothing here ever picks for the shopper.
export class VariantChoice {
  constructor(
    private readonly options: readonly ProductOption[],
    private readonly variants: readonly ProductVariant[],
  ) {}

  /**
   * What a page opens with, and each further size or design added to the order: nothing picked, a link's variant or
   * design included (it only shows its photo, `linkedDesignOf`). An option offering a single value -- one size, or one
   * design -- leaves nothing to choose, so that value counts as chosen and shows so.
   */
  opening(): Selection {
    const selection: Record<string, string> = {};
    for (const option of this.options) {
      const [only, ...others] = option.values.filter((value) => this.offered(value.id));
      if (only && others.length === 0) selection[option.attributeId] = only.id;
    }
    return selection;
  }

  /** The options a shopper must still pick, in the page's order, by attribute. */
  unpicked(selection: Selection): string[] {
    return this.options
      .filter(
        (option) =>
          selection[option.attributeId] === undefined &&
          option.values.some((value) => this.offered(value.id)),
      )
      .map((option) => option.attributeId);
  }

  /**
   * SFT-20: the variant the page's delivery charge, tax and advance are worked out for before everything is picked: the
   * cheapest that can be bought, whose price is the one the page shows ("from"). It is never named or ordered.
   */
  cheapest(): ProductVariant | null {
    let cheapest: ProductVariant | null = null;
    for (const variant of this.variants) {
      if (!variant.available) continue;
      if (cheapest === null || Number(variant.price) < Number(cheapest.price)) cheapest = variant;
    }
    return cheapest;
  }

  /**
   * Small-fixes batch 4 (the owner, 2026-12-02: "don't say anything about stock, no stock info"): whether a value is
   * offered at all -- some variant that can be bought has it. A value none has is not shown, rather than struck through.
   */
  offered(valueId: string): boolean {
    return this.variants.some(
      (variant) => variant.available && variant.optionIds.includes(valueId),
    );
  }

  /** The variant these picks name, or null when no variant has them all. */
  variantFor(selection: Selection): ProductVariant | null {
    if (this.options.length === 0) return this.variants[0] ?? null;
    const picked = this.options.map((option) => selection[option.attributeId]);
    if (picked.some((value) => value === undefined)) return null;
    return (
      this.variants.find(
        (variant) =>
          variant.optionIds.length === picked.length &&
          picked.every((value) => value !== undefined && variant.optionIds.includes(value)),
      ) ?? null
    );
  }

  /** Whether picking this value, keeping the other picks, leads to a variant that can be bought; a choice not made yet
      is open to any of its values. */
  canBuyWith(selection: Selection, attributeId: string, valueId: string): boolean {
    const picked = Object.values({ ...selection, [attributeId]: valueId });
    return this.variants.some(
      (variant) => variant.available && picked.every((value) => variant.optionIds.includes(value)),
    );
  }

  /**
   * Picks one value. The other picks stay when they still name something that can be bought with it; otherwise as many
   * stay as can, and the rest are left to pick again -- never moved to a value the shopper didn't choose (the owner,
   * 2026-12-21). Nothing says a combination is off (batch 4), and a choice not made yet stays unmade.
   */
  pick(selection: Selection, attributeId: string, valueId: string): Selection {
    const next: Record<string, string> = { ...selection, [attributeId]: valueId };
    if (this.canBuyWith(selection, attributeId, valueId)) return next;
    const others = Object.keys(next).filter((key) => key !== attributeId);
    let best: ProductVariant | undefined;
    let kept = -1;
    for (const variant of this.variants) {
      if (!variant.available || !variant.optionIds.includes(valueId)) continue;
      const same = others.filter((key) => variant.optionIds.includes(next[key] ?? '')).length;
      if (same > kept) {
        best = variant;
        kept = same;
      }
    }
    if (!best) return next;
    const { optionIds } = best;
    return Object.fromEntries(Object.entries(next).filter(([, held]) => optionIds.includes(held)));
  }
}
