import { ItemCondition, StockState } from '@lytronix/validators/enums';
import type { PublicProduct } from '../api/storefront-api';

// Small-fixes batch 5 (the owner, 2026-12-07: "shop SEO basics"): a product's page and its landing link tell search
// engines what it is -- schema.org's Product, as Google's product snippets read it: its name, photos, description, and
// its price in taka with whether it can be ordered. Shoppers never see it.

const CURRENCY = 'BDT';
// Google reads a long description, but no more than this.
const DESCRIPTION_MAX = 5000;

const CONDITIONS: Record<ItemCondition, string> = {
  [ItemCondition.New]: 'https://schema.org/NewCondition',
  [ItemCondition.Refurbished]: 'https://schema.org/RefurbishedCondition',
  [ItemCondition.Used]: 'https://schema.org/UsedCondition',
};

/**
 * Whether it can be ordered: in stock (low stock too), or out of stock -- which still takes orders, each waiting for the
 * stock it lacks (INV-25, orders beyond stock) -- so it is a back order, never "out of stock".
 */
function availabilityOf(state: StockState): string {
  return state === StockState.Out ? 'https://schema.org/BackOrder' : 'https://schema.org/InStock';
}

/**
 * The product as schema.org's Product. One price is one Offer; a product whose items cost differently is an
 * AggregateOffer from its lowest to its highest price, counting its items that can be ordered. A product with no price
 * yet has no offer.
 */
export function productStructuredData(
  product: PublicProduct,
  shopName: string,
  url: string,
): Record<string, unknown> {
  const photos = product.images.map((image) => image.urls.main);
  const images = photos.length > 0 ? photos : product.cover ? [product.cover.urls.main] : [];
  const description = product.description?.replace(/\s+/g, ' ').trim().slice(0, DESCRIPTION_MAX);
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    url,
    sku: product.id,
    ...(images.length > 0 ? { image: images } : {}),
    ...(description ? { description } : {}),
    ...offersOf(product, shopName, url),
  };
}

function offersOf(product: PublicProduct, shopName: string, url: string): Record<string, unknown> {
  if (product.minPrice === null) return {};
  const shared = {
    url,
    priceCurrency: CURRENCY,
    availability: availabilityOf(product.stockState),
    itemCondition: CONDITIONS[product.condition],
    seller: { '@type': 'Organization', name: shopName },
  };
  const high = product.maxPrice ?? product.minPrice;
  if (Number(high) === Number(product.minPrice)) {
    return { offers: { '@type': 'Offer', price: product.minPrice, ...shared } };
  }
  const orderable = product.variants.filter((variant) => variant.available).length;
  return {
    offers: {
      '@type': 'AggregateOffer',
      lowPrice: product.minPrice,
      highPrice: high,
      offerCount: orderable > 0 ? orderable : product.variants.length,
      ...shared,
    },
  };
}

/**
 * The text of the page's `<script type="application/ld+json">`: JSON with every `<` written as `<`, so a name or
 * description can never close the script early.
 */
export function jsonLdText(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
