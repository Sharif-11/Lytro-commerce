import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { DAY_ONE, mockApi, SLUG, type ApiLog, type ShopState } from './support/mock-api';
import { openQuickMore } from './support/quick-add';

// The owner, 2026-11-25: a product's landing link names it by its ID (the mock's new ones are p-new-<n>), never its slug.
const LINK_SHOWN = /^megh\.lytro\.app\/l\/p-new-\d+$/;
const LINK = /^https:\/\/megh\.lytro\.app\/l\/p-new-\d+$/;
const ENCODED_LINK = 'https%3A%2F%2Fmegh\\.lytro\\.app%2Fl%2Fp-new-\\d+';
// VISIT-COUNTER-PLAN §5: what a share button sends and a copy takes carry Lytro's tag; the link shown stays as drawn.
const TAGGED_LINK = (tag: string): RegExp =>
  new RegExp(`^https://megh\\.lytro\\.app/l/p-new-\\d+\\?s=${tag}$`);
const ENCODED_TAGGED = (tag: string): string => `${ENCODED_LINK}%3Fs%3D${tag}`;

// TENANT-DASHBOARD-DESIGN §7.4b (the sketch's `pq-*`, approved by the owner 2026-11-25) and §7.50 (`oe-*`, the owner
// 2026-11-30): a new product's quick add -- photos as designs with each photo's menu, name and price, sizes from a
// sheet, the category in the card after the sizes (the owner, 2026-11-27), আরও সেটিংস under the card with the stock
// count in it, optional (empty counts no stock), one box shared by default with the split a tap away, the fee on top,
// the combo one link away, and after the first save the landing link to copy, share or open, with the shop's own under
// it (`pq-saved`). A brand-new shop lands here from onboarding with its link in bold (`oe-first`). Each test runs on a
// phone and on a desktop.

/** Browser features the page may lack: the clipboard as the page gets it, and the phone's share sheet or none. */
async function open(
  page: Page,
  path = '/products/new',
  state: ShopState = {},
  share: 'none' | 'native' = 'none',
): Promise<ApiLog> {
  const log = await mockApi(page, { language: 'en', ...state });
  await page.addInitScript((withShare) => {
    const copied: string[] = [];
    const shared: unknown[] = [];
    Object.assign(window, { copied, shared });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: (text: string) => {
          copied.push(text);
          return Promise.resolve();
        },
      },
    });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: withShare
        ? (data: unknown) => {
            shared.push(data);
            return Promise.resolve();
          }
        : undefined,
    });
  }, share === 'native');
  await page.goto(`/${SLUG}${path}`);
  await expect(page.getByRole('main').getByRole('heading').first()).toBeAttached();
  return log;
}

const main = (page: Page) => page.getByRole('main');
const save = (page: Page) =>
  main(page)
    .getByRole('button', { name: /^(Save|Fix \d+ things? to save)$/ })
    .first();
const stockBox = (page: Page) => main(page).getByLabel('How many you have', { exact: true });
/** The count, in আরও সেটিংস › স্টক (§7.50), opened first if it is folded. */
async function fillStock(page: Page, value: string): Promise<void> {
  if ((await stockBox(page).count()) === 0) await openQuickMore(page);
  await stockBox(page).fill(value);
}
const savedSheet = (page: Page) => page.getByRole('dialog', { name: /Product saved/ });
const payg = (balance: string, extra: ShopState = {}): ShopState => ({
  state: 'pay_as_you_go',
  money: { balance },
  ...extra,
});

/** A file the browser sends. */
const file = (name: string) => ({ name, mimeType: 'image/png', buffer: Buffer.alloc(2048, 1) });

async function addPhotos(page: Page, count: number): Promise<void> {
  await main(page)
    .locator('input[type=file][accept^="image"]')
    .first()
    .setInputFiles(Array.from({ length: count }, (_, at) => file(`photo-${String(at + 1)}.png`)));
  await expect(
    main(page).getByRole('button', { name: `Photo ${String(count)}`, exact: true }),
  ).toBeVisible();
}

async function named(page: Page, name = 'Panjabi', price = '1250'): Promise<void> {
  await main(page).getByLabel('Name', { exact: true }).fill(name);
  await main(page).getByLabel('Price', { exact: true }).fill(price);
}

function created(log: ApiLog): Record<string, unknown>[] {
  return log.calls
    .filter((call) => call.method === 'POST' && call.path === '/products')
    .map((call) => call.body as Record<string, unknown>);
}

async function pickSizes(page: Page, sizes: string[], typed?: string): Promise<void> {
  await main(page).getByRole('button', { name: 'Add sizes' }).click();
  const sheet = page.getByRole('dialog', { name: 'Add sizes' });
  for (const size of sizes) await sheet.getByRole('button', { name: size, exact: true }).click();
  if (typed) {
    await sheet.getByLabel('Another size').fill(typed);
    await sheet.getByRole('button', { name: 'Add', exact: true }).click();
  }
  const count = sizes.length + (typed ? 1 : 0);
  await sheet
    .getByRole('button', { name: `Add ${String(count)} size${count === 1 ? '' : 's'}` })
    .click();
  await expect(sheet).toBeHidden();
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

/** Nothing wider than the screen: no sideways scroll at a phone's width. */
async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const [scroll, client] = await page.evaluate(() => [
    document.documentElement.scrollWidth,
    document.documentElement.clientWidth,
  ]);
  expect(scroll).toBeLessThanOrEqual(client);
}

test('pq-empty: photos, name, price and sizes on one card, the stock in more settings, closed; the combo a link', async ({
  page,
}) => {
  await open(page);
  await expect(main(page).getByText('Photos · Video')).toBeVisible();
  await expect(main(page).getByRole('button', { name: 'Add photo' })).toBeVisible();
  await expect(main(page).getByLabel('Name', { exact: true })).toBeVisible();
  await expect(main(page).getByLabel('Price', { exact: true })).toBeVisible();
  // §7.50: the count left the card for আরও সেটিংস › স্টক.
  await expect(stockBox(page)).toHaveCount(0);
  await expect(main(page).getByRole('button', { name: 'Add sizes' })).toBeVisible();
  await expect(main(page).getByLabel('Description (optional)')).toBeVisible();
  // Gone from a new product's first screen: the kind question, the shop type's table and the old price.
  await expect(main(page).getByRole('radio', { name: 'Combo pack' })).toHaveCount(0);
  await expect(main(page).getByText('What this shop type sets')).toHaveCount(0);
  await expect(main(page).getByLabel(/old price/i)).toHaveCount(0);
  await expect(main(page).getByRole('button', { name: /^More settings/ })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  await expect(main(page).getByRole('button', { name: 'Making a combo pack?' })).toBeVisible();
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
});

test('oe-more: the stock is optional; left empty, the product is saved counting no stock, with no warning', async ({
  page,
}) => {
  const log = await open(page);
  await named(page);
  await openQuickMore(page);
  await expect(main(page).getByRole('heading', { name: 'Stock (optional)' })).toBeVisible();
  await expect(stockBox(page)).toHaveAttribute('placeholder', 'Empty: no limit');
  // Batch 4 (the owner, 2026-12-02: "no need"): no hint under the count; left empty, it stays untracked.
  await expect(main(page)).not.toContainText('Left empty, the product never shows out of stock');
  // অর্ডার পেলে বানাই left the form (the owner, 2026-11-30: the UI only).
  await expect(main(page).getByRole('switch', { name: /Made to order/ })).toHaveCount(0);
  await expectAccessible(page);
  await save(page).click();
  await expect(savedSheet(page)).toBeVisible();
  const [body] = created(log);
  expect(body).toMatchObject({ name: 'Panjabi', stockTracking: 'not_tracked' });
  expect(body).not.toHaveProperty('sharedOpeningStock');
  expect(body).not.toHaveProperty('openingStock');
});

test('oe-more: a number starts the count, from that number', async ({ page }) => {
  const log = await open(page);
  await named(page);
  await fillStock(page, '8');
  await save(page).click();
  await expect(savedSheet(page)).toBeVisible();
  const [body] = created(log);
  expect(body).toMatchObject({ stockTracking: 'tracked' });
  expect((body?.variants as Record<string, unknown>[])[0]).toMatchObject({ openingStock: 8 });
});

test('sizes from the sheet share one stock box, a pack of one each (INV-24)', async ({ page }) => {
  const log = await open(page);
  await named(page, 'Cotton polo', '650');
  await pickSizes(page, ['S', 'M', 'L'], '3XL');
  for (const size of ['S', 'M', 'L', '3XL']) {
    await expect(main(page).getByRole('button', { name: `Remove ${size}` })).toBeVisible();
  }
  await openQuickMore(page);
  await expect(main(page)).toContainText('All sizes together');
  await expect(main(page).getByRole('button', { name: 'Add sizes' })).toHaveCount(0);
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);

  // 3XL was new to the shop: the size attribute gains it.
  const batch = log.calls.filter(
    (call) => call.method === 'POST' && call.path === '/attributes/a-1/options/batch',
  );
  expect(batch).toHaveLength(1);

  await main(page).getByRole('button', { name: 'Remove 3XL' }).click();
  await fillStock(page, '30');
  await save(page).click();
  await expect(savedSheet(page)).toBeVisible();
  const [body] = created(log);
  expect(body).toMatchObject({ sharedStock: true, sharedOpeningStock: 30 });
  const variants = body?.variants as Record<string, unknown>[];
  expect(variants).toHaveLength(3);
  expect(new Set(variants.map((row) => Number(row.packAmount)))).toEqual(new Set([1]));
});

test('the split by size and design: a grid, Same for all, the empty rows named, each box its own stock', async ({
  page,
}) => {
  const log = await open(page);
  await addPhotos(page, 2);
  await named(page, 'Three-piece', '2400');
  await pickSizes(page, ['M', 'L']);
  await openQuickMore(page);
  await expect(main(page)).toContainText('All designs and sizes together');
  await main(page).getByRole('button', { name: 'Give each design and size its own stock' }).click();
  const grid = main(page).getByRole('table');
  await expect(grid.getByRole('columnheader', { name: 'M' })).toBeVisible();
  await expect(grid.getByRole('rowheader', { name: 'Design 2' })).toBeVisible();
  await grid.getByLabel('Design 1 · M').fill('4');
  await save(page).click();
  await expect(main(page)).toContainText(
    'Design 2 is empty. Write a number, or 0 if there are none.',
  );
  expect(created(log)).toHaveLength(0);

  await main(page).getByLabel('Same for all').fill('3');
  await main(page).getByRole('button', { name: 'Fill' }).click();
  await expect(main(page)).toContainText('12 pcs in all');
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
  await save(page).click();
  await expect(savedSheet(page)).toBeVisible();
  const [body] = created(log);
  expect(body?.sharedStock).not.toBe(true);
  const variants = body?.variants as Record<string, unknown>[];
  expect(variants.map((row) => Number(row.openingStock))).toEqual([3, 3, 3, 3]);
});

test('photos as designs: a row for each in the stock once split, and the menu makes one another photo of a design', async ({
  page,
}) => {
  await open(page);
  await addPhotos(page, 3);
  await expect(main(page)).toContainText('3 designs');
  await openQuickMore(page);
  await expect(main(page)).toContainText('All designs together');
  await main(page).getByRole('button', { name: 'Give each design its own stock' }).click();
  const grid = main(page).getByRole('table');
  await expect(grid.getByLabel('Design 1', { exact: true })).toBeVisible();
  await expect(grid.getByLabel('Design 3', { exact: true })).toBeVisible();
  await expect(main(page)).toContainText('Leave every box empty and the stock is not counted.');

  await main(page).getByRole('button', { name: 'Photo 2: what it is' }).click();
  const menu = page.getByRole('dialog', { name: 'This photo' });
  await expect(menu.getByRole('radio', { name: /^Its own design/ })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await expectAccessible(page);
  await menu.getByRole('radio', { name: /^Same design, another angle/ }).click();
  await menu.getByRole('button', { name: 'Design 1', exact: true }).click();
  await menu.getByRole('button', { name: 'OK' }).click();
  await expect(menu).toBeHidden();
  await expect(main(page)).toContainText('Photo of Design 1');
  await expect(main(page)).toContainText('2 designs');
  await expect(grid.getByRole('textbox')).toHaveCount(2);

  await main(page).getByRole('button', { name: 'Back to one stock' }).click();
  await expect(stockBox(page)).toBeVisible();
});

test('the card: the category after the sizes and before the description, picked from its sheet', async ({
  page,
}) => {
  await open(page);
  // In the card itself, with আরও সেটিংস still folded (the owner, 2026-11-27: "include the category selection in quick add").
  const category = main(page).getByRole('button', { name: /^Category \(optional\)/ });
  await expect(category).toBeVisible();
  const sizes = await main(page).getByRole('button', { name: 'Add sizes' }).boundingBox();
  const picker = await category.boundingBox();
  const description = await main(page).getByLabel('Description (optional)').boundingBox();
  if (!sizes || !picker || !description) throw new Error('the card is missing a part');
  expect(sizes.y).toBeLessThan(picker.y);
  expect(picker.y).toBeLessThan(description.y);

  await category.click();
  const sheet = page.getByRole('dialog', { name: 'Pick categories' });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'New category' })).toBeVisible();
  await expectAccessible(page);
});

test('more settings: the groups, the colour link with one photo only, options in their own sheet, Full editor', async ({
  page,
}) => {
  await open(page);
  await openQuickMore(page);
  for (const group of ['Stock (optional)', 'Delivery', 'Payment', 'Prices and options', 'Other']) {
    await expect(main(page).getByRole('heading', { name: group, exact: true })).toBeVisible();
  }
  await expect(main(page).getByRole('switch', { name: /Made to order/ })).toHaveCount(0);
  // The category left আরও সেটিংস for the card (the owner, 2026-11-27): no group of its own here, one picker on the page.
  await expect(main(page).getByText('Category', { exact: true })).toHaveCount(0);
  await expect(main(page).getByRole('button', { name: /^Category \(optional\)/ })).toHaveCount(1);
  await expect(main(page).getByRole('button', { name: /^Size chart/ })).toBeVisible();
  await expect(
    main(page).getByRole('button', { name: 'Several colours in one photo? Add colours' }),
  ).toBeVisible();
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);

  // The size chart is a picture: no table to fill in (the server keeps the table form).
  await main(page)
    .getByRole('button', { name: /^Size chart/ })
    .click();
  const chart = page.getByRole('dialog', { name: /Size chart/ });
  await expect(chart.getByRole('radio', { name: 'Table' })).toHaveCount(0);
  await expect(chart.getByRole('button', { name: 'Table' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(chart).toBeHidden();

  await addPhotos(page, 2);
  await expect(
    main(page).getByRole('button', { name: 'Several colours in one photo? Add colours' }),
  ).toHaveCount(0);

  await named(page);
  await stockBox(page).fill('7');
  await main(page)
    .getByRole('button', { name: 'A different price or SKU per design or size' })
    .click();
  // The variant table in its own sheet (§7.50a), the short form still under it.
  const prices = page.getByRole('dialog', { name: 'Prices and options' });
  await expect(prices).toBeVisible();
  await prices.getByRole('button', { name: 'OK' }).click();
  await expect(prices).toBeHidden();
  await expect(main(page).getByRole('radio', { name: 'Combo pack' })).toHaveCount(0);
  // Decision D: the quiet Full editor at the foot opens today's long form, with what was typed.
  await main(page).getByRole('button', { name: 'Full editor' }).click();
  await expect(main(page).getByRole('radio', { name: 'Combo pack' })).toBeVisible();
  await expect(main(page).getByLabel('Name', { exact: true })).toHaveValue('Panjabi');
});

test('the fee on top: what Save takes and the balance; short, it says so with Top up', async ({
  page,
}) => {
  await open(page, '/products/new', payg('500.00'));
  await expect(main(page)).toContainText(
    'Saving it takes ৳10 from the balance. The balance holds ৳500.',
  );
  await expectAccessible(page);

  await open(page, '/products/new', payg('0.50'));
  await expect(main(page)).toContainText('A new product costs ৳10.');
  await expect(main(page)).toContainText('The balance holds ৳0.50');
  await main(page).getByRole('button', { name: 'Top up' }).first().click();
  await expect(page).toHaveURL(new RegExp(`/${SLUG}/balance\\?topup=1`));
});

test('pq-saved: the first save shows the landing link to copy and open, the share links, then another product', async ({
  page,
}) => {
  await open(page);
  await named(page);
  await save(page).click();
  const saved = savedSheet(page);
  await expect(saved).toBeVisible();
  await expect(saved).toContainText('Panjabi');
  await expect(saved).toContainText('৳1,250');
  await expect(saved.getByText(LINK_SHOWN)).toBeVisible();
  await expect(saved.getByRole('link', { name: 'See the page' })).toHaveAttribute('href', LINK);
  await expect(saved.getByRole('link', { name: 'See the page' })).toHaveAttribute(
    'target',
    '_blank',
  );
  // No share sheet in this browser: WhatsApp, Facebook and Messenger instead (the first two before the shop link's).
  await expect(saved.getByRole('link', { name: 'WhatsApp' }).first()).toHaveAttribute(
    'href',
    new RegExp(`^https://wa\\.me/\\?text=${ENCODED_TAGGED('wa')}$`),
  );
  await expect(saved.getByRole('link', { name: 'Facebook' }).first()).toHaveAttribute(
    'href',
    new RegExp(`^https://www\\.facebook\\.com/sharer/sharer\\.php\\?u=${ENCODED_TAGGED('fb')}$`),
  );
  await expect(saved.getByRole('link', { name: 'Messenger' })).toBeVisible();
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);

  await saved.getByRole('button', { name: 'Copy link' }).click();
  await expect(saved.getByRole('button', { name: 'Copied' })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Link copied' })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { copied: string[] }).copied)).toEqual([
    expect.stringMatching(TAGGED_LINK('copy')),
  ]);
  await expect(saved.getByRole('button', { name: 'Copy link' })).toBeVisible({ timeout: 3000 });

  await saved.getByRole('button', { name: 'Add another product' }).click();
  await expect(saved).toBeHidden();
  await expect(page).toHaveURL(`/${SLUG}/products/new`);
  await expect(main(page).getByLabel('Name', { exact: true })).toHaveValue('');
  await openQuickMore(page);
  await expect(stockBox(page)).toHaveValue('');
});

test('pq-saved: the phone share sheet when there is one, and Go to the product', async ({
  page,
}) => {
  await open(page, '/products/new', {}, 'native');
  await named(page);
  await save(page).click();
  const saved = savedSheet(page);
  await saved.getByRole('button', { name: 'Share' }).click();
  expect(await page.evaluate(() => (window as unknown as { shared: unknown[] }).shared)).toEqual([
    { title: 'Panjabi', url: expect.stringMatching(TAGGED_LINK('copy')) },
  ]);
  // The fallbacks are for a browser with no share sheet; the shop link keeps its own Facebook and WhatsApp.
  await expect(saved.getByRole('link', { name: 'Messenger' })).toHaveCount(0);
  await expect(saved.getByRole('link', { name: 'WhatsApp' })).toHaveCount(1);
  await saved.getByRole('button', { name: 'Go to the product' }).click();
  await expect(page).toHaveURL(new RegExp(`/${SLUG}/products/p-new-[0-9]+$`));
});

test('pq-saved-paused: a storefront waiting for its top-up still gets the link, with when it opens', async ({
  page,
}) => {
  await open(page, '/products/new', payg('500.00', { fairUse: { paused: true } }));
  await named(page);
  await save(page).click();
  const saved = savedSheet(page);
  await expect(saved.getByText(LINK_SHOWN)).toBeVisible();
  await expect(saved).toContainText('The link opens once a ৳10 top-up opens the shop.');
  await expect(saved.getByRole('link', { name: 'Top up' })).toHaveAttribute(
    'href',
    /\/balance\?topup=1&amount=10$/,
  );
  await expectAccessible(page);
});

test('editing a saved product shows no share sheet', async ({ page }) => {
  await open(page, '/products/p-1/edit');
  await main(page).getByLabel('Price', { exact: true }).fill('470');
  await save(page).click();
  await expect(page.getByRole('status').filter({ hasText: /./ })).toHaveText(
    'Saved. Cotton T-shirt is on the storefront.',
  );
  await expect(savedSheet(page)).toHaveCount(0);
});

test('oe-first: a brand-new shop lands here with its link in bold, Copy and See your shop, once', async ({
  page,
}) => {
  const log = await open(page, '/products/new?first=1', DAY_ONE);
  const card = main(page).getByText('Your shop', { exact: true });
  await expect(card).toBeVisible();
  await expect(main(page).getByText('megh.lytro.app', { exact: true })).toBeVisible();
  await expect(main(page).getByRole('link', { name: 'See your shop' })).toHaveAttribute(
    'href',
    'https://megh.lytro.app',
  );
  // Right after the title, above the card's photos.
  const cardTop = (await card.boundingBox())?.y ?? Infinity;
  const photosTop = (await main(page).getByText('Photos · Video').boundingBox())?.y ?? -Infinity;
  expect(cardTop).toBeLessThan(photosTop);
  // No welcome line any more, and no Later.
  await expect(main(page).getByText('Your shop is ready!', { exact: false })).toHaveCount(0);
  await expect(main(page).getByRole('button', { name: 'Later' })).toHaveCount(0);
  // The address drops ?first=1, so Back or a reload doesn't bring it again.
  await expect(page).toHaveURL(`/${SLUG}/products/new`);
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);

  await main(page).getByRole('button', { name: 'Copy', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Copied' })).toBeVisible();
  // VISIT-COUNTER-PLAN §5: the copy carries Lytro's copy tag; the address shown stays as drawn.
  expect(await page.evaluate(() => (window as unknown as { copied: string[] }).copied)).toEqual([
    'https://megh.lytro.app/?s=copy',
  ]);
  await expect
    .poll(
      () =>
        log.calls.filter((call) => call.method === 'POST' && call.path === '/home/link-shared')
          .length,
    )
    .toBe(1);

  await page.goto(`/${SLUG}/products/new`);
  await expect(main(page).getByLabel('Name', { exact: true })).toBeVisible();
  await expect(card).toHaveCount(0);
});

test("pq-saved: the shop's link under the product's, each copied or shared ticking the checklist's link step", async ({
  page,
}) => {
  const log = await open(page, '/products/new', DAY_ONE);
  const marked = () =>
    log.calls.filter((call) => call.method === 'POST' && call.path === '/home/link-shared').length;
  await named(page);
  await save(page).click();
  const saved = savedSheet(page);
  await expect(saved.getByText(LINK_SHOWN)).toBeVisible();
  const shop = saved.getByRole('region', { name: 'Your shop link' });
  await expect(shop.getByText('megh.lytro.app', { exact: true })).toBeVisible();
  await expect(shop.getByRole('link', { name: 'WhatsApp' })).toHaveAttribute(
    'href',
    `https://wa.me/?text=${encodeURIComponent('https://megh.lytro.app/?s=wa')}`,
  );
  await expect(shop.getByRole('link', { name: 'Facebook' })).toBeVisible();
  expect(marked()).toBe(0);

  await saved.getByRole('button', { name: 'Copy link' }).click();
  await expect.poll(marked).toBe(1);
  await shop.getByRole('button', { name: 'Copy' }).click();
  await expect(shop.getByRole('button', { name: 'Copied' })).toBeVisible();
  await expect.poll(marked).toBe(2);
  expect(await page.evaluate(() => (window as unknown as { copied: string[] }).copied)).toEqual([
    expect.stringMatching(TAGGED_LINK('copy')),
    'https://megh.lytro.app/?s=copy',
  ]);
});
