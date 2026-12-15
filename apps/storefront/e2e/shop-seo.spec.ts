import { expect, type Page, test } from '@playwright/test';
import { meghShop } from './support/fixtures';
import { openShop } from './support/shop';

// Small-fixes batch 5 (the owner, 2026-12-07: "shop SEO basics"): a shop's sitemap lists every page a shopper can open,
// its robots.txt says where the sitemap is, and a product's page tells search engines what it is. Asked of the built
// storefront by a browser, at the shop's own host, as a search engine would.

/** A file the storefront answers, as a browser opening its address gets it. */
async function fetchText(
  page: Page,
  url: string,
): Promise<{ status: number; type: string; text: string }> {
  const answer = await page.goto(url);
  return {
    status: answer?.status() ?? 0,
    type: answer?.headers()['content-type'] ?? '',
    text: (await answer?.text()) ?? '',
  };
}

const locsOf = (xml: string) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);

test.describe("a shop's search engine files (batch 5)", () => {
  test('the sitemap lists the home, New arrivals, its categories and every product, at its address', async ({
    page,
  }) => {
    const shop = await openShop(page);
    const sitemap = await fetchText(page, shop.url('/sitemap.xml'));
    expect(sitemap.status).toBe(200);
    expect(sitemap.type).toContain('application/xml');
    const locs = locsOf(sitemap.text);
    expect(locs.slice(0, 2)).toEqual([shop.url('/'), shop.url('/new')]);
    expect(locs).toContain(shop.url('/c/panjabi'));
    for (const { product } of shop.fixture.products) {
      expect(locs).toContain(shop.url(`/p/${product.id}`));
    }
    expect(locs.filter((loc) => loc?.includes('/l/'))).toEqual([]);
  });

  test("lists only the products' landing links while the storefront is off", async ({ page }) => {
    const shop = await openShop(page, () => ({ storefrontEnabled: false }));
    const locs = locsOf((await fetchText(page, shop.url('/sitemap.xml'))).text);
    const landings = shop.fixture.products.map(({ product }) => shop.url(`/l/${product.id}`));
    expect([...locs].sort()).toEqual(landings.sort());
  });

  test('robots.txt lets every page be crawled and names the sitemap', async ({ page }) => {
    const shop = await openShop(page);
    const robots = await fetchText(page, shop.url('/robots.txt'));
    expect(robots.status).toBe(200);
    expect(robots.text).toBe(`User-agent: *\nAllow: /\n\nSitemap: ${shop.url('/sitemap.xml')}\n`);
  });

  test('a shop kept out of search (CS-9) has no sitemap, and its robots.txt names none', async ({
    page,
  }) => {
    const shop = await openShop(page, (language) => ({
      info: { ...meghShop(language).info, hiddenFromSearch: true },
    }));
    expect((await fetchText(page, shop.url('/sitemap.xml'))).status).toBe(404);
    expect((await fetchText(page, shop.url('/robots.txt'))).text).toBe('User-agent: *\nAllow: /\n');
  });

  test("a product's page and its landing link say what it is, its price in taka", async ({
    page,
  }) => {
    const shop = await openShop(page);
    const product = shop.fixture.products[0]?.product;
    if (!product) throw new Error('the shop has no product');
    for (const path of [`/p/${product.id}`, `/l/${product.id}`]) {
      await page.goto(shop.url(path));
      const scripts = page.locator('script[type="application/ld+json"]');
      await expect(scripts, path).toHaveCount(1);
      const data = JSON.parse((await scripts.textContent()) ?? '{}') as Record<string, unknown>;
      expect(data, path).toMatchObject({
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: product.name,
        url: shop.url(path),
        offers: { priceCurrency: 'BDT' },
      });
    }
  });
});
