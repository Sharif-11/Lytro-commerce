// ONBOARDING-FLOW-DESIGN §7.2 (the owner, 2026-11-30): the seller's preview of their own shop, with its sample products.
// Nothing here loads the pages' words, so the middleware stays small.

/**
 * The browser's preview token, which only the storefront's server reads (http-only), and the server checks on every
 * request: still this shop's, still signed in, still one of its people.
 *
 * Its name ends in `lytro-shopper` ON PURPOSE. Cloudflare's cache rule (DEPLOYMENT §9f) keeps a shop page only when the
 * Cookie header contains neither `lytro-shopper=` nor `lytro-lang=en`; `preview-lytro-shopper=…` contains the first, so
 * every preview request passes the edge to the storefront, on production as it is, with no change in Cloudflare.
 */
export const PREVIEW_COOKIE = 'preview-lytro-shopper';

/** Set on every answer to a preview request, so the service worker never keeps it (lib/app/service-worker.ts). */
export const PREVIEW_MARK_HEADER = 'x-lytro-preview';

/** An order of samples alone, as its placed screen and tracking show it in the preview that made it (never saved). */
export const SAMPLE_ORDER_COOKIE = 'lytro-sample-order';
/** How long that order can be looked at again. */
export const SAMPLE_ORDER_SECONDS = 3600;

const isLocal = (host: string): boolean => host === 'localhost' || host.endsWith('.localhost');

/** The preview cookie's settings, ending with its token: secure everywhere but a machine's own host. */
export function previewCookieOptions(host: string, expiresAt: string) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: !isLocal(host),
    path: '/',
    expires: new Date(expiresAt),
  } as const;
}

/** The sample order's cookie settings: an hour, then gone. */
export function sampleOrderCookieOptions(host: string) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: !isLocal(host),
    path: '/',
    maxAge: SAMPLE_ORDER_SECONDS,
  } as const;
}

/** The headers every preview answer carries: kept by no one, and never indexed. */
export const PREVIEW_ANSWER_HEADERS: Readonly<Record<string, string>> = {
  'cache-control': 'private, no-store',
  'x-robots-tag': 'noindex',
  [PREVIEW_MARK_HEADER]: '1',
};
