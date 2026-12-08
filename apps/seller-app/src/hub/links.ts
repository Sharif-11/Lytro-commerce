/** Where a dashboard link lands in the app: a native screen (PRs B, C), or the dashboard's page inside the app. */
export type NativeRoute =
  | { screen: 'Home' }
  | { screen: 'Products' }
  | { screen: 'Product'; id: string }
  | { screen: 'ProductForm'; id: string | null }
  | { screen: 'Orders'; tab?: 'incomplete'; search?: boolean }
  | { screen: 'Order'; id: string }
  | { screen: 'NewOrder'; paste: boolean; shot: boolean }
  | { screen: 'Incomplete'; id: string }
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
  if (parts.length === 0) return { screen: 'Home' };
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
  if (parts[0] === 'orders') {
    if (parts.length === 1 && !params.has('ids'))
      return params.get('search') === '1'
        ? { screen: 'Orders', search: true }
        : { screen: 'Orders' };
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
  return {
    screen: 'Web',
    path: `${prefix}${rest.startsWith('/') || rest === '' ? rest : `/${rest}`}`,
  };
}
