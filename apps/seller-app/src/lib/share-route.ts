import type { SharePayload } from '../../modules/lytro-share/src';
import type { SharedItem } from '../catalogue/rules';
import type { HubId } from './hubs';

/**
 * SH-15, SH-16: each shared file with its own type (a video among photos goes to the video slot); a share that didn't
 * say one file's type takes the share's own, an image's when it says none.
 */
export function sharedItems(payload: Extract<SharePayload, { kind: 'images' }>): SharedItem[] {
  const fallback = /^(image|video)\//.test(payload.mime) ? payload.mime : 'image/*';
  return payload.uris.map((uri, index) => {
    const own = payload.mimes?.[index] ?? '';
    return { uri, mime: /^(image|video)\//.test(own) ? own : fallback };
  });
}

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
      // SH-12: the shortcut "মেসেজ থেকে নতুন অর্ডার" lights the paste button (it still reads only on tap).
      return {
        hub: 'orders',
        path: `${shop}/orders/new${/[?&]paste=1(&|$)/.test(payload.link) ? '?paste=1' : ''}`,
      };
    case 'new-product':
      return { hub: 'shop', path: `${shop}/products/new` };
    case 'orders':
      return {
        hub: 'orders',
        path: `${shop}/orders${/[?&]search=1(&|$)/.test(payload.link) ? '?search=1' : ''}`,
      };
    case 'share-shop':
      return { hub: 'home', path: shop };
    default:
      return null;
  }
}
