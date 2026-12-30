import { cookies, headers } from 'next/headers';
import { permanentRedirect, redirect } from 'next/navigation';
import { cache } from 'react';
import type { DeliveryChoice } from '@lytronix/validators/enums';
import { SHOPPER_COOKIE } from './account/shopper-cookie';
import { newVisitorId, parseVisitor, VISITOR_COOKIE } from './account/visitor-cookie';
import { DELIVERY_COOKIE, parseDeliveryChoice } from './delivery-choice';
import { ServerApi } from './api/server-api';
import {
  type PublicCategory,
  type PublicShop,
  type ShopperAddress,
  type ShopperOrderPage,
  type ShopperRequest,
  type ShopperView,
  ShopBusy,
  StorefrontApi,
  type StorefrontShopContext,
  throwIfBusy,
  type TrackingRead,
} from './api/storefront-api';
import { EDGE_HOST_HEADER, EDGE_RENDER_HEADER } from './edge/edge-cache';
import { StorefrontEnvironment } from './env';
import { LANGUAGE_COOKIE, parseLanguage, Words } from './i18n/words';
import {
  mainAddressTarget,
  movedOrderTarget,
  STOREFRONT_PATH_HEADER,
  STOREFRONT_QUERY_HEADER,
} from './request-path';
import { PREVIEW_COOKIE, SAMPLE_ORDER_COOKIE } from './samples/preview-cookie';
import { withSampleFacts } from './samples/sample-catalogue';
import { decodeSampleOrder, trackedOfSample } from './samples/sample-order';

// Server-only: what every page reads first. The shopper's host names the shop (TEN-08); its state decides whether the
// page shows the shop, the generic offline page (SFT-12, LIF-07) or not-found.

const env = StorefrontEnvironment.shared();
export const storefrontApi = new StorefrontApi(new ServerApi(env.serverUrl), env);

/** The shopper's request as the server should see it: the host without a port, their address, their language, and
    their own mark (RTE-06 as amended). Read once per request, so a shopper with no mark yet has one mark for it. */
export class ShopperRequests {
  constructor(private readonly settings: StorefrontEnvironment) {}

  async read(): Promise<ShopperRequest> {
    const [incoming, jar] = await Promise.all([headers(), cookies()]);
    // Slice 9.10: the middleware's render for the edge names the shopper's host apart (lib/edge/edge-renderer.ts).
    const forEdge = incoming.get(EDGE_RENDER_HEADER) === '1';
    return {
      host: ShopperRequests.hostOf(incoming.get(forEdge ? EDGE_HOST_HEADER : 'host')),
      clientAddress: ShopperRequests.blankToNull(incoming.get(this.settings.clientIpHeader)),
      language: parseLanguage(jar.get(LANGUAGE_COOKIE)?.value),
      // A shopper whose page hasn't set their mark yet (their first page) is a new one for this request: such a
      // request meets only the per-address backstop on the server.
      visitor: parseVisitor(jar.get(VISITOR_COOKIE)?.value) ?? newVisitorId(),
      ...(forEdge ? { forEdge } : {}),
    };
  }

  /**
   * ONBOARDING-FLOW-DESIGN §7.2: the seller's preview token this browser holds, if any -- never on the storefront's own
   * render for the edge, which is drawn for every shopper alike. The server says on each request what it opens.
   */
  async previewToken(): Promise<string | null> {
    const [incoming, jar] = await Promise.all([headers(), cookies()]);
    if (incoming.get(EDGE_RENDER_HEADER) === '1') return null;
    const token = jar.get(PREVIEW_COOKIE)?.value ?? '';
    return token.length > 0 ? token : null;
  }

  static hostOf(value: string | null): string {
    return (value ?? '').trim().toLowerCase().replace(/:\d+$/, '');
  }

  static blankToNull(value: string | null): string | null {
    const trimmed = value?.trim();
    return trimmed && trimmed.length > 0 ? trimmed : null;
  }
}

const shoppers = new ShopperRequests(env);

export type ShopPage =
  | {
      state: 'open';
      shop: StorefrontShopContext;
      info: PublicShop;
      shopper: ShopperRequest;
      words: Words;
      /** D9-14 (Slice 9.9): orders can't be placed for a few minutes, as the server said when the shop was named. */
      savingPaused: boolean;
    }
  | { state: 'closed'; words: Words }
  | { state: 'missing'; words: Words };

export type OpenShopPage = Extract<ShopPage, { state: 'open' }>;

/** Which shop the shopper's host names (TEN-08), asked once per request. */
const loadContext = cache(async () => {
  const [shopper, previewToken] = await Promise.all([shoppers.read(), shoppers.previewToken()]);
  return { shopper, previewToken, context: await storefrontApi.context(shopper.host) };
});

/** PYG-23 (PF-35): how long a paused storefront asks to be left, in its 503's Retry-After. */
const PAUSED_RETRY_SECONDS = 3600;

/**
 * PYG-23 (PAYG-FAIR-USE-PLAN PF-13, PFQ-2): a pay-as-you-go shop whose storefront waits for its first top-up. It is a wait
 * like a busy server's, so whatever already answers a busy server -- the API routes' 503, the edge keeping nothing --
 * answers it too; the pages show the paused page instead of the busy one.
 */
export class ShopPaused extends ShopBusy {
  constructor(readonly page: OpenShopPage) {
    super(503, PAUSED_RETRY_SECONDS, `${page.shop.slug}'s pages: its storefront is paused`);
    this.name = 'ShopPaused';
  }
}

/** The shop this request is for, paused or not, read once per request however many parts of the page ask. */
const readShopPage = cache(async (): Promise<ShopPage> => {
  const { shopper, previewToken, context } = await loadContext();
  const words = new Words(shopper.language);
  if (context.outcome === 'closed') return { state: 'closed', words };
  if (context.outcome !== 'open' || !context.shop) return { state: 'missing', words };
  const info = await storefrontApi.shop(context.shop, shopper);
  // ONBOARDING-FLOW-DESIGN §7.2: a seller's preview, as the server says for this request; a paused storefront shows its
  // paused page to its seller too, so it isn't asked.
  const preview =
    previewToken === null || info.paused === true
      ? null
      : await storefrontApi.previewOf(context.shop, shopper, previewToken);
  return {
    state: 'open',
    shop: context.shop,
    // §7.6: a preview reads the shop afresh, so what the seller just changed (their logo) shows at once.
    info:
      preview === null
        ? info
        : withSampleFacts(await storefrontApi.shopNow(context.shop, shopper), preview.samples),
    shopper: preview === null ? shopper : { ...shopper, preview },
    words,
    savingPaused: context.savingPaused === true,
  };
});

/** The shop this request is for; a paused storefront (PYG-23) throws ShopPaused, which its page shows. */
export const loadShopPage = cache(async (): Promise<ShopPage> => {
  const page = await readShopPage();
  if (page.state === 'open' && page.info.paused === true) throw new ShopPaused(page);
  return page;
});

/** PFQ-2: tracking an order already placed is served while the storefront is paused. */
export const loadShopPageWhilePaused = readShopPage;

/** The shop this request is for, or null when the server was too busy to give it (Slice 9.10): the root frame around a
    page then asks nothing more of it, and the page itself shows the busy page. */
export async function loadShopPageUnlessBusy(): Promise<ShopPage | null> {
  try {
    return await readShopPage();
  } catch (error) {
    if (error instanceof ShopBusy) return null;
    throw error;
  }
}

/** What a page the server was too busy to give shows of its shop (Slice 9.10, `p910-busy`): the shopper's language, and
    the shop as last read once the server has named it for this request. A host it couldn't name shows no shop, as a
    closed shop's page names none (LIF-07). Nothing here asks the server again. */
export async function loadBusyFace(): Promise<{ words: Words; shop: PublicShop | null }> {
  const shopper = await shoppers.read();
  const named = await loadContext().catch(() => null);
  const slug = named?.context.outcome === 'open' ? named.context.shop?.slug : undefined;
  return {
    words: new Words(shopper.language),
    shop: slug === undefined ? null : storefrontApi.lastShop(slug),
  };
}

/**
 * Slice 13 (its read, point 3): a shop whose own domain serves answers there only. Its Lytro address and the domain's
 * twin lead to the same page on the domain, permanently (308), landing pages included.
 */
export async function leadToMainAddress(page: ShopPage): Promise<void> {
  if (page.state !== 'open') return;
  const incoming = await headers();
  const target = mainAddressTarget(
    page.shopper.host,
    page.shop,
    incoming.get(STOREFRONT_PATH_HEADER) ?? '/',
    incoming.get(STOREFRONT_QUERY_HEADER) ?? '',
  );
  if (target !== null) permanentRedirect(target);
}

/**
 * SHOP-LINK-CHANGE-DESIGN SLC-14 (Q6): a tracking or payment page whose order this host can't open -- it has no shop, or
 * its shop has no such order -- leads to the same page at the shop that has it, found by the code among the shops that
 * once had this host's link. Not permanent: the next shop to take the name may answer it itself. Nothing when none has it.
 */
export async function leadToMovedOrder(trackingId: string): Promise<void> {
  const [shopper, incoming] = await Promise.all([shoppers.read(), headers()]);
  const target = movedOrderTarget(
    shopper.host,
    await storefrontApi.movedOrder(shopper.host, trackingId),
    incoming.get(STOREFRONT_PATH_HEADER) ?? '/',
    incoming.get(STOREFRONT_QUERY_HEADER) ?? '',
  );
  if (target !== null) redirect(target);
}

/** A product by its link (its ID, or a slug from before), read once per request (the page and its preview tags share it). */
export const loadProduct = cache(async (link: string) => {
  const page = await loadShopPage();
  if (page.state !== 'open') return null;
  return storefrontApi.product(page.shop, page.shopper, link);
});

/** The token of the shopper signed in on this browser, as the cookie the storefront's server set holds it. */
export async function shopperToken(): Promise<string | null> {
  return (await cookies()).get(SHOPPER_COOKIE)?.value ?? null;
}

/**
 * ORD-17, SFT-08: the order with this tracking ID. In a seller's preview (ONBOARDING-FLOW-DESIGN §7.2), an order of
 * samples alone was never saved, so the server finds none: the one this browser placed is read from its own cookie, and
 * its page opens as a real order's does. Outside a preview that cookie names nothing.
 */
export async function loadTracked(page: OpenShopPage, trackingId: string): Promise<TrackingRead> {
  const read = await storefrontApi.track(page.shop, page.shopper, trackingId);
  if (read.kind !== 'missing' || page.shopper.preview === undefined) return read;
  const kept = decodeSampleOrder((await cookies()).get(SAMPLE_ORDER_COOKIE)?.value);
  return kept !== null && kept.trackingId === trackingId.toUpperCase()
    ? { kind: 'found', order: trackedOfSample(kept) }
    : read;
}

/** CUS-05: who is signed in, read once per request; null when no one is, or the server no longer takes the token. */
export const loadShopper = cache(async (): Promise<ShopperView | null> => {
  const [page, token] = await Promise.all([loadShopPage(), shopperToken()]);
  if (page.state !== 'open' || token === null) return null;
  const answer = await storefrontApi.shopperCall<ShopperView>(
    page.shop,
    page.shopper,
    'GET',
    'me',
    token,
  );
  // A busy server hasn't refused the sign-in: the page waits, rather than sending a signed-in shopper to sign in again.
  throwIfBusy(answer, 'who is signed in');
  return answer.status === 200 ? answer.data : null;
});

/** CUS-06: the signed-in shopper's saved addresses; none when the read is refused. */
export async function loadAddresses(page: OpenShopPage): Promise<ShopperAddress[]> {
  const token = await shopperToken();
  if (token === null) return [];
  const answer = await storefrontApi.shopperCall<{ addresses: ShopperAddress[] }>(
    page.shop,
    page.shopper,
    'GET',
    'addresses',
    token,
  );
  // Busy is not "none saved": the page waits instead of showing an empty list.
  throwIfBusy(answer, 'the saved addresses');
  return answer.data?.addresses ?? [];
}

/** ORD-18: a page of the orders with the signed-in shopper's phone. */
export async function loadOrders(
  page: OpenShopPage,
  number: number,
): Promise<ShopperOrderPage | null> {
  const token = await shopperToken();
  if (token === null) return null;
  const answer = await storefrontApi.shopperCall<ShopperOrderPage>(
    page.shop,
    page.shopper,
    'GET',
    `orders?page=${String(number)}`,
    token,
  );
  throwIfBusy(answer, 'the orders');
  return answer.data;
}

/** What every storefront page's frame shows besides the shop: its categories (kept a minute per shop, Slice 12b) and
    the shopper's remembered inside or outside for the cart (SFT-20, ONBOARDING-FLOW-DESIGN §7.2). */
export interface PageFrame {
  categories: PublicCategory[];
  delivery: DeliveryChoice | null;
}

export async function loadFrame(page: OpenShopPage): Promise<PageFrame> {
  const [categories, jar] = await Promise.all([
    storefrontApi.categories(page.shop, page.shopper),
    cookies(),
  ]);
  return { categories, delivery: parseDeliveryChoice(jar.get(DELIVERY_COOKIE)?.value) };
}
