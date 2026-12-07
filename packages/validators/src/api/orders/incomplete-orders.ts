import { z } from 'zod';
import { dateField } from '../../common/dates';
import { bdMobileNumber } from '../../common/phone';
import { DeliveryChoice } from '../../db/enums';
import { VISIT_CHANNELS } from '../visits/visits';

// MORE-ORDERS-PLAN MO-4 (the owner, 2026-12-07): অসম্পূর্ণ অর্ডার. A shopper who typed a valid phone on the order form
// but placed no order reaches the shop as an incomplete order, so the seller can call. One definition of its limits for
// the storefront, the server and the dashboard alike.

/** PR 2 decision 1: kept this many days after its last change, then purged. */
export const INCOMPLETE_ORDER_DAYS = 7;
/** MO-4: a draft becomes an incomplete order this long after its last change, with no order from its phone. */
export const INCOMPLETE_AFTER_MINUTES = 10;
/** MO-4: the most lines a draft keeps (a cart checkout's). */
export const INCOMPLETE_MAX_LINES = 20;
/** MO-4: the most drafts one phone makes at one shop in a day; past it the newest is updated, nothing more is made. */
export const INCOMPLETE_DRAFTS_PER_PHONE_DAY = 5;

/** MO-4: the order form a draft came from. */
export const DRAFT_PAGE_KINDS = ['product', 'landing', 'checkout'] as const;
export type DraftPageKind = (typeof DRAFT_PAGE_KINDS)[number];

/** MO-4: how far the shopper got: the phone only, the phone and the address, or confirm tapped. */
export const INCOMPLETE_STOPS = ['phone', 'details', 'confirm'] as const;
export type IncompleteStop = (typeof INCOMPLETE_STOPS)[number];

// POST /v1/shop/order-drafts: the order form as the shopper has typed it so far, from the storefront's own server. A
// null phone takes the visit's draft back (the shopper cleared the number). Nothing in it is trusted for money: the lines
// are read again from the shop's catalogue.
export const orderDraftSchema = z.object({
  visitKey: z.guid(),
  phone: z
    .string()
    .max(20)
    .nullable()
    .refine((value) => value === null || bdMobileNumber(value) !== null),
  name: z.string().trim().max(80).optional(),
  delivery: z.enum(DeliveryChoice).optional(),
  address: z.string().trim().max(500).optional(),
  items: z
    .array(z.object({ variantId: z.guid(), quantity: z.number().int().min(1).max(999) }))
    .max(INCOMPLETE_MAX_LINES),
  pageKind: z.enum(DRAFT_PAGE_KINDS),
  channel: z.enum(VISIT_CHANNELS),
  confirmTapped: z.boolean().optional(),
  // VISIT-COUNTER-PLAN §4: the browser's member marker, so the shop's own people never make a draft.
  member: z.string().max(2000).optional(),
});
export type OrderDraftInput = z.infer<typeof orderDraftSchema>;

/** MO-4: one line of an incomplete order, as the shop's catalogue named and priced it when the draft was kept. */
export const incompleteLineSchema = z.object({
  variantId: z.guid(),
  productId: z.guid(),
  productName: z.string().max(300),
  label: z.string().max(300),
  price: z.string().max(30),
  quantity: z.number().int(),
  image: z.string().max(2000).nullable(),
});
export type IncompleteLine = z.infer<typeof incompleteLineSchema>;

/** GET /orders/incomplete/:id (MO-4): one incomplete order, with the full phone on every plan (PR 2 decision 5). */
export const incompleteOrderSchema = z.object({
  id: z.guid(),
  phone: z.string().max(20),
  name: z.string().max(80).nullable(),
  delivery: z.enum(DeliveryChoice).nullable(),
  address: z.string().max(500).nullable(),
  lines: z.array(incompleteLineSchema),
  total: z.string().max(30),
  pageKind: z.enum(DRAFT_PAGE_KINDS),
  channel: z.enum(VISIT_CHANNELS),
  stoppedAt: z.enum(INCOMPLETE_STOPS),
  updatedAt: dateField(),
});
export type IncompleteOrderView = z.infer<typeof incompleteOrderSchema>;

/** GET /orders/incomplete (MO-4): the shop's incomplete orders, newest first, one per phone. */
export const incompleteOrderListSchema = z.object({
  items: z.array(incompleteOrderSchema),
});
export type IncompleteOrderList = z.infer<typeof incompleteOrderListSchema>;

/** MO-4: how far a draft got, from what it holds. */
export function incompleteStopOf(draft: {
  address: string | null;
  confirmTapped: boolean;
}): IncompleteStop {
  if (draft.confirmTapped) return 'confirm';
  return draft.address !== null && draft.address.trim() !== '' ? 'details' : 'phone';
}
