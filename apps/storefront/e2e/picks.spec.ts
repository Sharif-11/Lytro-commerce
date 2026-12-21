import { AttributeDataType } from '@lytronix/validators/enums';
import { expect, type Page, test } from '@playwright/test';
import { chooseIn, makeChoices } from './support/choices';
import { EMBROIDER, GIFT_WRAP, idOf, PACKING, panjabi, WRAP } from './support/fixtures';
import {
  alertOn,
  fillOrderForm,
  hijabLine,
  openShop,
  panjabiLine,
  seedDelivery,
  seedCart,
} from './support/shop';

// MNU-01, MNU-02, ATR-08, CMB-09, SFT-05 (Slice 4.8e): what a shopper picks with a product, kept on its cart line, and the
// cart that checks it all against the shop.

const addButton = (page: Page) =>
  page.getByRole('button', { name: 'Add to cart' }).filter({ visible: true }).last();

async function openCart(page: Page) {
  await page.locator('.hdr').getByRole('button', { name: 'Cart' }).click();
  return page.getByRole('dialog');
}

test.describe('add-ons', () => {
  test('the add-ons stand before the size with no heading, the price joins the total, it stays on the line', async ({
    page,
  }) => {
    const shop = await openShop(page, (language) => ({
      products: [panjabi(language, { extra: { modifierGroups: [GIFT_WRAP] } })],
    }));
    await page.goto(shop.url('/p/cotton-panjabi'));
    // The owner, 2026-12-15 (`ao-pp`): no "Add-ons · group" heading and no rule line, right before the options.
    await expect(page.getByText('Add-ons · Gift wrap')).toHaveCount(0);
    await expect(page.getByText('Optional · at most 1')).toHaveCount(0);
    const options = page.locator('.buy .opt');
    await expect(options.first()).toHaveClass(/ao-groups/);
    const wrap = page.getByRole('radio', { name: /Gift wrap/ });
    await expect(wrap).toHaveAttribute('aria-checked', 'false');
    await wrap.click();
    await expect(wrap).toHaveAttribute('aria-checked', 'true');
    // The line's price takes the add-on; the phone's sticky bar shows no amount (`of-bar`, the owner 2026-12-16).
    await expect(page.locator('.side .sum .r').first()).toContainText('৳1,300');
    await expect(page.locator('.buybar .price')).toHaveCount(0);
    await makeChoices(page);
    await addButton(page).click();
    await page.getByRole('button', { name: 'View cart' }).click();
    const cart = page.getByRole('dialog');
    await expect(cart.locator('.cl')).toContainText('+ Gift wrap ৳50');
    await expect(cart.locator('.cl .price')).toHaveText('৳1,300');
    await expect(cart.locator('.r').first()).toContainText('৳1,300');
  });

  test("says a group's most only when a shopper taps past it", async ({ page }) => {
    const two = {
      ...GIFT_WRAP,
      maxSelect: 2,
      options: [
        { id: WRAP, name: 'Gift wrap', priceChange: '50.00', isDefault: false },
        { id: idOf('card'), name: 'Card', priceChange: '0.00', isDefault: false },
        { id: idOf('print'), name: 'Name print', priceChange: '80.00', isDefault: false },
      ],
    };
    const shop = await openShop(page, (language) => ({
      products: [panjabi(language, { extra: { modifierGroups: [two] } })],
    }));
    await page.goto(shop.url('/p/cotton-panjabi'));
    await expect(page.getByText('At most 2 can be taken')).toHaveCount(0);
    await page.getByRole('checkbox', { name: /Gift wrap/ }).click();
    await page.getByRole('checkbox', { name: /Card/ }).click();
    await page.getByRole('checkbox', { name: /Name print/ }).click();
    await expect(page.getByText('At most 2 can be taken')).toBeVisible();
    await expect(page.getByRole('checkbox', { name: /Name print/ })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    await page.getByRole('checkbox', { name: /Card/ }).click();
    await expect(page.getByText('At most 2 can be taken')).toHaveCount(0);
  });

  test('taps again to clear an optional one', async ({ page }) => {
    const shop = await openShop(page, (language) => ({
      products: [panjabi(language, { extra: { modifierGroups: [GIFT_WRAP] } })],
    }));
    await page.goto(shop.url('/p/cotton-panjabi'));
    const wrap = page.getByRole('radio', { name: /Gift wrap/ });
    await wrap.click();
    await wrap.click();
    await expect(wrap).toHaveAttribute('aria-checked', 'false');
  });

  test('a required group left empty says so and adds nothing; picked, it goes in', async ({
    page,
  }) => {
    const shop = await openShop(page, (language) => ({
      products: [panjabi(language, { extra: { modifierGroups: [PACKING] } })],
    }));
    await page.goto(shop.url('/p/cotton-panjabi'));
    await makeChoices(page);
    // No rule line until the shopper tries to order without a pick (`ao-pp-required-nudge`).
    await expect(page.getByText('Pick 1', { exact: true })).toHaveCount(0);
    await addButton(page).click();
    await expect(alertOn(page)).toHaveText('Pick one');
    // The cart's count, not the toast: a toast that came would be gone again by the end of a retry.
    await expect(page.locator('.hdr .badge')).toHaveCount(0);
    await page.getByRole('radio', { name: /Gift box/ }).click();
    await addButton(page).click();
    await expect(page.getByRole('status')).toContainText('Added to cart');
    await expect(alertOn(page)).toHaveCount(0);
  });

  test('two different picks of one variant are two lines; the same again is one', async ({
    page,
  }) => {
    const shop = await openShop(page, (language) => ({
      products: [panjabi(language, { extra: { modifierGroups: [GIFT_WRAP] } })],
    }));
    await page.goto(shop.url('/p/cotton-panjabi'));
    await makeChoices(page);
    await addButton(page).click();
    await page.getByRole('radio', { name: /Gift wrap/ }).click();
    await addButton(page).click();
    await addButton(page).click();
    const cart = await openCart(page);
    await expect(cart.locator('.cl')).toHaveCount(2);
    await expect(cart.locator('.cl').nth(0).locator('.qty span')).toHaveText('1 piece');
    await expect(cart.locator('.cl').nth(1).locator('.qty span')).toHaveText('2 pieces');
    await expect(cart.locator('.cl').nth(1).locator('.price')).toHaveText('৳2,600');
  });
});

test.describe('what the shop asks (ATR-08)', () => {
  test('sits above Add to cart, optional, and the answer stays on the line', async ({ page }) => {
    const shop = await openShop(page, (language) => ({
      products: [panjabi(language, { extra: { asked: [EMBROIDER] } })],
    }));
    await page.goto(shop.url('/p/cotton-panjabi'));
    await makeChoices(page);
    const asked = page.getByLabel('Name to embroider (optional)');
    await asked.fill('Rafi');
    await addButton(page).click();
    await page.getByRole('button', { name: 'View cart' }).click();
    await expect(page.getByRole('dialog').locator('.cl')).toContainText('Name to embroider: Rafi');
  });

  test('takes no answer at all, and keeps nothing for one left blank', async ({ page }) => {
    const shop = await openShop(page, (language) => ({
      products: [panjabi(language, { extra: { asked: [EMBROIDER] } })],
    }));
    await page.goto(shop.url('/p/cotton-panjabi'));
    await makeChoices(page);
    await addButton(page).click();
    await page.getByRole('button', { name: 'View cart' }).click();
    await expect(page.getByRole('dialog').locator('.cl')).not.toContainText('Name to embroider');
  });

  test('holds a number asked to being one', async ({ page }) => {
    const age = { attributeId: 'age', name: 'Age', dataType: AttributeDataType.NumberWithUnit };
    const shop = await openShop(page, (language) => ({
      products: [panjabi(language, { extra: { asked: [age] } })],
    }));
    await page.goto(shop.url('/p/cotton-panjabi'));
    await makeChoices(page);
    await page.getByLabel('Age (optional)').fill('twelve');
    await expect(page.getByText('Numbers only')).toBeVisible();
    await addButton(page).click();
    await expect(page.locator('.hdr .badge')).toHaveCount(0);
    await page.getByLabel('Age (optional)').fill('12');
    await expect(page.getByText('Numbers only')).toHaveCount(0);
    await addButton(page).click();
    await expect(page.getByRole('status')).toContainText('Added to cart');
  });
});

test.describe('a combo (CMB-09)', () => {
  test("shows what's inside and what it saves, strikes what is sold out, and keeps the choice", async ({
    page,
  }) => {
    const shop = await openShop(page);
    await page.goto(shop.url('/p/eid-combo'));
    await expect(page.getByText("What's inside")).toBeVisible();
    await expect(page.locator('.pricerow .unit')).toHaveText('৳1,670');
    await expect(page.locator('.pricerow')).toContainText('Save ৳170');
    await expect(page.getByText('Comes with')).toBeVisible();
    await expect(page.getByRole('button', { name: 'XXL' })).toBeDisabled();
    await page.getByRole('button', { name: 'L', exact: true }).click();
    await expect(page.getByRole('button', { name: 'L', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await addButton(page).click();
    await page.getByRole('button', { name: 'View cart' }).click();
    await expect(page.getByRole('dialog').locator('.cl')).toContainText(
      'Chosen: Cotton Panjabi L, Check lungi',
    );
  });

  test('sold out when a part cannot be had, without a price on its parts', async ({ page }) => {
    const shop = await openShop(page, (language) => {
      const fixture = {
        ...panjabi(language),
      };
      return {
        products: [
          {
            ...fixture,
            product: {
              ...fixture.product,
              combo: {
                saving: null,
                parts: [
                  {
                    position: 1,
                    quantity: '1.000',
                    productName: 'Lungi',
                    image: null,
                    choice: false,
                    variants: [
                      {
                        variantId: 'x',
                        productName: 'Lungi',
                        label: '',
                        image: null,
                        available: false,
                      },
                    ],
                  },
                ],
              },
            },
          },
        ],
      };
    });
    await page.goto(shop.url('/p/cotton-panjabi'));
    // ORDERS-BEYOND-STOCK OB-18: no stock wording; a part no longer sold still keeps the combo from the cart.
    await expect(page.locator('.pricerow .st')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Add to cart' })).toHaveCount(0);
  });
});

test.describe('ordering on the product page (SB-31)', () => {
  test("places the order without leaving the page, a second size in it, counted as the storefront's", async ({
    page,
  }) => {
    const shop = await openShop(page);
    await page.goto(shop.url('/p/cotton-panjabi'));
    await makeChoices(page);
    await page.getByRole('button', { name: 'Add another size or design' }).click();
    const second = page.locator('.pp-line2');
    await chooseIn(second, { values: ['L'] });
    await fillOrderForm(page);
    await expect(page.locator('.side .cl')).toHaveCount(2);
    await page.getByRole('button', { name: 'Confirm order' }).click();
    await expect(
      page.getByRole('heading', { name: 'Thank you! Your order is placed' }),
    ).toBeVisible();
    expect(page.url()).toBe(shop.url('/p/panjabi'));
    const {
      orders: [sent],
    } = await shop.sent();
    const body = sent?.body as { source: string; items: { variantId: string }[] };
    expect(body.source).toBe('storefront');
    expect(body.items.map((item) => item.variantId)).toEqual([
      idOf('panjabi-M White'),
      idOf('panjabi-L White'),
    ]);
  });
});

test.describe('the cart (SFT-05, SFT-20)', () => {
  test('shows the exact charge of the choice and the tax it includes', async ({ page }) => {
    const shop = await openShop(page);
    await seedDelivery(page, shop, 'inside');
    await seedCart(page, [panjabiLine(), hijabLine()]);
    await page.goto(shop.url('/cart'));
    const cart = page.getByRole('dialog');
    await expect(cart.getByText('Delivery · Dhaka city')).toBeVisible();
    await expect(cart.locator('.r.total .price')).toHaveText('৳2,020');
    await expect(cart.getByText('Includes VAT 5%')).toBeVisible();
    await expect(cart.locator('.r', { hasText: 'Includes VAT' })).toContainText('৳92.85');
  });

  test('prices outside until the shopper says inside, one total, and Checkout leads on (ONBOARDING §7.2)', async ({
    page,
  }) => {
    const shop = await openShop(page);
    await seedCart(page, [panjabiLine()]);
    await page.goto(shop.url('/cart'));
    const cart = page.getByRole('dialog');
    await expect(cart.getByText('Delivery · Outside Dhaka')).toBeVisible();
    await expect(cart.locator('.r.total .price')).toHaveText('৳1,380');
    await expect(cart.getByRole('link', { name: 'Checkout' })).toHaveAttribute('href', '/checkout');
    await expect(cart.getByText('Online ordering opens soon')).toHaveCount(0);
  });

  test('blocks Checkout where a product does not go, until inside is chosen (DLV-07)', async ({
    page,
  }) => {
    const shop = await openShop(page, (language) => {
      const row = panjabi(language);
      return { products: [{ ...row, product: { ...row.product, deliveryZoneIds: ['inside'] } }] };
    });
    await seedCart(page, [panjabiLine()]);
    await page.goto(shop.url('/cart'));
    const cart = page.getByRole('dialog');
    await expect(
      cart.getByText("Cotton Panjabi can't be delivered to this address."),
    ).toBeVisible();
    await expect(cart.getByRole('button', { name: 'Checkout' })).toBeDisabled();
    await cart.locator('.sum .r').nth(1).getByRole('button', { name: 'change' }).click();
    const sheet = page.getByRole('dialog', { name: 'Delivery to' });
    await sheet.locator('.dw-zone').first().click();
    await sheet.getByRole('button', { name: 'Done' }).click();
    await expect(cart.getByRole('link', { name: 'Checkout' })).toBeVisible();
  });

  test('checks each line: a new price, sold out still orderable, no longer sold leaves quietly, options that no longer fit', async ({
    page,
  }) => {
    const shop = await openShop(page);
    await seedCart(page, [
      panjabiLine({ price: '1150.00' }),
      {
        ...panjabiLine(),
        variantId: idOf('frock-v'),
        productSlug: 'kids-frock',
        name: 'Kids Frock',
        choice: '',
        price: '690.00',
      },
      {
        ...panjabiLine(),
        variantId: idOf('gone-v'),
        productSlug: 'gone',
        name: 'Old Scarf',
        choice: '',
        price: '300.00',
      },
      hijabLine({
        modifiers: [{ groupId: idOf('no-such-group'), optionIds: [idOf('x')] }],
        addOns: [{ name: 'Tassels', priceChange: '20.00' }],
      }),
    ]);
    await page.goto(shop.url('/cart'));
    const cart = page.getByRole('dialog');
    await expect(cart.locator('.cl').nth(0)).toContainText('Price changed, was ৳1,150');
    await expect(cart.locator('.cl').nth(0).locator('.price')).toHaveText('৳1,250');
    // ORDERS-BEYOND-STOCK OB-7, OB-18: a sold-out item is ordered like any other, priced, with no stock wording.
    const frock = cart.locator('.cl', { hasText: 'Kids Frock' });
    await expect(frock).not.toHaveClass(/\boff\b/);
    await expect(frock).not.toContainText(/sold out/i);
    await expect(frock.locator('.price')).toHaveText('৳690');
    // Batch 4 (the owner, 2026-12-02: "no stock info"): what is no longer sold leaves the cart, which says only that
    // it was updated; a line whose options changed stays, to be put back.
    await expect(cart.locator('.banner.info')).toHaveText('Your cart was updated');
    await expect(cart.getByText('Old Scarf')).toHaveCount(0);
    await expect(cart.locator('.cl.off').nth(0)).toContainText('Its options changed');
    await expect(cart.locator('.cl.off')).toHaveCount(1);
    await expect(cart.locator('.r').first()).toContainText('৳1,940');
    await expect(cart.locator('.r').first()).toContainText('2 items');
  });

  test('the stepper and Remove work a line by its own picks', async ({ page }) => {
    const shop = await openShop(page, (language) => ({
      products: [panjabi(language, { extra: { modifierGroups: [GIFT_WRAP] } })],
    }));
    await seedCart(page, [
      panjabiLine(),
      panjabiLine({
        modifiers: [{ groupId: GIFT_WRAP.id, optionIds: [WRAP] }],
        addOns: [{ name: 'Gift wrap', priceChange: '50.00' }],
      }),
    ]);
    await page.goto(shop.url('/cart'));
    const cart = page.getByRole('dialog');
    const wrapped = cart.locator('.cl', { hasText: 'Gift wrap' });
    await wrapped.getByRole('button', { name: '+' }).click();
    await expect(wrapped.locator('.price')).toHaveText('৳2,600');
    await expect(cart.locator('.cl').first().locator('.qty span')).toHaveText('1 piece');
    await cart.locator('.cl').first().getByRole('button', { name: 'Remove' }).click();
    await expect(cart.locator('.cl')).toHaveCount(1);
    await expect(cart.locator('.cl')).toContainText('Gift wrap');
  });
});
