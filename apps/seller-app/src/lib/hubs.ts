/**
 * SELLER-APP-PLAN SA-11: the five tabs, the dashboard's own hubs (apps/dashboard/src/shell/hubs.ts) with the same words
 * and roots. Until a hub is drawn natively, its tab shows the dashboard's page for that root inside the app.
 */
export const HUBS = [
  { id: 'home', root: '', icon: 'home', words: { bn: 'হোম', en: 'Home' } },
  { id: 'orders', root: '/orders', icon: 'receipt-long', words: { bn: 'অর্ডার', en: 'Orders' } },
  { id: 'shop', root: '/products', icon: 'storefront', words: { bn: 'শপ', en: 'Shop' } },
  {
    id: 'money',
    root: '/balance',
    icon: 'account-balance-wallet',
    words: { bn: 'ওয়ালেট', en: 'Wallet' },
  },
  { id: 'menu', root: '/menu', icon: 'menu', words: { bn: 'মেনু', en: 'Menu' } },
] as const;

export type HubId = (typeof HUBS)[number]['id'];

/** The dashboard path of a hub in one shop: `/megh/orders`. */
export function hubPath(slug: string, hub: HubId): string {
  const found = HUBS.find((each) => each.id === hub);
  return `/${encodeURIComponent(slug)}${found?.root ?? ''}`;
}

/**
 * Which tab a dashboard path belongs to, for a notification's link (SA-8's `url`, e.g. `/megh/orders/9f1c`): the
 * shop's own path picks the hub by its first segment; anything else opens over the tabs.
 */
export function hubOfPath(slug: string, path: string): HubId | null {
  const prefix = `/${slug}`;
  if (path !== prefix && !path.startsWith(`${prefix}/`) && !path.startsWith(`${prefix}?`))
    return null;
  const segment =
    path
      .slice(prefix.length)
      .replace(/[?#].*$/, '')
      .split('/')[1] ?? '';
  if (segment === '') return 'home';
  if (['orders', 'customers', 'sales'].includes(segment)) return 'orders';
  if (['products', 'stock', 'categories', 'offers', 'purchases', 'storefront'].includes(segment))
    return 'shop';
  if (['balance', 'payments', 'billing', 'plan', 'usage'].includes(segment)) return 'money';
  return 'menu';
}

/**
 * SHOP-LINK-CHANGE-DESIGN: a tapped alert's path that names another shop link than the app's (`/<other>/settings/shop`,
 * sent after the link changed on the web or by Lytro), or null for this shop's own paths and the bare `/`.
 */
export function otherShopOf(slug: string, path: string): string | null {
  if (hubOfPath(slug, path) !== null) return null;
  const first = path.replace(/[?#].*$/, '').split('/')[1] ?? '';
  return first === '' ? null : first;
}
