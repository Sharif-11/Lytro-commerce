import { z } from 'zod';

/**
 * OVER-QUOTA-ORDERS-DESIGN OQ-P1, OQ-S4, decision 22: the seller's yes on a limit's sheet -- the credits it showed them.
 * The server works the charge out again and refuses it when it comes to more than they saw (as a plan's amount, BIL-09),
 * so a figure never grows between the sheet and the charge.
 */
export const overLimitAcceptSchema = z.object({
  credits: z.number().int().nonnegative().max(100_000_000),
});
export type OverLimitAccept = z.infer<typeof overLimitAcceptSchema>;

/** A request that may carry the seller's yes on a limit's sheet (a product, a photo, a staff member). */
export const overLimitField = overLimitAcceptSchema.optional();

/** POST orders/unlock-all (OQ-12): every order locked past the quota, opened for the credits the seller saw. */
export const unlockAllOrdersSchema = z.object({
  credits: z.number().int().nonnegative().max(100_000_000),
});
export type UnlockAllOrdersInput = z.infer<typeof unlockAllOrdersSchema>;

/**
 * PUT over-quota/settings (OQ-8, OQ-S4): the two switches, both off unless the seller turns them on -- an order past the
 * quota unlocked with credits as it arrives, and an upload past the storage paid for without the sheet.
 */
export const overQuotaSettingsSchema = z
  .object({
    autoUnlock: z.boolean().optional(),
    autoPayStorage: z.boolean().optional(),
  })
  .strict();
export type OverQuotaSettingsInput = z.infer<typeof overQuotaSettingsSchema>;

/** GET media/biggest (OQ-D9): how many of the shop's files, biggest first. */
export const biggestFilesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type BiggestFilesQuery = z.infer<typeof biggestFilesQuerySchema>;
