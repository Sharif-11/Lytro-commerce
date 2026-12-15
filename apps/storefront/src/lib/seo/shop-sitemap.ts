import { landingPath, productPath } from '../design/card-links';
import { offerPath } from '../design/links';

// Small-fixes batch 5 (the owner, 2026-12-07: "shop SEO basics"): a shop's /sitemap.xml and /robots.txt, so search
// engines find every page a shopper can open. Pure, so they are tested without Next or the server.

/** What a shop's sitemap lists, as read for it. */
export interface SitemapShop {
  /** SFT-16: with the storefront off, only the products' landing links open. */
  storefrontOn: boolean;
  /** The shop's visible category tree; a category with no product in it is left out. */
  categories: readonly SitemapCategory[];
  /** Every active product, in stock or not (an out-of-stock one can still be ordered). */
  productIds: readonly string[];
  /** SB-9: whether On sale (/offers) has anything in it. */
  onSale: boolean;
  /** OF-8: the running offers' link names. */
  offerSlugs: readonly string[];
}

export interface SitemapCategory {
  slug: string;
  productCount: number;
  children: readonly SitemapCategory[];
}

/**
 * The paths a shop's sitemap lists. With the storefront on: the home, New arrivals, On sale while anything is, each
 * running offer, each category with products, and each product's page (its landing link is the same page, so it is
 * left out: one address per page). With the storefront off, the landing links alone, which are then its only pages.
 */
export function sitemapPaths(shop: SitemapShop): string[] {
  const products = [...new Set(shop.productIds)];
  if (!shop.storefrontOn) return products.map(landingPath);
  return [
    '/',
    '/new',
    ...(shop.onSale ? ['/offers'] : []),
    ...[...new Set(shop.offerSlugs)].map(offerPath),
    ...categoryPaths(shop.categories),
    ...products.map(productPath),
  ];
}

function categoryPaths(tree: readonly SitemapCategory[]): string[] {
  return tree.flatMap((category) => [
    ...(category.productCount > 0 ? [`/c/${category.slug}`] : []),
    ...categoryPaths(category.children),
  ]);
}

/** The sitemap's XML: each path at the shop's main address, percent-encoded (a Bangla slug included) and escaped. */
export function sitemapXml(origin: string, paths: readonly string[]): string {
  const urls = [...new Set(paths.map((path) => new URL(path, origin).href))];
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls.map((url) => `<url><loc>${escapeXml(url)}</loc></url>`),
    '</urlset>',
    '',
  ].join('\n');
}

/**
 * The shop's robots.txt: every page may be crawled (the pages for one shopper -- the cart, checkout, account, orders --
 * say noindex themselves), and where its sitemap is, when it has one.
 */
export function robotsTxt(sitemapUrl: string | null): string {
  return [
    'User-agent: *',
    'Allow: /',
    ...(sitemapUrl === null ? [] : ['', `Sitemap: ${sitemapUrl}`]),
    '',
  ].join('\n');
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
