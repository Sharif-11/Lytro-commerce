import {
  isBotAgent,
  isFacebookPreviewer,
  MEMBER_MARKER_COOKIE,
  TEAM_MARKER_COOKIE,
  visitChannelOf,
  visitPageKindOf,
  visitProductOf,
} from '@lytronix/validators';
import { cookies } from 'next/headers';
import { readBeaconBody } from '@/lib/visits/visit-beacon';
import { loadShopPageWhilePaused, storefrontApi } from '@/lib/storefront';

// VISIT-COUNTER-PLAN VC-1 to VC-8: the shopper's browser tells this, the shop's own host, of each page it shows; the
// storefront's server tells the API, which counts it in Redis. The browser's user agent is read here to tell bots and
// the visit's channel (§5) and is never sent on; the parent-domain markers keep the Lytro team's and the seller's own
// visits out. Every answer is quick and empty-handed: a beacon never holds the page up.
export const dynamic = 'force-dynamic';

const NOTHING = { status: 204, headers: { 'cache-control': 'no-store' } };

export async function POST(request: Request): Promise<Response> {
  const agent = request.headers.get('user-agent');
  const body = readBeaconBody(await request.json().catch(() => null));
  if (body === null) return new Response(null, NOTHING);
  // VC-7: Facebook's preview fetcher, sent here by the storefront's own middleware; any other bot isn't counted.
  const preview = body.preview === true && isFacebookPreviewer(agent);
  if (!preview && isBotAgent(agent)) return new Response(null, NOTHING);
  const jar = await cookies();
  // §4: a browser the console has signed in to: the Lytro team's visits are never counted.
  if (!preview && jar.get(TEAM_MARKER_COOKIE) !== undefined && body.marker === undefined) {
    return new Response(null, NOTHING);
  }
  try {
    const page = await loadShopPageWhilePaused();
    if (page.state !== 'open') return new Response(null, NOTHING);
    // ONBOARDING-FLOW-DESIGN §7.2: a seller's preview is theirs alone -- never a visit, and its samples never a product
    // in any count.
    if (page.shopper.preview !== undefined) return new Response(null, NOTHING);
    const productId = visitProductOf(body.path);
    const member = jar.get(MEMBER_MARKER_COOKIE)?.value;
    const answer = await storefrontApi.visit(page.shop, page.shopper, {
      pageKind: visitPageKindOf(body.path),
      ...(productId === null ? {} : { productId }),
      channel: visitChannelOf(body.signals, agent, page.shopper.host),
      ...(preview ? { preview } : {}),
      ...(member ? { member } : {}),
      ...(body.marker === undefined ? {} : { marker: body.marker }),
      ...(body.step === undefined ? {} : { step: body.step }),
    });
    return Response.json({ self: answer.self }, { headers: { 'cache-control': 'no-store' } });
  } catch {
    return new Response(null, NOTHING);
  }
}
