import { z } from 'zod';

// VISIT-COUNTER-PLAN (the owner, 2026-12-01: "i need to trace seller and whether customer visits the landing page for
// now"): each shop's storefront visits, counted in the shopper's browser, kept as daily figures. One definition of the
// page kinds, the channels, Lytro's share tags and the rules that tell a visit's channel, for the storefront, the
// dashboard's share buttons and the server alike.

/** VC-2: the kind of storefront page a visit is counted by. */
export const VISIT_PAGE_KINDS = [
  'home',
  'product',
  'landing',
  'category',
  'offers',
  'search',
  'other',
] as const;
export type VisitPageKind = (typeof VISIT_PAGE_KINDS)[number];

/** VC-3: where a visit came from. `copied`: a link the seller copied from Lytro, with nothing else to tell. */
export const VISIT_CHANNELS = [
  'facebook',
  'messenger',
  'instagram',
  'whatsapp',
  'google',
  'copied',
  'direct',
  'other',
] as const;
export type VisitChannel = (typeof VISIT_CHANNELS)[number];

/** §5 rule 1: the query word Lytro's share buttons add to a link they share. */
export const SHARE_TAG_PARAM = 's';

/** §5 rule 1: each share button's tag, and the channel it names. `copy` names none: it falls through to the rules after. */
export const SHARE_TAGS = {
  fb: 'facebook',
  ms: 'messenger',
  wa: 'whatsapp',
  ig: 'instagram',
  copy: 'copied',
} as const satisfies Record<string, VisitChannel>;
export type ShareTag = keyof typeof SHARE_TAGS;

/** §5 rule 1: the link with its share button's tag, replacing any tag it had; its other words are kept. */
export function withShareTag(url: string, tag: ShareTag): string {
  try {
    const parsed = new URL(url);
    parsed.searchParams.set(SHARE_TAG_PARAM, tag);
    return parsed.toString();
  } catch {
    return url;
  }
}

/** The landing's signals a visit's channel is told by (§5), kept by the browser for the visit. Nothing raw is stored. */
export interface VisitSignals {
  /** `?s=` as the landing link had it. */
  shareTag: string | null;
  /** `?utm_source=` as the landing link had it. */
  utmSource: string | null;
  /** The referrer's host only, never its path. */
  referrerHost: string | null;
  /** Whether the landing link had an `?fbclid=`. */
  hasFbclid: boolean;
}

// §5 rule 3, Messenger checked first: its user agent carries Facebook's FBAV too.
const MESSENGER_AGENT =
  /FB_IAB\/(Orca-Android|MESSENGER)|FBAN\/(Messenger|Orca)|MessengerForiOS|MessengerLiteForiOS/i;
const FACEBOOK_AGENT = /FB_IAB\/FB4A|FBAN\/|FBAV\//i;
const INSTAGRAM_AGENT = /\bInstagram\s+\d/i;

function channelOfTag(tag: string | null): VisitChannel | 'copy' | null {
  const word = tag?.trim().toLowerCase() ?? '';
  if (word === '') return null;
  if (word === 'copy') return 'copy';
  return Object.hasOwn(SHARE_TAGS, word) ? SHARE_TAGS[word as ShareTag] : null;
}

function channelOfUtm(source: string | null): VisitChannel | null {
  const word = source?.trim().toLowerCase() ?? '';
  if (word === '') return null;
  if (word.includes('messenger')) return 'messenger';
  if (word === 'ig' || word.includes('insta')) return 'instagram';
  if (word === 'fb' || word === 'meta' || word.includes('facebook')) return 'facebook';
  if (word === 'wa' || word.includes('whatsapp')) return 'whatsapp';
  if (word.includes('google')) return 'google';
  return null;
}

function channelOfAgent(agent: string | null): VisitChannel | null {
  if (!agent) return null;
  if (MESSENGER_AGENT.test(agent)) return 'messenger';
  if (FACEBOOK_AGENT.test(agent)) return 'facebook';
  if (INSTAGRAM_AGENT.test(agent)) return 'instagram';
  return null;
}

const within = (host: string, domain: string): boolean =>
  host === domain || host.endsWith(`.${domain}`);

function channelOfReferrer(host: string | null, ownHost: string | null): VisitChannel | null {
  const name = host?.trim().toLowerCase().replace(/:\d+$/, '') ?? '';
  if (name === '') return null;
  // The shop's own page: the visit's landing signals tell it, which the browser keeps; without them, nothing does.
  if (ownHost !== null && name === ownHost.toLowerCase()) return null;
  if (within(name, 'messenger.com') || name === 'm.me') return 'messenger';
  if (within(name, 'facebook.com') || name === 'fb.me' || name === 'fb.com') return 'facebook';
  if (within(name, 'instagram.com')) return 'instagram';
  if (name === 'wa.me' || within(name, 'whatsapp.com')) return 'whatsapp';
  if (/(^|\.)google\.[a-z.]+$/.test(name)) return 'google';
  return 'other';
}

/**
 * VC-3, §5: a visit's channel, first match wins: Lytro's share tag (`copy` falls through), `utm_source`, the in-app
 * browser's user agent (read here, never kept), the referrer's host, a bare `fbclid` (Facebook, Messenger or Instagram,
 * told apart no further), else direct; a `copy` tag nothing else explains is "copied".
 */
export function visitChannelOf(
  signals: VisitSignals,
  userAgent: string | null,
  ownHost: string | null,
): VisitChannel {
  const tagged = channelOfTag(signals.shareTag);
  if (tagged !== null && tagged !== 'copy') return tagged;
  const told =
    channelOfUtm(signals.utmSource) ??
    channelOfAgent(userAgent) ??
    channelOfReferrer(signals.referrerHost, ownHost) ??
    (signals.hasFbclid ? 'facebook' : null);
  if (told !== null) return told;
  return tagged === 'copy' ? 'copied' : 'direct';
}

/** VC-2: the kind of page a storefront path is. */
export function visitPageKindOf(pathname: string): VisitPageKind {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === '/') return 'home';
  if (path.startsWith('/p/')) return 'product';
  if (path.startsWith('/l/')) return 'landing';
  if (path.startsWith('/c/')) return 'category';
  if (path === '/offers' || path.startsWith('/offers/')) return 'offers';
  if (path === '/search') return 'search';
  return 'other';
}

const PRODUCT_PATH =
  /^\/(?:p|l)\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/?$/i;

/** The product a product or landing page's path names by its ID (an old slug link leads to the ID's first). */
export function visitProductOf(pathname: string): string | null {
  return PRODUCT_PATH.exec(pathname)?.[1]?.toLowerCase() ?? null;
}

// VC-7: Facebook's link-preview fetchers: someone pasted the link into Facebook or Messenger.
const FACEBOOK_PREVIEWER = /facebookexternalhit|facebookcatalog/i;
// VC-6: what isn't a person's browser: crawlers, previewers, headless browsers and HTTP libraries. A word ending in
// "bot" alone isn't enough (a Cubot phone is a person's), so bots are named by "bot/", "bot" as a word, or by name.
const BOT_AGENT =
  /\bbot\b|[a-z]bot\/|adsbot|telegrambot|twitterbot|discordbot|slackbot|crawl|spider|slurp|preview|facebookexternalhit|facebookcatalog|whatsapp\/|headless|lighthouse|pagespeed|python|curl\/|wget|go-http-client|okhttp|axios|node-fetch|undici|httpclient|java\/|libwww|scrapy|phantomjs/i;

/** VC-7: Facebook fetching a link's preview, counted as "shared on Facebook". */
export function isFacebookPreviewer(userAgent: string | null): boolean {
  return userAgent !== null && FACEBOOK_PREVIEWER.test(userAgent);
}

/** VC-6: a user agent that is not a person's browser; no agent at all counts as one. */
export function isBotAgent(userAgent: string | null): boolean {
  return userAgent === null || userAgent.trim() === '' || BOT_AGENT.test(userAgent);
}

/** VC-8, §4: the parent-domain marker a signed-in console sets; its visits are never counted. */
export const TEAM_MARKER_COOKIE = 'lytro_team';
/** VC-8, §4: the parent-domain marker a signed-in dashboard sets: its shops, each as a keyed hash. */
export const MEMBER_MARKER_COOKIE = 'lytro_member';
/** §4: the one-time link marker the console's and dashboard's "open the shop" links carry, for a custom domain. */
export const OPEN_MARKER_PARAM = 'lt';
/** §4: how long a link marker is good for once made. */
export const OPEN_MARKER_SECONDS = 10 * 60;
/** VC-5: how many days of figures are kept. */
export const VISIT_DAYS_KEPT = 90;

/**
 * MORE-ORDERS-PLAN MO-6 (the owner, 2026-12-07): the steps after a visit, each counted once a person a day: the order form
 * opened, a valid phone given, confirm tapped. Counted the visit counter's way -- Redis sketches, the hourly flush.
 */
export const VISIT_STEPS = ['form', 'phone', 'confirm'] as const;
export type VisitStep = (typeof VISIT_STEPS)[number];

// POST /v1/shop/visits (VC-1, VC-2): one page view as the storefront's own server tells it. The shop is the key's; the
// channel is told by the storefront's server from the landing's signals and the browser's agent, which it never sends.
export const visitBeaconSchema = z.object({
  pageKind: z.enum(VISIT_PAGE_KINDS),
  productId: z.guid().optional(),
  channel: z.enum(VISIT_CHANNELS),
  // VC-7: Facebook fetched the page's preview; counted apart, never as a visit.
  preview: z.boolean().optional(),
  // §4: the browser's member marker, as it reached the shop's host.
  member: z.string().max(2000).optional(),
  // §4: a one-time link marker, sent once with the first page of a visit opened from the console or dashboard.
  marker: z.string().max(400).optional(),
  // MO-6: a step after the visit, never a page view of its own.
  step: z.enum(VISIT_STEPS).optional(),
});
export type VisitBeaconInput = z.infer<typeof visitBeaconSchema>;

/** GET /operator/tenants?visits= (VC-10): shops with visits in the last 7 days, or without. */
export const VISIT_FILTERS = ['some', 'none'] as const;
export type VisitFilter = (typeof VISIT_FILTERS)[number];
