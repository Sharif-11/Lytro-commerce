import { ShopBusy } from '@/lib/api/storefront-api';
import { robotsTxt } from '@/lib/seo/shop-sitemap';
import { loadShopPage } from '@/lib/storefront';

// Small-fixes batch 5 (the owner, 2026-12-07): the shop's robots.txt, naming its sitemap at its main address. Before it,
// the storefront had none, so a shop's address answered only Cloudflare's own content-signals text. A shop kept out of
// search (CS-9), a paused one (PYG-23), a closed or unknown host, or a server too busy to say, gets no sitemap line --
// never an error, which would stop search engines crawling the shop at all. Kept five minutes by anyone.
export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
  return new Response(robotsTxt(await sitemapUrl()), {
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'public, max-age=300',
    },
  });
}

/** Where the shop's sitemap is, or null when it has none. */
async function sitemapUrl(): Promise<string | null> {
  try {
    const page = await loadShopPage();
    if (page.state !== 'open' || page.info.hiddenFromSearch === true) return null;
    // Slice 13: at its main address, on whichever of the shop's hosts robots.txt is asked.
    return `${page.shop.publicOrigin}/sitemap.xml`;
  } catch (error) {
    if (error instanceof ShopBusy) return null;
    throw error;
  }
}
