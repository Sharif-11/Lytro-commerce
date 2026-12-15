import { expect, test, type Locator, type Page } from '@playwright/test';
import { codeFor, freshPhone, samplePhoto, typeCode } from './support';

// PHASE-3-PLAN Slice 11's "done when" (Slice 11.13b): a seller of clothes, cosmetics or groceries signs up, makes a
// product with its variants, adds stock, counts it with one item short, orders more from a supplier and records its
// arrival, and the stock rises -- on a phone, in Bangla, against the real server. On every screen and sheet the words
// are plain (no inventory jargon, INV-22), and the fields are the shop type's own: a clothing shop never sees an
// expiry, batch or IMEI field, a cosmetics or grocery shop sees the optional batch code and expiry; groceries count
// in kg, with decimals. The product is made on the product form v2 (the owner 2026-12-14): a photo first, uploaded to
// the real server's store (global-setup.ts), then the name, the price and the variants.

interface Preset {
  /** The shop type set-up offers (PST-01) and the shop's name, whose link the server makes. */
  type: string;
  shop: string;
  slug: string;
  product: string;
  price: string;
  /** Its one photo (decision 1: a new product needs a photo or a video), from docs/brand/sample-photos/builder. */
  photo: string;
  /**
   * The attribute that splits it into variants, and their options: a clothing shop's sizes, ready-made under + সাইজ;
   * any other shop's own option, named under + অন্য অপশন (decision 5).
   */
  attribute: string;
  sizes: boolean;
  options: [string, string];
  /** Kept in batches with an expiry (the preset's default, PST-02). */
  batches: boolean;
  /** How much arrives by Add stock, is counted, and is ordered, on the first option. */
  added: string;
  counted: string;
  ordered: string;
  /** What the first option holds at the end: counted, then what arrived; and its unit where not pieces. */
  held: string;
  unit: string;
}

const PRESETS: Preset[] = [
  {
    type: 'পোশাক',
    shop: 'Rumana Fashion',
    slug: 'rumana-fashion',
    product: 'সুতি টি-শার্ট',
    price: '450',
    photo: 'fashion-5.jpg',
    attribute: 'Size',
    sizes: true,
    options: ['M', 'L'],
    batches: false,
    added: '10',
    counted: '9',
    ordered: '12',
    held: '21',
    unit: '',
  },
  {
    type: 'কসমেটিক্স',
    shop: 'Nupur Beauty',
    slug: 'nupur-beauty',
    product: 'ম্যাট লিপস্টিক',
    price: '650',
    photo: 'beauty-1.jpg',
    attribute: 'Shade',
    sizes: false,
    options: ['Ruby', 'Coral'],
    batches: true,
    added: '10',
    counted: '9',
    ordered: '12',
    held: '21',
    unit: '',
  },
  {
    type: 'মুদি',
    shop: 'Karim Store',
    slug: 'karim-store',
    product: 'মসুর ডাল',
    price: '140',
    photo: 'food-1.jpg',
    attribute: 'Brand',
    sizes: false,
    options: ['ACI', 'Pran'],
    batches: true,
    added: '12.5',
    counted: '12.25',
    ordered: '25',
    held: '37.25',
    unit: ' কেজি',
  },
];

/**
 * INV-22: the technical words a seller should never meet, in English and in formal Bangla, and a requirement id like
 * PUR-04 (agreed in the 11.13b reads). The vernacular the style guide keeps (স্টক, ইনভেন্টরি, ব্যাচ) is not among them,
 * nor SKU since the fixes PR (the owner, 2026-11-14): the product screen shows each variant's SKU but never asks for
 * one -- an empty SKU is filled in on save.
 */
const JARGON = [
  /\bUOM\b/i,
  /\bunit of measure\b/i,
  /\bledger\b/i,
  /\bFIFO\b/i,
  /\bCOGS\b/i,
  /\bvaluation\b/i,
  /\breorder point\b/i,
  /\bbackorder\b/i,
  /\bwarehouse\b/i,
  /\blot number\b/i,
  /মজুদ/,
  /খতিয়ান/,
  /গুদাম/,
  /মূল্যায়ন/,
  /\b[A-Z]{3}-\d{2}\b/,
];

/** The fields a shop that keeps no batches never sees (INV-22), as they are labelled. */
const KEPT_FIELDS = /ব্যাচ কোড|মেয়াদ|IMEI|সিরিয়াল/;

function main(page: Page): Locator {
  return page.getByRole('main');
}

/** Every word the page shows now, the open sheet's included, is plain (INV-22). */
async function expectPlainWords(page: Page): Promise<void> {
  const shown = await page.locator('body').innerText();
  expect(JARGON.filter((word) => word.test(shown)).map(String)).toEqual([]);
}

/** A sheet asks for a batch code and an optional expiry exactly where the shop keeps batches. */
async function expectBatchFields(sheet: Locator, preset: Preset): Promise<void> {
  const fields = sheet.getByRole('textbox', { name: KEPT_FIELDS });
  if (preset.batches) {
    await expect(sheet.getByRole('textbox', { name: /ব্যাচ কোড/ }).first()).toBeVisible();
    await expect(sheet.getByRole('textbox', { name: /মেয়াদ/ }).first()).toBeVisible();
  } else {
    await expect(fields).toHaveCount(0);
  }
}

async function signUp(page: Page, preset: Preset): Promise<void> {
  const phone = freshPhone();
  await page.goto('/sign-in');
  await expectPlainWords(page);
  await page.getByLabel('ফোন নম্বর').fill(phone);
  await page.getByRole('button', { name: 'এগিয়ে যান' }).click();
  await typeCode(page, await codeFor(phone));
  await page.getByRole('button', { name: 'ভেরিফাই করুন' }).click();
  await expect(page).toHaveURL('/create-shop');
  await page.getByLabel('শপের নাম').fill(preset.shop);
  await page.getByLabel('আপনার নাম').fill('রুমানা আক্তার');
  await page.getByRole('button', { name: 'শপ তৈরি করুন' }).click();
  await expect(page).toHaveURL(/\/set-password/);
  // The password can wait now (ONBOARDING-FLOW-DESIGN §7.2); this seller sets one.
  await expect(page.getByRole('button', { name: 'পরে করব' })).toBeVisible();
  await page.getByLabel('নতুন পাসওয়ার্ড').fill('megh2026');
  await page.getByRole('button', { name: 'পাসওয়ার্ড সেভ করুন' }).click();
  await expect(page).toHaveURL('/set-up');
  await expectPlainWords(page);
  // Set-up asks only the shop type (the owner, 2026-11-16); the shop starts from the Dhaka city zones (DLV-01).
  await page.getByRole('button', { name: preset.type, exact: true }).click();
  await expect(page.getByRole('button', { name: 'সিটি বা জেলা সার্চ করুন' })).toHaveCount(0);
  await page.getByRole('button', { name: 'সেভ করে ড্যাশবোর্ডে যান' }).click();
  // A brand-new shop shows its seller the samples, so it sees its own shop first (ONBOARDING-FLOW-DESIGN §7.6, the owner,
  // 2026-12-02), then the logo, which this seller leaves for later.
  await expect(page).toHaveURL(`/${preset.slug}/welcome`);
  await expect(page.getByText('আপনার শপ এমন দেখাবে।', { exact: true })).toBeVisible();
  await expectPlainWords(page);
  await page.getByRole('button', { name: 'লোগো দিন →' }).click();
  await expect(page).toHaveURL(`/${preset.slug}/welcome/logo`);
  await expect(page.getByRole('heading', { name: 'আপনার শপের লোগো দিন' })).toBeVisible();
  await expectPlainWords(page);
  await page.getByRole('button', { name: 'পরে করব' }).click();
  // Then its first product, not Home (§7.4b). This browser installs nothing (§7.7: not a phone's) and this server has no
  // support WhatsApp set (§7.8), so the logo's পরে করব lands right there. The first landing is the add form as any visit
  // shows it, with no link card (§7.9), and opening it takes the samples away (§7.10).
  await expect(page).toHaveURL(`/${preset.slug}/products/new`);
  await expect(main(page).getByLabel('নাম', { exact: true })).toBeVisible();
  await expect(main(page).getByText('আপনার শপ', { exact: true })).toHaveCount(0);
  await expect(main(page).getByRole('link', { name: 'শপটা দেখুন' })).toHaveCount(0);
  await expectPlainWords(page);
}

/**
 * The first product, from where onboarding lands, on the product form v2 (the owner 2026-12-14; `pfw-short`) as a
 * seller fills it: a photo (decision 1), the name and the price, then the variants (decision 5) -- a clothing shop's
 * sizes ready-made, any other shop's own option -- and, for a shop that keeps no batches, each size's own stock on the
 * items page (decision 8), so the stock steps after it work on one variant as before. A shop that keeps batches counts
 * its stock from the start, as its type does, and leaves the amount to Add stock, which asks for the batch.
 */
async function makeProduct(page: Page, preset: Preset): Promise<void> {
  await expect(main(page).getByLabel('নাম', { exact: true })).toBeVisible();
  // No stock box on the first screen (the owner, 2026-12-14): it is a row of আরও সেটিংস.
  await expect(main(page).getByLabel('কত পিস আছে', { exact: true })).toHaveCount(0);
  await expectPlainWords(page);
  await addPhoto(page, preset);
  await main(page).getByLabel('নাম', { exact: true }).fill(preset.product);
  await main(page).getByLabel('দাম', { exact: true }).fill(preset.price);
  if (preset.sizes) await pickSizes(page, preset);
  else await ownOption(page, preset);
  if (!preset.batches) await stockByItem(page, preset);
  await expectPlainWords(page);
  await main(page).getByRole('button', { name: 'সেভ করুন' }).first().click();
  // After the first save, the product's link to share (`pq-saved`); then on to the product.
  const saved = page.getByRole('dialog', { name: /প্রোডাক্ট সেভ হয়েছে/ });
  await expect(saved).toBeVisible();
  await expect(saved.getByText(new RegExp(`/l/`)).first()).toBeVisible();
  await expectPlainWords(page);
  await saved.getByRole('button', { name: 'প্রোডাক্টে যান' }).click();
  // §7.4c (the owner, 2026-11-25): a product opens on its own page, not the edit form.
  await expect(page).toHaveURL(new RegExp(`/${preset.slug}/products/(?!new$)[^/]+$`));
  await expect(main(page).getByRole('heading', { name: preset.product, level: 1 })).toBeVisible();
}

/**
 * Decision 1: the product's photo, uploaded to the real server's store and prepared there before it joins the card.
 * Every photo is a design by default (decision 2); this one is the product's only shot, not a choice of designs, so the
 * seller says so in the built ⋯ sheet (PD-2's "এটি ডিজাইন নয়"), and the product splits by its sizes or its option alone,
 * as the stock, count and purchase steps after it read it.
 */
async function addPhoto(page: Page, preset: Preset): Promise<void> {
  await main(page)
    .locator('input[type=file][accept^="image"]')
    .first()
    .setInputFiles(samplePhoto(preset.photo));
  await expect(main(page).getByRole('button', { name: 'ছবি 1', exact: true })).toBeVisible({
    timeout: 60_000,
  });
  await expect(main(page).getByText(/প্রতিটি ছবি একটি ডিজাইন/)).toBeVisible();
  await main(page).getByRole('button', { name: 'ছবি 1: এটি কী' }).click();
  const menu = page.getByRole('dialog', { name: 'এই ছবিটি' });
  await menu.getByRole('radio', { name: /^এটি ডিজাইন নয়/ }).click();
  await expectPlainWords(page);
  await menu.getByRole('button', { name: 'ঠিক আছে' }).click();
  await expect(menu).toBeHidden();
  await expect(main(page).getByText('ডিজাইন নয়', { exact: true })).toBeVisible();
}

/** A clothing shop's sizes, ready-made in the size and colour sheet (PF-04, `pfw-short`'s + সাইজ). */
async function pickSizes(page: Page, preset: Preset): Promise<void> {
  await main(page).getByRole('button', { name: 'সাইজ', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'সাইজ আর রং' });
  for (const value of preset.options) {
    await sheet.getByRole('button', { name: value, exact: true }).click();
  }
  await expectPlainWords(page);
  await sheet.getByRole('button', { name: 'ঠিক আছে' }).click();
  await expect(sheet).toBeHidden();
  for (const value of preset.options) {
    await expect(main(page).getByRole('button', { name: `${value} সরান` })).toBeVisible();
  }
}

/**
 * Any other shop's own option (PF-05, `pfw-option`): no ready size or colour, + অন্য অপশন instead; the option is the
 * attribute of that name the shop already sees (its type's), and its values are added to it.
 */
async function ownOption(page: Page, preset: Preset): Promise<void> {
  await expect(main(page).getByRole('button', { name: 'সাইজ', exact: true })).toHaveCount(0);
  await main(page).getByRole('button', { name: 'অন্য অপশন', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'নিজের অপশন' });
  await sheet.getByLabel('অপশনের নাম', { exact: true }).fill(preset.attribute);
  const value = sheet.getByRole('textbox', { name: 'আরেকটা যোগ করুন' });
  for (const each of preset.options) {
    await value.fill(each);
    await value.press('Enter');
  }
  await expectPlainWords(page);
  await sheet.getByRole('button', { name: 'ঠিক আছে' }).click();
  await expect(sheet).toBeHidden();
  for (const each of preset.options) {
    await expect(main(page).getByRole('button', { name: `${each} সরান` })).toBeVisible();
  }
}

/** Each variant's own stock on the items page (`pfw-items`, decision 8): 5 of each, as the size grid had them. */
async function stockByItem(page: Page, preset: Preset): Promise<void> {
  await main(page)
    .getByRole('button', { name: /^প্রতিটা আইটেমের দাম আর স্টক/ })
    .click();
  for (const value of preset.options) {
    await main(page).getByLabel(`${value}-এর স্টক`, { exact: true }).fill('5');
  }
  await expectPlainWords(page);
  await main(page).getByRole('button', { name: 'ঠিক আছে' }).first().click();
  await expect(main(page).getByLabel('দাম', { exact: true })).toBeVisible();
}

async function addStock(page: Page, preset: Preset): Promise<void> {
  await page.goto(`/${preset.slug}/stock`);
  await expectPlainWords(page);
  await main(page).getByRole('button', { name: 'স্টক যোগ', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'স্টক যোগ' })
    .getByRole('button', { name: new RegExp(`^${preset.product}`) })
    .click();
  const stock = page.getByRole('dialog', { name: 'স্টক যোগ করুন' });
  await expect(stock.getByText(`${preset.product} · ${preset.options[0]}`)).toBeVisible();
  await expectPlainWords(page);
  await expectBatchFields(stock, preset);
  await stock.getByLabel('পরিমাণ', { exact: true }).fill(preset.added);
  if (preset.batches) await stock.getByRole('textbox', { name: /ব্যাচ কোড/ }).fill('B-101');
  await stock.getByRole('button', { name: /যোগ করুন$/ }).click();
  await expect(stock).toBeHidden();
}

async function countStock(page: Page, preset: Preset): Promise<void> {
  await main(page).getByRole('link', { name: 'স্টক গুনুন' }).click();
  await main(page).getByRole('link', { name: 'নতুন গণনা' }).first().click();
  await expectPlainWords(page);
  await main(page).getByRole('button', { name: 'প্রোডাক্ট বা ক্যাটাগরি সিলেক্ট করুন' }).click();
  const what = page.getByRole('dialog', { name: 'কী গুনবেন' });
  await what.getByRole('checkbox', { name: new RegExp(`^${preset.product}`) }).check();
  await expectPlainWords(page);
  // A shop that keeps no batches meets no note about counting them (design v3.15).
  await expect(what.getByText(/ব্যাচ ধরে গোনা হয়/)).toHaveCount(preset.batches ? 1 : 0);
  await what.getByRole('button', { name: /লাইন গুনুন$/ }).click();
  // A product kept in batches is counted batch by batch, each line named by its option and batch (Slice 11.9).
  const line = preset.batches
    ? new RegExp(`^${preset.options[0]} · B-101 .*: গুনে পেলাম$`)
    : new RegExp(`^${preset.product} · ${preset.options[0]}: গুনে পেলাম$`);
  await main(page).getByRole('textbox', { name: line }).fill(preset.counted);
  await expectPlainWords(page);
  await main(page).getByRole('button', { name: 'গণনা সেভ করুন' }).click();
  await expect(page).toHaveURL(/\/stock\/checks\/(?!new$)[^/]+$/);
  await expectPlainWords(page);
}

async function buyMore(page: Page, preset: Preset): Promise<void> {
  await page.goto(`/${preset.slug}/purchases`);
  await expectPlainWords(page);
  await main(page).getByRole('button', { name: 'সাপ্লায়ারকে অর্ডার' }).first().click();
  const order = page.getByRole('dialog', { name: 'সাপ্লায়ারকে অর্ডার' });
  await order.getByLabel('সাপ্লায়ার').fill('রহিম ট্রেডার্স');
  await order.getByRole('button', { name: '"রহিম ট্রেডার্স" নতুন সাপ্লায়ার হিসেবে' }).click();
  await order.getByRole('button', { name: 'আইটেম যোগ' }).click();
  const item = page.getByRole('dialog', { name: 'আইটেম যোগ' });
  await item.getByRole('button', { name: new RegExp(`^${preset.product}`) }).click();
  await item.getByRole('checkbox', { name: new RegExp(`^${preset.options[0]} `) }).check();
  await item.getByRole('button', { name: '1টি আইটেম যোগ করুন' }).click();
  await order.getByLabel(`${preset.product} · ${preset.options[0]}: পরিমাণ`).fill(preset.ordered);
  await expectPlainWords(page);
  await order.getByRole('button', { name: 'সাপ্লায়ারকে দিন' }).click();
  await expect(page).toHaveURL(/\/purchases\/[^/]+$/);
  await expectPlainWords(page);
  await main(page).getByRole('button', { name: 'মাল এসেছে' }).click();
  const arrived = page.getByRole('dialog', { name: 'মাল এসেছে' });
  await expectPlainWords(page);
  await expectBatchFields(arrived, preset);
  if (preset.batches) await arrived.getByRole('textbox', { name: /ব্যাচ কোড/ }).fill('B-102');
  await arrived.getByRole('button', { name: 'ডেলিভারি লিখুন' }).click();
  await expect(arrived).toBeHidden();
}

async function expectStockRose(page: Page, preset: Preset): Promise<void> {
  await page.goto(`/${preset.slug}/stock`);
  // A product whose stock is all fine is folded; one with a variant out of stock is open already.
  const folded = main(page).getByRole('button', { name: new RegExp(`^${preset.product}`) });
  if ((await folded.count()) > 0) await folded.click();
  await expect(
    main(page).getByRole('button', {
      name: new RegExp(`^${preset.options[0]} .*হাতে আছে ${preset.held}${preset.unit}$`),
    }),
  ).toBeVisible();
  // The Expiring figure only where the shop keeps batches (design v3.15).
  await expect(main(page).getByRole('link', { name: /^এক্সপায়ার হচ্ছে/ })).toHaveCount(
    preset.batches ? 1 : 0,
  );
  await expectPlainWords(page);
}

for (const preset of PRESETS) {
  test(`${preset.type}: signs up, makes a product, adds stock, counts it and buys more, in plain words`, async ({
    page,
  }) => {
    await signUp(page, preset);
    await makeProduct(page, preset);
    await addStock(page, preset);
    await countStock(page, preset);
    await buyMore(page, preset);
    await expectStockRose(page, preset);
  });
}
