import {
  readShopLinkName,
  type OperatorShopLink,
  type OperatorShopLinkCheck,
  type ShopLinkOld,
} from '@lytronix/validators';
import type { ShopFixture } from './console-data';

// SHOP-LINK-CHANGE-DESIGN SLC-16: the console's link routes as the server's contract answers them (GET
// /operator/tenants/:id/link, its check, PUT .../link and PUT .../name), from a state the writes change: the link moves,
// the old one keeps working for the hold setting's days, and the last change names the operator. The sketch's example
// (`slc-op-*`): Rahim Fashion's junk link `rahimfashion1987-gmail-com`, the name `rahim` held by Rahim Electronics.

type Answer = { data: unknown } | { refused: [number, string, string, Record<string, unknown>?] };

/** One shop's link history: the newest change and each old link still working. */
export interface ShopLinkHistory {
  lastChange: OperatorShopLink['lastChange'];
  olds: ShopLinkOld[];
}

export interface ShopLinkMockState {
  /** By shop id; a shop not here has never changed its link. */
  history: Record<string, ShopLinkHistory>;
  /** Names held by shops the console's list doesn't hold, with the one free suggestion sign-up's rule gives. */
  holders: Record<string, { shopName: string; suggestion: string | null }>;
}

/** The sketch's junk link (an email made a link at sign-up) and what it becomes. */
export const JUNK_SLUG = 'rahimfashion1987-gmail-com';

/** Lytro's own names (a few of them): refused for every shop. */
const RESERVED = ['www', 'app', 'api', 'pay', 'admin', 'staging', 'support', 'lytro'];

const DAY_MS = 24 * 60 * 60 * 1000;
const DHAKA_MS = 6 * 60 * 60 * 1000;

export function drawnShopLinks(): ShopLinkMockState {
  return {
    history: {},
    holders: { rahim: { shopName: 'Rahim Electronics', suggestion: 'rahim-2' } },
  };
}

/** A platform setting's whole days, as the server reads it, or its default. */
function days(settings: Record<string, unknown>[], key: string, fallback: number): number {
  const value = Number(settings.find((each) => each.key === key)?.value);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

/** SLC-3: the last day an old link left at `now` keeps working: the Dhaka day plus the hold. */
function lastDayFrom(now: string, hold: number): string {
  return new Date(new Date(now).getTime() + DHAKA_MS + hold * DAY_MS).toISOString().slice(0, 10);
}

interface LinkWorld {
  shopLinks: ShopLinkMockState;
  shops: ShopFixture[];
  settings: Record<string, unknown>[];
  now: string;
}

function view(shop: ShopFixture, world: LinkWorld): OperatorShopLink {
  const history = world.shopLinks.history[shop.id] ?? { lastChange: null, olds: [] };
  return {
    shopName: shop.shopName,
    slug: shop.slug,
    lastChange: history.lastChange,
    olds: history.olds,
    holdDays: days(world.settings, 'shop_link_hold_days', 30),
    waitDays: days(world.settings, 'shop_link_change_wait_days', 90),
  };
}

/** The check, by the same rule the server reads a typed name with. */
export function linkVerdict(
  typed: string,
  shop: ShopFixture,
  world: LinkWorld,
): OperatorShopLinkCheck {
  const nothing = { slug: null, suggestion: null, holder: null };
  const read = readShopLinkName(typed);
  if (read.state === 'empty') return { state: 'none', ...nothing };
  if (read.state !== 'ok') return { state: read.state, ...nothing };
  const { slug } = read;
  const answer = (state: OperatorShopLinkCheck['state']): OperatorShopLinkCheck => ({
    state,
    slug,
    suggestion: null,
    holder: null,
  });
  if (slug === shop.slug) return answer('same');
  if (world.shopLinks.history[shop.id]?.olds.some((old) => old.slug === slug)) {
    return answer('own_old');
  }
  if (RESERVED.includes(slug)) return { state: 'reserved', ...nothing };
  const other =
    world.shops.find((each) => each.id !== shop.id && each.slug === slug) ??
    world.shops.find((each) =>
      world.shopLinks.history[each.id]?.olds.some((old) => old.slug === slug),
    );
  if (other) {
    return {
      state: 'taken',
      slug,
      suggestion: `${slug}-2`,
      holder: { shopName: other.shopName, slug: other.slug },
    };
  }
  const held = world.shopLinks.holders[slug];
  if (held) {
    return {
      state: 'taken',
      slug,
      suggestion: held.suggestion,
      holder: { shopName: held.shopName, slug },
    };
  }
  return answer('free');
}

const PROBLEMS: Record<string, [string, string]> = {
  taken: ['taken', 'Another shop has taken this name.'],
  reserved: ['not_allowed', 'This name can’t be used; try another.'],
  same: ['not_allowed', 'This is the current link.'],
  email: ['invalid_format', 'Not an email or a Facebook link; use the shop’s name.'],
  none: ['invalid_format', 'Type another name.'],
  short: ['too_short', 'Use at least 3 letters.'],
};

function fieldRefusal(field: string, problem: string, message: string): Answer {
  return {
    refused: [400, 'validation_error', message, { fields: [{ field, problem, message }] }],
  };
}

/** The link moves: the one left keeps working for the hold, newest first; one taken back leaves the list. */
function move(shop: ShopFixture, slug: string, world: LinkWorld, by: string): void {
  const history = world.shopLinks.history[shop.id] ?? { lastChange: null, olds: [] };
  const hold = days(world.settings, 'shop_link_hold_days', 30);
  world.shopLinks.history[shop.id] = {
    lastChange: { at: world.now, by: 'operator', operatorEmail: by },
    olds: [
      { slug: shop.slug, lastDay: lastDayFrom(world.now, hold) },
      ...history.olds.filter((old) => old.slug !== slug),
    ],
  };
  shop.slug = slug;
}

/** GET/PUT /operator/tenants/:id/link, its check, and PUT .../name; undefined for any other route of the shop. */
export function shopLinkAnswer(
  method: string,
  rest: string,
  url: URL,
  body: Record<string, unknown> | null,
  shop: ShopFixture,
  world: LinkWorld,
  operatorEmail: string,
): Answer | undefined {
  if (rest === 'link/check') {
    return { data: linkVerdict(url.searchParams.get('address') ?? '', shop, world) };
  }
  if (rest !== 'link' && rest !== 'name') return undefined;
  if (method === 'GET') return rest === 'link' ? { data: view(shop, world) } : undefined;
  const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
  if (reason === '') return fieldRefusal('reason', 'required', 'Reason is required.');
  const shopName = typeof body?.shopName === 'string' ? body.shopName.trim() : '';
  if (rest === 'name' && shopName === '') {
    return fieldRefusal('shopName', 'required', 'Shop name is required.');
  }
  const address = body?.address;
  const verdict = typeof address === 'string' ? linkVerdict(address, shop, world) : null;
  if (verdict && verdict.state !== 'free' && verdict.state !== 'own_old') {
    const [problem, message] = PROBLEMS[verdict.state] ?? ['invalid', 'Type another name.'];
    return fieldRefusal('address', problem, message);
  }
  // One write: the new name and its link together (SLC-19), or either alone.
  if (rest === 'name') shop.shopName = shopName;
  if (verdict?.slug) move(shop, verdict.slug, world, operatorEmail);
  return { data: view(shop, world) };
}
