import { expect, type Page, test } from '@playwright/test';
import { chooseIn, makeChoices } from './support/choices';
import {
  designed,
  designedVariant,
  designId,
  eidCombo,
  frock,
  idOf,
  jacket,
  PACKING,
  panjabi,
  type ProductFixture,
} from './support/fixtures';
import { alertOn, deliveryRow, fillOrderForm, openShop } from './support/shop';

// The owner, 2026-12-21: "here initially all variants and design and add on is unselected, customer needs to choose each
// one explicitly so that he knows what he orders" (docs/ONE-ROW-DESIGNS.md §9). Nothing is picked when a product's page
// opens, whatever its link or the seller's defaults; a single value counts as chosen; whatever is left out says so, all
// at once; and until all is picked the page shows its own price and charge, naming nothing the shopper didn't choose.

const CARD = idOf('card-default');
/** An optional add-on the seller marked as a default, ৳50 on the price if it were taken. */
const DEFAULTED = {
  id: idOf('defaulted'),
  name: 'Extras',
  minSelect: 0,
  maxSelect: 2,
  options: [
    { id: CARD, name: 'Gift wrap', priceChange: '50.00', isDefault: true },
    { id: idOf('card-2'), name: 'Card', priceChange: '20.00', isDefault: false },
  ],
};
/** Must be picked, and the seller marked one: still the shopper's to pick. */
const REQUIRED = {
  ...PACKING,
  options: PACKING.options.map((option, at) => ({ ...option, isDefault: at === 0 })),
};

const withGroups = (
  fixture: ProductFixture,
  modifierGroups: ProductFixture['product']['modifierGroups'],
): ProductFixture => ({ ...fixture, product: { ...fixture.product, modifierGroups } });

const row = (page: Page) => page.locator('.pp-drow');
const cells = (page: Page) => page.locator('.pp-drow .pp-dbtn');
const picked = (page: Page) =>
  page.locator('.pp').locator('[aria-pressed="true"], [aria-checked="true"]');
const sizes = (page: Page) => page.locator('.buy .vals[aria-label="Size"]').first();
const summaryLines = (page: Page) => page.locator('.side .cl');
const rowOf = (page: Page, text: string) => page.locator('.side .sum .r', { hasText: text });
const cartCount = (page: Page) => page.locator('.hdr .badge');
const addButton = (page: Page) =>
  page.getByRole('button', { name: 'Add to cart' }).filter({ visible: true }).last();

/** Order, as this screen has it: the phone's sticky bar, the form's own button on a computer. */
const orderButton = (page: Page) =>
  test.info().project.name === 'phone'
    ? page.locator('.buybar').getByRole('button', { name: 'Order now' })
    : page.getByRole('button', { name: 'Confirm order' });

test.describe('nothing is picked when the page opens', () => {
  for (const path of ['/p/irani-burka', '/l/irani-burka']) {
    test(`${path}: no design, size or add-on, the seller's defaults included`, async ({ page }) => {
      const shop = await openShop(page, () => ({
        products: [withGroups(designed('en'), [DEFAULTED, REQUIRED])],
      }));
      await page.goto(shop.url(path));
      await expect(cells(page)).toHaveCount(4);
      await expect(page.locator('.buy .radio')).toHaveCount(4);
      await expect(picked(page)).toHaveCount(0);
      await expect(page.locator('.buy .opt .lb').first()).toHaveText(/^Size: —/);
      // Quantity 1 and the delivery zone stay as they were.
      await expect(page.locator('.buy .qty')).toContainText('1 piece');
      await expect(deliveryRow(page, 'outside')).toHaveClass(/\bon\b/);
      // Nothing red before the shopper tries.
      await expect(alertOn(page)).toHaveCount(0);
    });
  }

  test('a single size counts as chosen and shows so; it goes in the cart as it is', async ({
    page,
  }) => {
    const shop = await openShop(page, () => ({ products: [jacket('en')] }));
    await page.goto(shop.url('/p/denim-jacket'));
    await expect(sizes(page).getByRole('button', { name: 'M', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(summaryLines(page)).toContainText('Size: M');
    await addButton(page).click();
    await expect(cartCount(page)).toHaveText('1');
  });

  test('one design left on sale counts as chosen: its cell ticked, its photo shown', async ({
    page,
  }) => {
    const shop = await openShop(page, () => {
      const fixture = designed('en');
      const variants = fixture.product.variants.map((variant) => ({
        ...variant,
        available: variant.optionIds.includes(designId(3)),
      }));
      return { products: [{ ...fixture, product: { ...fixture.product, variants } }] };
    });
    await page.goto(shop.url('/p/irani-burka'));
    await expect(cells(page)).toHaveCount(1);
    await expect(cells(page)).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('.pp-count')).toHaveText('4 / 6');
    await orderButton(page).click();
    await expect(alertOn(page)).toHaveText('Select Size');
  });
});

test.describe('an add-on nobody ticked', () => {
  test('is never priced or ordered, though the seller marked it a default: the order names its group empty', async ({
    page,
  }) => {
    const shop = await openShop(page, () => ({
      products: [withGroups(frock('en'), [DEFAULTED])],
    }));
    await page.goto(shop.url('/p/kids-frock'));
    await expect(page.getByRole('checkbox', { name: /Gift wrap/ })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    // The frock is ৳690, alone from the first paint: the opening estimate took no default either.
    await expect(rowOf(page, 'Item total')).toContainText('৳690');
    await expect(rowOf(page, 'Total').last()).toContainText('৳820');
    await fillOrderForm(page);
    await expect(rowOf(page, 'Item total')).toContainText('৳690');
    await page.getByRole('button', { name: 'Confirm order' }).click();
    await expect(
      page.getByRole('heading', { name: 'Thank you! Your order is placed' }),
    ).toBeVisible();
    const { orders } = await shop.sent();
    expect(orders[0]?.body['items']).toEqual([
      expect.objectContaining({ modifiers: [{ groupId: DEFAULTED.id, optionIds: [] }] }),
    ]);
    await expect(page.locator('body')).not.toContainText('+ Gift wrap');
  });

  test('is ordered once ticked, and leaves the price again unticked', async ({ page }) => {
    const shop = await openShop(page, () => ({
      products: [withGroups(frock('en'), [DEFAULTED])],
    }));
    await page.goto(shop.url('/p/kids-frock'));
    const wrap = page.getByRole('checkbox', { name: /Gift wrap/ });
    await wrap.click();
    await expect(rowOf(page, 'Item total')).toContainText('৳740');
    await wrap.click();
    await expect(rowOf(page, 'Item total')).toContainText('৳690');
    await wrap.click();
    await fillOrderForm(page);
    await expect(rowOf(page, 'Item total')).toContainText('৳740');
    await page.getByRole('button', { name: 'Confirm order' }).click();
    await expect(
      page.getByRole('heading', { name: 'Thank you! Your order is placed' }),
    ).toBeVisible();
    const { orders } = await shop.sent();
    expect(orders[0]?.body['items']).toEqual([
      expect.objectContaining({ modifiers: [{ groupId: DEFAULTED.id, optionIds: [CARD] }] }),
    ]);
  });
});

test.describe('everything left out says so at once', () => {
  test('a design, a size and a required add-on: all red, the page at the first, each clearing as it is picked', async ({
    page,
  }) => {
    const shop = await openShop(page, () => ({
      products: [withGroups(designed('en'), [REQUIRED])],
    }));
    await page.goto(shop.url('/p/irani-burka'));
    await fillOrderForm(page);
    await orderButton(page).click();

    const design = page.getByRole('alert').filter({ hasText: 'Select a design', visible: true });
    const addOn = page.locator('.buy .ao-err');
    const size = page.locator('.buy .opt.bad .pp-cerr');
    await expect(row(page)).toHaveClass(/\bbad\b/);
    await expect(design).toHaveText('Select a design');
    await expect(addOn).toHaveText('Pick one');
    await expect(size).toHaveText('Select Size');
    // The first one, top to bottom: the design row.
    await expect(row(page)).toBeInViewport();

    await page.getByRole('radio', { name: /Plain/ }).click();
    await expect(addOn).toHaveCount(0);
    await expect(design).toBeVisible();
    await expect(size).toBeVisible();
    await cells(page).nth(1).click();
    await expect(row(page)).not.toHaveClass(/\bbad\b/);
    await expect(design).toHaveCount(0);
    await expect(size).toBeVisible();
    // With the design picked, the page goes to the size.
    await orderButton(page).click();
    await expect(size).toBeInViewport();
    expect((await shop.sent()).requests).toBe(0);
    await sizes(page).getByRole('button', { name: 'L', exact: true }).click();
    await expect(size).toHaveCount(0);

    // Everything picked: the summary names it, and the same button orders exactly that.
    await expect(summaryLines(page)).toContainText('Size: L');
    await orderButton(page).click();
    await expect(
      page.getByRole('heading', { name: 'Thank you! Your order is placed' }),
    ).toBeVisible();
    expect((await shop.sent()).orders[0]?.body['items']).toEqual([
      {
        variantId: designedVariant(2, 'L'),
        quantity: 1,
        modifiers: [{ groupId: REQUIRED.id, optionIds: [idOf('plain')] }],
      },
    ]);
  });

  test('the form’s own button and Add to cart say the same', async ({ page }) => {
    const shop = await openShop(page, () => ({
      products: [withGroups(designed('en'), [REQUIRED])],
    }));
    for (const name of ['Confirm order', 'Add to cart']) {
      await page.goto(shop.url('/p/irani-burka'));
      const button = page.getByRole('button', { name }).filter({ visible: true }).first();
      await expect(button).toBeEnabled();
      await button.click();
      await expect(row(page)).toHaveClass(/\bbad\b/);
      await expect(page.locator('.buy .ao-err')).toBeVisible();
      await expect(page.locator('.buy .opt.bad')).toContainText('Select Size');
      await expect(cartCount(page)).toHaveCount(0);
    }
    expect((await shop.sent()).requests).toBe(0);
  });

  test('a further size or design opens empty, with the same errors, and no error before a try', async ({
    page,
  }) => {
    const shop = await openShop(page, () => ({ products: [designed('en')] }));
    await page.goto(shop.url('/p/irani-burka'));
    await makeChoices(page);
    await page.getByRole('button', { name: 'Add another size or design' }).click();
    const second = page.locator('.pp-line2');
    await expect(second.locator('.pcard')).not.toHaveCount(0);
    await expect(
      second.locator('[aria-checked="true"], [aria-pressed="true"]'),
      'nothing picked in it',
    ).toHaveCount(0);
    await expect(alertOn(page)).toHaveCount(0);
    // Only what is picked is in the summary.
    await expect(summaryLines(page)).toHaveCount(1);

    await fillOrderForm(page);
    await orderButton(page).click();
    await expect(second.locator('.opt.bad')).toHaveCount(2);
    await expect(second.locator('.pp-cerr')).toHaveText(['Select a design', 'Select Size']);
    await expect(second.locator('.pp-cerr').first()).toBeInViewport();
    // The first line is complete, so it says nothing.
    await expect(row(page)).not.toHaveClass(/\bbad\b/);
    expect((await shop.sent()).requests).toBe(0);

    await second.locator('.pcard').nth(1).click();
    await expect(second.locator('.pp-cerr')).toHaveText(['Select Size']);
    await chooseIn(second, { values: ['XL'] });
    await expect(second.locator('.pp-cerr')).toHaveCount(0);
    await expect(summaryLines(page)).toHaveCount(2);

    // One more, added after a try, starts with nothing red.
    await page.getByRole('button', { name: 'Add another size or design' }).click();
    await expect(second).toHaveCount(2);
    await expect(alertOn(page)).toHaveCount(0);
    await second.nth(1).getByRole('button', { name: 'Remove' }).click();

    await orderButton(page).click();
    await expect(
      page.getByRole('heading', { name: 'Thank you! Your order is placed' }),
    ).toBeVisible();
    const items = (await shop.sent()).orders[0]?.body['items'] as { variantId: string }[];
    expect(items.map((item) => item.variantId)).toEqual([
      designedVariant(1, 'M'),
      designedVariant(2, 'XL'),
    ]);
  });

  test("a combo's choices open empty, each piece saying so until it is picked", async ({
    page,
  }) => {
    const shop = await openShop(page, () => {
      const combo = eidCombo('en');
      const parts = (combo.product.combo?.parts ?? []).map((part) =>
        part.choice ? { ...part, quantity: '2.000' } : part,
      );
      return {
        products: [{ ...combo, product: { ...combo.product, combo: { saving: '170.00', parts } } }],
      };
    });
    await page.goto(shop.url('/p/eid-combo'));
    const pieces = page.locator('.combo .cunit');
    await expect(pieces).toHaveCount(2);
    await expect(pieces.locator('[aria-pressed="true"]')).toHaveCount(0);
    // The summary names what comes with it and no size.
    await expect(summaryLines(page)).toContainText('Check lungi');
    await expect(summaryLines(page)).not.toContainText('Cotton Panjabi S');

    await addButton(page).click();
    await expect(pieces.locator('.pp-cerr')).toHaveText(['Pick one', 'Pick one']);
    await expect(pieces.first()).toBeInViewport();
    await expect(cartCount(page)).toHaveCount(0);
    await pieces.nth(0).getByRole('button', { name: 'L', exact: true }).click();
    await expect(pieces.nth(0).locator('.pp-cerr')).toHaveCount(0);
    await expect(pieces.nth(1).locator('.pp-cerr')).toHaveText('Pick one');
    await pieces.nth(1).getByRole('button', { name: 'XL', exact: true }).click();
    await expect(pieces.locator('.pp-cerr')).toHaveCount(0);
    // A sold-out size is still struck through and can't be picked.
    await expect(pieces.nth(0).getByRole('button', { name: 'XXL' })).toBeDisabled();
    await addButton(page).click();
    await expect(cartCount(page)).toHaveText('1');
    await expect(summaryLines(page)).toContainText(
      'Cotton Panjabi L, Cotton Panjabi XL, Check lungi',
    );
  });
});

test.describe('before everything is picked', () => {
  test('the lowest price with "from", × the quantity; the charge follows inside and outside; nothing unpicked is named', async ({
    page,
  }) => {
    const shop = await openShop(page, () => {
      const fixture = designed('en');
      const variants = fixture.product.variants.map((variant) =>
        variant.optionIds.includes(designId(1)) ? { ...variant, price: '1100.00' } : variant,
      );
      return {
        products: [{ ...fixture, product: { ...fixture.product, minPrice: '1100.00', variants } }],
      };
    });
    await page.goto(shop.url('/p/irani-burka'));
    await expect(page.locator('.pricerow .price')).toHaveText('৳1,100');
    await expect(rowOf(page, 'Item total')).toContainText('from ৳1,100');
    await expect(rowOf(page, 'Delivery')).toContainText('৳130');
    await expect(page.locator('.side .r.total').last()).toContainText('from ৳1,230');
    await deliveryRow(page, 'inside').click();
    await expect(rowOf(page, 'Delivery')).toContainText('৳70');
    await expect(page.locator('.side .r.total').last()).toContainText('from ৳1,170');

    // The size alone picked: still the lowest, and no line that names a design nobody chose.
    await sizes(page).getByRole('button', { name: 'XL', exact: true }).click();
    await expect(rowOf(page, 'Item total')).toContainText('from ৳1,100');
    await expect(summaryLines(page)).toHaveCount(0);
    // The design too: its own price, and the line says what was picked.
    await cells(page).nth(1).click();
    await expect(rowOf(page, 'Item total')).toContainText('৳1,250');
    await expect(rowOf(page, 'Item total')).not.toContainText('from');
    await expect(summaryLines(page)).toContainText('Size: XL');
  });

  test('a pick that cannot go with another leaves that one to pick again, never moves it', async ({
    page,
  }) => {
    // White alone is sold in XXL.
    const shop = await openShop(page, () => ({
      products: [panjabi('en', { soldOutPairs: ['XXL Navy'] })],
    }));
    await page.goto(shop.url('/p/cotton-panjabi'));
    await makeChoices(page, { values: ['XXL', 'White'] });
    await expect(summaryLines(page)).toContainText('Size: XXL · Colour: White');
    await page
      .locator('.buy .vals[aria-label="Colour"]')
      .getByRole('button', { name: 'Navy' })
      .click();
    await expect(page.locator('.buy .opt .lb').first()).toHaveText(/^Size: —/);
    await expect(sizes(page).locator('[aria-pressed="true"]')).toHaveCount(0);
    await expect(summaryLines(page)).toHaveCount(0);
    await addButton(page).click();
    await expect(alertOn(page)).toHaveText('Select Size');
    await expect(cartCount(page)).toHaveCount(0);
  });
});
