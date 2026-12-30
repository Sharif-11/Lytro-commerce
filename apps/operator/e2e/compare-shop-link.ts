import { expect, type Page } from '@playwright/test';
import { drawnShops, RAHIM } from './support/console-data';
import type { ConsoleState } from './support/mock-api';
import { JUNK_SLUG } from './support/shop-link-mock';

// SHOP-LINK-CHANGE-DESIGN §4.3 (sketch "Shop link change (sketch 2026-12-29)"): the shop page's name and link rows, the
// change and rename sheets, and Settings › Shop links, each beside the sketch's drawing. Rahim Fashion's link is the
// sketch's junk one (`rahimfashion1987-gmail-com`); the sheets are drawn on 29 Dec 2026, so the old link's last day reads
// 28 Jan 2027 (the page's clock moves to that day for them). compare.spec.ts takes these.

type Device = 'phone' | 'tablet' | 'desktop';

export interface ShopLinkPair {
  screen: string;
  path: string;
  state?: ConsoleState;
  then?: (page: Page) => Promise<void>;
  /** What to do in the sketch before its picture: scrolled to the same place as the app. */
  sketchThen?: (page: Page) => Promise<void>;
  only?: Device[];
}

const RAHIM_PAGE = `/shops/${RAHIM}`;
const ACCOUNT = /^(Owner's sign-in and the shop's data|ওনারের লগইন আর শপের ডেটা)$/;
const REASON = 'The owner asked on the phone to drop the email from the link.';

/** Rahim Fashion with the sketch's junk link, on the day the sketch draws the sheets. */
function junk(now?: string): ConsoleState {
  return {
    shops: drawnShops().map((each) => (each.id === RAHIM ? { ...each, slug: JUNK_SLUG } : each)),
    ...(now ? { now } : {}),
  };
}

const ON_29_DEC = '2026-12-29T12:00:00+06:00';

function steps(...each: ((page: Page) => Promise<void>)[]): (page: Page) => Promise<void> {
  return async (page) => {
    for (const step of each) await step(page);
  };
}

/** The account card at the top of the page, in the app. */
async function toAccount(page: Page): Promise<void> {
  await page
    .locator('main h2')
    .filter({ hasText: ACCOUNT })
    .evaluate((heading) => {
      heading.scrollIntoView({ block: 'start' });
    });
}

/** The account card at the top of the page, in the sketch. */
async function sketchToAccount(page: Page): Promise<void> {
  await page
    .locator('#frame h3')
    .filter({ hasText: ACCOUNT })
    .evaluate((heading) => {
      heading.scrollIntoView({ block: 'start' });
    });
}

/** The page back at its top under an open sheet, nothing focused, as the sketch draws it. */
async function top(page: Page): Promise<void> {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    for (const each of document.querySelectorAll('main, dialog *')) each.scrollTop = 0;
  });
}

/** One of the account card's buttons. */
function row(en: string, bn: string): (page: Page) => Promise<void> {
  return (page) =>
    page
      .locator('main')
      .getByRole('button', { name: new RegExp(`^(${en}|${bn})$`) })
      .click();
}

const openChange = row('Change link', 'শপের লিংক পরিবর্তন করুন');
const openRename = row('Rename', 'নাম বদলান');

/** The sheet's line under the box, once the check has answered. */
function line(words: RegExp): (page: Page) => Promise<void> {
  return (page) => expect(page.locator('dialog').getByText(words).first()).toBeVisible();
}

function typeIn(name: string, value: string): (page: Page) => Promise<void> {
  return (page) => page.locator(`dialog [name=${name}]`).fill(value);
}

const free = line(/^(The link will be:|লিংক হবে:)/);

async function change(page: Page): Promise<void> {
  await typeIn('reason', REASON)(page);
  await page.locator('dialog button[type=submit]').click();
  await expect(page.locator('dialog')).toBeHidden();
}

/** Settings › Shop links at the top (the page's end, as the sketch's anchor puts it). */
async function toShopLinks(page: Page): Promise<void> {
  await page.getByRole('heading', { name: /^(Shop links|শপের লিংক)$/ }).evaluate((heading) => {
    heading.scrollIntoView({ block: 'start' });
  });
}

export const SHOP_LINK_PAIRS: ShopLinkPair[] = [
  {
    screen: 'slc-op-shop',
    path: RAHIM_PAGE,
    state: junk(),
    then: toAccount,
    sketchThen: sketchToAccount,
  },
  {
    screen: 'slc-op-change',
    path: RAHIM_PAGE,
    state: junk(ON_29_DEC),
    then: steps(openChange, free, top),
  },
  {
    screen: 'slc-op-taken',
    path: RAHIM_PAGE,
    state: junk(ON_29_DEC),
    then: steps(
      openChange,
      typeIn('address', 'Rahim'),
      line(/^(Another shop has taken this name|এই নাম আরেকটা শপ নিয়ে নিয়েছে)/),
      top,
    ),
  },
  {
    screen: 'slc-op-changed',
    path: RAHIM_PAGE,
    state: junk(ON_29_DEC),
    then: steps(openChange, free, change, toAccount),
    sketchThen: sketchToAccount,
  },
  {
    screen: 'slc-op-rename',
    path: RAHIM_PAGE,
    state: junk(ON_29_DEC),
    then: steps(
      openRename,
      typeIn('shopName', 'Rahim Fashion House'),
      line(/^(The shop link changes too|শপের লিংকও বদলে যাবে)/),
      top,
    ),
  },
  { screen: 'slc-op-settings', path: '/settings', then: toShopLinks },
  {
    screen: 'slc-op-setting-hold',
    path: '/settings',
    then: steps(
      toShopLinks,
      (page) =>
        page
          .getByRole('button', {
            name: /^(Change: How long an old link keeps working|বদলান: পুরনো লিংক কতদিন ধরে রাখা হবে)/,
          })
          .click(),
      toShopLinks,
    ),
  },
];
