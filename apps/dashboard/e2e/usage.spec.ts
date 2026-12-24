import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { GROWTH } from './support/catalogue';
import { mockApi, SLUG, type ApiLog, type ShopState } from './support/mock-api';
import type { UsageFixture } from './support/usage';

// TENANT-DASHBOARD-DESIGN §7.24, Slice 11.5c: Usage -- every metric against its limit, the one banner for the metric
// nearest its stop, the ways to more room, the auto-buy switches and the day charts. Each test runs on a phone and on a
// desktop (playwright.config.ts).

async function open(page: Page, usage: UsageFixture = {}, state: ShopState = {}): Promise<ApiLog> {
  const log = await mockApi(page, {
    language: 'en',
    ...state,
    money: { hasEmail: true, ...state.money, usage },
  });
  await page.goto(`/${SLUG}/usage`);
  return log;
}

function main(page: Page) {
  return page.getByRole('main');
}

function banner(page: Page) {
  return main(page).getByRole('alert');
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

test('shows every metric, the one banner for the worst, and the ways to more room', async ({
  page,
}) => {
  await open(page);
  await expect(main(page).getByText(/^This cycle: \d+ \w{3} to \d+ \w{3}$/)).toBeVisible();
  await expect(banner(page)).toHaveText('Products at 80%: room for 20 more. An email went too.');
  for (const figure of [
    '80 / 100 · total',
    '1 / 2 · total',
    '0.9 GB / 2 GB · total',
    '48,210 / 200,000 · resets each cycle',
    '6 / 10 · resets each cycle',
  ]) {
    await expect(main(page).getByText(figure)).toBeVisible();
  }
  // From 80%, the metric's own add-on and the suggested plan, each opening its sheet.
  await expect(
    main(page).getByRole('link', { name: 'the Extra 500 products add-on' }),
  ).toHaveAttribute('href', `/${SLUG}/addons?buy=extra_products`);
  await expect(main(page).getByRole('link', { name: 'the Growth plan' })).toHaveAttribute(
    'href',
    `/${SLUG}/plan?plan=${GROWTH}`,
  );
  // The one pack switch, for the one metric with packs; media bandwidth is no limit (D9-31). OVER-QUOTA-ORDERS-DESIGN
  // OQ-8: the month's orders carry the switch that unlocks new orders past the quota with credits, off.
  await expect(
    main(page).getByRole('switch', { name: 'Buy a 100,000 pack when requests reach 100%' }),
  ).not.toBeChecked();
  await expect(
    main(page).getByRole('switch', {
      name: 'When the quota is used, unlock new orders with credits by themselves',
    }),
  ).not.toBeChecked();
  await expect(main(page).getByRole('switch')).toHaveCount(2);
  await expect(main(page).getByText('today · 3,600')).toBeVisible();
  await expect(main(page).getByText(/bandwidth/i)).toHaveCount(0);
  await expectAccessible(page);
});

test('dates the run-out from the server, and offers auto-buy, then the pack, as requests near their allowance', async ({
  page,
}) => {
  await open(page, { used: { products: 70, requests: 160_000 }, runsOutDays: { requests: 5 } });
  await expect(banner(page)).toContainText(
    'API requests at 80%: 160,000 of 200,000. At this pace the allowance runs out on',
  );
  await expect(banner(page).getByRole('link', { name: 'Turn on auto-buy' })).toHaveAttribute(
    'href',
    `/${SLUG}/addons?pack=requests`,
  );
  await expect(main(page).getByText(/^at this pace, runs out \d+ \w{3}$/)).toBeVisible();

  await page.unrouteAll();
  await open(page, { used: { products: 70, requests: 190_000 }, runsOutDays: { requests: 1 } });
  await expect(banner(page)).toContainText('API requests at 95%: 190,000 of 200,000.');
  await expect(banner(page).getByRole('link', { name: 'Buy 100,000 · ৳20' })).toHaveAttribute(
    'href',
    `/${SLUG}/addons?pack=requests`,
  );
  await expect(main(page).getByRole('link', { name: 'a 100,000 pack for ৳20' })).toBeVisible();
});

test('tells of the grace and its SMS past the allowance, and sends a shop whose auto-buy could not pay to top up', async ({
  page,
}) => {
  await open(page, { used: { products: 70, requests: 205_000 } });
  await expect(banner(page)).toContainText(
    'API requests used up: 205,000 of 200,000. The catalogue keeps answering up to 220,000',
  );
  await expect(banner(page)).toContainText('An email and a free SMS went too.');
  await expect(banner(page).getByRole('link', { name: '100,000 pack · ৳20' })).toBeVisible();

  await page.unrouteAll();
  await open(page, {
    used: { products: 70, requests: 204_000 },
    autoBuy: { requests: true, failed: true },
  });
  await expect(banner(page)).toContainText(
    'Auto-buy couldn’t buy a pack: your credits were too short.',
  );
  await expect(banner(page).getByRole('link', { name: 'Top up' })).toHaveAttribute(
    'href',
    `/${SLUG}/balance?topup=1`,
  );
  await expect(main(page).getByText('Couldn’t buy: your credits were too short')).toBeVisible();
});

test("names a full total's add-on, and what further free SMS cost", async ({ page }) => {
  await open(page, { used: { products: 70, seats: 2 } });
  // OVER-QUOTA-ORDERS-DESIGN decision 22: past the plan's seats nobody is refused; a seat costs its credits.
  await expect(banner(page)).toHaveText(
    'Seats are full: 2 of 2. Then 4,900 credits a staff seat. An email went too.One seat · ৳33',
  );
  await expect(banner(page).getByRole('link', { name: 'One seat · ৳33' })).toHaveAttribute(
    'href',
    `/${SLUG}/addons?buy=extra_seat`,
  );

  await page.unrouteAll();
  await open(page, { used: { products: 70, essential_sms_monthly: 10 } });
  await expect(banner(page)).toHaveText(
    'Free SMS used: 10 of 10 this month. Further essential SMS cost 55 credits each from your credits. An email went too.',
  );
});

test('switches auto-buy, and reads it again', async ({ page }) => {
  const log = await open(page);
  const requests = main(page).getByRole('switch', {
    name: 'Buy a 100,000 pack when requests reach 100%',
  });
  await requests.click();
  await expect(requests).toBeChecked();
  expect(log.sent('PATCH', '/addons/auto-buy')).toEqual({ requests: true });
});

test('shows staff who may only read the figures, without the owner’s channels or a way to buy', async ({
  page,
}) => {
  await open(
    page,
    { used: { products: 70, seats: 2 } },
    { isOwner: false, permissions: ['payments:read'] },
  );
  await expect(banner(page)).toHaveText(
    'Seats are full: 2 of 2. No one can be added or brought back until there is room.',
  );
  await expect(
    main(page).getByRole('switch', { name: 'Buy a 100,000 pack when requests reach 100%' }),
  ).toBeDisabled();
});

test("opens the suggested plan's upgrade from “To raise it”", async ({ page }) => {
  await open(page);
  await main(page).getByRole('link', { name: 'the Growth plan' }).click();
  await expect(
    page.getByRole('dialog').getByRole('heading', { name: 'Upgrade to Growth' }),
  ).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/${SLUG}/plan$`));
});

test('reads in Bangla', async ({ page }) => {
  await mockApi(page, { money: { hasEmail: true } });
  await page.goto(`/${SLUG}/usage`);
  await expect(banner(page)).toHaveText('প্রোডাক্ট 80%: আর 20টার জায়গা আছে। একটা ইমেইলও গেছে।');
  await expectAccessible(page);
});

test('the orders handled head the card: this period and today, each against its limit (§7.32)', async ({
  page,
}) => {
  await open(page);
  const rows = main(page).locator('.num', { hasText: ' / ' });
  await expect(rows.nth(0)).toContainText('212 / 300');
  await expect(rows.nth(0)).toContainText('resets each cycle');
  await expect(rows.nth(1)).toContainText('9 / 50');
  await expect(rows.nth(1)).toContainText('resets each day');
});

test('a trial counts its orders in all, and near the limit the plan that raises it is offered (§7.32)', async ({
  page,
}) => {
  await open(page, { trial: true });
  // OQ-1: orders are counted as they arrive, not as they are handled; a trial has no auto-unlock switch (OQ-5).
  await expect(main(page)).toContainText('Orders in your trial');
  await expect(main(page)).toContainText('18 / 25');
  await expect(main(page).getByRole('switch', { name: /unlock new orders/ })).toHaveCount(0);

  await open(page, { used: { orders_monthly: 288 } });
  await expect(banner(page)).toContainText('Orders this month at 95%: room for 12 more.');
  await expect(banner(page).getByRole('link')).toHaveAttribute('href', /\/plan\?plan=/);
});

test('at its limit the orders say what stops, in plain words (QTA-01)', async ({ page }) => {
  await open(page, { used: { orders_monthly: 300 } });
  await expect(banner(page)).toContainText(
    'Your plan handles 300 orders this period, and that is used up.',
  );
});
