import { z } from 'zod';

// ONBOARDING-FLOW-DESIGN §7.2: the seller's preview of their own shop with its sample products.

// A signed token (its claims and signature, base64url), an instant as ISO 8601, a set's key: each well under these.
const TOKEN_MAX_LENGTH = 1024;
const INSTANT_MAX_LENGTH = 64;
const SET_KEY_MAX_LENGTH = 64;

/** POST /samples/preview: the dashboard's short-lived link that marks one browser as the shop's preview. */
export const samplePreviewLinkSchema = z.object({
  token: z.string().max(TOKEN_MAX_LENGTH),
  expiresAt: z.string().max(INSTANT_MAX_LENGTH),
});
export type SamplePreviewLink = z.infer<typeof samplePreviewLinkSchema>;

/** POST /v1/shop/preview: the storefront's own server trades the dashboard's link for the browser's preview token. */
export const samplePreviewOpenSchema = z.object({
  link: z.string().min(1).max(TOKEN_MAX_LENGTH),
});
export type SamplePreviewOpen = z.infer<typeof samplePreviewOpenSchema>;

/** GET /v1/shop/preview: the preview a token opens: the sample set it shows, or null once the samples are removed. */
export const samplePreviewViewSchema = z.object({
  samples: z.string().max(SET_KEY_MAX_LENGTH).nullable(),
});
export type SamplePreviewView = z.infer<typeof samplePreviewViewSchema>;
