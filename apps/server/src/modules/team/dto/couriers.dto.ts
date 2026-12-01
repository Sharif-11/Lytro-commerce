import { z } from 'zod';
import { createZodDto } from 'nestjs-zod';
import {
  addPickupStoreSchema,
  bookOrderSchema,
  cancelParcelSchema,
  connectCourierSchema,
  CourierCallAction,
  CourierConnectionState,
  CourierKey,
  CourierMessagesState,
  setPickupStoreSchema,
  settleParcelSchema,
  storePlacesQuerySchema,
  assignCourierAreaSchema,
  confirmCourierAreasSchema,
  courierAreasForOrderSchema,
  courierAreasQuerySchema,
  courierPlacesQuerySchema,
  lastCourierPlaceQuerySchema,
  CourierAreaMatch,
  RetireState,
  CourierBlockReason,
  courierPayoutsQuerySchema,
  courierReasonSchema,
  retireCourierSchema,
  ParcelReading,
  refreshCourierAreasSchema,
  coercedDateField,
} from '@lytronix/validators';

export class ConnectCourierDto extends createZodDto(connectCourierSchema) {}
export class SetPickupStoreDto extends createZodDto(setPickupStoreSchema) {}
export class AddPickupStoreDto extends createZodDto(addPickupStoreSchema) {}
export class StorePlacesQueryDto extends createZodDto(storePlacesQuerySchema) {}
export class CourierAreasQueryDto extends createZodDto(courierAreasQuerySchema) {}
export class AssignCourierAreaDto extends createZodDto(assignCourierAreaSchema) {}
export class ConfirmCourierAreasDto extends createZodDto(confirmCourierAreasSchema) {}
export class RefreshCourierAreasDto extends createZodDto(refreshCourierAreasSchema) {}
export class CourierAreasForOrderDto extends createZodDto(courierAreasForOrderSchema) {}
export class CourierPlacesQueryDto extends createZodDto(courierPlacesQuerySchema) {}
export class LastCourierPlaceQueryDto extends createZodDto(lastCourierPlaceQuerySchema) {}
export class CourierPayoutsQueryDto extends createZodDto(courierPayoutsQuerySchema) {}
export class RetireCourierDto extends createZodDto(retireCourierSchema) {}
export class CourierReasonDto extends createZodDto(courierReasonSchema) {}

// CRR-23 (Slice 6.6): a courier as the operator sees it, and how many shops lean on it.
const operatorCourierSchema = z.object({
  key: z.enum(CourierKey),
  name: z.string(),
  state: z.enum(RetireState),
  suggestedKey: z.enum(CourierKey).nullable(),
  retiringSince: coercedDateField().nullable(),
  removedAt: coercedDateField().nullable(),
  shops: z.number(),
  defaultFor: z.number(),
  onTheirWay: z.number(),
});
export class OperatorCourierListDto extends createZodDto(
  z.object({ couriers: z.array(operatorCourierSchema) }),
) {}
export class CourierRetiredDto extends createZodDto(
  z.object({ courier: operatorCourierSchema, told: z.number(), defaultsMoved: z.number() }),
) {}
export class CourierRetireUndoneDto extends createZodDto(
  z.object({ courier: operatorCourierSchema, told: z.number() }),
) {}
export class CourierRemovedDto extends createZodDto(
  z.object({ courier: operatorCourierSchema, disconnected: z.number() }),
) {}
// CRR-24 (Slice 6.6): the orders holding a courier back from removal.
export class CourierBlockingDto extends createZodDto(
  z.object({
    courierKey: z.enum(CourierKey),
    total: z.number(),
    orders: z.array(
      z.object({
        tenantId: z.string(),
        shopName: z.string(),
        slug: z.string(),
        orderId: z.string(),
        orderNumber: z.string().nullable(),
        reason: z.enum(CourierBlockReason),
        // Slice 6.7: the courier's last status on its way; when it finished, for one awaiting its payout.
        courierStatus: z.string().nullable(),
        finishedAt: coercedDateField().nullable(),
        waitsUntil: coercedDateField().nullable(),
      }),
    ),
  }),
) {}

// CUS-10 (Slice 6.4): one of a courier's areas, for the operator.
const courierAreaSchema = z.object({
  id: z.string(),
  courierKey: z.enum(CourierKey),
  areaCode: z.string(),
  name: z.string(),
  districtName: z.string(),
  postCode: z.string().nullable(),
  zillaId: z.number().nullable(),
  thanaId: z.number().nullable(),
  suggestedThanaId: z.number().nullable(),
  match: z.enum(CourierAreaMatch),
  retiredAt: coercedDateField().nullable(),
});
export class CourierAreaDto extends createZodDto(courierAreaSchema) {}
export class CourierAreaPageDto extends createZodDto(
  z.object({
    areas: z.array(courierAreaSchema),
    page: z.number(),
    limit: z.number(),
    total: z.number(),
    pages: z.number(),
    // Slice 6.7: the chips' counts, when the list was last read, and whether Lytro's token is set.
    counts: z.object({
      all: z.number(),
      suggested: z.number(),
      unassigned: z.number(),
      assigned: z.number(),
      retired: z.number(),
    }),
    lastReadAt: coercedDateField().nullable(),
    tokenSet: z.boolean(),
  }),
) {}
export class CourierAreasConfirmedDto extends createZodDto(z.object({ confirmed: z.number() })) {}
export class CourierAreasRefreshedDto extends createZodDto(
  z.object({
    listed: z.number(),
    added: z.number(),
    renamed: z.number(),
    retired: z.number(),
    back: z.number(),
  }),
) {}
// CUS-12: what staff can choose for an order, the thana's areas first.
const areaChoiceSchema = z.object({
  areaCode: z.string(),
  name: z.string(),
  suggested: z.boolean(),
});
export class CourierAreaChoicesDto extends createZodDto(
  z.object({ thana: z.array(areaChoiceSchema), zilla: z.array(areaChoiceSchema) }),
) {}
export class BookOrderDto extends createZodDto(bookOrderSchema) {}
export class SettleParcelDto extends createZodDto(settleParcelSchema) {}
export class CancelParcelDto extends createZodDto(cancelParcelSchema) {}

// CRR-01.
export class CourierAdapterListDto extends createZodDto(
  z.object({
    adapters: z.array(
      z.object({
        key: z.enum(CourierKey),
        name: z.string(),
        credentialFields: z.array(z.string()),
        needsArea: z.boolean(),
        needsThana: z.boolean(),
        hasStores: z.boolean(),
        addsStores: z.boolean(),
        hasPlaces: z.boolean(),
        takesWeight: z.boolean(),
        canCancel: z.boolean(),
        retiring: z.boolean(),
      }),
    ),
  }),
) {}

// CRR-03: whether it has credentials, never what they are.
const courierConnectionSchema = z.object({
  courierKey: z.enum(CourierKey),
  name: z.string(),
  isDefault: z.boolean(),
  hasCredentials: z.boolean(),
  state: z.enum(CourierConnectionState),
  connectedAt: coercedDateField(),
  messages: z.enum(CourierMessagesState),
  lastMessageAt: coercedDateField().nullable(),
  // CRR-15 (Slice 6.7): the night check found news no message brought.
  messagesMissedAt: coercedDateField().nullable(),
  pickupStore: z.object({ id: z.string(), name: z.string() }).nullable(),
  // CRR-23, CRR-25 (Slice 6.6): being retired, and the courier the operator suggests instead.
  retiring: z.boolean(),
  suggestedKey: z.enum(CourierKey).nullable(),
  // Slice 6.7: when the shop was told its courier is back (c36-back, shown 7 days), and whether a lost answer can be asked again.
  backSince: coercedDateField().nullable(),
  asksByOrderNumber: z.boolean(),
});
export class CourierConnectionDto extends createZodDto(courierConnectionSchema) {}
// CRR-02, CRR-03: what a seller pastes into the courier's panel; Lytro's own, not the courier's credentials.
const messageAddressSchema = z.object({ address: z.string(), token: z.string() });
export class MessageAddressDto extends createZodDto(messageAddressSchema) {}
export class CourierConnectedDto extends createZodDto(
  courierConnectionSchema.extend({ message: messageAddressSchema }),
) {}
export class CourierConnectionListDto extends createZodDto(
  z.object({ connections: z.array(courierConnectionSchema) }),
) {}

// Slice 6.3, read agreed 2026-11-05: the stores a courier lists for this account, and which is chosen.
export class CourierStoreListDto extends createZodDto(
  z.object({
    stores: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        address: z.string().nullable(),
        active: z.boolean(),
      }),
    ),
    chosenId: z.string().nullable(),
  }),
) {}

// The owner, 2026-11-19: the stores after one was added, which of them is chosen, and the one just made.
export class CourierStoreAddedDto extends createZodDto(
  z.object({
    stores: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        address: z.string().nullable(),
        active: z.boolean(),
      }),
    ),
    chosenId: z.string().nullable(),
    addedId: z.string().nullable(),
  }),
) {}

// The owner, 2026-11-19: the courier's cities, a city's zones, or a zone's areas, for a new pickup store; and
// (ONBOARDING-FLOW-DESIGN §7.2) the ones it delivers to, for an order carrying only a written address.
export class CourierStorePlacesDto extends createZodDto(
  z.object({ places: z.array(z.object({ id: z.string(), name: z.string() })) }),
) {}

// ONBOARDING-FLOW-DESIGN §7.2: where the courier last took this customer's parcel, or null.
export class LastCourierPlaceDto extends createZodDto(
  z.object({
    place: z
      .object({
        areaCode: z.string(),
        name: z.string().nullable(),
        zillaId: z.number().nullable(),
        cityId: z.string().nullable(),
        zoneId: z.string().nullable(),
      })
      .nullable(),
  }),
) {}

// SEC-11: a shop's log of its courier credentials' uses, for the operator.
export class CourierCredentialUsePageDto extends createZodDto(
  z.object({
    uses: z.array(
      z.object({
        courierKey: z.enum(CourierKey),
        action: z.enum(CourierCallAction),
        connectionId: z.string().nullable(),
        orderId: z.string().nullable(),
        orderNumber: z.string().nullable(),
        succeeded: z.boolean(),
        at: coercedDateField(),
      }),
    ),
    page: z.number(),
    limit: z.number(),
    total: z.number(),
    pages: z.number(),
  }),
) {}

// CRR-17 (Slice 6.5): a payout a courier made the shop, its figures as the courier gave them.
const courierPayoutSchema = z.object({
  id: z.string(),
  courierKey: z.enum(CourierKey),
  payoutId: z.string(),
  amount: z.string(),
  charges: z.string().nullable(),
  total: z.string().nullable(),
  method: z.string().nullable(),
  paidAt: coercedDateField(),
  madeAt: coercedDateField().nullable(),
  parcels: z.number(),
  ours: z.number(),
});

export class CourierPayoutListDto extends createZodDto(
  z.object({
    payouts: z.array(courierPayoutSchema),
    page: z.number(),
    limit: z.number(),
    total: z.number(),
    pages: z.number(),
  }),
) {}

// CRR-17 (Slice 6.5): one payout and the shop's orders it settled; no courier gives an amount for one parcel.
export class CourierPayoutDto extends createZodDto(
  courierPayoutSchema.extend({
    orders: z.array(
      z.object({
        orderId: z.string(),
        orderNumber: z.string().nullable(),
        cod: z.string(),
        cashCollected: z.string().nullable(),
        deliveryCharge: z.string().nullable(),
        reading: z.enum(ParcelReading).nullable(),
      }),
    ),
  }),
) {}
