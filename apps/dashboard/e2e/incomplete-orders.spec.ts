import { expect, test, type Page } from '@playwright/test';
import { mockApi, SLUG, type ApiLog, type ShopState } from './support/mock-api';
import { drawnIncomplete, homeFunnel, INCOMPLETE_FIRST } from './support/incomplete-orders';

// MORE-ORDERS-PLAN MO-4 and MO-6 (PR 2, the owner's decisions of 2026-12-07; the sketch's `mo2-*`): অসম্পূর্ণ অর্ডার --
// the chip on Orders, the list and one, calling, the WhatsApp greeting, making the order from it, dismissing it, staff
// who may only read orders -- and Home's row and funnel card. Each test runs on a phone and on a desktop.

const main = (page: Page) => page.getByRole('main');
const sheet = (page: Page, name: string | RegExp) => page.getByRole('dialog', { name });

async function open(page: Page, path: string, state: ShopState = {}): Promise<ApiLog> {
  const log = await mockApi(page, {
    language: 'en',
    incomplete: drawnIncomplete('en'),
    ...state,
  });
  await page.goto(`/${SLUG}${path}`);
  await expect(main(page)).toBeVisible();
  return log;
}

const wide = (page: Page): boolean => (page.viewportSize()?.width ?? 0) >= 1024;

test('Orders shows the Incomplete chip with its count, right after To confirm, and opens the list', async ({
  page,
}) => {
  await open(page, '/orders');
  const chips = main(page).getByRole('group').first().getByRole('button');
  await expect(chips.nth(1)).toHaveText(/Incomplete\s*3/);
  await chips.nth(1).click();
  await expect(page).toHaveURL(`/${SLUG}/orders/incomplete`);
  await expect(main(page)).toContainText(
    'They gave a phone number but never finished the order. Many order when you call.',
  );
  const rows = main(page).getByRole('link').filter({ hasText: /^01/ });
  await expect(rows).toHaveCount(3);
  await expect(rows.first()).toContainText('01711234567');
  await expect(rows.first()).toContainText('Nusrat Jahan');
  await expect(rows.nth(1)).toContainText('No name given');
  await expect(rows.nth(1)).toContainText('Checkout · 2 products');
});

test('no Incomplete chip while there are none; the list says when they come', async ({ page }) => {
  await open(page, '/orders', { incomplete: { items: [] } });
  await expect(main(page).getByRole('button', { name: /^Incomplete/ })).toHaveCount(0);
  await page.goto(`/${SLUG}/orders/incomplete`);
  await expect(main(page)).toContainText(
    'No incomplete orders now. When someone gives a phone number but doesn’t finish, it shows here after 10 minutes.',
  );
});

test('one shows who, what and where they stopped; Call and the WhatsApp greeting with the shop and the product', async ({
  page,
}) => {
  await open(page, `/orders/incomplete/${INCOMPLETE_FIRST}`);
  const one = main(page);
  await expect(one).toContainText('Incomplete order');
  await expect(one).toContainText('Pakistani three-piece · Maroon · M');
  await expect(one).toContainText('Gave the phone and address, never tapped confirm');
  await expect(one).toContainText('Facebook · Product page');
  await expect(one.getByRole('link', { name: 'Call' })).toHaveAttribute('href', 'tel:01711234567');
  const whatsapp = await one.getByRole('link', { name: 'WhatsApp' }).getAttribute('href');
  expect(whatsapp).toMatch(/^https:\/\/wa\.me\/8801711234567\?text=/);
  const greeting = decodeURIComponent(whatsapp?.split('?text=')[1] ?? '');
  expect(greeting).toContain('Megh Fashion');
  expect(greeting).toContain('Pakistani three-piece');
  if (wide(page)) {
    // From 1024 px the list stays beside it.
    await expect(main(page).getByRole('link').filter({ hasText: /^01/ })).toHaveCount(3);
  }
});

test('Make the order fills New order from it; once made, the list says so and it has gone', async ({
  page,
}) => {
  const log = await open(page, `/orders/incomplete/${INCOMPLETE_FIRST}`);
  await main(page).getByRole('link', { name: 'Make the order' }).click();
  await expect(page).toHaveURL(new RegExp(`/${SLUG}/orders/new\\?from=${INCOMPLETE_FIRST}`));
  await expect(main(page)).toContainText(
    'From an incomplete order: the product, phone, name, delivery and address are filled in.',
  );
  await expect(main(page).getByLabel('Phone number')).toHaveValue('01711234567');
  await expect(main(page).getByLabel('Name', { exact: true })).toHaveValue('Nusrat Jahan');
  await expect(main(page).getByLabel('Address')).toHaveValue('House 5, Road 10, Mirpur 11, Dhaka');
  await expect(main(page)).toContainText('Pakistani three-piece');
  // The thana is picked on the call: the shopper chose only inside or outside.
  await main(page)
    .getByRole('button', { name: /District and thana/ })
    .click();
  await sheet(page, 'District and thana').getByRole('searchbox').fill('Mirpur');
  await sheet(page, 'District and thana').getByRole('button', { name: 'Mirpur · Dhaka' }).click();
  await main(page).getByRole('button', { name: 'Create order' }).first().click();
  await expect(page).toHaveURL(/\/orders\/incomplete\?made=/);
  const made = log.sent('POST', '/orders') as Record<string, unknown>;
  expect(made.fromIncompleteId).toBe(INCOMPLETE_FIRST);
  expect(made.phone).toBe('+8801711234567');
  expect(made.items).toEqual([{ variantId: '00000000-0000-4000-8000-000000009101', quantity: 1 }]);
  await expect(main(page)).toContainText(/Order #\S+ made\. It has left the list\./);
  await expect(main(page).getByRole('link').filter({ hasText: /^01/ })).toHaveCount(2);
  await expect(main(page)).not.toContainText('01711234567');
});

test('Dismiss removes it and returns to the list', async ({ page }) => {
  const log = await open(page, `/orders/incomplete/${INCOMPLETE_FIRST}`);
  await main(page).getByRole('button', { name: 'Dismiss' }).click();
  await expect(page).toHaveURL(`/${SLUG}/orders/incomplete`);
  expect(
    log.calls.some(
      (call) => call.method === 'DELETE' && call.path === `/orders/incomplete/${INCOMPLETE_FIRST}`,
    ),
  ).toBe(true);
  await expect(main(page).getByRole('link').filter({ hasText: /^01/ })).toHaveCount(2);
});

test('staff who may only read orders can call and WhatsApp, not make or dismiss', async ({
  page,
}) => {
  await open(page, `/orders/incomplete/${INCOMPLETE_FIRST}`, {
    isOwner: false,
    signIn: 'staff',
    permissions: ['orders:read'],
  });
  await expect(main(page).getByRole('link', { name: 'Call' })).toBeVisible();
  await expect(main(page).getByRole('link', { name: 'WhatsApp' })).toBeVisible();
  await expect(main(page).getByRole('link', { name: 'Make the order' })).toHaveCount(0);
  await expect(main(page).getByRole('button', { name: 'Dismiss' })).toHaveCount(0);
  await expect(main(page)).toContainText(
    'Making the order or dismissing it needs permission to manage orders. Ask the owner.',
  );
});

test('Home: the incomplete orders row and the funnel; phones given with no orders lead to the list', async ({
  page,
}) => {
  await open(page, '', { home: homeFunnel('phones') });
  await expect(main(page).getByRole('link', { name: /3 incomplete orders/ })).toBeVisible();
  const card = main(page).getByLabel('Last 7 days: from visit to order');
  await expect(card).toContainText('Mostly from Facebook');
  await expect(card).toContainText('11 people gave a phone number but never finished.');
  await card.getByRole('button', { name: 'Today' }).click();
  await expect(main(page).getByLabel('Today: from visit to order')).toBeVisible();
  await main(page).getByRole('button', { name: '7 days' }).click();
  await main(page).getByRole('link', { name: 'See incomplete orders' }).click();
  await expect(page).toHaveURL(`/${SLUG}/orders/incomplete`);
});

test('Home: few reached the form says so, with no link to the list', async ({ page }) => {
  await open(page, '', { home: homeFunnel('forms') });
  await expect(main(page)).toContainText('Many came, but very few reached the order form.');
  await expect(main(page).getByRole('link', { name: 'See incomplete orders' })).toHaveCount(0);
});

test('Home: nobody in 7 days asks for a shared link, and no incomplete row', async ({ page }) => {
  await open(page, '', { home: homeFunnel('none', 0) });
  await expect(main(page)).toContainText('Nobody has opened your shop in the last 7 days');
  await expect(main(page).getByRole('button', { name: 'Share a link' })).toBeVisible();
  await expect(main(page).getByRole('link', { name: /incomplete order/ })).toHaveCount(0);
});

test('Home: staff without orders:read see neither', async ({ page }) => {
  await open(page, '', {
    isOwner: false,
    signIn: 'staff',
    permissions: ['products:read'],
    home: { incompleteOrders: null, funnel: null },
  });
  await expect(main(page)).not.toContainText('from visit to order');
  await expect(main(page).getByRole('link', { name: /incomplete order/ })).toHaveCount(0);
});
