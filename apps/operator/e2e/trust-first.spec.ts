import { expect, test, type Page } from '@playwright/test';
import { drawnPayments, REVIEW_RENEWAL, UPGRADE } from './support/console-data';
import { mockApi, type ConsoleState } from './support/mock-api';

// TRUST-FIRST-PAYMENTS (sketch O1 to O13): a payment on for the seller since its TrxID reads as such in the queue, with
// the listener's flag, its figure and filter; approving says it only confirms; rejecting says what stops; the settings
// switch; and the shop page's card that turns trust back on, with a reason. Each test runs on a phone and on a desktop.

const MINUTE = 60 * 1000;
const ago = (ms: number): string => new Date(Date.now() - ms).toISOString();

/** The drawn queue with Sadia's renewal turned on and Arif's upgrade flagged "SMS not found". */
function trustedQueue(): ConsoleState['payments'] {
  return drawnPayments().map((each) =>
    each.id === REVIEW_RENEWAL
      ? {
          ...each,
          trustedAt: ago(30 * MINUTE),
          trustBefore: {
            state: 'grace',
            planId: 'p-starter',
            periodEnd: '2026-10-19T00:00:00+06:00',
          },
        }
      : each.id === UPGRADE
        ? {
            ...each,
            trustedAt: ago(30 * MINUTE),
            smsMissingAt: ago(10 * MINUTE),
            trustBefore: {
              state: 'active',
              planId: 'p-growth',
              periodEnd: '2026-12-01T00:00:00+06:00',
            },
          }
        : each,
  );
}

async function open(page: Page, path: string, state: ConsoleState = {}) {
  const log = await mockApi(page, state);
  await page.goto(path);
  return log;
}

test('the queue marks payments on for the seller, and flags one whose SMS never came (sketch O1, O8, O9)', async ({
  page,
}) => {
  await open(page, '/queue', { payments: trustedQueue() });
  const main = page.getByRole('main');
  await expect(main.getByText('On · SMS not found').first()).toBeVisible();
  await expect(main.getByText('On · needs review').first()).toBeVisible();
  await expect(main.getByText('Phone online, no SMS in 15 minutes')).toBeVisible();
  await expect(main.getByText('Turned on, not checked')).toBeVisible();
  await main
    .getByRole('button', { name: /SMS not found/ })
    .first()
    .click();
  await expect(main.getByText(/saw no SMS for these within 15 minutes/)).toBeVisible();
  await expect(main.getByRole('link', { name: /Arif|Electronics/ }).first()).toBeVisible();
});

test('approving a trusted payment only confirms it; rejecting one says what goes back (sketch O2, O4)', async ({
  page,
}) => {
  await open(page, `/queue/${REVIEW_RENEWAL}?step=approve`, { payments: trustedQueue() });
  await expect(page.getByRole('dialog')).toContainText('is already on');
  await open(page, `/queue/${REVIEW_RENEWAL}?step=reject`, { payments: trustedQueue() });
  await expect(page.getByRole('dialog')).toContainText(
    'The month this renewal added is taken back',
  );
});

test('the settings switch reads on (sketch O7)', async ({ page }) => {
  await open(page, '/settings');
  await expect(page.getByText('Turn on first, check after')).toBeVisible();
});

test('a shop that lost trust can have it turned back on, with a reason (sketch O11 to O13)', async ({
  page,
}) => {
  const log = await open(page, '/shops/ten-0001', {
    shopTrust: {
      'ten-0001': {
        on: false,
        rejected: {
          id: 'pay-1',
          kind: 'renewal',
          amount: '449.00',
          transactionId: 'BKH5X0P3Z9',
          note: 'No money in the bKash statement',
          rejectedAt: ago(60 * MINUTE),
        },
        restoredAt: null,
      },
    },
  });
  // The live chat card's select has an "Off for this shop" too: the card is read by its own words.
  await expect(page.getByText(/A payment was rejected on .* BKH5X0P3Z9/)).toBeVisible();
  await page.getByRole('button', { name: 'Turn back on' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('The TrxID was a typing mistake');
  await dialog.getByRole('button', { name: 'Turn back on' }).click();
  await expect(page.getByText(/Turned back on on /)).toBeVisible();
  expect(log.sent('POST', '/operator/tenants/ten-0001/trust-first/restore')).toEqual({
    reason: 'The TrxID was a typing mistake',
  });
});
