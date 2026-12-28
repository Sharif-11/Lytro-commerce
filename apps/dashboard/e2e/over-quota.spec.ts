import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { BASIC } from './support/catalogue';
import { mockApi, SLUG, type ApiLog, type ShopState } from './support/mock-api';
import { meghOrders } from './support/orders';
import { basicMonth, drawnFiles, lockedDay, type OverQuotaFixture } from './support/over-quota';
import { HIJAB_NAME, newProductShop } from './support/product-form';
import { drawnProducts } from './support/products';
import { drawnTeam } from './support/team';

// OVER-QUOTA-ORDERS-DESIGN (approved by the owner 2026-12-22): past a plan's limits nothing is refused -- an order past
// the month's orders arrives locked and opens for its credits (or a plan); a product, a file and a staff member past the
// plan are added for credits, on a sheet whose yes resends the save with them; a smaller plan and a renewal carry the
// extra. The words are the sketch's (`oq-*`). Each test runs on a phone and on a desktop (playwright.config.ts).

const MB_IN_GB = 1 / 1024;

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

/** A Basic shop past its 5 orders this month: the 6th and 7th locked, 4,350 credits unless said otherwise. */
async function open(
  page: Page,
  path: string,
  over: Partial<OverQuotaFixture> = {},
  more: ShopState = {},
): Promise<ApiLog> {
  const quota = basicMonth(over);
  const log = await mockApi(page, {
    language: 'bn',
    orders: { ...lockedDay(meghOrders()), monthSales: '4850.00' },
    overQuota: quota,
    ...more,
    money: { balance: quota.credits, ...more.money },
  });
  await page.goto(`/${SLUG}${path}`);
  return log;
}

const STAFF: ShopState = {
  isOwner: false,
  signIn: 'staff',
  permissions: ['orders:read', 'orders:manage', 'customers:read'],
};

test('a locked order in the list: the padlock and the masked phone, the district, the line on top and the chip', async ({
  page,
}) => {
  const log = await open(page, '/orders');
  const row = main(page).getByRole('link', { name: /#261031-0007/ });
  await expect(row).toContainText('017•••••567');
  await expect(row).toContainText('ঢাকা');
  await expect(row).toContainText('লক করা');
  await expect(row).not.toContainText('নুসরাত');
  await expect(row).not.toContainText('মিরপুর');
  await expect(main(page).getByText('2টি অর্ডার লক করা')).toBeVisible();
  await expect(main(page).getByText('এই মাসের 5টা অর্ডার শেষ।')).toBeVisible();
  await expect(main(page).getByRole('button', { name: 'সব আনলক' })).toBeVisible();
  // The লক করা chip shows the locked ones only.
  await main(page)
    .getByRole('button', { name: /^লক করা/ })
    .first()
    .click();
  await expect
    .poll(() =>
      log.calls.some((call) => call.path === '/orders' && call.query.includes('access=locked')),
    )
    .toBe(true);
  await expect(main(page).getByRole('link', { name: /#261031-0005/ })).toHaveCount(0);
  await expectAccessible(page);
});

test('a locked order opens for its credits, at once, and says what it took', async ({ page }) => {
  const log = await open(page, '/orders/o-47');
  const card = main(page)
    .locator('div')
    .filter({ hasText: /^অর্ডারটি লক করা/ })
    .first();
  await expect(card).toContainText(
    'এই মাসের 5টা অর্ডার শেষ, তাই কাস্টমারের নাম, ফোন নম্বর, ঠিকানা লক করা হয়েছে।',
  );
  await expect(card).toContainText(
    'আপনার আছে 4,350 ক্রেডিট · ফেক মনে হলে আনলক না করে ক্যানসেল করুন।',
  );
  await expect(main(page).getByText('আনলক করলে পুরো ঠিকানা দেখা যাবে।')).toBeVisible();
  await expect(main(page).getByText('ন•••')).toBeVisible();
  await expect(main(page).getByRole('link', { name: 'আপগ্রেড করুন' })).toBeVisible();
  await main(page)
    .getByRole('button', { name: '1,000 ক্রেডিট দিয়ে অর্ডার আনলক করুন' })
    .first()
    .click();
  const ask = page.getByRole('dialog', { name: 'অর্ডারটি আনলক করবেন?' });
  await expect(ask).toContainText(
    '1,000 ক্রেডিট কাটা হবে, থাকবে 3,350 ক্রেডিট। ক্রেডিট ফেরত হবে না।',
  );
  await expectAccessible(page);
  await ask.getByRole('button', { name: '1,000 ক্রেডিট দিয়ে অর্ডার আনলক করুন' }).click();
  await expect(page.getByText('অর্ডার আনলক হয়েছে · 1,000 ক্রেডিট কাটা হয়েছে')).toBeVisible();
  expect(
    log.calls.some((call) => call.method === 'POST' && call.path === '/orders/o-47/unlock'),
  ).toBe(true);
  await expect(
    main(page).getByText('নুসরাত জাহান').filter({ visible: true }).first(),
  ).toBeVisible();
  await expect(main(page).getByText('অর্ডারটি লক করা')).toHaveCount(0);
});

test('short of credits, the top-up leads and the unlock waits, greyed', async ({ page }) => {
  await open(page, '/orders/o-47', { credits: '4.00' });
  await expect(main(page).getByText('লাগবে 1,000 ক্রেডিট, আছে 400 ক্রেডিট।')).toBeVisible();
  await expect(
    main(page).getByRole('button', { name: '1,000 ক্রেডিট দিয়ে অর্ডার আনলক করুন' }),
  ).toBeDisabled();
  const topUp = main(page).getByRole('link', { name: 'ক্রেডিট টপ-আপ' }).first();
  await expect(topUp).toHaveAttribute('href', `/${SLUG}/balance?topup=1`);
});

test('staff who may not spend the credits are told to ask the owner', async ({ page }) => {
  await open(page, '/orders/o-47', { canPay: false }, STAFF);
  await expect(main(page).getByText('আনলক করতে মালিককে বলুন।')).toBeVisible();
  await expect(main(page).getByRole('button', { name: /আনলক করুন/ })).toHaveCount(0);
  await expect(main(page).getByRole('button', { name: 'ক্যানসেল' })).toBeVisible();
});

test('a trial past its 5 orders takes a plan, no credits', async ({ page }) => {
  await open(page, '/orders/o-47', { trial: true, credits: '0.00' }, { state: 'trial' });
  await expect(
    main(page).getByText(
      'ট্রায়ালের 5টা অর্ডার শেষ, তাই কাস্টমারের নাম, ফোন নম্বর, ঠিকানা লক করা হয়েছে।',
    ),
  ).toBeVisible();
  await expect(main(page).getByRole('link', { name: 'প্ল্যান নিন' }).first()).toHaveAttribute(
    'href',
    `/${SLUG}/plan`,
  );
  await expect(main(page).getByRole('button', { name: /ক্রেডিট দিয়ে/ })).toHaveCount(0);
});

test("Home's card unlocks every locked order for their credits", async ({ page }) => {
  const log = await open(page, '');
  await expect(
    main(page).getByText('এই মাসের 5টা অর্ডার শেষ · 2টা অর্ডার লক করা').filter({ visible: true }),
  ).toBeVisible();
  await expect(
    main(page)
      .getByText('নতুন অর্ডার আসতেই থাকবে, কাস্টমারের নাম, ফোন নম্বর, ঠিকানা লক থাকবে।')
      .filter({ visible: true }),
  ).toBeVisible();
  await main(page).getByRole('button', { name: '2,000 ক্রেডিট দিয়ে সব অর্ডার আনলক করুন' }).click();
  const ask = page.getByRole('dialog', { name: '2টা অর্ডার আনলক করবেন?' });
  await expect(ask).toContainText(
    '2,000 ক্রেডিট কাটা হবে, থাকবে 2,350 ক্রেডিট। ক্রেডিট ফেরত হবে না।',
  );
  await ask.getByRole('button', { name: '2,000 ক্রেডিট দিয়ে সব অর্ডার আনলক করুন' }).click();
  await expect(page.getByText('2টা অর্ডার আনলক হয়েছে · 2,000 ক্রেডিট কাটা হয়েছে')).toBeVisible();
  expect(log.sent('POST', '/orders/unlock-all')).toEqual({ credits: 2000 });
  await expect(main(page).getByText('এই মাসের 5টা অর্ডার শেষ · 2টা অর্ডার লক করা')).toHaveCount(0);
});

test('Usage counts the orders received, locked included, and the switch unlocks new ones by itself', async ({
  page,
}) => {
  const log = await open(
    page,
    '/usage',
    {},
    {
      money: {
        usage: {
          used: { orders_monthly: 7, products: 10, storage: 50 * MB_IN_GB },
          limits: { orders_monthly: 5, products: 10, storage: 50 * MB_IN_GB },
          noDaily: true,
        },
      },
    },
  );
  await expect(main(page).getByText('এই মাসের অর্ডার শেষ: 2টা অর্ডার লক করা।')).toBeVisible();
  await expect(main(page).getByText('7 / 5 · 2টা লক করা')).toBeVisible();
  await expect(main(page).getByText('10 / 10 · এরপর প্রতি প্রোডাক্ট 250 ক্রেডিট')).toBeVisible();
  await expect(main(page).getByText('50 MB / 50 MB · এরপর প্রতি MB 50 ক্রেডিট')).toBeVisible();
  await expect(main(page).getByText('আজকের অর্ডার')).toHaveCount(0);
  const auto = main(page).getByRole('switch', {
    name: 'কোটা শেষ হলে নিজে থেকে ক্রেডিট দিয়ে অর্ডার আনলক করুন',
  });
  await expect(auto).not.toBeChecked();
  await expect(main(page).getByText('বন্ধ', { exact: true })).toBeVisible();
  await auto.click();
  await expect(auto).toBeChecked();
  await expect(main(page).getByText('প্রতি অর্ডারে 1,000 ক্রেডিট।')).toBeVisible();
  expect(log.sent('PUT', '/over-quota/settings')).toEqual({ autoUnlock: true });
  await expectAccessible(page);
});

/** A new product typed with its photos, then Save, past the plan's 10 products (and its photos past the storage). */
async function saveNew(page: Page): Promise<void> {
  await main(page).getByLabel('নাম', { exact: true }).fill(HIJAB_NAME[0]);
  await main(page).getByLabel('দাম', { exact: true }).fill('850');
  await main(page)
    .locator('input[type=file][accept^="image"]')
    .first()
    .setInputFiles(
      ['photo-1.png', 'photo-2.png'].map((name) => ({
        name,
        mimeType: 'image/png',
        buffer: Buffer.alloc(2048, 1),
      })),
    );
  await main(page).getByRole('button', { name: 'ছবি 2', exact: true }).waitFor();
  await main(page)
    .getByRole('button', { name: /^সেভ করুন$/ })
    .last()
    .click();
}

function productShop(credits: string, storage = true, canPay = true): ShopState {
  return {
    ...newProductShop('bn'),
    overQuota: basicMonth({
      credits,
      canPay,
      product: {
        products: 10,
        product: 250,
        storageMb: storage ? 3 : 0,
        storage: storage ? 150 : 0,
        limitMb: 50,
      },
    }),
    money: { balance: credits },
  };
}

test("a product past the plan's products asks once, with its photos' storage, and its yes saves it", async ({
  page,
}) => {
  const log = await mockApi(page, productShop('43.50'));
  await page.goto(`/${SLUG}/products/new`);
  await saveNew(page);
  const sheet = page.getByRole('dialog', { name: 'আপনার প্ল্যানের 10টা প্রোডাক্ট ফুল।' });
  for (const line of ['প্রোডাক্ট', 'ছবি · 3 MB', 'মোট', 'আপনার আছে']) {
    await expect(sheet.getByText(line, { exact: true })).toBeVisible();
  }
  await expect(sheet).toContainText('400 ক্রেডিট');
  await expect(sheet).toContainText('যতদিন বাড়তি থাকবে, প্রতি রিনিউতেও কাটা হবে।');
  await expect(sheet.getByRole('link', { name: '+500 প্রোডাক্ট অ্যাড-অন · ৳149' })).toBeVisible();
  await expectAccessible(page);
  // What was typed stays under the sheet.
  await expect(main(page).getByLabel('নাম', { exact: true })).toHaveValue(HIJAB_NAME[0]);
  await sheet.getByRole('button', { name: '400 ক্রেডিট দিয়ে প্রোডাক্ট যোগ করুন' }).click();
  // Saved: its sheet with the link, and over it what the credits took (`oq-p-added`).
  const saved = page.getByRole('dialog', { name: /^প্রোডাক্ট সেভ হয়েছে/ });
  await expect(saved).toBeVisible();
  await expect(saved.getByText('প্রোডাক্ট যোগ হয়েছে · 400 ক্রেডিট কাটা হয়েছে')).toBeVisible();
  const sent = log.calls.filter((call) => call.method === 'POST' && call.path === '/products');
  expect(sent).toHaveLength(2);
  expect((sent[0]?.body as { overLimit?: unknown }).overLimit).toBeUndefined();
  expect((sent[1]?.body as { overLimit?: unknown }).overLimit).toEqual({ credits: 400 });
});

test('short of credits for a product, the top-up leads; staff are told to ask the owner', async ({
  page,
}) => {
  await mockApi(page, productShop('1.00'));
  await page.goto(`/${SLUG}/products/new`);
  await saveNew(page);
  const sheet = page.getByRole('dialog', { name: 'আপনার প্ল্যানের 10টা প্রোডাক্ট ফুল।' });
  await expect(sheet.getByText('যোগ করতে আরও 300 ক্রেডিট লাগবে।')).toBeVisible();
  await expect(
    sheet.getByRole('button', { name: '400 ক্রেডিট দিয়ে প্রোডাক্ট যোগ করুন' }),
  ).toBeDisabled();
  await expect(sheet.getByRole('link', { name: 'ক্রেডিট টপ-আপ' })).toBeVisible();

  const staff = await page.context().newPage();
  const asStaff = productShop('43.50', false, false);
  await mockApi(staff, {
    ...asStaff,
    // The shop holds its plan's products, so the refusal is for the product (its 403 names no limit).
    products: { ...(asStaff.products ?? drawnProducts()), limit: 1 },
    isOwner: false,
    signIn: 'staff',
    permissions: ['products:read', 'products:manage'],
  });
  await staff.goto(`/${SLUG}/products/new`);
  await saveNew(staff);
  const asked = staff.getByRole('dialog', { name: /^আপনার প্ল্যানের/ });
  await expect(asked.getByText('নতুন প্রোডাক্ট যোগ করতে মালিককে বলুন।')).toBeVisible();
  await asked.getByRole('button', { name: 'ঠিক আছে' }).click();
  await expect(main(staff).getByLabel('নাম', { exact: true })).toHaveValue(HIJAB_NAME[0]);
});

test('an upload outside a product past the storage asks once, with the ask-once switch', async ({
  page,
}) => {
  const log = await mockApi(page, {
    language: 'bn',
    overQuota: basicMonth({ upload: { limitMb: 50, mb: 2 } }),
    money: { balance: '43.50' },
  });
  await page.goto(`/${SLUG}/categories`);
  await main(page)
    .getByRole('button', { name: /^টি-শার্ট \d/ })
    .click();
  await page
    .getByRole('dialog')
    .locator('input[type=file]')
    .first()
    .setInputFiles({ name: 'tees.jpg', mimeType: 'image/jpeg', buffer: Buffer.alloc(2048, 1) });
  const sheet = page.getByRole('dialog', { name: 'স্টোরেজ ফুল (50 MB)' });
  await expect(sheet.getByText('ছবি · 2 MB', { exact: true })).toBeVisible();
  await expect(sheet).toContainText('100 ক্রেডিট');
  await expect(sheet).toContainText('যতদিন বাড়তি থাকবে, প্রতি রিনিউতেও কাটা হবে।');
  await expect(
    sheet.getByRole('link', { name: 'এক্সট্রা স্টোরেজ · +1,024 MB · ৳29' }),
  ).toBeVisible();
  const askOnce = sheet.getByRole('switch', {
    name: 'স্টোরেজ ফুল থাকলে প্রতিবার না জিজ্ঞেস করে ক্রেডিট কাটুন',
  });
  await expect(askOnce).not.toBeChecked();
  await expectAccessible(page);
  await sheet.getByRole('button', { name: '100 ক্রেডিট দিয়ে চালিয়ে যান' }).click();
  await expect(sheet).toHaveCount(0);
  await expect
    .poll(
      () =>
        log.calls.filter((call) => call.method === 'POST' && call.path === '/media/uploads').length,
    )
    .toBe(2);
  const uploads = log.calls.filter(
    (call) => call.method === 'POST' && call.path === '/media/uploads',
  );
  expect((uploads[1]?.body as { overLimit?: unknown }).overLimit).toEqual({ credits: 100 });
});

test("a staff member past the plan's seats is added for the seat's credits", async ({ page }) => {
  const log = await mockApi(page, {
    language: 'bn',
    team: drawnTeam('bn'),
    overQuota: basicMonth({ credits: '63.50' }),
    money: { balance: '63.50' },
  });
  await page.goto(`/${SLUG}/team`);
  await main(page).getByRole('button', { name: 'স্টাফ যোগ' }).click();
  const form = page.getByRole('dialog', { name: 'স্টাফ যোগ করুন' });
  await form.getByLabel('ফোন নম্বর').fill('01611222333');
  await form.getByLabel('নাম (অপশনাল)').fill('নাদিয়া');
  await form.getByRole('button', { name: 'স্টাফ যোগ', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'আপনার প্ল্যানের সব সিট ফুল।' });
  await expect(sheet.getByText('স্টাফ সিট', { exact: true })).toBeVisible();
  await expect(sheet).toContainText('4,900 ক্রেডিট');
  await expect(sheet).toContainText('6,350 ক্রেডিট');
  await expect(sheet.getByRole('link', { name: /সিট কিনুন|একটা সিট/ })).toHaveCount(0);
  await sheet.getByRole('button', { name: '4,900 ক্রেডিট দিয়ে স্টাফ যোগ করুন' }).click();
  await expect(page.getByText('নাদিয়া যোগ হয়েছে')).toBeVisible();
  expect((log.sent('POST', '/staff') as { overLimit?: unknown }).overLimit).toEqual({
    credits: 4900,
  });
});

test('short of credits for a seat, the top-up leads', async ({ page }) => {
  await mockApi(page, {
    language: 'bn',
    team: drawnTeam('bn'),
    overQuota: basicMonth({ credits: '43.50' }),
    money: { balance: '43.50' },
  });
  await page.goto(`/${SLUG}/team`);
  await main(page).getByRole('button', { name: 'স্টাফ যোগ' }).click();
  const form = page.getByRole('dialog', { name: 'স্টাফ যোগ করুন' });
  await form.getByLabel('ফোন নম্বর').fill('01611222333');
  await form.getByRole('button', { name: 'স্টাফ যোগ', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'আপনার প্ল্যানের সব সিট ফুল।' });
  await expect(sheet.getByText('যোগ করতে আরও 550 ক্রেডিট লাগবে।')).toBeVisible();
  await expect(
    sheet.getByRole('button', { name: '4,900 ক্রেডিট দিয়ে স্টাফ যোগ করুন' }),
  ).toBeDisabled();
});

// The owner, 2026-12-25 (§3a): a trial past its products, storage or staff seats takes a plan -- one way out, no
// credits, no upgrade, no top-up, no add-on; staff the same. The sketch's `oq-p-trial`, `oq-s-trial`, `oq-st-trial`.
function trialShop(
  canPay: boolean,
  over: Partial<OverQuotaFixture> = {},
  more: ShopState = {},
): ShopState {
  return {
    language: 'bn',
    state: 'trial',
    ...more,
    overQuota: basicMonth({ trial: true, credits: '0.00', received: 3, canPay, ...over }),
    money: { balance: '0.00' },
  };
}

/** The trial sheet's one way out, and nothing about credits. */
async function onlyAPlan(sheet: ReturnType<Page['getByRole']>): Promise<void> {
  await expect(sheet.getByRole('link', { name: 'প্ল্যান নিন' })).toHaveAttribute(
    'href',
    `/${SLUG}/plan`,
  );
  await expect(sheet).not.toContainText('ক্রেডিট');
  await expect(sheet.getByRole('link', { name: /আপগ্রেড|টপ-আপ|অ্যাড-অন/ })).toHaveCount(0);
  await expect(sheet.getByRole('switch')).toHaveCount(0);
}

test('a trial past its products takes a plan, no credits; what was typed stays; staff the same', async ({
  page,
}) => {
  const products = {
    product: { products: 25, product: 250, storageMb: 0, storage: 0, limitMb: 500 },
  };
  const log = await mockApi(page, trialShop(true, products, newProductShop('bn')));
  await page.goto(`/${SLUG}/products/new`);
  await saveNew(page);
  const sheet = page.getByRole('dialog', { name: 'ট্রায়ালের 25টা প্রোডাক্ট ফুল।' });
  await expect(sheet).toContainText('আপনার লেখা প্রোডাক্টটা এই ফর্মে থাকবে।');
  await onlyAPlan(sheet);
  await expectAccessible(page);
  await sheet.getByRole('button', { name: 'বন্ধ করুন' }).click();
  await expect(main(page).getByLabel('নাম', { exact: true })).toHaveValue(HIJAB_NAME[0]);
  expect(
    log.calls.filter((call) => call.method === 'POST' && call.path === '/products'),
  ).toHaveLength(1);

  // Staff on a trial are told the same: a plan, which the owner takes.
  const staff = await page.context().newPage();
  await mockApi(
    staff,
    trialShop(false, products, {
      ...newProductShop('bn'),
      isOwner: false,
      signIn: 'staff',
      permissions: ['products:read', 'products:manage'],
    }),
  );
  await staff.goto(`/${SLUG}/products/new`);
  await saveNew(staff);
  await onlyAPlan(staff.getByRole('dialog', { name: 'ট্রায়ালের 25টা প্রোডাক্ট ফুল।' }));
});

test('a trial past its storage takes a plan: a category picture, and a product photo, refused at upload', async ({
  page,
}) => {
  const log = await mockApi(page, trialShop(true, { upload: { limitMb: 500, mb: 2 } }));
  await page.goto(`/${SLUG}/categories`);
  await main(page)
    .getByRole('button', { name: /^টি-শার্ট \d/ })
    .click();
  await page
    .getByRole('dialog')
    .locator('input[type=file]')
    .first()
    .setInputFiles({ name: 'tees.jpg', mimeType: 'image/jpeg', buffer: Buffer.alloc(2048, 1) });
  const sheet = page.getByRole('dialog', { name: 'ট্রায়ালের স্টোরেজ ফুল (500 MB)।' });
  await onlyAPlan(sheet);
  await expectAccessible(page);
  // Asked once, never resent with credits.
  const uploads = log.calls.filter(
    (call) => call.method === 'POST' && call.path === '/media/uploads',
  );
  expect(uploads).toHaveLength(1);
  expect((uploads[0]?.body as { overLimit?: unknown }).overLimit).toBeUndefined();

  // Inside a product too: the trial's photo past its storage is refused at upload, with the same sheet.
  const form = await page.context().newPage();
  await mockApi(form, trialShop(true, { upload: { limitMb: 500, mb: 2 } }, newProductShop('bn')));
  await form.goto(`/${SLUG}/products/new`);
  await main(form)
    .locator('input[type=file][accept^="image"]')
    .first()
    .setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: Buffer.alloc(2048, 1) });
  await onlyAPlan(form.getByRole('dialog', { name: 'ট্রায়ালের স্টোরেজ ফুল (500 MB)।' }));
});

test('a trial past its seats takes a plan; what was typed stays', async ({ page }) => {
  const log = await mockApi(page, trialShop(true, {}, { team: drawnTeam('bn') }));
  await page.goto(`/${SLUG}/team`);
  await main(page).getByRole('button', { name: 'স্টাফ যোগ' }).click();
  const form = page.getByRole('dialog', { name: 'স্টাফ যোগ করুন' });
  await form.getByLabel('ফোন নম্বর').fill('01611222333');
  await form.getByRole('button', { name: 'স্টাফ যোগ', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'ট্রায়ালের সব সিট ফুল।' });
  await onlyAPlan(sheet);
  await sheet.getByRole('button', { name: 'বন্ধ করুন' }).click();
  await expect(form.getByLabel('ফোন নম্বর')).toHaveValue('01611222333');
  expect(log.calls.filter((call) => call.method === 'POST' && call.path === '/staff')).toHaveLength(
    1,
  );
});

/** Decision 23: `credits` are the top-up credits the fee is counted against (a plan's own credits never pay it). */
function basicExtra(payTaka: string, credits: string, products = 5): Record<string, unknown> {
  const lines = [
    ...(products > 0
      ? [{ key: 'products', extra: products, amount: (products * 2.5).toFixed(2) }]
      : []),
    { key: 'storage_mb', extra: 30, amount: '15.00' },
  ];
  const total = lines.reduce((sum, line) => sum + Number(line.amount), 0).toFixed(2);
  return { [BASIC]: { months: 1, lines, total, payTaka, credits } };
}

test("a smaller plan can be picked: its box says what stays extra, a month's credits, and how it is paid", async ({
  page,
}) => {
  const held = { used: { products: 15, storage: 80 * MB_IN_GB, seats: 1 }, noDaily: true };
  await open(
    page,
    '/plan',
    { received: 3 },
    { money: { basic: true, overLimit: basicExtra('0.00', '43.50'), usage: held } },
  );
  await expect(main(page).getByRole('button', { name: 'মেয়াদ শেষে বেসিকে যান' })).toBeEnabled();
  await expect(main(page).getByText(/-এ বেসিকে যাবে।$/)).toBeVisible();
  await expect(main(page).getByText('বাড়তি 5টা প্রোডাক্ট: 1,250 ক্রেডিট')).toBeVisible();
  await expect(main(page).getByText('বাড়তি 30 MB: 1,500 ক্রেডিট')).toBeVisible();
  await expect(main(page).getByText('যতদিন বাড়তি থাকবে, প্রতি মাসে 2,750 ক্রেডিট।')).toBeVisible();
  await expect(
    main(page).getByText(
      'আপনার টপ-আপ করা ক্রেডিট থেকে কাটা হবে (আছে 4,350)। বেসিকের পেমেন্ট ৳149।',
    ),
  ).toBeVisible();
  await expect(main(page).getByRole('link', { name: 'বড় ফাইলগুলো দেখুন ›' })).toHaveAttribute(
    'href',
    `/${SLUG}/usage/files?plan=${BASIC}`,
  );

  // Top-up credits short (decision 23: Basic's own 5,000 in the 62.40 don't count): the one payment carries the extra.
  const short = await page.context().newPage();
  await mockApi(short, {
    language: 'bn',
    overQuota: basicMonth({ credits: '62.40', received: 3 }),
    money: {
      balance: '62.40',
      basic: true,
      overLimit: basicExtra('28.00', '12.40'),
      usage: held,
    },
  });
  await short.goto(`/${SLUG}/plan`);
  await expect(
    main(short).getByText(
      'আপনার টপ-আপ করা ক্রেডিট কম (আছে 1,240), তাই বেসিকের পেমেন্ট হবে ৳177; আপনার ক্রেডিট যেমন আছে থাকবে।',
    ),
  ).toBeVisible();

  // The 5 extra products deleted: they fit, in green; the MB stay extra.
  const half = await page.context().newPage();
  await mockApi(half, {
    language: 'bn',
    overQuota: basicMonth({ received: 3 }),
    money: {
      balance: '43.50',
      basic: true,
      overLimit: basicExtra('0.00', '43.50', 0),
      usage: { ...held, used: { ...held.used, products: 10 } },
    },
  });
  await half.goto(`/${SLUG}/plan`);
  await expect(main(half).getByText('প্রোডাক্ট ঠিক আছে: 10টা, বেসিকে 10টা')).toBeVisible();
  await expect(main(half).getByText('যতদিন বাড়তি থাকবে, প্রতি মাসে 1,500 ক্রেডিট।')).toBeVisible();
});

test("a renewal past the plan's limits lists the extra: from the credits, or in the one payment", async ({
  page,
}) => {
  const renewing = (balance: string, payTaka: string, credits: string): ShopState => ({
    language: 'bn',
    periodEndDays: 3,
    overQuota: basicMonth({ credits: balance, received: 3 }),
    money: {
      balance,
      basic: true,
      plan: BASIC,
      overLimit: basicExtra(payTaka, credits),
      usage: { used: { products: 15, storage: 80 * MB_IN_GB }, noDaily: true },
    },
  });
  // Decision 23: 62.40 held, but only 12.40 of it topped up -- short, so the payment carries the extra.
  await mockApi(page, renewing('62.40', '28.00', '12.40'));
  await page.goto(`/${SLUG}/plan`);
  await main(page).getByRole('button', { name: '৳177 দিয়ে রিনিউ করুন' }).click();
  const sheet = page.getByRole('dialog');
  for (const line of [
    'বেসিক · 1 মাস',
    'বাড়তি 5টা প্রোডাক্ট',
    'বাড়তি 30 MB',
    'বাড়তির জন্য',
    'এখন দিতে হবে',
  ]) {
    await expect(sheet.getByText(line, { exact: true })).toBeVisible();
  }
  await expect(sheet).toContainText('৳28');
  await expect(sheet).toContainText(
    'আপনার টপ-আপ করা ক্রেডিট কম (আছে 1,240), তাই বাড়তিটা এই পেমেন্টে যোগ হলো। আপনার ক্রেডিট যেমন আছে থাকবে।',
  );
  await expectAccessible(page);

  const covered = await page.context().newPage();
  await mockApi(covered, renewing('43.50', '0.00', '43.50'));
  await covered.goto(`/${SLUG}/plan`);
  await main(covered).getByRole('button', { name: '৳149 দিয়ে রিনিউ করুন' }).click();
  const paid = covered.getByRole('dialog');
  await expect(
    paid.getByText('আপনার টপ-আপ করা ক্রেডিট থেকে কাটা হবে', { exact: true }),
  ).toBeVisible();
  await expect(paid).toContainText('2,750 ক্রেডিট');
  await expect(paid).toContainText('টপ-আপ করা আছে 4,350 ক্রেডিট।');
});

test('the biggest files first, each deleted to lower the extra MB', async ({ page }) => {
  const log = await open(
    page,
    `/usage/files?plan=${BASIC}`,
    { received: 3, files: drawnFiles() },
    {
      money: {
        basic: true,
        overLimit: basicExtra('0.00', '43.50'),
        usage: { used: { products: 15, storage: 80 * MB_IN_GB }, noDaily: true },
      },
    },
  );
  await expect(
    main(page).getByText('বেসিকে বাড়তি 30 MB: প্রতি মাসে 1,500 ক্রেডিট। ফাইল মুছলে কমবে।'),
  ).toBeVisible();
  await expect(main(page).getByRole('heading', { name: 'বড় ফাইলগুলো' })).toBeVisible();
  await expect(main(page).getByText('21.4 MB')).toBeVisible();
  await expect(main(page).getByText('0.4 MB')).toBeVisible();
  // Each row names what it shows on: the product and which of its photos, or the logo (the sketch's `oq-files`).
  await expect(main(page).getByText('কটন পাঞ্জাবি · ভিডিও')).toBeVisible();
  await expect(main(page).getByText('চিকনকারি কুর্তি · ছবি 1')).toBeVisible();
  await expect(main(page).getByText('পোলো শার্ট · ছবি 3')).toBeVisible();
  await expect(main(page).getByText('শপের লোগো')).toBeVisible();
  await expectAccessible(page);
  await main(page).getByRole('button', { name: 'মুছুন' }).first().click();
  await page
    .getByRole('dialog', { name: 'ফাইলটি মুছবেন?' })
    .getByRole('button', { name: 'মুছুন' })
    .click();
  await expect(main(page).getByText('21.4 MB')).toHaveCount(0);
  expect(log.calls.some((call) => call.method === 'DELETE' && call.path === '/media/f-1')).toBe(
    true,
  );
});

test("the credits page lists what passing a plan's limits costs, and the unlocks in its history", async ({
  page,
}) => {
  await mockApi(page, {
    language: 'bn',
    overQuota: basicMonth(),
    money: {
      balance: '117.95',
      ledger: [
        {
          id: 1,
          type: 'quota_unlock',
          amount: '-10.00',
          units: null,
          rateUsed: null,
          reference: { orderId: 'o-7', orderNumber: '261130-0007', rate: '10.00' },
          balanceAfter: '119.00',
          createdAt: new Date().toISOString(),
        },
      ],
      usage: {
        used: { products: 8, storage: 20 * MB_IN_GB },
        limits: { products: 10, storage: 50 * MB_IN_GB },
        noDaily: true,
      },
    },
  });
  await page.goto(`/${SLUG}/balance`);
  for (const line of [
    'অর্ডার আনলক (মাসে 5টার পরে)',
    'বাড়তি প্রোডাক্ট (10টার পরে)',
    'বাড়তি স্টোরেজ, প্রতি MB (50 MB-র পরে)',
    'বাড়তি স্টাফ সিট',
  ]) {
    await expect(main(page).getByText(line, { exact: true })).toBeVisible();
  }
  await expect(main(page).getByText(/অর্ডার ফি|লিসেনার|%/)).toHaveCount(0);
  await expect(main(page).getByText('অর্ডার আনলক · #261130-0007')).toBeVisible();
});
