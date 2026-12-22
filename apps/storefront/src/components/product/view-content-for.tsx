import type { PublicProduct } from '@/lib/api/storefront-api';
import { VariantChoice } from '@/lib/product/variant-choice';
import { ViewContentEvent } from '../landing/meta-pixel';

/** LND-15, MO-1: a product's page told to the shop's pixel, with the IDs the catalog feed lists: the linked variant at
    its price, or every variant at the price the page shows -- its one price, or the lowest, as nothing is picked when it
    opens (the owner, 2026-12-21). Nothing for a shop with no pixel. */
export function viewContentFor(
  pixelId: string | null,
  product: PublicProduct,
  linkedVariantId: string | null,
  openInBrowser: boolean,
) {
  if (!pixelId) return null;
  const choice = new VariantChoice(product.options, product.variants);
  const linked = product.variants.find(
    (variant) => variant.id === linkedVariantId && variant.available,
  );
  const contentIds = linked ? [linked.id] : product.variants.map((variant) => variant.id);
  const price = (linked ?? choice.variantFor(choice.opening()))?.price ?? product.minPrice;
  const value = price === null ? null : Number(price);
  return (
    <ViewContentEvent
      contentIds={contentIds}
      value={value}
      {...(openInBrowser ? { linkable: product.variants } : {})}
    />
  );
}
