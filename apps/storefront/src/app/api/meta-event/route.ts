import { withBusyAnswer } from '@/lib/busy-route';
import { shopperAdHeaders } from '@/lib/meta/shopper-ad-headers';
import { loadShopPage, storefrontApi } from '@/lib/storefront';

// MORE-ORDERS-PLAN MO-1 (the owner, 2026-12-01): a shopper's AddToCart or InitiateCheckout, sent by their browser beside
// the Pixel's own, which the server copies to the shop's Meta pixel under the same event ID. Sent and forgotten: the
// browser never waits on it, and the answer says nothing. Never kept by any cache.
export const dynamic = 'force-dynamic';

const done = (): Response =>
  new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });

export const POST = withBusyAnswer(async (request: Request): Promise<Response> => {
  const page = await loadShopPage();
  if (page.state !== 'open' || !page.info.metaPixelId) return done();
  const body: unknown = await request.json().catch(() => null);
  if (body === null || typeof body !== 'object') return done();
  await storefrontApi
    .metaEvent(page.shop, page.shopper, body, shopperAdHeaders(request))
    .catch(() => 0);
  return done();
});
