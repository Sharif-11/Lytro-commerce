import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, SLUG, type ApiLog, type ShopState } from './support/mock-api';
import { drawnProducts, type ProductFixture } from './support/products';
import { openQuickMore } from './support/quick-add';

// The product form v2 (the owner 2026-12-14, decision 12: "edit = the same form, filled"), after TENANT-DASHBOARD-DESIGN
// §7.50a (`oe-edit`): editing a saved product opens the card filled -- its options as chips, the price the default
// one, each item's own price on its page -- with আরও সেটিংস beside it as rows, each opening its own sheet, never the
// long editor unless পুরো এডিটর is pressed; the stock is a row there, and a product made to order by the old switch gets
// its line with বন্ধ করুন (decision C). Each test runs on a phone and on a desktop.

async function open(page: Page, path: string, state: ShopState = {}): Promise<ApiLog> {
  const log = await mockApi(page, { language: 'en', ...state });
  await page.goto(`/${SLUG}${path}`);
  await expect(page.getByRole('main').getByRole('heading').first()).toBeAttached();
  return log;
}

const main = (page: Page) => page.getByRole('main');
const save = (page: Page) =>
  main(page)
    .getByRole('button', { name: /^(Save|Fix \d+ things? to save)$/ })
    .first();

function sent(log: ApiLog, method: string, path: string): Record<string, unknown>[] {
  return log.calls
    .filter((call) => call.method === method && call.path === path)
    .map((call) => call.body as Record<string, unknown>);
}

/** The drawn shop with these products beside its own. */
function withProducts(...extra: ProductFixture[]): ShopState {
  const drawn = drawnProducts();
  return { products: { ...drawn, products: [...drawn.products, ...extra] } };
}

/** A product counting no stock: made to order by the old switch, or saved without a count since (decision C). */
const unCounted = (id: string, createdAt: string): ProductFixture => ({
  id,
  name: ['মধুর কেক', 'Honey cake'],
  basePrice: '600.00',
  active: true,
  stockState: 'in',
  primaryCategoryId: null,
  variantCount: 1,
  stockTracking: 'not_tracked',
  createdAt,
});

/** A product whose one option is a colour: no size on the card (decision B). */
const colourOnly: ProductFixture = {
  id: 'p-colours',
  name: ['রঙিন ব্যাগ', 'Colour bag'],
  basePrice: '900.00',
  active: true,
  stockState: 'in',
  primaryCategoryId: null,
  variantCount: 2,
  matrix: {
    splits: [{ attributeId: 'a-2', optionIds: ['o-2-Black', 'o-2-Blue'] }],
    rows: [
      { id: 'pc-v1', optionIds: ['o-2-Black'], price: null, sku: null, onHand: 3 },
      { id: 'pc-v2', optionIds: ['o-2-Blue'], price: null, sku: null, onHand: 4 },
    ],
  },
};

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

test('oe-edit: edit is the same form, filled (decision 12): sizes and colours as chips, each item’s price on its page', async ({
  page,
}) => {
  await open(page, '/products/p-1/edit');
  await expect(page.getByRole('heading', { name: 'Edit product' })).toBeVisible();
  await expect(main(page).getByLabel('Name', { exact: true })).toHaveValue('Cotton T-shirt');
  await expect(main(page).getByLabel('Price', { exact: true })).toHaveValue('450');
  await expect(main(page).getByLabel('Price', { exact: true })).toHaveAccessibleDescription(
    'For all; different ones below',
  );
  // The product form v2: every option on the card, the colour too.
  await expect(main(page).getByRole('button', { name: 'Remove S' })).toBeVisible();
  await expect(main(page).getByRole('button', { name: 'Remove Black' })).toBeVisible();
  const items = main(page).getByRole('button', { name: /^Each item’s price and stock/ });
  await expect(items).toContainText('5 sizes × 2 colours = 10 · 4 priced differently');
  // No combo card, no stock box, no long editor's cards.
  await expect(main(page).getByRole('button', { name: 'Making a combo pack?' })).toHaveCount(0);
  await expect(main(page).getByLabel('How many you have')).toHaveCount(0);
  await expect(main(page).getByRole('radio', { name: 'Combo pack' })).toHaveCount(0);
  await expect(main(page).getByRole('button', { name: /^Offers/ })).toContainText('None');
  // অর্ডার পেলে বানাই left the form, add and edit (UI only).
  await expect(main(page).getByRole('switch', { name: /Made to order/ })).toHaveCount(0);
  await expect(main(page).getByRole('button', { name: 'Full editor' })).toBeVisible();
  await expectAccessible(page);

  await items.click();
  await expect(main(page).getByLabel('Price of S · Black')).toHaveValue('450');
  await expect(main(page).getByLabel('Price of XL · Black')).toHaveValue('490');
  await expectAccessible(page);
});

test("decided A: the card's price changes the default only, with no question and no variant sent", async ({
  page,
}) => {
  const log = await open(page, '/products/p-1/edit');
  await main(page).getByLabel('Price', { exact: true }).fill('470');
  await save(page).click();
  await expect(page).toHaveURL(`/${SLUG}/products/p-1`);
  expect(sent(log, 'PATCH', '/products/p-1')).toEqual([{ basePrice: 470 }]);
  expect(sent(log, 'PUT', '/products/p-1/variants')).toHaveLength(0);
});

test('a product whose one option is a colour shows its colours on the card, sizes a tap away', async ({
  page,
}) => {
  await open(page, '/products/p-colours/edit', withProducts(colourOnly));
  await expect(main(page).getByLabel('Name', { exact: true })).toHaveValue('Colour bag');
  await expect(main(page).getByRole('button', { name: 'Remove Black' })).toBeVisible();
  await expect(main(page).getByRole('button', { name: 'Size', exact: true })).toBeVisible();
  await expect(
    main(page).getByRole('button', { name: /^Each item’s price and stock/ }),
  ).toContainText('2 colours = 2 · all one price');
});

test('each item’s own price is saved with the variants; the rows open their own sheets, never the long editor', async ({
  page,
}) => {
  const log = await open(page, '/products/p-1/edit');
  await main(page)
    .getByRole('button', { name: /^Offers/ })
    .click();
  const offers = page.getByRole('dialog', { name: 'Offers' });
  await expect(offers).toContainText('No offer holds this product yet.');
  await expect(offers.getByRole('link', { name: 'New offer' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(offers).toBeHidden();
  await main(page)
    .getByRole('button', { name: /^Add-ons/ })
    .click();
  await expect(main(page)).toContainText('Add-ons — the shopper may take them too');
  await main(page)
    .getByRole('button', { name: /^Each item’s price and stock/ })
    .click();
  await main(page).getByLabel('Price of S · Black').fill('470');
  await main(page).getByRole('button', { name: 'OK' }).first().click();
  // Still the short form underneath.
  await expect(main(page).getByRole('radio', { name: 'Made to order (no stock)' })).toHaveCount(0);
  await save(page).click();
  await expect(page).toHaveURL(`/${SLUG}/products/p-1`);
  const [variants] = sent(log, 'PUT', '/products/p-1/variants');
  const rows = variants?.variants as { optionIds: string[]; price: number | null }[];
  expect(rows.filter((row) => row.price === 470)).toHaveLength(1);
  expect(rows.filter((row) => row.price === 490)).toHaveLength(4);
});

test('decided D: Full editor opens the long editor with what was typed, at the foot of More settings', async ({
  page,
}) => {
  await open(page, '/products/p-1/edit');
  await main(page).getByLabel('Name', { exact: true }).fill('Cotton T-shirt, round neck');
  await main(page).getByRole('button', { name: 'Full editor' }).click();
  // Today's long editor: its stock card, with made to order still in it.
  const madeToOrder = main(page).getByRole('radio', { name: 'Made to order (no stock)' });
  await expect(madeToOrder).toBeVisible();
  await expect(main(page).getByLabel('Name', { exact: true })).toHaveValue(
    'Cotton T-shirt, round neck',
  );
  // The address opens it too.
  await page.goto(`/${SLUG}/products/p-1/edit?full=1`);
  await expect(madeToOrder).toBeVisible();
});

test('decided C: made to order by the old switch shows its line; Turn off counts the stock, the count added after', async ({
  page,
}) => {
  const log = await open(
    page,
    '/products/p-made/edit',
    withProducts(unCounted('p-made', '2026-11-20T10:00:00.000Z')),
  );
  await expect(main(page).getByRole('button', { name: /^Stock Not set/ })).toBeVisible();
  await main(page)
    .getByRole('button', { name: /^Stock(?! unit)/ })
    .click();
  const stock = page.getByRole('dialog', { name: 'Stock' });
  await expect(stock).toContainText('This product is made when ordered');
  await expect(stock.getByLabel('How many you have')).toHaveCount(0);
  await expectAccessible(page);

  await stock.getByRole('button', { name: 'Turn off' }).click();
  await expect(stock).not.toContainText('This product is made when ordered');
  await stock.getByLabel('How many you have').fill('12');
  await stock.getByRole('button', { name: 'OK' }).click();
  await save(page).click();
  await expect(page).toHaveURL(`/${SLUG}/products/p-made`);
  expect(sent(log, 'PATCH', '/products/p-made')).toEqual([
    expect.objectContaining({ stockTracking: 'tracked' }),
  ]);
  const added = sent(log, 'POST', '/products/p-made/stock-additions');
  expect(added).toHaveLength(1);
  expect(added[0]?.additions).toEqual([expect.objectContaining({ quantity: 12 })]);
});

test('no count since the switch left: no line, the empty box; left empty, nothing of stock is sent', async ({
  page,
}) => {
  const log = await open(
    page,
    '/products/p-free/edit',
    withProducts(unCounted('p-free', '2026-12-05T10:00:00.000Z')),
  );
  await main(page)
    .getByRole('button', { name: /^Stock(?! unit)/ })
    .click();
  const stock = page.getByRole('dialog', { name: 'Stock' });
  await expect(stock).not.toContainText('This product is made when ordered');
  await expect(stock.getByLabel('How many you have')).toHaveValue('');
  // Batch 4: the box carries no note about what an empty count does.
  await expect(stock).not.toContainText('A number starts the count.');
  await page.keyboard.press('Escape');
  await main(page).getByLabel('Name', { exact: true }).fill('Honey cake, small');
  await save(page).click();
  await expect(page).toHaveURL(`/${SLUG}/products/p-free`);
  expect(sent(log, 'PATCH', '/products/p-free')).toEqual([{ name: 'Honey cake, small' }]);
  expect(sent(log, 'POST', '/products/p-free/stock-additions')).toHaveLength(0);
});

/** CMB-08: a plain product, and a combo with it as its one part (its one variant is `p-solo-v1`). */
const solo: ProductFixture = {
  id: 'p-solo',
  name: ['সুতি পাঞ্জাবি', 'Cotton panjabi'],
  basePrice: '1800.00',
  active: true,
  stockState: 'in',
  primaryCategoryId: null,
  variantCount: 1,
  stockTracking: 'not_tracked',
};
const pack: ProductFixture = {
  id: 'p-pack',
  name: ['ঈদ গিফট সেট', 'Eid gift set'],
  basePrice: '2400.00',
  active: true,
  stockState: 'in',
  primaryCategoryId: null,
  variantCount: 1,
  kind: 'combo',
  stockTracking: 'not_tracked',
  parts: [{ quantity: '1.000', variantIds: ['p-solo-v1'] }],
};

// TENANT-DASHBOARD-DESIGN §7.50a (PNG 16's কম্বো): the combos the product is in, counted, each opening its own page.
test('In combos: the combos a product is in, counted in More settings, each opening its page', async ({
  page,
}) => {
  await open(page, '/products/p-solo/edit', withProducts(solo, pack));
  await openQuickMore(page);
  const row = main(page).getByRole('button', { name: /^In combos/ });
  await expect(row).toContainText('1');
  await row.click();
  const sheet = page.getByRole('dialog', { name: 'In combos' });
  await expect(sheet.getByRole('link', { name: 'Eid gift set' })).toHaveAttribute(
    'href',
    `/${SLUG}/products/p-pack`,
  );
});

test('In combos: a product in no combo has no such row', async ({ page }) => {
  await open(page, '/products/p-pack/edit', withProducts(solo, pack));
  await openQuickMore(page);
  await expect(main(page).getByRole('button', { name: /^In combos/ })).toHaveCount(0);
});
