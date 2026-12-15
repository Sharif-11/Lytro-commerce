import type { PublicProduct } from '@/lib/api/storefront-api';
import type { OpenShopPage } from '@/lib/storefront';
import { jsonLdText, productStructuredData } from '@/lib/seo/product-structured-data';

/**
 * Small-fixes batch 5: the product as search engines read it (lib/seo/product-structured-data.ts), at the page's own
 * address on the shop's main one. Never in a seller's preview, whose samples are no shop's products.
 */
export function ProductJsonLd({
  page,
  product,
  path,
}: {
  page: OpenShopPage;
  product: PublicProduct;
  /** The page's own path, as its canonical link names it (/p/<id> or /l/<id>). */
  path: string;
}) {
  if (page.shopper.preview !== undefined) return null;
  const data = productStructuredData(product, page.info.name, `${page.shop.publicOrigin}${path}`);
  return (
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(data) }} />
  );
}
