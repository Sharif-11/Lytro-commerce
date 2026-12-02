import { expect, test } from '@playwright/test';
import {
  NODI_WELCOME,
  SETUP_NOW,
  SETUP_STATE,
  servePhotos,
  setupEnds,
} from './compare-created-shops';
import { mockApi, SLUG } from './support/mock-api';
import { mockOnboarding } from './support/onboarding-api';

// OPERATOR-CREATED-SHOPS-PLAN CS-3 to CS-8: setup mode in the dashboard, and the seller's first sign-in to a shop Lytro
// set up.
test.describe('a shop Lytro set up', () => {
  test('setup mode shows its bar on every screen, and Leave ends it', async ({ page }) => {
    await page.clock.setFixedTime(SETUP_NOW);
    const api = await mockApi(page, { ...SETUP_STATE, language: 'en' });
    await page.goto(`/${SLUG}/products`);
    const bar = page.getByRole('status').filter({ hasText: 'Lytro setup mode · Sharif' });
    await expect(bar).toContainText('Ends when the seller first signs in · 7 h 40 min left');
    await page.goto(`/${SLUG}/orders`);
    await expect(bar).toBeVisible();
    await bar.getByRole('button', { name: 'Leave' }).click();
    await expect.poll(() => api.calls.some((call) => call.path === '/setup/leave')).toBe(true);
  });

  test('an ended setup session says why: its hours ran out, or the seller signed in (batch 4)', async ({
    page,
  }) => {
    await page.clock.setFixedTime(SETUP_NOW);
    await mockApi(page, { ...SETUP_STATE, language: 'en' });
    await page.goto(`/${SLUG}/products`);
    await setupEnds('expired')(page);
    const expired = page.getByRole('dialog', { name: 'Setup session ended' });
    await expect(expired).toContainText('This setup session’s 8 hours are up');
    await expect(expired.getByRole('button', { name: 'Go to the console' })).toBeVisible();
    await expired.getByRole('button', { name: 'OK' }).click();
    await expect(expired).toBeHidden();
  });

  test('a setup session the seller ended by signing in sends the operator back to the console (batch 4)', async ({
    page,
  }) => {
    await page.clock.setFixedTime(SETUP_NOW);
    await mockApi(page, { ...SETUP_STATE, language: 'en' });
    await page.goto(`/${SLUG}/products`);
    await setupEnds('seller_signed_in')(page);
    const sellerIn = page.getByRole('dialog', {
      name: 'The seller signed in: the shop is theirs now',
    });
    await expect(sellerIn).toContainText('signed in for the first time, so setup mode has ended');
    await expect(sellerIn.getByRole('button')).toHaveText(['Go to the console']);
  });

  test("a person's own session shows no bar", async ({ page }) => {
    await mockApi(page, { language: 'en' });
    await page.goto(`/${SLUG}/products`);
    await expect(page.getByRole('main')).toBeVisible();
    await page.waitForLoadState('networkidle');
    await expect(page.getByText('Lytro setup mode')).toHaveCount(0);
  });

  test('where the money goes is locked for the owner alone', async ({ page }) => {
    await page.clock.setFixedTime(SETUP_NOW);
    await mockApi(page, { ...SETUP_STATE, language: 'en' });
    await page.goto(`/${SLUG}/settings/payment-methods`);
    await page.getByRole('main').getByRole('button', { name: 'Add account' }).first().click();
    const sheet = page.getByRole('dialog');
    await expect(sheet.getByText('Only the shop’s owner can add this')).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  test('the first sign-in welcomes the seller, takes the terms with their own password, and opens Home', async ({
    page,
  }) => {
    await servePhotos(page);
    const log = await mockOnboarding(page, {
      language: 'en',
      signedIn: true,
      hasShop: true,
      handover: NODI_WELCOME,
    });
    await page.goto('/set-password?required=true');
    await expect(
      page.getByRole('heading', { name: 'Lytro set this shop up for you' }),
    ).toBeVisible();
    await expect(page.getByText('12 products with photos, prices, sizes and stock')).toBeVisible();
    await expect(page.getByText('+7')).toBeVisible();
    await page.getByRole('button', { name: 'Get started' }).click();
    await expect(page.getByRole('heading', { name: 'Make the shop yours' })).toBeVisible();
    await page.getByLabel('New password').fill('nodi2026x');
    await page.getByRole('button', { name: 'Take the shop and start taking orders' }).click();
    await expect
      .poll(() => log.sent('POST', '/auth/password'))
      .toEqual({
        newPassword: 'nodi2026x',
        acceptTerms: true,
      });
    await expect(page).toHaveURL(new RegExp(`/${NODI_WELCOME.slug}$`));
  });

  test('a password reset that is not a hand-over asks for the password alone', async ({ page }) => {
    await mockOnboarding(page, { language: 'en', signedIn: true, hasShop: true });
    await page.goto('/set-password?required=true');
    await expect(page.getByRole('heading', { name: 'Lytro set this shop up for you' })).toHaveCount(
      0,
    );
    await expect(page.getByLabel('New password')).toBeVisible();
  });

  test('Home says once that the shop is theirs', async ({ page }) => {
    await page.addInitScript((slug: string) => {
      sessionStorage.setItem('lytro.handover.welcome', slug);
    }, SLUG);
    await mockApi(page, { language: 'en' });
    await page.goto(`/${SLUG}`);
    await expect(page.getByText('The shop is yours · orders are open')).toBeVisible();
    // Said once: the mark is spent as the card shows.
    await expect
      .poll(() => page.evaluate(() => sessionStorage.getItem('lytro.handover.welcome')))
      .toBeNull();
  });
});
