import type { Hub } from './hub-context';
import type { HubApi } from './hub-api';

const nothing = (): void => undefined;

/**
 * LYTRO_PREVIEW builds only (C2): the shop a preview screen draws in, with no server -- every read waits forever, so a
 * screen or sheet shows what its preset gives it, and the hub's hooks (an error note's ID buttons) have a shop.
 */
const API = new Proxy(
  {},
  {
    get: () => () => new Promise<never>(() => undefined),
  },
) as HubApi;

export const PREVIEW_HUB: Hub = {
  api: API,
  catalogue: API as unknown as Hub['catalogue'],
  stock: API as unknown as Hub['stock'],
  offers: API as unknown as Hub['offers'],
  people: API as unknown as Hub['people'],
  payments: API as unknown as Hub['payments'],
  sales: API as unknown as Hub['sales'],
  board: API as unknown as Hub['board'],
  purchasing: API as unknown as Hub['purchasing'],
  storefront: API as unknown as Hub['storefront'],
  meta: API as unknown as Hub['meta'],
  billing: API as unknown as Hub['billing'],
  account: API as unknown as Hub['account'],
  notices: null,
  reloadMe: () => Promise.resolve(null),
  slug: 'megh-fashion',
  me: null,
  viewer: { isOwner: true, permissions: [] },
  home: null,
  reloadHome: nothing,
  toast: nothing,
  client: API as unknown as Hub['client'],
  signOut: nothing,
  pickShop: nothing,
  chatAt: 0,
  chatSeen: nothing,
  liveAt: 0,
  arrivedAt: 0,
  bellAt: 0,
};

/**
 * LYTRO_PREVIEW builds only (1.0.2's PL-09, PL-15): a navigator for a screen that asks for one, outside any navigator.
 * Every call does nothing (an added listener's removal too), so the screen draws as it would and goes nowhere.
 */
export const PREVIEW_NAVIGATION = new Proxy(
  {},
  {
    get: () => () => nothing,
  },
);

/** The route a preview's screen reads its params from: none. */
export const PREVIEW_ROUTE = { key: 'preview', name: 'preview', params: {} };
