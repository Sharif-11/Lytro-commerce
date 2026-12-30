import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { makeProduct, trackedOrder } from './support/fixtures';
import { STOREFRONT_PORT } from './support/mock-server';
import { openShop } from './support/shop';

// SHOP-LINK-CHANGE-DESIGN SLC-3, SLC-14 (approved by the owner 2026-12-29): a shop changed its link. While the old link
// works it silently opens the same page at the new one, every path and query kept, in one permanent hop; its service
// worker removes itself. After its last day the old link shows the storefront's ordinary "nothing here", but a tracking
// or payment link sent with it still finds its order at the shop's current address.

const oldHost = (label: string, path: string): string =>
  `http://${label}.localhost:${String(STOREFRONT_PORT)}${path}`;
const freshLabel = (): string => `o${randomUUID().replaceAll('-', '').slice(0, 10)}`;

test('an old link still working leads to the same page at the new link, path and query kept, in one hop', async ({
  page,
}) => {
  const old = freshLabel();
  const shop = await openShop(page, () => ({
    oldLinks: [old],
    products: [makeProduct({ id: 'kurti', slug: 'kurti', name: 'Kurti', price: 1200 })],
  }));
  const answer = await page.goto(oldHost(old, '/p/kurti?v=2&fbclid=ad'));
  expect(answer?.status()).toBe(200);
  expect(page.url()).toBe(shop.url('/p/kurti?v=2&fbclid=ad'));
  const hop = await answer?.request().redirectedFrom()?.response();
  expect(hop?.status()).toBe(308);
  expect(answer?.request().redirectedFrom()?.redirectedFrom()).toBeNull();
  // The shop's home too, and nothing on the way tells the shopper anything.
  await page.goto(oldHost(old, '/'));
  expect(page.url()).toBe(shop.url('/'));
});

test("an old link's service worker removes itself; the shop's own stays", async ({ page }) => {
  const old = freshLabel();
  const shop = await openShop(page, () => ({ oldLinks: [old] }));
  // Opened as a page: the browser reaches <label>.localhost, which Node's own requests can't resolve.
  const atOld = await page.goto(oldHost(old, '/sw.js'));
  expect(atOld?.status()).toBe(200);
  const removing = (await atOld?.text()) ?? '';
  expect(removing).toContain('self.registration.unregister()');
  expect(removing).not.toContain('NEVER_KEPT');
  const own = (await (await page.goto(shop.url('/sw.js')))?.text()) ?? '';
  expect(own).toContain('NEVER_KEPT');
});

test('after its last day the old link shows nothing here, yet a tracking link sent with it finds its order', async ({
  page,
}) => {
  const old = freshLabel();
  const shop = await openShop(page, (language) => ({
    formerLinks: [old],
    tracked: { K7F2M9QX: trackedOrder(language, 'confirmed') },
  }));
  const product = await page.goto(oldHost(old, '/p/kurti'));
  expect(product?.status()).toBe(404);
  const tracking = await page.goto(oldHost(old, '/track/k7f2m9qx'));
  expect(tracking?.status()).toBe(200);
  expect(page.url()).toBe(shop.url('/track/k7f2m9qx'));
  await expect(page.getByRole('heading', { name: '#261031-0047' })).toBeVisible();
  // A code none of the link's shops has: the ordinary page, nothing more.
  const unknown = await page.goto(oldHost(old, '/track/ZZZZZZZZ'));
  expect(unknown?.status()).toBe(404);
});
