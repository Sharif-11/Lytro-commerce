import { z } from 'zod';
import {
  OFFER_ITEMS_MAX,
  OFFER_NAME_MAX_LENGTH,
  OFFER_PERCENT_MAX,
  OFFER_PERCENT_MIN,
  OFFER_SLUG_MAX_LENGTH,
  OFFER_TAKA_MAX,
  PRODUCT_NAME_MAX_LENGTH,
} from '../../common/limits';
import { catalogueIdSchema } from './catalogue-common';

/**
 * OFFERS-PLAN OF-14 (the owner, 2026-11-19): an offer is made ready without changing a price (`waiting`, "Not
 * started"), runs (its prices in the shop), then ends (the prices put back). An ended offer stays listed.
 */
export enum OfferState {
  Waiting = 'waiting',
  Running = 'running',
  Ended = 'ended',
}

/** OF-2: how much off -- a percent of each size's price today, or the same taka off each. */
export enum OfferCutKind {
  Percent = 'percent',
  Taka = 'taka',
  /** QUANTITY-DISCOUNT-DESIGN OD-7: no price changes; orders with its products deliver free. */
  FreeDelivery = 'free_delivery',
}

/** OF-2, OF-18: a percent from 1 to 90, or whole taka from 1. */
export const offerCutSchema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal(OfferCutKind.Percent),
      amount: z.int().min(OFFER_PERCENT_MIN).max(OFFER_PERCENT_MAX),
    })
    .strict(),
  z
    .object({ kind: z.literal(OfferCutKind.Taka), amount: z.int().min(1).max(OFFER_TAKA_MAX) })
    .strict(),
  // QUANTITY-DISCOUNT-DESIGN OD-7: no price changes; orders with its products deliver free.
  z.object({ kind: z.literal(OfferCutKind.FreeDelivery) }).strict(),
]);
export type OfferCut = z.infer<typeof offerCutSchema>;

/** OF-2, OD-7: a cut's amount, or null for a free delivery offer, which has none. */
export function offerCutAmount(cut: OfferCut): number | null {
  return cut.kind === OfferCutKind.FreeDelivery ? null : cut.amount;
}

/** OD-1: an offer's time, a moment (ISO 8601 with its offset); null for none. */
const offerTimeField = z.iso.datetime({ offset: true }).nullable();

/** OD-1, OD-6, OD-8, OD-9: an offer's times, its অফার page switch, and a free delivery offer's least order and reach. */
const offerScheduleFields = {
  startsAt: offerTimeField.optional(),
  endsAt: offerTimeField.optional(),
  inSaleList: z.boolean().optional(),
  minOrder: z.coerce.number().min(0).max(10_000_000).nullable().optional(),
  wholeShop: z.boolean().optional(),
};

type ScheduleShape = {
  cut?: OfferCut;
  startsAt?: string | null;
  endsAt?: string | null;
  minOrder?: number | null;
  wholeShop?: boolean;
};

/** OD-4, OD-8, OD-9: an end after the start; a least order and every product only for free delivery. */
function checkSchedule(value: ScheduleShape, ctx: z.RefinementCtx): void {
  if (value.startsAt && value.endsAt && Date.parse(value.endsAt) <= Date.parse(value.startsAt)) {
    ctx.addIssue({ code: 'custom', path: ['endsAt'], message: 'The end comes after the start.' });
  }
  const free = value.cut === undefined || value.cut.kind === OfferCutKind.FreeDelivery;
  if (!free && value.minOrder !== undefined && value.minOrder !== null) {
    ctx.addIssue({ code: 'custom', path: ['minOrder'], message: 'Only free delivery has one.' });
  }
  if (!free && value.wholeShop === true) {
    ctx.addIssue({ code: 'custom', path: ['wholeShop'], message: 'Only free delivery has one.' });
  }
}

/** OF-9: what is picked -- a product whole (`designId` null), or one of its designs. */
export const offerItemSchema = z
  .object({ productId: catalogueIdSchema, designId: catalogueIdSchema.nullable() })
  .strict();
export type OfferItem = z.infer<typeof offerItemSchema>;

/** The picked products and designs: each once, and a product either whole or by its designs, never both. */
const offerItemsSchema = z
  .array(offerItemSchema)
  .min(1)
  .max(OFFER_ITEMS_MAX)
  .superRefine((items, ctx) => {
    const seen = new Set<string>();
    const whole = new Set<string>();
    const parts = new Set<string>();
    items.forEach((item, at) => {
      const key = `${item.productId}:${item.designId ?? ''}`;
      if (seen.has(key)) {
        ctx.addIssue({
          code: 'custom',
          path: [at],
          message: 'A product or design is picked twice.',
        });
      }
      seen.add(key);
      (item.designId === null ? whole : parts).add(item.productId);
    });
    for (const productId of whole) {
      if (parts.has(productId)) {
        ctx.addIssue({
          code: 'custom',
          path: [],
          message: 'A product is picked whole and by its designs at once.',
        });
        return;
      }
    }
  });

const offerNameSchema = z.string().trim().min(1).max(OFFER_NAME_MAX_LENGTH);

// POST offers (OF-1, OF-14): a new offer, started at once or kept for later.
export const createOfferSchema = z
  .object({
    name: offerNameSchema,
    cut: offerCutSchema,
    // OD-9: a free delivery offer on every product holds none.
    items: z.union([offerItemsSchema, z.array(offerItemSchema).length(0)]),
    start: z.boolean(),
    ...offerScheduleFields,
  })
  .strict()
  .superRefine((value, ctx) => {
    checkSchedule(value, ctx);
    if (value.items.length === 0 && value.wholeShop !== true) {
      ctx.addIssue({ code: 'custom', path: ['items'], message: 'Pick at least one product.' });
    }
  });
export type CreateOfferInput = z.infer<typeof createOfferSchema>;

// PATCH offers/:id (OF-15): its name, its cut or its products -- live at once while it runs.
export const updateOfferSchema = z
  .object({
    name: offerNameSchema.optional(),
    cut: offerCutSchema.optional(),
    items: z.union([offerItemsSchema, z.array(offerItemSchema).length(0)]).optional(),
    ...offerScheduleFields,
  })
  .strict()
  .refine((input) => Object.keys(input).length > 0, { message: 'Nothing to change.' })
  .superRefine(checkSchedule);
export type UpdateOfferInput = z.infer<typeof updateOfferSchema>;

// POST offers/preview (OF-2): each product's prices before and in the offer, before anything is saved. `offerId` is the
// offer being changed, so its own products are not counted as in another offer.
export const offerPreviewSchema = z
  .object({ cut: offerCutSchema, items: offerItemsSchema, offerId: catalogueIdSchema.optional() })
  .strict();
export type OfferPreviewInput = z.infer<typeof offerPreviewSchema>;

// GET offers/pickable (OF-25): the picker's products -- a search, a category, a page.
export const OFFER_PICKABLE_PAGE_SIZE = 50;
export const offerPickableQuerySchema = z.object({
  search: z.string().trim().min(1).max(PRODUCT_NAME_MAX_LENGTH).optional(),
  categoryId: catalogueIdSchema.optional(),
  offerId: catalogueIdSchema.optional(),
  offset: z.coerce.number().int().min(0).max(100_000).default(0),
});
export type OfferPickableQuery = z.infer<typeof offerPickableQuerySchema>;

// GET /v1/offers/:slug (OF-8, OF-12): a running or ended offer by its link name.
export const publicOfferParamsSchema = z.object({
  slug: z.string().trim().min(1).max(OFFER_SLUG_MAX_LENGTH),
});
