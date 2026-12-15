/**
 * LEG-01, LEG-02 (Phase 9 Slice 9.8): the terms of service and privacy policy versions whose text is published, each
 * named by the day it takes effect (the 9.8 read). The website keeps every listed version's text, so what a shop
 * accepted at sign-up can always be shown; the platform settings `terms_version` and `privacy_version` may only name
 * one of these, so sign-up never records a version that has no text. Oldest first; a new version is added here with
 * its text, in the same change.
 */
// 2026-12-15 (the owner, 2026-12-15): the free trial is 3 days, as the trial_days setting and the ads say.
export const PUBLISHED_TERMS_VERSIONS = ['2026-11-20', '2026-12-08', '2026-12-15'] as const;
// 2026-11-25 (MKT-01 to MKT-03): Lytro's own Meta pixel on lytro.app and its sign-up events to Meta.
// 2026-12-03 (FACEBOOK-CONNECT-PLAN §8): the Facebook page connection, what it keeps and reads, and its data deletion.
// 2026-12-04 (FACEBOOK-CONNECT-PLAN §8, the owner, 2026-12-02): Google Gemini reads the Facebook posts a shop imports.
// 2026-12-05 (MORE-ORDERS-PLAN MO-4, the owner, 2026-12-07): what a shopper types on the order form may be kept up to
// 7 days, even without an order (অসম্পূর্ণ অর্ডার).
export const PUBLISHED_PRIVACY_VERSIONS = [
  '2026-11-20',
  '2026-11-25',
  '2026-12-03',
  '2026-12-04',
  '2026-12-05',
] as const;

export type TermsVersion = (typeof PUBLISHED_TERMS_VERSIONS)[number];
export type PrivacyVersion = (typeof PUBLISHED_PRIVACY_VERSIONS)[number];

export function isPublishedTermsVersion(value: unknown): value is TermsVersion {
  return (PUBLISHED_TERMS_VERSIONS as readonly unknown[]).includes(value);
}

export function isPublishedPrivacyVersion(value: unknown): value is PrivacyVersion {
  return (PUBLISHED_PRIVACY_VERSIONS as readonly unknown[]).includes(value);
}

/** Public `GET /legal-versions` (Slice 9.8): the versions in force, as the platform settings name them. The website
    shows these on /terms and /privacy, so the pages and sign-up's record never disagree. */
export interface LegalVersionsView {
  termsVersion: string;
  privacyVersion: string;
}
