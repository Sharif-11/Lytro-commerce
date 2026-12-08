import { randomUUID } from 'node:crypto';
import { expect, type Page } from '@playwright/test';
import type { CartLine } from '../../src/lib/cart/cart-store';
import {
  idOf,
  type Language,
  meghShop,
  type Refusal,
  RUMANA_PASSWORD,
  type SentOrder,
  type ShopFixture,
  type ShopperFixture,
} from './fixtures';
import { MOCK_PORT, STOREFRONT_PORT } from './mock-server';

const MOCK = `http://127.0.0.1:${String(MOCK_PORT)}`;

export interface OpenShop {
  slug: string;
  fixture: ShopFixture;
  /** An address on this shop's own host. */
  url: (path: string) => string;
  /** What the server was sent, and holds of its shoppers. */
  sent: () => Promise<{
    orders: SentOrder[];
    requests: number;
    shopperRequests: number;
    shoppers: ShopperFixture[];
    /** SB-9: each product list's query string, as the pages asked it. */
    listRequests: string[];
    /** OPERATOR-CREATED-SHOPS-PLAN CS-11: the openings counted. */
    opens: number;
    /** ONBOARDING-FLOW-DESIGN §7.2: the orders of samples alone a preview placed (never saved). */
    sampleOrders: number;
    /** §7.2: every server path called with the preview's token. */
    previewCalls: string[];
    /** MO-1: the browser events passed on for the server to copy. */
    metaEvents: { body: unknown; userAgent: string | null; page: string | null }[];
    /** VISIT-COUNTER-PLAN VC-1: each page view the storefront told the server of. */
    visits: Record<string, unknown>[];
    /** MORE-ORDERS-PLAN MO-4: each order form draft the storefront told the server of. */
    drafts: Record<string, unknown>[];
  }>;
  /** Slice 9.10: what the server refuses from now on; none lifts every refusal. */
  refuse: (refusals: Refusal[]) => Promise<void>;
}

/** A shop of the test's own, at its own host: `<slug>.localhost` reaches the app, and the host names the shop (TEN-08).
    English unless asked for, so tests read by what they say; `language` also sets the shopper's cookie. */
export async function openShop(
  page: Page,
  overrides: (language: Language) => Partial<ShopFixture> = () => ({}),
  language: Language = 'en',
): Promise<OpenShop> {
  const slug = `t${randomUUID().replaceAll('-', '').slice(0, 10)}`;
  const fixture = meghShop(language, { ...overrides(language), slug });
  const made = await fetch(`${MOCK}/__shop`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(fixture),
  });
  expect(made.status).toBe(201);
  const origin = `http://${slug}.localhost:${String(STOREFRONT_PORT)}`;
  if (language === 'en') {
    await page.context().addCookies([{ name: 'lytro-lang', value: 'en', url: origin }]);
  }
  return {
    slug,
    fixture,
    url: (path) => `${origin}${path}`,
    sent: async () => {
      const answer = await fetch(`${MOCK}/__orders/${slug}`);
      const body = (await answer.json()) as {
        data: {
          orders: SentOrder[];
          requests: number;
          shopperRequests: number;
          shoppers: ShopperFixture[];
          listRequests: string[];
          opens: number;
          sampleOrders: number;
          previewCalls: string[];
          metaEvents: { body: unknown; userAgent: string | null; page: string | null }[];
          visits: Record<string, unknown>[];
          drafts: Record<string, unknown>[];
        };
      };
      return body.data;
    },
    refuse: async (refusals) => {
      const answer = await fetch(`${MOCK}/__refusals/${slug}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(refusals),
      });
      expect(answer.status).toBe(200);
    },
  };
}

/** Lines already in the shopper's cart; only the first time, so a test can watch the cart change after. */
export async function seedCart(page: Page, lines: CartLine[]): Promise<void> {
  await page.addInitScript((held: string) => {
    if (localStorage.getItem('e2e-seeded') !== null) return;
    localStorage.setItem('e2e-seeded', '1');
    localStorage.setItem('lytro-cart', held);
  }, JSON.stringify(lines));
}

/** Inside or outside as the shopper already chose it, as a cookie (SFT-20, ONBOARDING-FLOW-DESIGN §7.2). */
export async function seedDelivery(
  page: Page,
  shop: OpenShop,
  choice: 'inside' | 'outside',
): Promise<void> {
  await page.context().addCookies([{ name: 'lytro-delivery', value: choice, url: shop.url('/') }]);
}

export const panjabiLine = (extra: Partial<CartLine> = {}): CartLine => ({
  variantId: idOf('panjabi-M White'),
  productSlug: 'cotton-panjabi',
  name: 'Cotton Panjabi',
  choice: 'M · White',
  price: '1250.00',
  image: null,
  quantity: 1,
  ...extra,
});

export const hijabLine = (extra: Partial<CartLine> = {}): CartLine => ({
  variantId: idOf('hijab-Black'),
  productSlug: 'chiffon-hijab',
  name: 'Chiffon Hijab',
  choice: 'Black',
  price: '350.00',
  image: null,
  quantity: 2,
  ...extra,
});

/** A call on the storefront from inside the page it is on: only the browser resolves `<slug>.localhost`, and its cookies
    go with it. */
export function callFromPage(
  page: Page,
  method: string,
  path: string,
  data?: unknown,
): Promise<{ status: number; body: string }> {
  return page.evaluate(
    async (call) => {
      const answer = await fetch(call.path, {
        method: call.method,
        ...(call.data === undefined
          ? {}
          : {
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify(call.data),
            }),
      });
      return { status: answer.status, body: await answer.text() };
    },
    { method, path, data },
  );
}

/** Signs a shopper in as the page would, by the storefront's own route, its cookie landing in the browser. */
export async function signIn(
  page: Page,
  shop: OpenShop,
  phone = '01711223344',
  password = RUMANA_PASSWORD,
): Promise<void> {
  await page.goto(shop.url('/sign-in'));
  const answer = await callFromPage(page, 'POST', '/api/shopper/signin', { phone, password });
  expect(answer.status).toBe(200);
}

/** A sign-in made straight at the mocked server, for a storefront whose own route is shut. */
export async function serverSignIn(
  shop: OpenShop,
  phone = '01711223344',
  password = RUMANA_PASSWORD,
): Promise<string> {
  const answer = await fetch(`${MOCK}/v1/shopper/signin`, {
    method: 'POST',
    headers: { authorization: `Bearer key-${shop.slug}`, 'content-type': 'application/json' },
    body: JSON.stringify({ phone, password }),
  });
  expect(answer.status).toBe(200);
  const body = (await answer.json()) as { data: { token: string } };
  return body.data.token;
}

/** What the page itself says went wrong; Next's own route announcer is an alert too, always there and empty. */
export function alertOn(page: Page) {
  return page.locator('[role="alert"]:not(#__next-route-announcer__)');
}

/** Fills the checkout's or landing form's fields, as a shopper would. */
/** The order form filled: the name, the phone, inside or outside (ONBOARDING-FLOW-DESIGN §7.2; inside unless said,
    so a total reads the home zone's ৳70 as before) and the address written whole. */
export async function fillOrderForm(
  page: Page,
  fields: { name?: string; phone?: string; where?: 'inside' | 'outside'; address?: string } = {},
): Promise<void> {
  await page.getByLabel('Name', { exact: true }).fill(fields.name ?? 'Rumana Akter');
  await page.getByLabel('Mobile number').fill(fields.phone ?? '01711223344');
  await deliveryRow(page, fields.where ?? 'inside').click();
  await page
    .locator('#co-address, #order-address')
    .fill(fields.address ?? 'House 12/B, Road 3, Mirpur 10');
}

/** One row of ডেলিভারি কোথায়: inside is the first, outside the second (ONBOARDING-FLOW-DESIGN §7.2). */
export function deliveryRow(page: Page, where: 'inside' | 'outside') {
  return page.locator('.dw-zone').nth(where === 'inside' ? 0 : 1);
}
