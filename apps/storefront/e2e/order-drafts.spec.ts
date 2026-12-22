import { expect, test } from '@playwright/test';
import { sampleProductId } from '@lytronix/validators';
import { makeChoices } from './support/choices';
import { GOOD_SAMPLE_LINK } from './support/mock-server';
import { deliveryRow, openShop } from './support/shop';

// MORE-ORDERS-PLAN MO-4 and MO-6 (PR 2, the owner's decisions of 2026-12-07): the order form tells the shop's own host of
// itself as the shopper leaves it, only once a valid phone is typed, never in the seller's preview; and the funnel's
// steps -- the form seen, a phone given, confirm tapped. Nothing on the form changes (decision 2: no note). A headless
// browser is a bot to the counter, so these pages are opened as a phone's Chrome.

const PHONE_CHROME =
  'Mozilla/5.0 (Linux; Android 13; SM-A145F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

test.use({ userAgent: PHONE_CHROME });

/** The steps the visit beacon told, in order. */
const stepsOf = (visits: Record<string, unknown>[]): unknown[] =>
  visits.map((each) => each['step']).filter((each) => each !== undefined);

test.describe('the draft', () => {
  test('is told only once the phone is valid, with what the form holds, and once the typing rests', async ({
    page,
  }) => {
    const shop = await openShop(page);
    await page.goto(shop.url('/l/cotton-panjabi'));
    await makeChoices(page);
    await page.getByLabel('Name', { exact: true }).fill('Rumana Akter');
    await page.getByLabel('Mobile number').fill('0171122');
    // Typing rests 2.5 s before a draft goes; with no valid phone none goes at all.
    await page.waitForTimeout(3_500);
    expect((await shop.sent()).drafts).toEqual([]);
    await page.getByLabel('Mobile number').fill('01711223344');
    await deliveryRow(page, 'inside').click();
    await page.locator('#order-address').fill('House 12/B, Road 3, Mirpur 10');
    await expect
      .poll(async () => (await shop.sent()).drafts.length, { timeout: 10_000 })
      .toBeGreaterThan(0);
    await expect
      .poll(async () => (await shop.sent()).drafts.at(-1), { timeout: 10_000 })
      .toMatchObject({
        phone: '01711223344',
        name: 'Rumana Akter',
        delivery: 'inside',
        address: 'House 12/B, Road 3, Mirpur 10',
        pageKind: 'landing',
      });
    const last = (await shop.sent()).drafts.at(-1) ?? {};
    expect(last['items']).toEqual([expect.objectContaining({ quantity: 1 })]);
    expect(typeof last['visitKey']).toBe('string');
    // The funnel: the form was seen, then a phone given -- each told once.
    await expect.poll(async () => stepsOf((await shop.sent()).visits)).toEqual(['form', 'phone']);
  });

  test('a cleared phone takes the draft back', async ({ page }) => {
    const shop = await openShop(page);
    await page.goto(shop.url('/l/cotton-panjabi'));
    await page.getByLabel('Mobile number').fill('01711223344');
    await expect.poll(async () => (await shop.sent()).drafts.length, { timeout: 10_000 }).toBe(1);
    await page.getByLabel('Mobile number').fill('');
    await expect
      .poll(async () => (await shop.sent()).drafts.at(-1)?.['phone'], { timeout: 10_000 })
      .toBeNull();
  });

  test('the checkout tells its own, with every line of the cart', async ({ page }) => {
    const shop = await openShop(page);
    await page.goto(shop.url('/p/cotton-panjabi'));
    await makeChoices(page);
    await page
      .getByRole('button', { name: /Add to cart/ })
      .first()
      .click();
    await page.goto(shop.url('/checkout'));
    await page.locator('#co-phone').fill('01811223344');
    await expect
      .poll(async () => (await shop.sent()).drafts.at(-1), { timeout: 10_000 })
      .toMatchObject({ phone: '01811223344', pageKind: 'checkout' });
    await expect.poll(async () => stepsOf((await shop.sent()).visits)).toContain('form');
  });

  test("is never told from the seller's preview", async ({ page }) => {
    // The preview is a shop still showing its sample products (ONBOARDING-FLOW-DESIGN §7.2), as the seller opens it.
    const shop = await openShop(page, () => ({ samples: 'clothing' }));
    await page.goto(shop.url(`/preview/shop?t=${GOOD_SAMPLE_LINK}`));
    await page.goto(shop.url(`/p/${sampleProductId('clothing-kids-hoodie')}`));
    await page.getByLabel('Mobile number').fill('01711223344');
    await page.waitForTimeout(3_500);
    await page.waitForLoadState('networkidle');
    expect((await shop.sent()).drafts).toEqual([]);
  });

  test("is never told from the Lytro team's browser", async ({ page }) => {
    const shop = await openShop(page);
    await page.context().addCookies([{ name: 'lytro_team', value: '1', url: shop.url('/') }]);
    await page.goto(shop.url('/l/cotton-panjabi'));
    await page.getByLabel('Mobile number').fill('01711223344');
    await page.waitForTimeout(3_500);
    await page.waitForLoadState('networkidle');
    expect((await shop.sent()).drafts).toEqual([]);
  });

  test('the form shows no note about it (decision 2)', async ({ page }) => {
    const shop = await openShop(page);
    await page.goto(shop.url('/l/cotton-panjabi'));
    await page.getByLabel('Mobile number').fill('01711223344');
    const form = page.locator('form').first();
    await expect(form).not.toContainText(/7 days|৭ দিন|saved|সেভ|রাখা হবে|kept/i);
  });
});
