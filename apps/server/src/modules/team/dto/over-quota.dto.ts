import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import {
  coercedDateField,
  overQuotaSettingsSchema,
  unlockAllOrdersSchema,
} from '@lytronix/validators';

export class UnlockAllOrdersDto extends createZodDto(unlockAllOrdersSchema) {}
export class OverQuotaSettingsDto extends createZodDto(overQuotaSettingsSchema) {}

/** OQ-12: every order locked past the quota opened together: how many, and the credits (taka) it took. */
export class UnlockedOrdersDto extends createZodDto(
  z.object({ unlocked: z.number().int(), charged: z.string() }),
) {}

/**
 * OVER-QUOTA-ORDERS-DESIGN OQ-8, OQ-12, OQ-14, OQ-S4: what Home's card, the order list's line, Usage and every limit's
 * sheet read -- the quota and how many wait locked, the four rates and the credits (taka; a screen shows credits), the
 * two switches, and whether this person may spend the shop's credits (OQ-15).
 */
export const overQuotaSchema = z.object({
  orders: z.object({
    quota: z.number().int().nullable(),
    received: z.number().int(),
    locked: z.number().int(),
    trial: z.boolean(),
    cycleEnd: coercedDateField().nullable(),
  }),
  rates: z.object({
    unlock: z.string(),
    product: z.string(),
    mb: z.string(),
    seat: z.string(),
  }),
  credits: z.string(),
  autoUnlock: z.boolean(),
  autoPayStorage: z.boolean(),
  canPay: z.boolean(),
});
export class OverQuotaDto extends createZodDto(overQuotaSchema) {}
export type OverQuotaView = z.infer<typeof overQuotaSchema>;
