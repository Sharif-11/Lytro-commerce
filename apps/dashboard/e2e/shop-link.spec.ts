import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, SLUG, type ApiLog, type ShopState } from './support/mock-api';
import { drawnShopLink, SLC_OLD, type ShopLinkFixture } from './support/shop-link';

// SHOP-LINK-CHANGE-DESIGN (approved by the owner 2026-12-29; the sketch's `slc-*`): Settings › Shop details' link card --
// the owner's change with its live check and confirm, every verdict's words, the wait, taking an old link back, staff,
// a new shop name that takes its link along (SLC-19), and an old link's address moving to the new one (TEN-31, SLC-15).
// Each test runs on a phone and on a desktop (playwright.config.ts). The shop is the sketch's মেঘ ফ্যাশন, whose junk link
// from sign-up is meghfashion981-gmail-com.

async function open(
  page: Page,
  path: string,
  state: ShopState & { shopLink: ShopLinkFixture },
): Promise<ApiLog> {
  const log = await mockApi(page, { language: 'bn', ...state });
  // Opened by the link the test names; a shop whose link changed moves there (TEN-31).
  await page.goto(`/${SLUG}${path}`);
  await expect(page).toHaveURL(new RegExp(`^[^?]*/${state.shopLink.slug}${path}`));
  // The page's saved details and the card are read before anything is typed over them.
  await expect(page.locator('input[name="shopName"]')).not.toHaveValue('');
  await page.waitForLoadState('networkidle');
  return log;
}

const main = (page: Page) => page.getByRole('main');
const card = (page: Page) => main(page).getByTestId('shop-link-card');
const sheet = (page: Page) => page.getByRole('dialog', { name: 'শপের লিংক পরিবর্তন করুন' });
const box = (page: Page) => sheet(page).getByLabel('লিংকের নাম');
const saveIn = (page: Page) => sheet(page).getByRole('button', { name: 'সেভ করুন' });
const pageSave = (page: Page) => main(page).getByRole('button', { name: 'সেভ করুন' }).first();

/** The sketch's shop before its change. */
const beforeChange = (): ShopLinkFixture => drawnShopLink(SLC_OLD);

/** The sketch's shop after its change on 29 Dec 2026: the old link works until 28 Jan 2027, the next change from 29 Mar. */
const afterChange = (): ShopLinkFixture =>
  drawnShopLink('megh-fashion', {
    olds: [{ slug: SLC_OLD, lastDay: '2027-01-28' }],
    nextChangeOn: '2027-03-29',
  });

test('the owner changes the link: the shop’s name in the box, the live line, the confirm, then the new address (slc-edit-bangla, slc-confirm, slc-done)', async ({
  page,
}) => {
  const log = await open(page, '/settings/shop', { shopLink: beforeChange() });
  await expect(card(page).getByRole('group', { name: 'শপের লিংক' })).toContainText(
    `${SLC_OLD}.lytro.app`,
  );
  // The built line that the link never changes is gone: it no longer is true.
  await expect(main(page).getByText('লিংক একবারই ঠিক হয়; নাম বদলালেও বদলায় না।')).toHaveCount(0);
  await card(page).getByRole('button', { name: 'শপের লিংক পরিবর্তন করুন' }).click();

  // SLC-8: the sheet opens with the shop's name, and the link it makes is free.
  await expect(sheet(page).getByText('এখনকার লিংক')).toBeVisible();
  await expect(sheet(page).getByText(`${SLC_OLD}.lytro.app`)).toBeVisible();
  await expect(box(page)).toHaveValue('মেঘ ফ্যাশন');
  await expect(sheet(page).getByTestId('link-verdict')).toHaveText(
    'লিংক হবে: megh-fashion.lytro.app',
  );
  await expect(sheet(page).getByText('একবার বদলালে আবার বদলাতে পারবেন 90 দিন পর।')).toBeVisible();
  await saveIn(page).click();

  // SLC-9: now → new and the owner's one line.
  const confirm = page.getByRole('dialog', { name: 'লিংক বদলাবেন?' });
  await expect(confirm).toContainText(`এখন${SLC_OLD}.lytro.app`);
  await expect(confirm).toContainText('নতুনmegh-fashion.lytro.app');
  await expect(confirm).toContainText(
    'ফেসবুক পেজ, পোস্ট এবং অ্যাডে সবসময় নতুন লিংক ব্যবহার করুন।',
  );
  await confirm.getByRole('button', { name: 'হ্যাঁ, বদলান' }).click();

  // SLC-10: the toast, the tip, the new link, the old link's last day with ফিরিয়ে আনুন, the button off with the date.
  await expect(page.getByRole('status').filter({ hasText: 'লিংক বদলানো হয়েছে' })).toBeVisible();
  await expect(page).toHaveURL(/\/megh-fashion\/settings\/shop$/);
  expect(log.sent('PUT', '/shop/link')).toEqual({ address: 'megh-fashion' });
  await expect(card(page)).toContainText(
    'ফেসবুক পেজ, পোস্ট এবং অ্যাডে সবসময় নতুন লিংক ব্যবহার করুন।',
  );
  await expect(card(page).getByRole('group', { name: 'শপের লিংক' })).toContainText(
    'megh-fashion.lytro.app',
  );
  await expect(card(page)).toContainText('পুরনো লিংক 28 Jan 2027 পর্যন্ত কাজ করবে। ফিরিয়ে আনুন');
  await expect(card(page)).toContainText(`${SLC_OLD}.lytro.app`);
  await expect(card(page).getByRole('button', { name: 'শপের লিংক পরিবর্তন করুন' })).toBeDisabled();
  await expect(card(page)).toContainText(
    'আবার বদলাতে পারবেন 29 Mar 2027 থেকে; আগে দরকার হলে লিট্রো সাপোর্টে বলুন।',
  );
  // The shell follows at once: the side column's link (from 1280 px) is the new one.
  if ((page.viewportSize()?.width ?? 0) >= 1280) {
    await expect(page.getByText('megh-fashion.lytro.app').first()).toBeVisible();
  }
});

test('every verdict under the box has its words, and Save waits for a free link (slc-edit-*)', async ({
  page,
}) => {
  await open(page, '/settings/shop', { shopLink: beforeChange() });
  await card(page).getByRole('button', { name: 'শপের লিংক পরিবর্তন করুন' }).click();
  const line = sheet(page).getByTestId('link-verdict');

  // Nothing typed: nothing said, Save off (`slc-edit-empty`).
  await box(page).fill('');
  await expect(line).toHaveCount(0);
  await expect(box(page)).toHaveAttribute('placeholder', 'যেমন: Megh Fashion');
  await expect(saveIn(page)).toBeDisabled();

  for (const [typed, words] of [
    ['Megh', 'এই নাম আরেকটা শপ নিয়ে নিয়েছে।'],
    ['support', 'এই নামটা নেওয়া যাবে না, অন্য নাম দিন।'],
    ['mf', 'কমপক্ষে 3টা অক্ষর দিন।'],
    ['★★★', 'অন্য নাম লিখুন।'],
    ['meghfashion981@gmail.com', 'ইমেইল বা ফেসবুক লিংক নয়, শপের নাম দিন।'],
    ['https://www.facebook.com/meghfashion', 'ইমেইল বা ফেসবুক লিংক নয়, শপের নাম দিন।'],
    ['meghfashion981 gmail com', 'এটাই এখনকার লিংক।'],
  ] as const) {
    await box(page).fill(typed);
    await expect(line.first(), typed).toHaveText(words);
    await expect(saveIn(page), typed).toBeDisabled();
  }

  // A pasted Lytro link keeps only its name; Bangla is written in English letters (`slc-edit`, `slc-edit-bangla`).
  await box(page).fill('https://megh-shop.lytro.app/p/shirt');
  await expect(line).toHaveText('লিংক হবে: megh-shop.lytro.app');
  await expect(saveIn(page)).toBeEnabled();
  await box(page).fill('Megh Fashion');
  await expect(line).toHaveText('লিংক হবে: megh-fashion.lytro.app');

  // A taken name offers ONE free link; tapping it fills the box (`slc-edit-taken`).
  await box(page).fill('Megh');
  await expect(sheet(page).getByText('এটা নিতে পারেন:')).toBeVisible();
  await sheet(page).getByRole('button', { name: 'megh-2.lytro.app' }).click();
  await expect(box(page)).toHaveValue('megh-2');
  await expect(line).toHaveText('লিংক হবে: megh-2.lytro.app');
  await expect(saveIn(page)).toBeEnabled();

  // "না" in the confirm goes back to the sheet with what was typed.
  await saveIn(page).click();
  await page
    .getByRole('dialog', { name: 'লিংক বদলাবেন?' })
    .getByRole('button', { name: 'না' })
    .click();
  await expect(box(page)).toHaveValue('megh-2');
});

test('a name taken meanwhile is refused at the confirm and asked again in the sheet (two shops at once)', async ({
  page,
}) => {
  const link = beforeChange();
  const log = await open(page, '/settings/shop', { shopLink: link });
  await card(page).getByRole('button', { name: 'শপের লিংক পরিবর্তন করুন' }).click();
  await expect(sheet(page).getByTestId('link-verdict')).toHaveText(
    'লিংক হবে: megh-fashion.lytro.app',
  );
  await saveIn(page).click();
  // Another shop takes megh-fashion before this one confirms.
  link.taken['megh-fashion'] = 'megh-fashion-2';
  await page
    .getByRole('dialog', { name: 'লিংক বদলাবেন?' })
    .getByRole('button', { name: 'হ্যাঁ, বদলান' })
    .click();
  await expect(sheet(page).getByText('এই নাম আরেকটা শপ নিয়ে নিয়েছে।')).toBeVisible();
  await expect(sheet(page).getByRole('button', { name: 'megh-fashion-2.lytro.app' })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/${SLC_OLD}/settings/shop$`));
  expect(log.sent('PUT', '/shop/link')).toEqual({ address: 'megh-fashion' });
});

test('inside the wait the button is off, with the date and Lytro support for sooner (slc-locked)', async ({
  page,
}) => {
  await open(page, '/settings/shop', { shopLink: afterChange(), language: 'en' });
  await expect(card(page).getByRole('button', { name: 'Change the shop link' })).toBeDisabled();
  await expect(card(page)).toContainText('The old link works until 28 Jan 2027. Take it back');
  await expect(card(page)).toContainText(
    'You can change it again from 29 Mar 2027; ask Lytro support if you need it sooner.',
  );
  // No tip on a later visit.
  await expect(card(page)).not.toContainText('Always use the new link');
  await card(page).getByRole('button', { name: 'Lytro support' }).click();
  await expect(page.getByRole('dialog', { name: /Lytro/ })).toBeVisible();
  const result = await new AxeBuilder({ page }).include('[data-testid="shop-link-card"]').analyze();
  expect(result.violations.map((each) => each.id)).toEqual([]);
});

test('an old link still working is taken back, and the wait keeps its date (slc-undo-card, slc-undo)', async ({
  page,
}) => {
  const log = await open(page, '/settings/shop', {
    shopLink: drawnShopLink('megh-fashion-bd', {
      olds: [{ slug: 'megh-fashion', lastDay: '2027-01-28' }],
      nextChangeOn: '2027-03-29',
    }),
  });
  await card(page).getByRole('button', { name: 'ফিরিয়ে আনুন' }).click();
  const undo = page.getByRole('dialog', { name: 'আগের লিংক ফিরিয়ে আনবেন?' });
  await expect(undo).toContainText('এখনmegh-fashion-bd.lytro.app');
  await expect(undo).toContainText('আবারmegh-fashion.lytro.app');
  await expect(undo).toContainText('ফেসবুক পেজ, পোস্ট এবং অ্যাডে সবসময় নতুন লিংক ব্যবহার করুন।');
  await undo.getByRole('button', { name: 'হ্যাঁ, ফিরিয়ে আনুন' }).click();

  await expect(page).toHaveURL(/\/megh-fashion\/settings\/shop$/);
  expect(log.sent('PUT', '/shop/link')).toEqual({ address: 'megh-fashion' });
  await expect(card(page).getByRole('group', { name: 'শপের লিংক' })).toContainText(
    'megh-fashion.lytro.app',
  );
  await expect(card(page)).toContainText('megh-fashion-bd.lytro.app');
  await expect(card(page)).toContainText('আবার বদলাতে পারবেন 29 Mar 2027 থেকে');
  // A take-back leaves no tip (`slc-locked`).
  await expect(card(page)).not.toContainText('ফেসবুক পেজ, পোস্ট এবং অ্যাডে');
});

test('staff see the link with Copy and that only the owner changes it; a new name saves alone (slc-staff)', async ({
  page,
}) => {
  const log = await open(page, '/settings/shop', {
    shopLink: afterChange(),
    language: 'en',
    isOwner: false,
    permissions: ['settings:manage'],
  });
  await expect(card(page).getByRole('group', { name: 'Shop link' })).toContainText(
    'megh-fashion.lytro.app',
  );
  await expect(card(page).getByRole('button', { name: 'Copy' })).toBeVisible();
  await expect(card(page)).toContainText('Only the shop’s owner can change the link.');
  await expect(card(page).getByRole('button', { name: 'Change the shop link' })).toHaveCount(0);
  await expect(card(page)).not.toContainText('The old link works until');

  await main(page).getByLabel('Shop name').fill('Megh Fashion House');
  await expect(main(page).getByTestId('name-follow')).toHaveCount(0);
  await main(page).getByRole('button', { name: 'Save' }).first().click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();
  expect(log.sent('PATCH', '/shop-settings')).not.toHaveProperty('address');
  expect(log.calls.filter((call) => call.path === '/shop/link/check')).toEqual([]);
});

test('a new name takes its free link along with the one Save (slc-name-follow, slc-name-saved)', async ({
  page,
}) => {
  const log = await open(page, '/settings/shop', { shopLink: beforeChange() });
  await main(page).getByLabel('শপের নাম').fill('মেঘ ফ্যাশন হাউস');
  const note = main(page).getByTestId('name-follow');
  await expect(note).toContainText('শপের লিংকও বদলে যাবে: megh-fashion-house.lytro.app');
  await expect(note).toContainText('ফেসবুক পেজ, পোস্ট এবং অ্যাডে সবসময় নতুন লিংক ব্যবহার করুন।');
  await expect(note.getByRole('checkbox', { name: 'পুরনো লিংকই রাখুন' })).not.toBeChecked();
  await pageSave(page).click();

  await expect(
    page
      .getByRole('status')
      .filter({ hasText: 'সেভ হয়েছে · শপের লিংক এখন megh-fashion-house.lytro.app' }),
  ).toBeVisible();
  expect(log.sent('PATCH', '/shop-settings')).toMatchObject({
    shopName: 'মেঘ ফ্যাশন হাউস',
    address: 'megh-fashion-house',
  });
  await expect(page).toHaveURL(/\/megh-fashion-house\/settings\/shop$/);
  await expect(card(page).getByRole('group', { name: 'শপের লিংক' })).toContainText(
    'megh-fashion-house.lytro.app',
  );
  await expect(card(page)).toContainText('পুরনো লিংক 28 Jan 2027 পর্যন্ত কাজ করবে।');
  await expect(card(page)).toContainText(
    'ফেসবুক পেজ, পোস্ট এবং অ্যাডে সবসময় নতুন লিংক ব্যবহার করুন।',
  );
  await expect(note).toHaveCount(0);
});

test('a new name whose link is taken keeps Save off until a link is picked, typed or kept (slc-name-taken, slc-name-typed)', async ({
  page,
}) => {
  const log = await open(page, '/settings/shop', { shopLink: beforeChange() });
  await main(page).getByLabel('শপের নাম').fill('মেঘ');
  const note = main(page).getByTestId('name-follow');
  await expect(note).toContainText('এই নাম আরেকটা শপ নিয়ে নিয়েছে।');
  await expect(note).toContainText('এটা নিতে পারেন:');
  await expect(note.getByLabel('লিংকের নাম')).toHaveValue('');
  await expect(pageSave(page)).toBeDisabled();

  // The one free link, picked.
  await note.getByRole('button', { name: 'megh-2.lytro.app' }).click();
  await expect(note.getByLabel('লিংকের নাম')).toHaveValue('megh-2');
  await expect(note).toContainText('লিংক হবে: megh-2.lytro.app');
  await expect(pageSave(page)).toBeEnabled();

  // One typed: free, with the owner's line.
  await note.getByLabel('লিংকের নাম').fill('Megh BD');
  await expect(note).toContainText('লিংক হবে: megh-bd.lytro.app');
  await expect(note).toContainText('ফেসবুক পেজ, পোস্ট এবং অ্যাডে সবসময় নতুন লিংক ব্যবহার করুন।');
  await note.getByLabel('লিংকের নাম').fill('support');
  await expect(note).toContainText('এই নামটা নেওয়া যাবে না, অন্য নাম দিন।');
  await expect(pageSave(page)).toBeDisabled();

  // The current link kept: the name saves alone.
  await note.getByRole('checkbox', { name: 'পুরনো লিংকই রাখুন' }).check();
  await expect(pageSave(page)).toBeEnabled();
  await pageSave(page).click();
  await expect(page.getByRole('status').filter({ hasText: 'সেভ হয়েছে' })).toBeVisible();
  expect(log.sent('PATCH', '/shop-settings')).toMatchObject({ shopName: 'মেঘ' });
  expect(log.sent('PATCH', '/shop-settings')).not.toHaveProperty('address');
  await expect(page).toHaveURL(new RegExp(`/${SLC_OLD}/settings/shop$`));
});

test('a new name with nothing to make a link from asks for one, with no suggestion', async ({
  page,
}) => {
  await open(page, '/settings/shop', { shopLink: beforeChange() });
  await main(page).getByLabel('শপের নাম').fill('★★★');
  const note = main(page).getByTestId('name-follow');
  await expect(note).toContainText('অন্য নাম লিখুন।');
  await expect(note).not.toContainText('এটা নিতে পারেন:');
  await expect(note.getByLabel('লিংকের নাম')).toBeVisible();
  await expect(pageSave(page)).toBeDisabled();
});

test('a new name inside the wait says the link stays, and the name saves alone (slc-name-wait)', async ({
  page,
}) => {
  const log = await open(page, '/settings/shop', { shopLink: afterChange() });
  await main(page).getByLabel('শপের নাম').fill('মেঘ ফ্যাশন হাউস');
  await expect(main(page).getByTestId('name-follow')).toHaveText(
    'লিংক এখন বদলাবে না, আবার বদলাতে পারবেন 29 Mar 2027 থেকে।',
  );
  await expect(pageSave(page)).toBeEnabled();
  await pageSave(page).click();
  await expect(page.getByRole('status').filter({ hasText: 'সেভ হয়েছে' })).toBeVisible();
  expect(log.sent('PATCH', '/shop-settings')).not.toHaveProperty('address');
  expect(log.calls.filter((call) => call.path === '/shop/link/check')).toEqual([]);
});

test('a new name that makes the link it has shows nothing about the link', async ({ page }) => {
  await open(page, '/settings/shop', { shopLink: drawnShopLink('megh-fashion') });
  await main(page).getByLabel('শপের নাম').fill('Megh  Fashion!');
  await main(page).getByLabel('শপের নাম').press('End');
  await page.waitForTimeout(600);
  await expect(main(page).getByTestId('name-follow')).toHaveCount(0);
  await expect(pageSave(page)).toBeEnabled();
});

test('an old link’s address moves to the shop’s link, the rest of the path and the query kept (TEN-31, SLC-15)', async ({
  page,
}) => {
  await mockApi(page, { language: 'bn', shopLink: afterChange() });
  await page.goto(`/${SLC_OLD}/orders?q=01711`);
  await expect(page).toHaveURL(/\/megh-fashion\/orders\?q=01711$/);
  await expect(page.getByText('এই শপটা পাওয়া যায়নি')).toHaveCount(0);
  await expect(main(page)).toBeVisible();
});
