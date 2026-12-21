import { expect, type Page, test } from '@playwright/test';
import { makeChoices } from './support/choices';
import { idOf } from './support/fixtures';
import { openShop } from './support/shop';

// MORE-ORDERS-PLAN MO-1 (the owner, 2026-12-01): the shop's Meta Pixel on every page of the shop, not only its landing
// links, and AddToCart told to the Pixel and copied to the shop's server under the same event ID.

const PIXEL = '1234567890';

/** Holds Meta's script back, so the calls stay in the queue to read. */
async function stubPixelScript(page: Page): Promise<void> {
  await page.route('https://connect.facebook.net/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }),
  );
}

interface PixelCall {
  method: string;
  name: string;
  data: Record<string, unknown>;
  options?: Record<string, unknown>;
}

function pixelCalls(page: Page): Promise<PixelCall[]> {
  return page.evaluate(() => {
    const held = (window as unknown as { fbq?: { queue: unknown[][] } }).fbq?.queue ?? [];
    return held.map((call) => ({
      method: call[0] as string,
      name: call[1] as string,
      data: (call[2] ?? {}) as Record<string, unknown>,
      options: call[3] as Record<string, unknown> | undefined,
    }));
  });
}

async function tracked(page: Page): Promise<string[]> {
  return (await pixelCalls(page))
    .filter((call) => call.method === 'track')
    .map((call) => call.name);
}

const withPixel = () => ({
  info: {
    name: 'Megh Fashion',
    slug: 'megh',
    metaPixelId: PIXEL,
    logo: null,
    contact: { phone: '01711223344', email: null, address: null },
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

test.describe("the shop's Meta Pixel on every page (MO-1)", () => {
  test("loads on the shop's home and its product pages, telling each page and the product", async ({
    page,
  }) => {
    await stubPixelScript(page);
    const shop = await openShop(page, withPixel);
    await page.goto(shop.url('/'));
    await expect.poll(() => tracked(page)).toEqual(['PageView']);
    expect((await pixelCalls(page))[0]).toMatchObject({ method: 'init', name: PIXEL });

    await page.goto(shop.url('/p/cotton-panjabi'));
    await expect.poll(() => tracked(page)).toEqual(['PageView', 'ViewContent']);
    expect((await pixelCalls(page)).find((call) => call.name === 'ViewContent')).toMatchObject({
      data: { content_type: 'product', currency: 'BDT' },
    });
  });

  test('tells AddToCart with its items, and the shop server copies it under the same event ID', async ({
    page,
  }) => {
    await stubPixelScript(page);
    const shop = await openShop(page, withPixel);
    await page.goto(shop.url('/p/cotton-panjabi'));
    await makeChoices(page);
    await expect.poll(() => tracked(page)).toContain('ViewContent');
    await page.getByRole('button', { name: 'Add to cart' }).first().click();
    await expect.poll(() => tracked(page)).toContain('AddToCart');
    const added = (await pixelCalls(page)).find((call) => call.name === 'AddToCart');
    expect(added).toMatchObject({
      data: {
        content_ids: [idOf('panjabi-M White')],
        contents: [{ id: idOf('panjabi-M White'), quantity: 1 }],
        content_type: 'product',
        currency: 'BDT',
        value: 1250,
        num_items: 1,
      },
    });
    const eventId = added?.options?.['eventID'];
    expect(typeof eventId).toBe('string');
    await expect.poll(async () => (await shop.sent()).metaEvents.length).toBe(1);
    const [copied] = (await shop.sent()).metaEvents;
    expect(copied?.body).toMatchObject({
      event: 'AddToCart',
      eventId,
      contents: [{ id: idOf('panjabi-M White'), quantity: 1 }],
      value: 1250,
      numItems: 1,
    });
    expect(copied?.userAgent).toBeTruthy();
    // The product's page, by the ID its old link leads to.
    expect(copied?.page).toMatch(/\/p\/[^/?#]+$/);
  });

  test('loads nothing and copies nothing for a shop with no Pixel', async ({ page }) => {
    let requested = 0;
    await page.route('https://connect.facebook.net/**', (route) => {
      requested += 1;
      return route.fulfill({ status: 200, contentType: 'text/javascript', body: '' });
    });
    const shop = await openShop(page);
    await page.goto(shop.url('/p/cotton-panjabi'));
    await makeChoices(page);
    await page.getByRole('button', { name: 'Add to cart' }).first().click();
    await page.waitForLoadState('networkidle');
    expect(requested).toBe(0);
    expect(await page.evaluate(() => 'fbq' in window)).toBe(false);
    expect((await shop.sent()).metaEvents).toEqual([]);
  });
});
