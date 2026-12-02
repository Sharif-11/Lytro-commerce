import { z } from 'zod';
import { NAME_MAX_LENGTH, SLUG_MAX_LENGTH } from '../../common/limits';
import { phoneField } from '../identity/phone-signup/phone-signup-common';

// OPERATOR-CREATED-SHOPS-PLAN (the owner, 2026-11-30): a real shop Lytro makes for a seller from the console, set up in
// setup mode and handed over when the seller agrees (CS-1 to CS-12).

/** CS-3: how long the one-time link "শপ সাজান" makes stays good, burned on first use. */
export const SETUP_LINK_SECONDS = 60;

/** CS-3, §5 (the owner, 2026-11-30: "all suggestion are ok"): how long one setup session lasts before "শপ সাজান" again. */
export const SETUP_SESSION_HOURS = 8;

/** CS-6 (small-fixes batch 4): why a Lytro setup session a browser still holds has ended, as a 401 says it. */
export const SETUP_SESSION_ENDINGS = ['expired', 'seller_signed_in'] as const;
export type SetupSessionEnding = (typeof SETUP_SESSION_ENDINGS)[number];

/** CS-2: the plan's lengths the create form offers, in days; the period starts at the seller's first sign-in (CS-12). */
export const CREATED_SHOP_PLAN_DAYS = [30, 60] as const;

/** CS-2: the longest plan a created shop may start with. */
export const CREATED_SHOP_PLAN_DAYS_MAX = 366;

// POST /operator/created-shops (CS-1, CS-2, CS-9, CS-10): the form. No password is made now; the two safeguards are on
// unless the operator turns one off.
export const createdShopCreateSchema = z.object({
  shopName: z.string().trim().min(1).max(NAME_MAX_LENGTH),
  address: z.string().trim().min(1).max(SLUG_MAX_LENGTH),
  businessType: z.string().trim().min(1).max(40),
  phone: phoneField,
  planId: z.guid(),
  planDays: z.number().int().min(1).max(CREATED_SHOP_PLAN_DAYS_MAX),
  ordersPaused: z.boolean(),
  hiddenFromSearch: z.boolean(),
});
export type CreatedShopCreateInput = z.infer<typeof createdShopCreateSchema>;

// POST /setup/enter (CS-3): the one-time link's code, spent to open a setup session in the dashboard.
export const setupEnterSchema = z.object({ code: z.string().trim().min(20).max(100) });
export type SetupEnterInput = z.infer<typeof setupEnterSchema>;
