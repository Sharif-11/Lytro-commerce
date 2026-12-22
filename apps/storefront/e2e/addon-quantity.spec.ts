import { expect, type Page, test } from '@playwright/test';
import { makeChoices } from './support/choices';
import { designed, GIFT_WRAP, panjabi } from './support/fixtures';
import { deliveryRow, openShop } from './support/shop';

// ADDON-QUANTITY-DESIGN (the owner, 2026-12-19): a ticked add-on is on every piece of its line, so the page, the cart and
// the checkout say how many and what they come to; some pieces with it and some without is the product in the cart
// twice. And inside or outside shows its own delivery charge at once, before a design is picked.

const plus = (page: Page) =>
  page.locator('.buy .qty').getByRole('button', { name: '+' }).filter({ visible: true }).first();
const addButton = (page: Page) =>
  page.getByRole('button', { name: 'Add to cart' }).filter({ visible: true }).last();

test('a ticked add-on follows the quantity, with its count and money (aq-pp-all)', async ({
  page,
}) => {
  const shop = await openShop(page, (language) => ({
    products: [panjabi(language, { extra: { modifierGroups: [GIFT_WRAP] } })],
  }));
  await page.goto(shop.url('/p/cotton-panjabi'));
  await makeChoices(page);
  const wrap = page.getByRole('radio', { name: /Gift wrap/ });
  await wrap.click();
  await expect(wrap).toContainText('+৳50');
  await plus(page).click();
  await expect(wrap).toContainText('× 2 · ৳100');
  await expect(page.locator('.side .cl').first()).toContainText('+ Gift wrap × 2');
});

test('the same product twice, with the add-on and without, is two lines in the cart (aq-cart)', async ({
  page,
}) => {
  const shop = await openShop(page, (language) => ({
    products: [panjabi(language, { extra: { modifierGroups: [GIFT_WRAP] } })],
  }));
  await page.goto(shop.url('/p/cotton-panjabi'));
  await makeChoices(page);
  const wrap = page.getByRole('radio', { name: /Gift wrap/ });
  await wrap.click();
  await plus(page).click();
  await addButton(page).click();
  await wrap.click();
  await plus(page).click();
  await addButton(page).click();
  await page.getByRole('button', { name: 'View cart' }).click();
  const lines = page.getByRole('dialog').locator('.cl');
  await expect(lines).toHaveCount(2);
  await expect(lines.filter({ hasText: 'Gift wrap' })).toContainText('+ Gift wrap × 2 · ৳100');
});

test("switching inside or outside before a design is picked shows that zone's charge at once", async ({
  page,
}) => {
  const shop = await openShop(page, () => ({ products: [designed('en')] }));
  // Nothing comes back from the server's sum while this runs: the charge on the page is the zone's own.
  await page.route('**/api/estimate**', () => undefined);
  await page.goto(shop.url('/p/irani-burka'));
  const delivery = page.locator('.side .sum .r', { hasText: 'Delivery' });
  await deliveryRow(page, 'inside').click();
  await expect(delivery).toContainText('৳70');
  await deliveryRow(page, 'outside').click();
  await expect(delivery).toContainText('৳130');
});
