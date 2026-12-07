import type { SharePayload } from '../../modules/lytro-share/src';
import type { HubId } from './hubs';

/**
 * SELLER-APP-DESIGN §7e: where a share or a shortcut lands in a shop. A message goes to New order (SH-02), photos to a
 * new product (SH-15), the icon's shortcuts to their screens (SH-12, S-04). New order and the product form are the
 * dashboard's own pages until PRs B and C draw them; the shared message waits in the app for them (SH-18).
 */
export function shareRoute(
  slug: string,
  payload: SharePayload,
): { hub: HubId; path: string } | null {
  const shop = `/${encodeURIComponent(slug)}`;
  if (payload.kind === 'text') return { hub: 'orders', path: `${shop}/orders/new` };
  if (payload.kind === 'images') return { hub: 'shop', path: `${shop}/products/new` };
  let link: URL;
  try {
    link = new URL(payload.link);
  } catch {
    return null;
  }
  switch (link.host) {
    case 'new-order':
      return { hub: 'orders', path: `${shop}/orders/new` };
    case 'new-product':
      return { hub: 'shop', path: `${shop}/products/new` };
    case 'orders':
      return { hub: 'orders', path: `${shop}/orders` };
    case 'share-shop':
      return { hub: 'home', path: shop };
    default:
      return null;
  }
}
