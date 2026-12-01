import { SAMPLE_PREVIEW_LINK_MINUTES, SAMPLE_PREVIEW_PATH } from '@lytronix/validators';

/**
 * ONBOARDING-FLOW-DESIGN §7.2: how often the dashboard asks for a fresh preview link while a শপটা দেখুন shows -- well
 * inside the link's own SAMPLE_PREVIEW_LINK_MINUTES, so the link a tap opens is always one the shop still takes.
 */
export const SAMPLE_PREVIEW_REFRESH_MS = Math.floor((SAMPLE_PREVIEW_LINK_MINUTES * 60_000) / 3);

/** The address that opens the shop as its seller's preview, with its sample products: the shop's own host, the link. */
export function samplePreviewHref(shopUrl: string, token: string): string {
  return `${shopUrl.replace(/\/+$/, '')}${SAMPLE_PREVIEW_PATH}?t=${encodeURIComponent(token)}`;
}
