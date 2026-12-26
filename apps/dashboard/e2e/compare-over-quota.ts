import type { Page } from '@playwright/test';
import { BASIC, TERMS } from './support/catalogue';
import type { Language, ShopState } from './support/mock-api';
import { meghOrders } from './support/orders';
import { basicMonth, drawnFiles, lockedDay, type OverQuotaFixture } from './support/over-quota';
import { HIJAB_NAME, hijabShop, newProductShop } from './support/product-form';
import { drawnProducts, type ProductsFixture } from './support/products';
import { drawnTeam } from './support/team';

// OVER-QUOTA-ORDERS-DESIGN (approved by the owner 2026-12-22): each pair a screen of the sketch's "Orders past the
// plan's quota" group (`oq-*`) and the Basic screens it changed (`pp99-*`) beside the dashboard showing the same, each
// reached as a seller reaches it. compare.spec.ts takes these.

export interface OverQuotaPair {
  name: string;
  screen: string;
  device: 'phone' | 'desktop';
  language: Language;
  path: string;
  state?: ShopState;
  then?: (page: Page) => Promise<void>;
  /** What to do in the prototype before its picture. */
  draw?: (page: Page) => Promise<void>;
  scrollText?: RegExp;
  scrollTo?: RegExp;
}

const main = (page: Page) => page.getByRole('main');
const sheet = (page: Page) => page.getByRole('dialog');
const MB_IN_GB = 1 / 1024;

/** A Basic shop past its 5 orders this month: 7 received, the 6th and 7th locked, 4,350 credits (`oq-orders`). */
function lockedShop(over: Partial<OverQuotaFixture> = {}, more: ShopState = {}): ShopState {
  const quota = basicMonth(over);
  return {
    orders: { ...lockedDay(meghOrders()), monthSales: '4850.00' },
    overQuota: quota,
    ...more,
    money: { balance: quota.credits, ...more.money },
  };
}

/** Kamal, staff who reads and handles the orders but may not spend the credits (`oq-staff`). */
const STAFF: ShopState = {
  isOwner: false,
  signIn: 'staff',
  permissions: ['orders:read', 'orders:manage', 'customers:read', 'products:read'],
};

/**
 * Basic's 2,750 credits a month past it -- 5 products and 30 MB -- the whole taka a payment adds when short, and the
 * top-up credits the fee is counted against (decision 23).
 */
function basicExtra(
  payTaka: string,
  credits: string,
  months = 1,
  products = 5,
): Record<string, unknown> {
  const lines = [
    ...(products > 0
      ? [{ key: 'products', extra: products, amount: (products * 2.5 * months).toFixed(2) }]
      : []),
    { key: 'storage_mb', extra: 30, amount: (15 * months).toFixed(2) },
  ];
  const total = lines.reduce((sum, line) => sum + Number(line.amount), 0);
  return { [BASIC]: { months, lines, total: total.toFixed(2), payTaka, credits } };
}

/** What the shop holds: 15 products (10 once 5 are deleted), 80 MB, one seat. */
function held(products: number, mb: number): ShopState['money'] {
  return {
    usage: {
      used: { products, storage: mb * MB_IN_GB, seats: 1 },
      noDaily: true,
    },
  };
}

const click =
  (name: string | RegExp) =>
  async (page: Page): Promise<void> => {
    await page.getByRole('button', { name }).first().click();
  };

const steps =
  (...each: ((page: Page) => Promise<void>)[]) =>
  async (page: Page): Promise<void> => {
    for (const step of each) await step(page);
  };

/** The new product as the sketch types it, with its photos, then Save. */
async function saveNew(page: Page): Promise<void> {
  await main(page).getByLabel('নাম', { exact: true }).fill(HIJAB_NAME[0]);
  await main(page).getByLabel('দাম', { exact: true }).fill('850');
  await main(page)
    .locator('input[type=file][accept^="image"]')
    .first()
    .setInputFiles(
      ['photo-1.png', 'photo-2.png', 'photo-3.png'].map((name) => ({
        name,
        mimeType: 'image/png',
        buffer: Buffer.alloc(2048, 1),
      })),
    );
  await main(page).getByRole('button', { name: 'ছবি 3', exact: true }).waitFor();
  await main(page)
    .getByRole('button', { name: /^সেভ করুন$/ })
    .last()
    .click();
  await sheet(page).first().waitFor();
}

/** The Basic screens are drawn but not listed in the prototype's screen picker: listed here, so it can be picked. */
const listed =
  (screen: string) =>
  async (page: Page): Promise<void> => {
    await page.evaluate((value) => {
      const picker = document.getElementById('selScreen') as HTMLSelectElement;
      picker.add(new Option(value, value));
    }, screen);
  };

/** A new photo on the hijab set, then Save: its MB are past the storage (`oq-p-edit`). */
async function savePhoto(page: Page): Promise<void> {
  await main(page)
    .locator('input[type=file][accept^="image"]')
    .first()
    .setInputFiles({ name: 'new.png', mimeType: 'image/png', buffer: Buffer.alloc(2048, 1) });
  await main(page)
    .getByRole('button', { name: /^সেভ করুন$/ })
    .click();
  await page.getByRole('dialog', { name: /^স্টোরেজ ফুল/ }).waitFor();
}

/** A category's picture chosen: 2 MB past the storage (`oq-s-upload`). */
async function categoryPicture(page: Page): Promise<void> {
  await main(page)
    .getByRole('button', { name: /^টি-শার্ট \d/ })
    .click();
  await sheet(page)
    .locator('input[type=file]')
    .first()
    .setInputFiles({ name: 'tees.jpg', mimeType: 'image/jpeg', buffer: Buffer.alloc(2048, 1) });
  // A paid plan's sheet ("স্টোরেজ ফুল (50 MB)") or a trial's ("ট্রায়ালের স্টোরেজ ফুল (500 MB)।").
  await page.getByRole('dialog', { name: /স্টোরেজ ফুল/ }).waitFor();
}

/** Add staff typed as the sketch's Team has it, then its Save: a seat past the plan's (`oq-st-add`). */
async function addStaff(page: Page): Promise<void> {
  await main(page).getByRole('button', { name: 'স্টাফ যোগ' }).click();
  const form = sheet(page);
  await form.getByLabel('ফোন নম্বর').fill('01611222333');
  await form.getByLabel('নাম (অপশনাল)').fill('কামাল');
  await form.getByRole('button', { name: 'স্টাফ যোগ', exact: true }).click();
  // A paid plan's sheet ("আপনার প্ল্যানের সব সিট ফুল।") or a trial's ("ট্রায়ালের সব সিট ফুল।").
  await page.getByRole('dialog', { name: /সব সিট ফুল।$/ }).waitFor();
}

/** The drawn shop's products made up to Basic's 10, all of them: the plan's products are full (`oq-p-staff`). */
function tenProducts(): ProductsFixture {
  const shop = drawnProducts();
  const first = shop.products[0];
  for (let made = shop.products.length; first && made < 10; made += 1) {
    shop.products.push({
      ...first,
      id: `p-more-${String(made)}`,
      name: [`${first.name[0]} ${String(made)}`, `${first.name[1]} ${String(made)}`],
      slug: `more-${String(made)}`,
      archived: false,
    });
  }
  return { ...shop, limit: 10 };
}

export function overQuotaPairs(): OverQuotaPair[] {
  const pair = (
    screen: string,
    path: string,
    state: ShopState,
    more: Partial<OverQuotaPair> = {},
    device: OverQuotaPair['device'] = 'phone',
  ): OverQuotaPair => ({
    name: screen,
    screen,
    device,
    language: 'bn',
    path,
    state,
    ...more,
  });
  const both = (
    screen: string,
    path: string,
    state: ShopState,
    more: Partial<OverQuotaPair> = {},
  ): OverQuotaPair[] => [
    pair(screen, path, state, more),
    pair(screen, path, state, more, 'desktop'),
  ];
  const unlockButton = click('1,000 ক্রেডিট দিয়ে অর্ডার আনলক করুন');
  const unlocked = steps(unlockButton, async (page) => {
    await page
      .getByRole('dialog', { name: 'অর্ডারটি আনলক করবেন?' })
      .getByRole('button', { name: '1,000 ক্রেডিট দিয়ে অর্ডার আনলক করুন' })
      .click();
    await page.getByText('অর্ডার আনলক হয়েছে · 1,000 ক্রেডিট কাটা হয়েছে').waitFor();
  });
  const usage = (autoUnlock: boolean): ShopState =>
    lockedShop(
      { autoUnlock },
      {
        money: {
          usage: {
            used: { orders_monthly: 7, products: 10, storage: 50 * MB_IN_GB, seats: 1 },
            limits: { orders_monthly: 5, products: 10, storage: 50 * MB_IN_GB, seats: 2 },
            noDaily: true,
            suggest: 'starter',
          },
        },
      },
    );
  // The full storage card in the banner's place, the month's orders not past it (`oq-storage`).
  const storageFull: ShopState = {
    overQuota: basicMonth({ received: 3 }),
    money: {
      balance: '43.50',
      usage: {
        used: { products: 70, storage: 50 * MB_IN_GB },
        limits: { storage: 50 * MB_IN_GB },
        noDaily: true,
      },
    },
  };
  const product = (credits: string, over: Partial<OverQuotaFixture['product']> = {}) =>
    ({
      ...newProductShop('bn'),
      overQuota: basicMonth({
        credits,
        product: {
          products: 10,
          product: 250,
          storageMb: 3,
          storage: 150,
          limitMb: 50,
          ...over,
        },
      }),
      money: { balance: credits },
    }) satisfies ShopState;
  const upload = (credits: string): ShopState => ({
    overQuota: basicMonth({ credits, upload: { limitMb: 50, mb: 2 } }),
    money: { balance: credits },
  });
  // A trial shop past its 25 products, its 500 MB or its seats (`oq-p-trial`, `oq-s-trial`, `oq-st-trial`).
  const trialShop = (past: { products?: number; upload?: boolean; team?: boolean }): ShopState => ({
    ...(past.products ? newProductShop('bn') : {}),
    ...(past.team ? { team: drawnTeam('bn') } : {}),
    state: 'trial',
    overQuota: basicMonth({
      trial: true,
      credits: '0.00',
      received: 3,
      ...(past.products
        ? {
            product: {
              products: past.products,
              product: 250,
              storageMb: 0,
              storage: 0,
              limitMb: 500,
            },
          }
        : {}),
      ...(past.upload ? { upload: { limitMb: 500, mb: 2 } } : {}),
    }),
    money: { balance: '0.00' },
  });
  const seats = (credits: string): ShopState => ({
    team: drawnTeam('bn'),
    overQuota: basicMonth({ credits }),
    money: { balance: credits },
  });
  // Starter, a smaller plan picked: Basic leaves 5 products and 30 MB extra (`oq-down`).
  const down = (balance: string, payTaka: string, products = 15): ShopState => ({
    overQuota: basicMonth({ credits: balance, received: 3 }),
    money: {
      balance,
      basic: true,
      overLimit: basicExtra(payTaka, balance, 1, products - 10),
      ...held(products, 80),
    },
  });
  // A Basic shop renewing past its limits (`oq-renew`).
  const renew = (balance: string, payTaka: string, months = 1): ShopState => ({
    overQuota: basicMonth({ credits: balance, received: 3 }),
    money: {
      balance,
      basic: true,
      plan: BASIC,
      term: TERMS.find(([, each]) => each === months)?.[0],
      overLimit: basicExtra(payTaka, balance, months),
      ...held(15, 80),
    },
    periodEndDays: 3,
  });
  const renewButton = (amount: number) => click(`৳${String(amount)} দিয়ে রিনিউ করুন`);
  return [
    // §3: the orders past the month's quota.
    ...both('oq-orders', '/orders', lockedShop()),
    ...both('oq-order', '/orders/o-47', lockedShop()),
    ...both('oq-unlock', '/orders/o-47', lockedShop(), { then: unlockButton }),
    ...both('oq-unlocked', '/orders/o-47', lockedShop(), { then: unlocked }),
    ...both('oq-low', '/orders/o-47', lockedShop({ credits: '4.00' })),
    ...both('oq-staff', '/orders/o-47', lockedShop({ canPay: false }, STAFF)),
    ...both(
      'oq-trial',
      '/orders',
      lockedShop({ trial: true, credits: '0.00' }, { state: 'trial' }),
    ),
    ...both('oq-home', '', lockedShop()),
    ...both('oq-unlock-all', '', lockedShop(), {
      then: click('2,000 ক্রেডিট দিয়ে সব অর্ডার আনলক করুন'),
    }),
    ...both('oq-usage', '/usage', usage(false)),
    ...both('oq-auto', '/usage', usage(true)),
    // §3b: a product past the plan's products, and its photos past the storage.
    pair('oq-p-quick', '/products/new', product('43.50', { storageMb: 0, storage: 0 }), {
      then: saveNew,
    }),
    pair('oq-p-both', '/products/new', product('43.50'), { then: saveNew }),
    pair('oq-p-form', '/products/new', product('43.50'), { then: saveNew }),
    pair('oq-p-form', '/products/new', product('43.50'), { then: saveNew }, 'desktop'),
    pair(
      'oq-p-edit',
      '/products/p-hijab/edit',
      {
        ...hijabShop(true, 'bn'),
        overQuota: basicMonth({
          product: { products: null, product: 0, storageMb: 3, storage: 150, limitMb: 50 },
        }),
        money: { balance: '43.50' },
      },
      { then: savePhoto },
    ),
    pair('oq-p-low', '/products/new', product('1.00'), { then: saveNew }),
    pair(
      'oq-p-staff',
      '/products/new',
      {
        ...product('43.50'),
        isOwner: false,
        signIn: 'staff',
        permissions: ['products:read', 'products:manage'],
        overQuota: basicMonth({
          canPay: false,
          product: { products: 10, product: 250, storageMb: 0, storage: 0, limitMb: 50 },
        }),
        products: tenProducts(),
      },
      { then: saveNew },
    ),
    pair('oq-p-added', '/products/new', product('43.50', { storageMb: 0, storage: 0 }), {
      then: steps(saveNew, async (page) => {
        await page
          .getByRole('dialog', { name: /^আপনার প্ল্যানের/ })
          .getByRole('button', { name: '250 ক্রেডিট দিয়ে প্রোডাক্ট যোগ করুন' })
          .click();
        await page.getByRole('dialog', { name: /^প্রোডাক্ট সেভ হয়েছে/ }).waitFor();
      }),
    }),
    // The owner, 2026-12-25 (§3a): a trial past its products takes a plan, no credits.
    ...both('oq-p-trial', '/products/new', trialShop({ products: 25 }), { then: saveNew }),
    // §3c: storage past the plan outside a product, and its card on Usage.
    ...both('oq-s-upload', '/categories', upload('43.50'), { then: categoryPicture }),
    pair('oq-s-low', '/categories', upload('0.60'), { then: categoryPicture }),
    ...both('oq-s-trial', '/categories', trialShop({ upload: true }), { then: categoryPicture }),
    ...both('oq-storage', '/usage', storageFull),
    // Decision 22: a staff member past the plan's seats.
    ...both('oq-st-add', '/team', seats('63.50'), { then: addStaff }),
    ...both('oq-st-low', '/team', seats('43.50'), { then: addStaff }),
    ...both('oq-st-trial', '/team', trialShop({ team: true }), { then: addStaff }),
    // §3d: a move to a smaller plan, and the biggest files.
    ...both('oq-down', '/plan', down('43.50', '0.00'), { scrollTo: /^মেয়াদ শেষে বেসিকে যান$/ }),
    ...both('oq-down-pay', '/plan', down('12.40', '28.00'), {
      scrollTo: /^মেয়াদ শেষে বেসিকে যান$/,
    }),
    ...both('oq-down-half', '/plan', down('43.50', '0.00', 10), {
      scrollTo: /^মেয়াদ শেষে বেসিকে যান$/,
    }),
    ...both(
      'oq-down-ok',
      '/plan',
      {
        overQuota: basicMonth({ received: 3 }),
        money: { balance: '43.50', basic: true, ...held(10, 48) },
      },
      { scrollTo: /^মেয়াদ শেষে বেসিকে যান$/ },
    ),
    ...both('oq-files', `/usage/files?plan=${BASIC}`, {
      ...down('43.50', '0.00'),
      overQuota: { ...basicMonth({ received: 3 }), files: drawnFiles() },
    }),
    // §3e: a renewal past the limits, and the first plan after a trial.
    ...both('oq-renew', '/plan', renew('43.50', '0.00'), { then: renewButton(149) }),
    ...both('oq-renew-pay', '/plan', renew('12.40', '28.00'), { then: renewButton(177) }),
    ...both('oq-renew-3m', '/plan', renew('43.50', '83.00', 3), { then: renewButton(503) }),
    ...both(
      'oq-trial-pay',
      '/plan',
      {
        state: 'trial',
        overQuota: basicMonth({ trial: true, credits: '0.00', received: 3 }),
        money: {
          balance: '0.00',
          basic: true,
          overLimit: basicExtra('28.00', '0.00'),
          ...held(15, 80),
        },
      },
      { then: click('বেসিক নিন') },
    ),
    // The Basic screens decision 16 changed: the plan cards say only what a plan includes; the credits page's rates and
    // its history of unlocks.
    ...both(
      'pp99-plan-trial',
      '/plan',
      { state: 'trial', money: { balance: '0.00', basic: true } },
      { draw: listed('pp99-plan-trial'), scrollTo: /^বেসিক$/ },
    ),
    // The Basic sheet and the upgrade sheet: their notes lost the fee words (the built sheets never carried them).
    ...both(
      'pp99-pay',
      '/plan',
      { state: 'trial', money: { balance: '0.00', basic: true } },
      { draw: listed('pp99-pay'), then: click('বেসিক নিন') },
    ),
    ...both(
      'pp99-upgrade',
      '/plan',
      { money: { balance: '117.95', basic: true, plan: BASIC } },
      { draw: listed('pp99-upgrade'), then: click(/^আপগ্রেড/) },
    ),
    ...both(
      'pp99-credit',
      '/balance',
      {
        overQuota: basicMonth({ credits: '117.95', received: 3 }),
        money: {
          balance: '117.95',
          basic: true,
          plan: BASIC,
          ledger: creditRows(),
          usage: {
            used: { products: 8, storage: 20 * MB_IN_GB },
            limits: { products: 10, storage: 50 * MB_IN_GB },
            noDaily: true,
          },
        },
      },
      { draw: listed('pp99-credit') },
    ),
    // The history's unlocks of November's locked orders, in the middle of both pictures.
    ...both(
      'pp99-credit-history',
      '/balance',
      {
        overQuota: basicMonth({ credits: '117.95', received: 3 }),
        money: { balance: '117.95', basic: true, plan: BASIC, ledger: creditRows() },
      },
      { draw: listed('pp99-credit'), scrollTo: /অর্ডার আনলক · #261130-0006/ },
    ).map((each) => ({ ...each, screen: 'pp99-credit' })),
  ];
}

/** The sketch's `pp99-credit` history: an SMS, a read, November's three unlocks, the plan's credits and a top-up. */
function creditRows(): unknown[] {
  const at = (days: number, hour: number) =>
    new Date(Date.now() - days * 24 * 60 * 60 * 1000 - hour * 60 * 60 * 1000).toISOString();
  const row = (
    id: number,
    type: string,
    amount: string,
    balanceAfter: string,
    createdAt: string,
    reference: unknown = null,
    units: string | null = null,
  ) => ({ id, type, amount, units, rateUsed: null, reference, balanceAfter, createdAt });
  const unlock = (id: number, number: string, after: string, days: number) =>
    row(id, 'quota_unlock', '-10.00', after, at(days, 1), {
      orderId: `o-${number}`,
      orderNumber: number,
      rate: '10.00',
    });
  return [
    row(7, 'sms', '-0.55', '117.95', at(0, 1), null, '1'),
    row(6, 'extraction', '-0.50', '118.50', at(0, 2), null, '1'),
    unlock(5, '261130-0007', '119.00', 1),
    unlock(4, '261130-0006', '129.00', 1),
    unlock(3, '261128-0004', '139.00', 11),
    row(2, 'top_up', '50.00', '150.00', at(18, 2), { planPaymentId: 'pay_basic' }),
    row(1, 'top_up', '100.00', '100.00', at(26, 2), { planPaymentId: 'pay_9f2kq7' }),
  ];
}
