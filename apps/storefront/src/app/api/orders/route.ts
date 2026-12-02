import { cookies } from 'next/headers';
import { ShopBusy } from '@/lib/api/storefront-api';
import { SAMPLE_ORDER_COOKIE, sampleOrderCookieOptions } from '@/lib/samples/preview-cookie';
import { encodeSampleOrder, ordersOnlySamples, sampleOrderOf } from '@/lib/samples/sample-order';
import { loadShopPage, storefrontApi } from '@/lib/storefront';
import { shopperAdHeaders } from '@/lib/meta/shopper-ad-headers';

// SFT-06, LND-09, SFT-11: a shopper's order, sent by their browser to the storefront's own server, which holds the shop's
// key and passes the shopper's address on. The server checks everything (ORD-02) and its answer comes back as it is, so
// the page can say what a refusal means. Never kept by any cache (CCH-07).
export const dynamic = 'force-dynamic';

const noStore = { 'cache-control': 'no-store' };

export async function POST(request: Request): Promise<Response> {
  let page: Awaited<ReturnType<typeof loadShopPage>>;
  try {
    page = await loadShopPage();
  } catch (error) {
    // Staging's live run at the capacity model's peak (2026-11-19): the server was too busy to name the shop, and the
    // checkout answered 500, an error where a shopper should be told to wait. Nothing reached the server: the page says
    // the shop is busy, and the same key tries again.
    if (!(error instanceof ShopBusy)) throw error;
    return Response.json(
      { code: 'busy' },
      { status: 503, headers: { ...noStore, 'retry-after': String(error.retryAfter) } },
    );
  }
  if (page.state !== 'open') return Response.json({ code: 'not_found' }, { status: 404 });
  const body: unknown = await request.json().catch(() => null);
  const key = request.headers.get('idempotency-key');
  if (body === null || typeof body !== 'object' || !key) {
    return Response.json({ code: 'validation_error' }, { status: 400 });
  }
  // SFT-16, LND-02: a switched-off storefront takes no checkout; its landing pages keep taking orders.
  if (!page.shop.storefrontEnabled && (body as { source?: unknown }).source !== 'landing_page') {
    return Response.json({ code: 'not_found' }, { status: 404 });
  }
  // SFT-07, PAY-04: an advance's return address, on the shop's own address, the one its key names. A shop on its own domain
  // is led there from this address (Slice 13); the page says which order it was, as it can't be known yet.
  const { payment } = body as { payment?: { method?: unknown } };
  const sent = payment
    ? { ...body, payment: { ...payment, returnUrl: `${page.shop.origin}/order/return` } }
    : body;
  try {
    // MO-1: what the shop's own Meta pixel matches the buyer by, kept with the order.
    const answer = await storefrontApi.placeOrder(
      page.shop,
      page.shopper,
      sent,
      key,
      shopperAdHeaders(request),
    );
    // ONBOARDING-FLOW-DESIGN §7.2: an order of the preview's samples alone is never saved, so this browser keeps it for
    // its order-placed and tracking pages (an hour, http-only); the page shows it as any order.
    const samples = page.shopper.preview?.samples;
    if (samples && answer.status >= 200 && answer.status < 300 && answer.data) {
      if (ordersOnlySamples(samples, sent)) {
        (await cookies()).set(
          SAMPLE_ORDER_COOKIE,
          encodeSampleOrder(sampleOrderOf(answer.data)),
          sampleOrderCookieOptions(page.shopper.host),
        );
      }
    }
    return Response.json(
      { data: answer.data, code: answer.code, details: answer.details },
      { status: answer.status, headers: noStore },
    );
  } catch {
    // The server did not answer, so the order may or may not have reached it: the page tries again with the same key.
    return Response.json({ code: 'unavailable' }, { status: 503, headers: noStore });
  }
}
