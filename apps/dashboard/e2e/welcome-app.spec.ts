import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { DAY_ONE, mockApi, SLUG, type ApiLog, type ShopState } from './support/mock-api';
import {
  inFacebookOnAndroid,
  inFacebookOnAnIphone,
  offerInstall,
  onAndroid,
  onAnIphone,
} from './support/menu';

// ONBOARDING-FLOW-DESIGN §7.7 and §7.8 (the owner, 2026-12-02 and 03; the sketch's `oe-app-*` and `oe-support-*`, PNGs
// 01 to 17): after the shop with its logo a phone puts the shop's app on its home screen -- by Chrome's offer, the ⋮
// menu, an iPhone's Share, or Chrome opened from Facebook's own browser by a signed-in hand-off -- then turns on order
// notifications, then saves Lytro's support WhatsApp; a computer and an iPhone inside Facebook's browser skip the
// install step. Every end goes on to the product form.

const NEW_SHOP: ShopState = {
  ...DAY_ONE,
  products: { limit: 20, products: [] },
  sampleProducts: true,
};
/** Lytro's push key set, and whether this browser's subscription is already the person's. */
const withPush = (held = false): ShopState => ({
  ...NEW_SHOP,
  phase7: { pushKey: 'BPushKeyForTheTest', pushHeld: held },
});
const SUPPORT_WA = 'https://wa.me/8801712345678';

async function open(page: Page, path: string, state: ShopState = NEW_SHOP): Promise<ApiLog> {
  const log = await mockApi(page, { language: 'bn', ...state });
  await page.goto(`/${SLUG}${path}`);
  return log;
}

/**
 * A browser that can take push, as its person answers the browser's question (a real one needs a real push service):
 * `default` until asked, then the answer; or already holding this person's subscription.
 */
async function browserWithPush(
  page: Page,
  {
    answer = 'granted',
    holding = false,
  }: { answer?: NotificationPermission; holding?: boolean } = {},
): Promise<void> {
  await page.addInitScript(
    ({ answered, held }) => {
      const made = (): object => ({
        endpoint: 'https://fcm.googleapis.com/fcm/send/this-browser',
        toJSON: () => ({
          endpoint: 'https://fcm.googleapis.com/fcm/send/this-browser',
          keys: { p256dh: 'key', auth: 'secret' },
        }),
        unsubscribe: () => Promise.resolve(true),
      });
      let current: object | null = held ? made() : null;
      const registration = {
        pushManager: {
          getSubscription: () => Promise.resolve(current),
          subscribe: () => {
            current = made();
            return Promise.resolve(current);
          },
        },
      };
      Object.defineProperty(navigator, 'serviceWorker', {
        configurable: true,
        value: {
          getRegistration: () => Promise.resolve(registration),
          ready: Promise.resolve(registration),
          register: () => Promise.resolve(registration),
          addEventListener: () => undefined,
          controller: null,
        },
      });
      const notification = {
        permission: held ? 'granted' : 'default',
        requestPermission: () => {
          notification.permission = answered;
          return Promise.resolve(answered);
        },
      };
      Object.defineProperty(window, 'Notification', { configurable: true, value: notification });
    },
    { answered: answer, held: holding },
  );
}

/** Chrome's own install offer, answered as the person would. */
async function offerAnswered(page: Page, outcome: 'accepted' | 'dismissed'): Promise<void> {
  await page.evaluate((answered) => {
    const offer = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: () => Promise.resolve(),
      userChoice: Promise.resolve({ outcome: answered }),
    });
    window.dispatchEvent(offer);
  }, outcome);
}

const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true });

/** §7.11: the tour's step marks sent so far, as step:choice, in order. */
function marksOf(log: ApiLog): string[] {
  return log.calls
    .filter((call) => call.method === 'POST' && call.path === '/tour/steps')
    .map((call) => {
      const body = call.body as { step: string; choice: string };
      return `${body.step}:${body.choice}`;
    });
}

test.describe('the install step on a phone (§7.7)', () => {
  test.skip(({ isMobile }) => !isMobile, 'the install step is a phone’s');

  test('the shop with its logo leads to it, and Chrome’s ⋮ menu installs in two pictured steps (B)', async ({
    page,
  }) => {
    await onAndroid(page);
    await browserWithPush(page);
    const log = await open(page, '/welcome/done', withPush());
    await expect(page.getByText('এবার শপের অ্যাপটা ফোনে নিন।')).toBeVisible();
    await page.getByRole('button', { name: 'অ্যাপ ইনস্টল করুন →' }).click();
    await expect(page).toHaveURL(`/${SLUG}/welcome/app`);
    await expect(heading(page, 'আপনার শপের অ্যাপ ইনস্টল করুন')).toBeVisible();
    await expect(page.getByText('দুই ধাপে হয়ে যাবে:')).toBeVisible();
    await expect(page.getByText('কোনো ফোনে লেখা থাকে Add to Home screen')).toBeVisible();

    // করেছি: the order notifications question (K), and the browser's own question on চালু করুন.
    await page.getByRole('button', { name: 'করেছি →' }).click();
    await expect(page.getByText('অ্যাপ ইনস্টল হয়েছে ✓')).toBeVisible();
    await expect(heading(page, 'অর্ডার এলেই ফোনে জানুন')).toBeVisible();
    await expect(page.getByText(/^নতুন অর্ডার \d{6}-0001$/)).toBeVisible();
    await page.getByRole('button', { name: 'চালু করুন' }).click();
    await expect(page.getByText('নোটিফিকেশন চালু হয়েছে ✓')).toBeVisible();
    expect(log.sent('POST', '/push/subscriptions')).toMatchObject({
      endpoint: 'https://fcm.googleapis.com/fcm/send/this-browser',
    });
    await expect(page.getByText('আর একটা ছোট ধাপ, তারপর প্রোডাক্ট।')).toBeVisible();

    // Then Lytro's support number, then the product form.
    await page.getByRole('button', { name: 'এগিয়ে যান →' }).click();
    await expect(page).toHaveURL(`/${SLUG}/welcome/support`);
    await page.getByRole('button', { name: 'পরে করব' }).click();
    await expect(page).toHaveURL(`/${SLUG}/products/new`);
  });

  test('tells Lytro the way shown, how the step ended and the notifications answer (§7.11)', async ({
    page,
  }) => {
    await onAndroid(page);
    await browserWithPush(page);
    const log = await open(page, '/welcome/app', withPush());
    await expect.poll(() => marksOf(log)).toEqual(['install:menu']);
    await page.getByRole('button', { name: 'করেছি →' }).click();
    await expect
      .poll(() => marksOf(log))
      .toEqual(['install:menu', 'install_result:done_tapped', 'notify:asked']);
    await page.getByRole('button', { name: 'চালু করুন' }).click();
    await expect(page.getByText('নোটিফিকেশন চালু হয়েছে ✓')).toBeVisible();
    await expect
      .poll(() => marksOf(log))
      .toEqual(['install:menu', 'install_result:done_tapped', 'notify:asked', 'notify:allowed']);
  });

  test('Chrome’s offer turned down, then taken, and Facebook’s browser handing off, each say so (§7.11)', async ({
    page,
  }) => {
    await onAndroid(page);
    await browserWithPush(page);
    const log = await open(page, '/welcome/app', withPush());
    await offerAnswered(page, 'dismissed');
    await page.getByRole('button', { name: 'ইনস্টল করুন', exact: true }).click();
    await expect(page.getByText('দুই ধাপে হয়ে যাবে:')).toBeVisible();
    await offerAnswered(page, 'accepted');
    await page.getByRole('button', { name: 'ইনস্টল করুন', exact: true }).click();
    await expect(heading(page, 'অর্ডার এলেই ফোনে জানুন')).toBeVisible();
    await expect
      .poll(() => marksOf(log))
      .toEqual(
        expect.arrayContaining([
          'install:offer',
          'install_result:chrome_cancel',
          'install:menu',
          'install_result:installed',
          'notify:asked',
        ]),
      );
  });

  test('Chrome’s offer installs in one tap (A); turned down, the screen becomes the ⋮ steps', async ({
    page,
  }) => {
    await onAndroid(page);
    await browserWithPush(page);
    await open(page, '/welcome/app', withPush());
    await offerAnswered(page, 'dismissed');
    await expect(page.getByText('Play Store লাগবে না, ফোনে জায়গাও প্রায় লাগে না।')).toBeVisible();
    await expect(page.getByTestId('welcome-app-icon').first()).toBeVisible();
    await page.getByRole('button', { name: 'ইনস্টল করুন', exact: true }).click();
    await expect(page.getByText('দুই ধাপে হয়ে যাবে:')).toBeVisible();

    await offerAnswered(page, 'accepted');
    await page.getByRole('button', { name: 'ইনস্টল করুন', exact: true }).click();
    await expect(heading(page, 'অর্ডার এলেই ফোনে জানুন')).toBeVisible();
  });

  test('notifications turned down say where to turn them on later; nothing to ask says installed; on already skips', async ({
    page,
  }) => {
    await onAndroid(page);
    await browserWithPush(page, { answer: 'denied' });
    await open(page, '/welcome/app', withPush());
    await page.getByRole('button', { name: 'করেছি →' }).click();
    await page.getByRole('button', { name: 'চালু করুন' }).click();
    await expect(page.getByText('নোটিফিকেশন বন্ধ রইল')).toBeVisible();
    await expect(page.getByText('পরে চালু করতে:')).toBeVisible();
    await page.getByRole('button', { name: 'এগিয়ে যান →' }).click();
    await expect(page).toHaveURL(`/${SLUG}/welcome/support`);
  });

  test('with no push key the step says installed, with the icon on the home screen', async ({
    page,
  }) => {
    await onAndroid(page);
    await browserWithPush(page);
    await open(page, '/welcome/app');
    await page.getByRole('button', { name: 'করেছি →' }).click();
    await expect(page.getByText('ইনস্টল হয়েছে ✓')).toBeVisible();
    await expect(heading(page, 'অ্যাপ আপনার ফোনে')).toBeVisible();
    await expect(page.getByText('এখন থেকে হোম স্ক্রিনের আইকন থেকে খুলবেন।')).toBeVisible();
  });

  test('a device already holding the person’s push goes straight on', async ({ page }) => {
    await onAndroid(page);
    await browserWithPush(page, { holding: true });
    await open(page, '/welcome/app', withPush(true));
    await page.getByRole('button', { name: 'করেছি →' }).click();
    await expect(page).toHaveURL(`/${SLUG}/welcome/support`);
  });

  test('an iPhone gets Share, then Add to Home Screen, and a word on its one sign-in (C)', async ({
    page,
  }) => {
    await onAnIphone(page);
    await open(page, '/welcome/app');
    await expect(page.getByText('নতুন iPhone-এ আগে ⋯ চাপুন, তারপর Share')).toBeVisible();
    await expect(
      page.getByText(
        'অ্যাপটা প্রথমবার খুললে আপনার ফোন নম্বর দিয়ে একবার সাইন ইন করবেন। পাসওয়ার্ড না থাকলেও SMS কোডে হবে।',
      ),
    ).toBeVisible();
    // Its notifications come in the home-screen app: on to the support step.
    await page.getByRole('button', { name: 'করেছি →' }).click();
    await expect(page).toHaveURL(`/${SLUG}/welcome/support`);
  });

  test('Facebook’s browser on Android asks for a one-time link and opens Chrome with it (D)', async ({
    page,
  }) => {
    await inFacebookOnAndroid(page);
    const log = await open(page, '/welcome/app');
    await expect(heading(page, 'অ্যাপ ইনস্টল করতে Chrome-এ খুলুন')).toBeVisible();
    await expect(
      page.getByText('Chrome-এ আপনি সাইন ইন করাই থাকবেন, নম্বর বা পাসওয়ার্ড আবার লাগবে না।'),
    ).toBeVisible();
    // Chrome's intent can't open here: the page is left as it is, and the link was asked for at the tap.
    expect(log.calls.some((call) => call.path === '/hand-off')).toBe(false);
    await page.getByRole('button', { name: 'Chrome-এ খুলুন' }).click();
    await expect.poll(() => log.sent('POST', '/hand-off')).toEqual({ to: 'install' });
    expect(marksOf(log)).toEqual(['install:facebook', 'install_result:handoff_opened']);
  });

  test('an iPhone inside Facebook’s browser skips the step (E)', async ({ page }) => {
    await inFacebookOnAnIphone(page);
    await open(page, '/welcome/done');
    await expect(page.getByText('আর একটা ছোট ধাপ, তারপর প্রোডাক্ট।')).toBeVisible();
    await open(page, '/welcome/app');
    await expect(page).toHaveURL(`/${SLUG}/welcome/support`);
  });

  test('Chrome opened by the hand-off lands on the step, signed in, saying so', async ({
    page,
  }) => {
    await onAndroid(page);
    await mockApi(page, { language: 'bn', ...NEW_SHOP });
    await page.goto(`/auth/hand-off?t=hand-off-token-0123456789abcdefghij&shop=${SLUG}&to=install`);
    await expect(page).toHaveURL(`/${SLUG}/welcome/app?handed=1`);
    await expect(page.getByText('Chrome-এ খুলেছে ✓ আপনি সাইন ইন করা আছেন')).toBeVisible();
    await expect(heading(page, 'আপনার শপের অ্যাপ ইনস্টল করুন')).toBeVisible();
  });

  test('a link Chrome can’t trade leads to the sign-in, then back to the step', async ({
    page,
  }) => {
    await onAndroid(page);
    await mockApi(page, { language: 'bn', ...NEW_SHOP, handOff: 'refused' });
    await page.goto(`/auth/hand-off?t=used-token-0123456789abcdefghij&shop=${SLUG}&to=install`);
    // This browser is already signed in, so the sign-in passes it on -- to the step the link was for.
    await expect(page).toHaveURL(`/${SLUG}/welcome/app`);
  });
});

test('a computer skips the install step for the support step (F)', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'a computer’s');
  await open(page, '/welcome/app');
  await expect(page).toHaveURL(`/${SLUG}/welcome/support`);
});

test.describe('Lytro’s support number (§7.8)', () => {
  test('shows the number, digits together, with a hello naming the shop', async ({ page }) => {
    await open(page, '/welcome/support');
    await expect(heading(page, 'লিট্রো সাপোর্ট নম্বর সেভ করুন')).toBeVisible();
    await expect(page.getByText('01712345678', { exact: true })).toBeVisible();
    const hello = page.getByRole('link', { name: 'WhatsApp-এ হ্যালো বলুন' });
    const words = 'হ্যালো, আমি মেঘ ফ্যাশন থেকে। আমার শপ: megh.lytro.app';
    await expect(page.getByText(words, { exact: true })).toBeVisible();
    await expect(hello).toHaveAttribute('href', `${SUPPORT_WA}?text=${encodeURIComponent(words)}`);
    await expect(hello).toHaveAttribute('target', '_blank');

    await page.route('https://wa.me/**', (route) =>
      route.fulfill({ status: 200, body: 'WhatsApp' }),
    );
    const opened = page.waitForEvent('popup');
    await hello.click();
    await (await opened).close();
    await expect(page.getByText('WhatsApp-এ হ্যালো বলেছেন ✓')).toBeVisible();
    await page.getByRole('button', { name: 'প্রোডাক্ট যোগ করুন →' }).click();
    await expect(page).toHaveURL(`/${SLUG}/products/new`);
  });

  test('a phone saves the number as a contact card named Lytro সাপোর্ট', async ({ page }, info) => {
    test.skip(info.project.name !== 'phone', 'a phone’s');
    await onAndroid(page);
    await open(page, '/welcome/support');
    const saving = page.waitForEvent('download');
    await page.getByRole('button', { name: 'কন্টাক্ট সেভ করুন' }).click();
    const saved = await saving;
    expect(saved.suggestedFilename()).toBe('Lytro-support.vcf');
    const card = await readFile(await saved.path(), 'utf8');
    expect(card).toContain('FN:Lytro সাপোর্ট');
    expect(card).toContain('TEL;TYPE=CELL:+8801712345678');
    await expect(page.getByRole('button', { name: 'কন্টাক্ট সেভ করুন ✓' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'প্রোডাক্ট যোগ করুন →' })).toBeVisible();
  });

  test('Facebook’s browser and a computer get no contact card', async ({ page }, info) => {
    if (info.project.name === 'phone') await inFacebookOnAndroid(page);
    await open(page, '/welcome/support');
    await expect(page.getByRole('link', { name: 'WhatsApp-এ হ্যালো বলুন' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'কন্টাক্ট সেভ করুন' })).toHaveCount(0);
    if (info.project.name === 'desktop') {
      await expect(page.getByText('হ্যালো বললে WhatsApp Web খুলবে।')).toBeVisible();
    }
  });
});

// The approved sketch's screens beside the built ones (docs/brand/lytro-storefront-builder.html, `oe-app-*` and
// `oe-support-*`, PNGs 01 to 17), saved to test-results/compare for the pull request; for a person to compare.
const SKETCH = pathToFileURL(
  resolve(import.meta.dirname, '../../../docs/brand/lytro-storefront-builder.html'),
).href;

interface Shot {
  name: string;
  screen: string;
  path: string;
  device: 'phone' | 'desktop';
  state?: ShopState;
  before?: (page: Page) => Promise<void>;
  then?: (page: Page) => Promise<void>;
}

const tap = (name: string) => async (page: Page) => {
  await page.getByRole('button', { name }).click();
};

const SHOTS: Shot[] = [
  { name: '01', screen: 'oe-app-done', path: '/welcome/done', device: 'phone', before: onAndroid },
  {
    name: '02',
    screen: 'oe-app-offer',
    path: '/welcome/app',
    device: 'phone',
    before: onAndroid,
    then: offerInstall,
  },
  {
    name: '04',
    screen: 'oe-app-notify',
    path: '/welcome/app',
    device: 'phone',
    state: withPush(),
    before: async (page) => {
      await onAndroid(page);
      await browserWithPush(page);
    },
    then: tap('করেছি →'),
  },
  {
    name: '05',
    screen: 'oe-app-notify-on',
    path: '/welcome/app',
    device: 'phone',
    state: withPush(),
    before: async (page) => {
      await onAndroid(page);
      await browserWithPush(page);
    },
    then: async (page) => {
      await tap('করেছি →')(page);
      await tap('চালু করুন')(page);
    },
  },
  {
    name: '06',
    screen: 'oe-app-notify-off',
    path: '/welcome/app',
    device: 'phone',
    state: withPush(),
    before: async (page) => {
      await onAndroid(page);
      await browserWithPush(page, { answer: 'denied' });
    },
    then: async (page) => {
      await tap('করেছি →')(page);
      await tap('চালু করুন')(page);
    },
  },
  {
    name: '07',
    screen: 'oe-app-installed',
    path: '/welcome/app',
    device: 'phone',
    before: onAndroid,
    then: tap('করেছি →'),
  },
  { name: '08', screen: 'oe-app-menu', path: '/welcome/app', device: 'phone', before: onAndroid },
  {
    name: '09',
    screen: 'oe-app-iphone',
    path: '/welcome/app',
    device: 'phone',
    before: onAnIphone,
  },
  {
    name: '11',
    screen: 'oe-app-fb',
    path: '/welcome/app',
    device: 'phone',
    before: inFacebookOnAndroid,
  },
  {
    name: '12',
    screen: 'oe-app-fb-chrome',
    path: '/welcome/app?handed=1',
    device: 'phone',
    before: onAndroid,
  },
  { name: '13', screen: 'oe-app-done', path: '/welcome/done', device: 'desktop' },
  {
    name: '14',
    screen: 'oe-support',
    path: '/welcome/support',
    device: 'phone',
    before: onAndroid,
  },
  {
    name: '16',
    screen: 'oe-support-fb',
    path: '/welcome/support',
    device: 'phone',
    before: inFacebookOnAndroid,
  },
  { name: '17', screen: 'oe-support', path: '/welcome/support', device: 'desktop' },
];

async function sketched(browser: Browser, shot: Shot, out: string): Promise<void> {
  const drawing = await browser.newPage({ viewport: { width: 1500, height: 1100 } });
  await drawing.goto(`${SKETCH}#${shot.screen}/${shot.device}/bn/plain/shot`);
  await drawing.evaluate(() => document.fonts.ready);
  await drawing.waitForTimeout(500);
  await drawing.locator('.frame').screenshot({ path: `${out}-sketch.png` });
  await drawing.close();
}

test.describe('beside the sketch', () => {
  for (const shot of SHOTS) {
    test(`${shot.name} ${shot.screen} on a ${shot.device}`, async ({ browser }) => {
      test.skip(test.info().project.name !== 'desktop', 'taken once, in the desktop project');
      const out = `test-results/compare/welcome-app-${shot.name}-${shot.screen}-${shot.device}-bn`;
      await sketched(browser, shot, out);
      const app = await browser.newPage({
        viewport:
          shot.device === 'phone' ? { width: 390, height: 800 } : { width: 1280, height: 800 },
        isMobile: shot.device === 'phone',
        hasTouch: shot.device === 'phone',
      });
      if (shot.before) await shot.before(app);
      await mockApi(app, { language: 'bn', ...(shot.state ?? NEW_SHOP) });
      await app.route('https://*.lytro.app/preview/shop**', (route) =>
        route.fulfill({
          status: 200,
          contentType: 'text/html',
          body: '<!doctype html><body style="margin:0"><h1>Megh Fashion</h1></body>',
        }),
      );
      await app.goto(`/${SLUG}${shot.path}`);
      await app.waitForLoadState('networkidle');
      if (shot.then) await shot.then(app);
      await app.evaluate(() => document.fonts.ready);
      await app.waitForTimeout(400);
      await app.screenshot({ path: `${out}-app.png` });
      await app.close();
    });
  }
});
