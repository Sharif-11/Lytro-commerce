import { BrandCorners, BrandFont, BrandSpacing } from '@lytronix/validators';
import { expect, test } from '@playwright/test';
import { STOREFRONT_PORT } from './support/mock-server';
import { openShop } from './support/shop';

// KNOWN-GAPS §105: what only a rendered page can show -- one app serving two shops, the shop's root, a card's tags, the
// header and footer, a landing page's bare frame, Bangla first and the Powered by Lytro mark.

test.describe('one app, each shop its own (SFT-01, SFT-02, SFT-13)', () => {
  test('serves two shops by their hosts, each with its own name, products and colours', async ({
    page,
  }) => {
    const megh = await openShop(page);
    const rupa = await openShop(page, () => ({
      info: {
        name: 'Rupa Store',
        slug: 'rupa',
        metaPixelId: null,
        logo: null,
        contact: { phone: null, email: null, address: null },
        deliveryZones: [],
        brand: {
          version: '1',
          colors: {
            main: '#7a1f25',
            accent: '#c96a7a',
            background: '#fdf6ec',
            onMain: '#ffffff',
            onAccent: '#ffffff',
            text: '#10201f',
            mainText: '#7a1f25',
          },
          fonts: {
            heading: { id: BrandFont.NotoSansBengaliInter },
            body: { id: BrandFont.NotoSansBengaliInter },
          },
          corners: BrandCorners.Round,
          spacing: BrandSpacing.Airy,
          darkLogo: null,
          icon: null,
        },
      },
      products: [],
      categories: [],
    }));
    await page.goto(megh.url('/'));
    await expect(page.getByRole('heading', { name: 'Megh Fashion', level: 1 })).toBeVisible();
    await expect(page.locator('.card').first()).toBeVisible();
    await expect(page.locator('.frame')).not.toHaveAttribute('data-corners', 'round');

    await page.goto(rupa.url('/'));
    await expect(page.getByRole('heading', { name: 'Rupa Store', level: 1 })).toBeVisible();
    await expect(page.locator('.card')).toHaveCount(0);
    await expect(page.locator('.frame')).toHaveAttribute('data-corners', 'round');
  });

  test("answers a shop's root with its home: its welcome, categories and newest products", async ({
    page,
  }) => {
    const shop = await openShop(page);
    await page.goto(shop.url('/'));
    await expect(page.getByText('Welcome', { exact: true })).toBeVisible();
    await expect(page.locator('a.cat', { hasText: 'Panjabi' })).toHaveAttribute(
      'href',
      '/c/panjabi',
    );
    await expect(page.getByRole('heading', { name: 'Shop by category' })).toBeVisible();
    await expect(page.getByText('Cash on delivery').first()).toBeVisible();
  });

  test('a host with no shop says so', async ({ page }) => {
    await page.context().addCookies([
      {
        name: 'lytro-lang',
        value: 'en',
        url: `http://nobody.localhost:${String(STOREFRONT_PORT)}`,
      },
    ]);
    await page.goto(`http://nobody.localhost:${String(STOREFRONT_PORT)}/`);
    await expect(page.getByRole('heading', { name: 'Nothing here' })).toBeVisible();
  });

  test('a closed shop names nobody, on every page (SFT-12, LIF-07)', async ({ page }) => {
    const shop = await openShop(page, () => ({ outcome: 'closed' }));
    for (const path of ['/', '/p/cotton-panjabi', '/l/cotton-panjabi', '/checkout', '/track']) {
      await page.goto(shop.url(path));
      await expect(page.getByRole('heading', { name: 'Back soon' })).toBeVisible();
      await expect(page.getByText('Megh Fashion')).toHaveCount(0);
    }
  });
});

test.describe('cards (SFT-03)', () => {
  test('tags a new product, never a sold-out one, and a product page says nothing about stock', async ({
    page,
  }) => {
    const shop = await openShop(page);
    await page.goto(shop.url('/new'));
    const card = (name: string) => page.locator('.card', { hasText: name });
    await expect(card('Linen Shirt').locator('.tag')).toHaveText('New');
    // ORDERS-BEYOND-STOCK OB-2, OB-18: no stock wording for a sold-out product.
    await expect(card('Kids Frock').locator('.tag')).toHaveCount(0);
    await expect(card('Chiffon Hijab').locator('.tag')).toHaveCount(0);

    await page.goto(shop.url('/p/chiffon-hijab'));
    // Batch 4 (the owner, 2026-12-02: "no stock info"): not even "In stock".
    await expect(page.locator('.pricerow .st')).toHaveCount(0);
    await expect(page.getByText('In stock')).toHaveCount(0);
    // UI/UX batch 2 (2.2), the one product page (SB-31): WhatsApp and Messenger beside Add to cart.
    const ask = page.locator('.pp-alt');
    await expect(ask.getByRole('button', { name: 'Add to cart' })).toBeVisible();
    await expect(ask.getByRole('link', { name: 'WhatsApp', exact: true })).toHaveAttribute(
      'href',
      'https://wa.me/8801711223344',
    );
    await expect(ask.getByRole('link', { name: 'Messenger', exact: true })).toHaveAttribute(
      'href',
      'https://m.me/meghfashion',
    );
    await page.goto(shop.url('/p/kids-frock'));
    await expect(page.locator('#order-name')).toBeVisible();
    await expect(page.locator('.pricerow .st')).toHaveCount(0);
  });
});

test.describe('header and footer (SFT-13, SFT-21, TEN-18)', () => {
  test('on a wide screen the header box takes the typing, Enter searches, and a click on the page closes its list (CCH-12)', async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== 'desktop',
      "a phone opens search from its icon, into the overlay's own field",
    );
    const shop = await openShop(page);
    await page.goto(shop.url('/'));
    const box = page.locator('.dsearch').getByRole('textbox', { name: 'Search products' });
    await box.click();
    await expect(page.locator('.sover')).toBeVisible();
    await page.keyboard.type('panjabi');
    await expect(box).toBeFocused();
    await expect(box).toHaveValue('panjabi');
    // The dimmed page beside the list closes it; what was typed stays in the box.
    await page.locator('.sover').click({ position: { x: 10, y: 400 } });
    await expect(page.locator('.sover')).toHaveCount(0);
    await expect(box).toHaveValue('panjabi');
    await box.press('Enter');
    await expect(page).toHaveURL(/\/search\?q=panjabi$/);
  });

  test("the footer carries the shop's contact, its links and Powered by Lytro", async ({
    page,
  }) => {
    const shop = await openShop(page);
    await page.goto(shop.url('/'));
    const footer = page.locator('footer.foot');
    await expect(footer.getByRole('link', { name: '01711223344' })).toHaveAttribute(
      'href',
      'tel:01711-223344',
    );
    await expect(footer.getByRole('link', { name: 'hello@meghfashion.com' })).toBeVisible();
    await expect(footer.getByText('Shop 12, Rapa Plaza')).toBeVisible();
    // UI/UX batch 2 (2.2): the shop's WhatsApp, Messenger and Facebook page, each opening in a new tab.
    const chats: [string, string, string][] = [
      ["The shop's WhatsApp", '01711223344', 'https://wa.me/8801711223344'],
      ["The shop's Messenger", 'm.me/meghfashion', 'https://m.me/meghfashion'],
      [
        "The shop's Facebook page",
        'facebook.com/meghfashion',
        'https://www.facebook.com/meghfashion',
      ],
    ];
    for (const [name, text, href] of chats) {
      const link = footer.getByRole('link', { name, exact: true });
      await expect(link).toHaveText(text);
      await expect(link).toHaveAttribute('href', href);
      await expect(link).toHaveAttribute('target', '_blank');
    }
    await expect(footer.getByRole('link', { name: 'Track order' })).toHaveAttribute(
      'href',
      '/track',
    );
    await expect(footer.getByRole('link', { name: 'Categories' })).toBeVisible();
    await expect(footer.getByRole('link', { name: 'Powered by Lytro' })).toHaveAttribute(
      'href',
      'https://lytro.app',
    );
    await expect(footer.locator('.pb svg')).toHaveAttribute('aria-label', /Powered by Lytro/);
  });

  test('a shop with no contact shows no contact block', async ({ page }) => {
    const shop = await openShop(page, (language) => ({
      info: {
        name: language === 'en' ? 'Quiet Shop' : 'Quiet Shop',
        slug: 'quiet',
        metaPixelId: null,
        logo: null,
        contact: { phone: null, email: null, address: null },
        deliveryZones: [],
        brand: null,
      },
    }));
    await page.goto(shop.url('/'));
    await expect(page.locator('footer.foot .contact')).toHaveCount(0);
    await page.goto(shop.url('/p/chiffon-hijab'));
    await expect(page.locator('.pricerow')).toBeVisible();
    await expect(page.locator('.ask')).toHaveCount(0);
    await page.goto(shop.url('/'));
    await expect(page.locator('footer.foot .fshop')).toContainText('Quiet Shop');
  });

  // The link leads to the home's categories (`#categories`); with none, there is nowhere to go.
  test('a shop with no categories has no Categories link in the footer', async ({ page }) => {
    const shop = await openShop(page, () => ({ categories: [] }));
    await page.goto(shop.url('/'));
    await expect(page.locator('#categories')).toHaveCount(0);
    await expect(
      page.locator('footer.foot').getByRole('link', { name: 'Track order' }),
    ).toBeVisible();
    await expect(page.locator('footer.foot').getByRole('link', { name: 'Categories' })).toHaveCount(
      0,
    );
  });

  test('the header reaches the shop, search and the cart', async ({ page }) => {
    const shop = await openShop(page);
    await page.goto(shop.url('/'));
    await expect(page.locator('.hdr .shop .name')).toHaveText('Megh Fashion');
    await expect(page.locator('.hdr .shop .logo')).toHaveText('M');
    await page.getByRole('button', { name: 'Cart', exact: false }).first().click();
    await expect(page.getByRole('dialog', { name: 'Cart' })).toBeVisible();
    await expect(page.getByText('Your cart is empty')).toBeVisible();
  });
});

test.describe('a landing page (LND-01, LND-02, LND-14)', () => {
  test("opens the one product page in the shop's own frame: its header, cart and the order form (SB-31)", async ({
    page,
  }) => {
    // The owner, 2026-11-24: "the landing page is product detail page. so we should include website header and category".
    const shop = await openShop(page);
    await page.goto(shop.url('/l/cotton-panjabi'));
    await expect(page.getByRole('heading', { name: 'Cotton Panjabi', level: 1 })).toBeVisible();
    await expect(page.locator('.hdr.minimal')).toHaveCount(0);
    await expect(page.locator('.hdr').getByRole('button', { name: 'Cart' })).toBeVisible();
    await expect(page.locator('#order-name')).toBeVisible();
    await expect(page.locator('footer.foot .pb svg')).toHaveAttribute(
      'aria-label',
      /Powered by Lytro/,
    );
  });

  test('keeps working with the storefront off, which answers everywhere else with not-found', async ({
    page,
  }) => {
    const shop = await openShop(page, () => ({ storefrontEnabled: false }));
    const landing = await page.goto(shop.url('/l/cotton-panjabi'));
    expect(landing?.status()).toBe(200);
    await expect(page.getByRole('heading', { name: 'Cotton Panjabi', level: 1 })).toBeVisible();
    // The product alone, in a bare frame: no categories, no search, no cart.
    await expect(page.locator('.hdr.minimal')).toBeVisible();
    await expect(page.locator('.hdr nav')).toHaveCount(0);
    await expect(page.locator('.hdr').getByRole('button', { name: 'Cart' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Add to cart' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Browse the whole shop' })).toHaveCount(0);
    for (const path of ['/', '/p/cotton-panjabi', '/checkout']) {
      const answer = await page.goto(shop.url(path));
      expect(answer?.status(), path).toBe(404);
    }
  });

  test('a product gone answers 404 with the branded page (LND-03)', async ({ page }) => {
    const shop = await openShop(page);
    const answer = await page.goto(shop.url('/l/old-panjabi'));
    expect(answer?.status()).toBe(404);
    await expect(
      page.getByRole('heading', { name: "This product isn't available any more" }),
    ).toBeVisible();
  });
});

test.describe('Bangla first (I18N-01, LND-14)', () => {
  test('a new visitor reads Bangla; English sticks once chosen', async ({ page }) => {
    // A landing link with the storefront off keeps the language pill in its bare header.
    const shop = await openShop(page, () => ({ storefrontEnabled: false }), 'bn');
    await page.goto(shop.url('/l/cotton-panjabi'));
    await expect(page.locator('.frame')).toHaveAttribute('lang', 'bn');
    await expect(page.getByRole('button', { name: 'অর্ডার কনফার্ম করুন' })).toBeVisible();
    await page.locator('.hdr .langpill').click();
    await expect(page.locator('.frame')).toHaveAttribute('lang', 'en');
    await expect(page.getByRole('button', { name: 'Confirm order' })).toBeVisible();
    await page.reload();
    await expect(page.locator('.frame')).toHaveAttribute('lang', 'en');
  });
});
