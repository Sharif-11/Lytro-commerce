import { z } from 'zod';

// LND-15: a Meta Pixel ID is digits only.
const PIXEL_ID_MAX_LENGTH = 20;
const PIXEL_ID_PATTERN = new RegExp(`^\\d{5,${String(PIXEL_ID_MAX_LENGTH)}}$`);
// LND-16: a Conversions API access token, as Meta issues it.
const CONVERSIONS_API_TOKEN_MAX_LENGTH = 512;

// PUT ad-tracking (LND-15 to LND-17): the Meta Pixel ID, null to disconnect it; and the Conversions API token, which
// is written and never read back: left out it stays as it is, null removes it.
export const updateAdTrackingSchema = z.object({
  metaPixelId: z.string().trim().regex(PIXEL_ID_PATTERN).max(PIXEL_ID_MAX_LENGTH).nullable(),
  conversionsApiToken: z
    .string()
    .trim()
    .min(1)
    .max(CONVERSIONS_API_TOKEN_MAX_LENGTH)
    .nullable()
    .optional(),
});
export type UpdateAdTrackingInput = z.infer<typeof updateAdTrackingSchema>;

// MORE-ORDERS-PLAN MO-1 (the owner, 2026-12-01): the browser events whose server copy a shop's storefront asks for, so
// Meta still hears them when the Pixel is blocked; the rest go from the browser alone.
export const META_BROWSER_COPY_EVENTS = ['AddToCart', 'InitiateCheckout'] as const;
// An event's ID as the browser made it (a UUID, or the order's own), shared with the Pixel so Meta counts it once.
const META_EVENT_ID = /^[A-Za-z0-9_-]{8,64}$/;
const META_CONTENTS_MAX = 50;

// POST shop/meta-events (MO-1): one shopper's AddToCart or InitiateCheckout, copied from the browser. The items are named
// by the variant IDs the catalog feed lists; the value is in taka.
export const metaBrowserEventSchema = z.object({
  event: z.enum(META_BROWSER_COPY_EVENTS),
  eventId: z.string().max(64).regex(META_EVENT_ID),
  contents: z
    .array(
      z.object({
        id: z.uuid(),
        quantity: z.number().positive().max(100_000),
      }),
    )
    .min(1)
    .max(META_CONTENTS_MAX),
  value: z.number().nonnegative().max(100_000_000).nullable(),
  numItems: z.number().int().positive().max(100_000).nullable(),
});
export type MetaBrowserEventInput = z.infer<typeof metaBrowserEventSchema>;
