import { z } from 'zod';
import { createZodDto } from 'nestjs-zod';
import { TenantState, VISIT_CHANNELS, VISIT_PAGE_KINDS, dateField } from '@lytronix/validators';
import { shopAddonsSchema } from './addons-response.dto';

// OPERATOR-CONSOLE-DESIGN §15: what the console's screens read that the older operator routes do not carry.
export const operatorShopSchema = z.object({
  id: z.string(),
  slug: z.string(),
  shopName: z.string(),
  state: z.enum(TenantState),
  createdAt: dateField(),
  planId: z.string().nullable(),
  planName: z.string().nullable(),
  planVersion: z.number().nullable(),
  periodStart: dateField().nullable(),
  periodEnd: dateField().nullable(),
  overrideCount: z.number(),
  suspension: z
    .object({ at: dateField(), reason: z.string().nullable(), by: z.string().nullable() })
    .nullable(),
  paymentPageSuspension: z.object({ at: dateField(), reason: z.string().nullable() }).nullable(),
  newShopCap: z.object({ set: z.boolean().nullable(), holds: z.boolean() }),
  // OPERATOR-CONSOLE-DESIGN §10i: the owner's sign-in phone and the shop's Facebook page, to reach the seller.
  ownerPhone: z.string().nullable(),
  facebookPage: z.string().nullable(),
});
export class OperatorShopDto extends createZodDto(operatorShopSchema) {}

// VISIT-COUNTER-PLAN VC-10: a shop's visits card -- its last 14 days, today's live.
const countsOf = <T extends readonly [string, ...string[]]>(names: T) =>
  z.object(
    Object.fromEntries(names.map((name) => [name, z.number()])) as Record<T[number], z.ZodNumber>,
  );
export const operatorShopVisitsSchema = z.object({
  from: z.string(),
  to: z.string(),
  days: z.array(z.object({ day: z.string(), views: z.number(), people: z.number() })),
  views: z.number(),
  people: z.number(),
  orders: z.number(),
  lastVisitAt: dateField().nullable(),
  previews: z.number(),
  lastPreviewAt: dateField().nullable(),
  channels: countsOf(VISIT_CHANNELS),
  kinds: countsOf(VISIT_PAGE_KINDS),
  products: z.array(
    z.object({ productId: z.string(), name: z.string().nullable(), views: z.number() }),
  ),
  // MORE-ORDERS-PLAN MO-6: the funnel over the same days; MO-4: the incomplete orders now and made into orders.
  funnel: z.object({
    people: z.number(),
    form: z.number(),
    phone: z.number(),
    confirm: z.number(),
    orders: z.number(),
  }),
  incomplete: z.object({ now: z.number(), converted: z.number() }),
});
export class OperatorShopVisitsDto extends createZodDto(operatorShopVisitsSchema) {}

// VISIT-COUNTER-PLAN §4: the one-time marker the console's "open the shop" links carry.
export class OpenMarkerDto extends createZodDto(z.object({ marker: z.string() })) {}

// The console's view of a shop's add-ons doesn't count an allowance's uses (Slice 7.7's usesLeft is the shop's own).
const operatorShopAddonSchema = shopAddonsSchema.shape.addons.element
  .omit({ usesLeft: true })
  .extend({
    monthlyPrice: z.string(),
    paidFrom: z.enum(['balance', 'wallet']),
  });

export const operatorShopAddonsSchema = z.object({
  addons: operatorShopAddonSchema.array(),
  packs: shopAddonsSchema.shape.packs,
  limits: z
    .object({
      key: z.string(),
      plan: z.unknown(),
      overridden: z.boolean(),
      override: z.unknown(),
      addons: z.number(),
      effective: z.unknown(),
    })
    .array(),
});
export class OperatorShopAddonsDto extends createZodDto(operatorShopAddonsSchema) {}

export const recentChangeSchema = z.object({
  id: z.number(),
  action: z.string(),
  at: dateField(),
  by: z.string().nullable(),
  key: z.string().nullable(),
  oldValue: z.unknown(),
  newValue: z.unknown(),
  reason: z.string().nullable(),
  rateChangeId: z.number().int().nullable(),
  shop: z.object({ id: z.string(), name: z.string(), slug: z.string() }).nullable(),
});
export class RecentChangeListDto extends createZodDto(recentChangeSchema.array()) {}
