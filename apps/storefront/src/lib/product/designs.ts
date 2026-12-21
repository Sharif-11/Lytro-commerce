import { shownDesignName } from '@lytronix/validators/common';
import type {
  ProductImage,
  ProductOption,
  ProductVariant,
  PublicProduct,
} from '../api/storefront-api';

// ATR-19, ATR-20 (PHOTO-DESIGNS-PLAN PD-4 to PD-7, PD-12, PD-17, PD-28): a product's photos as the choice of its designs.
// A design is a value of the product's designs option; its photos are the product's photos naming it, its first one its
// cover. The shopper chooses by tapping a photo; a design the seller named shows its name under it (PF-13).

/** One photo a shopper can choose by: where it sits in the gallery, and the design it shows. */
export interface PhotoCard {
  /** Its place among the product's photos, which is its place in the gallery. */
  at: number;
  image: ProductImage;
  designId: string;
}

/** The product's designs option, or null for a product without designs. */
export function designOptionOf(product: Pick<PublicProduct, 'options'>): ProductOption | null {
  return product.options.find((option) => option.designs) ?? null;
}

/**
 * PD-4, PD-12: the photo cards: every photo that is a design, in the gallery's order. None for a product with one design
 * (that design is chosen) or none at all.
 */
export function photoCardsOf(product: Pick<PublicProduct, 'options' | 'images'>): PhotoCard[] {
  const option = designOptionOf(product);
  if (!option || option.values.length < 2) return [];
  const offered = new Set(option.values.map((value) => value.id));
  return product.images.flatMap((image, at) =>
    image.designId !== null && offered.has(image.designId)
      ? [{ at, image, designId: image.designId }]
      : [],
  );
}

/**
 * PF-13 (the owner 2026-12-14, reversing PD-4's "no name" for named designs only): the name under a design's photo
 * cards, as the seller typed it; '' for a design the seller didn't name, which shows none.
 */
export function designNameOf(product: Pick<PublicProduct, 'options'>, designId: string): string {
  const value = designOptionOf(product)?.values.find((each) => each.id === designId);
  return shownDesignName(value?.value);
}

/** PD-7: a design's cover, its first photo. */
export function designCoverOf(
  product: Pick<PublicProduct, 'images'>,
  designId: string,
): ProductImage | null {
  return product.images.find((image) => image.designId === designId) ?? null;
}

/** The design a variant shows, or null for a variant of a product without designs. */
export function designOfVariant(
  product: Pick<PublicProduct, 'options'>,
  variant: Pick<ProductVariant, 'optionIds'>,
): string | null {
  const option = designOptionOf(product);
  if (!option) return null;
  return option.values.find((value) => variant.optionIds.includes(value.id))?.id ?? null;
}

/**
 * PD-6, STO-09: the photo a cart line, the landing page's summary and the order show for a variant: its design's cover,
 * else the product's cover (its first photo, else its video's poster); the thumbnail's address, or null for a product
 * with neither.
 */
export function lineImageOf(
  product: Pick<PublicProduct, 'options' | 'images' | 'cover'>,
  variant: Pick<ProductVariant, 'optionIds'> | null,
): string | null {
  const designId = variant ? designOfVariant(product, variant) : null;
  const cover = designId === null ? null : designCoverOf(product, designId);
  return (cover ?? product.cover)?.urls.thumbnail ?? null;
}

/** PD-17: a design none of whose variants can be bought: its cards are greyed and can't be chosen. */
export function designSoldOut(product: Pick<PublicProduct, 'variants'>, designId: string): boolean {
  return !product.variants.some(
    (variant) => variant.available && variant.optionIds.includes(designId),
  );
}

// PD-28: the gallery's shape is held between these, so a very tall photo isn't a strip and a wide one shows square.
const TALLEST = 9 / 16;
const WIDEST = 1;
/** The prototype's 4:5, for a product whose first photo's size isn't known. */
const DRAWN = 4 / 5;

/** PD-28: the gallery's shape, width over height: the product's first photo's, held between 9:16 and 1:1. */
export function galleryShapeOf(product: Pick<PublicProduct, 'images'>): number {
  const first = product.images[0];
  if (!first || !first.width || !first.height) return DRAWN;
  return Math.min(WIDEST, Math.max(TALLEST, first.width / first.height));
}

/**
 * STOREFRONT-BUILDER-PLAN DC-3, PD-24, amended by the owner 2026-12-21: the design a link names -- a design card's (`?d=`),
 * else its variant's (`?v=`) -- whose photo the page opens on. It chooses nothing: only the shopper's own tap does. Null
 * for a link naming none, a product without photo cards, or a design that isn't offered.
 */
export function linkedDesignOf(
  product: Pick<PublicProduct, 'options' | 'images' | 'variants'>,
  link: { variantId: string | null; designId: string | null },
): string | null {
  const linked = product.variants.find((variant) => variant.id === link.variantId);
  const designId = link.designId ?? (linked ? designOfVariant(product, linked) : null);
  if (designId === null || designSoldOut(product, designId)) return null;
  return photoCardsOf(product).some((card) => card.designId === designId) ? designId : null;
}
