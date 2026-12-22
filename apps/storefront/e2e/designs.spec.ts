import { expect, type Page, test } from '@playwright/test';
import type { CartLine } from '../src/lib/cart/cart-store';
import { makeChoices } from './support/choices';
import {
  designed,
  designedVariant,
  designId,
  designPhoto,
  eidCombo,
  hijab,
  panjabi,
} from './support/fixtures';
import { alertOn, fillOrderForm, hijabLine, openShop, panjabiLine, seedCart } from './support/shop';

// PHOTO-DESIGNS-PLAN §2 on the storefront (STOREFRONT-DESIGN §7f): a product's photos are its designs, chosen by tapping a
// photo, never by a name; the order, the cart and every page after keep that design's photo; the quantity says its unit;
// the cart's trash button and its undo; the highest delivery charge until the address is known.

// ONE-ROW-DESIGNS (the owner, 2026-12-20): one cell per design in the row under the photo, no title over it.
const cards = (page: Page) => page.locator('.pp-drow .pp-dbtn:not(.vid)');
const row = (page: Page) => page.locator('.pp-drow');
const mainPhoto = (page: Page) => page.locator('.gallery .main img');
const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).filter({ visible: true }).last();
const size = (page: Page, name: string) =>
  page.locator('.buy .vals[aria-label="Size"]').getByRole('button', { name, exact: true });
const cartLines = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('lytro-cart') ?? '[]') as CartLine[]);
const withDesigns =
  (extra: Parameters<typeof designed>[1] = {}) =>
  () => ({
    products: [designed('en', extra), panjabi('en')],
  });

/** Swipes the gallery's photo with a finger, from one side to the other. */
async function swipe(page: Page, from: number, to: number) {
  await page.locator('.gallery .main').evaluate(
    (frame, { start, end }) => {
      const touch = (x: number) =>
        new Touch({ identifier: 1, target: frame, clientX: x, clientY: 200 });
      frame.dispatchEvent(
        new TouchEvent('touchstart', {
          touches: [touch(start)],
          changedTouches: [touch(start)],
          bubbles: true,
        }),
      );
      frame.dispatchEvent(
        new TouchEvent('touchend', { touches: [], changedTouches: [touch(end)], bubbles: true }),
      );
    },
    { start: from, end: to },
  );
}

test.describe('choosing a design by its photo (PD-4, PD-5, PD-17)', () => {
  test('offers one cell per design in the row under the photo, its cover, nothing chosen and no title', async ({
    page,
  }) => {
    const shop = await openShop(page, withDesigns());
    await page.goto(shop.url('/p/irani-burka'));
    // Batch 4 (the owner: "no stock info"): the switched-off design (photo 5) isn't shown at all; design 2's two photos
    // are one cell, its cover.
    await expect(cards(page)).toHaveCount(4);
    for (const [at, photo] of [1, 2, 4, 6].entries()) {
      await expect(cards(page).nth(at)).toHaveAttribute('aria-label', `Photo ${String(photo)}`);
    }
    await expect(cards(page).and(page.locator('[aria-checked="true"]'))).toHaveCount(0);
    // The separate design cards are gone; no title, number, "Design" or stock word for the shopper.
    await expect(page.locator('.pcards')).toHaveCount(0);
    await expect(page.locator('.pdp')).not.toContainText('Design');
    await expect(page.locator('.buy')).not.toContainText('Sold out');
    await expect(cards(page).nth(0)).toHaveText('');
    await expect(page.locator('.buy .opt .lb').first()).toContainText('Size');
  });

  test("a tapped photo chooses its design, the gallery shows it, and the cart keeps the design's cover", async ({
    page,
  }) => {
    const shop = await openShop(page, withDesigns());
    await page.goto(shop.url('/p/irani-burka'));
    // The second design, by its cover.
    await cards(page).nth(1).click();
    await expect(cards(page).nth(1)).toHaveAttribute('aria-checked', 'true');
    await expect(cards(page).nth(1)).toHaveClass(/\bon\b/);
    await expect(mainPhoto(page)).toHaveAttribute('src', designPhoto(1));
    await size(page, 'L').click();
    await button(page, 'Add to cart').click();
    await expect(page.locator('.hdr .badge')).toHaveText('1');
    const [line] = await cartLines(page);
    expect(line?.variantId).toBe(designedVariant(2, 'L'));
    expect(line?.image).toBe(designPhoto(1));
    expect(line?.choice).toBe('L');
  });

  test('buying before choosing rings the row red and says so, as an input error, until a design is picked', async ({
    page,
  }) => {
    const shop = await openShop(page, withDesigns());
    await page.goto(shop.url('/p/irani-burka'));
    await page.locator('.scroll').evaluate((scroller) => {
      scroller.scrollTo({ top: scroller.scrollHeight });
    });
    await button(page, 'Add to cart').click();
    await expect(row(page)).toHaveClass(/\bbad\b/);
    await expect(row(page)).toBeInViewport();
    await expect(page.getByRole('alert').filter({ hasText: 'Select a design' })).toBeVisible();
    await expect(button(page, 'Add to cart')).toBeEnabled();
    expect(await cartLines(page)).toEqual([]);
    if (test.info().project.name === 'desktop') {
      // The one product page (SB-31): ordering before choosing says it too, beside the row on a computer.
      await page.getByRole('button', { name: 'Confirm order' }).click();
      await expect(page.locator('.buy .pp-cerr.wide')).toBeVisible();
      expect(new URL(page.url()).pathname).toBe('/p/designed');
    }
    expect(await cartLines(page)).toEqual([]);
    // A tap on a design clears it.
    await cards(page).nth(0).click();
    await expect(row(page)).not.toHaveClass(/\bbad\b/);
    await expect(page.getByRole('alert').filter({ hasText: 'Select a design' })).toHaveCount(0);
  });

  test('a design and a size both left out: both red, the page at the first, each clearing on its own', async ({
    page,
  }) => {
    const shop = await openShop(page, withDesigns());
    await page.goto(shop.url('/p/irani-burka'));
    await button(page, 'Add to cart').click();
    await expect(row(page)).toHaveClass(/\bbad\b/);
    await expect(page.locator('.buy .opt.bad')).toContainText('Select Size');
    await cards(page).nth(0).click();
    await expect(row(page)).not.toHaveClass(/\bbad\b/);
    await expect(page.locator('.buy .opt.bad')).toContainText('Select Size');
    await size(page, 'M').click();
    await expect(page.locator('.buy .opt.bad')).toHaveCount(0);
  });

  test('swiping the gallery goes round, past the last to the first, and never chooses (PD-5)', async ({
    page,
  }) => {
    test.skip(test.info().project.name !== 'phone', 'a finger swipes on a phone');
    const shop = await openShop(page, withDesigns());
    await page.goto(shop.url('/p/irani-burka'));
    await expect(mainPhoto(page)).toHaveAttribute('src', designPhoto(0));
    await swipe(page, 100, 300);
    await expect(mainPhoto(page)).toHaveAttribute('src', designPhoto(5));
    await expect(cards(page).and(page.locator('[aria-checked="true"]'))).toHaveCount(0);
    // Batch 4: the switched-off design's cell isn't shown, so photo 6's design is the fourth cell.
    await cards(page).nth(3).click();
    await swipe(page, 300, 100);
    await expect(mainPhoto(page)).toHaveAttribute('src', designPhoto(0));
    await expect(cards(page).nth(3)).toHaveAttribute('aria-checked', 'true');
  });

  test('the arrows go round every photo both ways and never choose; the cell on show is outlined (the owner, 2026-12-20)', async ({
    page,
  }) => {
    const shop = await openShop(page, withDesigns());
    await page.goto(shop.url('/p/irani-burka'));
    const next = page.locator('.gallery .pp-arw.r');
    const prev = page.locator('.gallery .pp-arw.l');
    await expect(next).toBeVisible();
    await expect(page.locator('.pp-count')).toHaveText('1 / 6');
    // Past the last, the first; before the first, the last.
    await prev.click();
    await expect(mainPhoto(page)).toHaveAttribute('src', designPhoto(5));
    await expect(page.locator('.pp-count')).toHaveText('6 / 6');
    await next.click();
    await expect(mainPhoto(page)).toHaveAttribute('src', designPhoto(0));
    // Design 2 picked; browsing to design 3's photo keeps the pick and outlines design 3's cell only.
    await cards(page).nth(1).click();
    await expect(mainPhoto(page)).toHaveAttribute('src', designPhoto(1));
    await next.click();
    await next.click();
    await expect(mainPhoto(page)).toHaveAttribute('src', designPhoto(3));
    await expect(cards(page).nth(1)).toHaveAttribute('aria-checked', 'true');
    await expect(cards(page).nth(2)).toHaveClass(/\bview\b/);
    await expect(cards(page).nth(2)).toHaveAttribute('aria-checked', 'false');
    if (test.info().project.name === 'desktop') {
      // The keyboard's arrows on the photo do the same.
      await page.locator('.gallery .main').focus();
      await page.keyboard.press('ArrowRight');
      await expect(mainPhoto(page)).toHaveAttribute('src', designPhoto(4));
      await page.keyboard.press('ArrowLeft');
      await expect(mainPhoto(page)).toHaveAttribute('src', designPhoto(3));
    }
    await expect(cards(page).nth(1)).toHaveAttribute('aria-checked', 'true');
  });

  test('a product without designs keeps plain thumbnails, with the same arrows', async ({
    page,
  }) => {
    const shop = await openShop(page, () => ({ products: [panjabi('en')] }));
    await page.goto(shop.url('/p/cotton-panjabi'));
    await expect(page.locator('.pp-drow')).toHaveCount(0);
    const photos = await page.locator('.pp .thumbs button').count();
    if (photos > 1) {
      await expect(page.locator('.gallery .pp-arw.r')).toBeVisible();
    } else {
      await expect(page.locator('.gallery .pp-arw')).toHaveCount(0);
    }
  });

  test('a product with one design shows no cards, and that design is chosen (PD-12)', async ({
    page,
  }) => {
    const shop = await openShop(page, withDesigns({ designs: [1, 1] }));
    await page.goto(shop.url('/p/irani-burka'));
    await expect(page.locator('.pp-drow')).toHaveCount(0);
    // Only the size is left to choose: no word about a design.
    await button(page, 'Add to cart').click();
    await expect(alertOn(page)).toHaveText('Select Size');
    await size(page, 'S').click();
    await button(page, 'Add to cart').click();
    await expect(page.locator('.hdr .badge')).toHaveText('1');
    const [line] = await cartLines(page);
    expect(line?.variantId).toBe(designedVariant(1, 'S'));
    expect(line?.image).toBe(designPhoto(0));
  });

  // PD-24 and DC-3, amended by the owner 2026-12-21: a link shows the design it names and chooses nothing.
  for (const [what, query] of [
    ["a variant's", `v=${designedVariant(2, 'XL')}`],
    ["a design card's", `d=${designId(2)}`],
  ] as const) {
    test(`${what} link opens the gallery on that design's photo, its cell outlined, nothing ticked`, async ({
      page,
    }) => {
      const shop = await openShop(page, withDesigns());
      await page.goto(shop.url(`/p/irani-burka?${query}`));
      await expect(mainPhoto(page)).toHaveAttribute('src', designPhoto(1));
      await expect(cards(page).nth(1)).toHaveClass(/\bview\b/);
      await expect(cards(page).and(page.locator('[aria-checked="true"]'))).toHaveCount(0);
      await expect(page.locator('.buy .vals [aria-pressed="true"]')).toHaveCount(0);
      await expect(page.locator('.side .cl')).toHaveCount(0);
      // Ordering says what is left out, the shown design included.
      await button(page, 'Add to cart').click();
      await expect(row(page)).toHaveClass(/\bbad\b/);
      expect(await cartLines(page)).toEqual([]);
    });
  }

  test("a combo's choice offers a design by its photo, never its name (ATR-20)", async ({
    page,
  }) => {
    const shop = await openShop(page, () => {
      const combo = eidCombo('en');
      const [part, ...rest] = combo.product.combo?.parts ?? [];
      if (!part || !combo.product.combo) throw new Error('the combo has a choice part');
      const photo = { id: 'cover', urls: { main: designPhoto(1), thumbnail: designPhoto(1) } };
      const parts = [
        { ...part, variants: part.variants.map((each) => ({ ...each, image: photo })) },
        ...rest,
      ];
      return {
        products: [
          { ...combo, product: { ...combo.product, combo: { ...combo.product.combo, parts } } },
        ],
      };
    });
    await page.goto(shop.url('/p/eid-combo'));
    const chip = page
      .locator('.combo .vals')
      .first()
      .getByRole('button', { name: 'M', exact: true });
    await expect(chip.locator('img')).toHaveAttribute('src', designPhoto(1));
  });
});

test.describe('the chosen design after ordering (PD-6, PD-7)', () => {
  test("checkout, the order sent, the confirmation and tracking all carry the design's cover and no name", async ({
    page,
  }) => {
    const shop = await openShop(page, withDesigns());
    await page.goto(shop.url('/p/irani-burka'));
    await cards(page).nth(1).click();
    await size(page, 'M').click();
    await button(page, 'Add to cart').click();
    await page.goto(shop.url('/checkout'));
    const summary = page.locator('.side .cl').first();
    await expect(summary.locator('img')).toHaveAttribute('src', designPhoto(1));
    await expect(summary).toContainText('M × 1 piece');
    await expect(page.locator('.side')).not.toContainText('Design');
    await fillOrderForm(page);
    await page.getByRole('button', { name: 'Place order · cash on delivery' }).click();
    await page.waitForURL('**/order/K7F2M9QX');
    const { orders } = await shop.sent();
    const items = orders[0]?.body['items'] as { variantId: string }[];
    expect(items.map((item) => item.variantId)).toEqual([designedVariant(2, 'M')]);

    const placed = page.locator('.placed .cl').first();
    await expect(placed.locator('img')).toHaveAttribute('src', designPhoto(1));
    await expect(placed).toContainText('M × 1 piece');
    await expect(page.locator('.placed')).not.toContainText('Design');

    await page.goto(shop.url('/track/K7F2M9QX'));
    const tracked = page.locator('.side .cl').first();
    await expect(tracked.locator('img')).toHaveAttribute('src', designPhoto(1));
    await expect(tracked).toContainText('M × 1 piece');
    await expect(page.locator('.side')).not.toContainText('Design');
  });
});

// The owner, 2026-11-25 (pp-page beside Bonik): on a phone the photo, its thumbnails and the product's name all show in
// the first screen, above the order bar, and the photo shows whole.
for (const [width, height] of [
  [320, 616],
  [360, 740],
] as const) {
  test(`on a ${String(width)} x ${String(height)} phone the photo, thumbnails and name show at once`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    const shop = await openShop(page, withDesigns());
    await page.goto(shop.url('/l/irani-burka'));
    const photo = await page.locator('.pp .gallery .main').boundingBox();
    const thumbs = await page.locator('.pp .thumbs').boundingBox();
    const name = await page.locator('.pp h1').boundingBox();
    const bar = await page.locator('.buybar').boundingBox();
    expect(photo && thumbs && name && bar).toBeTruthy();
    if (!photo || !thumbs || !name || !bar) return;
    expect(photo.height).toBeLessThanOrEqual(photo.width + 1);
    expect(thumbs.y + thumbs.height).toBeLessThanOrEqual(bar.y);
    expect(name.y + name.height).toBeLessThanOrEqual(bar.y);
    await expect(page.locator('.pp .gallery .main img').first()).toHaveCSS('object-fit', 'contain');
  });
}

test.describe('the landing page (PD-4, PD-6, PD-25)', () => {
  test('takes a design by its photo, shows its cover in the summary, and the charge of the choice', async ({
    page,
  }) => {
    const shop = await openShop(page, withDesigns());
    await page.goto(shop.url('/l/irani-burka'));
    await page.getByRole('button', { name: 'Confirm order' }).click();
    await expect(row(page)).toHaveClass(/\bbad\b/);
    await cards(page).nth(2).click();
    await size(page, 'S').click();
    const summary = page.locator('.side .cl');
    await expect(summary.locator('img')).toHaveAttribute('src', designPhoto(3));
    // The option named in bold as the seller typed it, never the design's name (PD-6; the owner, 2026-11-27).
    await expect(summary.locator('.vr')).toHaveText('Size: S × 1 piece');
    await expect(summary.locator('.vr b')).toHaveText(['Size:']);
    const delivery = page.locator('.side .sum .r').nth(1);
    // ONBOARDING-FLOW-DESIGN §7.2: outside from the start, its charge exact; inside chosen, the total follows.
    await expect(delivery).toContainText('Delivery · Outside Dhaka');
    await expect(delivery).toContainText('৳130');
    await expect(page.locator('.side .sum')).not.toContainText('Choose your thana');
    await expect(page.locator('.side .sum .r.total .price')).toHaveText('৳1,380');
    await fillOrderForm(page);
    await expect(delivery).toContainText('৳70');
    await expect(page.locator('.side .sum .r.total .price')).toHaveText('৳1,320');
    await page.getByRole('button', { name: 'Confirm order' }).click();
    await expect(page.getByText('Thank you! Your order is placed')).toBeVisible();
    const { orders } = await shop.sent();
    const items = orders[0]?.body['items'] as { variantId: string }[];
    expect(items.map((item) => item.variantId)).toEqual([designedVariant(3, 'S')]);
    await expect(page.locator('.placed .cl img')).toHaveAttribute('src', designPhoto(3));
  });
});

test.describe('the order summary before a design or size is picked (batch 4)', () => {
  // The owner, 2026-12-02 ("YES FIX IT"): never "Item total ৳0"; the page's own price × the quantity until a pick.
  const summary = (page: Page) =>
    page.locator('.side .card2 .sum').filter({ visible: true }).first();
  const taka = (text: string) => Number(text.replace(/[^\d]/g, ''));
  const priced =
    (min: string, max: string, design1: string | null = null) =>
    () => {
      const fixture = designed('en');
      return {
        products: [
          {
            ...fixture,
            product: {
              ...fixture.product,
              minPrice: min,
              maxPrice: max,
              variants: fixture.product.variants.map((variant) =>
                design1 !== null && variant.optionIds.includes('designed-design-1')
                  ? { ...variant, price: design1 }
                  : variant,
              ),
            },
          },
          panjabi('en'),
        ],
      };
    };

  test('one price: that price, then × the quantity, with delivery in the total', async ({
    page,
  }) => {
    const shop = await openShop(page, priced('1250.00', '1250.00'));
    await page.goto(shop.url('/p/irani-burka'));
    const rows = summary(page).locator('.r');
    await expect(rows.first()).toContainText('৳1,250');
    await expect(rows.first()).not.toContainText('from');
    const delivery = taka(await rows.nth(1).locator('span').last().innerText());
    await expect(summary(page).locator('.r.total')).toContainText(
      `৳${(1250 + delivery).toLocaleString('en-US')}`,
    );
    await page.locator('.buy .qty').first().getByRole('button', { name: '+' }).click();
    await expect(rows.first()).toContainText('৳2,500');
  });

  test('prices that differ: the lowest, "from", until a pick names the real one', async ({
    page,
  }) => {
    const shop = await openShop(page, priced('1100.00', '1250.00', '1100.00'));
    await page.goto(shop.url('/p/irani-burka'));
    const rows = summary(page).locator('.r');
    await expect(rows.first()).toContainText('from ৳1,100');
    await expect(summary(page).locator('.r.total')).toContainText('from');
    // The second design, size M: its own price, no "from".
    await cards(page).nth(1).click();
    await size(page, 'M').click();
    await expect(rows.first()).toContainText('৳1,250');
    await expect(rows.first()).not.toContainText('from');
  });
});

test.describe('the quantity says its unit (PD-19, UOM-05)', () => {
  test('on the product page and in the cart, in English', async ({ page }) => {
    const shop = await openShop(page, withDesigns());
    await page.goto(shop.url('/p/cotton-panjabi'));
    const stepper = page.locator('.buy .qty').first();
    await expect(stepper).toContainText('1 piece');
    await stepper.getByRole('button', { name: '+' }).click();
    await expect(stepper).toContainText('2 pieces');
    await makeChoices(page);
    await button(page, 'Add to cart').click();
    await page.goto(shop.url('/cart'));
    await expect(page.getByRole('dialog').locator('.cl .qty')).toContainText('2 pieces');
  });

  test('and in Bangla, one word whatever the count', async ({ page }) => {
    const shop = await openShop(page, (language) => ({ products: [panjabi(language)] }), 'bn');
    await page.goto(shop.url('/p/cotton-panjabi'));
    await expect(page.locator('.buy .qty').first()).toContainText('1 পিস');
  });
});

test.describe('the cart (PD-21, PD-25, PD-26)', () => {
  const held = (): CartLine[] => [
    panjabiLine(),
    {
      variantId: designedVariant(2, 'L'),
      productSlug: 'irani-burka',
      name: 'Cotton Panjabi',
      choice: 'L',
      price: '1250.00',
      image: designPhoto(1),
      quantity: 1,
    },
    hijabLine(),
  ];

  test('each line has its photo and a trash button beside its quantity; removing says so, with Undo', async ({
    page,
  }) => {
    // The hijab is sold here too: a line for something no longer sold leaves the cart quietly (batch 4).
    const shop = await openShop(page, () => ({
      products: [designed('en'), panjabi('en'), hijab('en')],
    }));
    await seedCart(page, held());
    await page.goto(shop.url('/cart'));
    const cart = page.getByRole('dialog');
    const lines = cart.locator('.cl');
    await expect(lines).toHaveCount(3);
    await expect(lines.nth(1).locator('img.th')).toHaveAttribute('src', designPhoto(1));
    const trash = lines.nth(1).locator('.qrm').getByRole('button', { name: 'Remove' });
    await expect(lines.nth(1).locator('.qrm .qty')).toBeVisible();
    const box = await trash.boundingBox();
    expect(box?.width).toBeCloseTo(34, 0);
    expect(box?.height).toBeCloseTo(34, 0);
    await expect(cart.getByText('Remove', { exact: true })).toHaveCount(0);

    await trash.click();
    await expect(lines).toHaveCount(2);
    const toast = page.getByRole('status').filter({ hasText: 'Removed from your cart' });
    await expect(toast).toBeVisible();
    await toast.getByRole('button', { name: 'Undo' }).click();
    await expect(lines).toHaveCount(3);
    expect((await cartLines(page)).map((line) => line.variantId)).toEqual(
      held().map((line) => line.variantId),
    );

    await lines.nth(0).getByRole('button', { name: 'Remove' }).click();
    await expect(toast).toBeVisible();
    await expect(toast).toBeHidden({ timeout: 7000 });
    await expect(lines).toHaveCount(2);
  });

  test("shows the shop's highest charge and one total until the address is set, then the exact one", async ({
    page,
  }) => {
    const shop = await openShop(page, withDesigns());
    await seedCart(page, [panjabiLine()]);
    await page.goto(shop.url('/cart'));
    const cart = page.getByRole('dialog');
    // ONBOARDING-FLOW-DESIGN §7.2: outside until the shopper says inside, in the cart's own sheet.
    await expect(cart.locator('.sum .r').nth(1)).toContainText('Outside Dhaka');
    await expect(cart.locator('.sum .r').nth(1)).toContainText('৳130');
    await expect(cart.locator('.sum .r.total .price')).toHaveText('৳1,380');
    await cart.locator('.sum .r').nth(1).getByRole('button', { name: 'change' }).click();
    const sheet = page.getByRole('dialog', { name: 'Delivery to' });
    await expect(sheet.getByLabel('District')).toHaveCount(0);
    await sheet.locator('.dw-zone').first().click();
    await sheet.getByRole('button', { name: 'Done' }).click();
    await expect(cart.getByText('Delivery · Dhaka city')).toBeVisible();
    await expect(cart.locator('.sum .r.total .price')).toHaveText('৳1,320');
  });

  test('asks inside or outside on the product page, never a district or thana (ONBOARDING §7.2)', async ({
    page,
  }) => {
    // The one product page (SB-31): the order form asks where it goes, outside from the start.
    const shop = await openShop(page, withDesigns());
    await page.goto(shop.url('/p/cotton-panjabi'));
    await expect(page.getByLabel('District')).toHaveCount(0);
    await expect(page.locator('.pp-form .dw-zone')).toHaveText([
      'Dhaka city৳70',
      'Outside Dhaka৳130',
    ]);
    await expect(page.locator('.pp-form .dw-zone').nth(1)).toHaveClass(/\bon\b/);
    await expect(page.getByLabel('Delivery address')).toHaveAttribute(
      'placeholder',
      'House/road, area, thana, district',
    );
    await expect(page.locator('.sum')).not.toContainText('Choose your thana');
  });
});

test.describe("the gallery's shape (PD-18, PD-28)", () => {
  test("takes the first photo's shape, and on a computer the window's height", async ({ page }) => {
    const shop = await openShop(page, withDesigns());
    await page.goto(shop.url('/p/irani-burka'));
    const frame = await page.locator('.gallery .main').boundingBox();
    if (!frame) throw new Error('the gallery is drawn');
    const computer = test.info().project.name === 'desktop';
    if (computer) expect(frame.width / frame.height).toBeCloseTo(2 / 3, 2);
    // On a phone the frame is capped (2026-11-25): never taller than square, so the thumbnails and name show at once.
    else expect(frame.height).toBeLessThanOrEqual(frame.width + 1);
    if (computer) {
      const window = page.viewportSize();
      expect(frame.height).toBeCloseTo(Math.min((window?.height ?? 0) - 150, 800), 0);
      expect(frame.y + frame.height).toBeLessThanOrEqual(window?.height ?? 0);
    }
    // A product whose photo sizes aren't known keeps the drawn 4:5.
    await page.goto(shop.url('/p/cotton-panjabi'));
    const plain = await page.locator('.gallery .main').boundingBox();
    if (computer) expect((plain?.width ?? 0) / (plain?.height ?? 1)).toBeCloseTo(0.8, 2);
    else expect(plain?.height ?? 0).toBeLessThanOrEqual((plain?.width ?? 0) + 1);
  });
});
