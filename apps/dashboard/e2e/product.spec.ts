import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, SLUG, type ApiLog, type ShopState } from './support/mock-api';
import { drawnProducts, manyProducts } from './support/products';
import { basicMonth } from './support/over-quota';
import { closeSaved } from './support/quick-add';

// TENANT-DASHBOARD-DESIGN §7.4, Slice 11.7a: the product editor -- Basics with the category picker and New category,
// one Save that sends only what changed, a new product in one request, the question before leaving unsaved, the
// link's card gone to the product's page (§7.4c) and its change gone with ID links, Duplicate, Archive and Delete, an archived product's Restore, and the limit (Part 13). Each test runs on
// a phone and on a desktop (playwright.config.ts).

async function open(page: Page, path: string, state: ShopState = {}): Promise<ApiLog> {
  const log = await mockApi(page, { language: 'en', ...state });
  // §7.4c: a product opens its page; the editor is at .../edit.
  await page.goto(`/${SLUG}/products/${path === 'new' ? path : `${path}/edit?full=1`}`);
  await expect(page.getByRole('main').getByRole('heading').first()).toBeAttached();
  return log;
}

function main(page: Page) {
  return page.getByRole('main');
}

function sheet(page: Page) {
  return page.getByRole('dialog');
}

/** The toast, not a list's loading rows (both are statuses). */
function toast(page: Page) {
  return page.getByRole('status').filter({ hasText: /./ });
}

/** The page's own Save, on a phone at its foot and from 1024 px above the cards. */
function save(page: Page) {
  return main(page)
    .getByRole('button', { name: /^(Save|Fix \d+ things? to save)$/ })
    .first();
}

function writes(log: ApiLog, method: string) {
  return log.calls.filter((call) => call.method === method && call.path.startsWith('/products'));
}

async function moreSettings(page: Page): Promise<void> {
  await main(page).getByText('More settings').click();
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

test('opens a product with its Basics and link, and one Save sends only what changed', async ({
  page,
}) => {
  const log = await open(page, 'p-1');
  await expect(main(page).getByLabel('Name', { exact: true })).toHaveValue('Cotton T-shirt');
  await expect(main(page).getByLabel('Price', { exact: true })).toHaveValue('450');
  await expect(main(page).getByRole('button', { name: /Category/ })).toContainText('T-shirts');
  await expect(main(page).getByLabel('Description', { exact: true })).toHaveValue(
    '100% cotton, pre-shrunk. Keeps its size after washing.',
  );
  await expect(main(page).getByText('In stock')).toBeVisible();
  // §7.4c: the link card moved to the product's page.
  await expect(main(page).getByText('megh.lytro.app/l/p-1')).toBeHidden();
  await expectAccessible(page);

  await main(page).getByLabel('Price', { exact: true }).fill('470');
  await save(page).click();
  await expect(toast(page)).toHaveText('Saved. Cotton T-shirt is on the storefront.');
  expect(writes(log, 'PATCH').map((call) => call.body)).toEqual([{ basePrice: 470 }]);
  expect(writes(log, 'PUT')).toEqual([]);
  // §7.4c: saving an edit returns to the product's page.
  await expect(page).toHaveURL(`/${SLUG}/products/p-1`);
  // Saved: nothing is left to ask about on the way out.
  await page.getByRole('link', { name: 'Home' }).first().click();
  await expect(page).toHaveURL(`/${SLUG}`);
});

test('on a desktop the long form has Save at its end as well as at its top; a phone keeps its bar at the foot', async ({
  page,
}) => {
  const log = await open(page, 'p-1');
  const end = main(page).getByTestId('action-bar-end');
  if (test.info().project.name !== 'desktop') {
    // The owner, 2026-11-10: a phone's bar already sits at the foot, so there is one Save.
    await expect(end).toBeHidden();
    await expect(save(page)).toBeVisible();
    await expect(main(page).getByRole('button', { name: 'Save' })).toHaveCount(1);
    return;
  }
  await expect(main(page).getByRole('button', { name: 'Save' })).toHaveCount(2);
  // The one on top stays where it was; the other comes after the last card.
  const top = await save(page).boundingBox();
  const bottom = await end.getByRole('button', { name: 'Save' }).boundingBox();
  expect(top).not.toBeNull();
  expect(bottom).not.toBeNull();
  expect(bottom?.y ?? 0).toBeGreaterThan((top?.y ?? 0) + 1000);
  await main(page).getByLabel('Price', { exact: true }).fill('470');
  await end.getByRole('button', { name: 'Save' }).click();
  await expect(toast(page)).toHaveText('Saved. Cotton T-shirt is on the storefront.');
  expect(writes(log, 'PATCH').map((call) => call.body)).toEqual([{ basePrice: 470 }]);
});

test('a new product says what is missing, then saves in one request and shows its link', async ({
  page,
}) => {
  const log = await open(page, 'new');
  await save(page).click();
  // §7.50: the stock is optional now (empty counts none); decision 1 (the owner, 2026-12-14): a photo or a video, the
  // name and the price are asked.
  await expect(save(page)).toHaveText('Fix 3 things to save');
  await expect(main(page).getByRole('alert').first()).toHaveText('Fix 3 things to save');
  await expect(main(page).getByText('Add a photo or a video')).toBeVisible();
  await expect(main(page).getByText('A name is needed')).toBeVisible();
  await expect(main(page).getByText('A price is needed')).toBeVisible();
  await expectAccessible(page);

  await main(page)
    .locator('input[type=file][accept^="video"]')
    .first()
    .setInputFiles({ name: 'clip.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc(4096, 1) });
  await expect(main(page).getByRole('button', { name: 'Video', exact: true })).toBeVisible();
  await expect(main(page).getByText('Add a photo or a video')).toHaveCount(0);

  await main(page).getByLabel('Name', { exact: true }).fill('Panjabi');
  await main(page).getByLabel('Price', { exact: true }).fill('12.345');
  await expect(main(page).getByText('A price is a number, like 450 or 99.50')).toBeVisible();
  await main(page).getByLabel('Price', { exact: true }).fill('1250');
  // The product form v2: the count is a row of আরও সেটিংস, opening its own sheet.
  await main(page)
    .getByRole('button', { name: /^Stock(?! unit)/ })
    .click();
  await sheet(page).getByLabel('How many you have', { exact: true }).fill('8');
  await sheet(page).getByRole('button', { name: 'OK' }).click();
  await main(page)
    .getByRole('button', { name: /^Category/ })
    .click();
  await sheet(page).getByRole('checkbox', { name: 'Jackets' }).check();
  await sheet(page).getByRole('button', { name: 'Done' }).click();
  await save(page).click();
  await closeSaved(page);
  await expect(page).toHaveURL(`/${SLUG}/products`);
  expect(writes(log, 'POST').map((call) => call.body)).toEqual([
    {
      name: 'Panjabi',
      basePrice: 1250,
      description: null,
      categoryIds: ['c-jackets'],
      primaryCategoryId: 'c-jackets',
      active: true,
      // Slice 11.7c: the settings the form showed, the shop type's (PST-02).
      stockTracking: 'tracked',
      stockUnit: 'piece',
      lowStockThreshold: 5,
      batchTracked: false,
      serialTracked: false,
      serialFormat: 'any',
      condition: 'new',
      weightKg: null,
      deliveryCharge: null,
      deliveryMode: 'default',
      paymentPolicy: null,
      advanceAmount: null,
      videoId: expect.stringMatching(/^m-up-/),
      // Quick add (§7.4b): the one box is the one variant's opening stock.
      variantAttributes: [],
      variants: [{ optionIds: [], sku: null, barcode: null, openingStock: 8 }],
    },
  ]);
  await expect(main(page).getByRole('link', { name: /Panjabi/ })).toBeVisible();
});

test('picks categories: ticks, the primary, none, and a new one made in a step of the sheet', async ({
  page,
}) => {
  const log = await open(page, 'p-1');
  await main(page)
    .getByRole('button', { name: /Category/ })
    .click();
  await expect(sheet(page).getByText('Primary', { exact: true })).toBeVisible();
  await sheet(page).getByRole('checkbox', { name: 'Jackets' }).check();
  await sheet(page).getByRole('button', { name: 'Make primary' }).click();
  await expectAccessible(page);
  await sheet(page).getByRole('button', { name: 'Done' }).click();
  await expect(main(page).getByRole('button', { name: /Category/ })).toContainText('Jackets +1');

  await main(page)
    .getByRole('button', { name: /Category/ })
    .click();
  await sheet(page).getByRole('button', { name: 'New category' }).click();
  await expect(sheet(page).getByRole('heading', { name: 'New category' })).toBeVisible();
  await sheet(page).getByRole('button', { name: 'Save' }).click();
  await expect(sheet(page).getByText('A name is needed')).toBeVisible();
  await sheet(page).getByLabel('Name', { exact: true }).fill('Shirts');
  // Where it sits is a step of its own, as the Categories page has it (Slice 11.8).
  await sheet(page)
    .getByRole('button', { name: /^Parent/ })
    .click();
  await expect(sheet(page).getByRole('heading', { name: 'Where it sits' })).toBeVisible();
  await sheet(page).getByRole('radio', { name: 'T-shirts' }).click();
  await expectAccessible(page);
  await sheet(page).getByRole('button', { name: 'Done' }).click();
  await expect(sheet(page).getByRole('button', { name: /^Parent/ })).toContainText('T-shirts');
  await sheet(page).getByRole('button', { name: 'Save' }).click();
  await expect(sheet(page).getByRole('checkbox', { name: 'Shirts', exact: true })).toBeChecked();
  expect(log.sent('POST', '/categories')).toEqual({
    name: 'Shirts',
    parentId: 'c-tshirts',
    visible: true,
    behavesLike: null,
    imageId: null,
  });
  await sheet(page).getByRole('button', { name: 'Done' }).click();
  await save(page).click();
  await expect(toast(page)).toBeVisible();
  const sent = writes(log, 'PATCH').at(-1)?.body as { categoryIds: string[] };
  expect(sent).toMatchObject({ primaryCategoryId: 'c-jackets' });
  expect(sent.categoryIds).toHaveLength(3);
  // §7.4c: Save returns to the product's page; Edit opens the editor again.
  await expect(page).toHaveURL(`/${SLUG}/products/p-1`);
  await main(page).getByRole('link', { name: 'Edit' }).click();

  // Uncategorized files it in none.
  await main(page)
    .getByRole('button', { name: /Category/ })
    .click();
  await sheet(page).getByRole('checkbox', { name: 'Uncategorized' }).check();
  await sheet(page).getByRole('button', { name: 'Done' }).click();
  await expect(main(page).getByRole('button', { name: /Category/ })).toContainText('Uncategorized');
});

test('asks before leaving with changes unsaved: Keep editing stays, Leave goes', async ({
  page,
}) => {
  await open(page, 'p-1');
  await main(page).getByLabel('Name', { exact: true }).fill('Cotton tee');
  await page.getByRole('link', { name: 'Home' }).first().click();
  const ask = page.getByRole('dialog', { name: 'Leave without saving?' });
  await expect(ask).toContainText(
    'Your changes to Cotton T-shirt are not saved yet. If you leave now, they are lost.',
  );
  await expectAccessible(page);
  await ask.getByRole('button', { name: 'Keep editing' }).click();
  await expect(ask).toBeHidden();
  await expect(main(page).getByLabel('Name', { exact: true })).toHaveValue('Cotton tee');
  await page.getByRole('link', { name: 'Home' }).first().click();
  await ask.getByRole('button', { name: 'Leave' }).click();
  await expect(page).toHaveURL(`/${SLUG}`);

  // A new product says so in its own words.
  await page.goto(`/${SLUG}/products/new`);
  await main(page).getByLabel('Name', { exact: true }).fill('Kurta');
  await page.getByRole('link', { name: 'Home' }).first().click();
  await expect(page.getByRole('dialog', { name: 'Leave without saving?' })).toContainText(
    'This new product is not saved yet.',
  );
});

test('a refused field is said under it, and Save counts what is left to fix', async ({ page }) => {
  await open(page, 'p-1', { products: { ...drawnProducts(), refuse: { name: 'Taken' } } });
  await main(page).getByLabel('Name', { exact: true }).fill('Taken');
  await save(page).click();
  await expect(main(page).getByText('A product already has that name.')).toBeVisible();
  await expect(save(page)).toHaveText('Fix 1 thing to save');
});

// The owner, 2026-11-26: the link names the product by its ID, so "Change the link" (its slug) is gone from the editor;
// the server keeps the route, and an old slug link still opens.
test('More settings no longer changes the link', async ({ page }) => {
  const log = await open(page, 'p-1');
  await moreSettings(page);
  await expect(main(page).getByRole('button', { name: 'Duplicate' })).toBeVisible();
  await expect(main(page).getByRole('button', { name: 'Change the link' })).toHaveCount(0);
  await expect(main(page).getByText('cotton-t-shirt')).toHaveCount(0);
  expect(log.sent('PUT', '/products/p-1/slug')).toBeUndefined();
});

test('Duplicate opens the copy, and past the plan\u2019s products asks with the products sheet first', async ({
  page,
}) => {
  await open(page, 'p-1');
  await moreSettings(page);
  await main(page).getByRole('button', { name: 'Duplicate' }).click();
  await expect(page).toHaveURL(new RegExp(`/${SLUG}/products/p-new-\\d+/edit$`));
  await expect(toast(page)).toHaveText('Copied · inactive until you turn it on');
  await expect(main(page).getByLabel('Name', { exact: true })).toHaveValue('Cotton T-shirt (copy)');

  // OVER-QUOTA-ORDERS-DESIGN OQ-P3: a copy counts as adding; past the plan it asks, then goes with the yes.
  await page.unrouteAll();
  const log = await open(page, 'p-1', {
    products: { ...manyProducts(6), limit: 6 },
    overQuota: basicMonth({
      product: { products: 6, product: 250, storageMb: 0, storage: 0, limitMb: 50 },
    }),
  });
  await moreSettings(page);
  await main(page).getByRole('button', { name: 'Duplicate' }).click();
  const ask = page.getByRole('dialog', { name: 'Your plan\u2019s 6 products are full.' });
  await expect(ask).toContainText('250 credits');
  await ask.getByRole('button', { name: 'Add the product with 250 credits' }).click();
  await expect(page).toHaveURL(new RegExp(`/${SLUG}/products/p-new-\\d+/edit$`));
  const copies = log.calls.filter((call) => call.path === '/products/p-1/duplicate');
  expect(copies.map((call) => (call.body as { overLimit?: unknown } | null)?.overLimit)).toEqual([
    undefined,
    { credits: 250 },
  ]);
});

test('Archive and Delete for good ask first, then go back to the list with a toast', async ({
  page,
}) => {
  const log = await open(page, 'p-2');
  await moreSettings(page);
  await main(page).getByRole('button', { name: 'Archive' }).click();
  const ask = page.getByRole('dialog', { name: 'Remove this product?' });
  await expect(ask.getByRole('radio', { name: /Archive/ })).toHaveAttribute('aria-checked', 'true');
  await expectAccessible(page);
  await ask.getByRole('button', { name: 'Archive' }).last().click();
  await expect(page).toHaveURL(`/${SLUG}/products`);
  await expect(toast(page)).toHaveText('Denim jacket archived · find it under Archived');
  expect(log.calls.some((call) => call.method === 'DELETE' && call.query === '')).toBe(true);

  await page.goto(`/${SLUG}/products/p-3/edit?full=1`);
  await moreSettings(page);
  await main(page).getByRole('button', { name: 'Delete for good' }).click();
  await page
    .getByRole('dialog', { name: 'Remove this product?' })
    .getByRole('button', { name: 'Delete for good' })
    .last()
    .click();
  await expect(toast(page)).toHaveText('Silk saree deleted');
  expect(log.calls.some((call) => call.method === 'DELETE' && call.query === '?hard=true')).toBe(
    true,
  );
});

test('an archived product shows its own page, with Restore', async ({ page }) => {
  const log = await open(page, 'p-7');
  await expect(main(page).getByText('This product is archived')).toBeVisible();
  await expect(main(page).getByLabel('Name', { exact: true })).toHaveJSProperty('readOnly', true);
  await expect(save(page)).toHaveCount(0);
  await expectAccessible(page);
  await main(page).getByRole('button', { name: 'Restore' }).click();
  await expect(page).toHaveURL(`/${SLUG}/products`);
  await expect(toast(page)).toHaveText('Linen panjabi is back in the list');
  expect(log.calls.some((call) => call.path === '/products/p-7/restore')).toBe(true);
});

// OVER-QUOTA-ORDERS-DESIGN OQ-P11, OQ-P1: an archived product never left the count, so Restore charges nothing and asks
// nothing; and past the plan's products a new product's form opens all the same (its Save asks, over-quota.spec).
test('at the limit, Restore goes through and a new product opens its form', async ({ page }) => {
  const products = drawnProducts();
  const log = await open(page, 'p-7', { products: { ...products, limit: 6 } });
  await main(page).getByRole('button', { name: 'Restore' }).click();
  await expect(page).toHaveURL(`/${SLUG}/products`);
  await expect(toast(page)).toHaveText('Linen panjabi is back in the list');
  expect(log.calls.some((call) => call.path === '/products/p-7/restore')).toBe(true);

  await page.goto(`/${SLUG}/products/new`);
  await expect(page).toHaveURL(`/${SLUG}/products/new`);
  await expect(main(page).getByLabel('Name', { exact: true })).toBeVisible();
  await expect(main(page).getByRole('alert')).toHaveCount(0);
});

test('a product that is not there says so', async ({ page }) => {
  await mockApi(page, { language: 'en' });
  await page.goto(`/${SLUG}/products/p-gone`);
  await expect(
    page.getByText('This product was not found; it may have been deleted.'),
  ).toBeVisible();
});

test('someone who may only read products sees the fields and no Save', async ({ page }) => {
  await open(page, 'p-1', { isOwner: false, permissions: ['products:read'] });
  await expect(main(page).getByLabel('Name', { exact: true })).toHaveJSProperty('readOnly', true);
  await expect(save(page)).toHaveCount(0);
  await moreSettings(page);
  await expect(main(page).getByRole('button', { name: 'Duplicate' })).toHaveCount(0);
});
