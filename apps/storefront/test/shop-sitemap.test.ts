import { describe, expect, it } from 'vitest';
import { robotsTxt, sitemapPaths, sitemapXml, type SitemapShop } from '../src/lib/seo/shop-sitemap';

// Small-fixes batch 5 (the owner, 2026-12-07): a shop's sitemap lists every page a shopper can open, at the shop's main
// address, and its robots.txt says where it is.

const shop = (values: Partial<SitemapShop> = {}): SitemapShop => ({
  storefrontOn: true,
  categories: [
    {
      slug: 'sharee',
      productCount: 4,
      children: [
        { slug: 'katan', productCount: 2, children: [] },
        { slug: 'empty-one', productCount: 0, children: [] },
      ],
    },
    { slug: 'পাঞ্জাবি', productCount: 1, children: [] },
  ],
  productIds: ['a1', 'b2', 'a1'],
  onSale: true,
  offerSlugs: ['eid-sale'],
  ...values,
});

describe("a shop's sitemap (batch 5)", () => {
  it('lists the home, New arrivals, On sale, each running offer, categories with products and each product once', () => {
    expect(sitemapPaths(shop())).toEqual([
      '/',
      '/new',
      '/offers',
      '/offers/eid-sale',
      '/c/sharee',
      '/c/katan',
      '/c/পাঞ্জাবি',
      '/p/a1',
      '/p/b2',
    ]);
  });

  it('leaves On sale out while nothing is on sale', () => {
    expect(sitemapPaths(shop({ onSale: false, offerSlugs: [] }))).not.toContain('/offers');
  });

  it("lists only the products' landing links while the storefront is off (SFT-16)", () => {
    expect(sitemapPaths(shop({ storefrontOn: false }))).toEqual(['/l/a1', '/l/b2']);
  });

  it('writes each address at the main address, a Bangla slug percent-encoded, as XML', () => {
    const xml = sitemapXml('https://megh.com', ['/', '/c/পাঞ্জাবি', '/offers/a&b']);
    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect(xml).toContain('<url><loc>https://megh.com/</loc></url>');
    expect(xml).toContain(
      '<loc>https://megh.com/c/%E0%A6%AA%E0%A6%BE%E0%A6%9E%E0%A7%8D%E0%A6%9C%E0%A6%BE%E0%A6%AC%E0%A6%BF</loc>',
    );
    expect(xml).toContain('<loc>https://megh.com/offers/a&amp;b</loc>');
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
  });
});

describe("a shop's robots.txt (batch 5)", () => {
  it('lets every page be crawled and names the sitemap', () => {
    expect(robotsTxt('https://megh.lytro.app/sitemap.xml')).toBe(
      'User-agent: *\nAllow: /\n\nSitemap: https://megh.lytro.app/sitemap.xml\n',
    );
  });

  it('names no sitemap for a shop that has none', () => {
    expect(robotsTxt(null)).toBe('User-agent: *\nAllow: /\n');
  });
});
