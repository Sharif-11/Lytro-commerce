import type { PublicProduct } from '@/lib/api/storefront-api';
import { VariantChoice } from '@/lib/product/variant-choice';
import { ViewContentEvent } from '../landing/meta-pixel';

/** LND-15, MO-1: a product's page told to the shop's pixel, with the IDs the catalog feed lists: the linked variant, or
    every variant the page offers. Nothing for a shop with no pixel. */
export function viewContentFor(
  pixelId: string | null,
  product: PublicProduct,
  linkedVariantId: string | null,
  openInBrowser: boolean,
) {
  if (!pixelId) return null;
  const choice = new VariantChoice(product.options, product.variants);
  const opened = choice.variantFor(choice.initial(linkedVariantId));
  const contentIds =
    linkedVariantId !== null && opened
      ? [opened.id]
      : product.variants.map((variant) => variant.id);
  const value = opened
    ? Number(opened.price)
    : product.minPrice === null
      ? null
      : Number(product.minPrice);
  return (
    <ViewContentEvent
      contentIds={contentIds}
      value={value}
      {...(openInBrowser ? { linkable: product.variants } : {})}
    />
  );
}
