import type { Page } from '@playwright/test';
import { drawnShops } from './support/console-data';
import { NODI, nodiShop } from './support/created-shops-mock';
import type { ConsoleState } from './support/mock-api';

// OPERATOR-CREATED-SHOPS-PLAN: each screen of the sketch's "Shops Lytro creates" group beside the console showing the
// same. compare.spec.ts takes these.

export interface CreatedShopPair {
  screen: string;
  path: string;
  state?: ConsoleState;
  then?: (page: Page) => Promise<void>;
  only?: ('phone' | 'tablet' | 'desktop')[];
}

const WITH_NODI: ConsoleState = { shops: [...drawnShops(), nodiShop()] };
const NODI_PAGE = `/shops/${NODI}`;

/** A button by its English or Bangla words. */
const press =
  (en: string, bn: string) =>
  (page: Page): Promise<void> =>
    page
      .getByRole('button', { name: new RegExp(`^(${en}|${bn})`) })
      .first()
      .click();

/** The new shop's form, filled as the sketch draws it. */
async function fillNew(page: Page): Promise<void> {
  await press('New shop', 'নতুন শপ তৈরি করুন')(page);
  const dialog = page.getByRole('dialog');
  await dialog.locator('input[name=shopName]').fill('Nodi Fashion House');
  await dialog.locator('input[name=address]').fill('nodi-fashion');
  await dialog.locator('input[name=phone]').fill('01712482482');
}

/** "Set up the shop" opens its one-time link in a tab of its own, closed again here. */
async function setUp(page: Page): Promise<void> {
  const tab = page.context().waitForEvent('page');
  await press('Set up the shop', 'শপ সাজান')(page);
  await (await tab).close();
}

export const CREATED_SHOP_PAIRS: CreatedShopPair[] = [
  { screen: 'cs-list', path: '/shops/created', state: WITH_NODI },
  { screen: 'cs-new', path: '/shops/created', state: WITH_NODI, then: fillNew },
  {
    screen: 'cs-created-one',
    path: '/shops/created',
    state: WITH_NODI,
    then: async (page) => {
      await fillNew(page);
      await press('Create the shop', 'শপ তৈরি করুন')(page);
      await page
        .getByRole('dialog')
        .getByText(/ready to set up|সাজানোর জন্য তৈরি/)
        .waitFor();
    },
  },
  { screen: 'cs-shop', path: NODI_PAGE, state: WITH_NODI },
  { screen: 'cs-setup-link', path: NODI_PAGE, state: WITH_NODI, then: setUp },
  {
    screen: 'cs-handover',
    path: NODI_PAGE,
    state: WITH_NODI,
    then: async (page) => {
      await press('Hand over', 'হস্তান্তর')(page);
      await page.getByText('Nodi-4827-Bkm').first().waitFor();
    },
  },
  {
    screen: 'cs-handover-again',
    path: NODI_PAGE,
    state: WITH_NODI,
    then: async (page) => {
      await press('Hand over', 'হস্তান্তর')(page);
      await page.getByText('Nodi-4827-Bkm').first().waitFor();
      await press('Make a new temporary password', 'নতুন অস্থায়ী পাসওয়ার্ড বানান')(page);
      await page.getByText('Nodi-9136-Ptr').first().waitFor();
    },
  },
];
