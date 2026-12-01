import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { comboPicker, eidCombo } from './support/combos';
import { burka, withBurka } from './support/designs';
import { mockApi, SLUG, type ApiLog, type ShopState } from './support/mock-api';
import { productOrders } from './support/orders';
import { drawnProducts, type ProductFixture } from './support/products';
import { expiringShop } from './support/stock';
import { DESIGN_ATTRIBUTE_ID } from './support/variants';

// TENANT-DASHBOARD-DESIGN §7.4c (the owner, 2026-11-25; the sketch's `pl-share-*` and `pd-*`): a product row opens the
// product's page and its share icon the share sheet -- the link with Copy, Share and See, a design's link, the shop's
// link, and a shop not open yet told when it opens; the page with its photos, stock (or each design's by size), recent
// orders, link, last 30 days, and Edit, Share and more; made to order; archived. Each test runs on a phone and a desktop.

/** The clipboard as the page gets it, and the phone's own share where `share` is on, whatever the browser allows. */
async function open(
  page: Page,
  path: string,
  state: ShopState = {},
  share = false,
): Promise<ApiLog> {
  const log = await mockApi(page, { language: 'en', ...state });
  await page.addInitScript((withShare: boolean) => {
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
  }, share);
  await page.goto(`/${SLUG}${path}`);
  await expect(page.getByRole('main')).toBeVisible();
  return log;
}

const main = (page: Page) => page.getByRole('main');
const sheet = (page: Page) => page.getByRole('dialog');
const toast = (page: Page) => page.getByRole('status').filter({ hasText: /./ });
const copied = (page: Page) =>
  page.evaluate(() => (window as unknown as { copied: string[] }).copied);
const shared = (page: Page) =>
  page.evaluate(() => (window as unknown as { shared: unknown[] }).shared);
const isPhone = () => test.info().project.name === 'phone';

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

/** Nothing wider than the screen: no page scrolling sideways at a phone's width. */
async function expectNoSideways(page: Page): Promise<void> {
  const [wide, view] = await page.evaluate(() => [
    document.documentElement.scrollWidth,
    window.innerWidth,
  ]);
  expect(wide).toBeLessThanOrEqual(view);
}

/** The shop with the T-shirt's video, the saree made to order, and the T-shirt's four orders of the day. */
function shop(): ShopState {
  const products = drawnProducts();
  const shirt = products.products.find((each) => each.id === 'p-1');
  if (shirt) shirt.videoId = 'm-9';
  const saree = products.products.find((each) => each.id === 'p-3');
  if (saree) saree.stockTracking = 'not_tracked';
  return { products, orders: productOrders('p-1') };
}

test('a row opens the product page; its share icon opens the share sheet (pl-share-row, pl-share-sheet)', async ({
  page,
}) => {
  await open(page, '/products', shop());
  await main(page)
    .getByRole('link', { name: /Cotton T-shirt/ })
    .click();
  await expect(page).toHaveURL(`/${SLUG}/products/p-1`);
  await page.goBack();

  await main(page).getByRole('button', { name: 'Share the link of Cotton T-shirt' }).click();
  await expect(page).toHaveURL(`/${SLUG}/products`);
  const share = page.getByRole('dialog', { name: 'Share the link' });
  await expect(share.getByTestId('share-link')).toHaveText('megh.lytro.app/l/p-1');
  await expect(share.getByRole('link', { name: 'See the page' })).toHaveAttribute(
    'href',
    'https://megh.lytro.app/l/p-1',
  );
  // No designs, so no design links; the shop's own link below.
  await expect(share.getByRole('radiogroup')).toHaveCount(0);
  await expect(share.getByRole('heading', { name: 'Your shop link' })).toBeVisible();
  await expectAccessible(page);
  await expectNoSideways(page);
});

test('Copy says Copied for a moment with a toast; with no phone share, WhatsApp, Facebook and Messenger (pl-share-copied)', async ({
  page,
}) => {
  const log = await open(page, '/products', shop());
  await main(page).getByRole('button', { name: 'Share the link of Cotton T-shirt' }).click();
  const share = page.getByRole('dialog', { name: 'Share the link' });
  await share.getByRole('button', { name: 'Copy link' }).click();
  await expect(share.getByRole('button', { name: 'Copied' })).toBeVisible();
  await expect(toast(page)).toHaveText('Link copied');
  // VISIT-COUNTER-PLAN §5: a copy carries Lytro's copy tag, each network's button its own.
  expect(await copied(page)).toEqual(['https://megh.lytro.app/l/p-1?s=copy']);
  // SUP-01: a copy ticks the checklist's "link shared".
  await expect
    .poll(() =>
      log.calls.some((call) => call.method === 'POST' && call.path === '/home/link-shared'),
    )
    .toBe(true);
  await expect(share.getByRole('button', { name: 'Copy link' })).toBeVisible({ timeout: 4000 });

  await expect(share.getByRole('button', { name: 'Share', exact: true })).toHaveCount(0);
  const fallback = share.getByTestId('share-fallback');
  await expect(fallback.getByRole('link', { name: 'WhatsApp' })).toHaveAttribute(
    'href',
    `https://wa.me/?text=${encodeURIComponent('https://megh.lytro.app/l/p-1?s=wa')}`,
  );
  await expect(fallback.getByRole('link', { name: 'Facebook' })).toBeVisible();
  await expect(fallback.getByRole('link', { name: 'Messenger' })).toBeVisible();
});

test('the phone’s own share gets the link and the name', async ({ page }) => {
  await open(page, '/products', shop(), true);
  await main(page).getByRole('button', { name: 'Share the link of Cotton T-shirt' }).click();
  const share = page.getByRole('dialog', { name: 'Share the link' });
  await share.getByRole('button', { name: 'Share', exact: true }).click();
  await expect
    .poll(() => shared(page))
    .toEqual([{ title: 'Cotton T-shirt', url: 'https://megh.lytro.app/l/p-1?s=copy' }]);
  await expect(share.getByTestId('share-fallback')).toHaveCount(0);
});

test('an inactive product’s icon is greyed and says why; an archived one has none', async ({
  page,
}) => {
  await open(page, '/products', shop());
  const hoodie = main(page).getByRole('button', { name: 'Share it once it is active' });
  await expect(hoodie).toHaveAttribute('aria-disabled', 'true');
  // Greyed, not dead: a tap says why (Playwright clicks an aria-disabled button only when forced).
  await hoodie.click({ force: true });
  await expect(toast(page)).toHaveText('Share it once it is active');
  await expect(sheet(page)).toHaveCount(0);

  await page.goto(`/${SLUG}/products?seg=archived`);
  await expect(main(page).getByRole('link', { name: /Linen panjabi/ })).toBeVisible();
  await expect(main(page).getByRole('button', { name: /Share/ })).toHaveCount(0);
});

test('a product with designs shares the whole product or one design (pl-share-design)', async ({
  page,
}) => {
  await open(page, '/products', { products: withBurka() });
  await main(page).getByRole('button', { name: 'Share the link of Irani burka' }).click();
  const share = page.getByRole('dialog', { name: 'Share the link' });
  const designs = share.getByRole('radiogroup');
  await expect(designs.getByRole('radio', { name: 'Whole product' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await expect(share.getByTestId('share-link')).toHaveText('megh.lytro.app/l/p-burka');
  await designs.getByRole('radio', { name: 'Stripe' }).click();
  await expect(designs.getByRole('radio', { name: 'Stripe' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await expect(share.getByTestId('share-link')).toHaveText('megh.lytro.app/l/p-burka?d=d-2');
  await share.getByRole('button', { name: 'Copy link' }).click();
  // VISIT-COUNTER-PLAN §5: a copy carries Lytro's copy tag beside the design's word; the link shown stays as drawn.
  expect(await copied(page)).toEqual(['https://megh.lytro.app/l/p-burka?d=d-2&s=copy']);
  await expectAccessible(page);
});

test('a shop not open yet still shows the link, and when it opens (pl-share-paused)', async ({
  page,
}) => {
  await open(page, '/products', { ...shop(), state: 'pay_as_you_go', fairUse: { paused: true } });
  await main(page).getByRole('button', { name: 'Share the link of Cotton T-shirt' }).click();
  const share = page.getByRole('dialog', { name: 'Share the link' });
  await expect(share).toContainText('The link opens once a ৳10 top-up opens the shop.');
  await expect(share.getByTestId('share-link')).toHaveText('megh.lytro.app/l/p-1');
  await share.getByRole('link', { name: 'Top up' }).click();
  await expect(page).toHaveURL(`/${SLUG}/balance?topup=1&amount=10`);
});

test('the product page: photos and video, price, stock, recent orders, link and last 30 days (oe-pd)', async ({
  page,
}) => {
  const log = await open(page, '/products/p-1', shop());
  await expect(main(page).getByRole('heading', { name: 'Cotton T-shirt', level: 1 })).toBeVisible();
  await expect(main(page).getByText('Active', { exact: true })).toBeVisible();
  await expect(main(page)).toContainText('T-shirts');
  // One large picture with its place among them, and the thumbnails under it, the video marked.
  const photos = main(page).getByTestId('pd-photos');
  await expect(photos.getByText('1 / 4')).toBeVisible();
  await expect(photos.getByRole('button', { name: 'First photo' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await photos.getByRole('button', { name: 'Video · 0:42' }).click();
  await expect(photos.getByText('4 / 4')).toBeVisible();
  await expect(photos.getByRole('button', { name: 'Video · 0:42' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  // The key facts: what can be sold, what waits and what is in hand, with + Stock; the link with Copy, Share, See.
  const facts = main(page).getByTestId('pd-facts');
  await expect(facts).toContainText(/\d+ pcs can be sold/);
  await expect(facts).toContainText(/waiting to ship · \d+ in hand/);
  await expect(facts.getByRole('button', { name: 'Add stock' })).toBeVisible();
  await expect(facts.getByTestId('pd-link')).toHaveText('megh.lytro.app/l/p-1');
  await expect(facts.getByRole('link', { name: 'See' })).toHaveAttribute(
    'href',
    'https://megh.lytro.app/l/p-1',
  );
  await facts.getByRole('button', { name: 'Copy' }).click();
  await expect(toast(page)).toHaveText('Link copied');
  expect(await copied(page)).toEqual(['https://megh.lytro.app/l/p-1?s=copy']);
  // The three newest of its four orders, each opening the order.
  const recent = main(page).getByRole('link', { name: /৳/ });
  await expect(recent).toHaveCount(3);
  expect(
    log.calls.some((call) => call.path === '/orders' && call.query.includes('productId=p-1')),
  ).toBe(true);
  await expect(main(page).getByTestId('pd-sales')).toContainText('pieces sold');
  await expect(main(page).getByRole('link', { name: 'See sales' })).toHaveAttribute(
    'href',
    new RegExp(`^/${SLUG}/sales/p-1\\?name=Cotton`),
  );
  await expect(main(page).getByRole('button', { name: /Stock history/ })).toBeVisible();
  // A phone has Edit, Share and More at its foot; a desktop at its head.
  await expect(main(page).getByRole('link', { name: 'Edit' })).toBeVisible();
  await expect(main(page).getByRole('button', { name: 'More' })).toBeVisible();
  await expectAccessible(page);
  await expectNoSideways(page);

  await main(page).getByRole('link', { name: 'Edit' }).click();
  await expect(page).toHaveURL(`/${SLUG}/products/p-1/edit`);
  await expect(main(page).getByLabel('Name', { exact: true })).toHaveValue('Cotton T-shirt');
  if (isPhone()) {
    // The editor's back returns to the product's page.
    await page.getByRole('link', { name: 'Back' }).click();
    await expect(page).toHaveURL(`/${SLUG}/products/p-1`);
  }
});

test('See all lists the product’s orders, with a chip that clears it', async ({ page }) => {
  const log = await open(page, '/products/p-1', shop());
  await main(page).getByRole('link', { name: 'See all' }).click();
  await expect(page).toHaveURL(/\/orders\?.*product=p-1/);
  const chip = main(page).getByRole('button', { name: /Orders of Cotton T-shirt/ });
  await expect(chip).toBeVisible();
  await expect
    .poll(() =>
      log.calls.filter((call) => call.path === '/orders' && call.query.includes('productId=p-1')),
    )
    .not.toHaveLength(0);
  await chip.click();
  await expect(chip).toHaveCount(0);
  await expect(page).not.toHaveURL(/product=/);
});

test('a phone shows one column in the sketch’s order, Edit, Share and More pinned at the foot (oe-pd)', async ({
  page,
}) => {
  test.skip(!isPhone(), 'the phone’s layout');
  await open(page, '/products/p-burka', {
    products: withBurka(burka()),
    orders: productOrders('p-burka'),
  });
  const top = async (locator: Locator): Promise<number> =>
    (await locator.boundingBox())?.y ?? Number.NaN;
  const order = [
    await top(main(page).getByTestId('pd-photos')),
    await top(main(page).getByRole('heading', { name: 'Irani burka', level: 1 })),
    await top(main(page).getByTestId('pd-facts')),
    await top(main(page).getByTestId('pd-stock-rows')),
    await top(main(page).getByTestId('pd-sales')),
    await top(main(page).getByRole('heading', { name: 'Recent orders' })),
    await top(main(page).getByRole('button', { name: /Stock history/ })),
  ];
  expect(order).toEqual([...order].sort((a, b) => a - b));
  // The large photo runs edge to edge, 300 px tall.
  const hero = await main(page).getByTestId('pd-photos').locator('img').first().boundingBox();
  expect(hero?.x).toBe(0);
  expect(hero?.width).toBe(390);
  expect(Math.round(hero?.height ?? 0)).toBe(300);
  // Pinned: at the top of the page, and after a scroll to its end, Edit sits at the foot of the screen, above the tabs.
  const footOf = async (): Promise<number> => {
    const edit = await main(page).getByRole('link', { name: 'Edit' }).boundingBox();
    return (edit?.y ?? 0) + (edit?.height ?? 0);
  };
  await main(page).evaluate((element) => {
    element.scrollTop = 0;
  });
  const atTop = await footOf();
  expect(atTop).toBeGreaterThan(844 - 160);
  expect(atTop).toBeLessThanOrEqual(844);
  await main(page)
    .getByRole('button', { name: /Stock history/ })
    .scrollIntoViewIfNeeded();
  expect(Math.abs((await footOf()) - atTop)).toBeLessThan(2);
  await expect(main(page).getByRole('button', { name: 'Share', exact: true }).last()).toBeVisible();
});

test('a computer shows two columns, the actions at the top right (oe-pd desktop)', async ({
  page,
}) => {
  test.skip(isPhone(), 'the computer’s layout');
  await open(page, '/products/p-burka', {
    products: withBurka(burka()),
    orders: productOrders('p-burka'),
  });
  const box = async (locator: Locator) => {
    const found = await locator.boundingBox();
    if (!found) throw new Error('not shown');
    return found;
  };
  const photo = await box(main(page).getByTestId('pd-photos'));
  const name = await box(main(page).getByRole('heading', { name: 'Irani burka', level: 1 }));
  const facts = await box(main(page).getByTestId('pd-facts'));
  const rows = await box(main(page).getByTestId('pd-stock-rows'));
  const edit = await box(main(page).getByRole('link', { name: 'Edit' }));
  // Left: the photo, then the stock rows; right: the name, then the facts.
  expect(name.x).toBeGreaterThan(photo.x + photo.width);
  expect(Math.round(facts.width)).toBe(380);
  expect(rows.x).toBe(photo.x);
  expect(rows.y).toBeGreaterThan(photo.y + photo.height);
  expect(facts.y).toBeGreaterThan(name.y);
  // The photo is square on a computer, and the actions sit above both columns, at the right.
  const hero = await box(main(page).getByTestId('pd-photos').locator('img').first());
  expect(Math.abs(hero.width - hero.height)).toBeLessThan(2);
  expect(edit.y + edit.height).toBeLessThan(photo.y);
  expect(edit.x).toBeGreaterThan(name.x);
  await expectAccessible(page);
});

test('several designs show each design’s sizes as chips in stacked rows, red none left, yellow low (oe-pd)', async ({
  page,
}) => {
  await open(page, '/products/p-burka', { products: withBurka(burka()) });
  const rows = main(page).getByTestId('pd-stock-rows');
  await expect(rows.getByRole('heading', { name: 'Stock by design and size' })).toBeVisible();
  await expect(rows.getByRole('listitem')).toHaveCount(2);
  await expect(rows.getByRole('listitem').first()).toContainText('Design 1');
  await expect(rows.getByRole('listitem').nth(1)).toContainText('Stripe');
  const chips = rows.locator('[data-tone]');
  await expect(chips).toHaveText(['543', '560', '542', '565']);
  await expect(chips.nth(1)).toHaveAttribute('data-tone', 'out');
  await expect(chips.nth(0)).toHaveAttribute('data-tone', 'low');
  await expect(rows.getByText('Red: none left. Yellow: low.')).toBeVisible();
  // Never a table that scrolls sideways.
  await expect(main(page).getByRole('table')).toHaveCount(0);
  await expect(
    main(page).getByTestId('pd-photos').getByRole('button', { name: 'Design 1' }),
  ).toBeVisible();
  await expectAccessible(page);
  await expectNoSideways(page);
});

test('a size with its own price shows it on its chip; after five designs the rest wait behind one button', async ({
  page,
}) => {
  const designs = Array.from({ length: 8 }, (_, at) => ({
    id: `d-${String(at + 1)}`,
    name: '',
    number: at + 1,
  }));
  const many = burka({
    designs,
    imageIds: designs.map((each) => `m-${each.id}`),
    photoDesigns: Object.fromEntries(designs.map((each) => [`m-${each.id}`, each.id])),
    nextDesignNumber: 9,
    variantCount: 16,
    matrix: {
      splits: [
        { attributeId: DESIGN_ATTRIBUTE_ID, optionIds: designs.map((each) => each.id) },
        { attributeId: 'a-1', optionIds: ['o-1-54', 'o-1-56'] },
      ],
      rows: designs.flatMap((design) => [
        {
          id: `v-${design.id}-54`,
          optionIds: [design.id, 'o-1-54'],
          price: null,
          sku: null,
          onHand: 9,
        },
        {
          id: `v-${design.id}-56`,
          optionIds: [design.id, 'o-1-56'],
          price: design.number === 1 ? '2650.00' : null,
          sku: null,
          onHand: 9,
        },
      ]),
    },
  });
  await open(page, '/products/p-burka', { products: withBurka(many) });
  const rows = main(page).getByTestId('pd-stock-rows');
  await expect(rows.getByRole('listitem')).toHaveCount(5);
  await expect(rows.locator('[data-tone]').nth(1)).toHaveText('56 ৳2,6509');
  await rows.getByRole('button', { name: 'See all designs (8)' }).click();
  await expect(rows.getByRole('listitem')).toHaveCount(8);
  await expect(rows.getByRole('button', { name: /See all designs/ })).toHaveCount(0);
  await expectNoSideways(page);
});

test('a product that counts no stock says it takes every order, with no stock rows (oe-pd no count)', async ({
  page,
}) => {
  await open(page, '/products/p-3', shop());
  await expect(main(page).getByRole('heading', { name: 'Silk saree', level: 1 })).toBeVisible();
  const facts = main(page).getByTestId('pd-facts');
  await expect(facts).toContainText('Stock isn’t counted');
  await expect(facts).toContainText('Every order that comes can be taken');
  await expect(main(page).getByRole('button', { name: 'Add stock' })).toHaveCount(0);
  await expect(main(page).getByRole('button', { name: /Stock history/ })).toHaveCount(0);
  await expect(main(page).getByTestId('pd-stock-rows')).toHaveCount(0);
  // No photo: a tile to add one opens the editor.
  await main(page).getByRole('link', { name: 'Add photos' }).click();
  await expect(page).toHaveURL(`/${SLUG}/products/p-3/edit`);
});

test('a combo says how many can be made and lists its parts (oe-pd combo)', async ({ page }) => {
  const combo = { ...eidCombo(), combo: { canMake: 5, limitedBy: null, issues: [] } };
  await open(page, '/products/p-eid', {
    products: { ...drawnProducts(), products: [combo], picker: comboPicker() },
  });
  await expect(main(page).getByTestId('pd-facts')).toContainText('5 combos can be made');
  const parts = main(page).getByTestId('pd-parts');
  await expect(parts.getByRole('heading', { name: "What's inside" })).toBeVisible();
  await expect(parts).toContainText('Cotton panjabi');
  await expect(parts).toContainText('Check lungi');
  await expect(main(page).getByTestId('pd-stock-rows')).toHaveCount(0);
});

test('a batch-counted product lists its batches, the nearest expiry first, an expired one red (oe-pd batches)', async ({
  page,
}) => {
  await open(page, '/products/p-fc', { products: expiringShop() });
  const batches = main(page).getByTestId('pd-batches');
  await expect(batches.getByRole('heading', { name: 'Batches' })).toBeVisible();
  const rows = batches.getByRole('button');
  await expect(rows.first()).toContainText('FC-0702');
  await expect(rows.first().getByText(/^Expired/)).toHaveClass(/text-danger/);
  await expect(rows.nth(1)).toContainText('FC-0921');
});

test('a shop not open yet keeps the link, with the line the share sheet uses', async ({ page }) => {
  await open(page, '/products/p-1', {
    ...shop(),
    state: 'pay_as_you_go',
    fairUse: { paused: true },
  });
  await expect(main(page).getByTestId('pd-facts')).toContainText(
    'The link opens once a ৳10 top-up opens the shop.',
  );
});

test('a product turned off keeps its link, with the line the share sheet uses', async ({
  page,
}) => {
  await open(page, '/products/p-5', shop());
  await expect(main(page).getByTestId('pd-facts')).toContainText('Share it once it is active');
  await expect(main(page).getByTestId('pd-link')).toHaveText('megh.lytro.app/l/p-5');
});

test('More: Duplicate opens the copy to edit (pd-menu)', async ({ page }) => {
  await open(page, '/products/p-1', shop());
  await main(page).getByRole('button', { name: 'More' }).click();
  const menu = page.getByRole('dialog', { name: 'Cotton T-shirt' });
  await expect(menu.getByRole('link', { name: 'See in the shop' })).toHaveAttribute(
    'href',
    'https://megh.lytro.app/l/p-1',
  );
  await expect(menu.getByRole('button', { name: /Archive/ })).toBeVisible();
  await expectAccessible(page);
  await menu.getByRole('button', { name: /Duplicate/ }).click();
  await expect(page).toHaveURL(new RegExp(`/${SLUG}/products/p-new-\\d+/edit$`));
  await expect(toast(page)).toHaveText('Copied · inactive until you turn it on');
});

test('More: Delete asks first, as the editor does, then back to the list (pd-delete)', async ({
  page,
}) => {
  const log = await open(page, '/products/p-1', shop());
  await main(page).getByRole('button', { name: 'More' }).click();
  await page
    .getByRole('dialog', { name: 'Cotton T-shirt' })
    .getByRole('button', { name: 'Delete' })
    .click();
  const ask = page.getByRole('dialog', { name: 'Remove this product?' });
  await expect(ask.getByRole('radio', { name: /Delete for good/ })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await ask.getByRole('button', { name: 'Delete for good' }).last().click();
  await expect(page).toHaveURL(`/${SLUG}/products`);
  await expect(toast(page)).toHaveText('Cotton T-shirt deleted');
  expect(log.calls.some((call) => call.method === 'DELETE' && call.query === '?hard=true')).toBe(
    true,
  );
});

test('Share on the page opens the same sheet (pd-share)', async ({ page }) => {
  await open(page, '/products/p-1', shop());
  await main(page).getByRole('button', { name: 'Share', exact: true }).first().click();
  const share = page.getByRole('dialog', { name: 'Share the link' });
  await expect(share.getByTestId('share-link')).toHaveText('megh.lytro.app/l/p-1');
});

test('an archived product shows its archived page, with Restore (pd-archived)', async ({
  page,
}) => {
  await open(page, '/products/p-7', shop());
  await expect(main(page).getByText('This product is archived')).toBeVisible();
  await expect(main(page).getByRole('button', { name: 'Restore' })).toBeVisible();
  await expect(main(page).getByRole('button', { name: 'More' })).toHaveCount(0);
});

test('someone who may only read products sees the page with no actions and no orders', async ({
  page,
}) => {
  await open(page, '/products/p-1', {
    ...shop(),
    isOwner: false,
    permissions: ['products:read'],
  });
  await expect(main(page).getByRole('heading', { name: 'Cotton T-shirt', level: 1 })).toBeVisible();
  await expect(main(page).getByRole('link', { name: 'Edit' })).toHaveCount(0);
  await expect(main(page).getByRole('button', { name: 'More' })).toHaveCount(0);
  await expect(main(page).getByRole('heading', { name: 'Recent orders' })).toHaveCount(0);
  await expect(main(page).getByTestId('pd-sales')).toHaveCount(0);
  await expect(main(page).getByRole('button', { name: 'Add stock' })).toHaveCount(0);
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

// §7.50b (PNG 13's কম্বোতে আছে): the combos the product is a part of, named, each opening its page.
test('a product in a combo names the combos it is in, each opening its page (oe-pd)', async ({
  page,
}) => {
  await open(page, '/products/p-solo', {
    products: { ...drawnProducts(), products: [solo, pack] },
  });
  const row = main(page).getByRole('button', { name: /^In combos/ });
  await expect(row).toContainText('1 combo: Eid gift set');
  await row.click();
  await expect(
    page.getByRole('dialog', { name: 'In combos' }).getByRole('link', { name: 'Eid gift set' }),
  ).toHaveAttribute('href', `/${SLUG}/products/p-pack`);
});
