import { LIST_TABS, type ListTab } from './hub-api';

/** Where a dashboard link lands in the app: a native screen (PRs B, C, C2), or the dashboard's page inside the app. */
export type NativeRoute =
  | { screen: 'Home' }
  /** The owner's fixes (item 3): Lytro's chat answer (PushSender.chat's `/<shop>?chat=open`). */
  | { screen: 'Chat' }
  | { screen: 'Products' }
  | { screen: 'Stock' }
  | { screen: 'StockCounts' }
  | { screen: 'StockCount' }
  | { screen: 'StockCheck'; id: string }
  | { screen: 'Offers' }
  | { screen: 'Offer'; id: string | null }
  | { screen: 'Customers'; q: string }
  | { screen: 'Customer'; id: string }
  | { screen: 'Search'; q: string }
  | { screen: 'Product'; id: string }
  | { screen: 'ProductForm'; id: string | null }
  /** A tab asked for by the link (C-11g's notice: `/orders?tab=pending`), or the incomplete orders. */
  | { screen: 'Orders'; tab?: ListTab | 'incomplete'; search?: boolean }
  | { screen: 'Order'; id: string }
  | { screen: 'NewOrder'; paste: boolean; shot: boolean }
  | { screen: 'Incomplete'; id: string }
  // PR F: Lytro's own money.
  | { screen: 'Wallet'; topUp: boolean }
  | { screen: 'Plans' }
  | { screen: 'Billing' }
  | { screen: 'BillingPayment'; id: string }
  | { screen: 'Usage' }
  | { screen: 'Addons' }
  | { screen: 'Invoices' }
  // E1: the menu and the shop's settings.
  | { screen: 'Menu' }
  | {
      screen:
        | 'Settings'
        | 'Team'
        | 'ShopDetails'
        | 'Couriers'
        | 'PaymentMethods'
        | 'NotificationPrefs'
        | 'FraudChecks'
        | 'Tax'
        | 'Delivery'
        | 'Listener'
        | 'ApiKeys'
        | 'Export'
        | 'Tutorials'
        | 'Account';
    }
  | { screen: 'TeamRoles' }
  | { screen: 'Courier'; key: string }
  | { screen: 'Sms'; tab: 'settings' | 'log' | 'report' }
  | { screen: 'Categories'; tab: 'categories' | 'attributes' | 'option-sets' }
  /** The developer docs, web-only on purpose (SELLER-APP-DESIGN §7f): lytro.app/developers in a Custom Tab. */
  | { screen: 'Docs' }
  // PR D: the shoppers' payments, sales, Lytro's notices and the activity log.
  | { screen: 'Payments'; tab: string | null }
  | { screen: 'Sales' }
  | { screen: 'ProductSales'; id: string }
  | { screen: 'Notices' }
  | { screen: 'Notice'; id: string }
  | { screen: 'Activity' }
  | { screen: 'Purchases' }
  | { screen: 'Purchase'; id: string }
  | { screen: 'Suppliers' }
  | { screen: 'StockValue' }
  | { screen: 'Expiring' }
  // E2: the storefront, its design, themes, domain and product order, the brand, and Facebook ও Meta.
  | {
      screen:
        | 'Storefront'
        | 'StorefrontDesign'
        | 'StorefrontThemes'
        | 'StorefrontDomain'
        | 'StorefrontProductOrder'
        | 'Brand'
        | 'Meta';
    }
  | { screen: 'Web'; path: string };

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A bell link ("/orders/<id>", relative to the shop) or a push's or share's path ("/<slug>/orders/new?paste=1") read as
 * a native screen where B draws one; anything else stays the dashboard's own page.
 */
export function routeOf(slug: string, link: string): NativeRoute {
  const prefix = `/${slug}`;
  const rest =
    link === prefix || link.startsWith(`${prefix}/`) || link.startsWith(`${prefix}?`)
      ? link.slice(prefix.length)
      : link;
  const [path = '', query = ''] = rest.split('?');
  const params = new URLSearchParams(query);
  const parts = path.split('/').filter((part) => part !== '');
  if (parts.length === 0)
    return params.get('chat') === 'open' ? { screen: 'Chat' } : { screen: 'Home' };
  if (parts[0] === 'products') {
    // PR C (D-01…D-14): the list, a product, its edit and a new one; the Facebook import stays the web's.
    if (parts.length === 1) return { screen: 'Products' };
    if (parts[1] === 'new' && parts.length === 2) return { screen: 'ProductForm', id: null };
    const id = parts[1];
    if (id !== undefined && ID.test(id)) {
      if (parts.length === 2) return { screen: 'Product', id };
      if (parts[2] === 'edit' && parts.length === 3 && !params.has('full'))
        return { screen: 'ProductForm', id };
    }
  }
  // C2 (D-19…D-25, G-39): the stock and its counts; PR D: its value and its expiring batches (E-21, E-22).
  if (parts[0] === 'stock') {
    if (parts.length === 1) return { screen: 'Stock' };
    if (parts[1] === 'value' && parts.length === 2) return { screen: 'StockValue' };
    if (parts[1] === 'expiring' && parts.length === 2) return { screen: 'Expiring' };
    if (parts[1] === 'checks' && parts.length === 2) return { screen: 'StockCounts' };
    if (parts[1] === 'checks' && parts[2] === 'new' && parts.length === 3)
      return { screen: 'StockCount' };
    if (parts[1] === 'checks' && parts.length === 3 && parts[2] !== undefined && ID.test(parts[2]))
      return { screen: 'StockCheck', id: parts[2] };
  }
  // C2 (D-26, D-27): the offers, a new one and one to change.
  if (parts[0] === 'offers') {
    if (parts.length === 1) return { screen: 'Offers' };
    if (parts[1] === 'new' && parts.length === 2) return { screen: 'Offer', id: null };
    if (parts.length === 2 && parts[1] !== undefined && ID.test(parts[1]))
      return { screen: 'Offer', id: parts[1] };
  }
  // C2 (D-28…D-31): the customers, one customer, and the one search.
  if (parts[0] === 'customers') {
    if (parts.length === 1) return { screen: 'Customers', q: params.get('q') ?? '' };
    if (parts.length === 2 && parts[1] !== undefined && ID.test(parts[1]))
      return { screen: 'Customer', id: parts[1] };
  }
  if (parts[0] === 'search' && parts.length === 1)
    return { screen: 'Search', q: params.get('q') ?? '' };
  if (parts[0] === 'orders') {
    if (parts.length === 1 && !params.has('ids')) {
      if (params.get('search') === '1') return { screen: 'Orders', search: true };
      const tab = LIST_TABS.find((each) => each === params.get('tab'));
      return tab ? { screen: 'Orders', tab } : { screen: 'Orders' };
    }
    if (parts[1] === 'new' && parts.length === 2)
      return {
        screen: 'NewOrder',
        paste: params.get('paste') === '1',
        shot: params.get('shot') === '1',
      };
    if (parts[1] === 'incomplete' && parts.length === 2)
      return { screen: 'Orders', tab: 'incomplete' };
    if (parts[1] === 'incomplete' && parts[2] !== undefined && ID.test(parts[2]))
      return { screen: 'Incomplete', id: parts[2] };
    if (parts.length === 2 && parts[1] !== undefined && ID.test(parts[1]))
      return { screen: 'Order', id: parts[1] };
  }
  // PR F: the wallet (with its top-up sheet), the plan, billing and one payment, usage, add-ons and invoices. A pack or
  // a bought-add-on's own page (`?buy=`, `?pack=`) stays the dashboard's.
  if (parts.length === 1 && parts[0] === 'balance')
    return { screen: 'Wallet', topUp: params.get('topup') === '1' };
  if (parts.length === 1 && (parts[0] === 'plan' || parts[0] === 'renew'))
    return { screen: 'Plans' };
  if (parts[0] === 'billing' && parts.length === 1) return { screen: 'Billing' };
  if (parts[0] === 'billing' && parts.length === 2 && parts[1] !== undefined && ID.test(parts[1]))
    return { screen: 'BillingPayment', id: parts[1] };
  if (parts.length === 1 && parts[0] === 'usage') return { screen: 'Usage' };
  if (parts.length === 1 && parts[0] === 'addons' && !params.has('buy') && !params.has('pack'))
    return { screen: 'Addons' };
  if (parts.length === 1 && parts[0] === 'invoices') return { screen: 'Invoices' };
  const native = settingsRoute(parts, params);
  if (native) return native;
  // PR D (C-28…C-79, E-01…E-03, E-14…E-16): the payments on a tab, Sales and one product's, the notices, the activity.
  if (parts.length === 1 && parts[0] === 'payments')
    return { screen: 'Payments', tab: params.get('tab') };
  if (parts[0] === 'sales') {
    if (parts.length === 1) return { screen: 'Sales' };
    if (parts.length === 2 && parts[1] !== undefined && ID.test(parts[1]))
      return { screen: 'ProductSales', id: parts[1] };
  }
  if (parts[0] === 'notices') {
    if (parts.length === 1) return { screen: 'Notices' };
    if (parts.length === 2 && parts[1] !== undefined && ID.test(parts[1]))
      return { screen: 'Notice', id: parts[1] };
  }
  if (parts.length === 1 && parts[0] === 'activity') return { screen: 'Activity' };
  // PR D (E-17…E-20): the শপ hub's purchases, one purchase, and the suppliers.
  if (parts[0] === 'purchases') {
    if (parts.length === 1) return { screen: 'Purchases' };
    if (parts[1] === 'suppliers' && parts.length === 2) return { screen: 'Suppliers' };
    if (parts.length === 2 && parts[1] !== undefined && ID.test(parts[1]))
      return { screen: 'Purchase', id: parts[1] };
  }
  const storefront = storefrontRoute(parts, params);
  if (storefront) return storefront;
  return {
    screen: 'Web',
    path: `${prefix}${rest.startsWith('/') || rest === '' ? rest : `/${rest}`}`,
  };
}

/**
 * E2 (F-18…F-27, F-30, G-37): the storefront's pages, the brand and Facebook ও Meta. The design's logo and icon
 * (`settings/storefront/design/brand`) stay the dashboard's, and so does Meta's page coming back from Meta's window with
 * its code (`?fbcode=`), which the web's own page finishes.
 */
function storefrontRoute(parts: readonly string[], params: URLSearchParams): NativeRoute | null {
  if (parts[0] !== 'settings') return null;
  const path = parts.slice(1).join('/');
  if (path === 'storefront') return { screen: 'Storefront' };
  if (path === 'storefront/design') return { screen: 'StorefrontDesign' };
  if (path === 'storefront/design/themes') return { screen: 'StorefrontThemes' };
  if (path === 'storefront/design/products') return { screen: 'StorefrontProductOrder' };
  if (path === 'storefront/domain') return { screen: 'StorefrontDomain' };
  if (path === 'brand') return { screen: 'Brand' };
  if (path === 'meta' && !params.has('fbcode')) return { screen: 'Meta' };
  return null;
}

/** E1's own pages, by the dashboard's paths: the shop's settings each a screen (E2's are storefrontRoute's). */
const SETTINGS_PAGES: Record<string, NativeRoute> = {
  shop: { screen: 'ShopDetails' },
  couriers: { screen: 'Couriers' },
  'payment-methods': { screen: 'PaymentMethods' },
  notifications: { screen: 'NotificationPrefs' },
  'fraud-checks': { screen: 'FraudChecks' },
  tax: { screen: 'Tax' },
  listener: { screen: 'Listener' },
  'api-keys': { screen: 'ApiKeys' },
  export: { screen: 'Export' },
  developers: { screen: 'Docs' },
};

const COURIER_KEYS = ['steadfast', 'pathao', 'redx'];

/**
 * E1 (F-01…F-38): the menu, the settings and their pages, the team and its roles, delivery, categories (and the
 * attributes and option sets as its tabs), the tutorials and the account. The storefront, its design and domain, the
 * brand and Meta are E2's (storefrontRoute).
 */
function settingsRoute(parts: readonly string[], params: URLSearchParams): NativeRoute | null {
  const [first, second, third] = parts;
  if (parts.length === 1) {
    if (first === 'menu') return { screen: 'Menu' };
    if (first === 'settings' || first === 'more') return { screen: 'Settings' };
    if (first === 'team') return { screen: 'Team' };
    if (first === 'delivery') return { screen: 'Delivery' };
    if (first === 'categories') return { screen: 'Categories', tab: 'categories' };
    if (first === 'attributes') return { screen: 'Categories', tab: 'attributes' };
    if (first === 'tutorials') return { screen: 'Tutorials' };
    if (first === 'account') return { screen: 'Account' };
  }
  if (parts.length === 2 && first === 'team' && second === 'roles') return { screen: 'TeamRoles' };
  if (parts.length === 2 && first === 'attributes' && second === 'option-sets')
    return { screen: 'Categories', tab: 'option-sets' };
  if (first !== 'settings' || second === undefined) return null;
  if (parts.length === 2 && second === 'sms') {
    const tab = params.get('tab');
    return { screen: 'Sms', tab: tab === 'log' || tab === 'report' ? tab : 'settings' };
  }
  if (parts.length === 2) return SETTINGS_PAGES[second] ?? null;
  if (
    parts.length === 3 &&
    second === 'couriers' &&
    third !== undefined &&
    COURIER_KEYS.includes(third)
  )
    return { screen: 'Courier', key: third };
  return null;
}
