import { expect, test, type Page } from '@playwright/test';
import { mockApi, SLUG, type ShopState } from './support/mock-api';
import { TRUSTED_PLAN, trustedRejected, withTrusted } from './support/trust-first';

// TRUST-FIRST-PAYMENTS (sketch D1 to D8): a plan turned on at its TrxID reads as on and being checked, in Billing and on
// Plan, its invoice after the check; rejected, the shop reads that it went back, on Plan, in Billing and on Home; and the
// page's return says the plan is on. Each test runs on a phone and on a desktop (playwright.config.ts).

const main = (page: Page) => page.getByRole('main');

async function open(page: Page, path: string, state: ShopState = {}): Promise<void> {
  await mockApi(page, { language: 'en', ...state });
  await page.goto(`/${SLUG}${path}`);
}

test('Billing: a trusted payment is on and being checked, its invoice after the check (sketch D2)', async ({
  page,
}) => {
  await open(page, `/billing/${TRUSTED_PLAN.id}`, {
    money: { payments: withTrusted(TRUSTED_PLAN) },
  });
  // The detail's chip; on a phone the list beside it is hidden.
  await expect(main(page).getByText('On · being checked').last()).toBeVisible();
  await expect(
    main(page).getByText(/The plan is already on\. Lytro support is matching/),
  ).toBeVisible();
  await expect(main(page).getByText('After the check')).toBeVisible();
  await expect(main(page).getByText('Lytro support is matching it')).toBeVisible();
});

test('Plan: on while it is checked, and back as it was when rejected (sketch D3, D6)', async ({
  page,
}) => {
  await open(page, '/plan', { money: { payments: withTrusted(TRUSTED_PLAN) } });
  await expect(
    main(page).getByText(/payment is being checked\. The plan is already on; if no money is found/),
  ).toBeVisible();
  await open(page, '/plan', { money: { payments: withTrusted(trustedRejected('en')) } });
  await expect(
    main(page).getByText(/payment was rejected: .* The plan went back to how it was\./),
  ).toBeVisible();
});

test('Billing and Home: a rejected trusted payment says the plan went back (sketch D5, D8)', async ({
  page,
}) => {
  await open(page, `/billing/${TRUSTED_PLAN.id}`, {
    money: { payments: withTrusted(trustedRejected('en')) },
  });
  await expect(main(page).getByText(/What this payment turned on is off again/)).toBeVisible();
  await expect(main(page).getByText('Rejected by Lytro support · back as it was')).toBeVisible();
  await open(page, '', {
    money: {
      payments: withTrusted(trustedRejected('en')),
      needing: {
        id: TRUSTED_PLAN.id,
        kind: 'purchase',
        amount: '449.00',
        state: 'rejected',
        trusted: true,
      },
    },
  });
  await expect(
    main(page).getByText(/payment not found · the plan is back as it was/),
  ).toBeVisible();
});

test('back from the payment page, the plan is on and being checked (sketch D1)', async ({
  page,
}) => {
  await open(page, '/plan?session_id=pay_9f2kq7x1&status=trusted', {
    money: { payments: withTrusted(TRUSTED_PLAN) },
  });
  await expect(page.getByText('Your plan is on. The payment is being checked.')).toBeVisible();
});
