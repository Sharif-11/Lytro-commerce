import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, type Locator, type Page } from '@playwright/test';
import { GROWTH, PRO, STARTER } from './support/catalogue';
import {
  AWAITING_RENEWAL,
  CHECKING_TOP_UP,
  drawnPayments,
  EXPIRED_RENEWAL,
  PAID_RENEWAL,
  payment,
  rejectedRenewal,
  type PaymentFixture,
} from './support/payments';
import { drawnActivity } from './support/activity';
import { chatMessage, drawnChat } from './support/chat';
import { drawnTutorials } from './support/tutorials';
import {
  BILLING_STAFF,
  inFacebookOnAndroid,
  offerInstall,
  onAndroid,
  onAnIphone,
} from './support/menu';
import { drawnIdentities } from './support/account';
import { startComboKind, toFullFormIn } from './support/quick-add';
import { drawnShopPayments, type ShopPaymentsFixture } from './support/shop-payments';
import { emptyMeta } from './support/meta';
import { drawnExports, drawnSettings } from './support/settings';
import { brandImage, drawnBrand, type BrandFixture } from './support/brand';
import {
  BrandCorners,
  BrandFont,
  BrandSpacing,
  ChatSenderKind,
  ChatSystemKind,
} from '@lytronix/validators';
import { sketchedAttributes } from './support/attributes';
import { drawnProducts, manyProducts, type ProductsFixture } from './support/products';
import {
  creamShop,
  expiringShop,
  galaxyShop,
  phoneShop,
  SAMPLE_IMEIS,
  stockShop,
  withShortAndCombos,
} from './support/stock';
import { drawnLibrary } from './support/variants';
import { drawnPurchases, drawnSuppliers, otherStates } from './support/purchases';
import { drawnDelivery, type DeliveryFixture } from './support/delivery';
import { drawnDomain, type DomainFixture } from './support/domain';
import { drawnTax } from './support/tax';
import {
  automatedMethods,
  drawnMethods,
  nothingSetUp,
  testAccountMethods,
  unreadableMethods,
  type PaymentMethodsFixture,
} from './support/payment-methods';
import { withEidCombo } from './support/combos';
import { drawnPasswords, drawnTeam } from './support/team';
import { indigoBrand, maroonBrand } from './support/themed';
import {
  DAY_ONE,
  envelope,
  mockApi,
  SLUG,
  type Language,
  type ShopState,
} from './support/mock-api';
import { mockOnboarding, TWELVE_MONTHS, typeCode, type Journey } from './support/onboarding-api';
import type { AddonsFixture, UsageFixture } from './support/usage';
import { meghOrders, type OrderFixture, type OrdersFixture } from './support/orders';
import { drawnCouriers, type CouriersFixture, type ParcelFixture } from './support/couriers';
import { P88_CAT_PAIRS } from './compare-p88-cat';
import { p40Pairs } from './compare-p40-designs';
import { createdShopPairs } from './compare-created-shops';
import { pdSharePairs } from './compare-pd-share';
import { incompletePairs } from './compare-incomplete-orders';
import { facebookConnectPairs } from './compare-facebook-connect';
import { facebookImportPairs } from './compare-facebook-import';
import { p88HelpPairs } from './compare-p88-help';
import { P88_MONEY } from './compare-p88-money';
import { trustFirstPairs } from './compare-trust-first';
import { productFormPairs } from './compare-product-form';
import { quantityRulePairs } from './compare-quantity-rule';
import { overQuotaPairs } from './compare-over-quota';
import { shopLinkPairs } from './compare-shop-link';
import { DRAWN_BELL } from './support/phase7';

// TENANT-DASHBOARD-DESIGN §11: each built screen beside the prototype's drawing of it, at the prototype's own frame
// sizes, saved to test-results/compare for the pull request and CI's artifacts. No pixel baseline is committed: a
// font renders a little differently on Windows and Linux, so the pictures are for a person to compare.
const PROTOTYPE = pathToFileURL(
  resolve(import.meta.dirname, '../../../docs/brand/lytro-dashboard.html'),
).href;
// The sketch's own photos, served where a mocked screen shows one (the live chat's photo).
const SAMPLE_PHOTOS = resolve(import.meta.dirname, '../../../docs/brand/sample-photos');

type Device = 'phone' | 'tablet' | 'desktop';

// The area the prototype's frame gives its shell: the frame less its border, and the phone's status bar or the
// desktop's address bar (the tablet frame has neither).
const AREA: Record<Device, { width: number; height: number }> = {
  phone: { width: 374, height: 784 },
  tablet: { width: 804, height: 984 },
  desktop: { width: 1280, height: 778 },
};

interface Pair {
  name: string;
  screen: string;
  device: Device;
  language: Language;
  path: string;
  /** What to do in the app once the page shows, before the picture (opening the + menu). */
  then?: (page: Page) => Promise<void>;
  /** What to set in the app before it loads (an iPhone's browser). */
  before?: (page: Page) => Promise<void>;
  /** A step outside a shop: the journey to mock, and `path` is the whole path. */
  journey?: Journey;
  /** What the guest brought from the website (the sign-up intent the sign-in page keeps). */
  intent?: { shop?: string; planId?: string; termId?: string };
  /** What to do in the prototype before its picture. */
  draw?: (page: Page) => Promise<void>;
  /** The prototype's shop state and the mocked shop drawn the same (a day-one shop); the working shop if left out. */
  shop?: { drawn: string; state: ShopState };
  /** The mocked shop where the prototype draws the state on its own screen (a locked shop's Renew page). */
  state?: ShopState;
  /** A heading both pictures are scrolled to, for a card below the first screen (the options and variants). */
  scroll?: RegExp;
  /** Text whose card both pictures are scrolled to, where the card has no heading (a payment method's). */
  scrollText?: RegExp;
  /** Text both pictures are scrolled to itself, put in the middle: one line of a long card (the form's rule). */
  scrollTo?: RegExp;
}

const NEW_SHOP = { drawn: 'new', state: DAY_ONE };

/** Part 29's day with one order's items made serial-numbered smart watches (INV-14), held or sent. */
function serialDay(id: string, status: 'pending' | 'confirmed' | 'delivered'): OrdersFixture {
  const day = meghOrders();
  const imeis = ['356938035643809', '356938035643817', '356938035643825'];
  const one = day.orders.find((each) => each.id === id);
  if (one) {
    one.status = status;
    one.items = [
      {
        name: ['স্মার্ট ওয়াচ', 'Smart watch'],
        quantity: 2,
        unitPrice: 1890,
        serials:
          status === 'delivered'
            ? { inStock: [], sent: imeis.slice(0, 2) }
            : { inStock: imeis, sent: [] },
      },
    ];
  }
  return day;
}

/** Part 29's day with the delivered order holding the drawn T-shirts and Eid combo. */
function comboDay(): OrdersFixture {
  const day = meghOrders();
  const delivered = day.orders.find((each) => each.id === 'o-38');
  const drawn = day.orders.find((each) => each.id === 'o-47');
  if (delivered && drawn) delivered.items = drawn.items;
  return day;
}

/** Part 29's day with Nusrat's order booked with Steadfast, as the label sketch draws it (§7.47): the courier's
    consignment ID, and 0.8 kg sent with the booking. */
function bookedLabelDay(): OrdersFixture {
  const day = meghOrders();
  const drawn = day.orders.find((each) => each.id === 'o-47');
  if (drawn) {
    drawn.status = 'shipped';
    drawn.parcel = {
      courierKey: 'steadfast',
      cod: 3470,
      consignmentId: '184562307',
      weightKg: 0.8,
    };
  }
  return day;
}

/** Opens the order's more menu, as a seller does, then one of its rows if named. */
function orderMenu(row?: string): (page: Page) => Promise<void> {
  return async (page) => {
    await page.getByRole('button', { name: /^অর্ডার #|^Order #/ }).click();
    if (row) await page.getByRole('dialog').getByRole('button', { name: row }).click();
  };
}

/**
 * Orders (§7.31, Slice 4.8a, Part 29): the list with its tabs and More, the dates, none yet; the order in each state the
 * day's orders draw it, its call, Call later, cancel, more menu, delete and the two dialogs, each opened as a seller
 * opens them. The mocked day is Part 29's, so the open order is Nusrat Jahan's.
 */
const ORDERS: Pair[] = [
  { name: 'orders', screen: 'orders', device: 'phone', language: 'bn', path: '/orders' },
  { name: 'orders', screen: 'orders', device: 'tablet', language: 'bn', path: '/orders' },
  { name: 'orders', screen: 'orders', device: 'desktop', language: 'en', path: '/orders' },
  {
    name: 'orders-confirmed',
    screen: 'o29-confirmed',
    device: 'desktop',
    language: 'en',
    path: '/orders?tab=confirmed',
  },
  {
    name: 'orders-more',
    screen: 'o29-more',
    device: 'phone',
    language: 'bn',
    path: '/orders',
    then: async (page) => {
      await page.getByRole('button', { name: /আরও/ }).click();
    },
  },
  {
    name: 'orders-dates',
    screen: 'o29-dates',
    device: 'phone',
    language: 'bn',
    path: '/orders',
    then: async (page) => {
      await page.getByRole('button', { name: 'তারিখ' }).click();
    },
  },
  {
    name: 'orders-empty',
    screen: 'o29-empty',
    device: 'phone',
    language: 'bn',
    path: '/orders',
    state: { orders: { orders: [] } },
  },
  { name: 'order', screen: 'order', device: 'phone', language: 'bn', path: '/orders/o-47' },
  { name: 'order', screen: 'order', device: 'desktop', language: 'en', path: '/orders/o-47' },
  {
    name: 'order-call',
    screen: 'o29-call',
    device: 'phone',
    language: 'bn',
    path: '/orders/o-47',
    then: async (page) => {
      await page.getByRole('main').getByRole('link', { name: 'কল', exact: true }).click();
    },
  },
  {
    name: 'order-call-later',
    screen: 'o29-call-later',
    device: 'phone',
    language: 'bn',
    path: '/orders/o-47',
    then: orderMenu('হোল্ডে রাখুন'),
  },
  { name: 'order-hold', screen: 'o29-hold', device: 'phone', language: 'bn', path: '/orders/o-43' },
  {
    name: 'order-cancel',
    screen: 'o29-cancel',
    device: 'phone',
    language: 'bn',
    path: '/orders/o-47',
    then: orderMenu('অর্ডার ক্যানসেল'),
  },
  {
    name: 'order-cancelled',
    screen: 'o29-cancelled',
    device: 'phone',
    language: 'bn',
    path: '/orders/o-31',
  },
  {
    name: 'order-menu',
    screen: 'o29-menu',
    device: 'phone',
    language: 'bn',
    path: '/orders/o-47',
    then: orderMenu(),
  },
  {
    name: 'order-delete',
    screen: 'o29-delete',
    device: 'phone',
    language: 'bn',
    path: '/orders/o-47',
    then: orderMenu('অর্ডার ডিলিট'),
  },
  {
    name: 'order-shipped',
    screen: 'o29-shipped',
    device: 'phone',
    language: 'bn',
    path: '/orders/o-39',
  },
  {
    name: 'order-deliver',
    screen: 'o29-deliver',
    device: 'phone',
    language: 'bn',
    path: '/orders/o-39',
    then: async (page) => {
      await page.getByRole('button', { name: 'ডেলিভারড', exact: true }).click();
    },
  },
  {
    name: 'order-delivered',
    screen: 'o29-delivered',
    device: 'phone',
    language: 'bn',
    path: '/orders/o-38',
  },
  {
    name: 'order-ship',
    screen: 'o29-ship',
    device: 'phone',
    language: 'bn',
    path: '/orders/o-44',
    then: async (page) => {
      await page.getByRole('button', { name: 'শিপড মার্ক করুন' }).click();
    },
  },
  {
    name: 'order-ship-serial',
    screen: 'o29-ship-serial',
    device: 'phone',
    language: 'bn',
    path: '/orders/o-44',
    state: { orders: serialDay('o-44', 'confirmed') },
    then: async (page) => {
      await page.getByRole('button', { name: 'শিপড মার্ক করুন' }).click();
    },
  },
  {
    name: 'order-ship-entry',
    screen: 'o29-ship-entry',
    device: 'phone',
    language: 'bn',
    path: '/orders/o-44',
    state: { orders: serialDay('o-44', 'confirmed') },
    then: async (page) => {
      await page.getByRole('button', { name: 'শিপড মার্ক করুন' }).click();
      const ship = page.getByRole('dialog');
      await ship.getByLabel('কুরিয়ার').fill('Pathao');
      await ship.getByLabel('ট্র্যাকিং কোড').fill('PTH-88213');
    },
  },
  {
    name: 'order-ship-entry-flag',
    screen: 'o29-ship-entry-flag',
    device: 'phone',
    language: 'bn',
    path: '/orders/o-44',
    state: { orders: serialDay('o-44', 'confirmed') },
    then: async (page) => {
      await page.getByRole('button', { name: 'শিপড মার্ক করুন' }).click();
      const ship = page.getByRole('dialog');
      await ship.getByLabel('কুরিয়ার').fill('Pathao');
      await ship.getByLabel('ট্র্যাকিং কোড').fill('PTH-88213');
      await ship.getByRole('button', { name: '356938035643809' }).click();
      const entry = ship.getByLabel('স্ক্যান, পেস্ট বা টাইপ করুন');
      await entry.fill('356938035643833');
      await entry.press('Enter');
    },
  },
  {
    name: 'order-ship-balance',
    screen: 'o29-ship-balance',
    device: 'phone',
    language: 'bn',
    path: '/orders/o-47',
    state: {
      orders: (() => {
        const short = meghOrders();
        const one = short.orders.find((each) => each.id === 'o-47');
        if (one) {
          one.status = 'confirmed';
          one.balanceShort = true;
        }
        return short;
      })(),
    },
    then: async (page) => {
      await page.getByRole('button', { name: 'শিপড মার্ক করুন' }).click();
      const ship = page.getByRole('dialog');
      await ship.getByLabel('কুরিয়ার').fill('Steadfast');
      await ship.getByLabel('ট্র্যাকিং কোড').fill('SF-2610-4471');
      await ship.getByRole('button', { name: 'শিপড মার্ক করুন' }).click();
    },
  },
  {
    name: 'orders-source',
    screen: 'o29-source',
    device: 'phone',
    language: 'bn',
    path: '/orders?source=landing_page',
  },
  {
    name: 'order-return',
    screen: 'o29-return',
    device: 'phone',
    language: 'bn',
    path: '/orders/o-38',
    state: { orders: comboDay() },
    then: async (page) => {
      await page.getByRole('button', { name: 'আইটেম রিটার্ন' }).click();
    },
  },
  {
    name: 'order-return-serial',
    screen: 'o29-return-serial',
    device: 'phone',
    language: 'bn',
    path: '/orders/o-38',
    state: { orders: serialDay('o-38', 'delivered') },
    then: async (page) => {
      await page.getByRole('button', { name: 'আইটেম রিটার্ন' }).click();
    },
  },
  {
    name: 'order-pay',
    screen: 'o29-pay',
    device: 'phone',
    language: 'bn',
    path: '/orders/o-44',
    then: async (page) => {
      await page.getByRole('button', { name: 'পেমেন্ট রেকর্ড করুন' }).click();
    },
  },
  {
    name: 'order-print',
    screen: 'o29-print',
    device: 'phone',
    language: 'bn',
    path: '/orders/o-47',
    state: { orders: bookedLabelDay() },
    then: orderMenu('লেবেল প্রিন্ট'),
  },
  {
    name: 'order-label-23',
    screen: 'o29-label-23',
    device: 'phone',
    language: 'bn',
    path: '/orders/o-47',
    state: { orders: bookedLabelDay() },
    then: async (page) => {
      await orderMenu('লেবেল প্রিন্ট')(page);
      await page.getByRole('dialog').getByRole('radio', { name: '2 × 3 ইঞ্চি' }).click();
    },
  },
  {
    name: 'orders-select',
    screen: 'o29-select',
    device: 'phone',
    language: 'bn',
    path: '/orders?tab=all',
    then: async (page) => {
      await page.getByRole('button', { name: 'সিলেক্ট' }).click();
      for (const number of ['#261031-0047', '#261031-0044', '#261030-0039']) {
        await page.getByRole('checkbox', { name: number }).check();
      }
    },
  },
  {
    name: 'order-handover-serial',
    screen: 'o29-handover-serial',
    device: 'phone',
    language: 'bn',
    path: '/orders/o-45',
    state: { orders: serialDay('o-45', 'pending') },
    then: async (page) => {
      await page.getByRole('button', { name: 'হ্যান্ড ওভার' }).click();
    },
  },
  {
    name: 'order-takeaway',
    screen: 'o29-takeaway',
    device: 'phone',
    language: 'bn',
    path: '/orders/o-45',
  },
  {
    name: 'order-handover',
    screen: 'o29-handover',
    device: 'phone',
    language: 'bn',
    path: '/orders/o-45',
    then: async (page) => {
      await page.getByRole('button', { name: 'হ্যান্ড ওভার' }).click();
    },
  },
];

/** A phone the shop has never had: Part 29's plain `order-new` draws no known-customer banner. */
async function unknownPhones(page: Page): Promise<void> {
  await page.route('**/api/v1/customers?**', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: envelope({ customers: [], page: 1, limit: 20, total: 0, pages: 1 }),
    }),
  );
}

/** Part 29's New order filled as drawn: Nusrat to Mirpur, two T-shirts and the Eid combo with gift wrap. */
function newOrder(
  language: Language,
  options: { known?: boolean; items?: boolean; after?: (page: Page) => Promise<void> } = {},
): (page: Page) => Promise<void> {
  const say = (words: [string, string]) => (language === 'bn' ? words[0] : words[1]);
  return async (page) => {
    const main = page.getByRole('main');
    const sheet = (name: string | RegExp) => page.getByRole('dialog', { name });
    if (!options.known) await unknownPhones(page);
    await main.getByLabel(say(['ফোন নম্বর', 'Phone number'])).fill('1711 234 567');
    if (options.known) {
      await main.getByRole('button', { name: say(['ঠিকানা বসান', 'Use the address']) }).click();
    } else {
      await main
        .getByLabel(say(['নাম', 'Name']), { exact: true })
        .fill(say(['নুসরাত জাহান', 'Nusrat Jahan']));
      const district = say(['জেলা ও থানা', 'District and thana']);
      await main.getByRole('button', { name: new RegExp(district) }).click();
      await sheet(district)
        .getByRole('searchbox')
        .fill(say(['মিরপুর', 'Mirpur']));
      await sheet(district)
        .getByRole('button', { name: say(['মিরপুর · ঢাকা', 'Mirpur · Dhaka']) })
        .click();
      await main
        .getByLabel(say(['ঠিকানা', 'Address']), { exact: true })
        .fill(say(['বাসা 5, রোড 10, মিরপুর 11', 'House 5, Road 10, Mirpur 11']));
    }
    if (options.items !== false) {
      const add = say(['আইটেম যোগ করুন', 'Add an item']);
      const tee = say(['কটন টি-শার্ট', 'Cotton T-shirt']);
      const combo = say(['ঈদ কম্বো', 'Eid combo']);
      await main.getByRole('button', { name: add }).click();
      await sheet(add)
        .getByRole('button', { name: new RegExp(`^${tee}`) })
        .click();
      await sheet(tee)
        .getByRole('button', { name: new RegExp(`^L · ${say(['কালো', 'Black'])}`) })
        .click();
      await main.getByRole('button', { name: `${tee} +` }).click();
      await main.getByRole('button', { name: add }).click();
      await sheet(add)
        .getByRole('button', { name: new RegExp(`^${combo}`) })
        .click();
      await sheet(new RegExp(`^${combo}`))
        .getByRole('button', { name: 'M', exact: true })
        .click();
      await sheet(new RegExp(`^${combo}`))
        .getByRole('button', {
          name: new RegExp(`^${say(['অর্ডারে যোগ করুন', 'Add to the order'])}`),
        })
        .click();
    }
    await page.waitForTimeout(500);
    if (options.after) await options.after(page);
    // Filling scrolled the form; the drawing is of its top.
    await page.evaluate(() => {
      for (const each of document.querySelectorAll('*')) each.scrollTop = 0;
    });
  };
}

/** Add an item opened over the filled form, then what `then` taps in it. */
const adding =
  (then?: (dialog: Locator) => Promise<void>) =>
  async (page: Page): Promise<void> => {
    await page.getByRole('main').getByRole('button', { name: 'আইটেম যোগ করুন' }).click();
    if (then) await then(page.getByRole('dialog'));
  };

/** New order's sheets and states (Slice 4.8a part 3), each beside Part 29's drawing of it. */
const NEW_ORDER: Pair[] = [
  {
    name: 'order-new',
    screen: 'order-new',
    device: 'phone',
    language: 'bn',
    path: '/orders/new',
    then: newOrder('bn'),
  },
  {
    name: 'order-new',
    screen: 'order-new',
    device: 'desktop',
    language: 'en',
    path: '/orders/new',
    then: newOrder('en'),
  },
  {
    name: 'order-new-items',
    screen: 'order-new',
    device: 'phone',
    language: 'bn',
    path: '/orders/new',
    then: newOrder('bn'),
    scroll: /^আইটেম$/,
  },
  {
    name: 'order-new-known',
    screen: 'o29-new-known',
    device: 'phone',
    language: 'bn',
    path: '/orders/new',
    then: newOrder('bn', { known: true }),
  },
  {
    name: 'order-add-item',
    screen: 'o29-add-item',
    device: 'phone',
    language: 'bn',
    path: '/orders/new',
    then: newOrder('bn', { after: adding() }),
  },
  {
    name: 'order-add-variant',
    screen: 'o29-add-variant',
    device: 'phone',
    language: 'bn',
    path: '/orders/new',
    then: newOrder('bn', {
      after: adding(async (dialog) => {
        await dialog.getByRole('button', { name: /^কটন টি-শার্ট/ }).click();
      }),
    }),
  },
  {
    name: 'order-combo-pick',
    screen: 'o29-combo-pick',
    device: 'phone',
    language: 'bn',
    path: '/orders/new',
    then: newOrder('bn', {
      after: adding(async (dialog) => {
        await dialog.getByRole('button', { name: /^ঈদ কম্বো/ }).click();
        await dialog.getByRole('button', { name: 'M', exact: true }).click();
      }),
    }),
  },
  {
    name: 'order-add-ons',
    screen: 'o29-add-ons',
    device: 'phone',
    language: 'bn',
    path: '/orders/new',
    then: newOrder('bn', {
      after: adding(async (dialog) => {
        await dialog.getByRole('searchbox').fill('বার্গার');
        await dialog.getByRole('button', { name: /^বিফ বার্গার/ }).click();
      }),
    }),
  },
  {
    name: 'order-line-price',
    screen: 'o29-line-price',
    device: 'phone',
    language: 'bn',
    path: '/orders/new',
    then: newOrder('bn', {
      after: async (page) => {
        await page.getByRole('main').getByRole('button', { name: 'দাম বদলান' }).first().click();
        await page.getByRole('dialog').getByLabel('প্রতিটার দাম').fill('420');
      },
    }),
  },
  {
    name: 'order-add-asked',
    screen: 'o29-add-asked',
    device: 'phone',
    language: 'bn',
    path: '/orders/new',
    then: newOrder('bn', {
      after: adding(async (dialog) => {
        await dialog.getByRole('searchbox').fill('কেক');
        await dialog.getByRole('button', { name: /^চকলেট কেক/ }).click();
        await dialog.getByLabel('কেকের ওপর লেখা').fill('শুভ জন্মদিন রাফি');
      }),
    }),
  },
  {
    name: 'order-line-details',
    screen: 'o29-line-details',
    device: 'phone',
    language: 'bn',
    path: '/orders/new',
    then: newOrder('bn', {
      after: async (page) => {
        await adding(async (dialog) => {
          await dialog.getByRole('searchbox').fill('কেক');
          await dialog.getByRole('button', { name: /^চকলেট কেক/ }).click();
          await dialog.getByLabel('কেকের ওপর লেখা').fill('শুভ জন্মদিন রাফি');
          await dialog.getByRole('button', { name: /^অর্ডারে যোগ করুন/ }).click();
        })(page);
        await page.getByRole('main').getByRole('button', { name: 'তথ্য বদলান' }).click();
      },
    }),
  },
  {
    name: 'order-new-asked',
    screen: 'o29-new-asked',
    device: 'phone',
    language: 'bn',
    path: '/orders/new',
    scroll: /^আইটেম$/,
    then: newOrder('bn', {
      after: adding(async (dialog) => {
        await dialog.getByRole('searchbox').fill('কেক');
        await dialog.getByRole('button', { name: /^চকলেট কেক/ }).click();
        await dialog.getByLabel('কেকের ওপর লেখা').fill('শুভ জন্মদিন রাফি');
        await dialog.getByRole('button', { name: /^অর্ডারে যোগ করুন/ }).click();
      }),
    }),
  },
  {
    name: 'order-new-counter',
    screen: 'o29-new-counter',
    device: 'phone',
    language: 'bn',
    path: '/orders/new',
    then: newOrder('bn', {
      after: async (page) => {
        await page.getByRole('main').getByRole('radio', { name: 'টেকঅ্যাওয়ে' }).click();
      },
    }),
  },
  {
    name: 'order-new-table',
    screen: 'o29-new-table',
    device: 'phone',
    language: 'bn',
    path: '/orders/new',
    then: newOrder('bn', {
      after: async (page) => {
        await page.getByRole('main').getByRole('radio', { name: 'টেবিল' }).click();
        await page.getByRole('main').getByLabel('টেবিল নম্বর').fill('4');
      },
    }),
  },
  {
    name: 'order-new-byhand',
    screen: 'o29-new-byhand',
    device: 'phone',
    language: 'bn',
    path: '/orders/new',
    then: newOrder('bn', {
      after: async (page) => {
        const main = page.getByRole('main');
        await main.getByRole('switch', { name: 'ডেলিভারি চার্জ হাতে দিন' }).click();
        await main.getByLabel('ডেলিভারি চার্জ', { exact: true }).fill('100');
      },
    }),
    scroll: /^আইটেম$/,
  },
  {
    name: 'order-new-paid',
    screen: 'o29-new-paid',
    device: 'desktop',
    language: 'en',
    path: '/orders/new',
    then: newOrder('en', {
      after: async (page) => {
        const main = page.getByRole('main');
        await main.getByRole('switch', { name: 'The customer already paid something' }).click();
        await main.getByRole('button', { name: 'bKash' }).click();
        await main.getByLabel('Amount').fill('500');
        await main.getByLabel('TrxID').fill('9F2KQ7M1');
        await main.getByLabel('Sent from').fill('1819 876 543');
      },
    }),
    scroll: /^Items$/,
  },
  {
    name: 'order-new-short',
    screen: 'o29-new-short',
    device: 'desktop',
    language: 'en',
    path: '/orders/new',
    then: newOrder('en', {
      items: false,
      after: async (page) => {
        const main = page.getByRole('main');
        const sheet = (name: string) => page.getByRole('dialog', { name });
        await main.getByRole('button', { name: 'Add an item' }).click();
        await sheet('Add an item')
          .getByRole('button', { name: /^Cotton T-shirt/ })
          .click();
        await sheet('Cotton T-shirt')
          .getByRole('button', { name: /^L · Black/ })
          .click();
        await main.getByRole('button', { name: 'Cotton T-shirt +' }).click();
        await main.getByRole('button', { name: 'Add an item' }).click();
        await sheet('Add an item')
          .getByRole('button', { name: /^Denim jacket/ })
          .click();
        await sheet('Denim jacket').getByRole('button', { name: /^M/ }).click();
        await main.getByRole('button', { name: 'Denim jacket +' }).click();
        await page.waitForTimeout(500);
        await main.getByRole('button', { name: 'Create order' }).first().click();
      },
    }),
  },
  {
    name: 'order-new-zone',
    screen: 'o29-new-zone',
    device: 'desktop',
    language: 'en',
    path: '/orders/new',
    then: newOrder('en', {
      after: async (page) => {
        await page
          .getByRole('main')
          .getByRole('button', { name: /District and thana/ })
          .click();
        const area = page.getByRole('dialog', { name: 'District and thana' });
        await area.getByRole('searchbox').fill('Ruma');
        await area.getByRole('button', { name: 'Ruma · Bandarban' }).click();
        await page.waitForTimeout(500);
      },
    }),
  },
  {
    name: 'order-created',
    screen: 'o29-created',
    device: 'phone',
    language: 'bn',
    path: '/orders/new',
    then: newOrder('bn', {
      after: async (page) => {
        await page.getByRole('main').getByRole('button', { name: 'অর্ডার তৈরি করুন' }).click();
        await page.getByText('অর্ডার #261031-0048 তৈরি হয়েছে').waitFor();
      },
    }),
  },
  {
    name: 'order-edit',
    screen: 'o29-edit',
    device: 'desktop',
    language: 'en',
    path: '/orders/o-47/edit',
  },
];

/** Part 30's Home figures (`p30-home`, `p30-home-clear`). */
const P30_ORDERS = {
  toConfirm: 3,
  callsDue: 1,
  toShip: 1,
  today: 7,
  yesterday: 5,
  monthSales: '148200.00',
};

/** The customer's privacy delete opened: the fold, then its button. */
const askToDelete = async (page: Page): Promise<void> => {
  const main = page.getByRole('main');
  await main.getByText('প্রাইভেসি রিকোয়েস্টে ডিলিট').click();
  await main.getByRole('button', { name: 'ডিলিট', exact: true }).click();
};

/** Customers, search, Home and Usage (Slice 4.8b), each beside Part 30's drawing of it. */
const CUSTOMERS: Pair[] = [
  {
    name: 'p30-home',
    screen: 'p30-home',
    device: 'phone',
    language: 'bn',
    path: '',
    state: { home: { orders: P30_ORDERS } },
  },
  {
    name: 'p30-home',
    screen: 'p30-home',
    device: 'desktop',
    language: 'en',
    path: '',
    state: { home: { orders: P30_ORDERS } },
  },
  {
    name: 'p30-home-clear',
    screen: 'p30-home-clear',
    device: 'desktop',
    language: 'en',
    path: '',
    state: {
      stock: { low: 0, out: 0 },
      home: {
        topUpsBeingChecked: { count: 0, amount: '0.00' },
        orders: { ...P30_ORDERS, toConfirm: 0, callsDue: 0, toShip: 0, today: 4 },
      },
    },
  },
  { name: 'customers', screen: 'customers', device: 'phone', language: 'bn', path: '/customers' },
  { name: 'customers', screen: 'customers', device: 'desktop', language: 'en', path: '/customers' },
  {
    name: 'customers-search',
    screen: 'c30-customers-search',
    device: 'desktop',
    language: 'en',
    path: '/customers?q=0171',
  },
  {
    name: 'customers-empty',
    screen: 'c30-customers-empty',
    device: 'phone',
    language: 'bn',
    path: '/customers',
    state: { customers: { customers: [], passwords: {} } },
  },
  {
    name: 'customer',
    screen: 'customer',
    device: 'phone',
    language: 'bn',
    path: '/customers/c-nusrat',
  },
  {
    name: 'customer-below',
    screen: 'customer',
    device: 'phone',
    language: 'bn',
    path: '/customers/c-nusrat',
    scroll: /^স্টোরফ্রন্ট অ্যাকাউন্ট$/,
  },
  {
    name: 'customer-guest',
    screen: 'c30-guest',
    device: 'phone',
    language: 'bn',
    path: '/customers/c-sumaiya',
  },
  {
    name: 'customer-password',
    screen: 'c30-password',
    device: 'phone',
    language: 'bn',
    path: '/customers/c-nusrat',
    then: async (page) => {
      await page.getByRole('main').getByRole('button', { name: 'নতুন পাসওয়ার্ড দিন' }).click();
      await page.getByRole('dialog').getByLabel('পাসওয়ার্ড').fill('megh-7392-tara');
    },
  },
  {
    name: 'customer-delete',
    screen: 'c30-delete',
    device: 'phone',
    language: 'bn',
    path: '/customers/c-nusrat',
    then: askToDelete,
  },
  {
    name: 'customer-delete-open',
    screen: 'c30-delete-open',
    device: 'phone',
    language: 'bn',
    path: '/customers/c-rakib',
    then: async (page) => {
      await askToDelete(page);
      await page.getByRole('dialog').getByRole('button', { name: 'ডিলিট', exact: true }).click();
    },
  },
  {
    name: 'customer-deleted',
    screen: 'c30-deleted',
    device: 'phone',
    language: 'bn',
    path: '/customers/c-nusrat',
    then: async (page) => {
      await askToDelete(page);
      await page.getByRole('dialog').getByRole('button', { name: 'ডিলিট', exact: true }).click();
    },
  },
  {
    name: 'order-erased',
    screen: 'c30-order-erased',
    device: 'phone',
    language: 'bn',
    path: '/orders/o-39',
    state: {
      orders: (() => {
        const fixture = meghOrders();
        for (const order of fixture.orders) if (order.id === 'o-39') order.erased = true;
        return fixture;
      })(),
    },
  },
  { name: 'search', screen: 'search', device: 'phone', language: 'bn', path: '/search?q=0171' },
  { name: 'search', screen: 'search', device: 'desktop', language: 'en', path: '/search?q=0171' },
  {
    name: 'search-number',
    screen: 's30-number',
    device: 'phone',
    language: 'bn',
    path: '/search?q=261031-0047',
  },
  {
    name: 'search-none',
    screen: 's30-none',
    device: 'phone',
    language: 'bn',
    path: `/search?q=${encodeURIComponent('saree 9')}`,
  },
];

/** Part 31's three classes as the Bangla sketch names them (`tax31`). */
function withBanglaTax(products = drawnProducts()) {
  const tax = drawnTax();
  return {
    ...products,
    tax: {
      ...tax,
      classes: tax.classes.map((each) =>
        each.id === 'tx-0' ? { ...each, name: 'শূন্য রেট' } : each,
      ),
    },
  };
}

/** Part 31's two rows short for orders (`k31-stock`), and its two combos. */
function withTwoShort() {
  const products = withShortAndCombos(drawnProducts());
  const second = products.products[1];
  if (second) {
    second.short = { variantId: 'p-2-short', name: ['4–5', '4–5'], held: 2, onHand: 0, short: 2 };
  }
  return products;
}

/** Part 31's two add-on groups on the drawn product (`k31-addons`). */
function withAddOns(language: 'bn' | 'en' = 'bn') {
  const bn = language === 'bn';
  const products = drawnProducts();
  const first = products.products[0];
  if (first) {
    first.modifierGroups = [
      {
        name: bn ? 'গিফট র‍্যাপ' : 'Gift wrap',
        minSelect: 0,
        maxSelect: 1,
        options: [{ name: bn ? 'গিফট র‍্যাপ' : 'Gift wrap', priceChange: 50, isDefault: false }],
      },
      {
        name: bn ? 'অল্টারেশন' : 'Alteration',
        minSelect: 0,
        maxSelect: 2,
        options: [
          { name: bn ? 'হাতা ছোট' : 'Shorter sleeves', priceChange: 80, isDefault: false },
          { name: bn ? 'ফিটিং' : 'Fitting', priceChange: 100, isDefault: false },
        ],
      },
    ];
  }
  return products;
}

/** A class some product uses, for Delete's refusal (`sh-tax31-inuse`). */
function withClassInUse() {
  const products = drawnProducts();
  const first = products.products[0];
  if (first) first.taxClassId = 'tx-15';
  return products;
}

/** Part 31's history (`sh-k31-history`), on the drawn product's M · Black. */
function withOrderHistory() {
  const products = drawnProducts();
  const first = products.products[0];
  const at = (daysAgo: number) => new Date(Date.now() - daysAgo * 86_400_000).toISOString();
  const rumana = { userId: 'u-1', name: 'রুমানা' };
  const row = (
    id: number,
    delta: string,
    onHandAfter: string,
    reason: string,
    daysAgo: number,
    order: { id: string; number: string; combo: string | null } | null,
  ) => ({
    id,
    delta,
    onHandAfter,
    reason,
    note: null,
    actor: rumana,
    createdAt: at(daysAgo),
    order,
  });
  if (first) {
    first.history = {
      'p-1-v3': [
        row(4, '-1', '11', 'sale', 0, { id: 'o-47', number: '261031-0047', combo: 'ঈদ কম্বো' }),
        row(3, '-2', '12', 'sale', 1, { id: 'o-39', number: '261030-0039', combo: null }),
        row(2, '1', '14', 'return_received', 2, { id: 'o-30', number: '261029-0030', combo: null }),
        row(1, '12', '13', 'purchase_receipt', 6, null),
      ],
    };
  }
  return products;
}

const dialogOf = (page: Page) => page.getByRole('dialog');
const openClass = (name: RegExp) => async (page: Page) => {
  await page.getByRole('main').getByRole('button', { name }).click();
};

/** Part 33's shop, in Bangla, with what a state changes. */
function methodsWith(change: (methods: PaymentMethodsFixture) => void): PaymentMethodsFixture {
  const methods = drawnMethods('bn');
  change(methods);
  return methods;
}

const PM_PATH = '/settings/payment-methods';

/** A pair of Part 33's page on a phone in Bangla, the shop as `methods` has it. */
function pm(
  name: string,
  screen: string,
  methods: PaymentMethodsFixture,
  then?: (page: Page) => Promise<void>,
  state: ShopState = {},
): Pair {
  return {
    name,
    screen,
    device: 'phone',
    language: 'bn',
    path: PM_PATH,
    state: { paymentMethods: methods, ...state },
    ...(then ? { then } : {}),
  };
}

const tapMain = (name: string | RegExp) => async (page: Page) => {
  await page.getByRole('main').getByRole('button', { name }).first().click();
};

/** The four keys, as anything: they're never drawn back. */
async function fillKeysInBangla(page: Page): Promise<void> {
  await dialogOf(page).getByLabel('App key').fill('key');
  await dialogOf(page).getByLabel('App secret').fill('secret');
  await dialogOf(page).getByLabel('Username').fill('user');
  await dialogOf(page).getByLabel('Password').fill('pass');
}

const connected = (test: { ok: boolean; code: string | null }): PaymentMethodsFixture =>
  methodsWith((methods) => {
    methods.test = test;
  });

async function connectBkash(page: Page): Promise<void> {
  await tapMain('কানেক্ট করুন')(page);
  await fillKeysInBangla(page);
  await dialogOf(page).getByRole('button', { name: 'সেভ করে টেস্ট করুন' }).click();
}

async function openPhoneSheet(page: Page): Promise<void> {
  await tapMain('ভেরিফাই করুন')(page);
}

async function sendPhoneCode(page: Page): Promise<void> {
  await openPhoneSheet(page);
  await dialogOf(page).getByLabel('ফোন নম্বর').fill('1711234567');
  await dialogOf(page).getByRole('button', { name: 'কোড পাঠান' }).click();
}

const noPhone = (): PaymentMethodsFixture =>
  methodsWith((methods) => {
    methods.ownerPhoneVerified = false;
  });

/** Payment methods and Balance's on-hold line (Slice 5.8's part 1), beside Part 33's drawing of each. */
const PAYMENT_METHODS: Pair[] = [
  {
    name: 'pm33-settings',
    screen: 'pm33-settings',
    device: 'phone',
    language: 'bn',
    path: '/settings',
  },
  pm('pm33', 'pm33', drawnMethods('bn')),
  { ...pm('pm33', 'pm33', drawnMethods('en')), device: 'desktop', language: 'en' },
  pm('pm33-first', 'pm33-first', nothingSetUp()),
  pm(
    'pm33-added',
    'pm33-added',
    methodsWith((methods) => {
      const bkash = methods.methods[0];
      if (bkash) bkash.accounts = [];
    }),
    async (page) => {
      await tapMain('অ্যাকাউন্ট যোগ করুন')(page);
      await dialogOf(page).getByLabel('bKash নম্বর').fill('01711234567');
      await dialogOf(page).getByLabel('অ্যাকাউন্টের নাম').fill('মেঘ ফ্যাশন');
      await dialogOf(page).getByRole('button', { name: 'মার্চেন্ট' }).click();
      await dialogOf(page).getByRole('button', { name: 'সেভ করুন' }).click();
    },
  ),
  pm(
    'pm33-paired',
    'pm33-paired',
    methodsWith((methods) => {
      methods.phones = 1;
    }),
  ),
  pm('pm33-auto', 'pm33-auto', automatedMethods('bn')),
  pm('pm33-auto-test', 'pm33-auto-test', testAccountMethods('bn')),
  pm('pm33-unreadable', 'pm33-unreadable', unreadableMethods('bn')),
  pm('pm33-nophone', 'pm33-nophone', noPhone()),
  pm('pm33-staff', 'pm33-staff', drawnMethods('bn'), undefined, {
    isOwner: false,
    permissions: ['wallets:read'],
  }),
  pm('sh-pm33-account', 'sh-pm33-account', drawnMethods('bn'), tapMain('অ্যাকাউন্ট যোগ করুন')),
  pm('sh-pm33-account-bad', 'sh-pm33-account-bad', drawnMethods('bn'), async (page) => {
    await tapMain('অ্যাকাউন্ট যোগ করুন')(page);
    await dialogOf(page).getByLabel('bKash নম্বর').fill('0171123');
    await dialogOf(page).getByLabel('অ্যাকাউন্টের নাম').fill('মেঘ');
    await dialogOf(page).getByRole('button', { name: 'সেভ করুন' }).click();
  }),
  pm('sh-pm33-edit', 'sh-pm33-edit', drawnMethods('bn'), tapMain('এডিট 01911222333')),
  pm('dlg-pm33-delete', 'dlg-pm33-delete', drawnMethods('bn'), async (page) => {
    await tapMain('এডিট 01711234567')(page);
    await dialogOf(page).getByRole('button', { name: 'ডিলিট করুন' }).click();
  }),
  pm('sh-pm33-bank', 'sh-pm33-bank', drawnMethods('bn'), async (page) => {
    await page
      .getByRole('main')
      .getByRole('button', { name: 'অ্যাকাউন্ট যোগ করুন' })
      .last()
      .click();
  }),
  pm('sh-pm33-gw', 'sh-pm33-gw', drawnMethods('bn'), tapMain('কানেক্ট করুন')),
  pm('sh-pm33-gw-ok', 'sh-pm33-gw-ok', drawnMethods('bn'), connectBkash),
  pm('sh-pm33-gw-bad', 'sh-pm33-gw-bad', connected({ ok: false, code: '2001' }), connectBkash),
  pm(
    'sh-pm33-gw-limit',
    'sh-pm33-gw-limit',
    connected({ ok: false, code: 'token_limit' }),
    connectBkash,
  ),
  pm('sh-pm33-gw-saved', 'sh-pm33-gw-saved', automatedMethods('bn'), tapMain('কী ম্যানেজ করুন')),
  pm('dlg-pm33-gw-remove', 'dlg-pm33-gw-remove', automatedMethods('bn'), async (page) => {
    await tapMain('কী ম্যানেজ করুন')(page);
    await dialogOf(page).getByRole('button', { name: 'কী রিমুভ করুন' }).click();
  }),
  pm('sh-pm33-phone', 'sh-pm33-phone', noPhone(), openPhoneSheet),
  pm('sh-pm33-code', 'sh-pm33-code', noPhone(), sendPhoneCode),
  pm('sh-pm33-taken', 'sh-pm33-taken', noPhone(), async (page) => {
    await sendPhoneCode(page);
    await typeCode(page, '409409');
    await dialogOf(page).getByRole('button', { name: 'ভেরিফাই করুন' }).click();
  }),
  {
    name: 'balance33',
    screen: 'balance33',
    device: 'phone',
    language: 'bn',
    path: '/balance',
    state: { money: { held: '12.50', payments: [] } },
  },
];

/** Tax, add-ons, Stock's cards, Home's job and See the orders (Slice 4.8c), beside Part 31's drawing of each. */
const TAX_ADDONS_STOCK: Pair[] = [
  {
    name: 'tax',
    screen: 'tax31',
    device: 'phone',
    language: 'bn',
    path: '/settings/tax',
    state: { products: withBanglaTax() },
  },
  { name: 'tax', screen: 'tax31', device: 'desktop', language: 'en', path: '/settings/tax' },
  {
    name: 'tax-empty',
    screen: 'tax31-empty',
    device: 'phone',
    language: 'bn',
    path: '/settings/tax',
    state: { products: { ...drawnProducts(), tax: { classes: [], defaultId: null } } },
  },
  {
    name: 'tax-new',
    screen: 'sh-tax31-new',
    device: 'phone',
    language: 'bn',
    path: '/settings/tax',
    state: { products: withBanglaTax() },
    then: async (page) => {
      await page.getByRole('main').getByRole('button', { name: 'ক্লাস যোগ করুন' }).click();
    },
  },
  {
    name: 'tax-edit',
    screen: 'sh-tax31-edit',
    device: 'phone',
    language: 'bn',
    path: '/settings/tax',
    state: { products: withBanglaTax() },
    then: openClass(/^VAT 15%/),
  },
  {
    name: 'tax-in-use',
    screen: 'sh-tax31-inuse',
    device: 'phone',
    language: 'bn',
    path: '/settings/tax',
    state: { products: withBanglaTax(withClassInUse()) },
    then: async (page) => {
      await openClass(/^VAT 15%/)(page);
      await dialogOf(page).getByRole('button', { name: 'ডিলিট' }).click();
    },
  },
  {
    name: 'tax-saved',
    screen: 'tax31-saved',
    device: 'phone',
    language: 'bn',
    path: '/settings/tax',
    state: { products: withBanglaTax() },
    then: async (page) => {
      await openClass(/^VAT 15%/)(page);
      await dialogOf(page).getByLabel('রেট').fill('16');
      await dialogOf(page).getByRole('button', { name: 'সেভ করুন' }).click();
    },
  },
  {
    name: 'settings-tax',
    screen: 'k31-settings',
    device: 'phone',
    language: 'bn',
    path: '/settings',
  },
  {
    name: 'product-addons',
    screen: 'k31-addons',
    device: 'phone',
    language: 'bn',
    path: '/products/p-1/edit?full=1',
    state: { products: withAddOns() },
    scroll: /^অ্যাড-অন$/,
  },
  {
    name: 'product-addons',
    screen: 'k31-addons',
    device: 'desktop',
    language: 'en',
    path: '/products/p-1/edit?full=1',
    state: { products: withAddOns('en') },
    scroll: /^Add-ons$/,
  },
  {
    name: 'addon-group',
    screen: 'sh-k31-group',
    device: 'phone',
    language: 'bn',
    path: '/products/p-1/edit?full=1',
    state: { products: withAddOns() },
    then: openClass(/^অল্টারেশন/),
  },
  {
    name: 'addon-group-custom',
    screen: 'sh-k31-group-custom',
    device: 'phone',
    language: 'bn',
    path: '/products/p-1/edit?full=1',
    state: { products: withAddOns() },
    then: async (page) => {
      await openClass(/^অল্টারেশন/)(page);
      await dialogOf(page).getByRole('radio', { name: 'নিজে ঠিক করুন' }).click();
      await dialogOf(page).getByLabel('কমপক্ষে').fill('1');
      await dialogOf(page).getByLabel('সর্বোচ্চ').fill('2');
    },
  },
  {
    name: 'addon-group-new',
    screen: 'sh-k31-group-new',
    device: 'phone',
    language: 'bn',
    path: '/products/p-1/edit?full=1',
    then: openClass(/^অ্যাড-অন গ্রুপ যোগ/),
  },
  {
    name: 'stock-short',
    screen: 'k31-stock',
    device: 'phone',
    language: 'bn',
    path: '/stock',
    state: { products: withTwoShort() },
  },
  {
    name: 'stock-short',
    screen: 'k31-stock',
    device: 'desktop',
    language: 'en',
    path: '/stock',
    state: { products: withTwoShort() },
  },
  {
    name: 'orders-holding',
    screen: 'o29-holding',
    device: 'desktop',
    language: 'en',
    path: `/orders?tab=all&holding=p-1-short&holdingName=${encodeURIComponent('Denim jacket · M')}`,
    state: {
      orders: (() => {
        const fixture = meghOrders();
        for (const order of fixture.orders) order.holds = ['p-1-short'];
        return fixture;
      })(),
    },
  },
  {
    name: 'stock-history-orders',
    screen: 'sh-k31-history',
    device: 'phone',
    language: 'bn',
    path: '/products/p-1/edit?full=1',
    state: { products: withOrderHistory() },
    then: async (page) => {
      await page.getByRole('main').getByRole('button', { name: 'স্টক হিস্ট্রি' }).click();
      await dialogOf(page)
        .getByRole('button', { name: /^প্রোডাক্ট · ভ্যারিয়েন্ট/ })
        .click();
      await page.getByRole('radio', { name: /^M · Black/ }).click();
    },
  },
  {
    name: 'home-short',
    screen: 'p31-home-short',
    device: 'phone',
    language: 'bn',
    path: '',
    state: {
      home: {
        orders: P30_ORDERS,
        stock: { low: 1, out: 1, expiringBatches: 0, short: 2 },
      },
    },
  },
];

/** Delete for good, chosen under More settings and confirmed, in Bangla. */
const deleteForGood = async (page: Page): Promise<void> => {
  await page.getByRole('main').getByText('আরও সেটিংস').click();
  await page.getByRole('main').getByRole('button', { name: 'একেবারে ডিলিট' }).click();
  await dialogOf(page).getByRole('button', { name: 'একেবারে ডিলিট' }).click();
};

/** The drawn shop with Part 31's picker and Eid combo. */
const comboShop = () => withEidCombo(drawnProducts());

/** The Eid combo with one part's variants made unavailable, for why it is out (`k31-combo-out` and its reasons). */
function comboOut(
  productId: string,
  gone: 'part_archived' | 'part_off_sale' | 'part_retired',
): ProductsFixture {
  const products = comboShop();
  const of = products.picker?.find((each) => each.id === productId);
  for (const variant of of?.variants ?? []) variant.gone = gone;
  const combo = products.products.find((each) => each.id === 'p-eid');
  if (combo) combo.stockState = 'out';
  return products;
}

/** Part 31's `sh-k31-part-offsale`: the panjabi's L and XL off sale. */
function comboOffSale(): ProductsFixture {
  const products = comboShop();
  const of = products.picker?.find((each) => each.id === 'p-panjabi');
  for (const variant of of?.variants ?? []) {
    if (variant.id === 'v-pan-l') variant.offSale = true;
    if (variant.id === 'v-pan-xl') {
      variant.offSale = true;
      variant.available = null;
    }
  }
  return products;
}

/** A new combo, named and priced as Part 31 draws it. */
const startCombo = async (page: Page, kind: string, name: string, price: string): Promise<void> => {
  const main = page.getByRole('main');
  // Quick add (§7.4b): the combo is its "কম্বো প্যাক বানাতে চান?" link away.
  await startComboKind(page, 'কম্বো প্যাক বানাতে চান?', kind);
  await main.getByLabel(name, { exact: true }).first().fill('ঈদ কম্বো');
  await main.getByLabel(price, { exact: true }).first().fill('2450');
};

/** Part 31's two parts, by the sheets, in Bangla. */
const addDrawnParts = async (page: Page): Promise<void> => {
  const main = page.getByRole('main');
  await main.getByRole('button', { name: 'আইটেম যোগ করুন' }).click();
  await dialogOf(page)
    .getByRole('button', { name: /^কটন পাঞ্জাবি/ })
    .click();
  for (const size of ['S', 'M', 'L']) {
    await dialogOf(page)
      .getByRole('checkbox', { name: new RegExp(`^${size}\\b`) })
      .click();
  }
  await dialogOf(page).getByRole('button', { name: 'কম্বোতে যোগ করুন' }).click();
  await main.getByRole('button', { name: 'আইটেম যোগ করুন' }).click();
  await dialogOf(page)
    .getByRole('button', { name: /^চেক লুঙ্গি/ })
    .click();
  await dialogOf(page).getByRole('button', { name: 'কম্বোতে যোগ করুন' }).click();
};

/** The combo editor (Slice 4.8c's second part), beside Part 31's drawing of each. */
const COMBO_EDITOR: Pair[] = [
  {
    name: 'k31-new',
    screen: 'k31-new',
    device: 'phone',
    language: 'bn',
    path: '/products/new',
    state: { products: comboShop() },
  },
  {
    name: 'combo-new',
    screen: 'k31-combo',
    device: 'phone',
    language: 'bn',
    path: '/products/new',
    state: { products: comboShop() },
    then: async (page) => {
      await startCombo(page, 'কম্বো প্যাক', 'নাম', 'দাম');
    },
  },
  {
    name: 'combo-new',
    screen: 'k31-combo',
    device: 'desktop',
    language: 'en',
    path: '/products/new',
    state: { products: comboShop() },
    then: async (page) => {
      await startComboKind(page, 'Making a combo pack?', 'Combo pack');
      await page.getByRole('main').getByLabel('Name', { exact: true }).fill('Eid combo');
      await page.getByRole('main').getByLabel('Price', { exact: true }).fill('2450');
    },
  },
  {
    name: 'combo-inside',
    screen: 'k31-combo',
    device: 'phone',
    language: 'bn',
    path: '/products/new',
    state: { products: comboShop() },
    scroll: /^ভেতরে কী আছে$/,
    then: async (page) => {
      await startCombo(page, 'কম্বো প্যাক', 'নাম', 'দাম');
      await addDrawnParts(page);
    },
  },
  {
    name: 'combo-delivery',
    screen: 'k31-combo',
    device: 'phone',
    language: 'bn',
    path: '/products/p-eid/edit?full=1',
    state: { products: comboShop() },
    scroll: /^স্টক ও ডেলিভারি$/,
  },
  {
    name: 'combo-empty',
    screen: 'k31-combo-empty',
    device: 'phone',
    language: 'bn',
    path: '/products/new',
    state: { products: comboShop() },
    scroll: /^ভেতরে কী আছে$/,
    then: async (page) => {
      await startCombo(page, 'কম্বো প্যাক', 'নাম', 'দাম');
    },
  },
  {
    name: 'combo-noparts',
    screen: 'k31-combo-noparts',
    device: 'phone',
    language: 'bn',
    path: '/products/new',
    state: { products: comboShop() },
    then: async (page) => {
      await startCombo(page, 'কম্বো প্যাক', 'নাম', 'দাম');
      await page.getByRole('main').getByRole('button', { name: 'সেভ করুন' }).click();
    },
  },
  {
    name: 'combo-saved',
    screen: 'k31-combo-saved',
    device: 'phone',
    language: 'bn',
    path: '/products/p-eid/edit?full=1',
    state: { products: comboShop() },
  },
  {
    name: 'combo-saved',
    screen: 'k31-combo-saved',
    device: 'desktop',
    language: 'en',
    path: '/products/p-eid/edit?full=1',
    state: { products: comboShop() },
  },
  {
    name: 'combo-more',
    screen: 'k31-combo-more',
    device: 'desktop',
    language: 'en',
    path: '/products/p-eid/edit?full=1',
    state: { products: comboShop() },
    scroll: /^Stock and delivery$/,
    then: async (page) => {
      await page.getByRole('main').getByText('More settings').click();
    },
  },
  {
    name: 'combo-out',
    screen: 'k31-combo-out',
    device: 'phone',
    language: 'bn',
    path: '/products/p-eid/edit?full=1',
    state: { products: comboOut('p-panjabi', 'part_off_sale') },
  },
  {
    name: 'combo-archived',
    screen: 'k31-combo-archived',
    device: 'phone',
    language: 'bn',
    path: '/products/p-eid/edit?full=1',
    state: { products: comboOut('p-lungi', 'part_archived') },
  },
  {
    name: 'combo-offsale',
    screen: 'k31-combo-offsale',
    device: 'phone',
    language: 'bn',
    path: '/products/p-eid/edit?full=1',
    state: { products: comboOut('p-lungi', 'part_off_sale') },
  },
  {
    name: 'combo-retired',
    screen: 'k31-combo-retired',
    device: 'phone',
    language: 'bn',
    path: '/products/p-eid/edit?full=1',
    state: { products: comboOut('p-lungi', 'part_retired') },
  },
  {
    name: 'combo-part-pick',
    screen: 'sh-k31-part',
    device: 'phone',
    language: 'bn',
    path: '/products/new',
    state: { products: comboShop() },
    then: async (page) => {
      await startCombo(page, 'কম্বো প্যাক', 'নাম', 'দাম');
      await page.getByRole('main').getByRole('button', { name: 'আইটেম যোগ করুন' }).click();
    },
  },
  {
    name: 'combo-part-ticks',
    screen: 'sh-k31-part-variants',
    device: 'phone',
    language: 'bn',
    path: '/products/new',
    state: { products: comboShop() },
    then: async (page) => {
      await startCombo(page, 'কম্বো প্যাক', 'নাম', 'দাম');
      await page.getByRole('main').getByRole('button', { name: 'আইটেম যোগ করুন' }).click();
      await dialogOf(page)
        .getByRole('button', { name: /^কটন পাঞ্জাবি/ })
        .click();
      for (const size of ['S', 'M', 'L']) {
        await dialogOf(page)
          .getByRole('checkbox', { name: new RegExp(`^${size}\\b`) })
          .click();
      }
    },
  },
  {
    name: 'combo-part-fixed',
    screen: 'sh-k31-part-fixed',
    device: 'phone',
    language: 'bn',
    path: '/products/new',
    state: { products: comboShop() },
    then: async (page) => {
      await startCombo(page, 'কম্বো প্যাক', 'নাম', 'দাম');
      await page.getByRole('main').getByRole('button', { name: 'আইটেম যোগ করুন' }).click();
      await dialogOf(page)
        .getByRole('button', { name: /^চেক লুঙ্গি/ })
        .click();
    },
  },
  {
    name: 'combo-part-edit',
    screen: 'sh-k31-part-edit',
    device: 'phone',
    language: 'bn',
    path: '/products/p-eid/edit?full=1',
    state: { products: comboShop() },
    then: async (page) => {
      await page.getByRole('main').getByRole('button', { name: 'কটন পাঞ্জাবি বদলান' }).click();
    },
  },
  {
    name: 'combo-part-measured',
    screen: 'sh-k31-part-measured',
    device: 'phone',
    language: 'bn',
    path: '/products/p-eid/edit?full=1',
    state: { products: comboShop() },
    then: async (page) => {
      await page.getByRole('main').getByRole('button', { name: 'আইটেম যোগ করুন' }).click();
      await dialogOf(page).getByRole('searchbox').fill('মিনিকেট');
      await dialogOf(page)
        .getByRole('button', { name: /^মিনিকেট চাল/ })
        .click();
      await dialogOf(page).getByRole('textbox').fill('0.5');
    },
  },
  {
    name: 'combo-part-offsale',
    screen: 'sh-k31-part-offsale',
    device: 'phone',
    language: 'bn',
    path: '/products/p-eid/edit?full=1',
    state: { products: comboOffSale() },
    then: async (page) => {
      await page.getByRole('main').getByRole('button', { name: 'আইটেম যোগ করুন' }).click();
      await dialogOf(page)
        .getByRole('button', { name: /^কটন পাঞ্জাবি/ })
        .click();
      for (const size of ['S', 'M']) {
        await dialogOf(page)
          .getByRole('checkbox', { name: new RegExp(`^${size}\\b`) })
          .click();
      }
    },
  },
  {
    name: 'combo-in-one',
    screen: 'sh-k31-in-combo',
    device: 'phone',
    language: 'bn',
    path: '/products/p-1/edit?full=1',
    state: {
      products: { ...drawnProducts(), inCombos: { 'p-1': [{ id: 'p-eid', name: 'ঈদ কম্বো' }] } },
    },
    then: deleteForGood,
  },
  {
    name: 'combo-in-many',
    screen: 'sh-k31-in-combos',
    device: 'phone',
    language: 'bn',
    path: '/products/p-1/edit?full=1',
    state: {
      products: {
        ...drawnProducts(),
        inCombos: {
          'p-1': [
            { id: 'p-eid', name: 'ঈদ কম্বো' },
            { id: 'p-winter', name: 'শীতের কম্বো' },
          ],
        },
      },
    },
    then: deleteForGood,
  },
  {
    name: 'products-combo',
    screen: 'k31-products',
    device: 'phone',
    language: 'bn',
    path: '/products',
    state: { products: comboShop() },
  },
];

/** Part 32's day, the last of October, for the app's own dates to read as drawn. */
const lastOfOctober = async (page: Page): Promise<void> => {
  await page.clock.setFixedTime(new Date('2026-10-31T12:00:00+06:00'));
};

/** Sales (Slice 4.8d), beside Part 32's drawing of each. */
const SALES: Pair[] = [
  {
    name: 'sales',
    screen: 'sales32',
    device: 'phone',
    language: 'bn',
    path: '/sales',
    before: lastOfOctober,
  },
  {
    name: 'sales',
    screen: 'sales32',
    device: 'desktop',
    language: 'en',
    path: '/sales',
    before: lastOfOctober,
  },
  {
    name: 'sales-profit',
    screen: 'sales32',
    device: 'phone',
    language: 'bn',
    path: '/sales',
    before: lastOfOctober,
    scroll: /^লাভ$/,
  },
  {
    name: 'sales-month',
    screen: 'sales32-month',
    device: 'desktop',
    language: 'en',
    path: '/sales?period=thisYear',
    before: lastOfOctober,
  },
  {
    name: 'sales-quarter',
    screen: 'sales32-quarter',
    device: 'phone',
    language: 'bn',
    path: '/sales?period=thisYear&bucket=quarter',
    before: lastOfOctober,
  },
  {
    name: 'sales-year',
    screen: 'sales32-year',
    device: 'phone',
    language: 'bn',
    path: '/sales?period=custom&from=2025-01-01&to=2026-10-31&bucket=year',
    before: lastOfOctober,
  },
  {
    name: 'sales-many',
    screen: 'sales32-many',
    device: 'phone',
    language: 'bn',
    path: '/sales?period=custom&from=2023-11-01&to=2026-10-31&bucket=month',
    before: lastOfOctober,
    state: { sales: { many: true } },
  },
  {
    name: 'sales-revenue',
    screen: 'sales32-revenue',
    device: 'desktop',
    language: 'en',
    path: '/sales?by=revenue',
    before: lastOfOctober,
  },
  {
    name: 'sales-product',
    screen: 'sales32-product',
    device: 'phone',
    language: 'bn',
    path: `/sales/p-1?name=${encodeURIComponent('কটন টি-শার্ট')}`,
    before: lastOfOctober,
  },
  {
    name: 'sales-product',
    screen: 'sales32-product',
    device: 'desktop',
    language: 'en',
    path: '/sales/p-1?name=Cotton%20T-shirt',
    before: lastOfOctober,
  },
  {
    name: 'sales-product-none',
    screen: 'sales32-product-none',
    device: 'phone',
    language: 'bn',
    path: `/sales/p-1?name=${encodeURIComponent('কটন টি-শার্ট')}`,
    before: lastOfOctober,
    state: { sales: { trendNone: true } },
  },
  {
    name: 'sales-staff',
    screen: 'sales32-staff',
    device: 'desktop',
    language: 'en',
    path: '/sales',
    before: lastOfOctober,
    state: { isOwner: false, permissions: ['orders:read'] },
    scroll: /^Revenue by week$/,
  },
  {
    name: 'sales-empty',
    screen: 'sales32-empty',
    device: 'phone',
    language: 'bn',
    path: '/sales',
    before: lastOfOctober,
    state: { sales: { empty: 'never' } },
  },
  {
    name: 'sales-none',
    screen: 'sales32-none',
    device: 'phone',
    language: 'bn',
    path: '/sales',
    before: lastOfOctober,
    state: { sales: { empty: 'period' } },
  },
  {
    name: 'sales-period',
    screen: 'sh-sales32-period',
    device: 'phone',
    language: 'bn',
    path: '/sales',
    before: lastOfOctober,
    then: async (page) => {
      await page
        .getByRole('main')
        .getByRole('button', { name: /এই মাস/ })
        .click();
    },
  },
  {
    name: 'sales-long',
    screen: 'sh-sales32-long',
    device: 'phone',
    language: 'bn',
    path: '/sales',
    before: lastOfOctober,
    then: async (page) => {
      await page
        .getByRole('main')
        .getByRole('button', { name: /এই মাস/ })
        .click();
      await dialogOf(page).getByLabel('শুরুর তারিখ').fill('2020-01-01');
    },
  },
  {
    name: 'sales-all',
    screen: 'sh-sales32-all',
    device: 'phone',
    language: 'bn',
    path: '/sales',
    before: lastOfOctober,
    then: async (page) => {
      await page.getByRole('main').getByRole('button', { name: 'সব দেখুন' }).click();
    },
  },
];

// TENANT-DASHBOARD-DESIGN §7.36 to §7.38, Slice 5.8's parts 3 and 4 (Part 35).
const pay35 = (
  name: string,
  path: string,
  then?: (page: Page) => Promise<void>,
  fixture: () => ShopPaymentsFixture = drawnShopPayments,
): Pair => ({
  name,
  screen: name,
  device: 'phone',
  language: 'bn',
  path,
  state: { shopPayments: fixture() },
  then,
});
const firstButton = (label: string | RegExp) => async (page: Page) => {
  await page
    .getByRole('main')
    .getByRole('button', typeof label === 'string' ? { name: label, exact: true } : { name: label })
    .first()
    .click();
};
/** Megh's order with an advance owed, and a payment on it where a refund is drawn. */
const orderWith = (change: (order: OrderFixture) => void) => {
  const orders = meghOrders();
  const order = orders.orders.find((each) => each.id === 'o-44');
  if (order) change(order);
  return orders;
};
const o35 = (
  name: string,
  change: (order: OrderFixture) => void,
  then: (page: Page) => Promise<void>,
): Pair => ({
  name,
  screen: name,
  device: 'phone',
  language: 'bn',
  path: '/orders/o-44',
  state: { orders: orderWith(change) },
  then,
});
const owesAdvance = (order: OrderFixture): void => {
  order.advanceDue = 200;
};
const paid = (order: OrderFixture): void => {
  order.payments = [
    {
      method: 'bkash',
      amount: 500,
      sender: '+8801819876543',
      trxId: '9F2KQ7M1',
      at: '2026-10-31T04:00:00.000Z',
    },
  ];
};
const PAYMENTS_AND_PHONES: Pair[] = [
  pay35('pay35', '/payments'),
  pay35('pay35-all', '/payments?tab=all'),
  pay35('pay35-receipts', '/payments?tab=receipts'),
  pay35('sh-pay35-approve-amt', '/payments', firstButton('অ্যাপ্রুভ')),
  pay35('sh-pay35-reject', '/payments', firstButton('রিজেক্ট')),
  pay35('sh-pay35-detail', '/payments?tab=verified', firstButton(/৳500/)),
  pay35('lp35', '/settings/listener'),
  pay35('lp35-first', '/settings/listener', undefined, () => ({
    ...drawnShopPayments(),
    phones: [],
  })),
  pay35('sh-lp35-pair', '/settings/listener', firstButton('ফোন পেয়ার করুন')),
  pay35('sh-lp35-phone', '/settings/listener', firstButton(/Rumana/)),
  // §7.44 (small fixes, 2026-11-13): the app's download, its sheet, a release that can't be read, and on a computer the QR.
  pay35('sh-lp35-app', '/settings/listener', firstButton(/Lytro Listener অ্যাপ/)),
  {
    ...pay35('lp35-app-noinfo', '/settings/listener', undefined, () => ({
      ...drawnShopPayments(),
      phones: [],
    })),
    state: {
      shopPayments: { ...drawnShopPayments(), phones: [] },
      listenerApp: { release: null },
    },
  },
  {
    ...pay35('lp35-first', '/settings/listener', undefined, () => ({
      ...drawnShopPayments(),
      phones: [],
    })),
    name: 'lp35-first-desktop',
    device: 'desktop',
  },
  o35('sh-o35-link', owesAdvance, firstButton('পেমেন্ট লিংক পাঠান')),
  o35('sh-o35-link-made', owesAdvance, async (page) => {
    await firstButton('পেমেন্ট লিংক পাঠান')(page);
    await page.getByRole('dialog').getByRole('button', { name: 'লিংক তৈরি করুন' }).click();
  }),
  o35('sh-o35-refund', paid, firstButton('রিফান্ড')),
];

// TENANT-DASHBOARD-DESIGN §7.39, Phase 6 Slice 6.7 (Part 36): the couriers in Settings, booking, the Courier card, cancelling, the
// list's courier line, Courier payouts and Sales' courier charges, as the drawn Steadfast-and-Pathao shop.
const c36Couriers = (change: (fixture: CouriersFixture) => void = () => undefined) => {
  const fixture = drawnCouriers();
  change(fixture);
  return fixture;
};
const c36 = (
  name: string,
  path: string,
  options: {
    then?: (page: Page) => Promise<void>;
    couriers?: CouriersFixture;
    orders?: OrdersFixture;
    device?: Device;
    language?: Language;
    state?: ShopState;
    /** The Courier card, below the first screen: both pictures scrolled to it. */
    card?: boolean;
  } = {},
): Pair => ({
  name,
  screen: name,
  device: options.device ?? 'phone',
  language: options.language ?? 'bn',
  path,
  ...(options.card ? { scroll: /^কুরিয়ার$|^Courier$/ } : {}),
  state: {
    couriers: options.couriers ?? c36Couriers(),
    ...(options.orders ? { orders: options.orders } : {}),
    ...options.state,
  },
  then: options.then,
});
/** Nusrat Jahan's order confirmed by a call, then changed as the screen draws it. */
const c36Day = (change: (order: OrderFixture) => void = () => undefined): OrdersFixture => {
  const day = meghOrders();
  const order = day.orders.find((each) => each.id === 'o-47');
  if (order) {
    order.status = 'confirmed';
    order.calls = [{ outcome: 'confirmed', at: '2026-10-31T06:10:00.000Z' }];
    change(order);
  }
  return day;
};
const c36Parcel = (
  parcel: Partial<ParcelFixture>,
  status: OrderFixture['status'] = 'shipped',
  change: (order: OrderFixture) => void = () => undefined,
): OrdersFixture =>
  c36Day((order) => {
    change(order);
    order.status = status;
    order.parcel = {
      courierKey: 'steadfast',
      cod: 3470,
      reading: 'with_courier',
      courierStatus: 'pending',
      deliveryCharge: 60,
      news: [
        {
          source: 'message',
          words: ['পার্সেলটি রাইডারের কাছে আছে।', 'Your parcel is out with the rider.'],
          raw: 'pending',
          ago: 60,
        },
        { source: 'check', raw: 'pending', ago: 1100 },
        { source: 'message', raw: 'in_review', ago: 1400 },
      ],
      ...parcel,
    };
  });
const c36Book = (courier?: string) => async (page: Page) => {
  await page.getByRole('main').getByRole('button', { name: 'কুরিয়ার বুক করুন' }).click();
  if (courier) await page.getByRole('dialog').getByRole('radio', { name: courier }).click();
  await page.waitForTimeout(300);
};
const c36Menu = (row?: string | RegExp) => async (page: Page) => {
  await page.getByRole('button', { name: /^অর্ডার #/ }).click();
  if (row) await page.getByRole('dialog').getByRole('button', { name: row }).click();
};
const COURIERS: Pair[] = [
  c36('c36-settings', '/settings'),
  c36('c36', '/settings/couriers'),
  c36('c36', '/settings/couriers', { device: 'desktop', language: 'en' }),
  c36('c36-first', '/settings/couriers', { couriers: { connections: [] } }),
  c36('c36-ro', '/settings/couriers', {
    state: { isOwner: false, permissions: ['orders:read', 'orders:manage'] },
  }),
  c36('c36-token', '/settings/couriers', {
    couriers: c36Couriers((fixture) => {
      const [steadfast] = fixture.connections;
      if (steadfast) steadfast.messages = 'token_missing';
    }),
  }),
  c36('c36-broken', '/settings/couriers', {
    couriers: c36Couriers((fixture) => {
      const [steadfast] = fixture.connections;
      if (steadfast) steadfast.missed = true;
    }),
  }),
  c36('c36-login', '/settings/couriers', {
    couriers: c36Couriers((fixture) => {
      const pathao = fixture.connections[1];
      if (pathao) pathao.state = 'login_refused';
    }),
  }),
  c36('c36-retiring', '/settings/couriers', {
    couriers: c36Couriers((fixture) => {
      const [steadfast, pathao] = fixture.connections;
      if (steadfast && pathao) {
        steadfast.retiring = true;
        steadfast.suggestedKey = 'pathao';
        steadfast.isDefault = false;
        pathao.isDefault = true;
      }
    }),
  }),
  c36('c36-retiring-only', '/settings/couriers', {
    couriers: c36Couriers((fixture) => {
      const [steadfast] = fixture.connections;
      if (steadfast) {
        steadfast.retiring = true;
        steadfast.suggestedKey = 'pathao';
      }
    }),
  }),
  c36('c36-back', '/settings/couriers', {
    couriers: c36Couriers((fixture) => {
      const [steadfast, pathao] = fixture.connections;
      if (steadfast && pathao) {
        steadfast.backDaysAgo = 2;
        steadfast.isDefault = false;
        pathao.isDefault = true;
      }
    }),
  }),
  c36('sh-c36-connect-steadfast', '/settings/couriers', {
    couriers: { connections: [] },
    then: firstButton(/^Steadfast/),
  }),
  c36('sh-c36-connect-pathao', '/settings/couriers', {
    couriers: { connections: [] },
    then: firstButton(/^Pathao/),
  }),
  c36('sh-c36-connect-redx', '/settings/couriers', { then: firstButton(/^RedX/) }),
  c36('sh-c36-paste-pathao', '/settings/couriers', {
    couriers: { connections: [] },
    then: async (page) => {
      await firstButton(/^Pathao/)(page);
      const sheet = page.getByRole('dialog');
      for (const field of ['Client ID', 'Client secret', 'ইমেইল', 'পাসওয়ার্ড']) {
        await sheet.getByLabel(field).fill('x');
      }
      await sheet.getByRole('button', { name: 'টেস্ট করে কানেক্ট করুন' }).click();
    },
  }),
  c36('c36-steadfast', '/settings/couriers/steadfast'),
  c36('c36-pathao', '/settings/couriers/pathao'),
  c36('c36-pathao', '/settings/couriers/pathao', { device: 'desktop', language: 'en' }),
  c36('sh-c36-again-steadfast', '/settings/couriers/steadfast', {
    then: firstButton(/^ঠিকানা পেস্ট করার ধাপ/),
  }),
  c36('sh-c36-store', '/settings/couriers/pathao', { then: firstButton(/^পিকআপ স্টোর/) }),
  c36('sh-c36-replace', '/settings/couriers/steadfast', { then: firstButton(/^কী/) }),
  c36('dlg-c36-disconnect', '/settings/couriers/steadfast', {
    then: firstButton('ডিসকানেক্ট করুন'),
  }),
  c36('c36-order', '/orders/o-47', { orders: c36Day() }),
  c36('c36-menu', '/orders/o-47', { orders: c36Day(), then: c36Menu() }),
  c36('sh-c36-book', '/orders/o-47', { orders: c36Day(), then: c36Book() }),
  c36('sh-c36-book-pathao-weight', '/orders/o-47', { orders: c36Day(), then: c36Book('Pathao') }),
  c36('sh-c36-book-redx', '/orders/o-47', {
    orders: c36Day(),
    couriers: c36Couriers((fixture) => {
      fixture.connections.push({ courierKey: 'redx', isDefault: false, messages: 'arriving' });
    }),
    then: c36Book('RedX'),
  }),
  c36('c36-lost', '/orders/o-47', {
    orders: c36Parcel({ state: 'unknown', settled: false, news: [] }, 'confirmed'),
  }),
  c36('sh-c36-settle', '/orders/o-47', {
    orders: c36Parcel({ state: 'unknown', settled: false, news: [] }, 'confirmed'),
    then: firstButton('ঠিক করুন'),
  }),
  c36('c36-booked', '/orders/o-47', {
    card: true,
    orders: c36Parcel(
      {
        reading: 'booked',
        courierStatus: 'in_review',
        deliveryCharge: null,
        news: [{ source: 'message', raw: 'in_review', ago: 5 }],
      },
      'processing',
    ),
  }),
  c36('c36-shipped', '/orders/o-47', { orders: c36Parcel({}), card: true }),
  c36('c36-shipped', '/orders/o-47', {
    orders: c36Parcel({}),
    device: 'desktop',
    language: 'en',
    card: true,
  }),
  c36('c36-hold', '/orders/o-47', {
    card: true,
    orders: c36Parcel({ reading: 'hold', courierStatus: 'hold' }),
  }),
  c36('c36-paid', '/orders/o-47', {
    card: true,
    orders: c36Parcel(
      {
        reading: 'delivered',
        courierStatus: 'delivered',
        paidDaysAgo: 1,
        payoutId: 'AAA-10000123',
      },
      'delivered',
    ),
  }),
  c36('c36-look-cash', '/orders/o-47', {
    card: true,
    orders: c36Parcel(
      {
        reading: 'delivered',
        courierStatus: 'delivered',
        cashCollected: 3000,
        attention: 'cash_differs',
      },
      'delivered',
      (order) => {
        order.payments = [
          { method: 'cash_on_delivery', amount: 3000, at: '2026-10-31T11:10:00.000Z' },
        ];
      },
    ),
  }),
  c36('c36-returning', '/orders/o-47', {
    card: true,
    orders: c36Parcel({ reading: 'returning', courierStatus: 'cancelled' }),
  }),
  c36('c36-nonews', '/orders/o-47', { orders: c36Parcel({ noNews: true }), card: true }),
  c36('c36-booked-menu', '/orders/o-47', {
    orders: c36Parcel({ reading: 'booked' }, 'processing'),
    then: c36Menu(),
  }),
  // ORD-11 (the Phase 6 close-out): a booked order's details and note, then the courier's old details said once. The note
  // changes, which the order's page doesn't show, so the rest of its picture stays as drawn.
  c36('c36-edit', '/orders/o-47/edit', { orders: c36Parcel({ reading: 'booked' }, 'processing') }),
  c36('c36-edited', '/orders/o-47/edit', {
    orders: c36Parcel({ reading: 'booked' }, 'processing'),
    then: async (page) => {
      await page.getByLabel('নোট', { exact: true }).fill('প্যাক করা হয়েছে');
      await page.getByRole('button', { name: 'পরিবর্তন সেভ করুন' }).first().click();
      await page.waitForURL(/\/orders\/o-47$/);
    },
  }),
  c36('sh-c36-cancel-sf', '/orders/o-47', {
    orders: c36Parcel({ reading: 'booked' }, 'processing'),
    then: c36Menu(/বুকিং ক্যানসেল করুন/),
  }),
  c36('c36-list', '/orders?tab=shipped', {
    orders: c36Parcel({}),
    device: 'desktop',
    language: 'bn',
  }),
  c36('c36-payouts', '/payments?tab=payouts'),
  c36('sh-c36-payout', '/payments?tab=payouts', { then: firstButton(/৳18,400/) }),
  c36('c36-payouts-none', '/payments?tab=payouts', { couriers: { connections: [] } }),
  c36('c36-sales', '/sales', {
    device: 'desktop',
    language: 'bn',
    state: { sales: { courierCharges: '12480.00', unknownCourierCharges: 3 } },
  }),
  { ...c36('c36-home', '', { couriers: { connections: [] } }), shop: NEW_SHOP },
];

/** Part 37's side of a shop where a pair needs one: Lytro's six notices, the drawn bell, a done order check. */
const P37_NOTICES: ShopState = { phase7: { notices: {} } };
const P37_BELL: ShopState = { phase7: { bell: DRAWN_BELL } };
const P37_CHECKED: ShopState = {
  phase7: { fraud: { order: { state: 'done', check: { minutesAgo: 1 } } } },
};
const tapBell = async (page: Page): Promise<void> => {
  await page
    .getByRole('button', { name: /^Notifications|^নোটিফিকেশন/ })
    .first()
    .click();
  await page.waitForTimeout(300);
};
const typePhone = (phone: string) => async (page: Page) => {
  await page
    .getByRole('main')
    .getByRole('textbox', { name: /Phone number|ফোন নম্বর/ })
    .fill(phone);
  await page.waitForTimeout(400);
};

/**
 * Phase 7 (§7.40, Slice 7.7, Part 37): SMS settings, its sheets, log and report; the bell, its page and the switches; the
 * bounced email; Lytro's notices, a notice, maintenance, the marquee, the prompt, Home's job and a locked shop's way in;
 * the fake order check on the order, New order, the customer and its rule; reading a message; the reads allowance; the
 * SMS an action sends; Balance's rates. Each in the state the prototype draws, opened as a seller opens it.
 */
const P37: Pair[] = [
  {
    name: 'p37-settings',
    screen: 'p37-settings',
    device: 'phone',
    language: 'bn',
    path: '/settings',
  },
  { name: 'p37-sms', screen: 'p37-sms', device: 'phone', language: 'bn', path: '/settings/sms' },
  { name: 'p37-sms', screen: 'p37-sms', device: 'desktop', language: 'en', path: '/settings/sms' },
  {
    name: 'p37-sh-sms-tpl-placed',
    screen: 'p37-sh-sms-tpl-placed',
    device: 'phone',
    language: 'bn',
    path: '/settings/sms',
    then: async (page) => {
      await page
        .getByRole('main')
        .getByRole('button', { name: /^অর্ডার পেয়েছি|^Order placed/ })
        .click();
      await page.waitForTimeout(300);
    },
  },
  {
    name: 'p37-sms-log',
    screen: 'p37-sms-log',
    device: 'phone',
    language: 'bn',
    path: '/settings/sms?tab=log',
  },
  {
    name: 'p37-sms-report',
    screen: 'p37-sms-report',
    device: 'desktop',
    language: 'en',
    path: '/settings/sms?tab=report',
  },
  {
    name: 'p37-bell',
    screen: 'p37-bell',
    device: 'phone',
    language: 'bn',
    path: '',
    state: P37_BELL,
    then: tapBell,
  },
  {
    name: 'p37-bell',
    screen: 'p37-bell',
    device: 'desktop',
    language: 'en',
    path: '',
    state: P37_BELL,
    then: tapBell,
  },
  {
    name: 'p37-bell-empty',
    screen: 'p37-bell-empty',
    device: 'phone',
    language: 'bn',
    path: '',
    then: tapBell,
  },
  {
    name: 'p37-bell-all',
    screen: 'p37-bell-all',
    device: 'phone',
    language: 'bn',
    path: '/notifications',
    state: P37_BELL,
  },
  {
    name: 'p37-prefs',
    screen: 'p37-prefs',
    device: 'phone',
    language: 'bn',
    path: '/settings/notifications',
  },
  {
    name: 'p37-prefs',
    screen: 'p37-prefs',
    device: 'desktop',
    language: 'en',
    path: '/settings/notifications',
  },
  {
    name: 'p37-bounced',
    screen: 'p37-bounced',
    device: 'phone',
    language: 'bn',
    path: '',
    state: { phase7: { bounced: true } },
  },
  {
    name: 'p37-bounced-account',
    screen: 'p37-bounced-account',
    device: 'phone',
    language: 'bn',
    path: '/account',
    state: { phase7: { bounced: true }, money: { hasEmail: true } },
  },
  { name: 'p37-lang', screen: 'p37-lang', device: 'phone', language: 'bn', path: '/account' },
  {
    name: 'p37-menu',
    screen: 'p37-menu',
    device: 'phone',
    language: 'bn',
    path: '/menu',
    state: P37_NOTICES,
  },
  {
    name: 'p37-notices',
    screen: 'p37-notices',
    device: 'phone',
    language: 'bn',
    path: '/notices',
    state: P37_NOTICES,
  },
  {
    name: 'p37-notices',
    screen: 'p37-notices',
    device: 'desktop',
    language: 'en',
    path: '/notices',
    state: P37_NOTICES,
  },
  {
    name: 'p37-notices-empty',
    screen: 'p37-notices-empty',
    device: 'phone',
    language: 'bn',
    path: '/notices',
    state: { phase7: { notices: { ids: [] } } },
  },
  {
    name: 'p37-notice-ack',
    screen: 'p37-notice-ack',
    device: 'phone',
    language: 'bn',
    path: '/notices/n-policy',
    state: P37_NOTICES,
  },
  {
    name: 'p37-notice-ack',
    screen: 'p37-notice-ack',
    device: 'desktop',
    language: 'en',
    path: '/notices/n-policy',
    state: P37_NOTICES,
  },
  {
    name: 'p37-notice-maint',
    screen: 'p37-notice-maint',
    device: 'phone',
    language: 'bn',
    path: '/notices/n-maint',
    state: P37_NOTICES,
  },
  {
    name: 'p37-notice-fallback',
    screen: 'p37-notice-fallback',
    device: 'phone',
    language: 'bn',
    path: '/notices/n-rate',
    state: { phase7: { notices: { onlyIn: 'en' } } },
  },
  {
    name: 'p37-marquee',
    screen: 'p37-marquee',
    device: 'phone',
    language: 'bn',
    path: '',
    state: { phase7: { notices: { ids: ['maint', 'rate'], marquee: true } } },
  },
  {
    name: 'p37-marquee',
    screen: 'p37-marquee',
    device: 'desktop',
    language: 'en',
    path: '',
    state: { phase7: { notices: { ids: ['maint', 'rate'], marquee: true } } },
  },
  {
    name: 'p37-maint',
    screen: 'p37-maint',
    device: 'phone',
    language: 'bn',
    path: '',
    state: { phase7: { notices: { ids: ['maint'] } } },
  },
  {
    name: 'p37-prompt',
    screen: 'p37-prompt',
    device: 'phone',
    language: 'bn',
    path: '',
    state: { phase7: { notices: { ids: ['rate', 'policy'], prompt: true, acked: true } } },
  },
  {
    name: 'p37-home-ack',
    screen: 'p37-home-ack',
    device: 'phone',
    language: 'bn',
    path: '',
    state: P37_NOTICES,
  },
  {
    name: 'p37-locked',
    screen: 'p37-locked',
    device: 'phone',
    language: 'bn',
    path: '/renew',
    state: { ...P37_NOTICES, state: 'locked', periodEndDays: -12 },
  },
  {
    name: 'p37-order-fraud',
    screen: 'p37-order-fraud',
    device: 'phone',
    language: 'bn',
    path: '/orders/o-47',
    state: P37_CHECKED,
  },
  {
    name: 'p37-order-fraud',
    screen: 'p37-order-fraud',
    device: 'desktop',
    language: 'en',
    path: '/orders/o-47',
    state: P37_CHECKED,
  },
  // The owner, 2026-11-27: the customer, the items and the total read first; the check after them, not run until tapped.
  {
    name: 'op-order',
    screen: 'op-order',
    device: 'phone',
    language: 'bn',
    path: '/orders/o-47',
    state: { phase7: { fraud: { order: { state: 'skipped', reason: 'rule_off' } } } },
  },
  {
    name: 'op-order',
    screen: 'op-order',
    device: 'desktop',
    language: 'en',
    path: '/orders/o-47',
    state: { phase7: { fraud: { order: { state: 'skipped', reason: 'rule_off' } } } },
  },
  {
    name: 'op-order-check',
    screen: 'op-order',
    device: 'phone',
    language: 'bn',
    path: '/orders/o-47',
    state: { phase7: { fraud: { order: { state: 'skipped', reason: 'rule_off' } } } },
    scrollText: /^হিসাব$/,
  },
  {
    name: 'p37-order-fraud-pending',
    screen: 'p37-order-fraud-pending',
    device: 'phone',
    language: 'bn',
    path: '/orders/o-47',
    state: { phase7: { fraud: { order: { state: 'pending' } } } },
  },
  {
    name: 'p37-order-fraud-skipped',
    screen: 'p37-order-fraud-skipped',
    device: 'phone',
    language: 'bn',
    path: '/orders/o-47',
    state: { phase7: { fraud: { order: { state: 'skipped', reason: 'below_minimum' } } } },
  },
  {
    name: 'p37-order-fraud-staff',
    screen: 'p37-order-fraud-staff',
    device: 'phone',
    language: 'bn',
    path: '/orders/o-47',
    state: { ...P37_CHECKED, isOwner: false, permissions: ['orders:read', 'orders:manage'] },
  },
  {
    name: 'p37-new-fraud-ask',
    screen: 'p37-new-fraud-ask',
    device: 'phone',
    language: 'bn',
    path: '/orders/new',
    then: typePhone('1711 234 567'),
  },
  {
    name: 'p37-new-fraud',
    screen: 'p37-new-fraud',
    device: 'desktop',
    language: 'en',
    path: '/orders/new',
    state: { phase7: { fraud: { latest: { '01711234567': { minutesAgo: 1 } } } } },
    then: typePhone('1711 234 567'),
  },
  {
    name: 'p37-cust-fraud-none',
    screen: 'p37-cust-fraud-none',
    device: 'desktop',
    language: 'en',
    path: '/customers/c-nusrat',
  },
  {
    name: 'p37-fraud-rule',
    screen: 'p37-fraud-rule',
    device: 'phone',
    language: 'bn',
    path: '/settings/fraud-checks',
  },
  {
    name: 'p37-fraud-rule',
    screen: 'p37-fraud-rule',
    device: 'desktop',
    language: 'en',
    path: '/settings/fraud-checks',
  },
  { name: 'p37-read', screen: 'p37-read', device: 'phone', language: 'bn', path: '/orders/new' },
  { name: 'p37-read', screen: 'p37-read', device: 'desktop', language: 'en', path: '/orders/new' },
  {
    name: 'p37-read-done',
    screen: 'p37-read-done',
    device: 'phone',
    language: 'en',
    path: '/orders/new',
    then: async (page) => {
      const card = page.getByRole('main');
      await card
        .getByRole('textbox', { name: "From the customer's message" })
        .fill(
          'Hi, I want to order. Name Sadia Islam, phone 01812-445566. Address House 14, Road 2, next to Fatulla bazar, Narayanganj. Please deliver after evening.',
        );
      await card.getByRole('button', { name: 'Read the details' }).click();
      await page.waitForTimeout(400);
    },
  },
  {
    name: 'p37-addons',
    screen: 'p37-addons',
    device: 'desktop',
    language: 'en',
    path: '/addons',
    state: { phase7: { readsOffered: true } },
  },
  {
    name: 'p37-usage',
    screen: 'p37-usage',
    device: 'phone',
    language: 'bn',
    path: '/usage',
    state: { phase7: { reads: { used: 57 }, readsOffered: true } },
  },
  {
    name: 'p37-o-cancel',
    screen: 'p37-o-cancel',
    device: 'phone',
    language: 'bn',
    path: '/orders/o-47',
    then: orderMenu('অর্ডার ক্যানসেল'),
  },
  {
    name: 'p37-o-sms',
    screen: 'p37-o-sms',
    device: 'desktop',
    language: 'en',
    path: '/orders/o-47',
    scroll: /SMS on this order/,
  },
  {
    name: 'p37-balance',
    screen: 'p37-balance',
    device: 'desktop',
    language: 'en',
    path: '/balance',
  },
];

const PAIRS: Pair[] = [
  ...PAYMENTS_AND_PHONES,
  ...COURIERS,
  ...P37,
  { name: 'home', screen: 'home', device: 'phone', language: 'bn', path: '' },
  { name: 'home', screen: 'home', device: 'tablet', language: 'bn', path: '' },
  { name: 'home', screen: 'home', device: 'desktop', language: 'en', path: '' },
  // The credit icon (the owner 2026-12-12: "use two coin icon as credit", docs/CREDIT-ICON.md option B): the pill, Home's
  // tile and the credit page's total and history, beside the sketch's `ci-*-b`.
  { name: 'ci-pill-b', screen: 'ci-pill-b', device: 'desktop', language: 'bn', path: '' },
  { name: 'ci-home-b', screen: 'ci-home-b', device: 'phone', language: 'bn', path: '' },
  {
    name: 'ci-credit-b',
    screen: 'ci-credit-b',
    device: 'desktop',
    language: 'bn',
    path: '/balance',
  },
  {
    name: 'home-day-one',
    screen: 'home',
    device: 'phone',
    language: 'bn',
    path: '',
    shop: NEW_SHOP,
  },
  {
    name: 'home-day-one',
    screen: 'home',
    device: 'desktop',
    language: 'bn',
    path: '',
    shop: NEW_SHOP,
  },
  // Batch 4 (the owner, 2026-12-02): a new shop with no WhatsApp is offered the owner's phone with one tap.
  {
    name: 'wa-home-step',
    screen: 'wa-home-step',
    device: 'phone',
    language: 'bn',
    path: '',
    shop: {
      drawn: 'new',
      state: {
        ...DAY_ONE,
        home: {
          ...DAY_ONE.home,
          checklist: {
            ...(DAY_ONE.home?.checklist as Record<string, unknown>),
            whatsapp: false,
            whatsappOffer: '01711234567',
          },
        },
      },
    },
  },
  ...ORDERS,
  ...NEW_ORDER,
  ...CUSTOMERS,
  ...TAX_ADDONS_STOCK,
  ...PAYMENT_METHODS,
  ...COMBO_EDITOR,
  ...SALES,
  {
    name: 'plus',
    screen: 'plus',
    device: 'phone',
    language: 'bn',
    path: '/orders',
    then: async (page) => {
      await page.getByRole('button', { name: 'নতুন' }).click();
    },
  },
  { name: 'shop-chrome', screen: 'products', device: 'desktop', language: 'bn', path: '/products' },
];

const click = (name: string | RegExp) => async (page: Page) => {
  await page.getByRole('button', { name }).click();
  await page.waitForTimeout(300);
};
const GROWTH_SHOP: ShopState = {
  money: {
    plan: GROWTH,
    over: [
      { key: 'products', used: 340, limit: 100 },
      { key: 'staff', used: 4, limit: 2 },
    ],
  },
};
const PAYG_SHOP: ShopState = { state: 'pay_as_you_go' };

// TENANT-DASHBOARD-DESIGN §7.12 and §7.20, Slice 11.5b: Plan with its sheets and banners, the pay-as-you-go page, and
// the two pages without a shell, each in the state the prototype draws.
const MONEY: Pair[] = [
  { name: 'plan', screen: 'plan', device: 'phone', language: 'bn', path: '/plan' },
  { name: 'plan', screen: 'plan', device: 'tablet', language: 'bn', path: '/plan' },
  { name: 'plan', screen: 'plan', device: 'desktop', language: 'en', path: '/plan' },
  {
    name: 'plan-trial',
    screen: 'plan',
    device: 'phone',
    language: 'bn',
    path: '/plan',
    shop: NEW_SHOP,
  },
  {
    name: 'paysheet',
    screen: 'paysheet',
    device: 'phone',
    language: 'bn',
    path: '/plan',
    then: click('৳449 দিয়ে রিনিউ করুন'),
  },
  {
    name: 'upgrade',
    screen: 'upgrade',
    device: 'phone',
    language: 'bn',
    path: '/plan',
    then: click('আপগ্রেড · ৳400 দিতে হবে'),
  },
  {
    name: 'upgrade-amount-changed',
    screen: 'upgrade-amount-changed',
    device: 'phone',
    language: 'bn',
    path: '/plan',
    state: { money: { amountChangedTo: '415.00' } },
    then: async (page) => {
      await click('আপগ্রেড · ৳400 দিতে হবে')(page);
      await click('40,000 ক্রেডিট দিয়ে দিন')(page);
    },
  },
  {
    name: 'downgrade',
    screen: 'downgrade',
    device: 'phone',
    language: 'bn',
    path: '/plan',
    state: GROWTH_SHOP,
    // OVER-QUOTA-ORDERS-DESIGN OQ-D3: the smaller plan's button names where it goes (`oq-down`); its sheet is the same
    // sheet, its over-limit list now the extra's box (OQ-D1).
    then: click('মেয়াদ শেষে Starter-এ যান'),
  },
  {
    name: 'stop',
    screen: 'sh-cancel',
    device: 'phone',
    language: 'bn',
    path: '/plan',
    then: async (page) => {
      await page.getByText('সাবস্ক্রিপশন বন্ধ করতে চান?').click();
      await click('মেয়াদ শেষে ক্যানসেল')(page);
    },
  },
  {
    name: 'plan-cancelled',
    screen: 'plan-cancelled',
    device: 'phone',
    language: 'bn',
    path: '/plan',
    state: { money: { cancelled: true } },
  },
  {
    name: 'plan-downgrade-scheduled',
    screen: 'plan-downgrade-scheduled',
    device: 'phone',
    language: 'bn',
    path: '/plan',
    state: {
      money: {
        plan: GROWTH,
        scheduled: { kind: 'downgrade', targetPlanId: STARTER },
        over: [
          { key: 'products', used: 340, limit: 100 },
          { key: 'storage_mb', used: 2970, limit: 2048 },
        ],
      },
    },
  },
  {
    name: 'downgrade-checklist',
    screen: 'downgrade-checklist',
    device: 'phone',
    language: 'bn',
    path: '/plan',
    state: {
      money: {
        checklist: {
          downgradedAt: new Date(Date.now() - 20 * 24 * 3600 * 1000).toISOString(),
          endsAt: new Date(Date.now() + 10 * 24 * 3600 * 1000).toISOString(),
          finalWarningAt: null,
          items: [
            { key: 'products', used: 340, limit: 100, fixed: false },
            { key: 'storage_mb', used: 2662, limit: 2048, fixed: false },
            { key: 'staff', used: 2, limit: 2, fixed: true },
          ],
        },
      },
    },
  },
  {
    name: 'plan-payg',
    screen: 'plan-payg',
    device: 'phone',
    language: 'bn',
    path: '/plan',
    state: PAYG_SHOP,
  },
  {
    name: 'plan-payg',
    screen: 'plan-payg',
    device: 'desktop',
    language: 'en',
    path: '/plan',
    state: PAYG_SHOP,
  },
  {
    name: 'close-shop',
    screen: 'sh-close-shop',
    device: 'phone',
    language: 'bn',
    path: '/plan',
    state: PAYG_SHOP,
    then: async (page) => {
      await page.getByText('শপ বন্ধ করা').click();
      await click('শপ বন্ধ করুন')(page);
    },
  },
  {
    name: 'renew',
    screen: 'renew',
    device: 'phone',
    language: 'bn',
    path: '/renew',
    state: { state: 'locked', periodEndDays: -9 },
  },
  {
    name: 'renew-archived',
    screen: 'renew-archived',
    device: 'phone',
    language: 'bn',
    path: '/renew',
    state: { state: 'archived', periodEndDays: -20, money: { deletesInDays: 40 } },
  },
  {
    name: 'renew-archived',
    screen: 'renew-archived',
    device: 'phone',
    language: 'en',
    path: '/renew',
    state: { state: 'archived', periodEndDays: -20, money: { deletesInDays: 40 } },
  },
  {
    name: 'unavailable',
    screen: 'unavailable',
    device: 'phone',
    language: 'bn',
    path: '',
    state: { money: { suspended: true } },
  },
  ...balanceAndBilling(),
  ...usagePairs(),
  ...addonPairs(),
  ...menuPairs(),
  ...teamPairs(),
  ...settingsPairs(),
  ...productPairs(),
];

/**
 * Products (§7.3, Slice 11.7a): the list, the category filter, a filtered list, nothing matching, more than 20,
 * Archived, the limit before typing, and a new shop's empty list (Part 13 for the states the earlier parts left undrawn).
 */
function productPairs(): Pair[] {
  const one = (
    name: string,
    path: string,
    more: Partial<Pair> = {},
    device: Device = 'phone',
    language: Language = 'bn',
  ): Pair => ({ name, screen: name, device, language, path, ...more });
  const full: ShopState = {
    products: { ...manyProducts(6), limit: 6 },
    money: { usage: { used: { products: 6 }, limits: { products: 6 } } },
  };
  return [
    one('products', '/products'),
    one('products', '/products', {}, 'desktop', 'en'),
    one('sh-products-filter', '/products', {
      then: async (page) => {
        await page.getByRole('button', { name: 'ক্যাটাগরি দিয়ে ফিল্টার' }).click();
      },
    }),
    one('products-filtered', '/products?cat=c-tshirts'),
    one('products-none', `/products?q=${encodeURIComponent('পাঞ্জাবি')}&seg=low`),
    one('products-none', '/products?q=panjabi&seg=low', {}, 'desktop', 'en'),
    one('products-more', '/products', { state: { products: manyProducts(46) } }),
    one('products-archived', '/products?seg=archived'),
    one('products-limit-now', '/products?limit=true', { state: full }),
    one('products-limit-now', '/products?limit=true', { state: full }, 'desktop', 'en'),
    {
      ...one('products', '/products', {
        shop: { drawn: 'new', state: { ...DAY_ONE, products: { limit: 20, products: [] } } },
      }),
      name: 'products-new',
    },
    ...editorPairs(),
    ...variantPairs(),
    ...stockPairs(),
    ...openingPairs(),
    ...stockCardPairs(),
    ...stockPagePairs(),
    ...stockCheckPairs(),
    ...expiringPairs(),
    ...purchasePairs(),
    ...deliveryPairs(),
    ...categoryPairs(),
    ...attributePairs(),
  ];
}

/**
 * Attributes and option sets (§7.6, Slice 11.8, Part 19): the page with the retired ones last, New attribute, a library
 * attribute's sheet, the shop's own with a retired option, one option's step, Option sets and New set.
 */
function attributePairs(): Pair[] {
  const one = (
    name: string,
    more: Partial<Pair> = {},
    device: Device = 'phone',
    language: Language = 'bn',
  ): Pair => ({
    name,
    screen: name,
    device,
    language,
    path: '/attributes',
    state: { products: sketchedAttributes(language) },
    ...more,
  });
  const main = (page: Page) => page.getByRole('main');
  const sheet = (page: Page) => page.getByRole('dialog').last();
  const open = (name: string) => async (page: Page) => {
    await main(page)
      .getByRole('button', { name: new RegExp(`^${name}`) })
      .first()
      .click();
  };
  return [
    one('attributes'),
    one('attributes', {}, 'desktop', 'en'),
    one('sh-attr-new', {
      then: async (page) => {
        await main(page).getByRole('button', { name: 'নতুন অ্যাট্রিবিউট' }).click();
      },
    }),
    one('sh-attr-library', { then: open('সাইজ') }),
    one('sh-attr-edit-retired', { then: open('সুতির ধরন') }),
    one('sh-attr-edit-retired', { then: open('Cotton type') }, 'phone', 'en'),
    one('sh-attr-option', {
      then: async (page) => {
        await open('সুতির ধরন')(page);
        await sheet(page).getByRole('button', { name: 'লিনেন এডিট' }).click();
      },
    }),
    one('option-sets', { path: '/attributes/option-sets' }),
    one('sh-optset-new', {
      path: '/attributes/option-sets',
      then: async (page) => {
        await main(page).getByRole('button', { name: 'নতুন সেট' }).click();
        await sheet(page).getByLabel('সেটের নাম').fill('বাচ্চাদের সাইজ');
        for (const value of ['2–3', '4–5', '6–7', '8–9']) {
          await sheet(page).getByLabel('অপশন যোগ').fill(value);
          await sheet(page).getByLabel('অপশন যোগ').press('Enter');
        }
        await sheet(page).getByLabel('অপশন যোগ').fill('10–11');
      },
    }),
  ];
}

/**
 * Categories (§7.5, Slice 11.8, the prototype's categories flow and Part 19's chart): the tree, a new shop's suggestions,
 * one added and one deleted, the ⋯ menu, New category and Add a sub-category with where it sits, a category's sheet with
 * its suggestions and its own chart, and the three ways a delete goes.
 */
function categoryPairs(): Pair[] {
  const one = (
    name: string,
    more: Partial<Pair> = {},
    device: Device = 'phone',
    language: Language = 'bn',
  ): Pair => ({ name, screen: name, device, language, path: '/categories', ...more });
  const main = (page: Page) => page.getByRole('main');
  const sheet = (page: Page) => page.getByRole('dialog').last();
  // The prototype's `CAT_ROWS`: each row's products, Kids behaving like clothing with Size and Colour suggested and its
  // own chart, Accessories hidden.
  const drawn: ProductsFixture = {
    ...drawnProducts(),
    categoryState: {
      'c-tshirts': { productCount: 3 },
      'c-men': { productCount: 2 },
      'c-women': { productCount: 1 },
      'c-jackets': { productCount: 2 },
      'c-sarees': { productCount: 1 },
      'c-kids': { productCount: 1, behavesLike: 'clothing', suggested: ['a-1', 'a-2'] },
      'c-accessories': { productCount: 1, visible: false },
    },
    charts: {
      'c-kids': [
        ['', 'বুক', 'লম্বা'],
        ['2–3', '22', '16'],
        ['4–5', '24', '18'],
        ['6–7', '26', '20'],
      ],
    },
  };
  // Each pair its own copy: `categories-deleted` deletes Kids, which a later pair in the same worker still opens.
  const state = (fixture: ProductsFixture = drawn) => ({
    state: { products: structuredClone(fixture) },
  });
  const menu = (name: string) => async (page: Page) => {
    await main(page)
      .getByRole('button', { name: `${name}: আরও` })
      .click();
  };
  const edit = (name: string) => async (page: Page) => {
    await main(page)
      .getByRole('button', { name: new RegExp(`^${name}`) })
      .first()
      .click();
  };
  const remove = (name: string) => async (page: Page) => {
    await menu(name)(page);
    await sheet(page).getByRole('button', { name: 'ক্যাটাগরি ডিলিট' }).click();
  };
  const seeds = [
    'টি-শার্ট',
    'শার্ট',
    'পাঞ্জাবি',
    'শাড়ি',
    'থ্রি-পিস',
    'জিন্স',
    'কিডস',
    'অ্যাক্সেসরিজ',
  ];
  return [
    one('categories', state()),
    one('categories', state(), 'desktop', 'en'),
    {
      ...one('categories', {
        shop: {
          drawn: 'new',
          state: {
            ...DAY_ONE,
            products: {
              products: [],
              limit: 20,
              categories: [],
              defaults: { suggestedCategories: seeds },
            },
          },
        },
      }),
      name: 'categories-new',
    },
    one('categories-seeded', {
      shop: {
        drawn: 'new',
        state: {
          ...DAY_ONE,
          products: {
            products: [],
            limit: 20,
            categories: [],
            defaults: { suggestedCategories: seeds },
          },
        },
      },
      then: async (page) => {
        await main(page).getByRole('button', { name: 'এই 8টি যোগ করুন' }).click();
        await page.waitForTimeout(600);
      },
    }),
    one('categories-added', {
      ...state(),
      then: async (page) => {
        await main(page).getByRole('button', { name: 'ক্যাটাগরি যোগ' }).first().click();
        await sheet(page).getByLabel('নাম', { exact: true }).fill('শার্ট');
        await sheet(page).getByRole('button', { name: 'সেভ করুন' }).click();
      },
    }),
    one('categories-deleted', {
      ...state(),
      then: async (page) => {
        await remove('কিডস')(page);
        await page.getByRole('button', { name: 'প্রোডাক্ট সরিয়ে ডিলিট করুন' }).click();
      },
    }),
    one('sh-category-menu', { ...state(), then: menu('কিডস') }),
    one('sh-category-new', {
      ...state(),
      then: async (page) => {
        await main(page).getByRole('button', { name: 'ক্যাটাগরি যোগ' }).first().click();
        await sheet(page).getByLabel('নাম', { exact: true }).fill('শার্ট');
      },
    }),
    one('sh-category-sub', {
      ...state(),
      then: async (page) => {
        await menu('টি-শার্ট')(page);
        await sheet(page).getByRole('button', { name: 'সাব-ক্যাটাগরি যোগ' }).click();
      },
    }),
    one('sh-category-edit', { ...state(), then: edit('কিডস') }),
    one('sh-category-edit', { ...state(), then: edit('Kids') }, 'desktop', 'en'),
    one('sh-category-parent', {
      ...state(),
      then: async (page) => {
        await edit('কিডস')(page);
        await sheet(page)
          .getByRole('button', { name: /^Parent|^প্যারেন্ট|^কোথায়/ })
          .click();
      },
    }),
    one('sh-category-attrs', {
      ...state(),
      then: async (page) => {
        await edit('কিডস')(page);
        await sheet(page).getByRole('button', { name: 'অ্যাট্রিবিউট যোগ করুন' }).click();
      },
    }),
    one('sh-category-chart-19', {
      ...state(),
      then: async (page) => {
        await edit('কিডস')(page);
        await sheet(page)
          .getByRole('button', { name: / এডিট$/ })
          .click();
      },
    }),
    one('sh-category-delete', { ...state(), then: remove('কিডস') }),
    one('sh-category-delete-children', { ...state(), then: remove('টি-শার্ট') }),
    one('sh-category-delete-empty', {
      ...state({
        ...drawn,
        categoryState: { ...drawn.categoryState, 'c-accessories': { productCount: 0 } },
      }),
      then: remove('অ্যাক্সেসরিজ'),
    }),
  ];
}

/**
 * The Stock card over a saved product (§7.4, Slice 11.7c step 3, the Stock sheets and Part 18): a phone's card and
 * table, Add stock with and without IMEIs, Stock history with its variant picked and the picker, Batches and a
 * write-off, IMEI / serials with Fix, and Add serials.
 */
/**
 * Stock (§7.7, Slice 11.9, the prototype's `stock` and Part 20): the page with its figures, someone who may only look,
 * nothing low, the fine ones opened; a row's own sheet on a plain, a batch-kept and a serial-numbered product; Edit stock
 * plain, down from a batch, up into a new one and down naming the IMEIs; Average cost; Add stock's product pick.
 */
function stockPagePairs(): Pair[] {
  const one = (
    name: string,
    more: Partial<Pair> = {},
    device: Device = 'phone',
    language: Language = 'bn',
  ): Pair => ({
    name,
    screen: name,
    device,
    language,
    path: '/stock',
    state: { products: stockShop(language) },
    ...more,
  });
  const main = (page: Page) => page.getByRole('main');
  const sheet = (page: Page) => page.getByRole('dialog').last();
  const row = (name: RegExp) => async (page: Page) => {
    await main(page).getByRole('button', { name }).first().click();
  };
  const edit = (name: string) => async (page: Page) => {
    await main(page)
      .getByRole('button', { name: `এডিট: ${name}`, exact: true })
      .click();
  };
  const reason = async (page: Page, word: string) => {
    await sheet(page).getByRole('button', { name: word }).click();
  };
  // The face cream alone, its stock fine, so its row is in "Stock is fine", opened first.
  const cream = {
    products: {
      ...creamShop(),
      products: creamShop().products.filter((each) => each.id === 'p-fc'),
    },
  };
  const fine = async (page: Page) => {
    await main(page)
      .getByRole('button', { name: /স্টক ঠিক আছে/ })
      .click();
  };
  return [
    one('stock'),
    one('stock', {}, 'desktop', 'en'),
    one('stock', {}, 'tablet', 'bn'),
    one('stock-staff', {
      state: {
        products: stockShop('bn'),
        isOwner: false,
        permissions: ['inventory:read', 'products:read'],
      },
    }),
    one('stock-low-none', {
      path: '/stock?seg=low',
      state: {
        products: {
          ...stockShop('bn'),
          products: stockShop('bn').products.filter((each) =>
            ['p-3', 'p-5', 'p-6'].includes(each.id),
          ),
        },
      },
    }),
    one('stock-fine-open', {
      then: async (page) => {
        await main(page)
          .getByRole('button', { name: /স্টক ঠিক আছে/ })
          .click();
      },
    }),
    one('stock-row-sheet', { then: row(/^M স্টক কম/) }),
    one('stock-row-sheet', { then: row(/^M Low stock/) }, 'phone', 'en'),
    one('stock-row-sheet-batch', {
      state: cream,
      then: async (page) => {
        await fine(page);
        await row(/^— /)(page);
      },
    }),
    one('stock-row-sheet-serial', {
      state: { products: galaxyShop('bn', 2) },
      then: row(/^128 GB · কালো/),
    }),
    one('stock-edit', {
      then: async (page) => {
        await edit('ডেনিম জ্যাকেট · M')(page);
        await sheet(page).getByLabel('এখন কত আছে?').fill('4');
        await reason(page, 'নষ্ট / হারিয়েছে');
      },
    }),
    one('stock-edit-down-batch', {
      state: cream,
      then: async (page) => {
        await fine(page);
        await edit('Face cream 50 ml')(page);
        await sheet(page).getByLabel('এখন কত আছে?').fill('37');
        await reason(page, 'নষ্ট / হারিয়েছে');
      },
    }),
    one('stock-edit-up-batch', {
      state: cream,
      then: async (page) => {
        await fine(page);
        await edit('Face cream 50 ml')(page);
        await sheet(page).getByLabel('এখন কত আছে?').fill('45');
        await reason(page, 'নতুন মাল এসেছে');
        await sheet(page).getByLabel('ব্যাচ কোড (অপশনাল)').fill('FC-1209');
        await sheet(page).getByLabel('মেয়াদ (অপশনাল)').fill('2027-06-30');
      },
    }),
    one('stock-edit-down-serial', {
      state: { products: galaxyShop('bn') },
      then: async (page) => {
        await edit('Galaxy A15 · 128 GB · কালো')(page);
        await sheet(page).getByLabel('এখন কত আছে?').fill('3');
        await reason(page, 'নষ্ট / হারিয়েছে');
        await sheet(page).getByRole('checkbox').nth(1).check();
        await sheet(page).getByRole('checkbox').nth(3).check();
      },
    }),
    one('sh-cost', {
      then: async (page) => {
        await row(/^M স্টক কম/)(page);
        await sheet(page)
          .getByRole('button', { name: /^গড় খরচ/ })
          .click();
      },
    }),
    one('stock-add-pick', {
      then: async (page) => {
        await page.getByRole('button', { name: 'স্টক যোগ', exact: true }).click();
      },
    }),
  ];
}

/**
 * Stock checks (§7.8, Slice 11.9, the prototype's `stock-checks`, `stock-check`, `stock-check-detail` and Part 20): the
 * list and its empty state, a new check before and after picking, the pick sheet both ways, counting with a note,
 * batch by batch with an IMEI short, the IMEI not found, and one saved check.
 */
function stockCheckPairs(): Pair[] {
  const one = (name: string, path: string, more: Partial<Pair> = {}): Pair => ({
    name,
    screen: name,
    device: 'phone',
    language: 'bn',
    path,
    state: { products: stockShop('bn') },
    ...more,
  });
  const main = (page: Page) => page.getByRole('main');
  const sheet = (page: Page) => page.getByRole('dialog').last();
  const pick = async (page: Page, names: string[]) => {
    await main(page).getByRole('button', { name: 'প্রোডাক্ট বা ক্যাটাগরি সিলেক্ট করুন' }).click();
    for (const name of names) await sheet(page).getByRole('checkbox', { name }).check();
  };
  const count = async (page: Page) => {
    await sheet(page)
      .getByRole('button', { name: /লাইন গুনুন$/ })
      .click();
  };
  const type = async (page: Page, name: string | RegExp, value: string) => {
    await main(page)
      .getByRole('textbox', { name: typeof name === 'string' ? `${name}: গুনে পেলাম` : name })
      .fill(value);
  };
  const denim = async (page: Page) => {
    await pick(page, ['ডেনিম জ্যাকেট', 'কটন টি-শার্ট']);
    await count(page);
    for (const [size, value] of [
      ['S', '3'],
      ['M', '4'],
      ['L', '14'],
      ['XL', '8'],
    ] as const) {
      await type(page, `ডেনিম জ্যাকেট · ${size}`, value);
    }
  };
  // The face cream with its three batches, and the Galaxy with five IMEIs.
  const kept = {
    products: {
      ...creamShop(),
      products: [
        ...creamShop().products.filter((each) => each.id === 'p-fc'),
        ...galaxyShop('bn').products,
      ],
    },
  };
  const batches = async (page: Page) => {
    await pick(page, ['Face cream 50 ml', 'Galaxy A15']);
    await count(page);
    await type(page, /^FC-0702/, '3');
    await type(page, /^FC-0921/, '11');
    await type(page, /^FC-1102/, '24');
    await type(page, 'Galaxy A15 · 128 GB · কালো', '4');
  };
  return [
    one('stock-checks', '/stock/checks'),
    one('stock-checks-empty', '/stock/checks', {
      state: { products: { ...stockShop('bn'), checks: [] } },
    }),
    one('stock-check-start', '/stock/checks/new'),
    one('stock-check-pick', '/stock/checks/new', {
      then: async (page) => {
        await pick(page, ['ডেনিম জ্যাকেট', 'কটন টি-শার্ট', 'কিডস ফ্রক']);
      },
    }),
    one('stock-check-pick-category', '/stock/checks/new', {
      then: async (page) => {
        await pick(page, []);
        await sheet(page).getByRole('radio', { name: 'ক্যাটাগরি' }).click();
        await sheet(page)
          .getByRole('radio', { name: /^টি-শার্ট/ })
          .click();
      },
    }),
    one('stock-check', '/stock/checks/new', { then: denim }),
    one('stock-check-note', '/stock/checks/new', { then: denim }),
    one('stock-check-batches', '/stock/checks/new', { state: kept, then: batches }),
    one('sh-check-missing', '/stock/checks/new', {
      state: kept,
      then: async (page) => {
        await batches(page);
        await main(page)
          .getByRole('button', { name: 'যেটা পাওয়া যায়নি, তার IMEI সিলেক্ট করুন' })
          .click();
        await sheet(page).getByRole('checkbox').nth(2).check();
      },
    }),
    one('stock-check-detail', '/stock/checks/sc-12'),
    // Design v3.10: its number in the desktop header.
    one('stock-check-detail', '/stock/checks/sc-12', {
      device: 'desktop',
      language: 'en',
      state: { products: stockShop('en') },
    }),
  ];
}

/**
 * Expiring and Stock value (§7.9 and §7.22, Slice 11.9, the prototype's `expiring`, `sh-writeoff`, `stock-value` and
 * Part 20's `expiring-empty`): the batches expiring then expired, a write-off, nothing expiring, and the stock's value
 * with this month's losses.
 */
function expiringPairs(): Pair[] {
  const one = (
    name: string,
    path: string,
    more: Partial<Pair> = {},
    device: Device = 'phone',
    language: Language = 'bn',
  ): Pair => ({
    name,
    screen: name,
    device,
    language,
    path,
    state: { products: expiringShop() },
    ...more,
  });
  return [
    one('expiring', '/stock/expiring'),
    one('expiring-empty', '/stock/expiring', { state: { products: stockShop('bn') } }),
    one('sh-writeoff', '/stock/expiring', {
      name: 'sh-writeoff-expiring',
      then: async (page) => {
        await page
          .getByRole('main')
          .getByRole('button', { name: /^রাইট-অফ/ })
          .click();
      },
    }),
    one('stock-value', '/stock/value', { state: { products: stockShop('bn') } }),
    one('stock-value', '/stock/value', { state: { products: stockShop('en') } }, 'desktop', 'en'),
  ];
}

/**
 * Purchases and suppliers (§7.21, Slice 11.10, the prototype's purchasing screens and Part 21): Open, All, none yet and
 * for staff; Order from supplier with its supplier typed, Add item and its variants; a draft, a placed purchase being
 * changed, partly received, rejected in full, received, closed short and cancelled; It arrived, a delivery, the
 * confirms; Suppliers, archived, none yet and their sheets; and a variant's purchases from its Stock row.
 */
function purchasePairs(): Pair[] {
  const shop = (language: Language) => ({
    ...stockShop(language),
    purchasing: {
      suppliers: drawnSuppliers(),
      purchases: [...drawnPurchases(language), ...otherStates(language)],
    },
  });
  const one = (
    name: string,
    path: string,
    more: Partial<Pair> = {},
    device: Device = 'phone',
    language: Language = 'bn',
  ): Pair => ({
    name,
    screen: name,
    device,
    language,
    path,
    state: { products: shop(language) },
    ...more,
  });
  const staff = { isOwner: false, permissions: ['inventory:read', 'products:read'] };
  const none = { ...stockShop('bn'), purchasing: { suppliers: [], purchases: [] } };
  const main = (page: Page) => page.getByRole('main');
  const sheet = (page: Page) => page.getByRole('dialog').last();
  const ordering = async (page: Page) => {
    await main(page).getByRole('button', { name: 'সাপ্লায়ারকে অর্ডার' }).first().click();
  };
  const adding = async (page: Page) => {
    await ordering(page);
    await sheet(page).getByRole('button', { name: 'আইটেম যোগ' }).click();
  };
  const press = (name: string | RegExp) => async (page: Page) => {
    await main(page).getByRole('button', { name }).first().click();
  };
  // PO-0007 with the face cream and a Galaxy A15 added, as Part 21's `sh-receive-full` draws its three kinds of item.
  const kept = () => {
    const base = shop('bn');
    const seven = base.purchasing.purchases.find((each) => each.id === 'po-7');
    if (seven) {
      seven.items = [
        { id: 'po-7-i1', variantId: 'p-1-v2', ordered: 20, received: 0, unitCost: '280.00' },
        { id: 'po-7-fc', variantId: 'p-fc-v1', ordered: 24, received: 0, unitCost: '310.00' },
        { id: 'po-7-gx', variantId: 'p-ga-v1', ordered: 5, received: 0, unitCost: null },
      ];
    }
    return {
      ...base,
      products: [
        ...base.products,
        ...creamShop().products.filter((each) => each.id === 'p-fc'),
        ...galaxyShop('bn').products,
      ],
    };
  };
  return [
    one('purchases-21', '/purchases'),
    one('purchases-21', '/purchases', {}, 'desktop', 'en'),
    one('purchases-all-21', '/purchases?seg=all'),
    one('purchases-empty', '/purchases', { state: { products: none } }),
    one('purchases-staff', '/purchases', { state: { products: shop('bn'), ...staff } }),
    one('purchase-new', '/purchases', { then: ordering }),
    one('sh-po-supplier', '/purchases', {
      then: async (page) => {
        await ordering(page);
        await sheet(page).getByLabel('সাপ্লায়ার').fill('রহ');
      },
    }),
    one('sh-po-add-item', '/purchases', { then: adding }),
    one('sh-po-add-sizes', '/purchases', {
      then: async (page) => {
        await adding(page);
        await sheet(page)
          .getByRole('button', { name: /^কটন টি-শার্ট/ })
          .click();
        for (const size of ['M', 'L', 'XL']) {
          await sheet(page)
            .getByRole('checkbox', { name: new RegExp(`^${size} · কালো`) })
            .check();
        }
      },
    }),
    one('purchase-draft', '/purchases/po-draft'),
    one('sh-delete-draft', '/purchases/po-draft', { then: press('ড্রাফট ডিলিট করুন') }),
    one('purchase-edit-placed', '/purchases/po-7'),
    one('purchase-edit-placed', '/purchases/po-7', {}, 'desktop', 'en'),
    one('sh-cancel-purchase', '/purchases/po-7', { then: press('অর্ডার ক্যানসেল') }),
    one('sh-receive-full', '/purchases/po-7', {
      state: { products: kept() },
      then: async (page) => {
        await press('মাল এসেছে')(page);
        const first = sheet(page).locator('div.rounded-card').first();
        await first.getByLabel('নিয়েছেন').fill('18');
        await first.getByLabel('ফেরত').fill('2');
        const cream = sheet(page).locator('div.rounded-card').nth(1);
        await cream.getByLabel('ব্যাচ কোড').fill('FC-1209');
        await cream.getByLabel('মেয়াদ').fill('2027-06-30');
      },
    }),
    one('purchase-partial', '/purchases/po-6'),
    one('sh-delivery', '/purchases/po-6', { then: press(/^40 পিস নেওয়া/) }),
    one('sh-close-short', '/purchases/po-6', { then: press('কম মালে বন্ধ করুন') }),
    one('purchase-rejected-only', '/purchases/po-9'),
    one('purchase-received', '/purchases/po-5'),
    one('purchase-closed', '/purchases/po-4'),
    one('purchase-cancelled', '/purchases/po-3'),
    one('purchase-staff', '/purchases/po-6', { state: { products: shop('bn'), ...staff } }),
    one('suppliers', '/purchases/suppliers'),
    one('sh-supplier', '/purchases/suppliers', { then: press(/রহিম ট্রেডার্স/) }),
    one('sh-supplier-new', '/purchases/suppliers', { then: press('নতুন সাপ্লায়ার') }),
    one('suppliers-archived', '/purchases/suppliers?archived=1'),
    one('suppliers-empty', '/purchases/suppliers', { state: { products: none } }),
    one('stock-row-sheet-purchases', '/stock', {
      then: press(/^L স্টক/),
    }),
    one('sh-purchase-history', '/stock', {
      then: async (page) => {
        await press(/^L স্টক/)(page);
        await sheet(page)
          .getByRole('button', { name: /^কেনাকাটা/ })
          .click();
      },
    }),
  ];
}

/**
 * Delivery (§7.10, Slice 11.11, the prototype's `delivery`, `sh-homearea`, `sh-zone` and Part 22): the page, no delivery
 * outside, Check an address both ways, none of its own, the most there may be, look-only; a fixed zone renamed, the
 * shop's own thanas, a new zone with a thana moving, an area another zone holds, the picker and a district opened, a
 * delete asked and a zone still in use.
 */
function deliveryPairs(): Pair[] {
  const one = (
    name: string,
    more: Partial<Pair> = {},
    device: Device = 'phone',
    language: Language = 'bn',
  ): Pair => ({ name, screen: name, device, language, path: '/delivery', ...more });
  const main = (page: Page) => page.getByRole('main');
  const sheet = (page: Page) => page.getByRole('dialog').last();
  const changed = (change: (fixture: DeliveryFixture) => void) => {
    const fixture = drawnDelivery('bn');
    change(fixture);
    return { delivery: fixture };
  };
  const search = async (page: Page, typed: string) => {
    await sheet(page).getByRole('searchbox').fill(typed);
  };
  const check =
    (typed: string, row: string, field = /^জেলা ও থানা/) =>
    async (page: Page) => {
      await main(page).getByRole('button', { name: field }).click();
      await search(page, typed);
      await sheet(page).getByRole('button', { name: row }).click();
    };
  const addZone = async (page: Page) => {
    await main(page).getByRole('button', { name: 'জোন যোগ' }).first().click();
    await sheet(page).getByLabel('নাম').fill('ঢাকার আশপাশ');
    await sheet(page).getByLabel('ডেলিভারি চার্জ').fill('100');
    await sheet(page).getByRole('button', { name: 'জেলা, সিটি বা থানা যোগ' }).click();
  };
  const tick = async (page: Page, typed: string, row: RegExp) => {
    await search(page, typed);
    await sheet(page).getByRole('checkbox', { name: row }).check();
  };
  const ctg = async (page: Page) => {
    await main(page)
      .getByRole('button', { name: /^চট্টগ্রাম ও সিলেট/ })
      .click();
  };
  return [
    one('delivery'),
    one('delivery-22', { then: check('পাঁচ', 'পাঁচলাইশ · চট্টগ্রাম') }),
    one(
      'delivery-22',
      { then: check('panch', 'Panchlaish · Chattogram', /^District and thana/) },
      'desktop',
      'en',
    ),
    one('delivery-outside-off', {
      then: async (page) => {
        await main(page).getByRole('switch').click();
      },
    }),
    one(
      'delivery-check-nodelivery',
      { then: check('ruma', 'Ruma · Bandarban', /^District and thana/) },
      'desktop',
      'en',
    ),
    one('delivery-empty', {
      state: changed((fixture) => {
        fixture.zones = fixture.zones.filter((zone) => zone.isHome || zone.isFallback);
      }),
    }),
    one('delivery-full', {
      state: changed((fixture) => {
        fixture.maxZones = 4;
      }),
    }),
    one('delivery-staff', { state: { isOwner: false, permissions: ['products:read'] } }),
    one('sh-zone-rename', {
      then: async (page) => {
        await main(page)
          .getByRole('button', { name: /নাম বদলান$/ })
          .first()
          .click();
        await sheet(page).getByLabel('নাম').fill('ঢাকা মেট্রো');
      },
    }),
    one('sh-homearea', {
      then: async (page) => {
        await main(page)
          .getByRole('button', { name: /^আপনার এলাকা/ })
          .click();
      },
    }),
    one('sh-homearea-thanas', {
      then: async (page) => {
        await main(page)
          .getByRole('button', { name: /^আপনার এলাকা/ })
          .click();
        await sheet(page).getByRole('radio', { name: 'নিজের থানাগুলো' }).click();
        await sheet(page).getByRole('button', { name: 'থানা যোগ' }).click();
        await tick(page, 'মির', /^মিরপুর · ঢাকা/);
        await tick(page, 'পল্ল', /^পল্লবী · ঢাকা/);
        await tick(page, 'কাফ', /^কাফরুল · ঢাকা/);
        await sheet(page)
          .getByRole('button', { name: /এলাকা যোগ করুন$/ })
          .click();
      },
    }),
    one('sh-zone', { then: ctg }),
    one('sh-zone-new', {
      then: async (page) => {
        await addZone(page);
        await tick(page, 'সাভ', /^সাভার · ঢাকা/);
        await tick(page, 'বনা', /^বনানী · ঢাকা/);
        await sheet(page)
          .getByRole('button', { name: /এলাকা যোগ করুন$/ })
          .click();
      },
    }),
    one('sh-zone-taken', {
      state: changed((fixture) => {
        const zone = fixture.zones.find((each) => each.id === 'z-ctg');
        if (zone) zone.zillaIds = [4];
      }),
      then: ctg,
    }),
    one('sh-area-pick', {
      then: async (page) => {
        await addZone(page);
        // The drawing's matches for 'বান' are its English names' (Bandarban, Banani, Bandar, Banshkhali).
        await tick(page, 'ban', /^বনানী · ঢাকা/);
      },
    }),
    one('sh-area-district', {
      then: async (page) => {
        await addZone(page);
        await search(page, 'গাজী');
        await sheet(page)
          .getByRole('button', { name: /থানাগুলো$/ })
          .first()
          .click();
        await sheet(page)
          .getByRole('checkbox', { name: /^গাজীপুর সদর/ })
          .check();
        await sheet(page)
          .getByRole('checkbox', { name: /^শ্রীপুর/ })
          .check();
      },
    }),
    one('sh-zone-delete', {
      then: async (page) => {
        await ctg(page);
        await sheet(page).getByRole('button', { name: 'জোন ডিলিট' }).click();
      },
    }),
    one('sh-zone-in-use', {
      state: changed((fixture) => {
        fixture.holders = {
          'z-ctg': [
            { id: 'p-1', name: 'হিমায়িত মাছ', archived: false },
            { id: 'p-8', name: 'শুঁটকি', archived: true },
          ],
        };
      }),
      then: async (page) => {
        await ctg(page);
        await sheet(page).getByRole('button', { name: 'জোন ডিলিট' }).click();
        await sheet(page).getByRole('button', { name: 'জোন ডিলিট' }).click();
      },
    }),
  ];
}

function stockCardPairs(): Pair[] {
  const one = (
    name: string,
    path: string,
    more: Partial<Pair> = {},
    device: Device = 'phone',
    language: Language = 'bn',
  ): Pair => ({ name, screen: name, device, language, path, ...more });
  const main = (page: Page) => page.getByRole('main');
  const sheet = (page: Page) => page.getByRole('dialog').last();
  const card = (page: Page) => main(page).getByRole('region', { name: 'স্টক', exact: true });
  const tap = (name: string | RegExp) => async (page: Page) => {
    await card(page).getByRole('button', { name }).click();
  };
  const pick = async (page: Page, variant: RegExp) => {
    await sheet(page)
      .getByRole('button', { name: /^প্রোডাক্ট · ভ্যারিয়েন্ট/ })
      .click();
    await sheet(page).getByRole('radio', { name: variant }).click();
  };
  const noCamera = async (page: Page) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: undefined });
    });
  };
  const phones = { products: phoneShop() };
  /** A phone variant's serials, from its cell in the table (`pf-edit-mobile`). */
  const serialsOf128 = async (page: Page) => {
    await main(page).getByRole('button', { name: '128 GB-এর IMEI / সিরিয়াল' }).click();
  };
  return [
    one('pf-edit-mobile', '/products/p-ph/edit?full=1', { state: phones }, 'desktop', 'en'),
    one('stock-add', '/products/p-1/edit?full=1', {
      then: async (page) => {
        await tap('স্টক যোগ')(page);
        await pick(page, /^M · Black/);
        await sheet(page).getByLabel('পরিমাণ').fill('10');
        await sheet(page).getByLabel('প্রতি ইউনিটের দাম (অপশনাল)').fill('1250');
        await sheet(page).getByLabel('সাপ্লায়ার (অপশনাল)').fill('রহিম ট্রেডার্স');
      },
    }),
    one('stock-add-serials', '/products/p-ph/edit?full=1', {
      state: phones,
      before: noCamera,
      then: async (page) => {
        await tap('স্টক যোগ')(page);
        await sheet(page).getByLabel('পরিমাণ').fill('3');
        await sheet(page).getByLabel('প্রতি ইউনিটের দাম (অপশনাল)').fill('19800');
        await sheet(page).getByLabel('সাপ্লায়ার (অপশনাল)').fill('রহিম ট্রেডার্স');
        await sheet(page)
          .getByRole('button', { name: /^IMEI \/ সিরিয়াল/ })
          .click();
        await sheet(page).getByRole('tab', { name: 'টাইপ' }).click();
        for (const code of [SAMPLE_IMEIS[2] ?? '', SAMPLE_IMEIS[3] ?? '']) {
          await sheet(page).getByLabel('IMEI টাইপ করুন').fill(code);
          await sheet(page).getByLabel('IMEI টাইপ করুন').press('Enter');
        }
        await sheet(page).getByRole('button', { name: 'ঠিক আছে' }).click();
      },
    }),
    one('sh-history-product', '/products/p-1/edit?full=1', {
      then: async (page) => {
        await tap('স্টক হিস্ট্রি')(page);
        await pick(page, /^M · Black/);
      },
    }),
    one('sh-pick-variant', '/products/p-1/edit?full=1', {
      then: async (page) => {
        await tap('স্টক হিস্ট্রি')(page);
        await pick(page, /^M · Black/);
        await sheet(page)
          .getByRole('button', { name: /^প্রোডাক্ট · ভ্যারিয়েন্ট/ })
          .click();
      },
    }),
    one('sh-batches', '/products/p-fc/edit?full=1', {
      state: { products: creamShop() },
      then: tap('ব্যাচ'),
    }),
    one('sh-writeoff', '/products/p-fc/edit?full=1', {
      state: { products: creamShop() },
      then: async (page) => {
        await tap('ব্যাচ')(page);
        await sheet(page).getByRole('button', { name: 'রাইট-অফ' }).click();
      },
    }),
    one('sh-serials-product', '/products/p-ph/edit?full=1', { state: phones, then: serialsOf128 }),
    one('sh-serial-fix', '/products/p-ph/edit?full=1', {
      state: phones,
      then: async (page) => {
        await serialsOf128(page);
        await sheet(page)
          .getByRole('button', { name: `ঠিক করুন ${SAMPLE_IMEIS[0] ?? ''}` })
          .click();
      },
    }),
    one('sh-serials-missing', '/products/p-ph/edit?full=1', {
      state: phones,
      before: noCamera,
      then: async (page) => {
        await tap('বাকিগুলো দিন')(page);
        await sheet(page).getByRole('tab', { name: 'টাইপ' }).click();
        await sheet(page)
          .getByLabel('IMEI টাইপ করুন')
          .fill(SAMPLE_IMEIS[2] ?? '');
        await sheet(page).getByLabel('IMEI টাইপ করুন').press('Enter');
      },
    }),
  ];
}

/**
 * A new product's stock on the shelf (§7.4, Slice 11.7c step 2, Part 15 and Part 16): the opening batch, and the
 * opening serials by Scan (the camera reading, none, blocked), Paste a list and Type, each line checked, the list full.
 */
function openingPairs(): Pair[] {
  const one = (
    name: string,
    more: Partial<Pair> = {},
    device: Device = 'phone',
    language: Language = 'bn',
  ): Pair => ({ name, screen: name, device, language, path: '/products/new?full=1', ...more });
  const main = (page: Page) => page.getByRole('main');
  const sheet = (page: Page) => page.getByRole('dialog').last();
  const shop = (defaults: Record<string, unknown>, taken: string[] = []): ShopState => ({
    products: { ...drawnProducts(), defaults, takenSerials: taken },
  });
  const phones = shop(
    {
      presetKey: 'mobiles_gadgets',
      serialTracked: true,
      serialFormat: 'imei',
      suggestedAttributeIds: [],
      upFrontFields: ['serialTracked', 'itemCondition'],
    },
    ['356789104567928'],
  );
  /** The phone named, 5 on the shelf, its serials' sheet open. */
  const serials = async (page: Page, name = 'Galaxy A16') => {
    await main(page).getByLabel('নাম', { exact: true }).fill(name);
    await main(page).getByLabel('শুরুর স্টক').fill('5');
    await main(page).getByRole('button', { name: 'শুরুর সিরিয়াল' }).click();
  };
  /** Codes typed in the Type tab, each with Enter. */
  const typeIn = async (page: Page, codes: string[], label = 'IMEI টাইপ করুন') => {
    await sheet(page).getByRole('tab', { name: 'টাইপ' }).click();
    for (const code of codes) {
      await sheet(page).getByLabel(label).fill(code);
      await sheet(page).getByLabel(label).press('Enter');
    }
  };
  const noCamera = async (page: Page) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: undefined });
    });
  };
  /** The product named and split by Size, in English, with its options typed. */
  const split = async (page: Page, name: string, price: string, values: string[]) => {
    await main(page).getByLabel('Name', { exact: true }).fill(name);
    await main(page).getByLabel('Price', { exact: true }).fill(price);
    await main(page).getByRole('button', { name: 'Add attribute' }).click();
    await sheet(page).getByRole('searchbox').fill('Size');
    await sheet(page).getByRole('button', { name: /^Size/ }).first().click();
    await sheet(page)
      .getByRole('radio', { name: /^Splits into variants/ })
      .click();
    await sheet(page).getByRole('button', { name: 'Done' }).click();
    for (const value of values) {
      await sheet(page).getByLabel('Add option', { exact: true }).fill(value);
      await sheet(page).getByRole('button', { name: 'Insert' }).click();
      await sheet(page).getByText(value, { exact: true }).waitFor();
    }
    await sheet(page).getByRole('button', { name: 'Done' }).click();
  };
  const variants = /^Options and variants$/;
  return [
    one(
      'pf-cosmetics',
      {
        scroll: variants,
        state: shop({
          presetKey: 'cosmetics',
          batchTracked: true,
          suggestedAttributeIds: [],
          upFrontFields: ['batchTracked'],
        }),
        then: async (page) => {
          await split(page, 'Matte Lipstick', '650', ['Ruby', 'Rose', 'Maroon']);
          await main(page).getByRole('button', { name: 'Opening batch of Ruby' }).click();
          await sheet(page).getByLabel('Quantity').fill('24');
          await sheet(page).getByLabel('Expiry date (optional)').fill('2027-08-31');
          await sheet(page).getByRole('button', { name: 'Done' }).click();
        },
      },
      'desktop',
      'en',
    ),
    one(
      'pf-mobiles_gadgets',
      {
        scroll: variants,
        state: phones,
        before: noCamera,
        then: async (page) => {
          await split(page, 'Galaxy A16', '21500', ['128 GB', '256 GB']);
          await main(page).getByLabel('Opening stock of 128 GB').fill('5');
          await main(page).getByLabel('Opening stock of 256 GB').fill('3');
          await main(page).getByRole('button', { name: 'Opening serials of 128 GB' }).click();
          await sheet(page).getByRole('tab', { name: 'Type' }).click();
          for (const code of ['356789104567894', '356789104567902', '356789104567910']) {
            await sheet(page).getByLabel('Type an IMEI').fill(code);
            await sheet(page).getByLabel('Type an IMEI').press('Enter');
          }
          await sheet(page).getByRole('button', { name: 'Done' }).click();
        },
      },
      'desktop',
      'en',
    ),
    one('pf-sh-batch', {
      state: shop({
        presetKey: 'cosmetics',
        batchTracked: true,
        suggestedAttributeIds: [],
        upFrontFields: ['batchTracked'],
      }),
      then: async (page) => {
        await main(page).getByLabel('নাম', { exact: true }).fill('Matte Lipstick');
        await main(page)
          .getByRole('button', { name: /^শুরুর স্টক/ })
          .click();
        await sheet(page).getByLabel('পরিমাণ').fill('24');
        await sheet(page).getByLabel('ব্যাচ কোড (অপশনাল)').fill('LS-2607');
        await sheet(page).getByLabel('মেয়াদ (অপশনাল)').fill('2027-08-31');
        await sheet(page).getByLabel('প্রতি ইউনিটের দাম (অপশনাল)').fill('410');
      },
    }),
    one('pf-sh-serials', {
      state: phones,
      before: async (page) => {
        await page.addInitScript(() => {
          const queue = [
            '356789104567894',
            '356789104567902',
            '356789104567910',
            '35678910456',
            '356789104567928',
          ];
          Object.defineProperty(navigator, 'mediaDevices', {
            configurable: true,
            value: {
              getUserMedia: () => {
                const canvas = document.createElement('canvas');
                canvas.getContext('2d')?.fillRect(0, 0, 320, 240);
                return Promise.resolve(canvas.captureStream());
              },
            },
          });
          Object.defineProperty(window, 'BarcodeDetector', {
            configurable: true,
            value: class {
              static getSupportedFormats(): Promise<string[]> {
                return Promise.resolve(['code_128']);
              }
              detect(): Promise<{ rawValue: string }[]> {
                const next = queue.shift();
                return Promise.resolve(next ? [{ rawValue: next }] : []);
              }
            },
          });
        });
      },
      then: async (page) => {
        await serials(page);
        await sheet(page).getByText('শপে আগেই আছে').waitFor();
      },
    }),
    one('pf-sh-serials-type', {
      state: phones,
      before: noCamera,
      then: async (page) => {
        await serials(page);
        await typeIn(page, ['356789104567894', '356789104567902']);
        await sheet(page).getByLabel('IMEI টাইপ করুন').fill('35678910456791');
      },
    }),
    one('pf-sh-serials-nocamera', {
      state: phones,
      before: noCamera,
      then: async (page) => {
        await serials(page);
        await typeIn(page, ['356789104567894', '356789104567902']);
        await sheet(page).getByRole('tab', { name: 'স্ক্যান' }).click();
      },
    }),
    one('pf-sh-serials-blocked', {
      state: phones,
      before: async (page) => {
        await page.addInitScript(() => {
          Object.defineProperty(navigator, 'mediaDevices', {
            configurable: true,
            value: {
              getUserMedia: () => Promise.reject(new DOMException('denied', 'NotAllowedError')),
            },
          });
        });
      },
      then: async (page) => {
        await serials(page);
        await typeIn(page, ['356789104567894', '356789104567902']);
        await sheet(page).getByRole('tab', { name: 'স্ক্যান' }).click();
        await sheet(page).getByRole('button', { name: 'আবার ট্রাই করুন' }).waitFor();
      },
    }),
    one('pf-sh-serials-paste', {
      state: phones,
      before: noCamera,
      then: async (page) => {
        await serials(page);
        await typeIn(page, ['356789104567894', '356789104567902']);
        await sheet(page).getByRole('tab', { name: 'লিস্ট পেস্ট' }).click();
        await sheet(page)
          .getByLabel('লিস্ট এখানে পেস্ট করুন')
          .fill('356789104567910\n356789104567928\n35 678910 456793 3');
      },
    }),
    one('pf-sh-serials-states', {
      state: phones,
      before: noCamera,
      then: async (page) => {
        await serials(page);
        await typeIn(page, [
          '356789104567894',
          '35678910456',
          '356789104567895',
          '356789104567894',
          '356789104567928',
        ]);
        await sheet(page).getByText('শপে আগেই আছে').waitFor();
      },
    }),
    one(
      'pf-sh-serials-states',
      {
        state: phones,
        before: noCamera,
        then: async (page) => {
          await page.getByRole('main').getByLabel('Name', { exact: true }).fill('Galaxy A16');
          await page.getByRole('main').getByLabel('Opening stock').fill('5');
          await page.getByRole('main').getByRole('button', { name: 'Opening serials' }).click();
          await sheet(page).getByRole('tab', { name: 'Type' }).click();
          for (const code of [
            '356789104567894',
            '35678910456',
            '356789104567895',
            '356789104567894',
            '356789104567928',
          ]) {
            await sheet(page).getByLabel('Type an IMEI').fill(code);
            await sheet(page).getByLabel('Type an IMEI').press('Enter');
          }
          await sheet(page).getByText('already in the shop').waitFor();
        },
      },
      'desktop',
      'en',
    ),
    one('pf-sh-serials-any', {
      state: shop({
        presetKey: 'electronics',
        serialTracked: true,
        serialFormat: 'any',
        suggestedAttributeIds: [],
        upFrontFields: ['serialTracked', 'itemCondition'],
      }),
      before: noCamera,
      then: async (page) => {
        await serials(page, 'রিচার্জেবল টেবিল ফ্যান');
        await typeIn(
          page,
          [
            'VF-2026-0001',
            'VF-2026-0002',
            'VF#0003',
            'VF-2026-0004-RECHARGEABLE-TABLE-FAN-12-INCH-8-HOURS-BACKUP-BLUE-B',
          ],
          'সিরিয়াল টাইপ করুন',
        );
      },
    }),
    one('pf-sh-serials-full', {
      state: phones,
      before: noCamera,
      then: async (page) => {
        await serials(page);
        await typeIn(page, [
          '356789104567894',
          '356789104567902',
          '356789104567910',
          '356789104567936',
          '356789104567944',
        ]);
        await sheet(page).getByRole('tab', { name: 'স্ক্যান' }).click();
      },
    }),
  ];
}

/**
 * Stock and delivery (§7.4, §7.4a, Slice 11.7c, Part 15): the size chart as a table and as a picture, a variant's own
 * settings, the question before making to order, Delivers to, the payment policy, a book's one variant with its SKU and
 * barcode, and a category of another type changing the defaults.
 */
function stockPairs(): Pair[] {
  const one = (
    name: string,
    path: string,
    more: Partial<Pair> = {},
    device: Device = 'phone',
    language: Language = 'bn',
  ): Pair => ({ name, screen: name, device, language, path, ...more });
  const main = (page: Page) => page.getByRole('main');
  const sheet = (page: Page) => page.getByRole('dialog').last();
  /** The T-shirt with its own chart, as `sh-sizechart` and `sh-sizechart-picture` draw it. */
  const charted = (chart: { rows: string[][] } | { imageId: string }): ShopState => {
    const products = drawnProducts();
    const shirt = products.products[0];
    if (shirt) shirt.chart = chart;
    return { products: { ...products, charts: { 'c-tshirts': [['', 'বুক']] } } };
  };
  const chartRows = [
    ['', 'বুক', 'লম্বা', 'হাতা'],
    ['S', '36', '27', '8'],
    ['M', '38', '28', '8.5'],
    ['L', '40', '29', '9'],
    ['XL', '42', '30', '9.5'],
  ];
  const openChart = async (page: Page) => {
    await main(page)
      .getByRole('button', { name: /^নিজের চার্ট/ })
      .click();
  };
  const tap = (name: string | RegExp) => async (page: Page) => {
    await main(page).getByRole('button', { name }).first().click();
  };
  const books: ShopState = {
    products: {
      ...drawnProducts(),
      defaults: { presetKey: 'books_stationery', suggestedAttributeIds: [], upFrontFields: [] },
    },
  };
  const book =
    (language: Language) =>
    async (page: Page): Promise<void> => {
      const bn = language === 'bn';
      // Quick add (§7.4b) opens first; the prototype's pf-* is today's full form, from More settings.
      await toFullFormIn(page, language);
      await main(page)
        .getByLabel(bn ? 'নাম' : 'Name', { exact: true })
        .fill(bn ? 'পথের পাঁচালী' : 'Pather Panchali');
      await main(page)
        .getByLabel(bn ? 'দাম' : 'Price', { exact: true })
        .fill('320');
      await main(page)
        .getByLabel(bn ? 'শুরুর স্টক' : 'Opening stock')
        .fill('12');
      await main(page)
        .getByLabel(bn ? 'ওজন (কেজি)' : 'Weight (kg)')
        .fill('0.45');
      await main(page)
        .getByText(bn ? 'আরও সেটিংস' : 'More settings', { exact: true })
        .click();
      await main(page).getByLabel('SKU').fill('PP-0320');
      await main(page)
        .getByLabel(bn ? 'বারকোড' : 'Barcode')
        .fill('9789845020181');
      // Back to the top, where the drawing starts; a second pair scrolls both to Stock and delivery.
      await page.evaluate(() => {
        for (const each of document.querySelectorAll('*')) each.scrollTop = 0;
        window.scrollTo(0, 0);
      });
    };
  const phones: ShopState = {
    products: {
      ...drawnProducts(),
      categories: [
        ['c-tshirts', null, 'টি-শার্ট', 'T-shirts'],
        ['c-phones', null, 'ফোন', 'Phones'],
      ],
      categoryDefaults: {
        'c-phones': {
          presetKey: 'mobiles_gadgets',
          serialTracked: true,
          serialFormat: 'imei',
          lowStockThreshold: '2.000',
          suggestedAttributeIds: [],
          upFrontFields: ['serialTracked', 'itemCondition'],
        },
      },
    },
  };
  return [
    one('sh-sizechart', '/products/p-1/edit?full=1', {
      state: charted({ rows: chartRows }),
      then: openChart,
    }),
    one('sh-sizechart-picture', '/products/p-1/edit?full=1', {
      state: charted({ imageId: 'm-9' }),
      then: openChart,
    }),
    one('sh-variant', '/products/p-1/edit?full=1', { then: tap('M · Black-এর সেটিংস') }),
    // Design v3.15 (after the walkthrough): M · Black's SKU typed in S · Black's sheet, refused on Save.
    one('sh-variant-sku-taken', '/products/p-1/edit?full=1', {
      state: { products: { ...drawnProducts(), refuse: { sku: 'TS-M-BL' } } },
      then: async (page) => {
        await tap('S · Black-এর সেটিংস')(page);
        await sheet(page).getByLabel('SKU').fill('TS-M-BL');
        await sheet(page).getByRole('button', { name: 'ঠিক আছে' }).click();
        await main(page).getByRole('button', { name: 'সেভ করুন' }).first().click();
        // The fixes PR (2026-11-14): the SKU another variant has is said under the table's own box.
        await main(page)
          .getByLabel('S · Black-এর SKU')
          .and(page.locator('[aria-invalid="true"]'))
          .waitFor();
      },
    }),
    one('sh-made-to-order', '/products/p-1/edit?full=1', {
      then: async (page) => {
        await main(page).getByRole('radio', { name: 'অর্ডার পেলে বানানো (স্টক লাগে না)' }).click();
      },
    }),
    one('sh-deliversto', '/products/p-1/edit?full=1', {
      then: async (page) => {
        await tap(/^যেখানে ডেলিভারি হবে/)(page);
        await sheet(page).getByRole('radio', { name: 'নির্দিষ্ট কিছু এলাকা' }).click();
        await sheet(page)
          .getByRole('checkbox', { name: /ঢাকা সিটির ভেতরে/ })
          .click();
      },
    }),
    one('sh-policy', '/products/p-1/edit?full=1', { then: tap(/^পেমেন্ট পলিসি/) }),
    one('pf-books_stationery', '/products/new', { state: books, then: book('bn') }),
    one(
      'pf-books_stationery',
      '/products/new',
      { state: books, then: book('en') },
      'desktop',
      'en',
    ),
    {
      ...one('pf-books_stationery', '/products/new', {
        state: books,
        then: book('bn'),
        scroll: /^স্টক ও ডেলিভারি$/,
      }),
      name: 'pf-books_stationery-more',
    },
    one('pf-defaults-changed', '/products/new', {
      state: phones,
      then: async (page) => {
        // A clothing shop's new product opens on quick add (§7.4b), whose category sits in the card (the owner,
        // 2026-11-27); a category that counts by serial then opens today's full form with its note, as the prototype
        // draws.
        await tap(/^ক্যাটাগরি/)(page);
        await sheet(page).getByRole('checkbox', { name: 'ফোন' }).check();
        await sheet(page).getByRole('button', { name: 'ঠিক আছে' }).click();
        await main(page)
          .getByText(/মোবাইল ও গ্যাজেট/)
          .first()
          .waitFor();
      },
    }),
  ];
}

/**
 * Options and variants (§7.4, Slice 11.7b, Part 14): the T-shirt's card and table, a size added, the option and colour
 * sheets, Add attribute and its New attribute step, a describing value, Fill all, removing an option holding stock, the
 * bakery made to order, and past 100 variants.
 */
function variantPairs(): Pair[] {
  const card = /^(অপশন ও ভ্যারিয়েন্ট|Options and variants)$/;
  const one = (
    name: string,
    path: string,
    more: Partial<Pair> = {},
    device: Device = 'phone',
    language: Language = 'bn',
  ): Pair => ({ name, screen: name, device, language, path, ...more });
  const main = (page: Page) => page.getByRole('main');
  const sheet = (page: Page) => page.getByRole('dialog').last();
  const options = (nth: number) => async (page: Page) => {
    await main(page).getByRole('button', { name: 'অপশন যোগ' }).nth(nth).click();
  };
  const insert = async (page: Page, value: string) => {
    await sheet(page).getByLabel('অপশন যোগ', { exact: true }).fill(value);
    await sheet(page).getByRole('button', { name: 'বসান' }).click();
    await sheet(page).getByText(value, { exact: true }).waitFor();
  };
  const create = (name: string) => async (page: Page) => {
    await main(page).getByRole('button', { name: 'অ্যাট্রিবিউট যোগ করুন' }).click();
    await sheet(page).getByRole('searchbox').fill(name);
    await sheet(page)
      .getByRole('button', { name: `"${name}" তৈরি করুন` })
      .click();
  };
  const hundred: ProductsFixture = (() => {
    const products = drawnProducts();
    const library = drawnLibrary();
    const sizes = Array.from({ length: 10 }, (_, index) => `S${String(index + 1)}`);
    const colours = Array.from({ length: 10 }, (_, index) => `C${String(index + 1)}`);
    const size = library.find((each) => each.id === 'a-1');
    const colour = library.find((each) => each.id === 'a-2');
    if (size) size.options = sizes.map((value) => ({ id: `o-1-${value}`, value, scope: 'shop' }));
    if (colour)
      colour.options = colours.map((value) => ({ id: `o-2-${value}`, value, scope: 'shop' }));
    const shirt = products.products[0];
    if (shirt) {
      shirt.matrix = {
        splits: [
          { attributeId: 'a-1', optionIds: sizes.map((value) => `o-1-${value}`) },
          { attributeId: 'a-2', optionIds: colours.map((value) => `o-2-${value}`) },
        ],
        rows: sizes.flatMap((a, i) =>
          colours.map((b, j) => ({
            id: `p-1-v${String(i * 10 + j + 1)}`,
            optionIds: [`o-1-${a}`, `o-2-${b}`],
            price: null,
            sku: null,
            onHand: 0,
          })),
        ),
      };
    }
    return { ...products, library };
  })();
  const threeSplits: ProductsFixture = (() => {
    const products = drawnProducts();
    const shirt = products.products[0];
    if (shirt?.matrix) {
      shirt.matrix.splits.push({ attributeId: 'a-4', optionIds: ['o-4-Regular'] });
      for (const row of shirt.matrix.rows) row.optionIds.push('o-4-Regular');
    }
    return products;
  })();
  const bakery: ProductsFixture = {
    ...drawnProducts(),
    defaults: { presetKey: 'food_bakery', stockTracking: 'not_tracked', suggestedAttributeIds: [] },
  };
  return [
    { ...one('product', '/products/p-1/edit?full=1', { scroll: card }), name: 'product-variants' },
    {
      ...one('product', '/products/p-1/edit?full=1', { scroll: card }, 'desktop', 'en'),
      name: 'product-variants',
    },
    one('product-size-added', '/products/p-1/edit?full=1', {
      scroll: card,
      then: async (page) => {
        await options(0)(page);
        await insert(page, '3XL');
        await sheet(page).getByRole('button', { name: 'ঠিক আছে' }).click();
      },
    }),
    one('sh-options', '/products/p-1/edit?full=1', { then: options(0) }),
    one('sh-options-colour', '/products/p-1/edit?full=1', {
      then: async (page) => {
        await options(1)(page);
        await insert(page, 'Sky');
        await sheet(page).getByRole('button', { name: 'Sky-এর সোয়াচ' }).click();
      },
    }),
    one(
      'sh-options-colour',
      '/products/p-1/edit?full=1',
      {
        then: async (page) => {
          await main(page).getByRole('button', { name: 'Add option' }).nth(1).click();
          await sheet(page).getByLabel('Add option', { exact: true }).fill('Sky');
          await sheet(page).getByRole('button', { name: 'Insert' }).click();
          await sheet(page).getByRole('button', { name: 'Swatch of Sky' }).click();
        },
      },
      'desktop',
      'en',
    ),
    one('sh-attribute', '/products/p-1/edit?full=1', {
      then: async (page) => {
        await main(page).getByRole('button', { name: 'অ্যাট্রিবিউট যোগ করুন' }).click();
        await sheet(page).getByRole('searchbox').fill('Fi');
      },
    }),
    one('sh-attribute-new', '/products/p-1/edit?full=1', { then: create('Finish') }),
    one('sh-attribute-picked', '/products/p-1/edit?full=1', {
      then: async (page) => {
        await create('Finish')(page);
        await sheet(page).getByRole('button', { name: 'তৈরি করে বেছে নিন' }).click();
        await sheet(page).getByText('এইমাত্র তৈরি', { exact: false }).waitFor();
      },
    }),
    one('sh-attribute-full', '/products/p-1/edit?full=1', {
      state: { products: threeSplits },
      then: async (page) => {
        await main(page).getByRole('button', { name: 'অ্যাট্রিবিউট যোগ করুন' }).click();
        await sheet(page).getByRole('searchbox').fill('Sleeve');
        await sheet(page)
          .getByRole('button', { name: /^Sleeve/ })
          .click();
      },
    }),
    one('sh-desc-text', '/products/p-1/edit?full=1', {
      then: async (page) => {
        await main(page)
          .getByRole('button', { name: /^Material/ })
          .click();
      },
    }),
    one('sh-fill', '/products/p-1/edit?full=1', {
      then: async (page) => {
        await main(page).getByRole('button', { name: 'সবগুলোতে বসান' }).click();
        await sheet(page).getByRole('button', { name: /^L/ }).click();
      },
    }),
    one('sh-remove-option', '/products/p-1/edit?full=1', {
      scroll: card,
      then: async (page) => {
        await main(page).getByRole('button', { name: 'Blue সরান' }).click();
      },
    }),
    one(
      'pf-food_bakery',
      '/products/new',
      {
        scroll: card,
        state: { products: bakery },
        then: async (page) => {
          // Quick add (§7.4b) opens first; the attribute card is the full form's, from More settings.
          await toFullFormIn(page, 'en');
          for (const [name, values] of [
            ['Size', ['1 lb', '2 lb', '3 lb']],
            ['Flavour', ['Chocolate', 'Vanilla', 'Red velvet']],
          ] as const) {
            await main(page).getByRole('button', { name: 'Add attribute' }).click();
            await sheet(page).getByRole('searchbox').fill(name);
            const made = sheet(page).getByRole('button', { name: `Create "${name}"` });
            if (await made.count()) {
              await made.click();
              await sheet(page).getByRole('button', { name: 'Create and pick' }).click();
            } else
              await sheet(page)
                .getByRole('button', { name: new RegExp(`^${name}`) })
                .click();
            await sheet(page)
              .getByRole('radio', { name: /^Splits into variants/ })
              .click();
            await sheet(page).getByRole('button', { name: 'Done' }).click();
            for (const value of values) {
              await sheet(page).getByLabel('Add option', { exact: true }).fill(value);
              await sheet(page).getByRole('button', { name: 'Insert' }).click();
              await sheet(page).getByText(value, { exact: true }).waitFor();
            }
            await sheet(page).getByRole('button', { name: 'Done' }).click();
          }
          await main(page).getByRole('button', { name: 'Add attribute' }).click();
          await sheet(page).getByRole('searchbox').fill('Message on the cake');
          await sheet(page).getByRole('button', { name: 'Create "Message on the cake"' }).click();
          await sheet(page).getByRole('button', { name: 'Text', exact: true }).click();
          await sheet(page).getByRole('button', { name: 'Create and pick' }).click();
          await sheet(page)
            .getByRole('radio', { name: /^Asked when ordering/ })
            .click();
          await sheet(page).getByRole('button', { name: 'Done' }).click();
        },
      },
      'desktop',
      'en',
    ),
    one('pf-variants-over', '/products/p-1/edit?full=1', {
      scroll: card,
      state: { products: hundred },
      then: async (page) => {
        await options(0)(page);
        await insert(page, 'S11');
        await sheet(page).getByRole('button', { name: 'ঠিক আছে' }).click();
      },
    }),
  ];
}

/**
 * The product editor (§7.4, Slice 11.7a): Basics with the link, the category picker and New category, the link sheet,
 * removing, leaving unsaved, an archived product, the copy just made, and a new product's missing fields.
 */
function editorPairs(): Pair[] {
  const one = (
    name: string,
    path: string,
    more: Partial<Pair> = {},
    device: Device = 'phone',
    language: Language = 'bn',
  ): Pair => ({ name, screen: name, device, language, path, ...more });
  const tap = (label: string | RegExp) => async (page: Page) => {
    await page.getByRole('main').getByRole('button', { name: label }).first().click();
  };
  const leave = async (page: Page) => {
    await page.getByRole('main').getByLabel('নাম', { exact: true }).fill('কটন টি-শার্ট নতুন');
    await page.getByRole('link', { name: 'হোম' }).first().click();
  };
  return [
    one('product', '/products/p-1/edit?full=1'),
    one('product', '/products/p-1/edit?full=1', {}, 'desktop', 'en'),
    one('sh-category', '/products/p-1/edit?full=1', { then: tap(/ক্যাটাগরি/) }),
    one('sh-category-new-product', '/products/p-1/edit?full=1', {
      then: async (page) => {
        await tap(/ক্যাটাগরি/)(page);
        await page.getByRole('dialog').getByRole('button', { name: 'নতুন ক্যাটাগরি' }).click();
        await page.getByRole('dialog').getByLabel('নাম', { exact: true }).fill('শার্ট');
      },
    }),
    // `sh-link` is retired (the owner, 2026-11-26): links carry the product's ID, so the editor has no Change the link
    // sheet; a product's link is shared from its page (`pd-share`, `pl-share-sheet`).
    one('sh-delete', '/products/p-1/edit?full=1', {
      then: async (page) => {
        await page.getByRole('main').getByText('আরও সেটিংস').click();
        await tap('আর্কাইভ করুন')(page);
      },
    }),
    one('sh-leave', '/products/p-1/edit?full=1', { then: leave }),
    one('product-archived', '/products/p-7/edit?full=1'),
    one('product-archived', '/products/p-7/edit?full=1', {}, 'desktop', 'en'),
    one('product-copied', '/products/p-1/edit?full=1', {
      then: async (page) => {
        await page.getByRole('main').getByText('আরও সেটিংস').click();
        await tap('কপি বানান')(page);
        await page.getByRole('status').filter({ hasText: /./ }).waitFor();
      },
    }),
    one('pf-errors', '/products/new', { then: tap('সেভ করুন') }),
    one('sh-media', '/products/p-1/edit?full=1', { then: tap('ছবি 1') }),
    one('sh-media', '/products/p-1/edit?full=1', { then: tap('Photo 1') }, 'desktop', 'en'),
    one('sh-media-past', '/products/p-1/edit?full=1', {
      state: { products: { ...drawnProducts(), pastOrders: { 'm-3': 12 } } },
      then: async (page) => {
        await page.getByRole('button', { name: 'ছবি 1' }).click();
        await page.getByRole('dialog').getByRole('button', { name: 'ছবি 3 সরান' }).click();
      },
    }),
    one('sh-media-full', '/products/p-1/edit?full=1', {
      state: {
        products: { ...drawnProducts(), storage: { full: true, usedBytes: 2048 * 1024 * 1024 } },
      },
      then: async (page) => {
        await page
          .getByRole('main')
          .locator('input[type=file][accept^="image"]')
          .first()
          .setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.alloc(2048, 1) });
        await page.getByRole('main').getByRole('alert').first().waitFor();
        await tap('ছবি 1')(page);
      },
    }),
    one('product-partial', '/products/p-1/edit?full=1', {
      state: { products: { ...drawnProducts(), refuse: { images: true } } },
      then: async (page) => {
        await tap('ছবি 1')(page);
        await page.getByRole('dialog').getByRole('button', { name: 'ছবি 3 সরান' }).click();
        await page.getByRole('dialog').getByRole('button', { name: 'ঠিক আছে' }).click();
        await tap('সেভ করুন')(page);
        await page.getByRole('main').getByRole('alert').first().waitFor();
      },
    }),
  ];
}

/** Your own domain (§7.30, Slice 13, Part 28): each state of the page, its refusals and toasts, removing it, and
    Storefront once it is active. */
function domainPairs(): Pair[] {
  const PAGE = '/settings/storefront/domain';
  const with_ = (domain: DomainFixture): ShopState => ({ domain });
  const one = (
    name: string,
    domain: DomainFixture | null,
    more: Partial<Pair> = {},
    device: Device = 'phone',
    language: Language = 'bn',
  ): Pair => ({
    name,
    screen: name,
    device,
    language,
    path: PAGE,
    ...(domain ? { state: with_(domain) } : {}),
    ...more,
  });
  const typing = (typed: string) => async (page: Page) => {
    await page.getByRole('textbox').fill(typed);
    await page.getByRole('button', { name: 'যোগ করুন' }).click();
    await page.getByRole('textbox').and(page.locator('[aria-invalid="true"]')).waitFor();
  };
  const waiting = { allowed: true, domain: drawnDomain('pending') };
  const active = { allowed: true, domain: drawnDomain('active') };
  return [
    one('sf28-active', active, { path: '/settings/storefront' }),
    one('sf28-active', active, { path: '/settings/storefront' }, 'desktop', 'en'),
    one('dom28-offer', { allowed: false, domain: null }),
    one('dom28', null),
    one('dom28', null, {}, 'desktop', 'en'),
    one('dom28-format', null, { then: typing('https://megh') }),
    one('dom28-taken', null, { then: typing('rahim.com') }),
    one('dom28-pending', waiting),
    one('dom28-pending', waiting, {}, 'desktop', 'en'),
    one('dom28-pending-www', {
      allowed: true,
      domain: drawnDomain('pending', { hostname: 'www.megh.com' }),
    }),
    one('dom28-checked', waiting, {
      then: async (page) => {
        await page.getByRole('button', { name: 'এখনই চেক করুন' }).click();
        await page.getByRole('status').waitFor();
      },
    }),
    one('dom28-active', active),
    one('dom28-active', active, {}, 'desktop', 'en'),
    one('dom28-failed', { allowed: true, domain: drawnDomain('failed') }),
    one('dom28-lost', { allowed: true, domain: drawnDomain('pending', { lost: true }) }),
    one('dom28-inactive', { allowed: false, domain: drawnDomain('off', { twinActive: true }) }),
    one('sh-dom28-remove', active, {
      then: async (page) => {
        await page.getByRole('button', { name: 'সরিয়ে দিন' }).click();
        await page.getByRole('dialog').waitFor();
      },
    }),
    one('sf28-removed', active, {
      then: async (page) => {
        await page.getByRole('button', { name: 'সরিয়ে দিন' }).click();
        await page.getByRole('dialog').getByRole('button', { name: 'সরিয়ে দিন' }).click();
        await page.waitForURL(/\/settings\/storefront$/);
        await page.getByRole('status').waitFor();
      },
    }),
  ];
}

/** Settings (§7.16, Slice 11.6): its list, Shop details, Brand identity (Slice 11.12a), Storefront (Slice 12a, Part
    25) with its own domain (Slice 13, Part 28), and Data export. */
function settingsPairs(): Pair[] {
  const one = (
    name: string,
    path: string,
    more: Partial<Pair> = {},
    device: Device = 'phone',
    language: Language = 'bn',
  ): Pair => ({ name, screen: name, device, language, path, ...more });
  return [
    one('settings', '/settings'),
    one('settings', '/settings', {}, 'desktop', 'en'),
    // SHOP-LINK-CHANGE-DESIGN §6: the built page's link card is the sketch's `slc-details` now (the change button, the
    // old line gone), drawn on `ux-shop-contact` with its phones as built; the drawn shop opens by its old address.
    ...shopLinkPairs(['bn', 'en'])
      .filter((pair) => pair.screen === 'slc-details')
      .filter((pair) => (pair.device === 'phone') === (pair.language === 'bn'))
      .map((pair) => ({ ...pair, name: 'shopdetails' })),
    // Batch 4: no WhatsApp yet, so the owner's phone is offered under the field with one tap.
    one('wa-prefill', '/settings/shop', {
      state: {
        settings: {
          ...drawnSettings('bn'),
          whatsapp: null,
          messenger: 'meghfashion',
          facebookPage: 'https://www.facebook.com/meghfashion',
          whatsappOffer: '01711234567',
        },
      },
    }),
    ...brandPairs(),
    one('sf25', '/settings/storefront'),
    one('sf25', '/settings/storefront', {}, 'desktop', 'en'),
    one('sh-sf25-off', '/settings/storefront', {
      then: async (page) => {
        await page.getByRole('switch', { name: 'স্টোরফ্রন্ট চালু' }).click();
        await page.getByRole('dialog').waitFor();
      },
    }),
    one('sf25-off', '/settings/storefront', {
      state: { settings: { ...drawnSettings('bn'), storefrontEnabled: false } },
    }),
    ...domainPairs(),
    one('exports', '/settings/export', { state: { money: { exports: drawnExports() } } }),
    one(
      'exports',
      '/settings/export',
      { state: { money: { exports: drawnExports() } } },
      'desktop',
      'en',
    ),
    ...keyPairs(),
    ...metaPairs(),
    ...accountPairs(),
  ];
}

/**
 * Brand identity (§7.28, Slice 11.12a): the editor in each state Part 23 draws, its sheets, a contrast that fails, the
 * logos set, leaving unsaved, and its toasts. The add-on is held where the drawing names its end.
 */
function brandPairs(): Pair[] {
  const held = { owned: [{ key: 'brand_identity' }] };
  const brand = (
    change: Partial<BrandFixture> & { colours?: Partial<BrandFixture['identity']> } = {},
  ) => {
    const drawn = drawnBrand();
    const { colours, ...rest } = change;
    return { ...drawn, ...rest, identity: { ...drawn.identity, ...colours } };
  };
  const one = (
    name: string,
    state: ShopState,
    more: Partial<Pair> = {},
    device: Device = 'phone',
    language: Language = 'bn',
    screen = name,
  ): Pair => ({ name, screen, device, language, path: '/settings/brand', state, ...more });
  const on = { brand: brand(), money: { usage: held } };
  const off = { brand: brand({ useBrand: false }), money: { usage: held } };
  const pale = {
    brand: brand({ useBrand: false, colours: { mainColor: '#f2d16b' } }),
    money: { usage: held },
  };
  const logos = {
    brand: brand({ colours: { darkLogo: brandImage('m-dark'), icon: brandImage('m-icon') } }),
    money: { usage: held },
  };
  const colours = /^(Colours|রং)$/;
  const tap = (name: RegExp) => async (page: Page) => {
    await page.getByRole('button', { name }).first().click();
  };
  return [
    one('brand', on),
    one('brand', on, {}, 'desktop', 'en'),
    one('brand-landing', on, { then: tap(/^(Landing|ল্যান্ডিং)$/) }, 'phone', 'en'),
    one('brand-dash', on, { then: tap(/^(Dashboard|ড্যাশবোর্ড)$/) }, 'desktop', 'bn'),
    one('brand-off', off),
    one('brand-off', off, {}, 'desktop', 'en'),
    one('brand-in-plan', { brand: brand() }, {}, 'phone', 'en'),
    one('brand-trial', { state: 'trial', brand: brand({ useBrand: false, allowed: false }) }),
    one('brand-no-addon', { brand: brand({ useBrand: false, allowed: false }) }, {}, 'phone', 'en'),
    one('brand-lapsed', { brand: brand({ allowed: false }) }),
    one('brand-contrast', pale, { scroll: colours }, 'desktop', 'en'),
    one('brand-contrast', pale, { scroll: colours }),
    one(
      'brand-contrast-status',
      {
        brand: brand({ useBrand: false, colours: { backgroundColor: '#c9c2b0' } }),
        money: { usage: held },
      },
      { scroll: colours },
      'phone',
      'en',
    ),
    one('brand-round', {
      ...on,
      brand: brand({ colours: { corners: BrandCorners.Round, spacing: BrandSpacing.Compact } }),
    }),
    one(
      'brand-square-airy',
      {
        ...on,
        brand: brand({ colours: { corners: BrandCorners.Square, spacing: BrandSpacing.Airy } }),
      },
      {},
      'desktop',
      'en',
    ),
    one('brand-colour-main', on, { then: tap(/^Main/) }, 'phone', 'en'),
    one('brand-colour-accent', on, { then: tap(/^অ্যাকসেন্ট/) }),
    one('brand-colour-bg', on, { then: tap(/^Background/) }, 'desktop', 'en'),
    one('brand-colour-fail', pale, { then: tap(/^Main/) }, 'phone', 'en'),
    one('brand-logos', logos, { scroll: /^(Logos|লোগো)$/ }, 'phone', 'en'),
    one('brand-logo-dark', logos, { then: tapNth(/^Change$/, 1) }, 'phone', 'en'),
    one('brand-icon', logos, { then: tapNth(/^বদলান$/, 2) }),
    one('brand-font-heading', on, { then: tapNth(/^বদলান$/, 1) }),
    one('brand-font-body', on, { then: tapNth(/^Change$/, 2) }, 'phone', 'en'),
    one('brand-font-display', {
      ...on,
      brand: brand({ colours: { headingFont: BrandFont.GaladaPlayfairDisplay } }),
    }),
    one(
      'brand-leave',
      off,
      {
        then: async (page) => {
          await page.getByRole('button', { name: 'Airy' }).click();
          await page.getByRole('link', { name: /back/i }).first().click();
        },
      },
      'phone',
      'en',
    ),
    one('brand-applied', off, { then: tap(/^Apply$/) }, 'phone', 'en'),
    one(
      'brand-switched-off',
      on,
      { then: async (page) => page.getByRole('switch').click() },
      'phone',
      'en',
    ),
  ];
}

/** Taps the nth button with this name (from 0), for a page with several (each logo's Change, each font's). */
function tapNth(name: RegExp, index: number): (page: Page) => Promise<void> {
  return async (page) => {
    await page.getByRole('button', { name }).nth(index).click();
  };
}

/** Account (§7.17): the person's own, each of its sheets and dialogs, and a staff sign-in's (Part 11). */
function accountPairs(): Pair[] {
  // Each pair its own list: a pair's writes (an email added) never reach the next one's drawing.
  const one = (
    name: string,
    more: Partial<Pair> = {},
    device: Device = 'phone',
    language: Language = 'bn',
  ): Pair => ({
    name,
    screen: name,
    device,
    language,
    path: '/account',
    state: { identities: drawnIdentities() },
    ...more,
  });
  const click = (label: string) => async (page: Page) => {
    await page.getByRole('button', { name: label, exact: true }).first().click();
  };
  const toCode = async (page: Page) => {
    await click('ইমেইল যোগ')(page);
    await page.getByRole('dialog').getByLabel('ইমেইল').fill('rumana@gmail.com');
    await click('কোড পাঠান')(page);
  };
  const staff = (): ShopState => ({ ...BILLING_STAFF, identities: drawnIdentities() });
  return [
    one('account'),
    one('account', {}, 'desktop', 'en'),
    one('sh-password', { then: click('পাসওয়ার্ড বদলান') }),
    one('sh-identity-email', {
      then: async (page) => {
        await click('ইমেইল যোগ')(page);
        await page.getByRole('dialog').getByLabel('ইমেইল').fill('rumana@gmail.com');
      },
    }),
    one('sh-identity-code', {
      then: async (page) => {
        await toCode(page);
        await typeCode(page, '123');
      },
    }),
    one('account-email-added', {
      then: async (page) => {
        await toCode(page);
        await typeCode(page, '123456');
        await click('ভেরিফাই করুন')(page);
        await page.getByRole('status').waitFor();
      },
    }),
    one('account-connected', {
      path: '/account?connected=facebook',
      state: {
        identities: [...drawnIdentities(), { id: 'i-4', kind: 'facebook', value: 'Rumana Akter' }],
      },
    }),
    one('sh-identity-remove', {
      then: async (page) => {
        await page.getByRole('button', { name: 'সরান', exact: true }).first().click();
      },
    }),
    one('sh-identity-last', {
      then: async (page) => {
        await page.route('**/api/v1/me/identities/i-3', (route) =>
          route.fulfill({
            status: 409,
            contentType: 'application/json',
            body: JSON.stringify({
              success: false,
              statusCode: 409,
              message: 'Only way in.',
              errors: { code: 'conflict', details: {} },
            }),
          }),
        );
        await page.getByRole('button', { name: 'সরান', exact: true }).first().click();
        await page.getByRole('dialog').getByRole('button', { name: 'সরান', exact: true }).click();
      },
    }),
    one('account-staff', { state: staff() }),
    one('sh-password-staff', { state: staff(), then: click('পাসওয়ার্ড বদলান') }),
  ];
}

/** Facebook and Meta (§7.27): connected, nothing connected yet, and the new feed link's sheet. */
function metaPairs(): Pair[] {
  const one = (
    name: string,
    more: Partial<Pair> = {},
    device: Device = 'phone',
    language: Language = 'bn',
  ): Pair => ({
    name,
    screen: name,
    device,
    language,
    path: '/settings/meta',
    ...more,
  });
  return [
    one('meta'),
    one('meta', {}, 'desktop', 'en'),
    one('meta-empty', { state: { meta: emptyMeta() } }),
    one('sh-feed-regenerate', {
      then: async (page) => {
        await page.getByRole('button', { name: 'নতুন লিংক' }).click();
      },
    }),
  ];
}

/** API keys (§7.26): the list, and each sheet as a person reaches it. */
function keyPairs(): Pair[] {
  const one = (
    name: string,
    then?: (page: Page) => Promise<void>,
    device: Device = 'phone',
    language: Language = 'bn',
  ): Pair => ({ name, screen: name, device, language, path: '/settings/api-keys', then });
  const newKey = async (page: Page) => {
    await page.getByRole('button', { name: 'নতুন কী' }).click();
    await page.getByRole('dialog').getByLabel('ওয়েবসাইট (অরিজিন)').fill('https://meghfashion.com');
  };
  return [
    one('api-keys'),
    one('api-keys', undefined, 'desktop', 'en'),
    one('sh-key-new', newKey),
    one('sh-key-created', async (page) => {
      await newKey(page);
      await page.getByRole('dialog').getByLabel('নাম').fill('Website');
      await page.getByRole('button', { name: 'কী তৈরি' }).click();
      await page.getByRole('dialog').getByText('lytro_pk_').waitFor();
    }),
    one('sh-key-revoke', async (page) => {
      await page.getByRole('button', { name: 'ক্যানসেল' }).first().click();
    }),
    one('sh-key-edit', async (page) => {
      await page.getByRole('button', { name: /^Website/ }).click();
    }),
  ];
}

/**
 * Team (§7.14, Slice 11.6), People and Roles with Parts 11 and 12's states, each reached as a person would. A sheet
 * opened over People needs a free seat, so those draw three seats behind the scrim where the prototype has two.
 */
function teamPairs(): Pair[] {
  const one = (
    name: string,
    path: string,
    more: Partial<Pair> = {},
    device: Device = 'phone',
    language: Language = 'bn',
  ): Pair => ({ name, screen: name, device, language, path, ...more });
  const click = (label: string | RegExp) => async (page: Page) => {
    await page.getByRole('button', { name: label }).first().click();
  };
  const steps =
    (...each: ((page: Page) => Promise<void>)[]) =>
    async (page: Page) => {
      for (const step of each) await step(page);
    };
  const seatFree = drawnTeam('bn');
  seatFree.seats = 3;
  const noRoles = { ...drawnTeam('bn'), roles: [] };
  noRoles.seats = 3;
  const typePerson = async (page: Page) => {
    const sheet = page.getByRole('dialog');
    await sheet.getByLabel('ফোন নম্বর').fill('1611 222 333');
    await sheet.getByLabel('নাম (অপশনাল)').fill('কামাল');
  };
  const newBillingRole = async (page: Page) => {
    await page.getByRole('dialog').getByLabel('রোলের নাম').fill('বিলিং স্টাফ');
    for (const words of [
      'ক্রেডিট দেখা',
      'ক্রেডিট টপ-আপ করা',
      'প্ল্যান ও বিলিং দেখা',
      'প্ল্যান, অ্যাড-অন ও প্যাকের পেমেন্ট করা',
      'অ্যাক্টিভিটি দেখা',
    ]) {
      await page.getByRole('checkbox', { name: words }).check();
    }
    // Ticking scrolled the sheet to the last; the drawing shows it from the top.
    await page.evaluate(() => {
      for (const body of document.querySelectorAll('dialog[open] .overflow-y-auto'))
        body.scrollTop = 0;
    });
  };
  const kamal = click(/কামাল হোসেন/);
  return [
    one('team', '/team'),
    one('team', '/team', {}, 'desktop', 'en'),
    one('staff-add', '/team', {
      screen: 'staff',
      state: { team: seatFree },
      before: (page) => drawnPasswords(page, ['k7m4-p9qx']),
      then: click('স্টাফ যোগ'),
    }),
    one('sh-staff-edit', '/team', { then: kamal }),
    one('sh-staff-password', '/team', {
      before: (page) => drawnPasswords(page, ['h3vd-8wqs']),
      then: steps(kamal, click(/পাসওয়ার্ড রিসেট/)),
    }),
    one('sh-staff-deactivate', '/team', { then: steps(kamal, click(/ইনঅ্যাক্টিভ করুন/)) }),
    one('team-deactivated', '/team', {
      then: steps(kamal, click(/ইনঅ্যাক্টিভ করুন/), async (page) => {
        await page
          .getByRole('dialog', { name: /ইনঅ্যাক্টিভ করবেন/ })
          .getByRole('button', { name: 'ইনঅ্যাক্টিভ করুন', exact: true })
          .click();
      }),
    }),
    one('sh-staff-no-roles', '/team', {
      state: { team: noRoles },
      before: (page) => drawnPasswords(page, ['k7m4-p9qx']),
      then: steps(click('স্টাফ যোগ'), typePerson),
    }),
    one('sh-staff-role-new', '/team', {
      state: { team: { ...noRoles, roles: [] } },
      before: (page) => drawnPasswords(page, ['k7m4-p9qx']),
      then: steps(click('স্টাফ যোগ'), typePerson, click('নতুন রোল'), newBillingRole),
    }),
    one('sh-staff-role-back', '/team', {
      state: { team: { ...noRoles, roles: [] } },
      before: (page) => drawnPasswords(page, ['k7m4-p9qx']),
      then: steps(
        click('স্টাফ যোগ'),
        typePerson,
        click('নতুন রোল'),
        newBillingRole,
        click('তৈরি করে বেছে নিন'),
      ),
    }),
    one('roles', '/team/roles'),
    one('roles', '/team/roles', {}, 'desktop', 'en'),
    one('roles-new', '/team/roles', { then: click('নতুন রোল') }),
    one('roles-empty', '/team/roles', {
      state: { team: { seats: 2, roles: [], staff: drawnTeam('bn').staff.slice(0, 1) } },
    }),
  ];
}

/** The Menu hub's own page and Activity (§7.18, §7.15, Slice 11.6), with Part 11's staff, install and empty states. */
function menuPairs(): Pair[] {
  const one = (
    name: string,
    path: string,
    more: Partial<Pair> = {},
    device: Device = 'phone',
    language: Language = 'bn',
  ): Pair => ({ name, screen: name, device, language, path, ...more });
  const noFailures = drawnActivity('bn').filter((each) => each.result !== 'failure');
  return [
    one('menu', '/menu'),
    one('menu', '/menu', {}, 'desktop', 'en'),
    one('menu-staff', '/menu', { state: BILLING_STAFF }),
    one('menu-install', '/menu', { then: offerInstall }),
    one('menu-install-ios', '/menu', { before: onAnIphone }),
    // TENANT-DASHBOARD-DESIGN §7.1a: the install row on Home, as each browser shows it. Its first-landing pairs
    // (`app-first*`) went with ONBOARDING-FLOW-DESIGN §7.9: the first landing has no link card or row any more.
    one('app-home', '', { shop: NEW_SHOP, before: onAndroid, then: offerInstall }),
    one('app-home-fb', '', { shop: NEW_SHOP, before: inFacebookOnAndroid }),
    one('activity', '/activity'),
    one('activity', '/activity', {}, 'desktop', 'en'),
    one('activity-empty', '/activity', { state: { activity: { entries: [], earlier: [] } } }),
    one('activity-filter-empty', '/activity', {
      state: { activity: { entries: noFailures, earlier: [] } },
      then: async (page) => {
        await page.getByRole('button', { name: 'শুধু ফেইলড' }).click();
        // The click scrolled the chips to it; the drawing shows them from the start.
        await page.evaluate(() => {
          for (const row of document.querySelectorAll('[role="group"]')) row.scrollLeft = 0;
        });
      },
    }),
  ];
}

/** Usage (§7.24, Slice 11.5c), each of the prototype's Part 10 states, its owner told by email. */
function usagePairs(): Pair[] {
  const one = (
    screen: string,
    usage: UsageFixture,
    device: Device = 'phone',
    language: Language = 'bn',
  ): Pair => ({
    name: screen,
    screen,
    device,
    language,
    path: '/usage',
    state: { money: { hasEmail: true, usage } },
  });
  const quiet = { products: 70 };
  return [
    one('usage', {}),
    one('usage', {}, 'tablet'),
    one('usage', {}, 'desktop', 'en'),
    // Media bandwidth is no limit (D9-31): API requests, the one metric with packs, draw the serving states.
    one('usage-80', { used: { ...quiet, requests: 160_000 }, runsOutDays: { requests: 5 } }),
    one('usage-warning', { used: { ...quiet, requests: 190_000 }, runsOutDays: { requests: 1 } }),
    one(
      'usage-warning',
      { used: { ...quiet, requests: 190_000 }, runsOutDays: { requests: 1 } },
      'desktop',
      'en',
    ),
    one('usage-100', { used: { ...quiet, requests: 205_000 } }),
    one('usage-stopped', { used: { ...quiet, requests: 220_000 } }),
    one('usage-requests-95', {
      used: { ...quiet, requests: 190_000 },
      runsOutDays: { requests: 1 },
    }),
    one('usage-seats-full', { used: { ...quiet, seats: 2 } }),
    one('usage-storage-full', { used: { ...quiet, storage: 2 } }),
    one('usage-sms-used', { used: { ...quiet, essential_sms_monthly: 10 } }),
    one('usage-autobuy-failed', {
      used: { ...quiet, requests: 204_000 },
      autoBuy: { requests: true, failed: true },
    }),
    one('usage-autobuy-capped', {
      used: { ...quiet, requests: 475_000 },
      limits: { requests: 500_000 },
      runsOutDays: { requests: 1 },
      autoBuy: { requests: true, packs: 3 },
    }),
  ];
}

/** Add-ons (§7.25, Slice 11.5c), each state the prototype draws, its sheets opened as a seller opens them. */
function addonPairs(): Pair[] {
  const has: AddonsFixture & UsageFixture = {
    owned: [{ key: 'extra_products' }, { key: 'extra_seat' }, { key: 'brand_identity' }],
    packsLeft: { requests: 61_400 },
    autoBuy: { requests: true },
  };
  const one = (
    screen: string,
    usage: AddonsFixture & UsageFixture,
    { shopState, ...extra }: Partial<Pair> & { shopState?: ShopState } = {},
  ): Pair => ({
    name: screen,
    screen,
    device: 'phone',
    language: 'bn',
    path: '/addons',
    ...extra,
    state: { ...shopState, money: { ...shopState?.money, usage } },
  });
  const rowOf = (page: Page, name: string) =>
    page
      .locator('main div')
      .filter({ has: page.getByText(name, { exact: true }) })
      .last();
  const buy = (name: string) => async (page: Page) => {
    await rowOf(page, name).getByRole('button', { name: 'কিনুন' }).click();
    await page.waitForTimeout(300);
  };
  const turnOff = (name: string) => async (page: Page) => {
    await page.getByRole('switch', { name: `রিনিউ · ${name}` }).click();
    await page.waitForTimeout(300);
  };
  const addonPayment = (state: 'checking' | 'rejected'): PaymentFixture =>
    payment({
      id: 'pay_addon_9',
      kind: 'addon',
      state,
      status: state === 'checking' ? 'pending' : 'rejected',
      amount: '99.00',
      planId: null,
      billingTermId: null,
      planName: null,
      billingTerm: null,
      method: 'wallet',
      transactionId: '5KD9QW',
      submittedAt: new Date().toISOString(),
      note:
        state === 'rejected'
          ? 'SMS-এ ৳90 দেখাচ্ছে; অ্যামাউন্ট ছিল ৳99। পুরো টাকা পাঠিয়ে আবার জমা দিন।'
          : null,
      addons: [
        {
          id: 'pa-9',
          key: 'extra_products',
          labelEn: 'Extra 500 products',
          labelBn: 'আরও 500 প্রোডাক্ট',
          quantity: 1,
          price: '99.00',
          status: 'pending',
        },
      ],
    });
  const afterWallet = (state: 'checking' | 'rejected'): Pair =>
    one(
      `addons-${state === 'checking' ? 'checking' : 'rejected'}`,
      {
        owned: [{ key: 'extra_seat' }, { key: 'brand_identity' }],
        packsLeft: has.packsLeft,
        autoBuy: has.autoBuy,
      },
      { shopState: { money: { payments: [addonPayment(state), ...drawnPayments().slice(1)] } } },
    );
  const payg: ShopState = { state: 'pay_as_you_go', money: { balance: '12.00' } };
  return [
    one('addons', has),
    { ...one('addons', has), device: 'desktop', language: 'en' },
    one('addons-trial', {}, { shopState: { state: 'trial', periodEndDays: 27 } }),
    one(
      'addons-payg',
      {
        owned: [
          { key: 'extra_products', renewal: 'from_balance', endsInDays: 16 },
          { key: 'extra_seat', renewal: 'balance_short', endsInDays: 19 },
        ],
      },
      { shopState: payg },
    ),
    one(
      'addons-ending',
      {
        owned: [
          { key: 'extra_products' },
          { key: 'extra_seat', renewal: 'retired' },
          { key: 'extra_storage', renewal: 'unlimited' },
        ],
      },
      { shopState: { money: { plan: PRO } } },
    ),
    one(
      'addons-grace',
      { owned: [{ key: 'extra_products' }] },
      { shopState: { state: 'grace', periodEndDays: -1 } },
    ),
    afterWallet('checking'),
    afterWallet('rejected'),
    one('addons-lapsing', {
      ...has,
      owned: [
        { key: 'extra_products' },
        { key: 'extra_seat', renewal: 'off', endsSoon: true, endsInDays: 7 },
        { key: 'brand_identity' },
      ],
    }),
    one('addons-lapsing-storage', {
      owned: [
        { key: 'extra_products' },
        { key: 'extra_storage', renewal: 'off', endsSoon: true, endsInDays: 7 },
      ],
    }),
    one('addons-lapsing-brand', {
      owned: [
        { key: 'extra_products' },
        { key: 'brand_identity', renewal: 'off', endsSoon: true, endsInDays: 7 },
      ],
    }),
    one('sh-addon-buy', {}, { then: buy('আরও 500 প্রোডাক্ট') }),
    one(
      'sh-addon-buy-low',
      {},
      { shopState: { money: { balance: '48.00' } }, then: buy('আরও 500 প্রোডাক্ট') },
    ),
    one(
      'sh-addon-buy-changed',
      { amountChangedTo: '94.00' },
      {
        then: async (page) => {
          await buy('আরও 500 প্রোডাক্ট')(page);
          await page
            .getByRole('dialog')
            .getByRole('button', { name: /^(কিনুন|Buy) · / })
            .click();
          await page.waitForTimeout(300);
        },
      },
    ),
    one(
      'sh-addon-buy-payg',
      {},
      { shopState: { state: 'pay_as_you_go' }, then: buy('আরও 500 প্রোডাক্ট') },
    ),
    one('sh-addon-renew-off', has, { then: turnOff('আরও 500 প্রোডাক্ট') }),
    one('sh-addon-renew-off-seat', has, { then: turnOff('একটা সিট') }),
    one('sh-addon-renew-off-brand', has, { then: turnOff('ব্র্যান্ড আইডেন্টিটি') }),
    one('sh-pack-buy', has, { path: '/addons?pack=requests' }),
    one('sh-pack-buy-req', has, { path: '/addons?pack=requests' }),
    one('sh-pack-buy-low', has, {
      path: '/addons?pack=requests',
      shopState: { money: { balance: '12.00' } },
    }),
    one(
      'sh-pack-buy-changed',
      { ...has, amountChangedTo: '25.00' },
      {
        path: '/addons?pack=requests',
        then: async (page) => {
          await page
            .getByRole('dialog')
            .getByRole('button', { name: /^(কিনুন|Buy) · / })
            .click();
          await page.waitForTimeout(300);
        },
      },
    ),
    {
      ...one('plan', {
        owned: [{ key: 'extra_products' }, { key: 'extra_seat' }],
        packsLeft: { requests: 61_400 },
      }),
      name: 'plan-addons-card',
      path: '/plan',
      device: 'desktop',
      language: 'en',
    },
  ];
}

/** Balance, Billing and the places a payment's state shows (§7.11, §7.13), each as the prototype draws it. */
function balanceAndBilling(): Pair[] {
  const settled = drawnPayments().slice(1);
  const withFirst = (first: PaymentFixture): ShopState => ({
    money: { payments: [first, ...settled] },
  });
  const rejectedTopUp = payment({
    ...CHECKING_TOP_UP,
    id: 'pay_tu_rejected',
    state: 'rejected',
    status: 'rejected',
    note: 'এই TrxID-র কোনো SMS আমাদের নম্বরে আসেনি। TrxID মিলিয়ে আবার জমা দিন।',
  });
  const checkingRenewal = payment({
    ...CHECKING_TOP_UP,
    id: 'pay_renew_checking',
    kind: 'renewal',
    planId: STARTER,
    planName: 'Starter',
    amount: '449.00',
  });
  const one = (
    name: string,
    screen: string,
    path: string,
    state: ShopState,
    device: Device = 'phone',
    language: Language = 'bn',
  ): Pair => ({ name, screen, device, language, path, state });
  return [
    one('balance', 'balance', '/balance', { money: { payments: settled } }),
    one('balance', 'balance', '/balance', { money: { payments: settled } }, 'desktop', 'en'),
    one('balance-pending', 'balance-pending', '/balance', {}),
    one('balance-rejected', 'balance-rejected', '/balance', withFirst(rejectedTopUp)),
    one('balance-low', 'balance-low', '/balance', {
      money: { payments: settled, balance: '48.00' },
    }),
    {
      ...one('topup', 'topup', '/balance?topup=1', { money: { payments: settled } }),
    },
    one('billing', 'billing', '/billing', {}),
    one('billing', 'billing', '/billing', {}, 'desktop', 'en'),
    one('billing-checking', 'billing-checking', `/billing/${CHECKING_TOP_UP.id}`, {}),
    one('billing-paid', 'billing-paid', `/billing/${PAID_RENEWAL.id}`, {}),
    one('billing-paid', 'billing-paid', `/billing/${PAID_RENEWAL.id}`, {}, 'desktop', 'en'),
    one(
      'billing-rejected',
      'billing-rejected',
      '/billing/pay_8m3pqr',
      withFirst(rejectedRenewal('bn')),
    ),
    one(
      'billing-expired',
      'billing-expired',
      `/billing/${EXPIRED_RENEWAL.id}`,
      withFirst(EXPIRED_RENEWAL),
    ),
    one(
      'billing-awaiting',
      'billing-awaiting',
      `/billing/${AWAITING_RENEWAL.id}`,
      withFirst(AWAITING_RENEWAL),
    ),
    one('billing-cancelled', 'billing-cancelled', `/billing/${AWAITING_RENEWAL.id}`, {
      money: {
        payments: [
          {
            ...AWAITING_RENEWAL,
            state: 'cancelled',
            status: 'cancelled',
            cancelReason: 'seller',
            verifiedAt: new Date().toISOString(),
          },
          ...settled,
        ],
      },
    }),
    one('home-rejected', 'home-rejected', '', {
      money: {
        payments: [rejectedRenewal('bn'), ...settled],
        needing: { id: 'pay_8m3pqr', kind: 'renewal', amount: '449.00', state: 'rejected' },
      },
    }),
    one('plan-pending', 'plan-pending', '/plan', withFirst(checkingRenewal)),
    one('plan-rejected', 'plan-rejected', '/plan', withFirst(rejectedRenewal('bn'))),
  ];
}

const PLAN = { shop: 'megh', planId: STARTER, termId: TWELVE_MONTHS };
const VERIFY = '/verify-code?phone=%2B8801711234567&expiresInSeconds=300';
const OWNER = { signedIn: true, hasShop: true };

async function nameTheShop(page: Page): Promise<void> {
  await page.getByLabel('শপের নাম').fill('মেঘ ফ্যাশন');
  await page.getByLabel('আপনার নাম').fill('রুমানা আক্তার');
}

async function pickClothing(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'পোশাক' }).click();
}

// TENANT-DASHBOARD-DESIGN §6: the steps before a shop, each with the prototype's own demo values typed in.
const STEPS: Pair[] = [
  {
    name: 'sign-in',
    screen: 'ob-signin',
    device: 'phone',
    language: 'bn',
    path: '/sign-in',
    journey: {},
    intent: PLAN,
  },
  {
    name: 'sign-in',
    screen: 'ob-signin',
    device: 'desktop',
    language: 'en',
    path: '/sign-in',
    journey: {},
    intent: PLAN,
  },
  {
    name: 'verify',
    screen: 'ob-verify',
    device: 'phone',
    language: 'bn',
    path: `${VERIFY}&resendAfterSeconds=42`,
    journey: {},
    then: (page) => typeCode(page, '444'),
  },
  {
    name: 'verify-wrong',
    screen: 'ob-verify-wrong',
    device: 'phone',
    language: 'bn',
    path: `${VERIFY}&resendAfterSeconds=0`,
    journey: { wrongCode: true },
    then: async (page) => {
      await typeCode(page, '444444');
      await page.getByRole('button', { name: 'ভেরিফাই করুন' }).click();
    },
  },
  {
    name: 'ob33-phone',
    screen: 'ob33-phone',
    device: 'phone',
    language: 'bn',
    path: '/verify-phone',
    journey: { signedIn: true, noPhone: 'google' },
    intent: { shop: 'megh', planId: STARTER, termId: TWELVE_MONTHS },
  },
  {
    name: 'ob33-code',
    screen: 'ob33-code',
    device: 'phone',
    language: 'bn',
    path: '/verify-phone',
    journey: { signedIn: true, noPhone: 'google' },
    then: async (page) => {
      await page.getByLabel('ফোন নম্বর').fill('1711234567');
      await page.getByRole('button', { name: 'এগিয়ে যান' }).click();
    },
  },
  {
    name: 'ob33-taken',
    screen: 'ob33-taken',
    device: 'phone',
    language: 'bn',
    path: '/verify-phone',
    journey: { signedIn: true, noPhone: 'google' },
    then: async (page) => {
      await page.getByLabel('ফোন নম্বর').fill('1711234567');
      await page.getByRole('button', { name: 'এগিয়ে যান' }).click();
      await typeCode(page, '409409');
      await page.getByRole('button', { name: 'ভেরিফাই করুন' }).click();
    },
  },
  {
    name: 'create-shop',
    screen: 'ob-create',
    device: 'phone',
    language: 'bn',
    path: '/create-shop',
    journey: { signedIn: true },
    intent: { shop: 'megh' },
    then: nameTheShop,
  },
  {
    name: 'create-shop-taken',
    screen: 'ob-create-taken',
    device: 'phone',
    language: 'bn',
    path: '/create-shop',
    journey: { signedIn: true, takenAddresses: ['megh'] },
    intent: { shop: 'megh' },
    then: nameTheShop,
  },
  {
    name: 'password',
    screen: 'ob-password',
    device: 'phone',
    language: 'bn',
    path: '/set-password?required=false',
    journey: OWNER,
    then: async (page) => {
      await page.getByLabel('নতুন পাসওয়ার্ড').fill('megh2026');
    },
  },
  {
    name: 'set-up',
    screen: 'ob-setup',
    device: 'phone',
    language: 'bn',
    path: '/set-up',
    journey: OWNER,
    then: pickClothing,
  },
  {
    name: 'set-up',
    screen: 'ob-setup',
    device: 'desktop',
    language: 'bn',
    path: '/set-up',
    journey: OWNER,
    then: pickClothing,
  },
  {
    name: 'staff',
    screen: 'ob-staff',
    device: 'phone',
    language: 'bn',
    path: '/staff-sign-in',
    journey: {},
  },
  {
    name: 'forgot',
    screen: 'ob-forgot',
    device: 'phone',
    language: 'bn',
    path: '/forgot-password',
    journey: {},
  },
  {
    name: 'shops',
    screen: 'shops',
    device: 'phone',
    language: 'bn',
    path: '/shops',
    journey: {
      ...OWNER,
      shops: [
        { slug: SLUG, shopName: 'মেঘ ফ্যাশন', role: 'owner' },
        { slug: 'rahim-gadgets', shopName: 'রহিম গ্যাজেটস', role: 'staff' },
      ],
    },
  },
];

/**
 * Prototype Part 24 (Slice 11.12b): the dashboard in a shop's identity. Each `themed-*` screen is a screen already
 * paired, drawn again with an identity on, so its pair is that one with the same identity on /me.
 */
function themedPairs(paired: Pair[]): Pair[] {
  const themed = (
    base: string,
    name: string,
    brand: () => BrandFixture,
    device: Device = 'phone',
    language: Language = 'bn',
  ): Pair => {
    const from = paired.find(
      (each) => each.name === base && each.device === device && each.language === language,
    );
    if (!from) throw new Error(`No ${base} pair on a ${device} in ${language} to theme`);
    return {
      ...from,
      name,
      screen: name,
      state: { ...from.state, brand: brand(), brandShows: true },
    };
  };
  return [
    themed('home', 'themed-home', maroonBrand),
    themed('home', 'themed-home', maroonBrand, 'desktop', 'en'),
    themed('products', 'themed-products', maroonBrand),
    themed('sh-zone-new', 'themed-zone-sheet', maroonBrand),
    themed('billing', 'themed-billing', maroonBrand),
    themed('brand', 'themed-brand', maroonBrand),
    themed('home', 'themed-b-home', indigoBrand),
    themed('home', 'themed-b-home', indigoBrand, 'desktop', 'en'),
    themed('stock', 'themed-b-stock', indigoBrand),
    themed('sh-zone-delete', 'themed-b-zone-delete', indigoBrand),
  ];
}

const THEMED = themedPairs([...PAIRS, ...MONEY]);

// Slice 8.8 (Part 39, §7.41): each part's pairs, kept in its own file.
const P88: Pair[] = [...p88HelpPairs(), ...P88_MONEY, ...P88_CAT_PAIRS];
/**
 * LIVE-CHAT-PLAN §11 (PR 1): the shop's live chat with Lytro, each pair a screen of the sketch's "Live chat with Lytro"
 * group. Home's five-second button (LC-19) is held for its picture; the chat opens from its push link (`?chat=open`), so
 * its sheet is drawn over Home as the sketch draws it. `lc-ai` waits for PR 2.
 */
function liveChatPairs(): Pair[] {
  // Only the peek's own five-second timer (CHAT_HOME_PEEK_SECONDS) is held; every other timer runs, so the app loads.
  const holdPeek = async (page: Page): Promise<void> => {
    await page.addInitScript(() => {
      const later = window.setTimeout.bind(window);
      window.setTimeout = ((run: TimerHandler, ms?: number, ...rest: unknown[]) =>
        ms === 5_000 ? 0 : later(run, ms, ...rest)) as typeof window.setTimeout;
    });
  };
  const gone = (page: Page): Promise<void> =>
    page
      .locator('[data-testid="chat-button"][data-shown="false"]')
      .waitFor({ state: 'attached', timeout: 10_000 });
  // The sketch's own chats: yesterday a staff question whose photo is gone and Lytro's answer; then each state's today.
  const yesterday = [
    chatMessage('m-1', ChatSenderKind.Staff, 'পেমেন্ট পেজে bKash দেখাচ্ছে না কেন?', 20, {
      senderName: 'সুমি',
      photos: [{ id: 'ph-gone', removed: true }],
    }),
    chatMessage('m-2', ChatSenderKind.Lytro, 'মেনু → পেমেন্ট মেথডে bKash চালু করলেই দেখাবে।', 19),
  ];
  const drawnThread = (): ReturnType<typeof drawnChat> =>
    drawnChat({
      messages: [
        ...yesterday,
        chatMessage(
          'm-3',
          ChatSenderKind.Owner,
          'কুরিয়ার লেবেলে ঠিকানা কেটে যাচ্ছে। একটু দেখবেন?',
          0.2,
          {
            senderName: 'রহিম',
            photos: [{ id: 'ph-1', removed: false }],
          },
        ),
        chatMessage(
          'm-4',
          ChatSenderKind.Lytro,
          'দেখছি। লেবেল প্রিন্টের সময় কাগজ A6 বেছে নিন, পুরো ঠিকানা আসবে।',
          0.1,
        ),
      ],
    });
  // The owner's photo is the sketch's own picture, served once the sheet is open, and drawn again.
  const sheet = async (page: Page): Promise<void> => {
    await page.getByRole('dialog').waitFor();
    await page.route('**/api/v1/chat/photos/**', (route) =>
      route.fulfill({ path: resolve(SAMPLE_PHOTOS, 'builder/fashion-2.jpg') }),
    );
    await page.evaluate(async () => {
      const shown = [...document.querySelectorAll<HTMLImageElement>('dialog img')];
      for (const img of shown) {
        if (img.src.includes('/chat/photos/')) img.src = `${img.src}?again`;
      }
      await Promise.all(shown.map((img) => img.decode().catch(() => undefined)));
    });
  };
  const unread = drawnChat({ unread: 2 });
  unread.messages.push(
    chatMessage('m-3', ChatSenderKind.Lytro, 'লেবেলের কাগজ A6 বেছে নিন।', 0),
    chatMessage('m-4', ChatSenderKind.Lytro, 'তারপর আবার প্রিন্ট করুন।', 0),
  );
  const offHours = drawnChat({
    hours: { opensHour: 9, closesHour: 22, open: false },
    messages: [
      ...yesterday,
      chatMessage('m-3', ChatSenderKind.Owner, 'রাতের অর্ডারগুলোর পেমেন্ট মিলছে না।', 0.1, {
        senderName: 'রহিম',
      }),
      chatMessage('m-4', ChatSenderKind.System, '', 0, { systemKind: ChatSystemKind.OffHours }),
    ],
  });
  const busy = drawnChat({
    messages: [
      chatMessage('m-3', ChatSenderKind.Staff, 'স্টাফ যোগ করতে গেলে “লিমিট শেষ” দেখাচ্ছে।', 0.2, {
        senderName: 'সুমি',
      }),
      chatMessage('m-4', ChatSenderKind.System, '', 0, { systemKind: ChatSystemKind.Busy }),
    ],
  });
  const one = (
    name: string,
    path: string,
    more: Partial<Pair>,
    device: Device = 'phone',
    language: Language = 'bn',
  ): Pair => ({ name, screen: name, device, language, path, ...more });
  return [
    one('lc-home-peek', '', { state: { chat: drawnChat() }, before: holdPeek }),
    one('lc-home-gone', '', { state: { chat: drawnChat() }, then: gone }),
    one('lc-menu', '/menu', { state: { chat: drawnChat() } }),
    one('lc-unread-any', '/orders', { state: { chat: unread } }),
    one('lc-chat', '?chat=open', { state: { chat: drawnThread() }, then: sheet }),
    one(
      'lc-chat-desktop',
      '?chat=open',
      { state: { chat: drawnThread() }, then: sheet },
      'desktop',
      'en',
    ),
    one('lc-offhours', '?chat=open', { state: { chat: offHours }, then: sheet }),
    one('lc-busy', '?chat=open', { state: { chat: busy }, then: sheet }),
    one('lc-sound', '/settings/notifications', { state: { chat: drawnChat() } }),
  ];
}

const LIVE_CHAT: Pair[] = liveChatPairs();

/**
 * TENANT-DASHBOARD-DESIGN §7.49 and §7.49a: the in-app tutorial videos, each pair a screen of the sketch's "In-app
 * tutorial videos" and "Home · the first four videos" groups beside the dashboard showing the same. The sketch's parts 1
 * to 7 but 6খ have a file, 1 and 2 watched; the player's video is the cover, since a test serves no MP4.
 */
function tutorialPairs(): Pair[] {
  const one = (
    name: string,
    path: string,
    more: Partial<Pair> = {},
    device: Device = 'phone',
    language: Language = 'bn',
  ): Pair => ({ name, screen: name, device, language, path, ...more });
  const drawn = { tutorials: drawnTutorials() };
  const fresh: ShopState = { ...DAY_ONE, products: { limit: 20, products: [] } };
  const newShop = { drawn: 'new', state: { ...fresh, tutorials: drawnTutorials() } };
  const row = /ভিডিও দেখুন: কীভাবে প্রোডাক্ট যোগ করবেন|Watch: How to add a product/;
  const play = async (page: Page): Promise<void> => {
    await page.getByRole('main').getByText(row).click();
    await page.getByRole('dialog').waitFor();
  };
  const ended = async (page: Page): Promise<void> => {
    await play(page);
    await page.getByRole('dialog').locator('video').dispatchEvent('ended');
  };
  const dismiss = async (page: Page): Promise<void> => {
    await page
      .getByRole('main')
      .getByRole('button', { name: /^(আর দেখাবেন না|Don’t show again)$/ })
      .first()
      .click();
  };
  const share = async (page: Page): Promise<void> => {
    await page
      .getByRole('main')
      .getByRole('button', { name: /-এর লিংক শেয়ার করুন$/ })
      .first()
      .click();
    await page.getByRole('dialog').waitFor();
  };
  // Home's head, the owner's while the card is open and no order came (GET /home's `tutorialsHead`).
  const home = (watched: string[]): Pair['shop'] => ({
    drawn: 'new',
    state: {
      ...DAY_ONE,
      home: { ...DAY_ONE.home, tutorialsHead: 'full' },
      tutorials: drawnTutorials(watched as Parameters<typeof drawnTutorials>[0]),
    },
  });
  const four = ['01-shop-setup', '02-categories', '03-add-product', '04-share-links'];
  return [
    one('tv-products-empty', '/products', { shop: newShop }),
    one('tv-products', '/products', { state: drawn }),
    one('tv-quick-add', '/products/new', { state: drawn }),
    one('tv-categories', '/categories', { state: drawn }),
    one('tv-shopdetails', '/settings/shop', { state: drawn }),
    one('tv-delivery', '/delivery', { state: drawn }),
    one('tv-share-sheet', '/products', { state: drawn, then: share }),
    one('tv-meta', '/settings/meta', { state: drawn }),
    one('tv-meta', '/settings/meta', { state: drawn }, 'desktop'),
    { ...c36('tv-couriers', '/settings/couriers', { state: drawn }) },
    one('tv-dismissed', '/products', { shop: newShop, then: dismiss }),
    one('tv-player', '/products', { shop: newShop, then: play }),
    one('tv-player', '/products', { shop: newShop, then: play }, 'desktop'),
    one('tv-player-end', '/products', { shop: newShop, then: ended }),
    one('tv-menu', '/menu', { state: drawn }),
    one('tv-list', '/tutorials', { state: drawn }),
    one('tv-list', '/tutorials', { state: drawn }, 'phone', 'en'),
    one('tv-home-new', '', { shop: home([]), before: onAndroid, then: offerInstall }),
    one('tv-home-new', '', { shop: home([]) }, 'desktop'),
    one('tv-home-half', '', { shop: home(four.slice(0, 2)) }),
    one('tv-home-half', '', { shop: home(four.slice(0, 2)) }, 'desktop'),
    one('tv-home-half', '', { shop: home(four.slice(0, 2)) }, 'phone', 'en'),
    one('tv-home-done', '', { shop: home(four) }),
    one('tv-home-dismissed', '', { shop: home(four.slice(0, 2)), then: dismiss }),
  ];
}

const TUTORIALS: Pair[] = tutorialPairs();
const CREATED_SHOPS: Pair[] = createdShopPairs();

/**
 * Onboarding ease (TENANT-DASHBOARD-DESIGN §7.50, §7.50a; the sketch's `oe-*`): the first landing's bold link card,
 * the stock in আরও সেটিংস, the first product's saved sheet pushing the app, and edit as the short form.
 */
function oeProductPairs(): Pair[] {
  const one = (
    name: string,
    path: string,
    more: Partial<Pair> = {},
    device: Device = 'phone',
    language: Language = 'bn',
  ): Pair => ({ name, screen: name, device, language, path, ...more });
  const fresh: ShopState = { ...DAY_ONE, products: { limit: 20, products: [] } };
  const newShop = { drawn: 'new', state: fresh };
  return [
    // §7.9 (the owner, 2026-12-03): the part-3 tutorial under the title, no link card; the card is the product form v2's
    // now (the owner, 2026-12-14), drawn as `pfw-short`.
    {
      ...one('oe-first', '/products/new?first=1', {
        shop: { drawn: 'new', state: { ...newShop.state, tutorials: drawnTutorials([]) } },
      }),
      screen: 'pfw-short',
    },
    // The product form v2: আরও সেটিংস is always open beside the card, its rows the sketch's `pfw-short` draws.
    { ...one('oe-more', '/products/new', { shop: newShop }, 'desktop'), screen: 'pfw-short' },
    one('oe-saved', '/products/new', {
      shop: newShop,
      before: onAnIphone,
      then: async (page) => {
        const main = page.getByRole('main');
        // Decision 1 (the owner, 2026-12-14): a new product is saved with a photo or a video.
        await main
          .locator('input[type=file][accept^="image"]')
          .first()
          .setInputFiles({
            name: 'shirt.png',
            mimeType: 'image/png',
            buffer: Buffer.alloc(2048, 1),
          });
        await main.getByRole('button', { name: 'ছবি 1', exact: true }).waitFor();
        await main.getByLabel('নাম', { exact: true }).fill('ক্যাজুয়াল শার্ট, হাফ হাতা');
        await main.getByLabel('দাম', { exact: true }).fill('1250');
        await main.getByRole('button', { name: 'সেভ করুন' }).first().click();
        await page.getByRole('dialog', { name: /প্রোডাক্ট সেভ হয়েছে/ }).waitFor();
      },
    }),
    // Decision 12 (the owner, 2026-12-14): edit is the same form, filled, as the sketch's `pfw-full` draws it.
    { ...one('oe-edit', '/products/p-1/edit'), screen: 'pfw-full' },
    { ...one('oe-edit-more', '/products/p-1/edit', {}, 'desktop'), screen: 'pfw-full' },
  ];
}

const OE_PRODUCT: Pair[] = oeProductPairs();

/**
 * ONBOARDING-FLOW-DESIGN §7.2 (TENANT-DASHBOARD-DESIGN §7.50; the sketch's `oe-home`, `oe-samples-remove`,
 * `oe-products`): a new shop's sample products said once on Home and Products, and the sheet that removes them.
 */
function oeSamplePairs(): Pair[] {
  const one = (
    name: string,
    path: string,
    more: Partial<Pair> = {},
    device: Device = 'phone',
    language: Language = 'bn',
  ): Pair => ({ name, screen: name, device, language, path, ...more });
  const withSamples: ShopState = {
    ...DAY_ONE,
    products: { limit: 20, products: [] },
    sampleProducts: true,
  };
  const newShop = { drawn: 'new', state: withSamples };
  const samplesCard =
    /^(শপ দেখাতে কিছু স্যাম্পল প্রোডাক্ট দেওয়া আছে|A few sample products show what your shop will look like)$/;
  const askToRemove = async (page: Page): Promise<void> => {
    await offerInstall(page);
    await page.getByRole('main').getByRole('button', { name: 'স্যাম্পল প্রোডাক্ট সরান' }).click();
    await page.getByRole('dialog', { name: 'স্যাম্পল প্রোডাক্ট সরাবেন?' }).waitFor();
    // The drawing shows the sheet over the top of Home: the page goes back up behind it.
    await page.getByRole('main').evaluate((main) => {
      for (let at: Element | null = main; at !== null; at = at.parentElement) at.scrollTop = 0;
    });
  };
  return [
    one('oe-home', '', { shop: newShop, then: offerInstall, scrollText: samplesCard }),
    one('oe-home', '', { shop: newShop, scrollText: samplesCard }, 'desktop'),
    one('oe-home', '', { shop: newShop, scrollText: samplesCard }, 'phone', 'en'),
    one('oe-samples-remove', '', { shop: newShop, then: askToRemove }),
    one('oe-products', '/products', { shop: newShop }),
    one('oe-products', '/products', { shop: newShop }, 'desktop'),
  ];
}

const OE_SAMPLES: Pair[] = oeSamplePairs();

// TENANT-DASHBOARD-DESIGN §7.42 (Part 40): photo designs.
const P40: Pair[] = p40Pairs();
// §7.4c: the product list's share sheet and the seller's product page.
const PD_SHARE: Pair[] = pdSharePairs();

/** MORE-ORDERS-PLAN MO-4, MO-6 (PR 2): incomplete orders and Home's funnel (`mo2-*`). */
const INCOMPLETE: Pair[] = incompletePairs();

/** FACEBOOK-CONNECT-PLAN FC-1 to FC-11: the connect card, its states, the advanced fold and Home's step (`fc-*`). */
const FACEBOOK_CONNECT: Pair[] = facebookConnectPairs();

/** FACEBOOK-CONNECT-PLAN FC-20 to FC-67 (PR 2): the import's sheets, cards, price flow, left-out list, undo and balance line. */
const FACEBOOK_IMPORT: Pair[] = facebookImportPairs();
// TRUST-FIRST-PAYMENTS (sketch D1 to D8).
const TRUST_FIRST: Pair[] = trustFirstPairs();
/** The product form v2 (the owner 2026-12-14; the sketch's `pfw-*`). */
const PRODUCT_FORM: Pair[] = productFormPairs();
const QUANTITY_RULE: Pair[] = quantityRulePairs();
/** OVER-QUOTA-ORDERS-DESIGN (the sketch's `oq-*` and the Basic screens it changed, `pp99-*`). */
const OVER_QUOTA: Pair[] = overQuotaPairs();
/**
 * SHOP-LINK-CHANGE-DESIGN (the sketch's `slc-*`), in Bangla as the neighbours are; `COMPARE_SHOP_LINK_EN=1` adds English
 * for the proof pictures.
 */
const SHOP_LINK: Pair[] = shopLinkPairs(
  process.env['COMPARE_SHOP_LINK_EN'] ? ['bn', 'en'] : ['bn'],
);

/** Scrolls the card holding this text to the top of its scrolling page. */
async function scrollToCard(within: Locator, text: RegExp): Promise<void> {
  await within
    .getByText(text)
    .first()
    .evaluate((element) => {
      (element.closest('.card, .rounded-card') ?? element).scrollIntoView({ block: 'start' });
    });
}

/** Scrolls a line of text to the middle of its scrolling page. */
async function scrollToLine(within: Locator, text: RegExp): Promise<void> {
  await within
    .getByText(text)
    .first()
    .evaluate((element) => {
      element.scrollIntoView({ block: 'center' });
    });
}

/** Scrolls a heading to the top of its scrolling page, behind any open sheet. */
async function scrollTo(within: Locator, heading: RegExp): Promise<void> {
  await within
    .getByRole('heading', { name: heading })
    .first()
    .evaluate((element) => {
      element.scrollIntoView({ block: 'start' });
    });
}

test.describe('the built shell beside the prototype', () => {
  for (const pair of [
    ...PAIRS,
    ...MONEY,
    ...STEPS,
    ...THEMED,
    ...P88,
    ...P40,
    ...PD_SHARE,
    ...LIVE_CHAT,
    ...TUTORIALS,
    ...OE_PRODUCT,
    ...OE_SAMPLES,
    ...CREATED_SHOPS,
    ...FACEBOOK_CONNECT,
    ...FACEBOOK_IMPORT,
    ...TRUST_FIRST,
    ...INCOMPLETE,
    ...PRODUCT_FORM,
    ...QUANTITY_RULE,
    ...OVER_QUOTA,
    ...SHOP_LINK,
  ]) {
    test(`${pair.name} on a ${pair.device} in ${pair.language}`, async ({ browser }) => {
      // The pictures set their own sizes, so they are taken once, not in every project.
      test.skip(test.info().project.name !== 'desktop', 'taken once, in the desktop project');
      const out = `test-results/compare/${pair.name}-${pair.device}-${pair.language}`;

      const drawing = await browser.newPage({ viewport: { width: 1500, height: 1100 } });
      await drawing.goto(PROTOTYPE);
      await drawing.click(`#segLang button[data-v="${pair.language}"]`);
      await drawing.click(`#segDevice button[data-v="${pair.device}"]`);
      if (pair.draw) await pair.draw(drawing);
      if (pair.shop) await drawing.selectOption('#selState', pair.shop.drawn);
      await drawing.selectOption('#selScreen', pair.screen);
      await drawing.waitForTimeout(400);
      if (pair.scroll) await scrollTo(drawing.locator('#frame .shell'), pair.scroll);
      if (pair.scrollText) await scrollToCard(drawing.locator('#frame .shell'), pair.scrollText);
      if (pair.scrollTo) await scrollToLine(drawing.locator('#frame .shell'), pair.scrollTo);
      await drawing.locator('#frame .shell').screenshot({ path: `${out}-prototype.png` });
      await drawing.close();

      const app = await browser.newPage({ viewport: AREA[pair.device] });
      if (pair.before) await pair.before(app);
      if (pair.intent) {
        await app.addInitScript(
          (intent: string) => {
            sessionStorage.setItem('lytro.sign-up-intent', intent);
          },
          JSON.stringify({ shop: null, planId: null, termId: null, ...pair.intent }),
        );
      }
      if (pair.journey) {
        await mockOnboarding(app, { language: pair.language, ...pair.journey });
        await app.goto(pair.path);
      } else {
        await mockApi(app, { ...pair.shop?.state, ...pair.state, language: pair.language });
        await app.goto(`/${SLUG}${pair.path}`);
      }
      await app.waitForLoadState('networkidle');
      await app.evaluate(() => document.fonts.ready);
      if (pair.then) await pair.then(app);
      if (pair.scroll) await scrollTo(app.getByRole('main'), pair.scroll);
      if (pair.scrollText) await scrollToCard(app.getByRole('main'), pair.scrollText);
      if (pair.scrollTo) await scrollToLine(app.getByRole('main'), pair.scrollTo);
      await app.waitForTimeout(300);
      await app.screenshot({ path: `${out}-app.png` });
      await app.close();
    });
  }
});
