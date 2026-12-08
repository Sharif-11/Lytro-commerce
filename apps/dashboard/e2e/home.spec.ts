import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { DAY_ONE, mockApi, refusal, SLUG, type ShopState } from './support/mock-api';

// TENANT-DASHBOARD-DESIGN §7.1, Slice 11.4b: Home -- the queue of what needs the person, the shop's figures, the
// owner's set-up checklist (open on day one, folded once its first group is done) and the shop's link. Each test runs
// on a phone and on a desktop (playwright.config.ts).

async function open(page: Page, state: ShopState = {}): Promise<void> {
  await mockApi(page, state);
  await page.goto(`/${SLUG}`);
}

function main(page: Page) {
  return page.getByRole('main');
}

/** The queue's rows, under "To do today". */
function jobs(page: Page) {
  return main(page).getByRole('region', { name: 'আজকের কাজ' }).getByRole('link');
}

test('shows a working shop: its jobs, its figures, the folded checklist and the link', async ({
  page,
}) => {
  await open(page, { home: { orders: null } });
  await expect(jobs(page)).toHaveText(['2টি প্রোডাক্টের স্টক কম বা শেষ2', '৳500 টপ-আপ চেক হচ্ছে']);
  await expect(jobs(page).first()).toHaveAttribute('href', `/${SLUG}/stock`);
  await expect(jobs(page).nth(1)).toHaveAttribute('href', `/${SLUG}/balance`);

  for (const text of ['5টি অ্যাক্টিভ', '1টি শেষ', '41,250', '6/10 SMS', 'প্ল্যানের দিন বাকি']) {
    await expect(main(page).getByText(text, { exact: true })).toBeVisible();
  }

  // The first group is done, so the checklist is one row; tapping it opens the list for this visit.
  const folded = main(page).getByRole('button', { name: /শপ প্রস্তুত করুন · 6\/6 হয়েছে/ });
  // Part 36's `c36-home`: Connect a courier is a live step now, so the folded row names only what comes later.
  await expect(folded).toContainText('পরে, দরকার হলে: SMS ইভেন্ট সিলেক্ট করুন');
  await folded.click();
  await expect(main(page).getByRole('heading', { name: 'শপ প্রস্তুত করুন' })).toBeVisible();
  await expect(main(page).getByText('ঢাকা সিটির ভেতরে ৳70 · বাইরে ৳130')).toBeVisible();

  await expect(main(page).locator('#shop-link').getByText('megh.lytro.app')).toBeVisible();
});

test('opens a new shop on its checklist, with nothing in the queue yet (SUP-01)', async ({
  page,
}) => {
  await open(page, DAY_ONE);
  await expect(main(page).getByRole('heading', { name: 'শপ প্রস্তুত করুন' })).toBeVisible();
  await expect(main(page).getByText('2/6 হয়েছে')).toBeVisible();
  await expect(main(page).getByRole('link', { name: 'প্রথম প্রোডাক্ট যোগ করুন' })).toHaveAttribute(
    'href',
    `/${SLUG}/products/new`,
  );
  await expect(main(page).getByRole('link', { name: 'শপের লিংক শেয়ার করুন' })).toHaveAttribute(
    'href',
    '#shop-link',
  );
  // The wallet number, the listener phone (Slice 5.8) and the courier (Phase 6) open their pages; SMS events come with 7.
  await expect(
    main(page).getByRole('link', { name: 'পেমেন্টের জন্য ওয়ালেট নম্বর দিন' }),
  ).toHaveAttribute('href', `/${SLUG}/settings/payment-methods`);
  await expect(main(page).getByText('ফেজ 5-এ আসছে')).toHaveCount(0);
  await expect(main(page).getByRole('link', { name: 'লিসেনার ফোন পেয়ার করুন' })).toHaveAttribute(
    'href',
    `/${SLUG}/settings/listener`,
  );
  await expect(main(page).getByRole('link', { name: /কুরিয়ার কানেক্ট করুন/ })).toHaveAttribute(
    'href',
    `/${SLUG}/settings/couriers`,
  );
  await expect(main(page).getByText('ফেজ 6-এ আসছে')).toHaveCount(0);
  await expect(main(page).getByText('ফেজ 7-এ আসছে')).toHaveCount(0);
  await expect(main(page).getByRole('link', { name: /SMS ইভেন্ট সিলেক্ট করুন/ })).toHaveAttribute(
    'href',
    `/${SLUG}/settings/sms`,
  );

  await expect(main(page).getByText('সব কাজ শেষ। নতুন অর্ডার এলে এখানে দেখাবে।')).toBeVisible();
  await expect(main(page).getByText('ট্রায়ালের দিন বাকি')).toBeVisible();
  await expect(main(page).getByText('27', { exact: true })).toBeVisible();
  // No low-stock figure before there is a product to run low.
  await expect(main(page).getByText('স্টক কম', { exact: true })).toHaveCount(0);
});

// ONBOARDING-FLOW-DESIGN §7.2 (the sketch's `oe-home`): the shop's link in bold at the top, কপি and শপটা দেখুন.
test('heads Home with the link in bold; a copy records the link as shared', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page, DAY_ONE);
  const card = main(page).locator('#shop-link');
  await expect(card.getByText('আপনার শপ', { exact: true })).toBeVisible();
  await expect(card.getByText('megh.lytro.app', { exact: true })).toBeVisible();
  // The old link card (with its Facebook and WhatsApp shares) is gone: one link card only.
  await expect(main(page).getByRole('heading', { name: 'আপনার শপের লিংক' })).toHaveCount(0);
  const shared = page.waitForRequest(
    (request) => request.method() === 'POST' && request.url().endsWith('/api/v1/home/link-shared'),
  );
  await card.getByRole('button', { name: 'কপি' }).click();
  await shared;
  await expect(page.getByText('কপি হয়েছে')).toBeVisible();
  // VISIT-COUNTER-PLAN §5: a copied link carries Lytro's copy tag.
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    'https://megh.lytro.app/?s=copy',
  );
  const see = card.getByRole('link', { name: 'শপটা দেখুন' });
  await expect(see).toHaveAttribute('href', 'https://megh.lytro.app');
  await expect(see).toHaveAttribute('target', '_blank');
  // The link card comes first, then আপনার শপ আপনার মতো সাজান, then the set-up checklist.
  const top = async (text: string): Promise<number> =>
    (await main(page).getByText(text, { exact: true }).first().boundingBox())?.y ?? -1;
  const link = await top('আপনার শপ');
  const own = await top('আপনার শপ আপনার মতো সাজান');
  const checklist = await top('শপ প্রস্তুত করুন');
  expect(link).toBeLessThan(own);
  expect(own).toBeLessThan(checklist);
});

test("makes the shop the seller's own: the Facebook page saved in place, the design a tap away", async ({
  page,
}) => {
  await open(page, DAY_ONE);
  const own = main(page)
    .locator('.rounded-card')
    .filter({ has: page.getByRole('heading', { name: 'আপনার শপ আপনার মতো সাজান' }) });
  await expect(
    own.getByText('লোগো, ফেসবুক পেজ আর ডিজাইন দিন। কাস্টমার একটা সুন্দর, আপনার নিজের শপ দেখবেন।'),
  ).toBeVisible();
  await expect(own.getByRole('button', { name: 'লোগো দিন' })).toBeVisible();
  await expect(own.getByText('শপের উপরে আর ফোনের অ্যাপ আইকনে দেখাবে')).toBeVisible();
  const field = own.getByLabel(/ফেসবুক পেজের লিংক/);
  await expect(field).toHaveAttribute('placeholder', 'facebook.com/megh.fashion');
  await field.fill('megh fashion');
  await own.getByRole('button', { name: 'সেভ' }).click();
  await expect(own.getByText('ফেসবুক পেজের লিংক দিন')).toBeVisible();
  const saved = page.waitForRequest(
    (request) => request.method() === 'PATCH' && request.url().endsWith('/api/v1/shop-settings'),
  );
  await field.fill('fb.me/megh.fashion');
  await own.getByRole('button', { name: 'সেভ' }).click();
  expect((await saved).postDataJSON()).toEqual({ facebookPage: 'fb.me/megh.fashion' });
  await expect(page.getByText('ফেসবুক পেজের লিংক সেভ হয়েছে')).toBeVisible();
  await expect(field).toHaveValue('facebook.com/megh.fashion');
  await expect(own.getByRole('link', { name: 'শপটা দেখুন' })).toHaveAttribute(
    'href',
    'https://megh.lytro.app',
  );
  // On a phone the theme list comes first; on a computer, the design editor.
  const phone = (page.viewportSize()?.width ?? 0) < 1024;
  await own.getByRole('button', { name: 'ডিজাইন বদলান' }).click();
  await expect(page).toHaveURL(
    phone ? `/${SLUG}/settings/storefront/design/themes` : `/${SLUG}/settings/storefront/design`,
  );
});

test('folds the own-shop card to one row once the logo and the Facebook page are set', async ({
  page,
}) => {
  const pixel =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  await open(page, {
    ...DAY_ONE,
    settings: {
      shopName: 'মেঘ ফ্যাশন',
      contactPhone: null,
      contactEmail: null,
      businessAddress: null,
      businessType: 'clothing',
      logo: { id: 'm-logo', urls: { main: pixel, thumbnail: pixel } },
      storefrontEnabled: true,
      upload: 'ready',
      facebookPage: 'https://www.facebook.com/megh.fashion',
    },
  });
  await expect(main(page).getByText('শপ সাজানো হয়েছে')).toBeVisible();
  await expect(main(page).getByRole('button', { name: 'ডিজাইন বদলান' })).toBeVisible();
  await expect(main(page).getByRole('heading', { name: 'আপনার শপ আপনার মতো সাজান' })).toHaveCount(
    0,
  );
});

test('shows staff without the settings right only the link, not the own-shop card', async ({
  page,
}) => {
  await open(page, { isOwner: false, permissions: ['inventory:read'] });
  await expect(main(page).locator('#shop-link').getByText('megh.lytro.app')).toBeVisible();
  await expect(main(page).getByRole('heading', { name: 'আপনার শপ আপনার মতো সাজান' })).toHaveCount(
    0,
  );
});

test('leads with the order jobs, each opening its tab, and Today has its tiles (§7.32)', async ({
  page,
}) => {
  await open(page, {
    home: {
      orders: {
        toConfirm: 3,
        callsDue: 1,
        toShip: 1,
        today: 7,
        yesterday: 5,
        monthSales: '148200.00',
      },
    },
  });
  await expect(jobs(page).nth(0)).toHaveText('3টি অর্ডার কনফার্ম করার অপেক্ষায়3');
  await expect(jobs(page).nth(0)).toHaveAttribute('href', `/${SLUG}/orders`);
  await expect(jobs(page).nth(1)).toHaveText('1টি কলের সময় হয়েছে1');
  await expect(jobs(page).nth(1)).toHaveAttribute('href', `/${SLUG}/orders?tab=hold`);
  await expect(jobs(page).nth(2)).toHaveText('1টি কনফার্মড অর্ডার শিপ করতে হবে1');
  await expect(jobs(page).nth(2)).toHaveAttribute('href', `/${SLUG}/orders?tab=confirmed`);
  for (const text of ['আজকের অর্ডার', 'গতকাল 5', 'শিপ করতে', 'এই মাসের বিক্রি', '৳148,200']) {
    await expect(main(page).getByText(text, { exact: true })).toBeVisible();
  }
});

test('the tiles stay with nothing to do, and a shop with no orders yet has none', async ({
  page,
}) => {
  await open(page, {
    stock: { low: 0, out: 0 },
    home: {
      topUpsBeingChecked: { count: 0, amount: '0.00' },
      orders: {
        toConfirm: 0,
        callsDue: 0,
        toShip: 0,
        today: 4,
        yesterday: 5,
        monthSales: '900.00',
      },
    },
  });
  await expect(main(page).getByText('সব কাজ শেষ। নতুন অর্ডার এলে এখানে দেখাবে।')).toBeVisible();
  await expect(main(page).getByText('আজকের অর্ডার', { exact: true })).toBeVisible();

  await open(page, DAY_ONE);
  await expect(main(page).getByText('আজকের অর্ডার', { exact: true })).toHaveCount(0);
});

test('lists every kind of job in the design order', async ({ page }) => {
  await open(page, {
    state: 'trial',
    periodEndDays: 3,
    home: {
      orders: null,
      stock: { low: 2, out: 1, expiringBatches: 4 },
      paymentsBeingChecked: { count: 1, amount: '2990.00' },
      balance: { amount: '12.50', low: true, freeSms: { used: 10, limit: 10 } },
      staffWithoutPassword: 2,
    },
  });
  await expect(jobs(page)).toHaveText([
    '3টি প্রোডাক্টের স্টক কম বা শেষ3',
    '4টি ব্যাচ 30 দিনে এক্সপায়ার হবে4',
    '৳500 টপ-আপ চেক হচ্ছে',
    'প্ল্যানের পেমেন্ট চেক হচ্ছে',
    '1,250 ক্রেডিট বাকি, SMS বন্ধ হতে পারে',
    'ট্রায়াল 3 দিনে শেষ',
    '2 জন স্টাফ এখনো পাসওয়ার্ড সেট করেনি2',
  ]);
  await expect(jobs(page).last()).toHaveAttribute('href', `/${SLUG}/team`);
});

test('shows a staff member only the parts their role reaches (STF-11)', async ({ page }) => {
  await open(page, {
    isOwner: false,
    permissions: ['inventory:read'],
    home: {
      balance: null,
      topUpsBeingChecked: null,
      paymentsBeingChecked: null,
      staffWithoutPassword: null,
    },
  });
  await expect(jobs(page)).toHaveText(['2টি প্রোডাক্টের স্টক কম বা শেষ2']);
  await expect(main(page).getByText('স্টক কম', { exact: true })).toBeVisible();
  // No balance, no plan days, and no set-up checklist, which is the owner's.
  await expect(main(page).getByText('ক্রেডিট', { exact: true })).toHaveCount(0);
  await expect(main(page).getByText('প্ল্যানের দিন বাকি')).toHaveCount(0);
  await expect(main(page).getByText(/শপ প্রস্তুত করুন/)).toHaveCount(0);
  await expect(main(page).locator('#shop-link').getByText('megh.lytro.app')).toBeVisible();
});

test('leaves out the days left on pay-as-you-go, which has no period', async ({ page }) => {
  await open(page, { state: 'pay_as_you_go' });
  await expect(main(page).getByText('41,250', { exact: true })).toBeVisible();
  await expect(main(page).getByText('প্ল্যানের দিন বাকি')).toHaveCount(0);
});

test('warns above everything when a key spends fast (RTE-12)', async ({ page }) => {
  await open(page, { home: { fastSpendAlertedAt: new Date().toISOString() } });
  await expect(
    main(page).getByText(/^গত এক ঘণ্টায় এই সাইকেলের রিকোয়েস্টের 5%-এর বেশি খরচ হয়েছে।/),
  ).toBeVisible();
  await expect(main(page).getByRole('link', { name: 'কী দেখুন' })).toHaveAttribute(
    'href',
    `/${SLUG}/settings`,
  );
});

test('says when Home could not be read, and tries again', async ({ page }) => {
  await mockApi(page, { home: { orders: null } });
  let failing = true;
  await page.route('**/api/v1/home', async (route) => {
    if (!failing) {
      await route.fallback();
      return;
    }
    await route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: refusal('internal_error', 'কিছু একটা ভুল হয়েছে।'),
    });
  });
  await page.goto(`/${SLUG}`);
  const retry = main(page).getByRole('button', { name: 'আবার ট্রাই করুন' });
  // React Query tries three more times before it gives up.
  await expect(retry).toBeVisible({ timeout: 15_000 });
  failing = false;
  await retry.click();
  await expect(jobs(page)).toHaveCount(2);
  await expect(retry).toHaveCount(0);
});

test('passes an accessibility check on a working shop and on day one', async ({ page }) => {
  for (const state of [{}, DAY_ONE]) {
    await open(page, state);
    await page.waitForLoadState('networkidle');
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    expect(
      result.violations.map(
        (each) => `${each.id}: ${each.nodes.map((node) => node.target.join(' ')).join(', ')}`,
      ),
    ).toEqual([]);
    await page.unrouteAll();
  }
});
