import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { DAY_ONE, mockApi, SLUG, type ApiLog, type ShopState } from './support/mock-api';

// The owner, 2026-11-25: a product's landing link names it by its ID (the mock's new ones are p-new-<n>), never its slug.
const LINK_SHOWN = /^megh\.lytro\.app\/l\/p-new-\d+$/;
const LINK = /^https:\/\/megh\.lytro\.app\/l\/p-new-\d+$/;
const ENCODED_LINK = 'https%3A%2F%2Fmegh\\.lytro\\.app%2Fl%2Fp-new-\\d+';
// VISIT-COUNTER-PLAN §5: what a share button sends and a copy takes carry Lytro's tag; the link shown stays as drawn.
const TAGGED_LINK = (tag: string): RegExp =>
  new RegExp(`^https://megh\\.lytro\\.app/l/p-new-\\d+\\?s=${tag}$`);
const ENCODED_TAGGED = (tag: string): string => `${ENCODED_LINK}%3Fs%3D${tag}`;

// The product form v2 (the owner 2026-12-14; the sketch's `pfw-*`), built on quick add (TENANT-DASHBOARD-DESIGN §7.4b,
// `pq-*`; §7.50, `oe-*`): a new product's card -- every photo its own design and item, grouped and named by choice,
// name and price, the description as a large sheet, size and colour (or an option of the seller's own), the category and
// the payment policy -- and আরও সেটিংস beside it as rows, each its own sheet, the stock among them (optional: empty counts
// no stock); each item's price and stock on a page of its own; the add-ons; the fee on top, the combo one link away,
// and after the first save the landing link to copy, share or open, with the shop's own under it (`pq-saved`). Each test
// runs on a phone and on a desktop.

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
/** The count, in আরও সেটিংস › স্টক (the product form v2: a row opening its own sheet). */
async function fillStock(page: Page, value: string): Promise<void> {
  await main(page)
    .getByRole('button', { name: /^Stock(?! unit)/ })
    .click();
  const sheet = page.getByRole('dialog', { name: 'Stock' });
  await sheet.getByLabel('How many you have', { exact: true }).fill(value);
  await sheet.getByRole('button', { name: 'OK' }).click();
  await expect(sheet).toBeHidden();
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

/** The product's one video, uploaded through the mocked media flow (a video makes no design, so no variant). */
async function addVideo(page: Page): Promise<void> {
  await main(page)
    .locator('input[type=file][accept^="video"]')
    .first()
    .setInputFiles({ name: 'clip.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc(4096, 1) });
  await expect(main(page).getByRole('button', { name: 'Video', exact: true })).toBeVisible();
}

/**
 * A new product as far as Save needs (decision 1, the owner 2026-12-14: a photo or a video, a name, a price): a video
 * first where the product has no photo or video yet, then the name and the price.
 */
async function named(page: Page, name = 'Panjabi', price = '1250'): Promise<void> {
  const shown = main(page).getByRole('button', { name: /^(Photo \d+|Video)$/ });
  if ((await shown.count()) === 0) await addVideo(page);
  await main(page).getByLabel('Name', { exact: true }).fill(name);
  await main(page).getByLabel('Price', { exact: true }).fill(price);
}

function created(log: ApiLog): Record<string, unknown>[] {
  return log.calls
    .filter((call) => call.method === 'POST' && call.path === '/products')
    .map((call) => call.body as Record<string, unknown>);
}

/** The product form v2's size and colour (PF-04): sizes, one typed, and colours, then OK. */
async function pickSizes(
  page: Page,
  sizes: string[],
  typed?: string,
  colours: string[] = [],
): Promise<void> {
  await main(page).getByRole('button', { name: 'Size', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Size and colour' });
  for (const size of sizes) await sheet.getByRole('button', { name: size, exact: true }).click();
  if (typed) {
    await sheet.getByLabel('Another size').fill(typed);
    await sheet.getByRole('button', { name: 'Add', exact: true }).click();
  }
  for (const colour of colours)
    await sheet.getByRole('button', { name: colour, exact: true }).click();
  await sheet.getByRole('button', { name: 'OK' }).click();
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

test('pfw-short: photos, name, price, the description, options, the category and the payment policy on one card; more settings as rows', async ({
  page,
}) => {
  await open(page);
  await expect(main(page).getByText('Photos and videos')).toBeVisible();
  await expect(main(page).getByRole('button', { name: 'Add photo' })).toBeVisible();
  await expect(main(page).getByLabel('Name', { exact: true })).toBeVisible();
  await expect(main(page).getByLabel('Price', { exact: true })).toBeVisible();
  // The owner, 2026-12-14: no stock box on the first screen; it is a row of আরও সেটিংস.
  await expect(stockBox(page)).toHaveCount(0);
  for (const add of ['Size', 'Colour', 'Another option'])
    await expect(main(page).getByRole('button', { name: add, exact: true })).toBeVisible();
  await expect(main(page).getByRole('heading', { name: 'More settings' })).toBeVisible();
  for (const row of [
    /^Stock Not set · empty means not counted/,
    /^Add-ons Not set/,
    /^Delivery zone/,
    /^Size chart Not set · this product only/,
    /^Stock unit piece/,
    /^Buying price Not set/,
    /^SKU and barcode Made for you/,
    /^Weight Not set/,
  ])
    await expect(main(page).getByRole('button', { name: row })).toBeVisible();
  await expect(main(page).getByRole('switch', { name: 'Show in the shop' })).toBeChecked();
  // Gone from a new product's first screen: the kind question, the shop type's table and the old price.
  await expect(main(page).getByRole('radio', { name: 'Combo pack' })).toHaveCount(0);
  await expect(main(page).getByText('What this shop type sets')).toHaveCount(0);
  await expect(main(page).getByLabel(/old price/i)).toHaveCount(0);
  await expect(main(page).getByRole('button', { name: 'Making a combo pack?' })).toBeVisible();
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
});

test('decision 1: a new product needs a photo or a video; Save says so under the photos until one is added', async ({
  page,
}) => {
  const log = await open(page);
  await main(page).getByLabel('Name', { exact: true }).fill('Panjabi');
  await main(page).getByLabel('Price', { exact: true }).fill('1250');
  await save(page).click();
  await expect(save(page)).toHaveText('Fix 1 thing to save');
  await expect(
    main(page).getByRole('alert').filter({ hasText: 'Add a photo or a video' }),
  ).toBeVisible();
  expect(created(log)).toHaveLength(0);
  await expectAccessible(page);
  await addVideo(page);
  await expect(main(page).getByText('Add a photo or a video')).toHaveCount(0);
  await save(page).click();
  await expect(savedSheet(page)).toBeVisible();
  expect(created(log)[0]).toMatchObject({ videoId: expect.stringMatching(/^m-up-/) });
});

test('the card in the owner’s order: price, description, options, category, payment policy', async ({
  page,
}) => {
  await open(page);
  const boxes = await Promise.all(
    [
      main(page).getByLabel('Price', { exact: true }),
      main(page).getByRole('button', { name: /^Description/ }),
      main(page).getByRole('button', { name: 'Size', exact: true }),
      main(page).getByRole('button', { name: /^Category \(optional\)/ }),
      main(page).getByRole('button', { name: /^Payment policy/ }),
    ].map((each) => each.boundingBox()),
  );
  const tops = boxes.map((box) => {
    if (!box) throw new Error('the card is missing a part');
    return box.y;
  });
  expect([...tops].sort((a, b) => a - b)).toEqual(tops);
  // The no-advance policy reads cash on delivery (the owner, 2026-12-14).
  await expect(main(page).getByRole('button', { name: /^Payment policy/ })).toContainText(
    'Shop default · cash on delivery',
  );
  await main(page)
    .getByRole('button', { name: /^Category \(optional\)/ })
    .click();
  await expect(page.getByRole('dialog', { name: 'Pick categories' })).toBeVisible();
});

test('the description opens as a large sheet and comes back to the card', async ({ page }) => {
  const log = await open(page);
  await named(page);
  await main(page)
    .getByRole('button', { name: /^Description/ })
    .click();
  const sheet = page.getByRole('dialog', { name: 'Description' });
  await sheet.getByRole('textbox', { name: 'Description' }).fill('Soft cotton.\nTrue to size.');
  await sheet.getByRole('button', { name: 'OK' }).click();
  await expect(main(page).getByRole('button', { name: /^Description/ })).toContainText(
    'Soft cotton. True to size.',
  );
  await save(page).click();
  await expect(savedSheet(page)).toBeVisible();
  expect(created(log)[0]).toMatchObject({ description: 'Soft cotton.\nTrue to size.' });
});

test('oe-more: the stock is optional; left empty, the product is saved counting no stock, with no warning', async ({
  page,
}) => {
  const log = await open(page);
  await named(page);
  await main(page)
    .getByRole('button', { name: /^Stock(?! unit)/ })
    .click();
  await expect(stockBox(page)).toHaveAttribute(
    'placeholder',
    'Leave it empty and stock is not counted',
  );
  await expectAccessible(page);
  await page.keyboard.press('Escape');
  await save(page).click();
  await expect(savedSheet(page)).toBeVisible();
  const [body] = created(log);
  expect(body).toMatchObject({ name: 'Panjabi', stockTracking: 'not_tracked' });
  expect(body).not.toHaveProperty('sharedOpeningStock');
  expect(body).not.toHaveProperty('openingStock');
});

test('oe-more: a number starts the count, from that number, with what each cost', async ({
  page,
}) => {
  const log = await open(page);
  await named(page);
  await fillStock(page, '8');
  await expect(main(page).getByRole('button', { name: /^Stock 8 pcs/ })).toBeVisible();
  await main(page)
    .getByRole('button', { name: /^Buying price/ })
    .click();
  const cost = page.getByRole('dialog', { name: 'Buying price' });
  await cost.getByLabel('Buying price').fill('900');
  await cost.getByRole('button', { name: 'OK' }).click();
  await save(page).click();
  await expect(savedSheet(page)).toBeVisible();
  const [body] = created(log);
  expect(body).toMatchObject({ stockTracking: 'tracked' });
  expect((body?.variants as Record<string, unknown>[])[0]).toMatchObject({
    openingStock: 8,
    openingUnitCost: 900,
  });
});

test('size and colour from one sheet: each item its own price and stock, empty boxes 0 (decision 8)', async ({
  page,
}) => {
  const log = await open(page);
  await named(page, 'Cotton polo', '650');
  await pickSizes(page, ['S', 'M', 'L'], '3XL', ['Black']);
  for (const value of ['S', 'M', 'L', '3XL', 'Black']) {
    await expect(main(page).getByRole('button', { name: `Remove ${value}` })).toBeVisible();
  }
  // 3XL was new to the shop: the size attribute gains it; Black is Lytro's own colour, taken as it is.
  const batch = log.calls.filter(
    (call) => call.method === 'POST' && call.path === '/attributes/a-1/options/batch',
  );
  expect(batch).toHaveLength(1);
  expect(log.calls.filter((call) => call.path === '/attributes/a-2/options')).toHaveLength(0);
  await main(page).getByRole('button', { name: 'Remove 3XL' }).click();
  const items = main(page).getByRole('button', { name: /^Each item’s price and stock/ });
  await expect(items).toContainText('3 sizes × 1 colour = 3 · all one price');
  await expect(main(page).getByLabel('Price', { exact: true })).toHaveAccessibleDescription(
    'For all; different ones below',
  );
  await expectAccessible(page);

  await items.click();
  await expect(main(page)).toContainText('3 items. All are ৳650; change only what differs.');
  await expect(main(page).getByLabel('Price of S · Black')).toHaveValue('650');
  await main(page).getByLabel('Price of L · Black').fill('700');
  await main(page).getByLabel('Stock of S · Black').fill('5');
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
  await main(page).getByRole('button', { name: 'OK' }).first().click();
  await expect(items).toContainText('1 priced differently');
  await save(page).click();
  await expect(savedSheet(page)).toBeVisible();
  const [body] = created(log);
  expect(body).toMatchObject({ stockTracking: 'tracked' });
  expect(body).not.toHaveProperty('sharedStock');
  const variants = body?.variants as Record<string, unknown>[];
  expect(variants.map((row) => row.price)).toEqual([null, null, 700]);
  expect(variants.map((row) => row.openingStock)).toEqual([5, undefined, undefined]);
});

test('a colour of your own: a name and a swatch from the palette, made with it', async ({
  page,
}) => {
  const log = await open(page);
  await named(page);
  await main(page).getByRole('button', { name: 'Colour', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Size and colour' });
  await sheet.getByRole('button', { name: 'Another colour' }).click();
  const colour = page.getByRole('dialog', { name: 'Add a colour' });
  await colour.getByRole('button', { name: 'Maroon' }).click();
  await expect(colour.getByLabel('Colour name')).toHaveValue('Maroon');
  await expect(colour).toContainText('Shoppers see:');
  await expectAccessible(page);
  await colour.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(sheet.getByRole('button', { name: 'Maroon' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await sheet.getByRole('button', { name: 'OK' }).click();
  await expect(sheet).toBeHidden();
  await expect(main(page).getByRole('button', { name: 'Remove Maroon' })).toBeVisible();
  const made = log.calls.filter(
    (call) => call.method === 'POST' && call.path === '/attributes/a-2/options',
  );
  expect(made.map((call) => call.body)).toEqual([{ value: 'Maroon', swatchColor: '#7A1F2B' }]);
});

test('an option of your own: its attribute made by its name, its values, then pictures from the photos', async ({
  page,
}) => {
  const log = await open(page);
  await addPhotos(page, 2);
  await named(page);
  await main(page).getByRole('button', { name: 'Another option', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Your own option' });
  await sheet.getByLabel('Option name').fill('Pattern');
  for (const value of ['Georgette', 'Chiffon']) {
    await sheet.getByRole('textbox', { name: 'Add another' }).fill(value);
    await sheet.getByRole('textbox', { name: 'Add another' }).press('Enter');
  }
  await expect(sheet).toContainText('Up to 3 options per product; designs count as one.');
  await sheet.getByRole('switch', { name: 'A photo for each' }).click();
  await expectAccessible(page);
  await sheet.getByRole('button', { name: 'OK' }).click();
  const pictures = page.getByRole('dialog', { name: 'Pattern' });
  await expect(pictures).toBeVisible();
  await pictures.getByRole('button', { name: 'Photo 1', exact: true }).click();
  await pictures.getByRole('button', { name: 'OK' }).click();
  await expect(pictures).toBeHidden();
  await expect(main(page).getByRole('button', { name: 'Remove Georgette' })).toBeVisible();
  expect(
    log.calls.filter((call) => call.method === 'POST' && call.path === '/attributes'),
  ).toHaveLength(1);
  const patched = log.calls.filter(
    (call) => call.method === 'PATCH' && /^\/attributes\/a-new-\d+\/options\//.test(call.path),
  );
  expect(patched).toHaveLength(1);
  expect(patched[0]?.body).toMatchObject({ swatchImageId: expect.any(String) });
  // Designs and the option make 3 rows of 2: the limit (3) is reached with the designs one of them.
  await expect(
    main(page).getByRole('button', { name: 'Another option', exact: true }),
  ).toBeVisible();
});

test('photos as designs: each its own tile and item; grouped by the photo menu, named optionally', async ({
  page,
}) => {
  const log = await open(page);
  await addPhotos(page, 3);
  await expect(main(page)).toContainText('shoppers can pick each photo');
  await expect(main(page)).toContainText('Each photo is a design.');
  await expect(main(page).getByRole('button', { name: 'Name them' })).toHaveCount(0);

  await main(page).getByRole('button', { name: 'Photo 2: what it is' }).click();
  const menu = page.getByRole('dialog', { name: 'This photo' });
  await expect(menu.getByRole('radio', { name: /^Its own design/ })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await expect(menu.getByRole('button', { name: 'Remove the photo' })).toBeVisible();
  await expectAccessible(page);
  await menu.getByRole('radio', { name: /^Same design, another angle/ }).click();
  // No names yet: each design is picked by its cover.
  await menu.getByRole('button', { name: 'Photo 1', exact: true }).click();
  await menu.getByRole('button', { name: 'OK' }).click();
  await expect(menu).toBeHidden();
  await expect(main(page)).toContainText('2 designs');
  // No "Design 1" anywhere on the card unless typed (PF-13).
  await expect(
    main(page)
      .getByText(/Design \d/)
      .filter({ visible: true }),
  ).toHaveCount(0);

  await main(page).getByRole('button', { name: 'Name them' }).click();
  const names = page.getByRole('dialog', { name: 'Design names' });
  await expect(names).toContainText(
    'Optional. A name you type shows under the photo for shoppers too',
  );
  await names.getByLabel('Name of photo 1’s design').fill('Stripe');
  await names.getByRole('button', { name: 'OK' }).click();
  await expect(
    main(page).getByText('Stripe', { exact: true }).filter({ visible: true }),
  ).toBeVisible();

  await named(page);
  await save(page).click();
  await expect(savedSheet(page)).toBeVisible();
  const [body] = created(log);
  // The unnamed design keeps its numbered name for the parcel label and the SKU.
  expect((body?.designs as { name: string }[]).map((design) => design.name)).toEqual([
    'Stripe',
    'Design 2',
  ]);
});

test('add-ons: a name, an extra price and a picture each, sent as one group the shopper ticks any of', async ({
  page,
}) => {
  const log = await open(page);
  await addPhotos(page, 1);
  await named(page, 'Hijab set', '850');
  await main(page)
    .getByRole('button', { name: /^Add-ons/ })
    .click();
  // The niqab's picture is the product's own photo (`pfw-imgswatch`'s way of choosing).
  await main(page).getByLabel('Name', { exact: true }).last().fill('Niqab');
  await main(page).getByLabel('Extra price').fill('150');
  await main(page).getByRole('button', { name: 'Add a picture' }).click();
  await main(page).getByRole('button', { name: 'Photo 1', exact: true }).last().click();
  await expect(main(page).getByRole('button', { name: 'Change', exact: true })).toBeVisible();
  await main(page).getByRole('button', { name: 'Add an add-on' }).click();
  // The pin set's is a new picture, uploaded as a product image; then the undercap goes without one.
  await main(page).getByLabel('Name', { exact: true }).last().fill('Pin set');
  await main(page).getByLabel('Extra price').fill('60');
  await main(page).getByRole('button', { name: 'Add a picture' }).click();
  const chooser = page.waitForEvent('filechooser');
  await main(page).getByRole('button', { name: 'A new picture' }).click();
  await (await chooser).setFiles(file('pins.png'));
  await expect(main(page).getByRole('button', { name: 'Change', exact: true })).toBeVisible();
  await main(page).getByRole('button', { name: 'Add an add-on' }).click();
  await main(page).getByLabel('Name', { exact: true }).last().fill('Undercap');
  await main(page).getByRole('button', { name: 'Add an add-on' }).click();
  await expect(main(page).getByRole('button', { name: 'Remove Pin set' })).toBeVisible();
  await expect(
    main(page).getByRole('button', { name: 'Picture for Niqab' }).locator('img'),
  ).toBeVisible();
  await expectAccessible(page);
  await save(page).click();
  await expect(savedSheet(page)).toBeVisible();
  const [body] = created(log);
  const photo = (body?.photos as { mediaId: string }[])[0]?.mediaId;
  const groups = body?.modifierGroups as { options: { imageId: string | null }[] }[];
  expect(body?.modifierGroups).toEqual([
    {
      name: 'Add-ons',
      minSelect: 0,
      maxSelect: 3,
      options: [
        { name: 'Niqab', priceChange: 150, isDefault: false, imageId: photo },
        {
          name: 'Pin set',
          priceChange: 60,
          isDefault: false,
          imageId: expect.stringMatching(/^m-up-/),
        },
        { name: 'Undercap', priceChange: 0, isDefault: false, imageId: null },
      ],
    },
  ]);
  expect(groups[0]?.options[1]?.imageId).not.toBe(photo);
});

test('more settings: each row its own sheet, never the long editor; Full editor at the foot', async ({
  page,
}) => {
  const log = await open(page);
  await named(page);
  await main(page)
    .getByRole('button', { name: /^Stock unit/ })
    .click();
  const unit = page.getByRole('dialog', { name: 'Stock unit' });
  await unit.getByRole('radio', { name: 'kg', exact: true }).click();
  await unit.getByRole('button', { name: 'OK' }).click();
  await expect(main(page).getByRole('button', { name: /^Stock unit kg/ })).toBeVisible();
  await main(page)
    .getByRole('button', { name: /^Weight/ })
    .click();
  const weight = page.getByRole('dialog', { name: 'Weight' });
  await weight.getByLabel('Weight (kg)').fill('0.5');
  await weight.getByRole('button', { name: 'OK' }).click();
  await expect(main(page).getByRole('button', { name: /^Weight 0\.5 kg/ })).toBeVisible();
  await main(page)
    .getByRole('button', { name: /^SKU and barcode/ })
    .click();
  const sku = page.getByRole('dialog', { name: 'SKU and barcode' });
  await sku.getByLabel('SKU').fill('PJ-1');
  await sku.getByRole('button', { name: 'OK' }).click();
  await main(page)
    .getByRole('button', { name: /^Size chart/ })
    .click();
  await expect(page.getByRole('dialog', { name: /Size chart/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await main(page).getByRole('switch', { name: 'Show in the shop' }).click();
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
  // Decision D: the quiet Full editor at the foot opens today's long form, with what was typed.
  await main(page).getByRole('button', { name: 'Full editor' }).click();
  await expect(main(page).getByRole('radio', { name: 'Combo pack' })).toBeVisible();
  await expect(main(page).getByLabel('Name', { exact: true })).toHaveValue('Panjabi');
  await save(page).click();
  await expect(savedSheet(page)).toBeVisible();
  expect(created(log)[0]).toMatchObject({
    stockUnit: 'kg',
    weightKg: 0.5,
    active: false,
    variants: [expect.objectContaining({ sku: 'PJ-1' }) as unknown],
  });
});

test('the fee on top: what Save takes and the credits; short, it says so with Top up', async ({
  page,
}) => {
  await open(page, '/products/new', payg('500.00'));
  await expect(main(page)).toContainText('Saving it takes 1,000 credits. You have 50,000 credits.');
  await expectAccessible(page);

  await open(page, '/products/new', payg('0.50'));
  await expect(main(page)).toContainText('A new product costs 1,000 credits.');
  await expect(main(page)).toContainText('You have 50 credits');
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
  await expect(main(page).getByRole('button', { name: /^Stock Not set/ })).toBeVisible();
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

test('oe-first: a brand-new shop lands on the add form as any visit shows it, with no link card (§7.9)', async ({
  page,
}) => {
  await open(page, '/products/new?first=1', DAY_ONE);
  await expect(main(page).getByLabel('Name', { exact: true })).toBeVisible();
  // ONBOARDING-FLOW-DESIGN §7.9 (the owner, 2026-12-03): the link card, Copy, See your shop and the install row were
  // redundant after the tour; the part-3 tutorial heads the form instead (tutorials.spec.ts), Home keeps the card.
  await expect(main(page).getByText('Your shop', { exact: true })).toHaveCount(0);
  await expect(main(page).getByRole('link', { name: 'See your shop' })).toHaveCount(0);
  await expect(main(page).getByText('Install the app', { exact: true })).toHaveCount(0);
  // The address drops ?first=1, so older links keep working and Back or a reload is the plain form.
  await expect(page).toHaveURL(`/${SLUG}/products/new`);
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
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
