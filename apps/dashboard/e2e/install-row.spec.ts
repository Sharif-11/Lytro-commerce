import { expect, test, type Page } from '@playwright/test';
import { DAY_ONE, mockApi, SLUG, type ApiLog, type ShopState } from './support/mock-api';
import {
  BILLING_STAFF,
  inFacebookOnAndroid,
  inFacebookOnAnIphone,
  offerInstall,
  onAndroid,
  onAnIphone,
} from './support/menu';

// TENANT-DASHBOARD-DESIGN §7.1a (the sketch's `app-first*` and `app-home*`, approved by the owner 2026-11-26): the app
// offered, its one action following the browser -- on Home inside the shop's bold link card, right after শপটা দেখুন, and
// once in the sheet after the shop's first product (`oe-saved`), even if the row was closed. ONBOARDING-FLOW-DESIGN
// §7.9 (the owner, 2026-12-03): the first landing no longer has the link card or the row -- the tour's install step
// offers the app -- so every row case is Home's. And AUTH-12 amended: someone still signed in who opens the entry screen
// goes to their shop.

async function open(page: Page, path: string, state: ShopState = {}): Promise<ApiLog> {
  const log = await mockApi(page, { language: 'en', ...state });
  await page.goto(`/${SLUG}${path}`);
  await expect(page.getByRole('main').getByRole('heading').first()).toBeAttached();
  return log;
}

const main = (page: Page) => page.getByRole('main');

/** Decision 1 (the owner, 2026-12-14): a new product is saved with a photo or a video; one photo, uploaded. */
async function withPhoto(page: Page): Promise<void> {
  await main(page)
    .locator('input[type=file][accept^="image"]')
    .first()
    .setInputFiles({ name: 'shirt.png', mimeType: 'image/png', buffer: Buffer.alloc(2048, 1) });
  await expect(main(page).getByRole('button', { name: 'Photo 1', exact: true })).toBeVisible();
}
const row = (page: Page) => main(page).getByText('Install the app', { exact: true });
/** Home's bold link card (§7.50), by its label. */
const linkCard = (page: Page) => main(page).getByText('Your shop', { exact: true });

test.describe('on a phone', () => {
  test.skip(
    ({ isMobile }) => !isMobile,
    'the row is a phone’s; a computer installs from its address bar',
  );

  test("where Chrome offers it, Install sits in Home's link card after See your shop and opens the browser's dialog", async ({
    page,
  }) => {
    await open(page, '', DAY_ONE);
    await expect(linkCard(page)).toBeVisible();
    await expect(row(page)).toHaveCount(0);
    await offerInstall(page);
    await expect(row(page)).toBeVisible();
    // Inside the link card, right after See your shop (the owner, 2026-11-30).
    const rowTop = (await row(page).boundingBox())?.y ?? -Infinity;
    const seeBottom = await main(page)
      .locator('#shop-link')
      .getByRole('link', { name: 'See your shop' })
      .boundingBox();
    expect(rowTop).toBeGreaterThan((seeBottom?.y ?? Infinity) + (seeBottom?.height ?? 0) - 1);

    await main(page).getByRole('button', { name: 'Install', exact: true }).click();
    await expect.poll(() => page.evaluate(() => document.body.dataset['prompted'])).toBe('yes');
    await expect(row(page)).toHaveCount(0);
    await expect(linkCard(page)).toBeVisible();
  });

  test("Facebook's own browser on Android opens the shop's Home in Chrome", async ({ page }) => {
    await inFacebookOnAndroid(page);
    await open(page, '', DAY_ONE);
    await expect(row(page)).toBeVisible();
    const link = main(page).getByRole('link', { name: 'Open in Chrome' });
    await expect(link).toBeVisible();
    const href = (await link.getAttribute('href')) ?? '';
    const host = new URL(page.url()).host;
    expect(href).toBe(
      `intent://${host}/${SLUG}#Intent;scheme=http;package=com.android.chrome;` +
        `S.browser_fallback_url=${encodeURIComponent(`http://${host}/${SLUG}`)};end`,
    );
    await expect(main(page).getByRole('button', { name: 'Install', exact: true })).toHaveCount(0);
  });

  test('Open in Chrome asks for a one-time link to Home first, so Chrome opens signed in (§7.7)', async ({
    page,
  }) => {
    await inFacebookOnAndroid(page);
    const log = await open(page, '', DAY_ONE);
    // Asked for at the tap, never ahead of it.
    expect(log.calls.some((call) => call.path === '/hand-off')).toBe(false);
    await main(page).getByRole('link', { name: 'Open in Chrome' }).click();
    await expect.poll(() => log.sent('POST', '/hand-off')).toEqual({ to: 'home' });
  });

  test("a link that can't be had still opens Chrome at the plain address, saying nothing (§7.7)", async ({
    page,
  }) => {
    await inFacebookOnAndroid(page);
    const log = await open(page, '', { ...DAY_ONE, handOff: 'unavailable' });
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await main(page).getByRole('link', { name: 'Open in Chrome' }).click();
    await expect.poll(() => log.sent('POST', '/hand-off')).toEqual({ to: 'home' });
    expect(errors).toEqual([]);
    await expect(main(page).getByText(/couldn|try again|আবার চেষ্টা/i)).toHaveCount(0);
  });

  test("an iPhone gets Apple's two taps, no button; closed, the row stays away on this device", async ({
    page,
  }) => {
    await onAnIphone(page);
    await open(page, '', DAY_ONE);
    await expect(row(page)).toBeVisible();
    await expect(main(page).getByText('Share → Add to Home Screen', { exact: true })).toBeVisible();
    await expect(main(page).getByRole('button', { name: 'Install', exact: true })).toHaveCount(0);

    await main(page).getByRole('button', { name: 'Not now' }).click();
    await expect(row(page)).toHaveCount(0);
    // The link card stays; Home opened again doesn't bring the row back.
    await expect(linkCard(page)).toBeVisible();
    await page.reload();
    await expect(main(page).getByText('Add your first product').first()).toBeVisible();
    await expect(row(page)).toHaveCount(0);
  });

  test("Facebook's browser on an iPhone says Safari first", async ({ page }) => {
    await inFacebookOnAnIphone(page);
    await open(page, '', DAY_ONE);
    await expect(
      main(page).getByText('⋯ → Open in Safari → Share → Add to Home Screen', { exact: true }),
    ).toBeVisible();
  });

  test('app-home: Home offers it to the owner, by the ⋮ menu before Chrome offers; never to staff', async ({
    page,
  }) => {
    await onAndroid(page);
    await open(page, '', DAY_ONE);
    await expect(row(page)).toBeVisible();
    await expect(
      main(page).getByText('⋮ → Install app / Add to Home screen', { exact: true }),
    ).toBeVisible();
    // The add form never shows it, the first landing included (§7.9): only Home does.
    for (const path of ['/products/new?first=1', '/products/new']) {
      await page.goto(`/${SLUG}${path}`);
      await expect(main(page).getByLabel('Name', { exact: true })).toBeVisible();
      await expect(linkCard(page)).toHaveCount(0);
      await expect(row(page)).toHaveCount(0);
    }
  });

  test('a staff member is never offered it on Home', async ({ page }) => {
    await onAndroid(page);
    await open(page, '', BILLING_STAFF);
    await expect(main(page).getByRole('heading').first()).toBeVisible();
    await expect(row(page)).toHaveCount(0);
  });

  test("oe-saved: after the shop's first product the sheet pushes the app before the link, even once the row was closed", async ({
    page,
  }) => {
    await onAnIphone(page);
    await open(page, '', {
      ...DAY_ONE,
      products: { limit: 20, products: [] },
    });
    await main(page).getByRole('button', { name: 'Not now' }).click();
    await expect(row(page)).toHaveCount(0);
    await page.goto(`/${SLUG}/products/new?first=1`);
    await withPhoto(page);
    await main(page).getByLabel('Name', { exact: true }).fill('Casual shirt');
    await main(page).getByLabel('Price', { exact: true }).fill('1250');
    await main(page).getByRole('button', { name: 'Save', exact: true }).first().click();
    const saved = page.getByRole('dialog', { name: /Product saved/ });
    await expect(saved).toBeVisible();
    const push = saved.getByText('Install the app to hear about orders the moment they come');
    await expect(push).toBeVisible();
    await expect(saved).toContainText(
      'Your shop app sits on the home screen and tells you when an order comes.',
    );
    await expect(saved.getByText('Install the app', { exact: true })).toBeVisible();
    // Under the product, before its link to share.
    const pushTop = (await push.boundingBox())?.y ?? Infinity;
    const shareTop =
      (await saved.getByText('Share its link: shoppers can order right from it.').boundingBox())
        ?.y ?? -Infinity;
    expect(pushTop).toBeLessThan(shareTop);
  });

  test('oe-saved: a later product saved pushes nothing', async ({ page }) => {
    await onAnIphone(page);
    await open(page, '/products/new', DAY_ONE);
    await withPhoto(page);
    await main(page).getByLabel('Name', { exact: true }).fill('Casual shirt');
    await main(page).getByLabel('Price', { exact: true }).fill('1250');
    await main(page).getByRole('button', { name: 'Save', exact: true }).first().click();
    const saved = page.getByRole('dialog', { name: /Product saved/ });
    await expect(saved).toBeVisible();
    await expect(
      saved.getByText('Install the app to hear about orders the moment they come'),
    ).toHaveCount(0);
  });

  test('a browser that is neither a phone nor offering shows nothing', async ({ page }) => {
    await open(page, '', DAY_ONE);
    await expect(linkCard(page)).toBeVisible();
    await expect(row(page)).toHaveCount(0);
  });
});

test('on a computer the row stays hidden, even where the browser offers to install', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop', 'a computer’s');
  await open(page, '', DAY_ONE);
  await offerInstall(page);
  await expect(linkCard(page)).toBeVisible();
  await expect(row(page)).toBeHidden();
});

test.describe('the entry screen, signed in (AUTH-12 amended)', () => {
  test("goes to the shop from lytro.app's sign-in and open-a-shop links", async ({ page }) => {
    await mockApi(page, { language: 'en' });
    await page.goto('/sign-in?mode=password');
    await expect(page).toHaveURL(`/${SLUG}`);
    await page.goto('/sign-in');
    await expect(page).toHaveURL(`/${SLUG}`);
  });

  test('keeps a plan picked on pricing on the entry screen', async ({ page }) => {
    await mockApi(page, { language: 'en' });
    const plan = '/sign-in?planId=e9a70aba-078f-4df0-a507-d53a5b8cb810';
    await page.goto(plan);
    await expect(page).toHaveURL(plan);
  });

  test('shows the entry screen to someone signed out', async ({ page }) => {
    await mockApi(page, { language: 'en', ownToken: false });
    await page.goto('/sign-in');
    await expect(page).toHaveURL('/sign-in');
    await expect(page.getByLabel('Phone number').first()).toBeVisible();
  });
});
