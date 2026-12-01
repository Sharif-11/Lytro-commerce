import { withBusyAnswer } from '@/lib/busy-route';
import { loadShopPage, storefrontApi } from '@/lib/storefront';

// OPERATOR-CREATED-SHOPS-PLAN CS-11: a page of a shop Lytro created, opened in a browser while it waits for its seller,
// counts once in the console's list ("লিংক খোলা"). The server counts it only for such a shop; the shopper's browser asks
// once a visit.
export const dynamic = 'force-dynamic';

export const POST = withBusyAnswer(async (): Promise<Response> => {
  const page = await loadShopPage();
  if (page.state !== 'open' || page.info.countsOpens !== true) {
    return new Response(null, { status: 204 });
  }
  await storefrontApi.opened(page.shop, page.shopper);
  return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
});
