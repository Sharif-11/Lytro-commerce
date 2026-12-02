import type { Page } from '@playwright/test';
import { drawnShops } from './support/console-data';
import { NODI, createdShopsWithoutPhone, nodiShop } from './support/created-shops-mock';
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
// CS-13 (the sketch's `np-*`): the same shops, Nodi Fashion House made without its seller's phone.
const NODI_NO_PHONE: ConsoleState = { ...WITH_NODI, createdShops: createdShopsWithoutPhone() };
const NODI_PAGE = `/shops/${NODI}`;
const NP_PHONE = '01811234567';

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

/** CS-13 (`np-new`): the form with the seller's phone left empty. */
async function fillNewNoPhone(page: Page): Promise<void> {
  await press('New shop', 'নতুন শপ তৈরি করুন')(page);
  const dialog = page.getByRole('dialog');
  await dialog.locator('input[name=shopName]').fill('Nodi Fashion House');
  await dialog.locator('input[name=address]').fill('nodi-fashion');
}

/** CS-13: the hand-over sheet of a shop without its seller's phone, step 1, the phone typed. */
async function typeSellerPhone(page: Page, phone: string): Promise<void> {
  await press('Hand over', 'হস্তান্তর')(page);
  await page.getByRole('dialog').locator('input[name=phone]').fill(phone);
}

/** "Set up the shop" opens its one-time link in a tab of its own, closed again here. */
async function setUp(page: Page): Promise<void> {
  const tab = page.context().waitForEvent('page');
  await press('Set up the shop', 'শপ সাজান')(page);
  await (await tab).close();
}

export const CREATED_SHOP_PAIRS: CreatedShopPair[] = [
  { screen: 'cs-list', path: '/shops/created', state: WITH_NODI },
  // CS-13: the built form is the sketch's `np-new` (the phone optional); `cs-new` drew it before.
  { screen: 'np-new', path: '/shops/created', state: WITH_NODI, then: fillNewNoPhone },
  { screen: 'np-list', path: '/shops/created', state: NODI_NO_PHONE },
  { screen: 'np-shop', path: NODI_PAGE, state: NODI_NO_PHONE },
  {
    screen: 'np-handover-phone',
    path: NODI_PAGE,
    state: NODI_NO_PHONE,
    then: (page) => press('Hand over', 'হস্তান্তর')(page),
  },
  {
    screen: 'np-handover-taken',
    path: NODI_PAGE,
    state: NODI_NO_PHONE,
    then: async (page) => {
      await typeSellerPhone(page, '01711000001');
      await press('Next: the sign-in', 'পরের ধাপ: সাইন-ইন')(page);
      await page
        .getByRole('dialog')
        .getByText(/Lytro account|লিট্রো অ্যাকাউন্ট/)
        .waitFor();
    },
  },
  {
    screen: 'np-handover-done',
    path: NODI_PAGE,
    state: NODI_NO_PHONE,
    then: async (page) => {
      await typeSellerPhone(page, NP_PHONE);
      await press('Next: the sign-in', 'পরের ধাপ: সাইন-ইন')(page);
      await page.getByText('Nodi-4827-Bkm').first().waitFor();
    },
  },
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
