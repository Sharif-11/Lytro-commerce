import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { RAHIM } from './support/console-data';
import { metaSettings, rahimConnection } from './support/meta-mock';
import { mockApi, type ConsoleState } from './support/mock-api';

// FACEBOOK-CONNECT-PLAN FC-40, FC-41 (sketch `fcc-settings`, `fcc-shop`): Settings › Meta app -- who sees Facebook
// connect, the shop list, the app's IDs, the secret that is never shown, and the check that prints a code -- and the
// shop page's read-only Facebook card.

async function open(page: Page, state: ConsoleState = {}) {
  const log = await mockApi(page, { settings: metaSettings(), ...state });
  await page.goto('/settings/meta-app');
  await expect(main(page).getByRole('heading', { name: 'Meta app' })).toBeVisible();
  return log;
}

function main(page: Page) {
  return page.getByRole('main');
}

async function expectAccessible(page: Page): Promise<void> {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(
    result.violations.map(
      (each) => `${each.id}: ${each.nodes.map((node) => node.target.join(' ')).join(', ')}`,
    ),
  ).toEqual([]);
}

test('shows who sees connect, the listed shops, the IDs read back as digits, and the secret by name only', async ({
  page,
}) => {
  await open(page);
  await expect(main(page).getByLabel('Show it to')).toHaveValue('listed');
  await expect(main(page).getByRole('button', { name: 'rodh-fashion ×' })).toBeVisible();
  await expect(main(page).getByRole('button', { name: 'rf-fashion-house ×' })).toBeVisible();
  await expect(main(page).getByLabel('App ID')).toHaveValue('1876224093156602');
  await expect(main(page).getByLabel('Business Login configuration ID')).toHaveValue(
    '4920117355840021',
  );
  await expect(main(page).getByText('META_APP_SECRET · meta.env')).toBeVisible();
  await expectAccessible(page);
});

test('the switch, a shop added and one taken off are each saved with a reason', async ({
  page,
}) => {
  const log = await open(page);
  await main(page).getByLabel('Show it to').selectOption('all');
  await expect
    .poll(() => log.sent('PATCH', '/operator/settings/meta_connect_visibility'))
    .toEqual({ value: 'all', reason: 'Facebook connect' });
  await main(page).getByPlaceholder('Add a shop link').fill('Megh');
  await main(page).getByRole('button', { name: 'Add', exact: true }).click();
  await expect
    .poll(() => log.sent('PATCH', '/operator/settings/meta_connect_shops'))
    .toEqual({ value: ['rodh-fashion', 'rf-fashion-house', 'megh'], reason: 'Facebook connect' });
  await main(page).getByRole('button', { name: 'rodh-fashion ×' }).click();
  await expect
    .poll(() => log.sent('PATCH', '/operator/settings/meta_connect_shops'))
    .toEqual({ value: ['rf-fashion-house', 'megh'], reason: 'Facebook connect' });
});

test('Check the app prints a result code, never the secret', async ({ page }) => {
  await open(page, { metaCheck: 'no_secret' });
  await main(page).getByRole('button', { name: 'Check the app' }).click();
  await expect(main(page).getByText('No secret')).toBeVisible();
  await expect(main(page).getByText('no_secret', { exact: true })).toBeVisible();
});

test("a shop's Facebook card is read-only, and a shop with none shows no card", async ({
  page,
}) => {
  await mockApi(page, { metaConnections: { [RAHIM]: rahimConnection() } });
  await page.goto(`/shops/${RAHIM}`);
  const card = main(page)
    .locator('section, div')
    .filter({ hasText: /^Facebook/ })
    .first();
  await expect(main(page).getByText('Rahim Fashion').first()).toBeVisible();
  await expect(main(page).getByText('284156370912334')).toBeVisible();
  await expect(main(page).getByText(/Read-only\. Support explains/)).toBeVisible();
  await expect(card.getByRole('button', { name: /disconnect/i })).toHaveCount(0);
  await page.goto('/shops/ten-0012');
  await expect(main(page).getByText(/Read-only\. Support explains/)).toHaveCount(0);
});
