import { expect, type Page, test } from '@playwright/test';
import { QuantityRuleKind } from '@lytronix/validators';
import { StockUnit } from '@lytronix/validators/enums';
import type { CartLine } from '../src/lib/cart/cart-store';
import { idOf, type Language, panjabi, type ShopFixture, threePiece } from './support/fixtures';
import { makeChoices } from './support/choices';
import { openShop, seedCart, seedDelivery } from './support/shop';

// QUANTITY-DISCOUNT-DESIGN (the owner, 2026-12-10 and 15): a product's one rule as the shopper meets it -- under the
// price, as a card's tag, as the summary's nudge, cut and free delivery, and under its line in the cart and checkout.

const FREE_AT_3 = { minQuantity: 3, kind: QuantityRuleKind.FreeDelivery, amount: null };
const TAKA_AT_4 = { minQuantity: 4, kind: QuantityRuleKind.Taka, amount: 500 };

/** The cotton panjabi with free delivery at 3, the lawn three-piece with ৳500 off at 4. */
function ruledShop(language: Language): Partial<ShopFixture> {
  const lawn = threePiece(language);
  lawn.product.quantityRule = TAKA_AT_4;
  lawn.card.quantityRule = TAKA_AT_4;
  return { products: [panjabi(language, { extra: { quantityRule: FREE_AT_3 } }), lawn] };
}

function cartOf(panjabis: number, lawns: number): CartLine[] {
  return [
    {
      variantId: idOf('lawn-L'),
      productId: 'lawn',
      productSlug: 'lawn-three-piece',
      name: 'Lawn three-piece',
      choice: 'L',
      price: '1850.00',
      image: null,
      quantity: lawns,
      stockUnit: StockUnit.Piece,
    },
    {
      variantId: idOf('panjabi-M White'),
      productId: 'panjabi',
      productSlug: 'cotton-panjabi',
      name: 'Cotton Panjabi',
      choice: 'M · White',
      price: '1250.00',
      image: null,
      quantity: panjabis,
      stockUnit: StockUnit.Piece,
    },
  ];
}

const plus = (page: Page) =>
  page.locator('.buy .qty').getByRole('button', { name: '+' }).filter({ visible: true }).first();

test('the product page says the rule, nudges while short, and strikes the delivery once met (qd-pp, qd-pp-met)', async ({
  page,
}) => {
  const shop = await openShop(page, ruledShop);
  await seedDelivery(page, shop, 'inside');
  await page.goto(shop.url('/p/cotton-panjabi'));
  await expect(page.locator('.qd-pr')).toHaveText('Buy 3 pcs or more: free delivery');
  // Nothing is picked when the page opens (the owner, 2026-12-21); the summary counts once the shopper has chosen.
  await makeChoices(page, { values: ['M', 'White'] });
  const sum = page.locator('.side .sum').first();
  await expect(sum).toContainText('2 more pcs for free delivery');
  await plus(page).click();
  await expect(sum).toContainText('1 more pcs for free delivery');
  await plus(page).click();
  await expect(sum.locator('.r', { hasText: 'Delivery' })).toContainText('Free');
  await expect(sum.locator('.r', { hasText: 'Delivery' }).locator('s')).toHaveText('৳70');
  await expect(sum.locator('.total')).toContainText('৳3,750');
});

test('the cart says where each line stands, and takes the cut as its own line (qd-cart)', async ({
  page,
}) => {
  const shop = await openShop(page, ruledShop);
  await seedCart(page, cartOf(2, 4));
  await seedDelivery(page, shop, 'inside');
  await page.goto(shop.url('/p/cotton-panjabi'));
  await page.locator('.hdr button.ib').last().click();
  const cart = page.getByRole('dialog');
  const lawn = cart.locator('.cl', { hasText: 'Lawn three-piece' });
  await expect(lawn.locator('.qd-sfn.ok')).toHaveText('4 pcs in the cart: ৳500 off');
  // The line shows its goods; the cut is a line of the sum, so the lines add up to its first line.
  await expect(lawn.locator('.price')).toHaveText('৳7,400');
  const panjabis = cart.locator('.cl', { hasText: 'Cotton Panjabi' });
  await expect(panjabis.locator('.qd-sfn.nudge')).toHaveText('1 more pcs for free delivery');
  const sum = cart.locator('.sum');
  await expect(sum.locator('.r').first()).toContainText('৳9,900');
  await expect(sum.locator('.qd-cut')).toContainText('Lawn three-piece');
  await expect(sum.locator('.qd-cut')).toContainText('−৳500');
  await expect(sum.locator('.total')).toContainText('৳9,470');
  // One more, and delivery is free: struck, with ফ্রি.
  await panjabis.getByRole('button', { name: '+' }).click();
  await expect(panjabis.locator('.qd-sfn.ok')).toHaveText('3 pcs in the cart: free delivery');
  await expect(sum.locator('.qd-free')).toContainText('Free');
  await expect(sum.locator('.total')).toContainText('৳10,650');
});

test('checkout takes both rules, each as its own line (qd-checkout)', async ({ page }) => {
  const shop = await openShop(page, ruledShop);
  await seedCart(page, cartOf(3, 4));
  await seedDelivery(page, shop, 'inside');
  await page.goto(shop.url('/checkout'));
  const side = page.locator('.side');
  await expect(side.locator('.qd-sfn.ok')).toHaveCount(2);
  await expect(side.locator('.qd-cut')).toContainText('−৳500');
  await expect(side.locator('.qd-free s')).toHaveText('৳70');
  await expect(side.locator('.sum .total').first()).toContainText('৳10,650');
});

test('every card of a product with a rule carries its tag, in Bangla too (qd-category, qd-home-tag)', async ({
  page,
}) => {
  const shop = await openShop(page, ruledShop, 'bn');
  await page.goto(shop.url('/c/panjabi'));
  await expect(page.locator('.card .qd-ct').first()).toHaveText('3 পিস নিলে ডেলিভারি ফ্রি');
  await page.goto(shop.url('/'));
  await expect(
    page.locator('.card .qd-ct', { hasText: '4 পিস নিলে ৳500 ছাড়' }).first(),
  ).toBeVisible();
});

test("an offer's page says when it ends, and a free delivery offer from what order (qd-o-dates, qd-o-free)", async ({
  page,
}) => {
  const running = { state: 'running' as const, products: 2, productIds: ['panjabi', 'lawn'] };
  const shop = await openShop(
    page,
    (language) => ({
      ...ruledShop(language),
      offers: [
        {
          ...running,
          name: 'শীতের সেল',
          slug: 'winter',
          cut: { kind: 'percent', amount: 15 },
          endsAt: '2026-12-31T17:59:00.000Z',
        },
        {
          ...running,
          name: 'ফ্রি ডেলিভারি',
          slug: 'free',
          cut: { kind: 'free_delivery', amount: null },
          minOrder: '2000.00',
        },
      ],
    }),
    'bn',
  );
  await page.goto(shop.url('/offers/winter'));
  await expect(page.getByText('31 ডিসেম্বর, রাত 11:59 পর্যন্ত')).toBeVisible();
  await page.goto(shop.url('/offers/free'));
  await expect(page.getByText('৳2,000 বা বেশির অর্ডারে', { exact: false })).toBeVisible();
});
