import {
  isBotAgent,
  MEMBER_MARKER_COOKIE,
  TEAM_MARKER_COOKIE,
  visitChannelOf,
} from '@lytronix/validators';
import { cookies } from 'next/headers';
import { readDraftBody } from '@/lib/order/order-draft-body';
import { loadShopPageWhilePaused, storefrontApi } from '@/lib/storefront';

// MORE-ORDERS-PLAN MO-4 (the owner, 2026-12-07): the shopper's browser tells this, the shop's own host, of the order form
// as they left it once they typed a valid phone; the storefront's server tells the API, which keeps it for the seller's
// incomplete orders. Never the seller's own preview, the Lytro team's or the shop's own people's browsers, bots, or a
// shop that isn't open. Every answer is quick and empty-handed: the form never waits on it.
export const dynamic = 'force-dynamic';

const NOTHING = { status: 204, headers: { 'cache-control': 'no-store' } };

export async function POST(request: Request): Promise<Response> {
  const agent = request.headers.get('user-agent');
  if (isBotAgent(agent)) return new Response(null, NOTHING);
  const body = readDraftBody(await request.json().catch(() => null));
  if (body === null) return new Response(null, NOTHING);
  const jar = await cookies();
  if (jar.get(TEAM_MARKER_COOKIE) !== undefined) return new Response(null, NOTHING);
  try {
    const page = await loadShopPageWhilePaused();
    if (page.state !== 'open') return new Response(null, NOTHING);
    if (page.shopper.preview !== undefined) return new Response(null, NOTHING);
    const member = jar.get(MEMBER_MARKER_COOKIE)?.value;
    const { signals, ...draft } = body;
    await storefrontApi.orderDraft(page.shop, page.shopper, {
      ...draft,
      channel: visitChannelOf(signals, agent, page.shopper.host),
      ...(member ? { member } : {}),
    });
  } catch {
    // Kept or not, the shopper's form goes on as it was.
  }
  return new Response(null, NOTHING);
}
