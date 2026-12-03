// Facebook and Meta as the server answers it (LND-15 to LND-17, FED-01, FED-05): the prototype's connected shop, and
// the writes the page makes, kept so a read after shows what changed. A pixel ID that is not 5 to 20 digits is refused
// as the server's field check refuses it. FACEBOOK-CONNECT-PLAN FC-1 to FC-11: `connect` is the connect card's state, left
// out for a shop that isn't offered it (the read then answers nothing, as before the card).

import type { MetaConnectionView, MetaConnectPageView } from '@lytronix/validators';

export interface MetaFixture {
  metaPixelId: string | null;
  conversionsApiConnected: boolean;
  feedUrl: string;
  feedMadeAt: string;
  /** GET /meta-connection's answer; left out, the card isn't offered. */
  connect?: MetaConnectPageView;
  /** How Meta's window ends when the seller comes back: every step done (the default), posts not allowed, the
      catalogue link failing until retried, or the page another shop already has. */
  finishAs?: 'done' | 'partial' | 'link_failed' | 'taken';
}

/** The prototype's `meta`: pixel and token connected, the feed link made on 14 Oct 2026. */
export function drawnMeta(): MetaFixture {
  return {
    metaPixelId: '1234567890123456',
    conversionsApiConnected: true,
    feedUrl: 'https://megh.lytro.app/feeds/meta/a9f27c41d0b8e5f3k1.csv',
    feedMadeAt: '2026-10-14T04:00:00.000Z',
  };
}

/** The prototype's `meta-empty`: nothing connected yet. */
export function emptyMeta(): MetaFixture {
  return { ...drawnMeta(), metaPixelId: null, conversionsApiConnected: false };
}

/** The page and assets the sketch draws (`fc-meta-connected`): Megh Fashion, its Pixel and catalogue. */
export function connectedView(more: Partial<MetaConnectionView> = {}): MetaConnectionView {
  return {
    status: 'active',
    steps: { pixel: 'done', feed: 'done', link: 'done', page: 'done' },
    pageId: '102345678901234',
    pageName: 'Megh Fashion',
    pagePictureUrl: null,
    businessId: '201234567890123',
    pixelId: '987654321098765',
    catalogId: '301234567890123',
    scopes: ['manage_business_extension', 'catalog_management', 'pages_read_engagement'],
    endedReason: null,
    connectedAt: '2026-12-03T05:00:00.000Z',
    lastCheckedAt: null,
    ...more,
  };
}

/** A shop offered Facebook connect with no connection yet; `manual` keeps its hand-typed Pixel (`fc-replace-pixel`). */
export function offeredMeta(manual = false): MetaFixture {
  const base = manual ? drawnMeta() : emptyMeta();
  return {
    ...base,
    connect: {
      available: true,
      unavailable: null,
      connection: null,
      manualPixelId: manual ? base.metaPixelId : null,
    },
  };
}

/** A connected shop (`fc-meta-connected`), or one whose connection ended (`fc-expired`). */
export function connectedMeta(more: Partial<MetaConnectionView> = {}): MetaFixture {
  const connection = connectedView(more);
  return {
    ...drawnMeta(),
    metaPixelId: connection.pixelId,
    conversionsApiConnected: connection.status === 'active',
    connect: { available: true, unavailable: null, connection, manualPixelId: null },
  };
}

/** Meta's window, as the server's start answers it: the state begins with the shop's link. */
export const META_STATE = 'megh~e2e-state-0123456789';
export const META_WINDOW = `https://www.facebook.com/v21.0/dialog/oauth?client_id=123456789012345&config_id=555666777888999&response_type=code&state=${META_STATE}`;

const view = (meta: MetaFixture): unknown => ({
  metaPixelId: meta.metaPixelId,
  conversionsApiConnected: meta.conversionsApiConnected,
  updatedAt: null,
});

/** GET reads of the page, else undefined. */
export function metaAnswer(path: string, meta: MetaFixture): unknown {
  if (path === '/ad-tracking') return view(meta);
  if (path === '/catalog-feed') return { url: meta.feedUrl, regeneratedAt: meta.feedMadeAt };
  if (path === '/meta-connection') return meta.connect;
  return undefined;
}

/** A write of the page, kept in the fixture: its answer, a refusal, or undefined when the path is not the page's. */
export function metaWrite(
  method: string,
  path: string,
  body: Record<string, unknown> | null,
  meta: MetaFixture,
):
  | { data: unknown }
  | { refused: { status: number; code: string; message: string; details: Record<string, unknown> } }
  | undefined {
  if (method === 'PUT' && path === '/ad-tracking') {
    const pixel = body?.metaPixelId;
    if (typeof pixel === 'string' && !/^\d{5,20}$/.test(pixel)) {
      return {
        refused: {
          status: 400,
          code: 'validation_error',
          message: 'Check the highlighted fields.',
          details: {
            fields: [{ field: 'metaPixelId', message: 'Use the Pixel ID: 5 to 20 digits.' }],
          },
        },
      };
    }
    meta.metaPixelId = typeof pixel === 'string' ? pixel : null;
    if (body && 'conversionsApiToken' in body) {
      meta.conversionsApiConnected = typeof body.conversionsApiToken === 'string';
    }
    return { data: view(meta) };
  }
  const connected = connectWrite(method, path, body, meta);
  if (connected) return connected;
  if (method === 'POST' && path === '/catalog-feed/regenerate') {
    meta.feedUrl = 'https://megh.lytro.app/feeds/meta/b3c81e07f2a9d4c6m8.csv';
    meta.feedMadeAt = new Date().toISOString();
    return { data: { url: meta.feedUrl, regeneratedAt: meta.feedMadeAt } };
  }
  return undefined;
}

type Written =
  | { data: unknown }
  | {
      refused: { status: number; code: string; message: string; details: Record<string, unknown> };
    };

const conflict = (message: string): Written => ({
  refused: { status: 409, code: 'conflict', message, details: {} },
});

/** FC-1 to FC-11: the connect card's writes, as the server answers them. */
function connectWrite(
  method: string,
  path: string,
  body: Record<string, unknown> | null,
  meta: MetaFixture,
): Written | undefined {
  const page = meta.connect;
  if (!page) return undefined;
  if (method === 'POST' && path === '/meta-connection/start') return { data: { url: META_WINDOW } };
  if (method === 'POST' && path === '/meta-connection/finish') {
    if (body?.state !== META_STATE)
      return conflict("Facebook's answer has expired. Please connect again.");
    if (meta.finishAs === 'taken') {
      return conflict('This page is already connected to another Lytro shop.');
    }
    const partial: Partial<MetaConnectionView> = {
      steps: { pixel: 'done', feed: 'done', link: 'done', page: 'not_allowed' },
      scopes: ['manage_business_extension', 'catalog_management'],
    };
    const failing: Partial<MetaConnectionView> = {
      status: 'setting_up',
      steps: { pixel: 'done', feed: 'done', link: 'failed', page: 'done' },
    };
    page.connection = connectedView(
      meta.finishAs === 'partial' ? partial : meta.finishAs === 'link_failed' ? failing : {},
    );
    page.manualPixelId = null;
    meta.metaPixelId = page.connection.pixelId;
    meta.conversionsApiConnected = true;
    return { data: page };
  }
  if (method === 'POST' && path === '/meta-connection/retry' && page.connection) {
    page.connection = {
      ...page.connection,
      status: 'active',
      steps: { pixel: 'done', feed: 'done', link: 'done', page: 'done' },
    };
    return { data: page };
  }
  if (method === 'DELETE' && path === '/meta-connection') {
    // FC-11: the key goes; the Pixel ID and the feed stay.
    page.connection = null;
    meta.conversionsApiConnected = false;
    return { data: { ok: true } };
  }
  return undefined;
}
