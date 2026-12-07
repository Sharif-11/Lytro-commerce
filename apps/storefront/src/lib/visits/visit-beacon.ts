import {
  OPEN_MARKER_PARAM,
  SHARE_TAG_PARAM,
  VISIT_STEPS,
  type VisitSignals,
  type VisitStep,
} from '@lytronix/validators';

// VISIT-COUNTER-PLAN VC-1, §5: what the shopper's browser tells its storefront of each page it shows, and how it keeps
// the landing's signals for the visit, so a second page in the same tab counts where the visit came from.

/** Where the beacon goes: the shop's own host, never kept by any cache. */
export const VISIT_PATH = '/api/visit';
/** sessionStorage: the landing's signals, for the tab's visit. */
export const LANDING_KEY = 'lytro-visit-from';
/** localStorage: this browser opened the shop from the console or dashboard (§4); its visits aren't counted. */
export const SELF_KEY = 'lytro-self';

/** What the beacon sends: the page's path, the visit's landing signals, and a link marker once. */
export interface VisitBeaconBody {
  path: string;
  signals: VisitSignals;
  marker?: string;
  /** VC-7: sent only by the storefront's own server, for Facebook's link preview. */
  preview?: boolean;
  /** MORE-ORDERS-PLAN MO-6: a step after the visit (the form opened, a phone given, confirm tapped), not a page view. */
  step?: VisitStep;
}

/**
 * The landing's signals when this page is a landing -- a link with Lytro's tag, an ad's or Meta's words, or one followed
 * from another site -- else null, when the page is the visit's next one and the kept signals stand.
 */
export function landingSignalsOf(url: URL, referrer: string): VisitSignals | null {
  const words = url.searchParams;
  let referrerHost: string | null = null;
  try {
    referrerHost = referrer === '' ? null : new URL(referrer).host.toLowerCase();
  } catch {
    referrerHost = null;
  }
  const outside = referrerHost !== null && referrerHost !== url.host.toLowerCase();
  const tagged = words.has(SHARE_TAG_PARAM) || words.has('utm_source') || words.has('fbclid');
  if (!outside && !tagged) return null;
  return {
    shareTag: words.get(SHARE_TAG_PARAM),
    utmSource: words.get('utm_source'),
    referrerHost: outside ? referrerHost : null,
    hasFbclid: words.has('fbclid'),
  };
}

/** A visit with nothing to tell where it came from. */
export const DIRECT: VisitSignals = {
  shareTag: null,
  utmSource: null,
  referrerHost: null,
  hasFbclid: false,
};

/** The address without Lytro's own words (`s`, `lt`), so a copied address carries neither; null when it had none. */
export function withoutOwnWords(url: URL): string | null {
  if (!url.searchParams.has(SHARE_TAG_PARAM) && !url.searchParams.has(OPEN_MARKER_PARAM))
    return null;
  const clean = new URL(url.toString());
  clean.searchParams.delete(SHARE_TAG_PARAM);
  clean.searchParams.delete(OPEN_MARKER_PARAM);
  return `${clean.pathname}${clean.search}${clean.hash}`;
}

const text = (value: unknown, most: number): string | null =>
  typeof value === 'string' && value.length > 0 ? value.slice(0, most) : null;

/** The beacon's body as the storefront's server reads it: anything odd is dropped, never trusted. */
export function readBeaconBody(value: unknown): VisitBeaconBody | null {
  if (typeof value !== 'object' || value === null) return null;
  const body = value as Record<string, unknown>;
  const path = text(body['path'], 2000);
  if (path === null || !path.startsWith('/')) return null;
  const given = (
    typeof body['signals'] === 'object' && body['signals'] !== null ? body['signals'] : {}
  ) as Record<string, unknown>;
  const marker = text(body['marker'], 400);
  return {
    path,
    signals: {
      shareTag: text(given['shareTag'], 40),
      utmSource: text(given['utmSource'], 100),
      referrerHost: text(given['referrerHost'], 255),
      hasFbclid: given['hasFbclid'] === true,
    },
    ...(marker === null ? {} : { marker }),
    ...(body['preview'] === true ? { preview: true } : {}),
    ...((VISIT_STEPS as readonly unknown[]).includes(body['step'])
      ? { step: body['step'] as VisitStep }
      : {}),
  };
}
