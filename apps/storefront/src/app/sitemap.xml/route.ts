import { PUBLIC_PAGE_SIZE_MAX } from '@lytronix/validators';
import { sharedRequest, type PublicShop, type ShopperRequest } from '@/lib/api/storefront-api';
import { withBusyAnswer } from '@/lib/busy-route';
import { EDGE_LIFETIMES, edgeHeaders } from '@/lib/edge/edge-cache';
import { shopPageTags } from '@/lib/edge/edge-tags';
import { showsOffers } from '@/lib/design/links';
import { mainAddressTarget } from '@/lib/request-path';
import { sitemapPaths, sitemapXml } from '@/lib/seo/shop-sitemap';
import { loadShopPage, type OpenShopPage, storefrontApi } from '@/lib/storefront';

// Small-fixes batch 5 (the owner, 2026-12-07): the shop's sitemap, at its main address -- its Lytro address, or its own
// domain while that serves (Slice 13: the other host leads there for good, as every page does). A shop kept out of
// search (CS-9) has none. Read without a seller's preview, so its samples never show. Cloudflare's edge keeps it as it
// keeps a list page, cleared with the shop's pages or a new product (D9-32); browsers keep nothing.
export const dynamic = 'force-dynamic';

// The most product pages one sitemap reads: 6,000 products, far past any plan's limit.
const PRODUCT_PAGES_MAX = 100;

export const GET = withBusyAnswer(async (): Promise<Response> => {
  const page = await loadShopPage();
  if (page.state !== 'open') return notFound();
  const target = mainAddressTarget(page.shopper.host, page.shop, '/sitemap.xml', '');
  if (target !== null) return Response.redirect(target, 308);
  const shopper = sharedRequest(page.shopper);
  const info = await storefrontApi.shop(page.shop, shopper);
  if (info.hiddenFromSearch === true) return notFound();
  const [categories, productIds] = await Promise.all([
    page.shop.storefrontEnabled
      ? storefrontApi.categories(page.shop, shopper)
      : Promise.resolve([]),
    everyProductId(page, shopper),
  ]);
  const paths = sitemapPaths({
    storefrontOn: page.shop.storefrontEnabled,
    categories,
    productIds,
    onSale: showsOffers(info),
    offerSlugs: runningOffers(info),
  });
  return new Response(sitemapXml(page.shop.publicOrigin, paths), {
    headers: {
      'content-type': 'application/xml; charset=utf-8',
      'cache-control': 'no-store',
      ...edgeHeaders(EDGE_LIFETIMES.page, shopPageTags(page.shop.slug, { listing: true })),
    },
  });
});

/** Every active product's ID, a page of the catalogue at a time, in the server's own order. */
async function everyProductId(page: OpenShopPage, shopper: ShopperRequest): Promise<string[]> {
  const ids: string[] = [];
  let cursor: string | undefined;
  for (let read = 0; read < PRODUCT_PAGES_MAX; read += 1) {
    const list = await storefrontApi.products(page.shop, shopper, {
      limit: PUBLIC_PAGE_SIZE_MAX,
      ...(cursor === undefined ? {} : { cursor }),
    });
    if (list === null) break;
    ids.push(...list.products.map((card) => card.id));
    if (list.nextCursor === null) break;
    cursor = list.nextCursor;
  }
  return ids;
}

/** OF-8: the running offers the shop's design names, by their link names. */
function runningOffers(info: PublicShop): string[] {
  return (info.design?.offers ?? []).map((offer) => offer.slug);
}

function notFound(): Response {
  return new Response('Not found', {
    status: 404,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  });
}
