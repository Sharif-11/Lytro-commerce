import { request as httpRequest } from 'node:http';
import { expect, test } from '@playwright/test';
import { GOOD_MARKER, STOREFRONT_PORT } from './support/mock-server';
import { openShop } from './support/shop';

// VISIT-COUNTER-PLAN VC-1 to VC-8: the shopper's browser tells the shop's own host of each page it shows -- pages kept
// for every shopper too, as this runs in the browser -- with where the visit came from; the storefront's server tells
// the API. A headless browser is a bot to the counter, so these pages are opened as a phone's Chrome.

const PHONE_CHROME =
  'Mozilla/5.0 (Linux; Android 13; SM-A145F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

test.use({ userAgent: PHONE_CHROME });

test.describe('the visit beacon', () => {
  test('tells the shop of each page, by its kind', async ({ page }) => {
    const shop = await openShop(page);
    await page.goto(shop.url('/'));
    await expect.poll(async () => (await shop.sent()).visits.length).toBe(1);
    await page.goto(shop.url('/p/cotton-panjabi'));
    await expect.poll(async () => (await shop.sent()).visits.length).toBe(2);
    await page.goto(shop.url('/search'));
    await expect.poll(async () => (await shop.sent()).visits.length).toBe(3);
    const kinds = (await shop.sent()).visits.map((each) => each['pageKind']);
    expect(kinds).toEqual(['home', 'product', 'search']);
  });

  test("counts where the visit came from by Lytro's share tag, and takes the tag out of the address", async ({
    page,
  }) => {
    const shop = await openShop(page);
    await page.goto(shop.url('/?s=wa'));
    await expect.poll(async () => (await shop.sent()).visits.length).toBe(1);
    expect((await shop.sent()).visits[0]).toMatchObject({ pageKind: 'home', channel: 'whatsapp' });
    await expect.poll(() => new URL(page.url()).searchParams.has('s')).toBe(false);
    // The visit's next page, in the same tab, counts where the visit came from.
    await page.goto(shop.url('/search'));
    await expect.poll(async () => (await shop.sent()).visits.length).toBe(2);
    expect((await shop.sent()).visits[1]).toMatchObject({ channel: 'whatsapp' });
  });

  test("an ad's or Meta's words tell Facebook; nothing at all is direct", async ({ page }) => {
    const shop = await openShop(page);
    await page.goto(shop.url('/?fbclid=IwAR0abc'));
    await expect.poll(async () => (await shop.sent()).visits.length).toBe(1);
    expect((await shop.sent()).visits[0]).toMatchObject({ channel: 'facebook' });
    const other = await openShop(page);
    await page.goto(other.url('/'));
    await expect.poll(async () => (await other.sent()).visits.length).toBe(1);
    expect((await other.sent()).visits[0]).toMatchObject({ channel: 'direct' });
  });

  test("a browser the console signed in to is the Lytro team's: nothing is told (§4)", async ({
    page,
  }) => {
    const shop = await openShop(page);
    await page.context().addCookies([{ name: 'lytro_team', value: '1', url: shop.url('/') }]);
    await page.goto(shop.url('/'));
    await page.waitForLoadState('networkidle');
    expect((await shop.sent()).visits).toEqual([]);
  });

  test("a link marker from the console or dashboard stops this browser's counting, and leaves the address (§4)", async ({
    page,
  }) => {
    const shop = await openShop(page);
    await page.goto(shop.url(`/?lt=${GOOD_MARKER}`));
    await expect.poll(async () => (await shop.sent()).visits.length).toBe(1);
    expect((await shop.sent()).visits[0]).toMatchObject({ marker: GOOD_MARKER });
    await expect.poll(() => new URL(page.url()).searchParams.has('lt')).toBe(false);
    await expect
      .poll(() => page.evaluate(() => window.localStorage.getItem('lytro-self')))
      .toBe('1');
    await page.goto(shop.url('/search'));
    await page.waitForLoadState('networkidle');
    expect((await shop.sent()).visits).toHaveLength(1);
  });

  test("counts Facebook's link preview, which runs no script, as a preview (VC-7)", async ({
    page,
  }) => {
    const shop = await openShop(page);
    // Facebook's fetcher asks for the page on the shop's host; fetch() can't name a host, so plain HTTP does.
    const status = await new Promise<number>((resolve, reject) => {
      const asked = httpRequest(
        {
          host: '127.0.0.1',
          port: STOREFRONT_PORT,
          path: '/p/cotton-panjabi',
          headers: {
            host: `${shop.slug}.localhost:${String(STOREFRONT_PORT)}`,
            'user-agent':
              'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
          },
        },
        (answer) => {
          answer.resume();
          resolve(answer.statusCode ?? 0);
        },
      );
      asked.on('error', reject);
      asked.end();
    });
    expect(status).toBeLessThan(500);
    await expect.poll(async () => (await shop.sent()).visits.length).toBe(1);
    expect((await shop.sent()).visits[0]).toMatchObject({ pageKind: 'product', preview: true });
  });
});

test.describe('a bot', () => {
  test.use({
    userAgent:
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36',
  });

  test('is never counted (VC-6)', async ({ page }) => {
    const shop = await openShop(page);
    await page.goto(shop.url('/'));
    await page.waitForLoadState('networkidle');
    expect((await shop.sent()).visits).toEqual([]);
  });
});
