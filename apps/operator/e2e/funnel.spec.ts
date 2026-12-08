import { expect, test } from '@playwright/test';
import { RAHIM } from './support/console-data';
import { mockApi } from './support/mock-api';

// MORE-ORDERS-PLAN MO-6 and MO-4 (PR 2, `mo2-vc-shop`): the shop page's Visits card opens with the funnel over its 14
// days -- people, the order form, a phone given, confirm tapped, orders placed -- and the incomplete orders now and
// made into orders from the list.

test('the Visits card shows the funnel and the incomplete orders', async ({ page }) => {
  await mockApi(page);
  await page.goto(`/shops/${RAHIM}`);
  const main = page.getByRole('main');
  await expect(main.getByText('From visit to order · 14 days')).toBeVisible();
  for (const [label, n] of [
    ['People who opened the shop', '131'],
    ['Opened the order form', '38'],
    ['Gave a phone number', '14'],
    ['Tapped confirm', '5'],
    ['Orders placed', '3'],
  ] as const) {
    const row = main
      .locator('div')
      .filter({ has: page.getByText(label, { exact: true }) })
      .last();
    await expect(row).toContainText(n);
  }
  await expect(
    main.getByText('Incomplete orders now: 4 · made into orders from the list: 1 (14 days)'),
  ).toBeVisible();
});

test('a shop with no visits shows no funnel', async ({ page }) => {
  await mockApi(page);
  await page.goto('/shops/ten-0012');
  const main = page.getByRole('main');
  await expect(main.getByText('No visits in the last 14 days')).toBeVisible();
  await expect(main.getByText('From visit to order · 14 days')).toHaveCount(0);
});
