import { expect, test, type Page } from '@playwright/test';
import { DAY_ONE, mockApi, SLUG, type ApiLog, type ShopState } from './support/mock-api';

// ONBOARDING-FLOW-DESIGN §7.2, §7.3 (the owner, 2026-11-30; the sketch's `oe-home`, `oe-samples-remove`, `oe-products`):
// a new shop shows its seller sample products in a preview of its own pages. Home and Products say so once, in one card,
// until the seller removes them; শপটা দেখুন opens that signed preview while they show, and the shop itself after.

const SHOP = 'https://megh.lytro.app';
const PREVIEW = new RegExp(`^${SHOP.replace(/\./g, '\\.')}/preview/shop\\?t=preview-token-\\d+$`);
const NEW_SHOP: ShopState = {
  ...DAY_ONE,
  products: { limit: 20, products: [] },
  sampleProducts: true,
};

async function open(page: Page, path: string, state: ShopState): Promise<ApiLog> {
  const log = await mockApi(page, state);
  await page.goto(`/${SLUG}${path}`);
  return log;
}

function main(page: Page) {
  return page.getByRole('main');
}

function samplesCard(page: Page) {
  return main(page)
    .locator('div')
    .filter({
      has: page.getByText('শপ দেখাতে কিছু স্যাম্পল প্রোডাক্ট দেওয়া আছে', { exact: true }),
    })
    .last();
}

const top = async (page: Page, text: string): Promise<number> =>
  (await main(page).getByText(text, { exact: true }).first().boundingBox())?.y ?? -1;

test('a new shop: the card on Home after the own-shop card, and শপটা দেখুন opens the seller’s preview', async ({
  page,
}) => {
  await open(page, '', NEW_SHOP);
  const card = samplesCard(page);
  await expect(card).toBeVisible();
  await expect(
    card.getByText(
      'শুধু আপনি দেখছেন, কাস্টমার দেখেন না। আপনার প্রোডাক্ট এই লিস্টে থাকে, স্যাম্পলগুলো থাকে না।',
      { exact: true },
    ),
  ).toBeVisible();
  await expect(card.getByRole('button', { name: 'স্যাম্পল প্রোডাক্ট সরান' })).toBeVisible();
  // The link card, then আপনার শপ আপনার মতো সাজান, then the samples, then the set-up checklist.
  const own = await top(page, 'আপনার শপ আপনার মতো সাজান');
  const samples = await top(page, 'শপ দেখাতে কিছু স্যাম্পল প্রোডাক্ট দেওয়া আছে');
  const checklist = await top(page, 'শপ প্রস্তুত করুন');
  expect(own).toBeLessThan(samples);
  expect(samples).toBeLessThan(checklist);
  // Every শপটা দেখুন -- the link card's and the own-shop card's -- opens the signed preview, in a new tab.
  const links = main(page).getByRole('link', { name: 'শপটা দেখুন' });
  await expect(links).toHaveCount(2);
  for (const link of await links.all()) {
    await expect(link).toHaveAttribute('href', PREVIEW);
    await expect(link).toHaveAttribute('target', '_blank');
  }
});

// ONBOARDING-FLOW-DESIGN §7.10 (the owner, 2026-12-03: "When anyone land on product add screen all samples are
// deleted automatically"): the add form takes them away once, silently, by the same DELETE /samples -- the first
// landing or any visit -- for someone who may manage products, never in a Lytro setup session.
test('opening the add form takes the samples away once, and Home’s card is gone after', async ({
  page,
}) => {
  const log = await open(page, '/products/new?first=1', NEW_SHOP);
  await expect(main(page).getByLabel('নাম', { exact: true })).toBeVisible();
  await expect
    .poll(
      () => log.calls.filter((call) => call.method === 'DELETE' && call.path === '/samples').length,
    )
    .toBe(1);
  // No question sheet: the form is the form.
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.goto(`/${SLUG}/products/new`);
  await expect(main(page).getByLabel('নাম', { exact: true })).toBeVisible();
  await page.goto(`/${SLUG}`);
  await expect(main(page).getByText('শপ দেখাতে কিছু স্যাম্পল প্রোডাক্ট দেওয়া আছে')).toHaveCount(0);
  expect(
    log.calls.filter((call) => call.method === 'DELETE' && call.path === '/samples'),
  ).toHaveLength(1);
});

test('the add form never takes them in a setup session, for staff who may not manage products, or once gone', async ({
  page,
}) => {
  const setup = await open(page, '/products/new', {
    ...NEW_SHOP,
    setup: { operator: 'Rahim', endsAt: new Date(Date.now() + 3_600_000).toISOString() },
  });
  await expect(main(page).getByLabel('নাম', { exact: true })).toBeVisible();
  await page.waitForTimeout(300);
  expect(setup.calls.some((call) => call.method === 'DELETE' && call.path === '/samples')).toBe(
    false,
  );

  const staff = await open(page, '/products', {
    ...NEW_SHOP,
    isOwner: false,
    permissions: ['products:read'],
  });
  await expect(samplesCard(page)).toBeVisible();
  expect(staff.calls.some((call) => call.method === 'DELETE' && call.path === '/samples')).toBe(
    false,
  );

  const gone = await open(page, '/products/new', DAY_ONE);
  await expect(main(page).getByLabel('নাম', { exact: true })).toBeVisible();
  await page.waitForTimeout(300);
  expect(gone.calls.some((call) => call.method === 'DELETE' && call.path === '/samples')).toBe(
    false,
  );
});

test('Products says it under the title, above the section chips; the samples are never rows', async ({
  page,
}) => {
  await open(page, '/products', NEW_SHOP);
  const card = samplesCard(page);
  await expect(card).toBeVisible();
  await expect(card.getByRole('button', { name: 'স্যাম্পল প্রোডাক্ট সরান' })).toBeVisible();
  // On a phone the title and the hub's chips are in the page (from 1024 px the header and the rail carry them).
  if ((page.viewportSize()?.width ?? 0) < 1024) {
    const title = main(page).getByRole('heading', { name: 'প্রোডাক্ট', exact: true });
    const chips = main(page).getByRole('link', { name: 'ক্যাটাগরি' }).first();
    const cardTop = (await card.boundingBox())?.y ?? -1;
    expect((await title.boundingBox())?.y ?? -1).toBeLessThan(cardTop);
    expect(cardTop).toBeLessThan((await chips.boundingBox())?.y ?? -1);
  }
  // The list itself stays the shop's own: empty, as a new shop's is.
  await expect(main(page).getByText(/এখনো কোনো প্রোডাক্ট নেই/)).toBeVisible();
});

test('a shop without samples shows no card and opens the shop itself', async ({ page }) => {
  const log = await open(page, '', DAY_ONE);
  await expect(main(page).getByRole('link', { name: 'শপটা দেখুন' }).first()).toHaveAttribute(
    'href',
    SHOP,
  );
  await expect(main(page).getByText('শপ দেখাতে কিছু স্যাম্পল প্রোডাক্ট দেওয়া আছে')).toHaveCount(0);
  await page.goto(`/${SLUG}/products`);
  await expect(
    main(page)
      .getByRole('link', { name: /প্রোডাক্ট যোগ করুন/ })
      .first(),
  ).toBeVisible();
  await expect(main(page).getByText('শপ দেখাতে কিছু স্যাম্পল প্রোডাক্ট দেওয়া আছে')).toHaveCount(0);
  expect(log.calls.some((call) => call.path === '/samples/preview')).toBe(false);
});

test('a staff member who may not manage products reads the card, with no way to remove them', async ({
  page,
}) => {
  await open(page, '/products', {
    ...NEW_SHOP,
    isOwner: false,
    signIn: 'staff',
    permissions: ['products:read'],
  });
  const card = samplesCard(page);
  await expect(card).toBeVisible();
  await expect(card.getByRole('button', { name: 'স্যাম্পল প্রোডাক্ট সরান' })).toHaveCount(0);
});

test('removing them asks once; থাক keeps them, সরান takes both cards and the preview away', async ({
  page,
}) => {
  const log = await open(page, '', NEW_SHOP);
  const card = samplesCard(page);
  await card.getByRole('button', { name: 'স্যাম্পল প্রোডাক্ট সরান' }).click();
  const sheet = page.getByRole('dialog', { name: 'স্যাম্পল প্রোডাক্ট সরাবেন?' });
  await expect(
    sheet.getByText(
      'আপনার শপের প্রিভিউ থেকে সব স্যাম্পল প্রোডাক্ট আর তাদের ক্যাটাগরি সরে যাবে। আপনার নিজের প্রোডাক্ট আর ক্যাটাগরি যেমন আছে থাকবে।',
      { exact: true },
    ),
  ).toBeVisible();
  // The owner, 2026-11-30: the sheet does not say they never come back.
  await expect(sheet.getByText(/ফিরে আসে না/)).toHaveCount(0);
  await sheet.getByRole('button', { name: 'থাক' }).click();
  await expect(sheet).toBeHidden();
  await expect(card).toBeVisible();
  expect(log.calls.some((call) => call.method === 'DELETE' && call.path === '/samples')).toBe(
    false,
  );

  await card.getByRole('button', { name: 'স্যাম্পল প্রোডাক্ট সরান' }).click();
  const removed = page.waitForRequest(
    (request) => request.method() === 'DELETE' && request.url().endsWith('/api/v1/samples'),
  );
  await sheet.getByRole('button', { name: 'সরান', exact: true }).click();
  await removed;
  await expect(sheet).toBeHidden();
  await expect(main(page).getByText('শপ দেখাতে কিছু স্যাম্পল প্রোডাক্ট দেওয়া আছে')).toHaveCount(0);
  for (const link of await main(page).getByRole('link', { name: 'শপটা দেখুন' }).all()) {
    await expect(link).toHaveAttribute('href', SHOP);
  }
  await page.goto(`/${SLUG}/products`);
  await expect(
    main(page)
      .getByRole('link', { name: /প্রোডাক্ট যোগ করুন/ })
      .first(),
  ).toBeVisible();
  await expect(main(page).getByText('শপ দেখাতে কিছু স্যাম্পল প্রোডাক্ট দেওয়া আছে')).toHaveCount(0);
});

test('a removal that fails says so in the sheet and keeps the samples', async ({ page }) => {
  await open(page, '', {
    ...NEW_SHOP,
    faults: [
      {
        method: 'DELETE',
        path: /^\/samples$/,
        status: 403,
        code: 'forbidden',
        message: 'এই কাজ করার অনুমতি আপনার নেই।',
      },
    ],
  });
  const card = samplesCard(page);
  await card.getByRole('button', { name: 'স্যাম্পল প্রোডাক্ট সরান' }).click();
  const sheet = page.getByRole('dialog', { name: 'স্যাম্পল প্রোডাক্ট সরাবেন?' });
  await sheet.getByRole('button', { name: 'সরান', exact: true }).click();
  await expect(sheet.getByText('এই কাজ করার অনুমতি আপনার নেই।')).toBeVisible();
  await expect(sheet).toBeVisible();
  await sheet.getByRole('button', { name: 'থাক' }).click();
  await expect(card).toBeVisible();
});

test('in English, the card and the sheet say it in the sketch’s words', async ({ page }) => {
  await open(page, '', { ...NEW_SHOP, language: 'en' });
  const card = main(page)
    .locator('div')
    .filter({
      has: page.getByText('A few sample products show what your shop will look like', {
        exact: true,
      }),
    })
    .last();
  await expect(
    card.getByText(
      'Only you see them, never your customers. Your own products are in this list; the samples are not.',
    ),
  ).toBeVisible();
  await card.getByRole('button', { name: 'Remove the samples' }).click();
  const sheet = page.getByRole('dialog', { name: 'Remove the sample products?' });
  await expect(sheet.getByRole('button', { name: 'Keep them' })).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Remove', exact: true })).toBeVisible();
});
