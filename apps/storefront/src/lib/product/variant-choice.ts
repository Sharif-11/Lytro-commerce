import type { ProductOption, ProductVariant, PublicProduct } from '../api/storefront-api';

/** Batch 4: a product with no variant that can be bought -- every one switched off -- has no page; its link is gone. */
export function nothingToOrder(product: Pick<PublicProduct, 'variants'>): boolean {
  return product.variants.every((variant) => !variant.available);
}

/** The value picked for each variant-defining attribute, by attribute id. */
export type Selection = Readonly<Record<string, string>>;

// SFT-04, ATR-07, LND-06: which variant a shopper's picks name, which values lead nowhere they can buy, and what a link
// with `?v=` opens with. A product's variants each name one value of every option attribute (or none, for a product
// without options, which has exactly one variant).
export class VariantChoice {
  private readonly attributeOfValue = new Map<string, string>();

  constructor(
    private readonly options: readonly ProductOption[],
    private readonly variants: readonly ProductVariant[],
  ) {
    for (const option of options) {
      for (const value of option.values) this.attributeOfValue.set(value.id, option.attributeId);
    }
  }

  /** The picks a page opens with: the linked variant's while it can be bought, else the first one that can, else the
      first. A variant the seller switched off is never shown (batch 4), so a link to one opens on what can be. */
  initial(linkedVariantId?: string | null): Selection {
    const linked = linkedVariantId
      ? this.variants.find((variant) => variant.id === linkedVariantId && variant.available)
      : undefined;
    const opening =
      linked ?? this.variants.find((variant) => variant.available) ?? this.variants[0];
    return opening ? this.selectionOf(opening) : {};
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

  /**
   * What a product page opens with (PD-4, PD-24): as `initial`, except that a product with more than one design opens with
   * none chosen, so a design is only ever the shopper's own tap; a shared link (`?v=`) opens on its variant's design.
   */
  opening(linkedVariantId?: string | null): Selection {
    const selection = this.initial(linkedVariantId);
    const linked =
      linkedVariantId !== null &&
      linkedVariantId !== undefined &&
      this.variants.some((variant) => variant.id === linkedVariantId);
    const designs = this.options.find((option) => option.designs);
    if (linked || !designs || designs.values.length < 2) return selection;
    return Object.fromEntries(
      Object.entries(selection).filter(([attributeId]) => attributeId !== designs.attributeId),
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
      (a design before its photo is tapped, PD-4) is open to any of its values. */
  canBuyWith(selection: Selection, attributeId: string, valueId: string): boolean {
    const picked = Object.values({ ...selection, [attributeId]: valueId });
    return this.variants.some(
      (variant) => variant.available && picked.every((value) => variant.optionIds.includes(value)),
    );
  }

  /**
   * Picks one value. The other picks stay when they still name something that can be bought; otherwise they move to the
   * buyable combination with this value that keeps most of them (batch 4: nothing says a combination is off). A choice
   * not made yet -- a design before its photo is tapped (PD-4) -- stays unmade.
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
    const moved = this.selectionOf(best);
    for (const key of others) next[key] = moved[key] ?? next[key] ?? '';
    return next;
  }

  private selectionOf(variant: ProductVariant): Selection {
    const selection: Record<string, string> = {};
    for (const valueId of variant.optionIds) {
      const attributeId = this.attributeOfValue.get(valueId);
      if (attributeId) selection[attributeId] = valueId;
    }
    return selection;
  }
}
