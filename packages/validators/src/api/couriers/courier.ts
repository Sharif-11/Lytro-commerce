import { z } from 'zod';
import {
  CONSIGNMENT_ID_MAX_LENGTH,
  COURIER_AREA_PAGE_MAX,
  COURIER_AREA_PAGE_SIZE,
  COURIER_FIELD_MAX_LENGTH,
  COURIER_PLACE_ID_MAX_LENGTH,
  COURIER_RETIRE_REASON_MAX_LENGTH,
  PARCEL_NOTE_MAX_LENGTH,
  PICKUP_STORE_ADDRESS_MAX,
  PICKUP_STORE_ADDRESS_MIN,
  PICKUP_STORE_NAME_MAX,
  PICKUP_STORE_NAME_MIN,
} from '../../common/courier-limits';
import {
  ORDER_LINES_MAX,
  RECORD_KEY_MAX_LENGTH,
  TRACKING_CODE_MAX_LENGTH,
} from '../../common/limits';
import { CourierAreaState, CourierKey } from '../../db/enums';
import { FieldProblemCode } from '../../validation/field-problem';
import { itemSerialsSchema, orderPhoneField, serialsOnce } from '../orders/order';

/**
 * CRR-02, CRR-03, SEC-08 (Phase 6 Slice 6.1): a courier's credentials, only ever in a request's body; sealed as they arrive and
 * never returned. Which fields a courier needs is its adapter's to say, so they are checked there. A field left blank when
 * replacing keeps what is saved.
 */
export const connectCourierSchema = z
  .object({
    courierKey: z.enum(CourierKey),
    credentials: z.record(
      z.string().max(RECORD_KEY_MAX_LENGTH),
      z.string().trim().max(COURIER_FIELD_MAX_LENGTH),
    ),
  })
  .strict();
export type ConnectCourierInput = z.infer<typeof connectCourierSchema>;

/**
 * PUT couriers/connections/:key/store (Phase 6 Slice 6.3, read agreed 2026-11-05): the one store a shop's parcels leave from, for a
 * courier that has stores. It must be one the courier lists as active for this account.
 */
export const setPickupStoreSchema = z
  .object({ storeId: z.string().trim().min(1).max(COURIER_FIELD_MAX_LENGTH) })
  .strict();
export type SetPickupStoreInput = z.infer<typeof setPickupStoreSchema>;

/** A courier's own id for a city, zone or area: digits, as Pathao's are. */
const courierPlaceId = z.string().trim().regex(/^\d+$/).max(COURIER_PLACE_ID_MAX_LENGTH);

/**
 * GET couriers/connections/:key/store-places (the owner, 2026-11-19): the courier's own cities; with `cityId` that city's
 * zones; with `zoneId` that zone's areas the courier collects from. A new pickup store names one of each.
 */
export const storePlacesQuerySchema = z
  .object({ cityId: courierPlaceId.optional(), zoneId: courierPlaceId.optional() })
  .strict();
export type StorePlacesQuery = z.infer<typeof storePlacesQuerySchema>;

/**
 * POST couriers/connections/:key/stores (the owner, 2026-11-19): a new pickup store, made in the courier's own account, as
 * Pathao takes one. `use` makes it the store bookings leave from, once the courier has it switched on.
 */
export const addPickupStoreSchema = z
  .object({
    storeName: z.string().trim().min(PICKUP_STORE_NAME_MIN).max(PICKUP_STORE_NAME_MAX),
    contactName: z.string().trim().min(PICKUP_STORE_NAME_MIN).max(PICKUP_STORE_NAME_MAX),
    contactNumber: orderPhoneField,
    storeAddress: z.string().trim().min(PICKUP_STORE_ADDRESS_MIN).max(PICKUP_STORE_ADDRESS_MAX),
    cityId: courierPlaceId,
    zoneId: courierPlaceId,
    areaId: courierPlaceId,
    use: z.boolean().default(true),
  })
  .strict();
export type AddPickupStoreInput = z.infer<typeof addPickupStoreSchema>;

/** GET operator/courier-areas (CUS-10, Slice 6.4): a courier's areas, by how they stand, a zilla or a name. */
export const courierAreasQuerySchema = z
  .object({
    courierKey: z.enum(CourierKey),
    state: z.enum(CourierAreaState).optional(),
    zillaId: z.coerce.number().int().positive().optional(),
    q: z.string().trim().min(1).max(COURIER_FIELD_MAX_LENGTH).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(COURIER_AREA_PAGE_MAX)
      .default(COURIER_AREA_PAGE_SIZE),
  })
  .strict();
export type CourierAreasQuery = z.infer<typeof courierAreasQuerySchema>;

/** PUT operator/courier-areas/:id (CUS-10): the thana an area belongs to, or null to take it off one. */
export const assignCourierAreaSchema = z
  .object({ thanaId: z.number().int().positive().nullable() })
  .strict();
export type AssignCourierAreaInput = z.infer<typeof assignCourierAreaSchema>;

/** POST operator/courier-areas/confirm (read agreed 2026-11-06): suggested areas the operator agrees with, many at a time. */
export const confirmCourierAreasSchema = z
  .object({ ids: z.array(z.guid()).min(1).max(COURIER_AREA_PAGE_MAX) })
  .strict();
export type ConfirmCourierAreasInput = z.infer<typeof confirmCourierAreasSchema>;

/** POST operator/courier-areas/refresh (read agreed 2026-11-06): reads a courier's area list again now. */
export const refreshCourierAreasSchema = z.object({ courierKey: z.enum(CourierKey) }).strict();
export type RefreshCourierAreasInput = z.infer<typeof refreshCourierAreasSchema>;

/**
 * GET couriers/:key/areas (CUS-12): the areas staff can choose for an order, its thana's first, then a search of its zilla.
 * An order with no thana (the shop's address-only order form, ONBOARDING-FLOW-DESIGN §7.2) is searched in the zilla staff
 * chose from its written address.
 */
export const courierAreasForOrderSchema = z
  .object({
    orderId: z.guid(),
    q: z.string().trim().min(1).max(COURIER_FIELD_MAX_LENGTH).optional(),
    zillaId: z.coerce.number().int().positive().optional(),
  })
  .strict();
export type CourierAreasForOrderQuery = z.infer<typeof courierAreasForOrderSchema>;

/**
 * GET couriers/:key/places (ONBOARDING-FLOW-DESIGN §7.2, the sketch's `oe-book`): for a courier with its own cities, zones and
 * areas (Pathao), the cities; with `cityId` a city's zones; with `zoneId` a zone's areas it delivers to. Staff pick one of
 * each for an order that carries only a written address.
 */
export const courierPlacesQuerySchema = z
  .object({
    orderId: z.guid(),
    cityId: courierPlaceId.optional(),
    zoneId: courierPlaceId.optional(),
  })
  .strict();
export type CourierPlacesQuery = z.infer<typeof courierPlacesQuerySchema>;

/**
 * GET couriers/:key/last-place (ONBOARDING-FLOW-DESIGN §7.2): the area this order's customer was last booked to with this
 * courier, so the same customer's next order starts from it.
 */
export const lastCourierPlaceQuerySchema = z.object({ orderId: z.guid() }).strict();
export type LastCourierPlaceQuery = z.infer<typeof lastCourierPlaceQuerySchema>;

/** The operator's reason, for the platform audit log only; shops are told in Lytro's own words (Slice 6.6's read). */
const retireReason = z.string().trim().min(1).max(COURIER_RETIRE_REASON_MAX_LENGTH);

/**
 * POST operator/couriers/:key/retire (CRR-23, CRR-25, Slice 6.6, read agreed 2026-11-06): the one other active courier shops are told to
 * use instead, and why.
 */
export const retireCourierSchema = z
  .object({ suggestedKey: z.enum(CourierKey), reason: retireReason })
  .strict();
export type RetireCourierInput = z.infer<typeof retireCourierSchema>;

/** POST operator/couriers/:key/undo-retire and :key/remove (Slice 6.6): why. */
export const courierReasonSchema = z.object({ reason: retireReason }).strict();
export type CourierReasonInput = z.infer<typeof courierReasonSchema>;

/** GET couriers/payouts (CRR-17, Slice 6.5): the payouts a courier has made the shop, newest first, one courier's or all. */
export const courierPayoutsQuerySchema = z
  .object({
    courierKey: z.enum(CourierKey).optional(),
    page: z.coerce.number().int().min(1).default(1),
  })
  .strict();
export type CourierPayoutsQuery = z.infer<typeof courierPayoutsQuerySchema>;

/**
 * POST orders/:id/book (CRR-05, CRR-06, D6-7, read agreed 2026-11-04): what staff choose when booking. The cash on delivery is
 * not here: it is always what the order says is due. Left out, `courierKey` is the shop's default courier. Weight and area
 * count only where the courier takes them. For a courier with its own cities and zones (Pathao), `areaCode` is its area's id
 * and `cityId` and `zoneId` come with it, all three or none (ONBOARDING-FLOW-DESIGN §7.2).
 */
export const bookOrderSchema = z
  .object({
    courierKey: z.enum(CourierKey).optional(),
    note: z.string().trim().min(1).max(PARCEL_NOTE_MAX_LENGTH).optional(),
    weightKg: z.number().positive().max(1000).optional(),
    areaCode: z.string().trim().min(1).max(COURIER_FIELD_MAX_LENGTH).optional(),
    cityId: courierPlaceId.optional(),
    zoneId: courierPlaceId.optional(),
    serials: z.array(itemSerialsSchema).max(ORDER_LINES_MAX).optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    serialsOnce(value.serials, ctx, 'serials');
    const placed = value.cityId !== undefined || value.zoneId !== undefined;
    if (!placed) return;
    for (const field of ['cityId', 'zoneId', 'areaCode'] as const) {
      if (value[field] === undefined) {
        ctx.addIssue({
          code: 'custom',
          path: [field],
          message: 'Required.',
          params: { problem: FieldProblemCode.Required },
        });
      }
    }
    if (value.areaCode !== undefined && !/^\d+$/.test(value.areaCode)) {
      ctx.addIssue({
        code: 'custom',
        path: ['areaCode'],
        message: 'Not an area of this courier.',
        params: { problem: FieldProblemCode.InvalidFormat },
      });
    }
  });
export type BookOrderInput = z.infer<typeof bookOrderSchema>;

/**
 * POST orders/:id/parcel/settle (D6-11, CRR-18): staff settle a booking. `booked` and `not_booked` answer a lost answer from the
 * courier's panel; `retry` finishes a parcel the courier accepted whose stock could not be taken at the time.
 */
export const settleParcelSchema = z
  .object({
    outcome: z.enum(['booked', 'not_booked', 'retry']),
    consignmentId: z.string().trim().min(1).max(CONSIGNMENT_ID_MAX_LENGTH).optional(),
    trackingCode: z.string().trim().min(1).max(TRACKING_CODE_MAX_LENGTH).optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.outcome === 'booked' && value.consignmentId === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['consignmentId'],
        message: 'Required.',
        params: { problem: FieldProblemCode.Required },
      });
    }
  });
export type SettleParcelInput = z.infer<typeof settleParcelSchema>;

/**
 * POST orders/:id/parcel/cancel (QTA-01, read agreed 2026-11-04): only the booking is called off and the order stays, to be booked
 * again or marked shipped by hand. Where the courier has no cancel call, staff confirm they did it in its panel (CRR-28).
 */
export const cancelParcelSchema = z.object({ courierCancelled: z.boolean().optional() }).strict();
export type CancelParcelInput = z.infer<typeof cancelParcelSchema>;
