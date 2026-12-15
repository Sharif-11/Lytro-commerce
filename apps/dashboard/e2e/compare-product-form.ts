import type { Page } from '@playwright/test';
import type { Language, ShopState } from './support/mock-api';
import { HIJAB_NAME, hijabShop, newProductShop } from './support/product-form';

// The product form v2 (the owner 2026-12-14): each pair a screen of the sketch's "Product form v2" group (`pfw-*`) beside
// the dashboard showing the same, over the sketch's hijab set -- a new product typed and given photos, or the saved one
// opened to edit (the same form, filled; decision 12). compare.spec.ts takes these.

export interface ProductFormPair {
  name: string;
  screen: string;
  device: 'phone' | 'desktop';
  language: Language;
  path: string;
  state?: ShopState;
  then?: (page: Page) => Promise<void>;
}

const main = (page: Page) => page.getByRole('main');
const sheet = (page: Page) => page.getByRole('dialog');
const file = (name: string, mimeType = 'image/png') => ({
  name,
  mimeType,
  buffer: Buffer.alloc(2048, 1),
});

/** The new product as the sketch types it: its name and price, three photos and a video. */
async function typed(page: Page): Promise<void> {
  await main(page).getByLabel('নাম', { exact: true }).fill(HIJAB_NAME[0]);
  await main(page).getByLabel('দাম', { exact: true }).fill('850');
  await main(page)
    .locator('input[type=file][accept^="image"]')
    .first()
    .setInputFiles([file('photo-1.png'), file('photo-2.png'), file('photo-3.png')]);
  await main(page).getByRole('button', { name: 'ছবি 3', exact: true }).waitFor();
}

async function withVideo(page: Page): Promise<void> {
  await typed(page);
  await main(page)
    .locator('input[type=file][accept^="video"]')
    .first()
    .setInputFiles(file('video.mp4', 'video/mp4'));
  await main(page).getByRole('button', { name: 'ভিডিও', exact: true }).waitFor();
}

/** নিজের অপশন, typed as the sketch draws it: কাপড়, with georgette, chiffon and cotton. */
async function fabric(page: Page): Promise<void> {
  await main(page).getByRole('button', { name: 'অন্য অপশন', exact: true }).click();
  const option = sheet(page);
  await option.getByLabel('অপশনের নাম').fill('কাপড়');
  for (const value of ['জর্জেট', 'শিফন', 'কটন']) {
    await option.getByRole('textbox', { name: 'আরেকটা যোগ করুন' }).fill(value);
    await option.getByRole('textbox', { name: 'আরেকটা যোগ করুন' }).press('Enter');
  }
}

export function productFormPairs(): ProductFormPair[] {
  const bn = (
    screen: string,
    path: string,
    more: Partial<ProductFormPair> = {},
  ): ProductFormPair => ({
    name: screen,
    screen,
    device: 'phone',
    language: 'bn',
    path,
    ...more,
  });
  const edit = '/products/p-hijab/edit';
  const fresh = '/products/new';
  const items = async (page: Page) => {
    await main(page)
      .getByRole('button', { name: /^প্রতিটা আইটেমের দাম আর স্টক/ })
      .click();
  };
  return [
    bn('pfw-short', fresh, { state: newProductShop('bn'), then: withVideo }),
    bn('pfw-nodesign', edit, { state: hijabShop(false, 'bn') }),
    bn('pfw-full', edit, { state: hijabShop(true, 'bn') }),
    bn('pfw-full', edit, { state: hijabShop(true, 'bn'), device: 'desktop' }),
    bn('pfw-items', edit, { state: hijabShop(true, 'bn'), then: items }),
    bn('pfw-items', edit, { state: hijabShop(true, 'bn'), then: items, device: 'desktop' }),
    bn('pfw-photo', edit, {
      state: hijabShop(false, 'bn'),
      then: async (page) => {
        await main(page).getByRole('button', { name: 'ছবি 2: এটি কী' }).click();
      },
    }),
    bn('pfw-designs', edit, {
      state: hijabShop(true, 'bn'),
      then: async (page) => {
        await main(page).getByRole('button', { name: 'নাম দিন', exact: true }).click();
      },
    }),
    bn('pfw-option', fresh, { state: newProductShop('bn'), then: fabric }),
    bn('pfw-colour', fresh, {
      state: newProductShop('bn'),
      then: async (page) => {
        await typed(page);
        await main(page).getByRole('button', { name: 'রং', exact: true }).click();
        await sheet(page).getByRole('button', { name: 'অন্য রং' }).click();
        await page
          .getByRole('dialog', { name: 'রং যোগ করুন' })
          .getByRole('button', { name: 'মেরুন' })
          .click();
      },
    }),
    bn('pfw-imgswatch', fresh, {
      state: newProductShop('bn'),
      then: async (page) => {
        await typed(page);
        await fabric(page);
        await sheet(page).getByRole('switch', { name: 'প্রতিটার ছবি দিন' }).click();
        await sheet(page).getByRole('button', { name: 'ঠিক আছে' }).click();
        await page.getByRole('dialog', { name: 'কাপড়' }).waitFor();
      },
    }),
    bn('pfw-addons', edit, {
      state: hijabShop(true, 'bn'),
      then: async (page) => {
        await main(page)
          .getByRole('button', { name: /^অ্যাড-অন/ })
          .click();
      },
    }),
    bn('pfw-desc', fresh, {
      state: newProductShop('bn'),
      then: async (page) => {
        await typed(page);
        await main(page)
          .getByRole('button', { name: /^বিবরণ/ })
          .click();
        await sheet(page)
          .getByRole('textbox')
          .fill(
            'নরম জর্জেট, ২.৫ গজ লম্বা।\nরং ঠিক ছবির মতো, ধুলে রং যায় না।\nনিকাব আলাদা নিতে পারবেন (অ্যাড-অন)।',
          );
      },
    }),
  ];
}
