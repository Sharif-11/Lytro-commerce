import { expect, test, type Page } from '@playwright/test';
import { mockApi, SLUG, type ApiLog, type ShopState } from './support/mock-api';
import { drawnOffers, EID_ID } from './support/offers';
import { hijabShop } from './support/product-form';
import { PICKER_RULES, ruledOrders } from './support/quantity-rule';
import { meghOrders } from './support/orders';

// QUANTITY-DISCOUNT-DESIGN (the owner, 2026-12-10 and 15; the sketch's `qd-*`): the product form's one line, the rules
// an order was priced with, New order with each rule removable on it, and offers that start and end on time or make
// delivery free. Each test runs on a phone and on a desktop.

async function open(page: Page, path: string, state: ShopState = {}): Promise<ApiLog> {
  const log = await mockApi(page, { language: 'en', ...state });
  await page.goto(`/${SLUG}${path}`);
  await expect(page.getByRole('main')).toBeVisible();
  return log;
}

const main = (page: Page) => page.getByRole('main');
const sheet = (page: Page, name: string | RegExp) => page.getByRole('dialog', { name });

test('the product form takes one rule, says it in words with an example, and refuses one that cannot be', async ({
  page,
}) => {
  const log = await open(page, '/products/p-hijab/edit', hijabShop(false, 'en'));
  const pieces = main(page).getByLabel(/^Buy more, pay less/);
  await pieces.fill('1');
  await main(page).getByRole('button', { name: 'Select', exact: true }).click();
  await page.getByRole('option', { name: /^taka off/ }).click();
  await main(page).getByRole('textbox', { name: 'taka off' }).fill('500');
  await expect(main(page).getByText('At least 2 pcs.')).toBeVisible();
  await pieces.fill('4');
  await expect(main(page).getByText(/4 pcs: ৳3,400 becomes ৳2,900\./)).toBeVisible();
  await main(page).getByRole('textbox', { name: 'taka off' }).fill('6000');
  await expect(
    main(page).getByText('4 pcs cost ৳3,400; the discount cannot be more.'),
  ).toBeVisible();
  await main(page).getByRole('textbox', { name: 'taka off' }).fill('500');
  await main(page).getByRole('button', { name: /^Save/ }).first().click();
  await expect
    .poll(() => log.sent('PATCH', '/products/p-hijab'))
    .toMatchObject({ quantityRule: { minQuantity: 4, kind: 'taka', amount: 500 } });
});

test("an order shows each item's rule, its cut and the free delivery, and keeps them after a return", async ({
  page,
}) => {
  await open(page, '/orders/o-47', { orders: ruledOrders() });
  await expect(main(page).getByText('Buy 4 pcs: ৳500 off').first()).toBeVisible();
  await expect(main(page).getByText('Buy 3 pcs: free delivery').first()).toBeVisible();
  // The item shows its goods; the cut is a line of its own, so the lines add up to the subtotal.
  await expect(main(page).getByText('৳9,800')).toBeVisible();
  await expect(main(page).locator('.kv', { hasText: 'Subtotal' })).toContainText('৳12,800');
  await expect(main(page).locator('.kv', { hasText: 'Buy-more discount' })).toContainText('−৳500');
  await expect(main(page).locator('.kv', { hasText: 'Inside Dhaka' })).toContainText('Free');
  await expect(main(page).getByText('The courier’s ৳70 is yours.', { exact: false })).toBeVisible();

  await open(page, '/orders/o-47', { orders: ruledOrders(true) });
  await expect(
    main(page).getByText(
      'After the return 2 pcs are left; the rule was 4 pcs or more. The discount stays as it was.',
    ),
  ).toBeVisible();
});

test('New order applies the rules by itself; one can be removed on this order and put back', async ({
  page,
}) => {
  const log = await open(page, '/orders/new', { orders: { ...meghOrders(), rules: PICKER_RULES } });
  await main(page).getByLabel('Phone number').fill('01711234567');
  await main(page).getByRole('button', { name: 'Use the address' }).click();
  await main(page).getByRole('button', { name: 'Add an item' }).click();
  await sheet(page, 'Add an item')
    .getByRole('button', { name: /^Cotton T-shirt/ })
    .click();
  await sheet(page, 'Cotton T-shirt')
    .getByRole('button', { name: /^L · Black/ })
    .click();
  const more = main(page).getByRole('button', { name: 'Cotton T-shirt +' });
  await more.click();
  await expect(main(page).getByText('Buy 3 pcs: free delivery')).toHaveCount(0);
  await more.click();
  await expect(main(page).getByText('Buy 3 pcs: free delivery')).toBeVisible();
  const delivery = main(page).locator('.kv', { hasText: 'Inside Dhaka' });
  await expect(delivery).toContainText('Free');
  await main(page)
    .getByRole('button', { name: /^Remove: / })
    .click();
  await expect(main(page).getByText('Removed on this order')).toBeVisible();
  await expect(delivery).toContainText('৳70');
  await main(page)
    .getByRole('button', { name: /^Put it back: / })
    .click();
  await expect(delivery).toContainText('Free');
  await main(page)
    .getByRole('button', { name: /^Remove: / })
    .click();
  await main(page).getByRole('button', { name: 'Create order' }).first().click();
  await expect.poll(() => log.sent('POST', '/orders')).toMatchObject({ removedRules: ['p-tee'] });
});

test('an offer with a start is only saved, its end after its start; a free delivery offer covers the shop', async ({
  page,
}) => {
  const log = await open(page, '/offers/new');
  await main(page).getByLabel("Offer's name").fill('Winter sale');
  await main(page).getByRole('button', { name: 'Free delivery' }).click();
  await expect(main(page).getByRole('radio', { name: /^Every product/ })).toBeChecked();
  await main(page).getByLabel('Orders of at least (optional)').fill('2000');
  await expect(main(page).getByRole('button', { name: 'Start offer' }).first()).toBeEnabled();
  await main(page).getByLabel('Starts').fill('2031-12-15T10:00');
  await expect(main(page).getByRole('button', { name: 'Start offer' })).toHaveCount(0);
  await main(page).getByLabel('Ends').fill('2031-12-10T23:59');
  await expect(main(page).getByText('Pick an end after the start.')).toBeVisible();
  await expect(main(page).getByRole('button', { name: 'Save offer' }).first()).toBeDisabled();
  await main(page).getByLabel('Ends').fill('2031-12-31T23:59');
  await main(page)
    .getByRole('switch', { name: /Offers/ })
    .click();
  await main(page).getByRole('button', { name: 'Save offer' }).first().click();
  await expect
    .poll(() => log.sent('POST', '/offers'))
    .toEqual({
      name: 'Winter sale',
      cut: { kind: 'free_delivery' },
      items: [],
      startsAt: '2031-12-15T10:00:00+06:00',
      endsAt: '2031-12-31T23:59:00+06:00',
      inSaleList: false,
      minOrder: 2000,
      wholeShop: true,
      start: false,
    });
});

test('a running offer says what its start left out, and its end and list switch change live', async ({
  page,
}) => {
  const offers = drawnOffers();
  const eid = offers.offers.find((offer) => offer.id === EID_ID);
  if (eid) Object.assign(eid, { leftOut: ['Hair band'], endsAt: '2031-12-31T17:59:00.000Z' });
  const log = await open(page, `/offers/${EID_ID}`, { offers });
  await expect(main(page).getByRole('alert')).toContainText('Left out at the start: Hair band.');
  await expect(main(page).locator('.kv', { hasText: 'Ends' })).toContainText('31 Dec');
  await main(page).getByRole('button', { name: 'Change the end' }).click();
  await sheet(page, 'Ends').getByLabel('Ends').fill('');
  await sheet(page, 'Ends').getByRole('button', { name: 'Save' }).click();
  await expect.poll(() => log.sent('PATCH', `/offers/${EID_ID}`)).toEqual({ endsAt: null });
  await expect(main(page).locator('.kv', { hasText: 'Ends' })).toContainText('No end');
  await main(page)
    .getByRole('switch', { name: /Offers/ })
    .click();
  await expect.poll(() => log.sent('PATCH', `/offers/${EID_ID}`)).toEqual({ inSaleList: false });
});
