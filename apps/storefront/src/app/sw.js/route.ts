import { STOREFRONT_BUILD_ID } from '@/lib/app/build-id';
import { removingWorkerSource, serviceWorkerSource } from '@/lib/app/service-worker';
import { loadShopPageUnlessBusy } from '@/lib/storefront';

// CCH-10 (Slice 12c): the storefront's service worker, at the site's root so it may look after every page. Never kept
// by the browser's own cache: a new build's worker is seen on the next visit. An old shop link's host answers one that
// removes itself (SHOP-LINK-CHANGE-DESIGN §8).
export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
  // SHOP-LINK-CHANGE-DESIGN §8: an old link still leading on, or a host with no shop, has no worker of its own.
  const page = await loadShopPageUnlessBusy().catch(() => null);
  const removes =
    page !== null &&
    (page.state === 'missing' || (page.state === 'open' && page.shop.oldLink === true));
  return new Response(removes ? removingWorkerSource() : serviceWorkerSource(STOREFRONT_BUILD_ID), {
    headers: {
      'content-type': 'application/javascript; charset=utf-8',
      'cache-control': 'no-cache',
      'service-worker-allowed': '/',
    },
  });
}
