import { expect, test, type Page } from '@playwright/test';
import { mockApi } from './support/mock-api';

// FACEBOOK-CONNECT-PLAN FC-42 to FC-44 (sketch `fcc-ai-settings`, `fcc-plan-ai`, `fcc-plan-ai-trial`, `fcc-ai-report`):
// Settings › AI ইমপোর্ট and what its save sends, the plan editor's AI block, and the spend report's rows and totals.

function main(page: Page) {
  return page.getByRole('main');
}

test('the AI import settings show this month against the cap, and save what was changed (FC-42, FC-65)', async ({
  page,
}) => {
  const log = await mockApi(page, { language: 'en' });
  await page.goto('/settings/ai-import');
  await expect(main(page).getByRole('heading', { name: 'AI import' })).toBeVisible();
  await expect(main(page).getByText('This month: $1.84 of $20.00')).toBeVisible();
  await main(page).getByRole('textbox', { name: 'Price per AI-read post' }).fill('0.75');
  await main(page).getByRole('switch', { name: 'AI import' }).click();
  await main(page).getByRole('button', { name: 'Save' }).click();
  await expect
    .poll(
      () =>
        log.calls.find((call) => call.method === 'PUT' && call.path === '/operator/ai-import')
          ?.body,
    )
    .toMatchObject({
      enabled: false,
      priceBdt: 0.75,
      model: 'gemini-3.5-flash-lite',
      monthlyCapUsd: 20,
    });
});

test("a paid plan's editor has the free AI a month; the trial's has its posts (FC-43)", async ({
  page,
}) => {
  await mockApi(page, { language: 'en' });
  await page.goto('/plans');
  await page.getByRole('button', { name: /Edit Starter/ }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByRole('heading', { name: 'AI import' })).toBeVisible();
  await expect(
    sheet.getByRole('textbox', { name: 'Free AI every billing month (৳)' }),
  ).toBeVisible();
  await expect(
    sheet.getByRole('textbox', { name: 'Posts read with AI, in the whole trial' }),
  ).toHaveCount(0);
});

test('the spend report lists each shop, its real cost and what was charged, with a total (FC-44)', async ({
  page,
}) => {
  await mockApi(page, { language: 'en' });
  await page.goto('/reports/ai-import');
  await expect(main(page).getByRole('heading', { name: 'AI import spend' })).toBeVisible();
  await expect(main(page).getByRole('row')).toHaveCount(7);
  await expect(main(page).getByRole('row', { name: /Megh Fashion/ })).toContainText('212');
  await expect(main(page).getByRole('row', { name: /Total/ })).toContainText('453');
});
