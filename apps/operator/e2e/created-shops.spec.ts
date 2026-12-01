import { expect, test } from '@playwright/test';
import { drawnShops, RAHIM } from './support/console-data';
import { NODI, nodiShop } from './support/created-shops-mock';
import { mockApi } from './support/mock-api';

// OPERATOR-CREATED-SHOPS-PLAN CS-1 to CS-6, CS-11: the console creates a shop for a seller, sets it up through a one-time
// link and hands it over with a temporary password and the Bangla message.
const WITH_NODI = { shops: [...drawnShops(), nodiShop()] };

test.describe('shops Lytro creates for a seller', () => {
  test('the list says who signed in, how long ago and how often the link opened', async ({
    page,
  }) => {
    await mockApi(page, WITH_NODI);
    await page.goto('/shops');
    await page.getByRole('button', { name: 'Shops Lytro created' }).click();
    await expect(page).toHaveURL(/\/shops\/created$/);
    const nodi = page
      .locator('main')
      .getByText('Nodi Fashion House')
      .locator('xpath=ancestor::div[1]');
    await expect(nodi).toContainText(
      '017•••••482 · Pilot · 12 products · 2 days ago · link opened 14 times',
    );
    await expect(nodi).toContainText('Seller not signed in yet');
    await expect(nodi).toContainText('Orders paused');
    const ayan = page.locator('main').getByText('Ayan Kids Wear').locator('xpath=ancestor::div[1]');
    await expect(ayan).toContainText('Seller signed in');
    await expect(ayan.getByRole('button', { name: 'Hand over' })).toHaveCount(0);
  });

  test('makes a shop with both safeguards on, and refuses a phone with an account', async ({
    page,
  }) => {
    const api = await mockApi(page, WITH_NODI);
    await page.goto('/shops/created');
    await page.getByRole('button', { name: 'New shop' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.locator('input[name=shopName]').fill('Nodi Fashion House');
    await dialog.locator('input[name=address]').fill('nodi-fashion');
    await dialog.locator('input[name=phone]').fill('01711000001');
    await dialog.getByRole('button', { name: 'Create the shop' }).click();
    await expect(dialog.getByText('This phone already has a Lytro account.')).toBeVisible();
    await dialog.locator('input[name=phone]').fill('01712482482');
    await dialog.getByRole('button', { name: 'Create the shop' }).click();
    await expect(dialog.getByText('Nodi Fashion House is ready to set up')).toBeVisible();
    expect(api.sent('POST', '/operator/created-shops')).toEqual({
      shopName: 'Nodi Fashion House',
      address: 'nodi-fashion',
      businessType: 'clothing',
      phone: '01712482482',
      planId: 'p-pilot',
      planDays: 60,
      ordersPaused: true,
      hiddenFromSearch: true,
    });
  });

  test('sets the shop up through a one-time link opened in its own tab', async ({ page }) => {
    const api = await mockApi(page, WITH_NODI);
    await page.goto(`/shops/${NODI}`);
    const tab = page.context().waitForEvent('page');
    await page.getByRole('button', { name: 'Set up the shop' }).click();
    await (await tab).close();
    await expect(page.getByText('this one-time link works for 60 seconds')).toBeVisible();
    expect(
      api.calls.some((call) => call.path === `/operator/created-shops/${NODI}/setup-link`),
    ).toBe(true);
  });

  test('hands over with a temporary password and the Bangla message, and makes a new one', async ({
    page,
  }) => {
    await mockApi(page, WITH_NODI);
    await page.goto(`/shops/${NODI}`);
    await page.getByRole('button', { name: 'Hand over' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('Nodi-4827-Bkm', { exact: true })).toBeVisible();
    await expect(dialog).toContainText('nodi-fashion.lytro.app');
    await expect(dialog).toContainText('সাইন ইন করুন: app.lytro.app');
    await expect(dialog).toContainText('ফোন: 01712482482');
    await dialog.getByRole('button', { name: 'Make a new temporary password' }).click();
    await expect(dialog.getByText('Nodi-9136-Ptr', { exact: true })).toBeVisible();
    await expect(dialog).toContainText('the old one no longer works');
  });

  test('a shop its owner signed up for has no Lytro card', async ({ page }) => {
    await mockApi(page, WITH_NODI);
    await page.goto(`/shops/${RAHIM}`);
    await expect(page.getByRole('heading', { name: 'Rahim Fashion' })).toBeVisible();
    await expect(page.getByText('Created by Lytro')).toHaveCount(0);
  });
});
