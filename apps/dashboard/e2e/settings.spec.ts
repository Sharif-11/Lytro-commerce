import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { DAY_ONE, mockApi, SLUG, type ApiLog, type ShopState } from './support/mock-api';
import { drawnExports, drawnSettings } from './support/settings';

// TENANT-DASHBOARD-DESIGN §7.16, Slice 11.6: Settings -- its rows by permission and what comes later, Shop details with
// the name, logo, shop type and contact details, and Data export (Brand identity's editor is brand.spec.ts); §7.29, Slice
// 12a: Storefront, the shop's link and the switch. Each test runs on a phone and on a desktop (playwright.config.ts).

// A one-pixel PNG, as a file the browser would send.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

async function open(page: Page, path: string, state: ShopState = {}): Promise<ApiLog> {
  const log = await mockApi(page, { language: 'en', ...state });
  await page.goto(`/${SLUG}${path}`);
  return log;
}

function main(page: Page) {
  return page.getByRole('main');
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

test('lists the shop’s settings, SMS, Notifications and the fake order check live', async ({
  page,
}) => {
  await open(page, '/settings');
  for (const [name, href] of [
    ['Shop details', '/settings/shop'],
    ['Delivery', '/delivery'],
    ['Couriers', '/settings/couriers'],
    ['Brand identity', '/settings/brand'],
    ['Storefront', '/settings/storefront'],
    ['Data export', '/settings/export'],
    ['SMS', '/settings/sms'],
    ['Notifications', '/settings/notifications'],
    ['Fake order check', '/settings/fraud-checks'],
  ] as const) {
    await expect(main(page).getByRole('link', { name: new RegExp(`^${name}`) })).toHaveAttribute(
      'href',
      `/${SLUG}${href}`,
    );
  }
  // Part 37's `p37-settings`: SMS, Notifications and the fake order check are live, so Coming later is gone.
  await expect(main(page).getByText('Coming later')).toHaveCount(0);
  await expect(main(page).getByText('Arrives in Phase 7')).toHaveCount(0);
  await expectAccessible(page);
});

test('staff who manage settings see them, and the export stays the owner’s', async ({ page }) => {
  await open(page, '/settings', { isOwner: false, permissions: ['settings:manage'] });
  await expect(main(page).getByRole('link', { name: /^Shop details/ })).toBeVisible();
  await expect(main(page).getByRole('link', { name: /^Data export/ })).toHaveCount(0);
});

test('Shop details shows what is saved and saves the name, contact and shop type at once', async ({
  page,
}) => {
  const log = await open(page, '/settings/shop');
  await expect(main(page).getByLabel('Shop name')).toHaveValue('Megh Fashion');
  await expect(main(page).getByLabel('Support phone')).toHaveValue('01711234567');
  await expect(main(page).getByLabel('What you mainly sell')).toHaveValue('clothing');
  await expect(main(page).getByLabel('Shop address')).toHaveValue('24/B, Mirpur 10, Dhaka 1216');
  // The shop's link with Copy, and the owner's way to change it (SHOP-LINK-CHANGE-DESIGN, `slc-details`).
  await expect(main(page).getByRole('group', { name: 'Shop link' })).toContainText(
    `${SLUG}.lytro.app`,
  );
  await expect(main(page).getByRole('button', { name: 'Change the shop link' })).toBeEnabled();
  await expectAccessible(page);

  await main(page).getByLabel('Shop name').fill('Megh Fashion House');
  // SLC-19: the new name would take its link along; this owner keeps the link they have.
  await expect(main(page).getByTestId('name-follow')).toContainText(
    'The shop link changes too: megh-fashion-house.lytro.app',
  );
  await main(page).getByRole('checkbox', { name: 'Keep the current link' }).check();
  await main(page).getByLabel('Support phone').fill('1811 222 333');
  await main(page).getByLabel('Email').fill('hello@megh.example');
  await main(page).getByLabel('Shop address').fill('');
  await main(page).getByLabel('What you mainly sell').selectOption('cosmetics');
  await main(page).getByRole('button', { name: 'Save' }).first().click();
  await expect(page.getByRole('status')).toHaveText('Saved');
  expect(log.sent('PATCH', '/shop-settings')).toEqual({
    shopName: 'Megh Fashion House',
    contactPhone: '+8801811222333',
    contactEmail: 'hello@megh.example',
    businessAddress: null,
    // UI/UX batch 2, item 2.1: the storefront's WhatsApp, Messenger and Facebook page, left empty.
    whatsapp: null,
    messenger: null,
    facebookPage: null,
  });
  expect(log.sent('PUT', '/business-type')).toEqual({ businessType: 'cosmetics' });
  // TEN-19: the dashboard follows the new name at once, without a reload; the shop's link unchanged.
  await page.getByRole('link', { name: 'Menu' }).filter({ visible: true }).first().click();
  await expect(main(page).getByText('Megh Fashion House', { exact: true })).toBeVisible();
  await expect(main(page).getByText(`${SLUG}.lytro.app`, { exact: false })).toBeVisible();
});

test('with no WhatsApp, the owner’s phone is offered and saved with one tap', async ({ page }) => {
  // Batch 4 (the owner, 2026-12-02; sketch `wa-prefill`): nothing is saved until the tap, and only that number goes.
  const log = await open(page, '/settings/shop', {
    settings: { ...drawnSettings('en'), whatsapp: null, whatsappOffer: '01711234567' },
  });
  const ask = main(page).getByText('Is this number on WhatsApp?');
  await expect(ask).toContainText('01711234567');
  await expect(main(page).getByLabel('WhatsApp number')).toHaveValue('');
  expect(log.sent('PATCH', '/shop-settings')).toBeUndefined();
  await main(page).getByRole('button', { name: 'Yes, this one' }).click();
  await expect(page.getByRole('status')).toHaveText('Saved');
  expect(log.sent('PATCH', '/shop-settings')).toEqual({ whatsapp: '01711234567' });
  await expect(main(page).getByLabel('WhatsApp number')).toHaveValue('01711234567');
  await expect(ask).toHaveCount(0);
});

test('Another number puts the offer away and opens the WhatsApp field', async ({ page }) => {
  await open(page, '/settings/shop', {
    settings: { ...drawnSettings('en'), whatsapp: null, whatsappOffer: '01711234567' },
  });
  await main(page).getByRole('button', { name: 'Another number' }).click();
  await expect(main(page).getByText('Is this number on WhatsApp?')).toHaveCount(0);
  await expect(main(page).getByLabel('WhatsApp number')).toBeFocused();
});

test('Home’s Add WhatsApp step offers the owner’s phone with the same one tap', async ({
  page,
}) => {
  // Sketch `wa-home-step`: first of "later, when you need them"; Another number opens Shop details.
  const log = await open(page, '', {
    ...DAY_ONE,
    settings: { ...drawnSettings('en'), whatsapp: null, whatsappOffer: '01711234567' },
    home: {
      ...DAY_ONE.home,
      checklist: {
        ...(DAY_ONE.home?.checklist as Record<string, unknown>),
        whatsapp: false,
        whatsappOffer: '01711234567',
      },
    },
  });
  await expect(main(page).getByText('Add WhatsApp')).toBeVisible();
  await expect(main(page).getByText('Is this number on WhatsApp?')).toContainText('01711234567');
  await main(page).getByRole('button', { name: 'Yes, this one' }).click();
  await expect.poll(() => log.sent('PATCH', '/shop-settings')).toEqual({ whatsapp: '01711234567' });
  await page.goto(`/${SLUG}`);
  await main(page).getByRole('button', { name: 'Another number' }).click();
  await expect(page).toHaveURL(new RegExp(`/${SLUG}/settings/shop$`));
});

test('a shop that has its WhatsApp is offered nothing', async ({ page }) => {
  await open(page, '/settings/shop', {
    settings: { ...drawnSettings('en'), whatsapp: '01811222333', whatsappOffer: '01711234567' },
  });
  await expect(main(page).getByLabel('WhatsApp number')).toHaveValue('01811222333');
  await expect(main(page).getByText('Is this number on WhatsApp?')).toHaveCount(0);
});

test('a support phone that is not a mobile number is not sent', async ({ page }) => {
  const log = await open(page, '/settings/shop');
  await main(page).getByLabel('Support phone').fill('1234');
  await main(page).getByRole('button', { name: 'Save' }).first().click();
  await expect(main(page).getByText('Enter a mobile number, like 1711 234 567.')).toBeVisible();
  expect(log.calls.some((call) => call.method === 'PATCH')).toBe(false);
});

test('an unchanged shop type is not sent again', async ({ page }) => {
  const log = await open(page, '/settings/shop');
  await main(page).getByRole('button', { name: 'Save' }).first().click();
  await expect(page.getByRole('status')).toHaveText('Saved');
  expect(log.calls.some((call) => call.path === '/business-type')).toBe(false);
});

test('uploads a logo, prepared by the server, and shows it', async ({ page }) => {
  const log = await open(page, '/settings/shop');
  await main(page).getByLabel('Upload').setInputFiles({
    name: 'logo.png',
    mimeType: 'image/png',
    buffer: PNG,
  });
  await expect(page.getByRole('status')).toHaveText('Logo saved');
  expect(log.sent('POST', '/media/uploads')).toEqual({
    kind: 'image',
    contentType: 'image/png',
    bytes: PNG.length,
    purpose: 'shop_logo',
  });
  expect(log.calls.some((call) => call.path === '/media/m-logo/finish')).toBe(true);
  expect(log.sent('PUT', '/shop-settings/logo')).toEqual({ mediaId: 'm-logo' });
  await expect(main(page).locator('img').first()).toBeVisible();
});

test('a file that is not an image is turned away before it is sent', async ({ page }) => {
  const log = await open(page, '/settings/shop');
  await main(page)
    .getByLabel('Upload')
    .setInputFiles({
      name: 'notes.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('not an image'),
    });
  await expect(main(page).getByText('Use a JPEG, PNG or WebP image.')).toBeVisible();
  expect(log.calls.some((call) => call.path === '/media/uploads')).toBe(false);
});

test('an image the server cannot use says so, and the logo stays', async ({ page }) => {
  const settings = drawnSettings('en');
  settings.upload = { refused: 'unreadable' };
  const log = await open(page, '/settings/shop', { settings });
  await main(page).getByLabel('Upload').setInputFiles({
    name: 'logo.png',
    mimeType: 'image/png',
    buffer: PNG,
  });
  await expect(main(page).getByText('The image could not be used. Try another one.')).toBeVisible();
  expect(log.calls.some((call) => call.path === '/shop-settings/logo')).toBe(false);
});

test('Data export lists each request in its state, and asks again', async ({ page }) => {
  const log = await open(page, '/settings/export', { money: { exports: drawnExports() } });
  await expect(main(page).getByText('20 Oct 2026 · 11:50')).toBeVisible();
  await expect(main(page).getByText('Preparing')).toBeVisible();
  await expect(main(page).getByText('CSV + JSON · 18 MB · lasts 24 hours')).toBeVisible();
  // KNOWN-GAPS §113: fetched as every call is, so it names this shop.
  const asked = page.waitForRequest((request) =>
    request.url().includes('/exports/export-2/download'),
  );
  const saved = page.waitForEvent('download');
  await main(page).getByRole('button', { name: 'Download' }).click();
  expect((await asked).headers()['x-lytro-shop']).toBeTruthy();
  expect((await saved).suggestedFilename()).toBe('data-export-export-2.zip');
  await expectAccessible(page);
  await main(page).getByRole('button', { name: 'Failed, try again' }).click();
  await expect.poll(() => log.calls.filter((call) => call.method === 'POST').length).toBe(1);
  expect(log.calls.some((call) => call.method === 'POST' && call.path === '/exports')).toBe(true);
});

test('with no export yet, the owner asks for the first', async ({ page }) => {
  const log = await open(page, '/settings/export');
  await expect(main(page).getByText('No exports yet.', { exact: false })).toBeVisible();
  await main(page).getByRole('button', { name: 'Request an export' }).click();
  await expect(main(page).getByText('Preparing')).toBeVisible();
  expect(log.calls.some((call) => call.method === 'POST' && call.path === '/exports')).toBe(true);
});

test('staff reaching Data export are told it is the owner’s', async ({ page }) => {
  const log = await open(page, '/settings/export', {
    isOwner: false,
    permissions: ['settings:manage'],
  });
  await expect(main(page).getByText('Only the owner can download.')).toBeVisible();
  await expect(main(page).getByRole('button', { name: 'Request an export' })).toHaveCount(0);
  expect(log.calls.some((call) => call.path === '/exports')).toBe(false);
});

test('Home’s logo item opens Shop details, where the logo is uploaded', async ({ page }) => {
  await open(page, '', DAY_ONE);
  await main(page).getByRole('link', { name: 'Upload your logo' }).click();
  await expect(page).toHaveURL(`/${SLUG}/settings/shop`);
  await expect(main(page).getByRole('button', { name: 'Upload' })).toBeVisible();
});

test('Storefront gives the shop’s link to copy and open, with the switch on', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page, '/settings/storefront');
  await expect(main(page).getByText(`${SLUG}.lytro.app`, { exact: true })).toBeVisible();
  await expect(main(page).getByRole('link', { name: 'Open' })).toHaveAttribute(
    'href',
    `https://${SLUG}.lytro.app`,
  );
  await expect(main(page).getByRole('switch', { name: 'Storefront on' })).toBeChecked();
  await expect(main(page).getByText('Anyone with the link sees your shop.')).toBeVisible();
  await expectAccessible(page);
  await main(page).getByRole('button', { name: 'Copy' }).click();
  await expect(page.getByRole('status')).toHaveText('Link copied');
  // VISIT-COUNTER-PLAN §5: a copy carries Lytro's copy tag; the address shown and Open stay plain.
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    `https://${SLUG}.lytro.app/?s=copy`,
  );
});

test('turning the storefront off asks first and says what happens; Cancel keeps it on', async ({
  page,
}) => {
  const log = await open(page, '/settings/storefront');
  await main(page).getByRole('switch', { name: 'Storefront on' }).click();
  const dialog = page.getByRole('dialog', { name: 'Turn the storefront off?' });
  await expect(dialog).toContainText(`Opening ${SLUG}.lytro.app shows "Nothing here" at once.`);
  await expect(dialog).toContainText('Product landing pages keep working.');
  await expectAccessible(page);
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(main(page).getByRole('switch', { name: 'Storefront on' })).toBeChecked();
  expect(log.calls.some((call) => call.method === 'PATCH')).toBe(false);

  await main(page).getByRole('switch', { name: 'Storefront on' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Turn off' }).click();
  await expect(page.getByRole('status')).toHaveText('The storefront is off');
  expect(log.sent('PATCH', '/shop-settings')).toEqual({ storefrontEnabled: false });
  await expect(main(page).getByRole('switch', { name: 'Storefront on' })).not.toBeChecked();
  await expect(main(page).getByText('Off', { exact: true })).toBeVisible();
  await expect(
    main(page).getByText('Off: the link shows "Nothing here".', { exact: false }),
  ).toBeVisible();
});

test('turning the storefront back on is at once', async ({ page }) => {
  const log = await open(page, '/settings/storefront', {
    settings: { ...drawnSettings('en'), storefrontEnabled: false },
  });
  await expect(main(page).getByText('Off', { exact: true })).toBeVisible();
  await main(page).getByRole('switch', { name: 'Storefront on' }).click();
  await expect(page.getByRole('status')).toHaveText('The storefront is on');
  expect(log.sent('PATCH', '/shop-settings')).toEqual({ storefrontEnabled: true });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(main(page).getByRole('switch', { name: 'Storefront on' })).toBeChecked();
});
