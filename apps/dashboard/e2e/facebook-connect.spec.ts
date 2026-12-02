import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { DAY_ONE, mockApi, SLUG, type ApiLog, type ShopState } from './support/mock-api';
import { connectedMeta, META_STATE, offeredMeta, type MetaFixture } from './support/meta';

// FACEBOOK-CONNECT-PLAN FC-1 to FC-11 (sketch `fc-meta-start` to `fc-disconnect`, `fc-home`): Facebook connect on top of
// Settings › Facebook ও Meta, the hand-typed cards folded under "advanced", Meta's window and its return through
// /auth/meta, the four steps, the connected card, partial, ended, disconnect, and Home's step. Each test runs on a
// phone and on a desktop (playwright.config.ts).

async function open(page: Page, meta: MetaFixture, state: ShopState = {}): Promise<ApiLog> {
  const log = await mockApi(page, { language: 'en', meta, ...state });
  // Meta's window is another site; a blank page stands in for it.
  await page.route('https://www.facebook.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<p>facebook</p>' }),
  );
  await page.goto(`/${SLUG}/settings/meta`);
  return log;
}

/** Meta's window sends the seller back to /auth/meta with its code and Lytro's state. */
async function comeBack(page: Page): Promise<void> {
  await page.goto(`/auth/meta?code=meta-code-e2e&state=${encodeURIComponent(META_STATE)}`);
}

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

test('an offered shop sees Connect Facebook on top, the hand-typed cards folded under advanced', async ({
  page,
}) => {
  await open(page, offeredMeta());
  await expect(main(page).getByRole('heading', { name: 'Connect Facebook' })).toBeVisible();
  for (const what of ['Facebook page', 'Pixel', 'Server events', 'Catalogue']) {
    await expect(main(page).getByText(what, { exact: true })).toBeVisible();
  }
  const fold = main(page).getByRole('button', { name: /Set it up yourself \(advanced\)/ });
  await expect(fold).toHaveAttribute('aria-expanded', 'false');
  await expect(main(page).getByLabel('Meta Pixel ID')).toHaveCount(0);
  await fold.click();
  await expect(fold).toHaveAttribute('aria-expanded', 'true');
  await expect(main(page).getByLabel('Meta Pixel ID')).toBeVisible();
  await expect(main(page).getByText(/FC-|FED-/)).toHaveCount(0);
  await expectAccessible(page);
});

test("connect opens Meta's window in this tab, and its return sets everything up", async ({
  page,
}) => {
  const log = await open(page, offeredMeta());
  await main(page).getByRole('button', { name: 'Connect with Facebook' }).click();
  await expect(page).toHaveURL(
    /^https:\/\/www\.facebook\.com\/v21\.0\/dialog\/oauth\?.*config_id=/,
  );
  expect(
    log.calls.some((call) => call.method === 'POST' && call.path === '/meta-connection/start'),
  ).toBe(true);
  await comeBack(page);
  await expect(page).toHaveURL(new RegExp(`/${SLUG}/settings/meta$`));
  expect(log.sent('POST', '/meta-connection/finish')).toEqual({
    code: 'meta-code-e2e',
    state: META_STATE,
  });
  await expect(main(page).getByText('Megh Fashion')).toBeVisible();
  await expect(main(page).getByText('Facebook page · connected 3 Dec 2026')).toBeVisible();
  await expect(
    main(page).getByText('987654321098765 · events going from the browser'),
  ).toBeVisible();
  await expect(main(page).getByText("going with the business's own key")).toBeVisible();
  await expect(main(page).getByText("Allowed to read the page's posts")).toBeVisible();
  await expect(main(page).getByRole('link', { name: 'See on Facebook' })).toHaveAttribute(
    'href',
    'https://www.facebook.com/102345678901234',
  );
  // The code is spent once: a reload doesn't send it again.
  const finishes = () =>
    log.calls.filter((call) => call.method === 'POST' && call.path === '/meta-connection/finish')
      .length;
  expect(finishes()).toBe(1);
  await page.reload();
  await expect(main(page).getByText('Megh Fashion')).toBeVisible();
  expect(finishes()).toBe(1);
  await expectAccessible(page);
});

test('a hand-typed Pixel is replaced only after the seller says OK (fc-replace-pixel)', async ({
  page,
}) => {
  const log = await open(page, offeredMeta(true));
  await main(page).getByRole('button', { name: 'Connect with Facebook' }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByText('Your Pixel will change')).toBeVisible();
  await expect(sheet.getByText(/You set Pixel 1234…3456 yourself/)).toBeVisible();
  expect(log.calls.some((call) => call.path === '/meta-connection/start')).toBe(false);
  await sheet.getByRole('button', { name: 'OK, connect' }).click();
  await expect(page).toHaveURL(/^https:\/\/www\.facebook\.com\//);
});

test('posts not allowed in the window: what works shows, and Allow opens it again (fc-partial)', async ({
  page,
}) => {
  await open(page, { ...offeredMeta(), finishAs: 'partial' });
  await comeBack(page);
  await expect(main(page).getByText('Megh Fashion')).toBeVisible();
  await expect(main(page).getByText('You did not allow reading posts')).toBeVisible();
  await expect(main(page).getByText('Missing', { exact: true })).toHaveCount(1);
  await main(page).getByRole('button', { name: 'Allow' }).click();
  await expect(page).toHaveURL(/^https:\/\/www\.facebook\.com\//);
});

test('a step that failed says nearly done, and Try again finishes it (fc-meta-down)', async ({
  page,
}) => {
  const log = await open(page, { ...offeredMeta(), finishAs: 'link_failed' });
  await comeBack(page);
  await expect(main(page).getByRole('heading', { name: 'Nearly done' })).toBeVisible();
  await expect(main(page).getByText('Catalogue linked to the Pixel')).toBeVisible();
  await main(page).getByRole('button', { name: 'Try again' }).click();
  await expect(main(page).getByText('Megh Fashion')).toBeVisible();
  expect(log.calls.some((call) => call.path === '/meta-connection/retry')).toBe(true);
});

test('a page another Lytro shop has is refused, and the card stays (fc-page-taken)', async ({
  page,
}) => {
  await open(page, { ...offeredMeta(), finishAs: 'taken' });
  await comeBack(page);
  await expect(
    main(page).getByText('This page is already connected to another Lytro shop.'),
  ).toBeVisible();
  await expect(main(page).getByRole('button', { name: 'Connect with Facebook' })).toBeVisible();
});

test('disconnect says what stays, deletes the key, and keeps the Pixel ID (fc-disconnect)', async ({
  page,
}) => {
  const log = await open(page, connectedMeta());
  await main(page).getByRole('button', { name: 'Disconnect' }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByText('What stays')).toBeVisible();
  await expect(sheet.getByText('What stops')).toBeVisible();
  await sheet.getByRole('button', { name: 'Disconnect' }).click();
  await expect(main(page).getByRole('button', { name: 'Connect with Facebook' })).toBeVisible();
  expect(
    log.calls.some((call) => call.method === 'DELETE' && call.path === '/meta-connection'),
  ).toBe(true);
  await main(page)
    .getByRole('button', { name: /Set it up yourself \(advanced\)/ })
    .click();
  await expect(main(page).getByLabel('Meta Pixel ID')).toHaveValue('987654321098765');
});

test('an ended connection says so, server events stopped, and offers Connect again (fc-expired)', async ({
  page,
}) => {
  await open(page, connectedMeta({ status: 'ended', endedReason: 'expired' }));
  await expect(main(page).getByText('The Facebook connection has ended.')).toBeVisible();
  await expect(main(page).getByText('Ended', { exact: true })).toBeVisible();
  await expect(main(page).getByText('Stopped — back once you reconnect')).toBeVisible();
  await main(page).getByRole('button', { name: 'Connect again' }).last().click();
  await expect(page).toHaveURL(/^https:\/\/www\.facebook\.com\//);
});

test('a shop not offered connect sees the hand-typed cards as before', async ({ page }) => {
  await open(page, { ...offeredMeta(), connect: undefined });
  await expect(main(page).getByLabel('Meta Pixel ID')).toBeVisible();
  await expect(main(page).getByRole('button', { name: 'Connect with Facebook' })).toHaveCount(0);
});

test('Home offers Connect Facebook while it is offered and not connected (fc-home)', async ({
  page,
}) => {
  await mockApi(page, { language: 'en', ...DAY_ONE, meta: offeredMeta() });
  await page.goto(`/${SLUG}`);
  const step = main(page).getByRole('link', { name: /Connect Facebook/ });
  await expect(step).toContainText('Page, Pixel and catalogue in one tap');
  await step.click();
  await expect(page).toHaveURL(new RegExp(`/${SLUG}/settings/meta$`));
});

test('Home shows no Facebook step once the shop is connected', async ({ page }) => {
  await mockApi(page, { language: 'en', ...DAY_ONE, meta: connectedMeta() });
  await page.goto(`/${SLUG}`);
  await expect(main(page).getByText('Add your first product')).toBeVisible();
  await expect(main(page).getByText('Connect Facebook')).toHaveCount(0);
});
