import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  MIXED_SAMPLE_SET,
  SAMPLE_PREVIEW_SHOWN,
  SAMPLE_SETS,
  sampleCategoryId,
  sampleProductId,
  sampleSetKeyFor,
  sampleVariantId,
  startingDesign,
  startingTheme,
  StorefrontThemeKey,
} from '@lytronix/validators';
import { StockUnit } from '@lytronix/validators/enums';
import { type Browser, expect, type Page, test } from '@playwright/test';
import type { PublicStorefrontDesign } from '../src/lib/api/storefront-api';
import type { CartLine } from '../src/lib/cart/cart-store';
import { makeChoices } from './support/choices';
import { idOf, type Language, meghShop, type ShopFixture } from './support/fixtures';
import { GOOD_SAMPLE_LINK, MOCK_PORT, PAGE_CACHE_PORT } from './support/mock-server';
import { fillOrderForm, openShop, type OpenShop, panjabiLine, seedCart } from './support/shop';

// ONBOARDING-FLOW-DESIGN §7.2, §7.3, STOREFRONT-DESIGN §12 (the owner, 2026-11-30): a new shop's seller sees their own
// shop filled with its type's sample products, through শপটা দেখুন's signed link -- and only they do. Every other request
// for the same pages, a moment later, gets the shop as it is; no cache keeps a preview answer; a sample ordered in the
// preview ends on the normal order-placed screen, and nothing is saved.

const SKETCH = pathToFileURL(
  resolve(__dirname, '../../../docs/brand/lytro-storefront-builder.html'),
).href;
const EDGE = 'cloudflare-cdn-cache-control';
const MOCK = `http://127.0.0.1:${String(MOCK_PORT)}`;
const OPEN = `/preview/shop?t=${GOOD_SAMPLE_LINK}`;
const HOODIE = sampleProductId('clothing-kids-hoodie');
/** The hoodie has sizes: a cart and an order name one of them. */
const HOODIE_VARIANT = sampleVariantId('clothing-kids-hoodie', '4-5-years');
const PANJABI_SAMPLES = sampleCategoryId('clothing-panjabi');
/** Every shop type the platform offers (control.business_type_presets), "other" among them. */
const SHOP_TYPES = [
  'clothing',
  'shoes_bags',
  'cosmetics',
  'electronics',
  'mobiles_gadgets',
  'grocery',
  'food_bakery',
  'books_stationery',
  'pharmacy',
  'home_decor',
  'other',
];

/** The page a shop that has never saved its own starts on (SB-11), as the server sends it. */
function starting(theme: StorefrontThemeKey): PublicStorefrontDesign {
  return {
    theme,
    palette: 0,
    sections: startingDesign(theme).sections,
    images: {},
    categories: [],
    products: [],
    preview: false,
  };
}

/**
 * A shop made today: no product or category of its own yet, the starting page of the type whose set it shows (a set is
 * named for its type; the mixed set starts on Bold, as a skipped type does), and the samples it shows.
 */
function newShop(samples: string | null, extra: Partial<ShopFixture> = {}) {
  return (language: Language): Partial<ShopFixture> => {
    const base = meghShop(language);
    return {
      products: [],
      categories: [],
      samples,
      ...extra,
      info: { ...base.info, design: starting(startingTheme(samples)) },
    };
  };
}

const hoodieLine = (): CartLine => ({
  variantId: HOODIE_VARIANT,
  productSlug: HOODIE,
  name: 'Kids hoodie',
  choice: '4-5 years',
  price: '890.00',
  image: null,
  quantity: 1,
  stockUnit: StockUnit.Piece,
});

/** The seller opens শপটা দেখুন's link; the browser lands on the shop's home as its preview. */
async function openPreview(page: Page, shop: Pick<OpenShop, 'url'>): Promise<void> {
  await page.goto(shop.url(OPEN));
  expect(page.url()).toBe(shop.url('/'));
}

/** A shopper's own browser, which has never seen the preview. */
async function shopperPage(browser: Browser): Promise<Page> {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  return context.newPage();
}

const SAMPLE_WORDS = /স্যাম্পল|নমুনা|sample/i;
// MO-1: a shop that has its own Meta Pixel.
const PIXEL = '1234567890';

test.describe("the seller's preview with the sample products", () => {
  test('shows the samples on the home, a sample category and a sample page, kept by no one and never indexed', async ({
    page,
  }) => {
    const shop = await openShop(page, newShop('clothing'), 'bn');
    const opened = await page.goto(shop.url(OPEN));
    const redirect = await opened?.request().redirectedFrom()?.response();
    expect(redirect?.status()).toBe(303);
    expect(redirect?.headers()['cache-control']).toBe('private, no-store');
    const cookie = (await page.context().cookies(shop.url('/'))).find(
      (each) => each.name === 'preview-lytro-shopper',
    );
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.value).toBe(`preview-${shop.slug}`);

    const home = opened?.headers() ?? {};
    expect(home['x-lytro-preview']).toBe('1');
    expect(home['cache-control']).toMatch(/private/);
    expect(home['cache-control']).toMatch(/no-store/);
    expect(home['x-robots-tag']).toBe('noindex');
    expect(home[EDGE]).toBeUndefined();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await expect(page.getByText('জর্জেট আবায়া').first()).toBeVisible();
    await expect(page.getByText('বাচ্চাদের হুডি').first()).toBeVisible();
    // No tag, no banner: the preview looks like the shop itself (§7.2).
    expect(await page.locator('body').innerText()).not.toMatch(SAMPLE_WORDS);

    const category = await page.goto(shop.url(`/c/${PANJABI_SAMPLES}`));
    expect(category?.status()).toBe(200);
    expect(category?.headers()[EDGE]).toBeUndefined();
    await expect(page.locator('h1.pt')).toHaveText('পাঞ্জাবি');
    await expect(page.getByText('এমব্রয়ডারি পাঞ্জাবি').first()).toBeVisible();
    await expect(page.getByText('সাদা কটন পাঞ্জাবি').first()).toBeVisible();

    const product = await page.goto(shop.url(`/p/${HOODIE}`));
    expect(product?.status()).toBe(200);
    expect(product?.headers()[EDGE]).toBeUndefined();
    expect(product?.headers()['x-lytro-preview']).toBe('1');
    await expect(page.locator('h1').first()).toHaveText('বাচ্চাদের হুডি');
    await expect(
      page.locator('img[src="/samples/clothing/kids-hoodie.webp"]').first(),
    ).toBeVisible();
    // Its delivery charge, asked of the storefront by the page, is the seller's alone too.
    const estimate = await page.evaluate(async (path) => {
      const answer = await fetch(path);
      return {
        status: answer.status,
        edge: answer.headers.get('cloudflare-cdn-cache-control'),
        cache: answer.headers.get('cache-control'),
        body: await answer.text(),
      };
    }, `/api/estimate?p=${HOODIE}&v=${HOODIE_VARIANT}&q=1`);
    expect(estimate.status).toBe(200);
    expect(estimate.edge).toBeNull();
    expect(estimate.cache).toBe('private, no-store');
    expect(estimate.body).toContain('890.00');

    // Every call made for the preview named it, so the server prices and orders its samples.
    const { previewCalls } = await shop.sent();
    expect(previewCalls).toContain('/v1/shop/preview');
    expect(previewCalls).toContain('/v1/delivery-estimate');
  });

  test("a shopper asking the same pages right after the seller's preview gets the shop as it is, with no sample", async ({
    page,
    browser,
  }) => {
    const shop = await openShop(page, newShop('clothing'), 'bn');
    await openPreview(page, shop);
    const shopper = await shopperPage(browser);
    for (const path of ['/', '/new', `/p/${HOODIE}`, `/c/${PANJABI_SAMPLES}`, '/search?q=হুডি']) {
      const seller = await page.goto(shop.url(path));
      expect(seller?.headers()['x-lytro-preview'], path).toBe('1');
      expect(seller?.headers()[EDGE], path).toBeUndefined();
      expect(await page.content(), path).toContain('/samples/clothing/');

      const answer = await shopper.goto(shop.url(path));
      expect(answer?.headers()['x-lytro-preview'], path).toBeUndefined();
      const html = await shopper.content();
      expect(html, path).not.toContain('/samples/');
      expect(html, path).not.toContain('বাচ্চাদের হুডি');
      expect(html, path).not.toContain('এমব্রয়ডারি পাঞ্জাবি');
    }
    // The home every shopper sees is the edge's to keep: the new shop's "coming soon", not the seller's preview.
    const home = await shopper.goto(shop.url('/'));
    expect(home?.headers()[EDGE]).toMatch(/^max-age=300/);
    await expect(shopper.locator('.sb-em-hero')).toBeVisible();
    // A sample's link outside the preview is exactly a product that doesn't exist (its page names the link asked for,
    // as any missing product's does); so is its category.
    const never = '0b7c2c6e-1b0a-4f7e-9c1d-2a3b4c5d6e7f';
    for (const kind of ['p', 'l']) {
      const missing = await shopper.goto(shop.url(`/${kind}/${never}`));
      const missingText = (await shopper.locator('body').innerText()).replaceAll(never, 'ID');
      const sample = await shopper.goto(shop.url(`/${kind}/${HOODIE}`));
      expect(sample?.status()).toBe(404);
      expect(sample?.status()).toBe(missing?.status());
      expect((await shopper.locator('body').innerText()).replaceAll(HOODIE, 'ID')).toBe(
        missingText,
      );
    }
    expect((await shopper.goto(shop.url(`/c/${PANJABI_SAMPLES}`)))?.status()).toBe(404);
    await shopper.context().close();
  });

  // ONBOARDING-FLOW-DESIGN §7.6: the dashboard's first-visit tour frames the preview and shows it once it has drawn.
  test("tells the page framing the seller's preview that it has drawn; a shopper's page says nothing", async ({
    page,
    browser,
  }) => {
    const shop = await openShop(page, newShop('clothing'), 'bn');
    // The page that frames the shop, on the shop's own site as the dashboard is on Lytro's, hearing every message.
    const framing = (src: string) =>
      `<!doctype html><script>window.heard = []; addEventListener('message', (event) => { window.heard.push(event.data); });</script><iframe src="${src}"></iframe>`;
    const heard = (on: Page) =>
      on.evaluate(() => (window as unknown as { heard: unknown[] }).heard);
    await page.route(shop.url('/__tour'), (route) =>
      route.fulfill({ contentType: 'text/html', body: framing(shop.url(OPEN)) }),
    );
    await page.goto(shop.url('/__tour'));
    await expect.poll(() => heard(page)).toContainEqual({ type: SAMPLE_PREVIEW_SHOWN });
    // Each page of the preview says it again as the seller walks the shop; it says nothing else.
    for (const said of await heard(page)) expect(said).toEqual({ type: SAMPLE_PREVIEW_SHOWN });

    const shopper = await shopperPage(browser);
    await shopper.route(shop.url('/__tour'), (route) =>
      route.fulfill({ contentType: 'text/html', body: framing(shop.url('/')) }),
    );
    await shopper.goto(shop.url('/__tour'));
    await expect(shopper.frameLocator('iframe').locator('.sb-em-hero')).toBeVisible();
    await shopper.waitForTimeout(1_000);
    expect(await heard(shopper)).toEqual([]);
    await shopper.context().close();
  });

  test('a link that has ended, or a shop whose server knows no preview, opens the shop as everyone sees it', async ({
    page,
  }) => {
    const shop = await openShop(page, newShop('clothing'));
    await page.goto(shop.url('/preview/shop?t=ended-link'));
    expect(page.url()).toBe(shop.url('/'));
    expect(
      (await page.context().cookies(shop.url('/'))).some(
        (each) => each.name === 'preview-lytro-shopper',
      ),
    ).toBe(false);
    await expect(page.locator('.sb-em-hero')).toBeVisible();

    const older = await openShop(page, newShop('clothing', { samples: undefined }));
    await page.goto(older.url(OPEN));
    await expect(page.locator('.sb-em-hero')).toBeVisible();
  });

  test("a cosmetics shop's preview shows the cosmetics set; samples removed, only the shop's own", async ({
    page,
  }) => {
    const cosmetics = await openShop(page, newShop('cosmetics'));
    await openPreview(page, cosmetics);
    await expect(page.getByText('Night cream').first()).toBeVisible();
    await expect(page.getByText('Golden jhumka earrings').first()).toBeVisible();
    expect(await page.content()).not.toContain('Kids hoodie');

    const removed = await openShop(page, newShop(null));
    const answer = await page.goto(removed.url(OPEN));
    // Still the seller's own view, kept by no one, but with nothing of the samples.
    expect(answer?.headers()['x-lytro-preview']).toBe('1');
    await expect(page.locator('.sb-em-hero')).toBeVisible();
    expect(await page.content()).not.toContain('/samples/');
  });

  // The owner, 2026-12-02: "must be looked like a real full shop" -- every type its own set, in the theme it starts on.
  for (const type of SHOP_TYPES) {
    test(`a ${type} shop's preview draws its own set, in its type's starting theme`, async ({
      page,
    }) => {
      const key = sampleSetKeyFor(type);
      const set = SAMPLE_SETS[key];
      if (set === undefined) throw new Error(`no set for ${type}`);
      expect(key === MIXED_SAMPLE_SET).toBe(type === 'other');
      const shop = await openShop(page, newShop(key));
      await openPreview(page, shop);
      await expect(page.locator('.sfb[data-theme]').first()).toHaveAttribute(
        'data-theme',
        startingTheme(type),
      );
      // Its first product and every one of its categories are on the home, every photo the set's own and drawn.
      await expect(page.getByText(set.products[0]?.name.en ?? '-').first()).toBeVisible();
      for (const category of set.categories) {
        const link = page.locator(`a[href$="/c/${sampleCategoryId(category.key)}"]`).first();
        await expect(link, category.key).toBeAttached();
      }
      const own = new Set(set.products.map((product) => `/samples/${product.photo}`));
      for (const category of set.categories) own.add(`/samples/${category.photo}`);
      const photos = await page
        .locator('img[src^="/samples/"]')
        .evaluateAll((images) => images.map((image) => image.getAttribute('src') ?? ''));
      expect(photos.length).toBeGreaterThanOrEqual(8);
      for (const photo of photos) expect(own.has(photo), photo).toBe(true);
      const first = page.locator('img[src^="/samples/"]').first();
      await first.scrollIntoViewIfNeeded();
      await expect
        .poll(() => first.evaluate((image) => (image as HTMLImageElement).naturalWidth))
        .toBeGreaterThan(0);
    });
  }

  test('a sample ordered on its page ends on the normal order-placed screen, and nothing is saved', async ({
    page,
  }) => {
    const shop = await openShop(page, newShop('clothing'));
    await openPreview(page, shop);
    await page.goto(shop.url(`/p/${HOODIE}`));
    await makeChoices(page);
    await fillOrderForm(page);
    await page.getByRole('button', { name: 'Confirm order' }).click();
    await expect(
      page.getByRole('heading', { name: 'Thank you! Your order is placed' }),
    ).toBeVisible();
    expect(await page.locator('body').innerText()).not.toMatch(SAMPLE_WORDS);
    const sent = await shop.sent();
    expect(sent.orders).toHaveLength(0);
    expect(sent.sampleOrders).toBe(1);
    expect(sent.previewCalls).toContain('/v1/orders');

    // Every button works: its tracking page opens as a real order's does.
    await page.getByRole('link', { name: 'Track the order' }).click();
    await page.waitForURL('**/track/*');
    await expect(page.getByText('Kids hoodie').first()).toBeVisible();
    expect(await page.locator('body').innerText()).not.toMatch(SAMPLE_WORDS);
  });

  test('a cart of samples checks out to the normal order-placed page, and nothing is saved', async ({
    page,
  }) => {
    const shop = await openShop(page, newShop('clothing'));
    await openPreview(page, shop);
    await seedCart(page, [hoodieLine()]);
    await page.goto(shop.url('/checkout'));
    await fillOrderForm(page);
    await page.getByRole('button', { name: 'Place order · cash on delivery' }).click();
    await page.waitForURL('**/order/*');
    await expect(page.getByRole('heading', { name: 'Order placed' })).toBeVisible();
    await expect(page.getByText('Kids hoodie').first()).toBeVisible();
    expect(await page.locator('body').innerText()).not.toMatch(SAMPLE_WORDS);
    expect((await shop.sent()).orders).toHaveLength(0);
    expect((await shop.sent()).sampleOrders).toBe(1);
  });

  // MORE-ORDERS-PLAN MO-1 (#464) puts the shop's Pixel on every page; never on the seller's preview (§7.2).
  test("loads no shop Pixel in the seller's preview and tells Meta nothing, where a shopper's visit does", async ({
    page,
    browser,
  }) => {
    const shop = await openShop(page, (language) => {
      const made = newShop('clothing')(language);
      return { ...made, info: { ...(made.info as ShopFixture['info']), metaPixelId: PIXEL } };
    });
    let loaded = 0;
    await page.route('https://connect.facebook.net/**', (route) => {
      loaded += 1;
      return route.fulfill({ status: 200, contentType: 'text/javascript', body: '' });
    });
    await openPreview(page, shop);
    await page.goto(shop.url(`/p/${HOODIE}`));
    await makeChoices(page);
    await page.getByRole('button', { name: 'Add to cart' }).first().click();
    await page.goto(shop.url('/checkout'));
    await fillOrderForm(page);
    await page.getByRole('button', { name: 'Place order · cash on delivery' }).click();
    await page.waitForURL('**/order/*');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(3_500);
    expect(loaded).toBe(0);
    expect(await page.evaluate(() => 'fbq' in window)).toBe(false);
    expect(await page.locator('body').getAttribute('data-meta-pixel')).toBeNull();
    // A cart event sent from the preview anyway is never passed on to be copied.
    const told = await page.evaluate(async (id) => {
      const answer = await fetch('/api/meta-event', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          event: 'AddToCart',
          eventId: 'b1c2d3e4-f5a6-4b7c-8d9e-0f1a2b3c4d5e',
          contents: [{ id, quantity: 1 }],
          value: 890,
          numItems: 1,
        }),
      });
      return answer.status;
    }, HOODIE_VARIANT);
    expect(told).toBe(204);
    const sent = await shop.sent();
    expect(sent.metaEvents).toEqual([]);
    expect(sent.orders).toHaveLength(0);
    expect(sent.sampleOrders).toBe(1);

    // The same shop for a shopper: its Pixel loads, so the preview's quiet is the preview's own.
    const shopper = await shopperPage(browser);
    let shopperLoaded = 0;
    await shopper.route('https://connect.facebook.net/**', (route) => {
      shopperLoaded += 1;
      return route.fulfill({ status: 200, contentType: 'text/javascript', body: '' });
    });
    await shopper.goto(shop.url('/'));
    await expect.poll(() => shopperLoaded, { timeout: 10_000 }).toBeGreaterThan(0);
    await shopper.context().close();
  });

  test("a mixed cart orders only the shop's own line; the sample line drops away unsaid", async ({
    page,
  }) => {
    const mixed = await openShop(page, (language) => ({
      ...meghShop(language),
      samples: 'clothing',
    }));
    await openPreview(page, mixed);
    await seedCart(page, [panjabiLine(), hoodieLine()]);
    await page.goto(mixed.url('/checkout'));
    await fillOrderForm(page);
    await page.getByRole('button', { name: 'Place order · cash on delivery' }).click();
    await page.waitForURL('**/order/K7F2M9QX');
    const { orders, sampleOrders } = await mixed.sent();
    expect(sampleOrders).toBe(0);
    expect(orders).toHaveLength(1);
    expect((orders[0]?.body as { items: { variantId: string }[] }).items).toEqual([
      expect.objectContaining({ variantId: idOf('panjabi-M White') }),
    ]);
  });
});

// D9-33: the storefront's own Redis copies, which a preview must neither be answered from nor fill.
const REDIS_URL = process.env['REDIS_TEST_URL'];

test.describe("the page cache and the seller's preview", () => {
  test.skip(REDIS_URL === undefined, 'needs the page cache Redis (REDIS_TEST_URL)');

  async function cachedShop() {
    const slug = `k${crypto.randomUUID().replaceAll('-', '').slice(0, 10)}`;
    const fixture = { ...meghShop('bn', { slug }), ...newShop('clothing')('bn'), slug };
    const made = await fetch(`${MOCK}/__shop`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(fixture),
    });
    expect(made.status).toBe(201);
    return { url: (path: string) => `http://${slug}.localhost:${String(PAGE_CACHE_PORT)}${path}` };
  }

  test('a preview is never answered from the copy nor fills it; the shopper right after gets no sample', async ({
    page,
    browser,
  }) => {
    const shop = await cachedShop();
    const shopper = await shopperPage(browser);
    const first = await shopper.goto(shop.url('/'));
    expect(first?.headers()['x-lytro-page-cache']).toBe('miss');

    await openPreview(page, shop);
    const seller = await page.goto(shop.url('/'));
    expect(seller?.headers()['x-lytro-page-cache']).toBeUndefined();
    expect(await page.content()).toContain('/samples/clothing/');

    const again = await shopper.goto(shop.url('/'));
    expect(again?.headers()['x-lytro-page-cache']).toBe('hit');
    expect(await shopper.content()).not.toContain('/samples/');

    // A preview first, on a page no one has asked for yet: the shopper's is drawn for them, with no sample.
    const product = await page.goto(shop.url('/new'));
    expect(product?.headers()['x-lytro-page-cache']).toBeUndefined();
    const fresh = await shopper.goto(shop.url('/new'));
    expect(fresh?.headers()['x-lytro-page-cache']).toBe('miss');
    expect(await shopper.content()).not.toContain('/samples/');
    await shopper.context().close();
  });
});

// The sketch's `#oe-clothing` and `#oe-cosmetics` beside the built preview, for a person to compare (no pixel baseline,
// as STOREFRONT-DESIGN §11's pairs). The sketch draws the theme with copy of its own for the hero and banners; the built
// preview is the shop's real starting page, its sections filled by the samples.
test.describe('the preview beside the builder sketch', () => {
  const AREA = {
    phone: { width: 374, height: 1900 },
    desktop: { width: 1280, height: 1300 },
  } as const;
  const SETS = [
    { screen: 'oe-clothing', samples: 'clothing', name: ['মেঘ ফ্যাশন', 'Megh Fashion'] },
    { screen: 'oe-cosmetics', samples: 'cosmetics', name: ['গ্লো বিউটি', 'Glow Beauty'] },
  ] as const;
  for (const set of SETS) {
    for (const device of ['phone', 'desktop'] as const) {
      for (const language of ['bn', 'en'] as const) {
        test(`${set.screen} on a ${device} in ${language}`, async ({ browser }) => {
          test.skip(test.info().project.name !== 'desktop', 'taken once, in the desktop project');
          const out = `test-results/compare/builder-${set.screen}-${device}-${language}`;
          const drawing = await browser.newPage({ viewport: { width: 1500, height: 2400 } });
          await drawing.goto(`${SKETCH}#${set.screen}/${device}/${language}/shot`);
          await drawing.waitForTimeout(600);
          await drawing
            .locator('.frame')
            .first()
            .screenshot({ path: `${out}-sketch.png` });
          await drawing.close();

          const context = await browser.newContext({
            viewport: AREA[device],
            serviceWorkers: 'block',
          });
          const app = await context.newPage();
          const shop = await openShop(
            app,
            (lang) => {
              const made = newShop(set.samples)(lang);
              const info = made.info ?? meghShop(lang).info;
              return { ...made, info: { ...info, name: set.name[lang === 'bn' ? 0 : 1] } };
            },
            language,
          );
          await openPreview(app, shop);
          await app.waitForLoadState('networkidle');
          await app.evaluate(() => document.fonts.ready);
          await app.waitForTimeout(500);
          await expect(app.locator('img[src^="/samples/"]').first()).toBeVisible();
          await app.screenshot({ path: `${out}-app.png`, fullPage: true });
          await context.close();
        });
      }
    }
  }
});
