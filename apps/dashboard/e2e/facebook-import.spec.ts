import { expect, test, type Page } from '@playwright/test';
import { mockApi, SLUG, type ApiLog, type ShopState } from './support/mock-api';
import { connectedMeta } from './support/meta';
import {
  doneRun,
  drawnImport,
  pausedRun,
  storageRun,
  type FacebookImportFixture,
} from './support/facebook-import';

// FACEBOOK-CONNECT-PLAN FC-20 to FC-37, FC-62 to FC-67 (sketch `fc-import-start` to `fc-balance`): the start sheet and
// what it sends, the import's card on Products (paused for a top-up, stopped for storage), the summary and the undo, the
// price flow (two prices, a photo's price), the left-out list, and the balance list's one line per import. Each test runs
// on a phone and on a desktop (playwright.config.ts).

async function open(
  page: Page,
  path: string,
  fixture: FacebookImportFixture,
  state: ShopState = {},
): Promise<ApiLog> {
  const log = await mockApi(page, {
    language: 'en',
    meta: connectedMeta(),
    facebookImport: fixture,
    ...state,
  });
  await page.goto(`/${SLUG}${path}`);
  return log;
}

function main(page: Page) {
  return page.getByRole('main');
}

test('the start sheet shows the estimate and sends how far back and auto-publish (FC-20, FC-65)', async ({
  page,
}) => {
  const fixture = drawnImport(null);
  const log = await open(page, '/settings/meta', fixture);
  await main(page).getByRole('button', { name: 'Bring products from the page' }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByText('About 84 posts with AI · 4,200 credits')).toBeVisible();
  await expect(sheet.getByText('About 96 posts · 210 MB')).toBeVisible();
  await expect(sheet.getByText(/12 posts are left out without AI/)).toBeVisible();
  await sheet.getByRole('button', { name: '30 days' }).click();
  await sheet.getByRole('switch', { name: /Turn sure products on/ }).click();
  await sheet.getByRole('button', { name: 'Start' }).click();
  await expect(page).toHaveURL(new RegExp(`/${SLUG}/products`));
  expect(log.sent('POST', '/facebook-import')).toEqual({ periodDays: 30, autoPublish: false });
  await expect(main(page).getByText(/The AI is reading/)).toBeVisible();
});

test('past the plan, Start asks with the one sheet, the total first; its yes starts the import (OQ-P3)', async ({
  page,
}) => {
  const fixture = drawnImport(null);
  const log = await open(
    page,
    '/settings/meta',
    {
      ...fixture,
      estimate: {
        ...fixture.estimate,
        overLimit: {
          limit: 10,
          products: 5,
          product: 1250,
          storageMb: 30,
          storage: 1500,
          limitMb: 50,
          total: 2750,
          balance: 4350,
        },
      },
    },
    { money: { balance: '43.50' } },
  );
  await main(page).getByRole('button', { name: 'Bring products from the page' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Start' }).click();
  const sheet = page.getByRole('dialog', { name: 'Your plan’s 10 products are full.' });
  await expect(sheet.getByText('5 products')).toBeVisible();
  await expect(sheet.getByText('Photos · 30 MB')).toBeVisible();
  await expect(
    sheet.getByText('While it stays extra, it is taken again at every renewal.'),
  ).toBeVisible();
  await expect(sheet.getByText(/Each product is charged as it comes in/)).toBeVisible();
  await sheet.getByRole('button', { name: 'Start with 2,750 credits' }).click();
  await expect(page).toHaveURL(new RegExp(`/${SLUG}/products`));
  expect(log.sent('POST', '/facebook-import')).toEqual({
    periodDays: 90,
    autoPublish: true,
    overLimit: { credits: 2750 },
  });
});

test('a trial sees its one AI post (FC-63)', async ({ page }) => {
  await open(page, '/settings/meta', drawnImport(null, true));
  await main(page).getByRole('button', { name: 'Bring products from the page' }).click();
  await expect(
    page.getByRole('dialog').getByText('On the trial, 1 post is read with AI'),
  ).toBeVisible();
});

test('a paused import brings the rest without AI, free, on a tap (FC-64)', async ({ page }) => {
  const log = await open(page, '/products', drawnImport(pausedRun()));
  await expect(main(page).getByText('Importing is paused — a top-up is needed')).toBeVisible();
  await expect(main(page).getByRole('link', { name: 'Top up' })).toBeVisible();
  await main(page).getByRole('button', { name: 'Bring the rest without AI (free)' }).click();
  await expect.poll(() => log.calls.some((call) => call.path.endsWith('/without-ai'))).toBe(true);
});

test('storage full stops the import, and "Start again" goes on (FC-32)', async ({ page }) => {
  const log = await open(page, '/products', drawnImport(storageRun()));
  await expect(
    main(page).getByText('Storage is full. New photos and videos can’t be added.'),
  ).toBeVisible();
  await main(page).getByRole('button', { name: 'Start again' }).click();
  await expect.poll(() => log.calls.some((call) => call.path.endsWith('/resume'))).toBe(true);
});

test('the summary leads to the price flow; two prices are chips, a photo price one tap (FC-26, FC-27, FC-72)', async ({
  page,
}) => {
  const run = doneRun();
  const log = await open(page, `/products?fbRun=${run.id}`, drawnImport(run));
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByText('Live in the shop')).toBeVisible();
  await sheet.getByRole('button', { name: 'Give prices (13)' }).click();
  await expect(page).toHaveURL(new RegExp('/products/facebook/prices'));
  // The first has no price: Save waits for one.
  await expect(main(page).getByText('No price in the post’s words')).toBeVisible();
  await page.getByRole('button', { name: 'Not now' }).click();
  // Two prices: never guessed, picked from the post's own.
  await expect(main(page).getByText('Which is the price?')).toBeVisible();
  await main(page).getByRole('button', { name: '৳990' }).click();
  await page.getByRole('button', { name: 'Save, then the next' }).click();
  await expect
    .poll(() => log.sent('POST', '/facebook-import/posts/p-three-piece/price'))
    .toEqual({
      price: 990,
      name: 'সুতি থ্রি-পিস',
    });
  // A price read from a photo: one tap.
  await expect(main(page).getByText('Price on the photo')).toBeVisible();
  await main(page).getByRole('button', { name: 'That’s right' }).click();
  await expect
    .poll(() => log.sent('POST', '/facebook-import/posts/p-jamdani/price'))
    .toEqual({
      price: 2450,
      name: 'জামদানি শাড়ি',
    });
});

test('undo says what it deletes and keeps, then deletes (FC-28)', async ({ page }) => {
  const run = doneRun();
  const log = await open(page, `/products?fbRun=${run.id}`, drawnImport(run));
  await page.getByRole('dialog').getByRole('button', { name: 'Undo this import' }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByText(/69 are deleted/)).toBeVisible();
  await expect(
    sheet.getByText('2 products have orders — they are not deleted, they are kept.'),
  ).toBeVisible();
  await expect(sheet.getByText(/3 of them you changed later/)).toBeVisible();
  await sheet.getByRole('button', { name: 'Delete 69' }).click();
  await expect(sheet.getByText(/Chikankari|চিকনকারি কুর্তি/)).toBeVisible();
  expect(log.calls.some((call) => call.method === 'POST' && call.path.endsWith('/undo'))).toBe(
    true,
  );
});

test('a post left out comes in as a draft on "It’s a product" (FC-22, FC-55)', async ({ page }) => {
  const run = doneRun();
  const log = await open(page, `/products/facebook/left-out?run=${run.id}`, drawnImport(run));
  await expect(
    main(page).getByText(/The AI says it’s not a product · অর্ডারের স্ক্রিনশট/),
  ).toBeVisible();
  await main(page).getByRole('button', { name: 'It’s a product' }).first().click();
  await expect
    .poll(() => log.calls.some((call) => call.path === '/facebook-import/posts/s-1/product'))
    .toBe(true);
});

test("the balance list shows an import's AI charges as one line (FC-67)", async ({ page }) => {
  const runId = doneRun().id;
  const at = new Date(Date.now() - 30 * 60 * 1000).toISOString();
  const ledger = Array.from({ length: 20 }, (_, index) => ({
    id: 100 + index,
    type: 'ai',
    amount: '-0.50',
    units: '1',
    rateUsed: '0.50',
    reference: { kind: 'facebook_import', runId, postId: `p-${String(index)}` },
    balanceAfter: (402.5 + index * 0.5).toFixed(2),
    createdAt: at,
  }));
  await open(page, '/balance', drawnImport(doneRun()), { money: { ledger, payments: [] } });
  await expect(main(page).getByText('AI import · 20 posts')).toHaveCount(1);
  await expect(main(page).getByText(/From the Facebook page · 20 × 50 credits/)).toBeVisible();
  await main(page).getByText('AI import · 20 posts').click();
  await expect(page).toHaveURL(new RegExp(`fbRun=${runId}`));
});
