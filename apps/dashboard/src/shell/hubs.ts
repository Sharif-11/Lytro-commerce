import { Permission } from '@lytronix/validators';
import type { IconName } from '@/components/icon';

export type HubId = 'home' | 'orders' | 'shop' | 'money' | 'menu';

export type SectionId =
  | 'orders'
  | 'customers'
  | 'sales'
  | 'products'
  | 'offers'
  | 'categories'
  | 'attributes'
  | 'stock'
  | 'purchases'
  | 'delivery'
  | 'payments'
  | 'balance'
  | 'plan'
  | 'billing'
  | 'usage'
  | 'team'
  | 'activity'
  | 'notices'
  | 'settings'
  | 'account';

/** A path under `/$shop`, as the router knows it. */
export type ShopPath =
  | '/$shop'
  | '/$shop/menu'
  | '/$shop/search'
  | `/$shop/${SectionId}`
  // Below a section, where a screen's Back leads (a stock check returns to the list of checks, the own domain to
  // Storefront, the theme gallery to the design page).
  | '/$shop/stock/checks'
  | '/$shop/settings/storefront'
  | '/$shop/settings/storefront/design'
  | '/$shop/settings/couriers'
  // §7.48: Developer API returns to API keys.
  | '/$shop/settings/api-keys'
  // Phase 7 (Part 37): the bell's own page, and the board a notice returns to.
  | '/$shop/notifications'
  // §7.4c: the editor returns to its product's page (the app bar carries the product's id along).
  | '/$shop/products/$productId'
  // MO-4: one incomplete order returns to the incomplete list.
  | '/$shop/orders/incomplete';

export interface Section {
  id: SectionId;
  path: ShopPath;
  /** Its name in the shell dictionary. */
  label: string;
  /** Shown to a staff member who holds any one of these; the owner sees every section (STF-11). */
  anyOf: readonly Permission[];
}

export interface Hub {
  id: HubId;
  icon: IconName;
  label: string;
  /** Where the hub's tab goes when it has no sections of its own. */
  root: ShopPath;
  /** Who sees a hub without sections; a hub with sections shows while any of them shows. */
  anyOf: readonly Permission[];
  sections: readonly Section[];
}

function section(id: SectionId, anyOf: readonly Permission[]): Section {
  return {
    id,
    path: `/$shop/${id}`,
    label: `sec${id.charAt(0).toUpperCase()}${id.slice(1)}`,
    anyOf,
  };
}

// TENANT-DASHBOARD-DESIGN §3: the five hubs and the sections of the current state, as the prototype draws them
// (docs/brand/lytro-dashboard.html, HUBS_CURRENT). Each section needs the permission its own read needs on the
// server; Orders shows its list to whoever may read orders (Slice 4.8a), Customers theirs (Slice 4.8b), Sales its figures (Slice 4.8d). Add-ons is reached from Usage,
// Plan and the brand editor, not from the hub's own list.
export const HUBS: readonly Hub[] = [
  { id: 'home', icon: 'home', label: 'hubHome', root: '/$shop', anyOf: [], sections: [] },
  {
    id: 'orders',
    icon: 'orders',
    label: 'hubOrders',
    root: '/$shop/orders',
    anyOf: [],
    sections: [
      section('orders', [Permission.OrdersRead]),
      section('customers', [Permission.CustomersRead]),
      section('sales', [Permission.OrdersRead]),
    ],
  },
  {
    id: 'shop',
    icon: 'shop',
    label: 'hubShop',
    root: '/$shop/products',
    anyOf: [],
    sections: [
      section('products', [Permission.ProductsRead]),
      // OFFERS-PLAN OF-13: offers sit right after products.
      section('offers', [Permission.ProductsRead]),
      section('categories', [Permission.ProductsRead]),
      section('attributes', [Permission.ProductsRead]),
      section('stock', [Permission.InventoryRead]),
      section('purchases', [Permission.InventoryRead]),
      section('delivery', [Permission.ProductsRead]),
    ],
  },
  {
    id: 'money',
    icon: 'money',
    label: 'hubMoney',
    root: '/$shop/balance',
    anyOf: [],
    sections: [
      section('payments', [Permission.PaymentsRead]),
      section('balance', [Permission.BalanceRead]),
      section('plan', [Permission.PaymentsRead]),
      section('billing', [Permission.PaymentsRead]),
      section('usage', [Permission.PaymentsRead]),
    ],
  },
  {
    id: 'menu',
    icon: 'menu',
    label: 'hubMenu',
    root: '/$shop/menu',
    anyOf: [],
    sections: [
      section('team', [Permission.StaffRead]),
      section('activity', [Permission.AuditRead]),
      // Phase 7 (Part 37's `p37-menu`, NTC-03, NTC-10): Lytro's notices, for the owner and staff with notices:read.
      section('notices', [Permission.NoticesRead]),
      section('settings', [
        Permission.SettingsManage,
        Permission.KeysManage,
        Permission.WalletsRead,
        Permission.ListenerRead,
        // Phase 6 (Part 36's `c36-ro`): whoever may book sees the shop's couriers, with no actions unless they may manage them.
        Permission.CouriersManage,
        Permission.OrdersManage,
        // Phase 7 (Part 37's `p37-settings`): SMS (sms:read) and the fake order check's rule (fraud:read); Notifications
        // is everyone's own.
        Permission.SmsRead,
        Permission.FraudRead,
      ]),
      section('account', []),
    ],
  },
];

/**
 * Fixes · UI/UX batch 2, item 5.3 (the prototype's `ux-menu`): Plan, Billing and Usage also have rows of their own on the
 * Menu, and lead its side column on a wide screen. They stay the Wallet's sections and open the same pages.
 */
export const MENU_MONEY_SECTIONS: readonly SectionId[] = ['plan', 'billing', 'usage'];

/** What decides what a person sees: the owner sees everything; staff see what their permissions reach. */
export interface Viewer {
  isOwner: boolean;
  permissions: readonly string[];
}

export function allows(viewer: Viewer, anyOf: readonly Permission[]): boolean {
  return viewer.isOwner || anyOf.length === 0 || anyOf.some((p) => viewer.permissions.includes(p));
}

/** A hub's sections this person may open, in order (STF-11: hidden, never disabled). */
export function visibleSections(hub: Hub, viewer: Viewer): Section[] {
  return hub.sections.filter((s) => allows(viewer, s.anyOf));
}

/** The hubs this person sees, each with where its tab goes: its root, or its first section they may open. */
export function visibleHubs(viewer: Viewer): { hub: Hub; to: ShopPath }[] {
  return HUBS.flatMap((hub) => {
    if (hub.sections.length === 0) return allows(viewer, hub.anyOf) ? [{ hub, to: hub.root }] : [];
    const sections = visibleSections(hub, viewer);
    const first = sections[0];
    if (!first) return [];
    // Menu opens its own page; the other hubs open their first section.
    return [{ hub, to: hub.id === 'menu' ? hub.root : first.path }];
  });
}

export function hubOf(id: HubId): Hub {
  const hub = HUBS.find((each) => each.id === id);
  if (!hub) throw new Error(`no hub ${id}`);
  return hub;
}

export function sectionOf(id: SectionId): Section {
  for (const hub of HUBS) {
    const found = hub.sections.find((each) => each.id === id);
    if (found) return found;
  }
  throw new Error(`no section ${id}`);
}

/** The one search finds orders, customers and products: whoever may read any of them may search (§7.32). */
export const SEARCH_NEEDS: readonly Permission[] = [
  Permission.OrdersRead,
  Permission.CustomersRead,
  Permission.ProductsRead,
];

/** Whether the + menu holds anything this person can start now (§4.5); the + is hidden when it would not. */
export function hasPlusActions(viewer: Viewer): boolean {
  return allows(viewer, [Permission.BalanceManage, Permission.OrdersManage]);
}
