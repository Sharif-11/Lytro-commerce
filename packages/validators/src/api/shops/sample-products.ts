import { z } from 'zod';

// ONBOARDING-FLOW-DESIGN §7.2: the seller's preview of their own shop with its sample products.

/** POST /samples/preview: the dashboard's short-lived link that marks one browser as the shop's preview. */
export const samplePreviewLinkSchema = z.object({
  token: z.string(),
  expiresAt: z.string(),
});
export type SamplePreviewLink = z.infer<typeof samplePreviewLinkSchema>;

/** POST /v1/shop/preview: the storefront's own server trades the dashboard's link for the browser's preview token. */
export const samplePreviewOpenSchema = z.object({
  link: z.string().min(1).max(1024),
});
export type SamplePreviewOpen = z.infer<typeof samplePreviewOpenSchema>;

/** GET /v1/shop/preview: the preview a token opens: the sample set it shows, or null once the samples are removed. */
export const samplePreviewViewSchema = z.object({
  samples: z.string().nullable(),
});
export type SamplePreviewView = z.infer<typeof samplePreviewViewSchema>;
