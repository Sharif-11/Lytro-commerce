import { expect, type Page, test } from '@playwright/test';
import { makeChoices } from './support/choices';
import {
  EMBROIDER,
  GIFT_WRAP,
  idOf,
  meghShop,
  PACKING,
  panjabi,
  threePiece,
  WRAP,
  ZONES,
} from './support/fixtures';
import { alertOn, fillOrderForm, openShop } from './support/shop';

// LND-06 to LND-12, LND-15, LND-18 (Slice 4.8e): the landing page's form takes the order, without leaving the page, and
// tells the shop's Meta Pixel.

const confirm = (page: Page) => page.getByRole('button', { name: 'Confirm order' });

const PIXEL = '1234567890';

/** Holds Meta's script back, as a phone on a slow line would, so the calls stay in the queue to read. */
async function stubPixelScript(page: Page): Promise<{ requested: () => number }> {
  let requests = 0;
  await page.route('https://connect.facebook.net/**', (route) => {
    requests += 1;
    return route.fulfill({ status: 200, contentType: 'text/javascript', body: '' });
  });
  return { requested: () => requests };
}

interface PixelCall {
  name: string;
  data: Record<string, unknown>;
  options?: Record<string, unknown>;
}

function pixelCalls(page: Page): Promise<PixelCall[]> {
  return page.evaluate(() => {
    const held = (window as unknown as { fbq?: { queue: unknown[][] } }).fbq?.queue ?? [];
    return held
      .filter((call) => call[0] === 'track')
      .map((call) => ({
        name: call[1] as string,
        data: (call[2] ?? {}) as Record<string, unknown>,
        options: call[3] as Record<string, unknown> | undefined,
      }));
  });
}

async function eventNamed(page: Page, name: string): Promise<PixelCall | undefined> {
  return (await pixelCalls(page)).find((call) => call.name === name);
}

test.describe('the order', () => {
  test('is placed without leaving the page, from the landing page, and confirmed there', async ({
    page,
  }) => {
    const shop = await openShop(page);
    await page.goto(shop.url('/l/cotton-panjabi'));
    await makeChoices(page);
    await fillOrderForm(page);
    // The one product page (SB-31): the note for the shop opens from a link.
    await page.getByRole('button', { name: '+ A note for the shop' }).click();
    await page.getByLabel('Comments (optional)').fill('Call first');
    await expect(page.locator('.side .sum .r.total .price')).toHaveText('৳1,320');
    await expect(page.locator('.side .sum')).toContainText('Delivery · Dhaka city');
    await expect(confirm(page)).toBeEnabled();
    await confirm(page).click();

    await expect(
      page.getByRole('heading', { name: 'Thank you! Your order is placed' }),
    ).toBeVisible();
    // The slug's link was led to the ID's (the owner, 2026-11-25), and the order is placed there.
    expect(page.url()).toBe(shop.url('/l/panjabi'));
    await expect(
      page.getByText('Order #261031-0047. The shop will call 01711223344 to confirm it.'),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Track the order' })).toHaveAttribute(
      'href',
      '/track/K7F2M9QX',
    );
    await expect(page.locator('footer.foot')).toBeHidden();
    // STOREFRONT-ORDER-FLOW-FIXES §3: on a phone the page stays under the order's sheet, the bar hidden behind it.
    await expect(page.locator('.buybar')).toBeHidden();

    const { orders } = await shop.sent();
    expect(orders).toHaveLength(1);
    expect(orders[0]?.body).toEqual({
      customerName: 'Rumana Akter',
      phone: '01711223344',
      deliveryChoice: 'inside',
      deliveryAddress: 'House 12/B, Road 3, Mirpur 10',
      shopperNote: 'Call first',
      source: 'landing_page',
      items: [{ variantId: idOf('panjabi-M White'), quantity: 1 }],
    });
  });

  // The owner, 2026-11-25: "the +88 is fixed since customer intrinsically start with 0" -- a plain box, typed from 0.
  test('takes the phone typed from 0 in a plain box, with no fixed +88 before it', async ({
    page,
  }) => {
    const shop = await openShop(page);
    await page.goto(shop.url('/l/cotton-panjabi'));
    await makeChoices(page);
    const field = page.getByLabel('Mobile number');
    await expect(field).toHaveAttribute('placeholder', '01XXXXXXXXX');
    await expect(page.locator('form').getByText('+88', { exact: true })).toHaveCount(0);
    await fillOrderForm(page, { phone: '01712345678' });
    await confirm(page).click();
    await expect(
      page.getByRole('heading', { name: 'Thank you! Your order is placed' }),
    ).toBeVisible();
    const { orders } = await shop.sent();
    expect(orders[0]?.body).toMatchObject({ phone: '01712345678' });
  });

  test("a variant's link picks nothing for the shopper; what they pick and how many is ordered (LND-06, LND-08)", async ({
    page,
  }) => {
    const shop = await openShop(page);
    await page.goto(shop.url(`/l/cotton-panjabi?v=${idOf('panjabi-XL Navy')}`));
    // The owner, 2026-12-21: the link names XL Navy, but the shopper chooses it, so that they know what they order.
    await expect(page.locator('.buy .vals')).toHaveCount(2);
    await expect(page.locator('.buy .vals [aria-pressed="true"]')).toHaveCount(0);
    await expect(page.locator('.side .cl')).toHaveCount(0);
    await makeChoices(page, { values: ['XL', 'Navy'] });
    // Each option named in bold, then its value (the owner, 2026-11-27).
    await expect(page.locator('.side .cl .vr')).toHaveText('Size: XL · Colour: Navy × 1 piece');
    await expect(page.locator('.side .cl .vr b')).toHaveText(['Size:', 'Colour:']);
    await page.locator('.buy .qty').getByRole('button', { name: '+' }).click();
    await expect(page.locator('.side .cl .vr')).toHaveText('Size: XL · Colour: Navy × 2 pieces');
    await fillOrderForm(page);
    await expect(page.locator('.side .sum .r.total .price')).toHaveText('৳2,570');
    await expect(confirm(page)).toBeEnabled();
    await confirm(page).click();
    await expect(page.getByRole('link', { name: 'Track the order' })).toBeVisible();
    expect((await shop.sent()).orders[0]?.body['items']).toEqual([
      { variantId: idOf('panjabi-XL Navy'), quantity: 2 },
    ]);
  });

  test('asks the same add-ons and questions, priced in, and sends them', async ({ page }) => {
    const shop = await openShop(page, (language) => ({
      products: [panjabi(language, { extra: { modifierGroups: [GIFT_WRAP], asked: [EMBROIDER] } })],
    }));
    await page.goto(shop.url('/l/cotton-panjabi'));
    await makeChoices(page);
    await page.getByRole('radio', { name: /Gift wrap/ }).click();
    await page.getByLabel('Name to embroider (optional)').fill('Rafi');
    await expect(page.locator('.side .cl')).toContainText('+ Gift wrap ৳50');
    await expect(page.locator('.side .cl')).toContainText('Name to embroider: Rafi');
    await fillOrderForm(page);
    await expect(page.locator('.side .sum .r.total .price')).toHaveText('৳1,370');
    await expect(page.locator('.side .sum').getByText('Includes VAT 5%')).toBeVisible();
    await expect(confirm(page)).toBeEnabled();
    await confirm(page).click();
    await expect(page.getByRole('link', { name: 'Track the order' })).toBeVisible();
    expect((await shop.sent()).orders[0]?.body['items']).toEqual([
      {
        variantId: idOf('panjabi-M White'),
        quantity: 1,
        modifiers: [{ groupId: GIFT_WRAP.id, optionIds: [WRAP] }],
        captured: [{ attributeId: EMBROIDER.attributeId, value: 'Rafi' }],
      },
    ]);
  });

  test('takes a combo with its choice', async ({ page }) => {
    const shop = await openShop(page);
    await page.goto(shop.url('/l/eid-combo'));
    await page.getByRole('button', { name: 'XL', exact: true }).click();
    await expect(page.locator('.side .cl')).toContainText('Chosen: Cotton Panjabi XL, Check lungi');
    await fillOrderForm(page);
    await expect(confirm(page)).toBeEnabled();
    await confirm(page).click();
    await expect(page.getByRole('link', { name: 'Track the order' })).toBeVisible();
    expect((await shop.sent()).orders[0]?.body['items']).toEqual([
      { variantId: idOf('eid-v'), quantity: 1, choices: [{ part: 1, variantIds: ['combo-XL'] }] },
    ]);
  });

  test('a required add-on left empty stops it, saying so by the add-on', async ({ page }) => {
    const shop = await openShop(page, (language) => ({
      products: [panjabi(language, { extra: { modifierGroups: [PACKING] } })],
    }));
    await page.goto(shop.url('/l/cotton-panjabi'));
    await makeChoices(page);
    await fillOrderForm(page);
    await expect(confirm(page)).toBeEnabled();
    await confirm(page).click();
    await expect(page.getByText('Pick one', { exact: true })).toBeVisible();
    expect((await shop.sent()).requests).toBe(0);
  });

  test('tapping twice makes one order (LND-09)', async ({ page }) => {
    const shop = await openShop(page);
    await page.goto(shop.url('/l/cotton-panjabi'));
    await makeChoices(page);
    await fillOrderForm(page);
    await expect(confirm(page)).toBeEnabled();
    await confirm(page).evaluate((button: HTMLButtonElement) => {
      button.click();
      button.click();
    });
    await expect(page.getByRole('link', { name: 'Track the order' })).toBeVisible();
    expect((await shop.sent()).requests).toBe(1);
  });

  test('a storefront switched off still takes a landing page’s order (LND-02)', async ({
    page,
  }) => {
    const shop = await openShop(page, () => ({ storefrontEnabled: false }));
    await page.goto(shop.url('/l/cotton-panjabi'));
    await makeChoices(page);
    await fillOrderForm(page);
    await expect(confirm(page)).toBeEnabled();
    await confirm(page).click();
    await expect(page.getByRole('link', { name: 'Track the order' })).toBeVisible();
    await page.getByRole('link', { name: 'Track the order' }).click();
    await expect(page.getByRole('heading', { name: '#261031-0047' })).toBeVisible();
  });
});

test.describe('what the form refuses', () => {
  test('names what to fix and sends nothing (LND-07)', async ({ page }) => {
    const shop = await openShop(page);
    await page.goto(shop.url('/l/cotton-panjabi'));
    await makeChoices(page);
    await page.getByLabel('Mobile number').fill('0171');
    await expect(confirm(page)).toBeEnabled();
    await confirm(page).click();
    await expect(alertOn(page)).toHaveText('Fix 3 things');
    await expect(page.getByText('Address is needed')).toBeVisible();
    expect((await shop.sent()).requests).toBe(0);
  });

  test('a shop that delivers inside only shows outside off and takes inside (DLV-06)', async ({
    page,
  }) => {
    const shop = await openShop(page, (language) => ({
      info: {
        ...meghShop(language).info,
        deliveryZones: ZONES.map((zone) =>
          zone.kind === 'fallback' ? { ...zone, noDelivery: true } : zone,
        ),
      },
    }));
    await page.goto(shop.url('/l/cotton-panjabi'));
    await expect(page.locator('.dw-zone').nth(1)).toHaveClass(/\boff\b/);
    await expect(page.locator('.dw-zone').first()).toHaveClass(/\bon\b/);
    await expect(page.locator('.sum .r', { hasText: 'Delivery · Dhaka city' })).toContainText(
      '৳70',
    );
    await expect(confirm(page)).toBeEnabled();
  });

  test('the total and the button follow inside and outside, outside from the start (ONBOARDING §7.2)', async ({
    page,
  }) => {
    const shop = await openShop(page);
    await page.goto(shop.url('/l/cotton-panjabi'));
    const total = page.locator('.side .sum .r.total .price');
    // Before anything is picked: the page's own price and each zone's charge, changing at once.
    await expect(page.locator('.side .cl')).toHaveCount(0);
    await expect(page.locator('.dw-zone').nth(1)).toHaveClass(/\bon\b/);
    await expect(total).toHaveText('৳1,380');
    await expect(confirm(page)).toContainText('Pay ৳1,380 when it arrives');
    await page.locator('.dw-zone').first().click();
    await expect(total).toHaveText('৳1,320');
    await expect(confirm(page)).toContainText('Pay ৳1,320 when it arrives');
    await makeChoices(page);
    await fillOrderForm(page, { where: 'outside', address: 'Agrabad, Chattogram' });
    await expect(total).toHaveText('৳1,380');
    await confirm(page).click();
    await expect(page.getByText('Thank you! Your order is placed')).toBeVisible();
    expect((await shop.sent()).orders[0]?.body).toMatchObject({
      deliveryChoice: 'outside',
      deliveryAddress: 'Agrabad, Chattogram',
    });
  });

  test('with no way to pay, a product needing an advance waits, with Call the shop (D4-2)', async ({
    page,
  }) => {
    const shop = await openShop(page, (language) => ({
      products: [threePiece(language)],
      paymentMethods: [],
    }));
    await page.goto(shop.url('/l/lawn-three-piece'));
    await expect(alertOn(page)).toContainText("This shop isn't taking online payments right now");
    await expect(alertOn(page)).toContainText('Lawn three-piece needs a ৳200 advance');
    await expect(page.getByRole('link', { name: 'Call the shop' })).toBeVisible();
    await expect(confirm(page)).toBeDisabled();
  });

  test('a product needing an advance chooses a wallet and goes straight to the page (LND-10)', async ({
    page,
  }) => {
    const shop = await openShop(page, (language) => ({ products: [threePiece(language)] }));
    await page.goto(shop.url('/l/lawn-three-piece'));
    await fillOrderForm(page);
    const payment = page.locator('.card2', { hasText: 'Advance now ৳200' }).first();
    await expect(payment.locator('.radio')).toHaveCount(5);
    await page.locator('.radio', { hasText: 'Nagad' }).click();
    await page.getByRole('button', { name: 'Place order and pay ৳200' }).click();
    await page.waitForURL(/\/__pay\/K7F2M9QX$/);
    const {
      orders: [sent],
    } = await shop.sent();
    expect((sent?.body as { payment: { method: string }; source: string }).payment.method).toBe(
      'nagad',
    );
    expect((sent?.body as { source: string }).source).toBe('landing_page');
  });

  test('a sold-out product is ordered like any other, with no stock wording (ORDERS-BEYOND-STOCK OB-2, OB-18)', async ({
    page,
  }) => {
    const shop = await openShop(page);
    await page.goto(shop.url('/l/kids-frock'));
    await expect(page.locator('.pricerow .st')).toHaveCount(0);
    await expect(page.locator('body')).not.toContainText(/sold out|out of stock/i);
    await fillOrderForm(page);
    await expect(confirm(page)).toBeEnabled();
    await confirm(page).click();
    await expect(
      page.getByRole('heading', { name: 'Thank you! Your order is placed' }),
    ).toBeVisible();
    await expect(page.locator('body')).not.toContainText(/sold out|out of stock/i);
    const { orders } = await shop.sent();
    expect(orders).toHaveLength(1);
  });

  test('an item switched off as it was placed: the page is read again, nothing placed, no stock word', async ({
    page,
  }) => {
    const shop = await openShop(page, () => ({
      nextOrders: [
        {
          refuse: {
            status: 409,
            code: 'conflict',
            details: { variantId: idOf('panjabi-M White') },
          },
        },
      ],
    }));
    await page.goto(shop.url('/l/cotton-panjabi'));
    await makeChoices(page);
    await fillOrderForm(page);
    await expect(confirm(page)).toBeEnabled();
    await confirm(page).click();
    // Batch 4 (the owner, 2026-12-02: "no stock info"): only that the page changed.
    await expect(page.locator('.banner.info').first()).toHaveText(
      'This page was updated. Check it and place the order again.',
    );
    await expect(page.getByText(/sold out/i)).toHaveCount(0);
    expect((await shop.sent()).orders).toHaveLength(0);
  });

  test('too many tries says to wait a minute (LND-12)', async ({ page }) => {
    const shop = await openShop(page, () => ({
      nextOrders: [{ refuse: { status: 429, code: 'rate_limited' } }],
    }));
    await page.goto(shop.url('/l/cotton-panjabi'));
    await makeChoices(page);
    await fillOrderForm(page);
    await expect(confirm(page)).toBeEnabled();
    await confirm(page).click();
    await expect(alertOn(page)).toContainText('Too many tries just now');
  });
});

test.describe('the Meta Pixel (LND-15, LND-16, LND-18)', () => {
  const withPixel = () => ({
    info: {
      name: 'Megh Fashion',
      slug: 'megh',
      metaPixelId: PIXEL,
      logo: null,
      contact: { phone: '01711-223344', email: null, address: null },
      deliveryZones: [
        {
          id: 'inside',
          name: { bn: 'ঢাকা শহর', en: 'Dhaka city' },
          charge: '70.00',
          noDelivery: false,
          kind: 'home' as const,
        },
      ],
      brand: null,
    },
  });

  test('fires ViewContent on opening, InitiateCheckout once the form is begun with what is picked', async ({
    page,
  }) => {
    await stubPixelScript(page);
    const shop = await openShop(page, withPixel);
    await page.goto(shop.url('/l/cotton-panjabi'));
    await expect.poll(() => eventNamed(page, 'ViewContent')).toBeTruthy();
    expect((await pixelCalls(page)).map((call) => call.name)).toEqual(['PageView', 'ViewContent']);
    // LND-15: the product, its value and currency, by the IDs the catalog feed lists.
    expect(await eventNamed(page, 'ViewContent')).toMatchObject({
      data: {
        content_ids: expect.arrayContaining([idOf('panjabi-M White')]) as string[],
        content_type: 'product',
        currency: 'BDT',
        value: 1250,
      },
    });

    // The form begun with nothing picked names no item yet, so it is told with the pick (the owner, 2026-12-21).
    await page.getByLabel('Name', { exact: true }).focus();
    expect(await eventNamed(page, 'InitiateCheckout')).toBeUndefined();
    await makeChoices(page);
    await expect.poll(() => eventNamed(page, 'InitiateCheckout')).toBeTruthy();
    expect(await eventNamed(page, 'InitiateCheckout')).toMatchObject({
      data: {
        content_ids: [idOf('panjabi-M White')],
        content_type: 'product',
        currency: 'BDT',
        value: 1250,
      },
    });
    await page.getByLabel('Mobile number').focus();
    const calls = await pixelCalls(page);
    expect(calls.filter((call) => call.name === 'InitiateCheckout')).toHaveLength(1);
  });

  test('fires Purchase once placed, under the ID the server tells Meta', async ({ page }) => {
    await stubPixelScript(page);
    const shop = await openShop(page, withPixel);
    await page.goto(shop.url('/l/cotton-panjabi'));
    await makeChoices(page);
    await fillOrderForm(page);
    await expect(confirm(page)).toBeEnabled();
    await confirm(page).click();
    await expect(page.getByRole('link', { name: 'Track the order' })).toBeVisible();
    await expect.poll(() => eventNamed(page, 'Purchase')).toBeTruthy();
    expect(await eventNamed(page, 'Purchase')).toMatchObject({
      data: {
        content_ids: [idOf('panjabi-M White')],
        content_type: 'product',
        currency: 'BDT',
        value: 1320,
        contents: [{ id: idOf('panjabi-M White'), quantity: 1 }],
      },
      options: { eventID: 'purchase.K7F2M9QX' },
    });
  });

  test('holds events raised before the Pixel is up, and tells them after', async ({ page }) => {
    await stubPixelScript(page);
    await page.addInitScript(() => {
      const real = window.requestIdleCallback.bind(window);
      window.requestIdleCallback = (callback) =>
        real(() => {
          setTimeout(callback, 1500);
        });
    });
    const shop = await openShop(page, withPixel);
    await page.goto(shop.url('/l/cotton-panjabi'));
    await makeChoices(page);
    await page.getByLabel('Name', { exact: true }).focus();
    await expect.poll(() => eventNamed(page, 'InitiateCheckout'), { timeout: 8000 }).toBeTruthy();
    const names = (await pixelCalls(page)).map((call) => call.name);
    // MO-1: the frame's Pixel tells its PageView first; the product's ViewContent, the picks' CustomizeProduct and the
    // form's InitiateCheckout were all held, in whichever order the page's parts came alive, and told after it.
    expect(names[0]).toBe('PageView');
    expect([...names].sort()).toEqual([
      'CustomizeProduct',
      'InitiateCheckout',
      'PageView',
      'ViewContent',
    ]);
  });

  test('with none connected, no Pixel code loads', async ({ page }) => {
    const script = await stubPixelScript(page);
    const shop = await openShop(page);
    await page.goto(shop.url('/l/cotton-panjabi'));
    await page.getByLabel('Name', { exact: true }).focus();
    await page.waitForLoadState('networkidle');
    expect(script.requested()).toBe(0);
    expect(await page.evaluate(() => 'fbq' in window)).toBe(false);
  });

  test('its script blocked, the page and the order work all the same (LND-18)', async ({
    page,
  }) => {
    await page.route('https://connect.facebook.net/**', (route) => route.abort());
    const shop = await openShop(page, withPixel);
    await page.goto(shop.url('/l/cotton-panjabi'));
    await makeChoices(page);
    await fillOrderForm(page);
    await expect(confirm(page)).toBeEnabled();
    await confirm(page).click();
    await expect(page.getByRole('link', { name: 'Track the order' })).toBeVisible();
    expect((await shop.sent()).orders).toHaveLength(1);
  });
});
