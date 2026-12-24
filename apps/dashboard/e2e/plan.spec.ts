import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { GROWTH, ONE_MONTH, STARTER } from './support/catalogue';
import { mockApi, SLUG, type ApiLog, type ShopState } from './support/mock-api';

// TENANT-DASHBOARD-DESIGN §7.12 and §7.20, Slice 11.5b: Plan with its sheets and banners, a pay-as-you-go shop's page,
// Renew and Unavailable. Every price is read without making a payment; a request is made only on the tap that commits,
// with the amount shown (BIL-09). Each test runs on a phone and on a desktop (playwright.config.ts).

async function open(page: Page, state: ShopState = {}, path = '/plan'): Promise<ApiLog> {
  const log = await mockApi(page, state);
  await page.goto(`/${SLUG}${path}`);
  return log;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Days from now to a period end whose day of the month has two digits ("16 Nov"), the widest a date is written. */
function daysToTwoDigitDay(): number {
  const dayOf = (days: number): number =>
    Number(
      new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', day: 'numeric' }).format(
        new Date(Date.now() + days * DAY_MS),
      ),
    );
  let days = 20;
  while (dayOf(days) < 10) days += 1;
  return days;
}

/** How many lines a button's words take. */
function linesOf(page: Page, name: RegExp): Promise<number> {
  return page
    .getByRole('dialog')
    .getByRole('button', { name })
    .evaluate((button) => {
      const range = document.createRange();
      range.selectNodeContents(button);
      return new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size;
    });
}

function main(page: Page) {
  return page.getByRole('main');
}

function sheet(page: Page) {
  return page.getByRole('dialog');
}

/** Whether any payment request was made yet. */
function quoted(log: ApiLog): boolean {
  return log.calls.some(
    (call) => call.path === '/billing/quote' || call.path === '/billing/upgrade/quote',
  );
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

test("shows a paid plan's card, its term, and each plan's one move, without asking for a payment", async ({
  page,
}) => {
  const log = await open(page);
  await expect(main(page).getByRole('heading', { name: 'Starter · 1 মাস' })).toBeVisible();
  // UI/UX batch 2 (4.3, 5.1, 5.2): the website's cards, the shop's own marked.
  await expect(main(page).getByText('আপনি এই প্ল্যানে আছেন')).toBeVisible();
  await expect(main(page).getByText('আপনার প্ল্যান', { exact: true }).last()).toBeVisible();
  await expect(main(page).getByRole('button', { name: 'আপগ্রেড · ৳400 দিতে হবে' })).toBeVisible();
  await expect(main(page).getByRole('button', { name: 'আপগ্রেড · ৳700 দিতে হবে' })).toBeVisible();
  // PREPAID-PLAN PP-14: pay-as-you-go is retired -- no card, no switch.
  await expect(main(page).getByText(/পে-অ্যাজ-ইউ-গো/)).toHaveCount(0);
  // Its card's limits went with it.
  await expect(main(page).getByText('25 প্রোডাক্ট', { exact: true })).toHaveCount(0);
  // Choosing another term reads that term's figures, still without a request.
  await main(page)
    .getByRole('button', { name: /^3 মাস/ })
    .click();
  await expect(main(page).getByText('৳1,280/3 মাস', { exact: true }).first()).toBeVisible();
  expect(quoted(log)).toBe(false);
  expect(log.calls.some((call) => call.path === '/billing/prices')).toBe(true);
});

test('renews on the payment page: the request is made on Continue, with the amount shown', async ({
  page,
}) => {
  const log = await open(page);
  await main(page).getByRole('button', { name: '৳449 দিয়ে রিনিউ করুন' }).click();
  // ৳412.50 does not cover ৳449, so the balance is greyed with why and the wallets are chosen.
  const fromBalance = sheet(page).getByRole('radio', { name: /ক্রেডিট থেকে/ });
  await expect(fromBalance).toHaveAttribute('aria-disabled', 'true');
  await expect(fromBalance).toContainText(
    'আপনার ক্রেডিট পর্যাপ্ত নেই। ক্রেডিট টপ-আপ করুন অথবা bKash বা Nagad দিয়ে পেমেন্ট করুন।',
  );
  await expect(sheet(page).getByRole('radio', { name: /^পেমেন্ট পেজে/ })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  expect(quoted(log)).toBe(false);

  await sheet(page).getByRole('button', { name: 'পেমেন্ট পেজে যান · ৳449' }).click();
  await expect(page).toHaveURL('https://pay.example.test/payment-1');
  expect(log.sent('POST', '/billing/quote')).toEqual({
    planId: STARTER,
    billingTermId: ONE_MONTH,
    amount: 449,
  });
  expect(log.sent('POST', '/billing/payments/payment-1/page')).toEqual({ from: 'plan' });
});

test('renews from the balance on one tap when it covers the amount', async ({ page }) => {
  const log = await open(page, { money: { balance: '900.00' } });
  await main(page).getByRole('button', { name: '৳449 দিয়ে রিনিউ করুন' }).click();
  await expect(sheet(page).getByRole('radio', { name: /ক্রেডিট থেকে/ })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  // CR-5: the plan is priced in taka; paid with credits, the button says the credits.
  await sheet(page).getByRole('button', { name: '44,900 ক্রেডিট দিয়ে দিন' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'রিনিউ হয়েছে · মেয়াদ' })).toBeVisible();
  expect(log.sent('POST', '/billing/quote')).toMatchObject({ amount: 449 });
  expect(log.sent('POST', '/billing/purchase')).toEqual({
    paymentId: 'payment-1',
    method: 'balance',
  });
});

test('only top-up credits pay for a plan: with credits a plan gave, the sheet says how many can', async ({
  page,
}) => {
  // PREPAID-PLAN A2, §12 question 2 (sketch pp99-upgrade): 90,000 credits, 60,000 of them from the plan, so 30,000
  // can pay -- short of ৳449's 44,900, so the wallets are chosen and the sheet says why.
  await open(page, { money: { balance: '900.00', prepaid: '600.00' } });
  await main(page).getByRole('button', { name: '৳449 দিয়ে রিনিউ করুন' }).click();
  const fromCredits = sheet(page).getByRole('radio', { name: /ক্রেডিট থেকে/ });
  await expect(fromCredits).toHaveAttribute('aria-disabled', 'true');
  await expect(fromCredits).toContainText('প্ল্যানে দেওয়া যাবে 30,000 ক্রেডিট পর্যন্ত');
  await expect(
    sheet(page).getByText('প্ল্যানের সাথে পাওয়া ক্রেডিট দিয়ে প্ল্যানের দাম দেওয়া যায় না।'),
  ).toBeVisible();
  await expect(sheet(page).getByRole('radio', { name: /^পেমেন্ট পেজে/ })).toHaveAttribute(
    'aria-checked',
    'true',
  );
});

test('upgrades, and says so when the amount changed before the tap, charging nothing', async ({
  page,
}) => {
  const log = await open(page, { money: { balance: '900.00', amountChangedTo: '415.00' } });
  await main(page).getByRole('button', { name: 'আপগ্রেড · ৳400 দিতে হবে' }).click();
  await expect(sheet(page).getByText('Starter প্ল্যানের বাকি 20 দিনের ক্রেডিট')).toBeVisible();
  await expect(
    sheet(page).getByText('প্রোডাক্ট: 100 → 1,000 · স্টাফ সিট: 2 → 5 · মাসিক অর্ডার: 300 → 1,500'),
  ).toBeVisible();
  await sheet(page).getByRole('button', { name: '40,000 ক্রেডিট দিয়ে দিন' }).click();

  await expect(sheet(page).getByRole('alert')).toHaveText(
    'অ্যামাউন্ট এখন ৳415। দেখে নিয়ে আবার পেমেন্ট করুন।',
  );
  await expect(sheet(page).getByText('−৳284')).toBeVisible();
  expect(log.calls.some((call) => call.path === '/billing/upgrade/confirm')).toBe(false);

  await sheet(page).getByRole('button', { name: '41,500 ক্রেডিট দিয়ে দিন' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Growth প্ল্যান অ্যাক্টিভ হয়েছে' }),
  ).toBeVisible();
  expect(log.sent('POST', '/billing/upgrade/quote')).toMatchObject({ planId: GROWTH, amount: 415 });
  expect(log.sent('POST', '/billing/upgrade/confirm')).toEqual({
    paymentId: 'payment-1',
    method: 'balance',
  });
});

// OVER-QUOTA-ORDERS-DESIGN OQ-D1 to OQ-D4: a smaller plan is never blocked; what the shop holds past it (products, MB,
// seats) is its extra, in credits a month, and what else it leaves over is listed as before.
test('moves down at the period end; what stays past the smaller plan is its extra, in credits', async ({
  page,
}) => {
  const log = await open(page, {
    money: {
      plan: GROWTH,
      balance: '800.00',
      over: [
        { key: 'staff', used: 4, limit: 2 },
        { key: 'products', used: 340, limit: 100 },
        { key: 'orders_handled_monthly', used: 500, limit: 300 },
      ],
      overLimit: {
        [STARTER]: {
          months: 1,
          lines: [
            { key: 'products', extra: 240, amount: '600.00' },
            { key: 'staff', extra: 2, amount: '98.00' },
          ],
          total: '698.00',
          payTaka: '0.00',
          credits: '800.00',
        },
      },
    },
  });
  await main(page).getByRole('button', { name: 'মেয়াদ শেষে Starter-এ যান' }).click();
  await expect(
    sheet(page).getByRole('heading', { name: 'Starter-এ ডাউনগ্রেড করুন' }),
  ).toBeVisible();
  await expect(sheet(page).getByText('500 / 300')).toBeVisible();
  await expect(sheet(page).getByText('340 / 100')).toHaveCount(0);
  await expect(sheet(page).getByText('বাড়তি 240টা প্রোডাক্ট: 60,000 ক্রেডিট')).toBeVisible();
  await expect(sheet(page).getByText('বাড়তি 2 জন স্টাফ: 9,800 ক্রেডিট')).toBeVisible();
  await expect(
    sheet(page).getByText('যতদিন বাড়তি থাকবে, প্রতি মাসে 69,800 ক্রেডিট।'),
  ).toBeVisible();
  await sheet(page)
    .getByRole('button', { name: /-এ নামুন$/ })
    .click();
  await expect(sheet(page)).toBeHidden();
  expect(log.sent('POST', '/billing/downgrade/schedule')).toEqual({ planId: STARTER });
});

test("stops the subscription at the period's end, naming each step's day", async ({ page }) => {
  const log = await open(page, { periodEndDays: daysToTwoDigitDay() });
  await main(page).getByText('সাবস্ক্রিপশন বন্ধ করতে চান?').click();
  await expect(
    main(page).getByText(
      /3 দিন পর শুধু দেখা যাবে, কোনো পরিবর্তন করা যাবে না। 60 দিন পর শপের ডেটা ডিলিট হবে/,
    ),
  ).toBeVisible();
  await main(page).getByRole('button', { name: 'মেয়াদ শেষে ক্যানসেল' }).click();
  for (const step of [
    /প্ল্যান এক্সপায়ার হবে · 3 দিনের গ্রেস পিরিয়ড/,
    /^3 দিন পর: শুধু দেখা যাবে/,
    /^7 দিন পর: শপ লক হবে/,
    /^60 দিন পর: শপের ডেটা/,
  ]) {
    await expect(sheet(page).getByText(step)).toBeVisible();
  }
  // A two-digit date keeps the button's words on one line beside Keep, even on a 360 px phone, a common Android width.
  await page.setViewportSize({ width: 360, height: 800 });
  expect(await linesOf(page, /-এ বন্ধ করুন$/)).toBe(1);
  expect(await linesOf(page, /^রাখুন$/)).toBe(1);
  await sheet(page)
    .getByRole('button', { name: /-এ বন্ধ করুন$/ })
    .click();
  await expect(sheet(page)).toBeHidden();
  expect(log.calls.some((call) => call.method === 'POST' && call.path === '/billing/cancel')).toBe(
    true,
  );
});

test('a stopping subscription says when it ends, and is undone from the banner or the card', async ({
  page,
}) => {
  const log = await open(page, { money: { cancelled: true } });
  await expect(main(page).getByRole('alert')).toContainText('সাবস্ক্রিপশন');
  await expect(main(page).getByRole('button', { name: 'রাখুন' })).toBeVisible();
  await expect(main(page).getByText('ক্রেডিট থেকে অটো-রিনিউ')).toHaveCount(0);
  await main(page).getByRole('button', { name: 'ফিরিয়ে নিন' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'চেঞ্জ ক্যানসেল করা হয়েছে' }),
  ).toBeVisible();
  expect(log.calls.some((call) => call.path === '/billing/cancel/undo')).toBe(true);
});

test('a scheduled move down says what will be over the limit, and keeps the plan on request', async ({
  page,
}) => {
  const log = await open(page, {
    money: {
      plan: GROWTH,
      scheduled: { kind: 'downgrade', targetPlanId: STARTER },
      over: [{ key: 'products', used: 340, limit: 100 }],
    },
  });
  const banner = main(page).getByRole('alert');
  await expect(banner).toContainText(
    'Growth থেকে Starter প্ল্যানে ডাউনগ্রেড হবে · 1টি লিমিটের বেশি ইউজেজ রয়েছে',
  );
  await expect(banner).toContainText('প্রোডাক্ট: 340 / 100');
  await banner.getByRole('button', { name: 'Growth প্ল্যান রাখুন' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Growth প্ল্যানই থাকছে' })).toBeVisible();
  expect(log.calls.some((call) => call.path === '/billing/downgrade/cancel')).toBe(true);
});

test('offers no pay-as-you-go, which is retired, and a trial is told to pick a plan (PP-14, A3)', async ({
  page,
}) => {
  const log = await open(page);
  await expect(main(page).getByRole('button', { name: /পে-অ্যাজ-ইউ-গো/ })).toHaveCount(0);
  expect(log.calls.some((call) => call.path === '/billing/pay-as-you-go')).toBe(false);

  await page.unrouteAll();
  await open(page, { state: 'trial', periodEndDays: 27 });
  await expect(main(page).getByText(/তারপর একটা প্ল্যান নিন/)).toBeVisible();
  await expect(main(page).getByText(/পে-অ্যাজ-ইউ-গো/)).toHaveCount(0);
});

test('a trial picks a plan, and nobody without payments:manage is offered a move', async ({
  page,
}) => {
  await open(page, { state: 'trial', periodEndDays: 27 });
  await expect(main(page).getByRole('heading', { name: 'ট্রায়াল' })).toBeVisible();
  await main(page).getByRole('button', { name: 'Starter নিন' }).click();
  await expect(sheet(page).getByRole('heading', { name: '৳449 কীভাবে দেবেন?' })).toBeVisible();
  await page.keyboard.press('Escape');

  await page.unrouteAll();
  await open(page, { isOwner: false, permissions: ['payments:read'] });
  await expect(main(page).getByText('আপনি এই প্ল্যানে আছেন')).toBeVisible();
  await expect(main(page).getByRole('button', { name: /দিতে হবে|নামুন|রিনিউ/ })).toHaveCount(0);
});

test("a pay-as-you-go shop's page: this month's fees, the balance, the rates and closing", async ({
  page,
}) => {
  const log = await open(page, { state: 'pay_as_you_go' });
  await expect(main(page).getByRole('heading', { name: 'পে-অ্যাজ-ইউ-গো', level: 2 })).toBeVisible();
  // CR-4: a shop still on it sees this month's fees and what it has in credits.
  await expect(main(page).getByText('61,200 ক্রেডিট', { exact: true })).toBeVisible();
  await expect(main(page).getByText('41,250 ক্রেডিট', { exact: true }).first()).toBeVisible();
  await expect(main(page).getByText('25টি প্রোডাক্ট · 1টি সিট · 250 MB')).toBeVisible();
  await expect(main(page).getByRole('button', { name: 'Starter নিন' })).toBeVisible();
  await main(page).getByText('শপ বন্ধ করা').click();
  await main(page).getByRole('button', { name: 'শপ বন্ধ করুন' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'বন্ধ করুন' }).click();
  await expect.poll(() => log.calls.some((call) => call.path === '/billing/close')).toBe(true);
});

test('a locked shop has only Renew, which renews or exports', async ({ page }) => {
  const log = await open(
    page,
    { state: 'locked', periodEndDays: -9, money: { hasEmail: true } },
    '/products',
  );
  await expect(page).toHaveURL(`/${SLUG}/renew`);
  await expect(page.getByRole('heading', { name: 'মেঘ ফ্যাশন · শপ লকড' })).toBeVisible();
  await expect(page.getByText(/^প্ল্যান 9 দিন আগে শেষ হয়েছে।/)).toBeVisible();
  await expect(page.getByRole('navigation')).toHaveCount(0);

  await page.getByRole('button', { name: 'ডেটা এক্সপোর্ট করুন' }).click();
  await expect(
    page.getByRole('button', {
      name: 'এক্সপোর্ট তৈরি হচ্ছে… · তৈরি হলে ইমেইলে জানানো হবে',
    }),
  ).toBeDisabled();
  expect(log.calls.some((call) => call.method === 'POST' && call.path === '/exports')).toBe(true);

  // PP-14: no pay-as-you-go to take.
  await expect(page.getByRole('button', { name: /পে-অ্যাজ-ইউ-গো/ })).toHaveCount(0);
  await page.getByRole('button', { name: '৳449 দিয়ে রিনিউ করুন' }).click();
  await expect(sheet(page).getByRole('heading', { name: '৳449 কীভাবে দেবেন?' })).toBeVisible();
});

test("an archived shop's Renew says until when its data is kept, and offers a ready export", async ({
  page,
}) => {
  const ready = new Date().toISOString();
  await open(
    page,
    {
      state: 'archived',
      periodEndDays: -20,
      money: {
        deletesInDays: 40,
        exports: [
          {
            id: 'export-9',
            status: 'ready',
            fileSizeBytes: 18 * 1024 * 1024,
            requestedAt: ready,
            readyAt: ready,
            expiresAt: new Date(Date.now() + 3600 * 1000).toISOString(),
          },
        ],
      },
    },
    '/renew',
  );
  await expect(page.getByRole('heading', { name: 'মেঘ ফ্যাশন · শপ আর্কাইভড' })).toBeVisible();
  await expect(
    page.getByText(/^প্ল্যান 20 দিন আগে শেষ হয়েছে। ডেটা \d+ \S+ \d{4} পর্যন্ত রাখা আছে/),
  ).toBeVisible();
  // KNOWN-GAPS §113: fetched as every call is, so it names this shop.
  const asked = page.waitForRequest((request) =>
    request.url().includes('/exports/export-9/download'),
  );
  const saved = page.waitForEvent('download');
  await page
    .getByRole('button', { name: 'এক্সপোর্ট ডাউনলোড করুন (18 MB) · 24 ঘণ্টা পর্যন্ত পাওয়া যাবে' })
    .click();
  expect((await asked).headers()['x-lytro-shop']).toBeTruthy();
  expect((await saved).suggestedFilename()).toBe('data-export-export-9.zip');
  await expect(page.getByRole('button', { name: 'লগআউট' })).toBeVisible();
});

test('a suspended shop shows Unavailable, with support and the balance', async ({ page }) => {
  await open(page, { money: { suspended: true } }, '');
  await expect(page.getByRole('heading', { name: 'শপ এখন খোলা যাচ্ছে না' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'ক্রেডিট দেখুন' })).toHaveAttribute(
    'href',
    `/${SLUG}/balance`,
  );
  await expect(page.getByRole('link', { name: 'সাপোর্টে লিখুন' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'লগআউট' })).toBeVisible();
});

test('a shop that is not lapsed is sent from Renew to Plan', async ({ page }) => {
  await open(page, {}, '/renew');
  await expect(page).toHaveURL(`/${SLUG}/plan`);
});

test('passes an accessibility check on Plan, its sheets, pay-as-you-go, Renew and Unavailable', async ({
  page,
}) => {
  await open(page);
  await page.waitForLoadState('networkidle');
  await expectAccessible(page);
  await main(page).getByRole('button', { name: '৳449 দিয়ে রিনিউ করুন' }).click();
  await expectAccessible(page);
  await page.keyboard.press('Escape');
  await main(page).getByRole('button', { name: 'আপগ্রেড · ৳400 দিতে হবে' }).click();
  await expectAccessible(page);

  for (const [state, path] of [
    [{ state: 'pay_as_you_go' }, '/plan'],
    [{ state: 'locked', periodEndDays: -9 }, '/renew'],
    [{ money: { suspended: true } }, ''],
  ] as [ShopState, string][]) {
    await page.unrouteAll();
    await open(page, state, path);
    await page.waitForLoadState('networkidle');
    await expectAccessible(page);
  }
});
