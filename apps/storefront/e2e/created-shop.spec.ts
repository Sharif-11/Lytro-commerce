import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { StorefrontThemeKey } from '@lytronix/validators';
import { expect, test } from '@playwright/test';
import { builderShop, type SketchShop } from './support/builder-fixtures';
import { type Language, meghShop, panjabi, type ShopFixture } from './support/fixtures';
import { openShop } from './support/shop';

// OPERATOR-CREATED-SHOPS-PLAN CS-9 to CS-11: a shop Lytro created, until its seller first signs in -- browse and share,
// never order; out of search; each visit counted for the console.
const SKETCH = pathToFileURL(
  resolve(__dirname, '../../../docs/brand/lytro-storefront-builder.html'),
).href;

const waiting = {
  ordersPaused: true,
  hiddenFromSearch: true,
  countsOpens: true,
} as const;

function createdShop(language: Language, extra: Partial<ShopFixture> = {}): Partial<ShopFixture> {
  const base = meghShop(language);
  return {
    products: [panjabi(language)],
    ...extra,
    info: { ...(extra.info ?? base.info), ...waiting },
  };
}

test.describe('a shop Lytro created, before its seller signs in (CS-9 to CS-11)', () => {
  test('the product page says orders open soon, with no order form or order bar, and shares', async ({
    page,
  }) => {
    const shop = await openShop(page, (language) => createdShop(language));
    await page.goto(shop.url('/p/cotton-panjabi'));
    const soon = page.locator('.cs-soon');
    await expect(soon).toBeVisible();
    await expect(soon.getByRole('heading')).toHaveText('Orders open soon');
    await expect(soon).toContainText('This shop is not taking orders yet.');
    await expect(page.locator('.pp-form')).toHaveCount(0);
    await expect(page.locator('.buybar')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Confirm order' })).toHaveCount(0);
    await soon.getByRole('button', { name: 'Share the link' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
  });

  test('a landing link and the checkout say the same', async ({ page }) => {
    const shop = await openShop(page, (language) => createdShop(language));
    await page.goto(shop.url('/l/cotton-panjabi'));
    await expect(page.locator('.cs-soon')).toBeVisible();
    await expect(page.locator('.buybar')).toHaveCount(0);
    await page.goto(shop.url('/checkout'));
    await expect(page.locator('.cs-soon')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Confirm order' })).toHaveCount(0);
  });

  test('is kept out of search engines', async ({ page }) => {
    const shop = await openShop(page, (language) => createdShop(language));
    await page.goto(shop.url('/'));
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      'content',
      'noindex, nofollow',
    );
  });

  test('counts a visit once, however many pages it opens', async ({ page }) => {
    const shop = await openShop(page, (language) => createdShop(language));
    await page.goto(shop.url('/'));
    await expect.poll(async () => (await shop.sent()).opens).toBe(1);
    await page.goto(shop.url('/p/cotton-panjabi'));
    await page.waitForLoadState('networkidle');
    expect((await shop.sent()).opens).toBe(1);
  });

  test('once the seller has signed in it takes orders, is indexed and counts nothing', async ({
    page,
  }) => {
    const shop = await openShop(page, () => ({ products: [panjabi('en')] }));
    await page.goto(shop.url('/p/cotton-panjabi'));
    await expect(page.locator('.pp-form')).toBeVisible();
    await expect(page.locator('.cs-soon')).toHaveCount(0);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'index, follow');
    await page.waitForLoadState('networkidle');
    expect((await shop.sent()).opens).toBe(0);
  });
});

// The built page beside the builder sketch's `cs-paused`, at its frame sizes, saved to test-results/compare for a
// person to compare (no pixel baseline: fonts render a little differently on each system).
test.describe('orders open soon beside the builder sketch', () => {
  const AREA = {
    phone: { width: 374, height: 1900 },
    desktop: { width: 1280, height: 1300 },
  } as const;
  for (const device of ['phone', 'desktop'] as const) {
    for (const language of ['bn', 'en'] as const) {
      test(`cs-paused on a ${device} in ${language}`, async ({ browser }) => {
        test.skip(test.info().project.name !== 'desktop', 'taken once, in the desktop project');
        const out = `test-results/compare/builder-cs-paused-${device}-${language}`;
        const drawing = await browser.newPage({ viewport: { width: 1500, height: 2400 } });
        await drawing.goto(`${SKETCH}#cs-paused/${device}/${language}/shot`);
        await drawing.waitForTimeout(600);
        await drawing
          .locator('.frame')
          .first()
          .screenshot({ path: `${out}-sketch.png` });
        const shops = await drawing.evaluate<Record<StorefrontThemeKey, SketchShop>>('SHOPS');
        await drawing.close();

        const context = await browser.newContext({
          viewport: AREA[device],
          serviceWorkers: 'block',
        });
        const app = await context.newPage();
        const shop = await openShop(
          app,
          (lang) => {
            const studio = builderShop(StorefrontThemeKey.Studio, shops.studio, lang);
            return createdShop(lang, { ...studio, products: [panjabi(lang)] });
          },
          language,
        );
        await app.goto(shop.url('/p/cotton-panjabi'));
        await app.waitForLoadState('networkidle');
        await app.evaluate(() => document.fonts.ready);
        await app.waitForTimeout(500);
        await expect(app.locator('.cs-soon')).toBeVisible();
        await app.screenshot({ path: `${out}-app.png`, fullPage: true });
        await context.close();
      });
    }
  }
});
