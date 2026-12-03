import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, SLUG, type ApiLog, type ShopState } from './support/mock-api';
import { typeCode } from './support/onboarding-api';

// TENANT-DASHBOARD-DESIGN §7.35 (the owner, 2026-12-03; sketch `np-*`): an owner who signed up with Google, Facebook or
// email opens a shop with no phone, and is asked for it later, never blocked: the last item of Home's first group and
// the "to you" card of SMS settings, both with Payment methods' phone sheet. Each test runs on a phone and a desktop.

async function open(page: Page, path: string, state: ShopState = {}): Promise<ApiLog> {
  const log = await mockApi(page, { language: 'en', ...state });
  await page.goto(`/${SLUG}${path}`);
  return log;
}

function main(page: Page) {
  return page.getByRole('main');
}

function sheet(page: Page) {
  return page.getByRole('dialog');
}

async function expectAccessible(page: Page): Promise<void> {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(result.violations.map((each) => each.id)).toEqual([]);
}

test("Home asks an owner with no phone for it, counts it, and drops it once it's given", async ({
  page,
}) => {
  const log = await open(page, '', { noOwnerPhone: true });
  // The working shop's first group is done but for the phone, so the card stays open at 6 of 7.
  await expect(main(page).getByText('6 of 7 done')).toBeVisible();
  const step = main(page).getByRole('button', { name: /Add your phone number — for order SMS/ });
  await expect(step).toContainText('Customers can then pay by bKash and Nagad too');

  await step.click();
  await expect(sheet(page).getByRole('heading', { name: 'Add your phone number' })).toBeVisible();
  await expect(sheet(page)).toContainText('New-order SMS goes to this number.');
  await sheet(page).getByLabel('Phone number').fill('1711234567');
  await sheet(page).getByRole('button', { name: 'Send code' }).click();
  await typeCode(page, '123456');
  await expectAccessible(page);
  await sheet(page).getByRole('button', { name: 'Verify' }).click();

  await expect(page.getByText('Phone number added. New-order SMS goes to it.')).toBeVisible();
  expect(log.sent('POST', '/me/identities/verify')).toEqual({
    kind: 'phone',
    value: '+8801711234567',
    code: '123456',
  });
  await expect(step).toHaveCount(0);
});

test('a number on another account is refused after its code, offering only another number', async ({
  page,
}) => {
  await open(page, '', { noOwnerPhone: true });
  await main(page)
    .getByRole('button', { name: /Add your phone number — for order SMS/ })
    .click();
  await sheet(page).getByLabel('Phone number').fill('1711234567');
  await sheet(page).getByRole('button', { name: 'Send code' }).click();
  await typeCode(page, '409409');
  await sheet(page).getByRole('button', { name: 'Verify' }).click();
  await expect(sheet(page)).toContainText('This number already has a Lytro account.');
  await expect(sheet(page).getByRole('button', { name: /sign in/i })).toHaveCount(0);
  await sheet(page).getByRole('button', { name: 'Use another number' }).click();
  await expect(sheet(page).getByLabel('Phone number')).toHaveValue('');
});

test('an owner with a phone never sees the step, and the card folds at 6 of 6', async ({
  page,
}) => {
  await open(page, '');
  await expect(
    main(page).getByRole('button', { name: /Get your shop ready · 6 of 6 done/ }),
  ).toBeVisible();
  await expect(main(page).getByText('Add your phone number — for order SMS')).toHaveCount(0);
});

test('SMS settings: the owner with no phone sees their SMS off, and adding it turns new orders on', async ({
  page,
}) => {
  const log = await open(page, '/settings/sms', {
    noOwnerPhone: true,
    phase7: { sms: { ownerPhone: null } },
  });
  await expect(main(page)).toContainText(
    "These go to the owner's phone. You have no phone number yet, so they're off.",
  );
  // A switch of theirs asks for the number instead of saving anything.
  const ownerSwitches = main(page).getByRole('switch');
  await ownerSwitches.last().click();
  await expect(sheet(page).getByRole('heading', { name: 'Add your phone number' })).toBeVisible();
  await sheet(page).getByRole('button', { name: 'Close' }).click();
  expect(log.calls.filter((call) => call.method === 'PATCH')).toHaveLength(0);

  await main(page).getByRole('button', { name: 'Add phone number' }).click();
  await sheet(page).getByLabel('Phone number').fill('1711234567');
  await sheet(page).getByRole('button', { name: 'Send code' }).click();
  await typeCode(page, '123456');
  await sheet(page).getByRole('button', { name: 'Verify' }).click();
  await expect(page.getByText('Phone number added. "New order" SMS is on.')).toBeVisible();
  await expect(main(page)).toContainText('+8801711234567');
  await expect(main(page).getByRole('button', { name: 'Add phone number' })).toHaveCount(0);
});

test("staff on SMS settings read only the line, with no way to add the owner's phone", async ({
  page,
}) => {
  await open(page, '/settings/sms', {
    isOwner: false,
    permissions: ['sms:read'],
    phase7: { sms: { ownerPhone: null } },
  });
  await expect(main(page)).toContainText("To the owner's phone, once the account has one.");
  await expect(main(page).getByRole('button', { name: 'Add phone number' })).toHaveCount(0);
});
