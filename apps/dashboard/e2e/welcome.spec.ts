import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { SAMPLE_PREVIEW_SHOWN } from '@lytronix/validators';
import { type Browser, expect, type Page, type Route, test } from '@playwright/test';
import { NODI_WELCOME, servePhotos } from './compare-created-shops';
import { drawnDomain } from './support/domain';
import { DAY_ONE, mockApi, SLUG, type ApiLog, type ShopState } from './support/mock-api';
import { mockOnboarding } from './support/onboarding-api';
import { drawnSettings } from './support/settings';

// ONBOARDING-FLOW-DESIGN §7.6 (the owner, 2026-12-02: "shop first, then add"; the sketch's `oe-first-*`, PNGs 03a to
// 03e): after set-up a new shop's owner sees their own shop with its sample products, full screen; puts the logo on it,
// or leaves it for later; sees the shop wearing it; then adds a product. The shop is the storefront's signed preview in
// a frame, stood in for here, which says when it has drawn. Each test runs on a phone and on a desktop.

const SHOP = 'https://megh.lytro.app';
const PREVIEW = /^https:\/\/megh\.lytro\.app\/preview\/shop\?t=preview-token-\d+$/;
const NEW_SHOP: ShopState = {
  ...DAY_ONE,
  products: { limit: 20, products: [] },
  sampleProducts: true,
};
// A one-pixel PNG, as a file the browser would send.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

/**
 * The shop's preview as the storefront answers it in the frame. A preview page says it has drawn
 * (`SAMPLE_PREVIEW_SHOWN`); one that never says so, or a load that fails, is the shop that didn't open.
 */
async function serveShop(
  page: Page,
  how: 'draws' | 'silent' | 'fails' = 'draws',
  body = '<h1>Megh Fashion</h1>',
): Promise<void> {
  await page.route(`${SHOP}/preview/shop**`, (route: Route) => {
    if (how === 'fails') return route.abort('connectionrefused');
    const said =
      how === 'draws'
        ? `<script>parent.postMessage({ type: ${JSON.stringify(SAMPLE_PREVIEW_SHOWN)} }, '*')</script>`
        : '';
    return route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: `<!doctype html><body style="margin:0">${body}${said}</body>`,
    });
  });
}

async function open(
  page: Page,
  path: string,
  state: ShopState = NEW_SHOP,
  how: 'draws' | 'silent' | 'fails' = 'draws',
): Promise<ApiLog> {
  const log = await mockApi(page, state);
  await serveShop(page, how);
  await page.goto(`/${SLUG}${path}`);
  return log;
}

const frame = (page: Page) => page.locator('iframe[title="আপনার শপ"]');
const opening = (page: Page) => page.getByRole('status').filter({ hasText: 'আপনার শপ খুলছে…' });
const isDesktop = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;

test('a new shop’s owner sees the shop with the samples, puts the logo on it, sees it again, then adds (03a–03c)', async ({
  page,
}) => {
  const log = await open(page, '/welcome');
  // Step 1: the shop, framed from its own address, once it has drawn; no app bar or tab bar around it.
  await expect(frame(page)).toHaveAttribute('src', PREVIEW);
  await expect(frame(page).contentFrame().getByText('Megh Fashion')).toBeVisible();
  await expect(opening(page)).toHaveCount(0);
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await expect(page.getByText('আপনার শপ এমন দেখাবে।', { exact: true })).toBeVisible();
  await expect(
    page.getByText('স্যাম্পল প্রোডাক্টগুলো শুধু আপনি দেখছেন, কাস্টমার দেখেন না।'),
  ).toBeVisible();
  // On a computer the shop shows inside a phone (the owner's answer 3): the phone's screen is a phone's width.
  const width = (await frame(page).boundingBox())?.width ?? 0;
  expect(width).toBe(isDesktop(page) ? 390 : (page.viewportSize()?.width ?? 0));

  // Step 2: the logo, uploaded here by Settings' rules.
  await page.getByRole('button', { name: 'লোগো দিন →' }).click();
  await expect(page).toHaveURL(`/${SLUG}/welcome/logo`);
  await expect(page.getByRole('heading', { name: 'আপনার শপের লোগো দিন' })).toBeVisible();
  await expect(page.getByText('শপের উপরে আর ফোনের অ্যাপ আইকনে দেখাবে')).toBeVisible();
  await expect(page.getByText('JPEG, PNG বা WebP ছবি, 5 MB পর্যন্ত')).toBeVisible();
  await expect(page.getByRole('button', { name: 'পরে করব' })).toBeVisible();
  await page.getByTestId('welcome-logo-file').setInputFiles({
    name: 'logo.png',
    mimeType: 'image/png',
    buffer: PNG,
  });
  await expect(page.getByRole('button', { name: 'দেখুন কেমন লাগছে →' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'বদলান' })).toBeVisible();
  // After an upload there is no skip: the one button shows the shop.
  await expect(page.getByRole('button', { name: 'পরে করব' })).toHaveCount(0);
  expect(log.sent('POST', '/media/uploads')).toMatchObject({ purpose: 'shop_logo' });
  expect(log.sent('PUT', '/shop-settings/logo')).toEqual({ mediaId: 'm-logo' });

  // Step 3: the same shop, opened afresh, now wearing the logo.
  await page.getByRole('button', { name: 'দেখুন কেমন লাগছে →' }).click();
  await expect(page).toHaveURL(`/${SLUG}/welcome/done`);
  await expect(frame(page)).toHaveAttribute('src', PREVIEW);
  await expect(opening(page)).toHaveCount(0);
  await expect(page.getByText('লোগোসহ আপনার শপ।', { exact: true })).toBeVisible();
  // §7.7, §7.8: no install step on this browser (not a phone), so on to Lytro's support number.
  await expect(page.getByText('আর একটা ছোট ধাপ, তারপর প্রোডাক্ট।')).toBeVisible();

  // Step 4: Lytro's support number (§7.8).
  await page.getByRole('button', { name: 'এগিয়ে যান →' }).click();
  await expect(page).toHaveURL(`/${SLUG}/welcome/support`);
  await expect(page.getByRole('heading', { name: 'লিট্রো সাপোর্ট নম্বর সেভ করুন' })).toBeVisible();

  // Back goes one step at a time: the shop with the logo, the logo, the first shop.
  await page.goBack();
  await expect(page).toHaveURL(`/${SLUG}/welcome/done`);
  await expect(page.getByText('লোগোসহ আপনার শপ।', { exact: true })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(`/${SLUG}/welcome/logo`);
  await page.goBack();
  await expect(page).toHaveURL(`/${SLUG}/welcome`);
  await expect(page.getByText('আপনার শপ এমন দেখাবে।', { exact: true })).toBeVisible();

  // Step 5: the product form, as built; it takes the samples away (§7.10), so the tour is over and Back lands Home.
  await page.goForward();
  await page.goForward();
  await page.goForward();
  await expect(page).toHaveURL(`/${SLUG}/welcome/support`);
  await page.getByRole('button', { name: 'পরে করব' }).click();
  await expect(page).toHaveURL(`/${SLUG}/products/new`);
  await expect
    .poll(
      () => log.calls.filter((call) => call.method === 'DELETE' && call.path === '/samples').length,
    )
    .toBe(1);
  await page.goBack();
  await expect(page).toHaveURL(`/${SLUG}`);
});

test('পরে করব skips the shop with its logo for the next step, with nothing saved, and Back returns to the logo', async ({
  page,
}) => {
  const log = await open(page, '/welcome/logo');
  await page.getByRole('button', { name: 'পরে করব' }).click();
  // §7.7 case H: the install step where it shows (not on this browser), else the support step.
  await expect(page).toHaveURL(`/${SLUG}/welcome/support`);
  expect(log.calls.some((call) => call.path === '/shop-settings/logo')).toBe(false);
  await page.goBack();
  await expect(page).toHaveURL(`/${SLUG}/welcome/logo`);
});

/** §7.11: the tour's step marks sent so far, as step:choice, in order. */
function marksOf(log: ApiLog): string[] {
  return log.calls
    .filter((call) => call.method === 'POST' && call.path === '/tour/steps')
    .map((call) => {
      const body = call.body as { step: string; choice: string };
      return `${body.step}:${body.choice}`;
    });
}

test('the tour tells Lytro each step its owner reached, once, and what they chose (§7.11)', async ({
  page,
}) => {
  const log = await open(page, '/welcome');
  await expect(page.getByText('আপনার শপ এমন দেখাবে।', { exact: true })).toBeVisible();
  await expect.poll(() => marksOf(log)).toEqual(['shop:shown']);
  await page.getByRole('button', { name: 'লোগো দিন →' }).click();
  await expect.poll(() => marksOf(log)).toEqual(['shop:shown', 'logo:shown']);
  await page.getByRole('button', { name: 'পরে করব' }).click();
  await expect(page).toHaveURL(`/${SLUG}/welcome/support`);
  // Not a phone: the install step is skipped, and said so; then Lytro's support number.
  await expect
    .poll(() => marksOf(log))
    .toEqual([
      'shop:shown',
      'logo:shown',
      'logo:later',
      'install:skipped_computer',
      'support:shown',
    ]);
  // Back to the logo and on again: nothing is told twice.
  await page.goBack();
  await expect(page).toHaveURL(`/${SLUG}/welcome/logo`);
  await page.getByRole('button', { name: 'পরে করব' }).click();
  await page.getByRole('button', { name: 'পরে করব' }).click();
  await expect(page).toHaveURL(`/${SLUG}/products/new`);
  await expect
    .poll(() => marksOf(log))
    .toEqual([
      'shop:shown',
      'logo:shown',
      'logo:later',
      'install:skipped_computer',
      'support:shown',
      'support:later',
      'first_landing:reached',
    ]);
});

test('a mark that fails never holds the tour up (§7.11)', async ({ page }) => {
  const log = await open(page, '/welcome', { ...NEW_SHOP, tourSteps: 'fail' });
  await page.getByRole('button', { name: 'লোগো দিন →' }).click();
  await page.getByRole('button', { name: 'পরে করব' }).click();
  await expect(page).toHaveURL(`/${SLUG}/welcome/support`);
  await page.getByRole('button', { name: 'পরে করব' }).click();
  await expect(page).toHaveURL(`/${SLUG}/products/new`);
  expect(marksOf(log).length).toBeGreaterThan(3);
});

test('with no support WhatsApp set, the tour ends on the product form as before', async ({
  page,
}) => {
  await open(page, '/welcome/done', {
    ...NEW_SHOP,
    helpLine: { whatsapp: null, phone: '01700000000', opensHour: 9, closesHour: 22 },
  });
  await expect(page.getByText('এবার আপনার নিজের প্রোডাক্ট দিন।')).toBeVisible();
  await page.getByRole('button', { name: 'প্রোডাক্ট যোগ করুন →' }).click();
  await expect(page).toHaveURL(`/${SLUG}/products/new`);
  // The support step's own address sends on too.
  await open(page, '/welcome/support', {
    ...NEW_SHOP,
    helpLine: { whatsapp: null, phone: '01700000000', opensHour: 9, closesHour: 22 },
  });
  await expect(page).toHaveURL(`/${SLUG}/products/new`);
});

test('লোগো বেছে নিন opens the picker, and a file that is not a picture is turned away', async ({
  page,
}) => {
  const log = await open(page, '/welcome/logo');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'লোগো বেছে নিন' }).click();
  await chooser;
  await page.getByTestId('welcome-logo-file').setInputFiles({
    name: 'notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('not a picture'),
  });
  await expect(page.getByRole('alert')).toHaveText('JPEG, PNG বা WebP ছবি দিন।');
  expect(log.calls.some((call) => call.path === '/media/uploads')).toBe(false);
  await expect(page.getByRole('button', { name: 'পরে করব' })).toBeVisible();
});

test('while the shop opens it shows the shop’s name, the bar works, and only the shop can say it has drawn (03e)', async ({
  page,
}) => {
  await open(page, '/welcome', NEW_SHOP, 'silent');
  await expect(frame(page)).toHaveAttribute('src', PREVIEW);
  await expect(opening(page)).toBeVisible();
  await expect(opening(page).getByText('মেঘ ফ্যাশন')).toBeVisible();
  // A frame's load alone proves nothing, and neither does the same words from the dashboard's own page.
  await page.evaluate((type) => {
    window.postMessage({ type }, '*');
  }, SAMPLE_PREVIEW_SHOWN);
  await page.waitForTimeout(300);
  await expect(opening(page)).toBeVisible();
  await page.getByRole('button', { name: 'লোগো দিন →' }).click();
  await expect(page).toHaveURL(`/${SLUG}/welcome/logo`);
});

for (const how of ['silent', 'fails'] as const) {
  test(`a shop that ${how === 'fails' ? 'fails to load' : 'never draws'} goes on through the tour after 10 seconds, saying nothing`, async ({
    page,
  }) => {
    await page.clock.install();
    await open(page, '/welcome', NEW_SHOP, how);
    await expect(opening(page)).toBeVisible();
    await page.clock.fastForward(9_000);
    await expect(page).toHaveURL(`/${SLUG}/welcome`);
    await page.clock.fastForward(1_500);
    // §7.7 case I: the next step for this browser -- here the support step.
    await expect(page).toHaveURL(`/${SLUG}/welcome/support`);
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
}

test('a preview link the server can’t make goes on through the tour, with no frame', async ({
  page,
}) => {
  await page.clock.install();
  const log = await open(page, '/welcome', {
    ...NEW_SHOP,
    faults: [
      {
        method: 'POST',
        path: /^\/samples\/preview$/,
        status: 500,
        code: 'internal_error',
        message: 'Something went wrong. Please try again.',
      },
    ],
  });
  await expect(opening(page)).toBeVisible();
  // The read is tried again a few times, as every read is, then the seller goes on.
  for (let second = 0; second < 11 && !page.url().endsWith('/welcome/support'); second += 1) {
    await page.clock.fastForward(1_000);
    await page.waitForTimeout(50);
  }
  await expect(page).toHaveURL(`/${SLUG}/welcome/support`);
  expect(log.calls.some((call) => call.path === '/samples/preview')).toBe(true);
  await expect(frame(page)).toHaveCount(0);
});

test('the tour is the owner’s, for a shop with the samples on its Lytro address; anyone else goes Home', async ({
  page,
}) => {
  // No samples (removed by the add form, §7.10, or an older shop): the tour is over, Home -- Back from the form lands
  // there rather than bouncing forward. Set-up never sends such a shop into the tour.
  for (const step of ['/welcome', '/welcome/logo', '/welcome/app', '/welcome/support']) {
    await open(page, step, { ...NEW_SHOP, sampleProducts: false });
    await expect(page).toHaveURL(`/${SLUG}`);
  }
  // A shop whose own domain already serves.
  await open(page, '/welcome', {
    ...NEW_SHOP,
    domain: { allowed: true, domain: drawnDomain('active') },
  });
  await expect(page).toHaveURL(`/${SLUG}`);
  // Staff: Home.
  await open(page, '/welcome/done', {
    ...NEW_SHOP,
    isOwner: false,
    permissions: ['products:read'],
  });
  await expect(page).toHaveURL(`/${SLUG}`);
  // The tour never framed the shop for them (Home's own শপটা দেখুন may ask for its preview link, as it does for anyone).
  await expect(frame(page)).toHaveCount(0);
});

test('set-up sends a shop with the samples to its shop once, and one without to quick add', async ({
  page,
}) => {
  await open(page, '', NEW_SHOP);
  await page.goto('/set-up');
  await page.getByRole('button', { name: 'এখন বাদ দিন' }).click();
  await expect(page).toHaveURL(`/${SLUG}/welcome`);
  // Back from the first step leaves for Home, never set-up again.
  await page.goBack();
  await expect(page).toHaveURL(`/${SLUG}`);

  await open(page, '', { ...NEW_SHOP, sampleProducts: false });
  await page.goto('/set-up');
  await page.getByRole('button', { name: 'এখন বাদ দিন' }).click();
  await expect(page).toHaveURL(`/${SLUG}/products/new`);
});

test('a shop Lytro set up (#459) still opens Home at its seller’s first sign-in, with the samples', async ({
  page,
}) => {
  await servePhotos(page);
  await mockOnboarding(page, {
    language: 'en',
    signedIn: true,
    hasShop: true,
    handover: NODI_WELCOME,
    sampleProducts: true,
  });
  await page.goto('/set-password?required=true');
  await page.getByRole('button', { name: 'Get started' }).click();
  await page.getByLabel('New password').fill('nodi2026x');
  await page.getByRole('button', { name: 'Take the shop and start taking orders' }).click();
  await expect(page).toHaveURL(new RegExp(`/${NODI_WELCOME.slug}$`));
});

// The approved sketch's screens beside the built ones (docs/brand/lytro-storefront-builder.html, `oe-first-*`, PNGs 03a
// to 03e), saved to test-results/compare for the pull request. No pixel baseline: the pictures are for a person to
// compare. The frame shows the sketch's own drawing of the shop: the storefront itself is compared in its own specs.
const SKETCH = pathToFileURL(
  resolve(import.meta.dirname, '../../../docs/brand/lytro-storefront-builder.html'),
).href;
// The sketch's seller logo (MEGH_LOGO), as the uploaded picture.
const MEGH_LOGO = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#13213c"/><g fill="#f2c94c"><circle cx="24" cy="35" r="10"/><circle cx="36" cy="29" r="13"/><circle cx="46" cy="37" r="8"/><rect x="15" y="35" width="39" height="11" rx="5.5"/></g></svg>',
)}`;
const WITH_LOGO: ShopState = {
  ...NEW_SHOP,
  settings: {
    ...drawnSettings('bn'),
    logo: { id: 'm-logo', urls: { main: MEGH_LOGO, thumbnail: MEGH_LOGO } },
  },
};

interface Shot {
  name: string;
  screen: string;
  path: string;
  devices: ('phone' | 'desktop')[];
  state?: ShopState;
  /** The shop in the frame: drawn from the sketch, or one still opening. */
  shop?: 'drawn' | 'opening';
}

const SHOTS: Shot[] = [
  {
    name: '03a',
    screen: 'oe-first-shop',
    path: '/welcome',
    devices: ['phone', 'desktop'],
    shop: 'drawn',
  },
  { name: '03b', screen: 'oe-first-logo', path: '/welcome/logo', devices: ['phone', 'desktop'] },
  {
    name: '03b-set',
    screen: 'oe-first-logo-set',
    path: '/welcome/logo',
    devices: ['phone', 'desktop'],
    state: WITH_LOGO,
  },
  {
    name: '03c',
    screen: 'oe-first-shop-2',
    path: '/welcome/done',
    devices: ['phone', 'desktop'],
    state: WITH_LOGO,
    shop: 'drawn',
  },
  {
    name: '03d',
    screen: 'oe-first-shop-mixed',
    path: '/welcome',
    devices: ['phone'],
    shop: 'drawn',
  },
  {
    name: '03e',
    screen: 'oe-first-shop-wait',
    path: '/welcome',
    devices: ['phone', 'desktop'],
    shop: 'opening',
  },
];

/** The sketch's picture of the screen, and of the shop alone where its frame is (the phone's screen on a computer). */
async function sketched(
  browser: Browser,
  shot: Shot,
  device: 'phone' | 'desktop',
  out: string,
): Promise<Buffer | null> {
  const drawing = await browser.newPage({ viewport: { width: 1500, height: 1100 } });
  await drawing.goto(`${SKETCH}#${shot.screen}/${device}/bn/plain/shot`);
  await drawing.evaluate(() => document.fonts.ready);
  await drawing.waitForTimeout(500);
  await drawing.locator('.frame').screenshot({ path: `${out}-sketch.png` });
  let shop: Buffer | null = null;
  if (shot.shop === 'drawn') {
    const box = await drawing
      .locator(device === 'desktop' ? '.sf1 .ph' : '.sf1 .view')
      .boundingBox();
    if (box) {
      const border = device === 'desktop' ? 10 : 0;
      shop = await drawing.screenshot({
        clip: {
          x: box.x + border,
          y: box.y + border,
          width: box.width - 2 * border,
          height: box.height - 2 * border,
        },
      });
    }
  }
  await drawing.close();
  return shop;
}

test.describe('beside the sketch', () => {
  for (const shot of SHOTS) {
    for (const device of shot.devices) {
      test(`${shot.name} ${shot.screen} on a ${device}`, async ({ browser }) => {
        test.skip(test.info().project.name !== 'desktop', 'taken once, in the desktop project');
        const out = `test-results/compare/welcome-${shot.name}-${shot.screen}-${device}-bn`;
        const shop = await sketched(browser, shot, device, out);

        // The sketch's frame less its border and the phone's status bar.
        const app = await browser.newPage({
          viewport: device === 'phone' ? { width: 370, height: 800 } : { width: 1280, height: 800 },
          isMobile: device === 'phone',
          hasTouch: device === 'phone',
        });
        await mockApi(app, { ...(shot.state ?? NEW_SHOP), language: 'bn' });
        await serveShop(
          app,
          shot.shop === 'opening' ? 'silent' : 'draws',
          shop === null
            ? '<p></p>'
            : `<img alt="" style="display:block;width:100%" src="data:image/png;base64,${shop.toString('base64')}">`,
        );
        await app.goto(`/${SLUG}${shot.path}`);
        await app.waitForLoadState('networkidle');
        await app.evaluate(() => document.fonts.ready);
        if (shot.shop === 'drawn') await expect(opening(app)).toHaveCount(0);
        await app.waitForTimeout(400);
        await app.screenshot({ path: `${out}-app.png` });
        await app.close();
      });
    }
  }
});
