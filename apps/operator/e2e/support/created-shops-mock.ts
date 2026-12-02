import { NOW, type ShopFixture } from './console-data';

// OPERATOR-CREATED-SHOPS-PLAN: the shops Lytro created, as the sketch draws them (`cs-list`): Nodi Fashion House two days
// old and not signed in, Ruposhi Borka made today, Ayan Kids Wear signed in. Every other shop is not one (404), so its
// page has no card.

export const NODI = 'ten-0042';

export interface CreatedShopRow {
  tenantId: string;
  shopName: string;
  slug: string;
  shopUrl: string;
  state: string;
  phone: string | null;
  phoneVerified: boolean;
  planName: string;
  planDays: number;
  productCount: number;
  createdAt: string;
  createdBy: string;
  createdByEmail: string | null;
  ordersPaused: boolean;
  hiddenFromSearch: boolean;
  sellerSignedInAt: string | null;
  handedOverAt: string | null;
  linkOpens: number;
}

export interface CreatedShopsMockState {
  shops: CreatedShopRow[];
  /** How many hand-overs were made, each a new temporary password. */
  handovers: number;
  /** The phone a new shop is refused for: it already has a Lytro account. */
  takenPhone: string;
}

const DAY_MS = 86_400_000;
const daysBefore = (days: number): string =>
  new Date(Date.parse(NOW) - days * DAY_MS).toISOString();
const PASSWORDS = ['Nodi-4827-Bkm', 'Nodi-9136-Ptr'];

function row(
  tenantId: string,
  shopName: string,
  slug: string,
  phone: string | null,
  days: number,
  products: number,
  opens: number,
  signed: boolean,
): CreatedShopRow {
  return {
    tenantId,
    shopName,
    slug,
    shopUrl: `https://${slug}.lytro.app`,
    state: 'trial',
    phone,
    // The drawing's signed-in shop came in on the temporary password: no code has reached its phone yet.
    phoneVerified: false,
    planName: 'Pilot',
    planDays: 60,
    productCount: products,
    createdAt: daysBefore(days),
    createdBy: 'op-1',
    createdByEmail: 'sharif@lytro.app',
    ordersPaused: !signed,
    hiddenFromSearch: !signed,
    sellerSignedInAt: signed ? daysBefore(1) : null,
    handedOverAt: signed ? daysBefore(2) : null,
    linkOpens: opens,
  };
}

export function drawnCreatedShops(): CreatedShopsMockState {
  return {
    shops: [
      row(NODI, 'Nodi Fashion House', 'nodi-fashion', '01712482482', 2, 12, 14, false),
      row('ten-0043', 'Ruposhi Borka', 'ruposhi-borka', '01955512205', 0, 3, 0, false),
      row('ten-0044', 'Ayan Kids Wear', 'ayan-kids', '01822240930', 6, 15, 31, true),
    ],
    handovers: 0,
    takenPhone: '01711000001',
  };
}

/** CS-13 (the sketch's `np-*`): the same shops, Nodi Fashion House made without its seller's phone. */
export function createdShopsWithoutPhone(): CreatedShopsMockState {
  const state = drawnCreatedShops();
  const nodi = state.shops.find((each) => each.tenantId === NODI);
  if (nodi) nodi.phone = null;
  return state;
}

/** The shop page's own record of Nodi Fashion House, as the sketch's `cs-shop` draws it (trial, Pilot). */
export function nodiShop(): ShopFixture {
  return {
    id: NODI,
    slug: 'nodi-fashion',
    shopName: 'Nodi Fashion House',
    state: 'trial',
    planId: 'p-pilot',
    planName: 'Pilot',
    planVersion: 1,
    periodEnd: null,
    suspension: null,
    paymentPageSuspension: null,
    newShopCap: { set: null, holds: false },
    overrides: [],
  };
}

export type CreatedShopsAnswer =
  { data: unknown } | { refused: [number, string, string, Record<string, unknown>] };

/** A text field of the request, or empty. */
const text = (body: Record<string, unknown> | null, key: string): string => {
  const value = body?.[key];
  return typeof value === 'string' ? value : '';
};

export function createdShopsAnswer(
  state: CreatedShopsMockState,
  method: string,
  path: string,
  body: Record<string, unknown> | null,
): CreatedShopsAnswer | undefined {
  if (!path.startsWith('/operator/created-shops')) return undefined;
  if (method === 'GET' && path === '/operator/created-shops/options') {
    return {
      data: {
        plans: [{ id: 'p-pilot', name: 'Pilot' }],
        businessTypes: [
          { key: 'clothing', labelEn: 'Clothing', labelBn: 'পোশাক' },
          { key: 'cosmetics', labelEn: 'Cosmetics', labelBn: 'কসমেটিকস' },
          { key: 'shoes_bags', labelEn: 'Shoes and bags', labelBn: 'জুতা ও ব্যাগ' },
        ],
      },
    };
  }
  if (method === 'GET' && path === '/operator/created-shops')
    return { data: { shops: state.shops } };
  if (method === 'POST' && path === '/operator/created-shops') {
    const phone = text(body, 'phone');
    if (phone === state.takenPhone) return phoneTaken();
    const slug = text(body, 'address');
    const made = row(
      NODI,
      text(body, 'shopName'),
      slug,
      phone === '' ? null : phone,
      0,
      0,
      0,
      false,
    );
    made.ordersPaused = body?.['ordersPaused'] === true;
    made.hiddenFromSearch = body?.['hiddenFromSearch'] === true;
    made.planDays = Number(body?.['planDays'] ?? 60);
    state.shops = [made, ...state.shops.filter((each) => each.tenantId !== NODI)];
    return { data: made };
  }
  const one = /^\/operator\/created-shops\/([^/]+)(\/setup-link|\/handover|\/phone)?$/.exec(path);
  const shop = state.shops.find((each) => each.tenantId === one?.[1]);
  if (!one || !shop) return { refused: [404, 'not_found', 'Lytro did not create this shop.', {}] };
  if (method === 'GET' && one[2] === undefined) return { data: shop };
  if (shop.sellerSignedInAt !== null) {
    return { refused: [409, 'conflict', 'The seller has signed in; the shop is theirs.', {}] };
  }
  if (method === 'POST' && one[2] === '/setup-link') {
    return {
      data: { url: 'about:blank', expiresAt: new Date(Date.parse(NOW) + 60_000).toISOString() },
    };
  }
  // CS-13: "বদলান" changes the seller's phone, the password already made kept.
  if (method === 'PUT' && one[2] === '/phone') {
    const phone = text(body, 'phone');
    if (phone === state.takenPhone) return phoneTaken();
    shop.phone = phone;
    return { data: shop };
  }
  if (method === 'POST' && one[2] === '/handover') {
    // CS-13: a shop made without its seller's phone takes it here first, saved with the password.
    const given = text(body, 'phone');
    if (given === state.takenPhone) return phoneTaken();
    if (given !== '') shop.phone = given;
    if (shop.phone === null) {
      const message = "Give the seller's phone first: it becomes their sign-in.";
      return {
        refused: [
          400,
          'validation_error',
          message,
          { fields: [{ field: 'phone', problem: 'required', message }] },
        ],
      };
    }
    const password = PASSWORDS[Math.min(state.handovers, PASSWORDS.length - 1)] ?? '';
    state.handovers += 1;
    shop.handedOverAt = NOW;
    return {
      data: {
        password,
        phone: shop.phone,
        dashboardUrl: 'https://app.lytro.app',
        shopUrl: shop.shopUrl,
      },
    };
  }
  return undefined;
}

/** CS-1: a phone that already has a Lytro account. */
function phoneTaken(): CreatedShopsAnswer {
  const message = 'This phone already has a Lytro account.';
  return {
    refused: [
      400,
      'validation_error',
      message,
      { fields: [{ field: 'phone', problem: 'taken', message }] },
    ],
  };
}
