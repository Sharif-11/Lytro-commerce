import { expect, test } from '@playwright/test';
import { meghShop, type Language } from './support/fixtures';
import { openShop } from './support/shop';

/** The Megh shop with only these chats set. */
const chats = (whatsapp: string | null, messenger: string | null) => (language: Language) => {
  const base = meghShop(language);
  return { info: { ...base.info, contact: { ...base.info.contact, whatsapp, messenger } } };
};

// Small-fixes batch 4 (the owner, 2026-12-02): "display whatsapp and messenger icon in customer storefront and in landing
// page of every product if seller provides. no restriction, its free for everyone".

test.describe('the floating WhatsApp and Messenger icons', () => {
  test('float on the home, a product page above its order bar, and a landing link', async ({
    page,
  }) => {
    const shop = await openShop(page);
    const wa = page.getByRole('link', { name: 'Message on WhatsApp' });
    const ms = page.getByRole('link', { name: 'Message on Messenger' });

    await page.goto(shop.url('/'));
    await expect(wa).toBeVisible();
    await expect(ms).toBeVisible();
    await expect(wa).toHaveAttribute('href', /wa\.me/);
    await expect(ms).toHaveAttribute('href', /m\.me/);

    await page.goto(shop.url('/p/cotton-panjabi'));
    await expect(wa).toBeVisible();

    await page.goto(shop.url('/l/cotton-panjabi'));
    await expect(wa).toBeVisible();
    // They step aside while the shopper types, so they never cover the form.
    await page.getByRole('textbox').first().focus();
    await expect(wa).toBeHidden();
  });

  test('show only what the shop set, and nothing when it set neither', async ({ page }) => {
    const onlyWa = await openShop(page, chats('01711223344', null));
    await page.goto(onlyWa.url('/'));
    await expect(page.getByRole('link', { name: 'Message on WhatsApp' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Message on Messenger' })).toHaveCount(0);

    const neither = await openShop(page, chats(null, null));
    await page.goto(neither.url('/'));
    await page.waitForLoadState('load');
    await expect(page.locator('.fchat')).toHaveCount(0);
    await expect(page.getByRole('link', { name: /^Message on/ })).toHaveCount(0);
  });
});
