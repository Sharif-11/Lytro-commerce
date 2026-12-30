import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { drawnShops, RAHIM } from './support/console-data';
import { mockApi, type ConsoleState } from './support/mock-api';
import { drawnShopLinks, JUNK_SLUG } from './support/shop-link-mock';

// SHOP-LINK-CHANGE-DESIGN SLC-16 (sketch `slc-op-*`): the shop page's name and link rows, changing the link with a
// reason (the holder of a taken name named, Change link off), renaming with the link following or kept, and Settings ›
// Shop links. The page sits at 21 Oct 2026, 14:30 in Dhaka, so a link left today works until 20 Nov 2026 (30 days).

const RAHIM_PAGE = `/shops/${RAHIM}`;
const LINK = `/operator/tenants/${RAHIM}/link`;
const REASON = 'The owner asked on the phone to drop the email from the link.';

/** Rahim Fashion with the sketch's junk link: an email made a link at sign-up. */
function junk(more: ConsoleState = {}): ConsoleState {
  return {
    shops: drawnShops().map((each) => (each.id === RAHIM ? { ...each, slug: JUNK_SLUG } : each)),
    ...more,
  };
}

async function open(page: Page, state: ConsoleState = {}) {
  const log = await mockApi(page, state);
  await page.goto(RAHIM_PAGE);
  await expect(account(page)).toBeVisible();
  return log;
}

/** The account card: its heading's own card. */
const account = (page: Page) =>
  page
    .getByRole('main')
    .getByRole('heading', {
      name: /^(Owner's sign-in and the shop's data|ওনারের লগইন আর শপের ডেটা)$/,
    })
    .locator('xpath=..');

const dialog = (page: Page) => page.getByRole('dialog');

async function openChange(page: Page): Promise<void> {
  await page.getByRole('main').getByRole('button', { name: 'Change link', exact: true }).click();
  await expect(dialog(page).getByRole('heading', { name: 'Change the shop link' })).toBeVisible();
}

async function openRename(page: Page): Promise<void> {
  await page.getByRole('main').getByRole('button', { name: 'Rename', exact: true }).click();
  await expect(dialog(page).getByRole('heading', { name: 'Rename the shop' })).toBeVisible();
}

const submit = (page: Page) => dialog(page).locator('button[type=submit]');

test('the account card names the shop and its link, never changed (sketch slc-op-shop)', async ({
  page,
}) => {
  await open(page, junk());
  await expect(account(page)).toContainText('Shop name');
  await expect(account(page)).toContainText('Rahim Fashion');
  await expect(account(page)).toContainText(`${JUNK_SLUG}.lytro.app · never changed`);
  await expect(account(page).getByRole('button', { name: 'Rename' })).toBeEnabled();
  await expect(account(page).getByRole('button', { name: 'Change link' })).toBeEnabled();
});

test('a link the owner changed lists each old link still working, with its last day', async ({
  page,
}) => {
  const shopLinks = drawnShopLinks();
  shopLinks.history[RAHIM] = {
    lastChange: { at: '2026-10-19T09:00:00.000Z', by: 'owner', operatorEmail: null },
    olds: [
      { slug: 'rahim-fashion-bd', lastDay: '2026-11-18' },
      { slug: JUNK_SLUG, lastDay: '2026-11-02' },
    ],
  };
  await open(page, { shopLinks });
  await expect(account(page)).toContainText(
    'rahim-fashion.lytro.app · changed on 19 Oct 2026 by the shop owner',
  );
  await expect(account(page)).toContainText(
    'Old link rahim-fashion-bd.lytro.app works until 18 Nov 2026; after that it stops and any shop can take the name.',
  );
  await expect(account(page)).toContainText(
    `Old link ${JUNK_SLUG}.lytro.app works until 2 Nov 2026; after that it stops and any shop can take the name.`,
  );
});

test('changing the link: the name typed the seller’s way, a reason, and the card after (sketch slc-op-change, slc-op-changed)', async ({
  page,
}) => {
  const log = await open(page, junk());
  await openChange(page);
  // SLC-8: the sheet opens with the shop's name in the box, and asks about it at once.
  await expect(dialog(page).locator('input[name=address]')).toHaveValue('Rahim Fashion');
  await expect(dialog(page)).toContainText(
    'The old link keeps working until 20 Nov 2026 (the setting: 30 days), then stops',
  );
  await expect(dialog(page)).toContainText(`${JUNK_SLUG}.lytro.app`);
  await expect(dialog(page)).toContainText('The link will be: rahim-fashion.lytro.app');
  await expect(dialog(page)).toContainText(
    'The shop’s own wait between changes (the setting: 90 days) doesn’t apply here',
  );
  expect(log.calls.some((call) => call.path === `${LINK}/check`)).toBe(true);
  // The console's rule: the reason first.
  await expect(submit(page)).toBeDisabled();
  await dialog(page).getByRole('textbox', { name: 'Reason' }).fill(REASON);
  await expect(submit(page)).toBeEnabled();
  await submit(page).click();
  await expect(dialog(page)).toBeHidden();
  await expect(page.getByText('Link changed: rahim-fashion.lytro.app')).toBeVisible();
  expect(log.sent('PUT', LINK)).toEqual({ address: 'Rahim Fashion', reason: REASON });
  await expect(account(page)).toContainText(
    'rahim-fashion.lytro.app · changed today by ops@lytro.app',
  );
  await expect(account(page)).toContainText(
    `Old link ${JUNK_SLUG}.lytro.app works until 20 Nov 2026; after that it stops and any shop can take the name.`,
  );
  // The page's own link under the title follows.
  await expect(page.getByRole('link', { name: 'rahim-fashion.lytro.app' })).toBeVisible();
});

test('a taken name names the shop holding it, offers one free link, and keeps Change link off (sketch slc-op-taken)', async ({
  page,
}) => {
  const log = await open(page, junk());
  await openChange(page);
  const box = dialog(page).locator('input[name=address]');
  await dialog(page).getByRole('textbox', { name: 'Reason' }).fill(REASON);
  await box.fill('Rahim');
  await expect(dialog(page)).toContainText(
    'Another shop has taken this name: Rahim Electronics (rahim.lytro.app). Free: rahim-2.lytro.app',
  );
  await expect(submit(page)).toBeDisabled();
  // Another live shop of the console's own list is named the same way.
  await box.fill('Dhaka Gadget');
  await expect(dialog(page)).toContainText(
    'Another shop has taken this name: Dhaka Gadget House (dhaka-gadget.lytro.app). Free: dhaka-gadget-2.lytro.app',
  );
  await box.fill('support');
  await expect(dialog(page)).toContainText('This name can’t be used; try another.');
  await expect(submit(page)).toBeDisabled();
  // The format states are answered at once, without asking the server.
  const asked = log.calls.filter((call) => call.path === `${LINK}/check`).length;
  await box.fill('mf');
  await expect(dialog(page)).toContainText('Use at least 3 letters.');
  await box.fill('rahimfashion1987@gmail.com');
  await expect(dialog(page)).toContainText('Not an email or a Facebook link; use the shop’s name.');
  await box.fill('★★★');
  await expect(dialog(page)).toContainText('Type another name.');
  await box.fill(`https://${JUNK_SLUG}.lytro.app/p/12`);
  await expect(dialog(page)).toContainText('This is the current link.');
  await expect(submit(page)).toBeDisabled();
  expect(log.calls.filter((call) => call.path === `${LINK}/check`)).toHaveLength(asked);
  // Bangla typed makes its link in English letters, and the free one turns Change link on.
  await box.fill('রহিম ফ্যাশন হাউস');
  await expect(dialog(page)).toContainText('The link will be: rohim-fashion-house.lytro.app');
  await expect(submit(page)).toBeEnabled();
});

test('a refusal at the save is said in the sheet, which stays open', async ({ page }) => {
  await open(
    page,
    junk({
      refuseWrite: {
        path: LINK,
        status: 409,
        code: 'conflict',
        message: 'This shop was deleted, so its link can’t change.',
      },
    }),
  );
  await openChange(page);
  await expect(dialog(page)).toContainText('The link will be: rahim-fashion.lytro.app');
  await dialog(page).getByRole('textbox', { name: 'Reason' }).fill(REASON);
  await submit(page).click();
  await expect(dialog(page)).toContainText('This shop was deleted, so its link can’t change.');
  await expect(dialog(page)).toBeVisible();
});

test('renaming takes the free link along, with a reason (sketch slc-op-rename)', async ({
  page,
}) => {
  const log = await open(page, junk());
  await openRename(page);
  const name = dialog(page).locator('input[name=shopName]');
  await expect(name).toHaveValue('Rahim Fashion');
  // Nothing to save until the name changes.
  await dialog(page).getByRole('textbox', { name: 'Reason' }).fill(REASON);
  await expect(submit(page)).toBeDisabled();
  await name.fill('Rahim Fashion House');
  await expect(dialog(page)).toContainText(
    'The shop link changes too: rahim-fashion-house.lytro.app. The old link works until 20 Nov 2026.',
  );
  await expect(dialog(page)).toContainText('Names need not be unique; only links are.');
  await expect(
    dialog(page).getByRole('checkbox', { name: 'Keep the current link' }),
  ).not.toBeChecked();
  await submit(page).click();
  await expect(dialog(page)).toBeHidden();
  await expect(
    page.getByText('Saved · the shop link is now rahim-fashion-house.lytro.app'),
  ).toBeVisible();
  expect(log.sent('PUT', `/operator/tenants/${RAHIM}/name`)).toEqual({
    shopName: 'Rahim Fashion House',
    address: 'Rahim Fashion House',
    reason: REASON,
  });
  await expect(page.getByRole('heading', { level: 1, name: 'Rahim Fashion House' })).toBeVisible();
  await expect(account(page)).toContainText(
    'rahim-fashion-house.lytro.app · changed today by ops@lytro.app',
  );
});

test('renaming with "Keep the current link" ticked saves the name alone', async ({ page }) => {
  const log = await open(page, junk());
  await openRename(page);
  await dialog(page).locator('input[name=shopName]').fill('Rahim Fashion House');
  await expect(dialog(page)).toContainText('The shop link changes too');
  await dialog(page).getByRole('checkbox', { name: 'Keep the current link' }).check();
  await dialog(page).getByRole('textbox', { name: 'Reason' }).fill(REASON);
  await submit(page).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  expect(log.sent('PUT', `/operator/tenants/${RAHIM}/name`)).toEqual({
    shopName: 'Rahim Fashion House',
    address: null,
    reason: REASON,
  });
  await expect(account(page)).toContainText(`${JUNK_SLUG}.lytro.app · never changed`);
});

test('a new name whose link is taken saves alone, the line saying why', async ({ page }) => {
  const log = await open(page, junk());
  await openRename(page);
  await dialog(page).locator('input[name=shopName]').fill('Rahim');
  await expect(dialog(page)).toContainText(
    'Another shop has taken this name: Rahim Electronics (rahim.lytro.app). Free: rahim-2.lytro.app',
  );
  await expect(dialog(page)).toContainText('The name saves alone; the link stays as it is.');
  await expect(dialog(page).getByRole('checkbox')).toHaveCount(0);
  await dialog(page).getByRole('textbox', { name: 'Reason' }).fill(REASON);
  await submit(page).click();
  await expect(dialog(page)).toBeHidden();
  expect(log.sent('PUT', `/operator/tenants/${RAHIM}/name`)).toEqual({
    shopName: 'Rahim',
    address: null,
    reason: REASON,
  });
});

test('Settings › Shop links: both rows, one changed in place with a reason, which the sheet then says (sketch slc-op-settings, slc-op-setting-hold)', async ({
  page,
}) => {
  const log = await mockApi(page, junk());
  await page.goto('/settings');
  const group = page
    .getByRole('main')
    .locator('section')
    .filter({
      has: page.getByRole('heading', { name: 'Shop links', exact: true }),
    });
  await expect(group).toContainText('How long an old link keeps working');
  await expect(group).toContainText(
    'A new value applies to links changed after it; old links already working keep their date.',
  );
  await expect(group).toContainText('30 days');
  await expect(group).toContainText('Wait between a shop’s own link changes');
  await expect(group).toContainText('90 days');
  await group
    .getByRole('button', { name: 'Change: How long an old link keeps working', exact: true })
    .click();
  await group.getByRole('textbox', { name: 'How long an old link keeps working' }).fill('45');
  const save = group.getByRole('button', { name: 'Save', exact: true });
  await expect(save).toBeDisabled();
  await group.getByRole('textbox', { name: 'Reason' }).fill('Sellers asked for longer');
  await save.click();
  await expect(page.getByText('How long an old link keeps working is now 45 days.')).toBeVisible();
  expect(log.sent('PATCH', '/operator/settings/shop_link_hold_days')).toEqual({
    value: 45,
    reason: 'Sellers asked for longer',
  });
  await expect(group).toContainText('45 days');
  await page.goto(RAHIM_PAGE);
  await openChange(page);
  await expect(dialog(page)).toContainText(
    'The old link keeps working until 5 Dec 2026 (the setting: 45 days)',
  );
});

test('in Bangla: the rows, the sheet and the toast (sketch slc-op-shop, slc-op-change)', async ({
  page,
}) => {
  await open(page, junk({ language: 'bn' }));
  await expect(account(page)).toContainText('শপের নাম');
  await expect(account(page)).toContainText(`${JUNK_SLUG}.lytro.app · কখনো বদলানো হয়নি`);
  await page
    .getByRole('main')
    .getByRole('button', { name: 'শপের লিংক পরিবর্তন করুন', exact: true })
    .click();
  await expect(dialog(page)).toContainText(
    'পুরনো লিংক 20 Nov 2026 পর্যন্ত কাজ করবে (সেটিং: 30 দিন)',
  );
  await expect(dialog(page)).toContainText('লিংক হবে: rahim-fashion.lytro.app');
  await dialog(page).getByRole('textbox', { name: 'কারণ' }).fill(REASON);
  await submit(page).click();
  await expect(page.getByText('লিংক বদলানো হয়েছে: rahim-fashion.lytro.app')).toBeVisible();
  await expect(account(page)).toContainText('আজ বদলেছেন ops@lytro.app');
  await expect(account(page)).toContainText(
    `পুরনো লিংক ${JUNK_SLUG}.lytro.app 20 Nov 2026 পর্যন্ত কাজ করবে`,
  );
});

test('the card and both sheets have no accessibility problem', async ({ page }) => {
  await open(page, junk());
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await openChange(page);
  await dialog(page).locator('input[name=address]').fill('Rahim');
  await expect(dialog(page)).toContainText('Another shop has taken this name');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await dialog(page).getByRole('button', { name: 'Cancel' }).click();
  await openRename(page);
  await dialog(page).locator('input[name=shopName]').fill('Rahim Fashion House');
  await expect(dialog(page)).toContainText('The shop link changes too');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
