import { expect, type Page, test } from '@playwright/test';
import { makeChoices } from './support/choices';
import { fillOrderForm, openShop } from './support/shop';

// STOREFRONT-ORDER-FLOW-FIXES (the owner, 2026-12-16):
// 1. "when customer click the sticky order button it scrolls to input box even when every input is ok" -- the phone's
//    sticky Order orders like the form's own button once every box is right, takes the shopper to the one box still
//    empty otherwise, and only brings an untouched form into view, with nothing marked red.
// 2. "the sticky order button should not render the amount instead give add cart button here", "add to cart button with
//    icon and order button in same line" (`of-bar`, `of-bar-landing`).
// 3. "After customer order please scroll to the tracking code portion automatically in larger screen and a bottom sheet
//    in mobile screen" (`of-sheet`, `of-sheet-closed`, `of-desk`).

const bar = (page: Page) => page.locator('.buybar.pp-bar');
const barOrder = (page: Page) => bar(page).getByRole('button', { name: 'Order now' });
const sheet = (page: Page) => page.getByRole('dialog', { name: 'Thank you! Your order is placed' });

test.describe('on a phone', () => {
  test.skip(
    ({ viewport }) => (viewport?.width ?? 0) > 700,
    'the bar and the sheet are the phone’s',
  );

  test('the bar: Add to cart with its icon and Order, one row, no amount', async ({ page }) => {
    const shop = await openShop(page);
    await page.goto(shop.url('/p/cotton-panjabi'));
    await makeChoices(page);
    const cart = bar(page).getByRole('button', { name: 'Add to cart' });
    await expect(cart).toBeVisible();
    await expect(cart.locator('svg')).toHaveCount(1);
    await expect(barOrder(page)).toBeVisible();
    await expect(bar(page).locator('.price, .tot')).toHaveCount(0);
    const [left, right] = await Promise.all([cart.boundingBox(), barOrder(page).boundingBox()]);
    expect(left && right && Math.abs(left.y - right.y) < 1 && left.x < right.x).toBe(true);
    await cart.click();
    await expect(page.getByRole('status')).toContainText('Added to cart');
  });

  test('a landing link with the storefront off has no cart: Order alone', async ({ page }) => {
    const shop = await openShop(page, () => ({ storefrontEnabled: false }));
    await page.goto(shop.url('/l/cotton-panjabi'));
    await expect(barOrder(page)).toBeVisible();
    await expect(bar(page).getByRole('button', { name: 'Add to cart' })).toHaveCount(0);
  });

  test('with every box right, the bar places the order', async ({ page }) => {
    const shop = await openShop(page);
    await page.goto(shop.url('/p/cotton-panjabi'));
    await makeChoices(page);
    await fillOrderForm(page);
    await barOrder(page).click();
    await expect(sheet(page)).toBeVisible();
    const { orders } = await shop.sent();
    expect(orders).toHaveLength(1);
    expect(orders[0]?.body).toMatchObject({ customerName: 'Rumana Akter', phone: '01711223344' });
  });

  test('with one box empty, the bar takes the shopper to that box and sends nothing', async ({
    page,
  }) => {
    const shop = await openShop(page);
    await page.goto(shop.url('/p/cotton-panjabi'));
    await makeChoices(page);
    await fillOrderForm(page, { phone: '' });
    await page.evaluate(() => {
      window.scrollTo(0, 0);
    });
    await barOrder(page).click();
    const phone = page.getByLabel('Mobile number');
    await expect(phone).toBeFocused();
    await expect(phone).toBeInViewport();
    const { orders } = await shop.sent();
    expect(orders).toHaveLength(0);
  });

  test('before anything is typed, the bar brings the form into view with nothing marked red', async ({
    page,
  }) => {
    const shop = await openShop(page);
    await page.goto(shop.url('/p/cotton-panjabi'));
    await makeChoices(page);
    await barOrder(page).click();
    await expect(page.getByLabel('Name', { exact: true })).toBeInViewport();
    await expect(page.getByText('Enter your name')).toHaveCount(0);
    await expect(page.getByText('Enter a valid mobile number (01XXXXXXXXX)')).toHaveCount(0);
    const { orders } = await shop.sent();
    expect(orders).toHaveLength(0);
  });

  test('the placed order rises in a sheet over the page, its tracking ID first', async ({
    page,
  }) => {
    const shop = await openShop(page);
    await page.goto(shop.url('/p/cotton-panjabi'));
    await makeChoices(page);
    await fillOrderForm(page);
    await page.getByRole('button', { name: 'Confirm order' }).click();
    const placed = sheet(page);
    await expect(placed).toBeVisible();
    const { orders } = await shop.sent();
    const trackingId = orders[0]?.trackingId ?? '';
    const card = placed.locator('.ps-tid');
    await expect(card).toContainText('Tracking ID');
    await expect(card).toContainText(trackingId);
    await expect(card).toBeInViewport();
    await expect(placed.getByRole('link', { name: 'Track the order' })).toHaveAttribute(
      'href',
      `/track/${trackingId}`,
    );
    // The page stays under it, its form emptied for another order; the picks stay.
    await expect(page.getByLabel('Name', { exact: true })).toHaveValue('');
    await expect(page.getByLabel('Mobile number')).toHaveValue('');
    await expect(page).toHaveURL(/\/p\//);
  });

  test('✕, the dimmed page and Back close the sheet; the green line keeps the order and opens it again', async ({
    page,
  }) => {
    const shop = await openShop(page);
    await page.goto(shop.url('/p/cotton-panjabi'));
    await makeChoices(page);
    await fillOrderForm(page);
    await barOrder(page).click();
    await expect(sheet(page)).toBeVisible();
    const { orders } = await shop.sent();
    const trackingId = orders[0]?.trackingId ?? '';

    await sheet(page).getByRole('button', { name: 'Close' }).click();
    await expect(sheet(page)).toHaveCount(0);
    const line = page.locator('.pp-placed');
    await expect(line).toContainText(`Placed · ${trackingId}`);
    await expect(line.getByRole('link', { name: 'Track ›' })).toHaveAttribute(
      'href',
      `/track/${trackingId}`,
    );

    await line.getByRole('button').click();
    await expect(sheet(page)).toBeVisible();
    await page.locator('.ps-scrim').click({ position: { x: 10, y: 10 } });
    await expect(sheet(page)).toHaveCount(0);

    await line.getByRole('button').click();
    await expect(sheet(page)).toBeVisible();
    await page.goBack();
    await expect(sheet(page)).toHaveCount(0);
    await expect(page).toHaveURL(/\/p\//);
    await expect(line).toBeVisible();
  });

  test('a reload keeps the green line; a second order is an order of its own', async ({ page }) => {
    const shop = await openShop(page);
    await page.goto(shop.url('/p/cotton-panjabi'));
    await makeChoices(page);
    await fillOrderForm(page);
    await barOrder(page).click();
    await expect(sheet(page)).toBeVisible();
    const first = (await shop.sent()).orders[0]?.trackingId ?? '';
    await sheet(page).getByRole('button', { name: 'Close' }).click();

    await page.reload();
    await makeChoices(page);
    await expect(page.locator('.pp-placed')).toContainText(first);
    await expect(sheet(page)).toHaveCount(0);

    await fillOrderForm(page, { name: 'Nusrat Jahan' });
    await barOrder(page).click();
    await expect(sheet(page)).toBeVisible();
    const { orders } = await shop.sent();
    expect(orders).toHaveLength(2);
    expect(orders[1]?.key).not.toBe(orders[0]?.key);
    expect(orders[1]?.body).toMatchObject({ customerName: 'Nusrat Jahan' });
  });

  test('a second order without leaving the page is an order of its own', async ({ page }) => {
    const shop = await openShop(page);
    await page.goto(shop.url('/p/cotton-panjabi'));
    await makeChoices(page);
    await fillOrderForm(page);
    await barOrder(page).click();
    await expect(sheet(page)).toBeVisible();
    await sheet(page).getByRole('button', { name: 'Close' }).click();
    await fillOrderForm(page, { name: 'Nusrat Jahan' });
    await barOrder(page).click();
    await expect(sheet(page)).toBeVisible();
    const { orders } = await shop.sent();
    expect(orders).toHaveLength(2);
    expect(orders[1]?.key).not.toBe(orders[0]?.key);
  });
});

test.describe('on a computer', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 1024, 'the computer’s layout');

  test('the placed page comes to the tracking ID, which glows', async ({ page }) => {
    const shop = await openShop(page);
    await page.goto(shop.url('/p/cotton-panjabi'));
    await makeChoices(page);
    await fillOrderForm(page);
    await page.getByRole('button', { name: 'Confirm order' }).click();
    await expect(
      page.getByRole('heading', { name: 'Thank you! Your order is placed' }),
    ).toBeVisible();
    const card = page.locator('.pv-tid');
    await expect(card).toBeInViewport();
    await expect(card).toHaveClass(/glow/);
    await expect(card).not.toHaveClass(/glow/, { timeout: 4000 });
    await expect(page.locator('.ps-scrim')).toHaveCount(0);
  });
});
