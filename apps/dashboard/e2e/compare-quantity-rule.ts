import type { Page } from '@playwright/test';
import type { ShopState } from './support/mock-api';
import { hijabShop } from './support/product-form';
import { PICKER_RULES, ruledOrders, timedOffers } from './support/quantity-rule';
import { meghOrders } from './support/orders';

// QUANTITY-DISCOUNT-DESIGN (the owner, 2026-12-10 and 15): each pair a screen of the sketch's `qd-*` group beside the
// dashboard showing the same -- the product form's line in each state, an order with its cuts, New order with the rules
// applied, and the offers that run on time. compare.spec.ts takes these.

export interface QuantityRulePair {
  name: string;
  screen: string;
  device: 'phone' | 'desktop';
  language: 'bn';
  path: string;
  state?: ShopState;
  then?: (page: Page) => Promise<void>;
  scroll?: RegExp;
  scrollTo?: RegExp;
}

const main = (page: Page) => page.getByRole('main');

/** The form's line typed: pieces, then the kind and its amount. */
const rule =
  (pieces: string, kind?: string, amount?: string) =>
  async (page: Page): Promise<void> => {
    if (pieces !== '')
      await main(page)
        .getByLabel(/^বেশি নিলে ছাড়/)
        .fill(pieces);
    if (kind === undefined) return;
    await main(page).getByRole('button', { name: 'সিলেক্ট করুন', exact: true }).last().click();
    if (kind === '') return;
    await page
      .getByRole('option', { name: new RegExp(`^${kind}`) })
      .first()
      .click();
    if (amount !== undefined) {
      await main(page).getByRole('textbox', { name: kind, exact: true }).fill(amount);
    }
  };

/** New order as `qd-order-new` draws it: 3 T-shirts and 4 burkas, to Nusrat in Mirpur; `removed`, the T-shirt's off. */
const newOrder =
  (removed: boolean) =>
  async (page: Page): Promise<void> => {
    const dialog = page.getByRole('dialog');
    await main(page).getByLabel('ফোন নম্বর').fill('01711234567');
    await main(page).getByRole('button', { name: 'ঠিকানা বসান' }).click();
    await main(page).getByRole('button', { name: 'আইটেম যোগ করুন' }).click();
    await dialog.getByRole('button', { name: /^কটন টি-শার্ট/ }).click();
    await dialog.getByRole('button', { name: /^L · কালো/ }).click();
    for (let more = 0; more < 2; more += 1) {
      await main(page).getByRole('button', { name: 'কটন টি-শার্ট +' }).click();
    }
    await main(page).getByRole('button', { name: 'আইটেম যোগ করুন' }).click();
    await dialog.getByRole('searchbox').fill('ইরানি');
    await dialog.getByRole('button', { name: /^ইরানি বোরকা/ }).click();
    for (let more = 0; more < 3; more += 1) {
      await main(page).getByRole('button', { name: 'ইরানি বোরকা +' }).click();
    }
    await main(page).getByText('4 পিস নিলে ৳500 ছাড়').first().waitFor();
    if (removed) {
      await main(page).getByRole('button', { name: 'সরান: কটন টি-শার্ট' }).click();
      await main(page).getByText('এই অর্ডারে ছাড় সরানো হয়েছে').waitFor();
    }
  };

/** `qd-offer-dates`: the offer's name, its times and its products. */
const newOffer =
  (start: string, end: string) =>
  async (page: Page): Promise<void> => {
    await main(page).getByLabel('অফারের নাম').fill('শীতের সেল');
    if (start !== '') await main(page).getByLabel('শুরু', { exact: true }).fill(start);
    if (end !== '') await main(page).getByLabel('শেষ', { exact: true }).fill(end);
  };

export function quantityRulePairs(): QuantityRulePair[] {
  const both = (
    screen: string,
    path: string,
    more: Partial<QuantityRulePair> = {},
  ): QuantityRulePair[] =>
    (['phone', 'desktop'] as const).map((device) => ({
      name: screen,
      screen,
      device,
      language: 'bn' as const,
      path,
      ...more,
    }));
  const form = { state: hijabShop(false, 'bn'), scrollTo: /^বেশি নিলে ছাড়/ };
  const edit = '/products/p-hijab/edit';
  const orders = { orders: { ...meghOrders(), rules: PICKER_RULES } };
  return [
    ...both('qd-form-empty', edit, form),
    ...both('qd-form-picker', edit, { ...form, then: rule('3', '') }),
    ...both('qd-form-free', edit, { ...form, then: rule('3', 'ডেলিভারি চার্জ ফ্রি') }),
    ...both('qd-form-taka', edit, { ...form, then: rule('4', 'টাকা ছাড়', '500') }),
    ...both('qd-form-percent', edit, { ...form, then: rule('5', '% ছাড়', '8') }),
    ...both('qd-form-errors', edit, { ...form, then: rule('1', '% ছাড়', '95') }),
    ...both('qd-form-errors-taka', edit, { ...form, then: rule('4', 'টাকা ছাড়', '6000') }),
    ...both('qd-offers', '/offers', { state: { offers: timedOffers() } }),
    ...both('qd-offer-dates', '/offers/new', {
      then: newOffer('2031-12-15T10:00', '2031-12-31T23:59'),
    }),
    ...both('qd-offer-bad-dates', '/offers/new', {
      then: newOffer('2031-12-15T10:00', '2031-12-10T23:59'),
      scroll: /^কবে চলবে$/,
    }),
    ...both('qd-offer-free', '/offers/new', {
      then: async (page) => {
        await main(page).getByLabel('অফারের নাম').fill('ফ্রি ডেলিভারি');
        await main(page).getByRole('button', { name: 'ফ্রি ডেলিভারি' }).click();
        await main(page).getByLabel('কমপক্ষে কত টাকার অর্ডারে (ঐচ্ছিক)').fill('2000');
      },
    }),
    ...both('qd-order', '/orders/o-47', {
      state: { orders: ruledOrders() },
      scroll: /^আইটেম/,
    }),
    ...both('qd-order-returned', '/orders/o-47', {
      state: { orders: ruledOrders(true) },
      scroll: /^হিসাব$|^দামের হিসাব$/,
    }),
    ...both('qd-order-new', '/orders/new', {
      state: orders,
      then: newOrder(false),
      scroll: /^আইটেম$/,
    }),
    ...both('qd-order-new-removed', '/orders/new', {
      state: orders,
      then: newOrder(true),
      scroll: /^আইটেম$/,
    }),
  ];
}
