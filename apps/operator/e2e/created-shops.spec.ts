import { expect, test } from '@playwright/test';
import { drawnShops, RAHIM } from './support/console-data';
import { NODI, createdShopsWithoutPhone, nodiShop } from './support/created-shops-mock';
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

  test.describe('without the seller’s phone (CS-13)', () => {
    const NO_PHONE = { ...WITH_NODI, createdShops: createdShopsWithoutPhone() };

    test('makes a shop with the phone left empty; the list and the shop page say so', async ({
      page,
    }) => {
      const api = await mockApi(page, WITH_NODI);
      await page.goto('/shops/created');
      await page.getByRole('button', { name: 'New shop' }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toContainText('Owner’s phone (the page’s number) · optional');
      await expect(dialog).toContainText(
        'Don’t know the seller’s phone? Leave it empty. It must be given before hand-over.',
      );
      await dialog.locator('input[name=shopName]').fill('Nodi Fashion House');
      await dialog.locator('input[name=address]').fill('nodi-fashion');
      await dialog.getByRole('button', { name: 'Create the shop' }).click();
      await expect(dialog.getByText('Nodi Fashion House is ready to set up')).toBeVisible();
      expect(api.sent('POST', '/operator/created-shops')).toMatchObject({ phone: null });
    });

    test('the list and the shop page say the phone is not given yet', async ({ page }) => {
      await mockApi(page, NO_PHONE);
      await page.goto('/shops/created');
      const nodi = page
        .locator('main')
        .getByText('Nodi Fashion House')
        .locator('xpath=ancestor::div[1]');
      await expect(nodi).toContainText('No phone given');
      await expect(nodi).toContainText('Pilot · 12 products · 2 days ago · link opened 14 times');
      await expect(nodi).not.toContainText('•••');
      await page.goto(`/shops/${NODI}`);
      await expect(page.locator('main')).toContainText('Not given');
      await expect(page.locator('main')).toContainText('needed before hand-over');
    });

    test('the hand-over asks for the phone first, refuses one with an account, then makes the sign-in', async ({
      page,
    }) => {
      const api = await mockApi(page, NO_PHONE);
      await page.goto(`/shops/${NODI}`);
      await page.getByRole('button', { name: 'Hand over' }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toContainText('Step 1 of 2 · the seller’s phone');
      // No password is made before the phone.
      expect(api.sent('POST', `/operator/created-shops/${NODI}/handover`)).toBeUndefined();
      const next = dialog.getByRole('button', { name: 'Next: the sign-in' });
      await expect(next).toBeDisabled();
      await dialog.locator('input[name=phone]').fill('01711000001');
      await next.click();
      await expect(dialog.getByText('This phone already has a Lytro account.')).toBeVisible();
      await expect(dialog).toContainText('Step 1 of 2');
      await dialog.locator('input[name=phone]').fill('01811234567');
      await next.click();
      await expect(dialog.getByText('Nodi-4827-Bkm', { exact: true })).toBeVisible();
      await expect(dialog).toContainText('Step 2 of 2 · the sign-in');
      await expect(dialog).toContainText('ফোন: 01811234567');
      await expect(dialog).toContainText('লিট্রো-তে একটা অনলাইন শপ');
      expect(api.sent('POST', `/operator/created-shops/${NODI}/handover`)).toEqual({
        phone: '01811234567',
      });
    });

    test('"Change" saves a new phone and keeps the password already made', async ({ page }) => {
      const api = await mockApi(page, NO_PHONE);
      await page.goto(`/shops/${NODI}`);
      await page.getByRole('button', { name: 'Hand over' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.locator('input[name=phone]').fill('01811234567');
      await dialog.getByRole('button', { name: 'Next: the sign-in' }).click();
      await expect(dialog.getByText('Nodi-4827-Bkm', { exact: true })).toBeVisible();
      await dialog.getByRole('button', { name: 'Change' }).click();
      await expect(dialog.locator('input[name=phone]')).toHaveValue('01811234567');
      await dialog.locator('input[name=phone]').fill('01911234567');
      await dialog.getByRole('button', { name: 'Next: the sign-in' }).click();
      await expect(dialog.getByText('Nodi-4827-Bkm', { exact: true })).toBeVisible();
      await expect(dialog).toContainText('ফোন: 01911234567');
      expect(api.sent('PUT', `/operator/created-shops/${NODI}/phone`)).toEqual({
        phone: '01911234567',
      });
    });
  });

  test('a shop its owner signed up for has no Lytro card', async ({ page }) => {
    await mockApi(page, WITH_NODI);
    await page.goto(`/shops/${RAHIM}`);
    await expect(page.getByRole('heading', { name: 'Rahim Fashion' })).toBeVisible();
    await expect(page.getByText('Created by Lytro')).toHaveCount(0);
  });
});
