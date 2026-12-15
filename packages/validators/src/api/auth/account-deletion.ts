import { z } from 'zod';
import { codeField, phoneField } from '../identity/phone-signup/phone-signup-common';
import { turnstileTokenField } from './auth-code';

// PLAY-RELEASE-PLAN §1 (the owner, 2026-12-14/15): deleting an account, in the app (DL-01 to DL-11) and on
// lytro.app/delete-account. An owner's shops go offline at once and everything goes after seven days unless they cancel;
// a staff login, or an account that owns no shop, goes at once.

/** Who is deleting: a shop's owner, a staff login made by a shop, or an account that owns no shop. */
export const accountDeletionRoleSchema = z.enum(['owner', 'staff', 'none']);
export type AccountDeletionRole = z.infer<typeof accountDeletionRoleSchema>;

const deletedShopSchema = z.object({ name: z.string(), slug: z.string() });

// GET me/deletion -- what deleting would take, and the open deletion if there is one.
export const accountDeletionViewSchema = z.object({
  role: accountDeletionRoleSchema,
  /** When the open deletion deletes everything (ISO), or null with none open. */
  deletesAt: z.string().nullable(),
  shops: z.array(deletedShopSchema),
  staffCount: z.number().int(),
  /** Where the code goes, masked (017•••••842), or null when the account has nowhere to send one. */
  to: z.string().nullable(),
});
export type AccountDeletionView = z.infer<typeof accountDeletionViewSchema>;

// POST me/deletion -- the code that confirms it.
export const confirmAccountDeletionSchema = z.object({ code: codeField });
export type ConfirmAccountDeletionInput = z.infer<typeof confirmAccountDeletionSchema>;

/** The deletion as it now stands: started (an owner's, with its date) or done at once. */
export const accountDeletionStartedSchema = z.object({
  role: accountDeletionRoleSchema,
  deletesAt: z.string().nullable(),
});
export type AccountDeletionStarted = z.infer<typeof accountDeletionStartedSchema>;

// POST account-deletion/code -- lytro.app/delete-account's first step. The same answer for every number.
export const requestAccountDeletionCodeSchema = z.object({
  phone: phoneField,
  turnstileToken: turnstileTokenField,
});
export type RequestAccountDeletionCodeInput = z.infer<typeof requestAccountDeletionCodeSchema>;

// POST account-deletion/check -- the code, and what would go.
export const checkAccountDeletionSchema = z.object({ phone: phoneField, code: codeField });
export type CheckAccountDeletionInput = z.infer<typeof checkAccountDeletionSchema>;

export const accountDeletionCheckedSchema = z.object({
  role: accountDeletionRoleSchema,
  shops: z.array(deletedShopSchema),
  staffCount: z.number().int(),
  /** A staff login's shop, for its own step. */
  shopName: z.string().nullable(),
  /** Carried by the confirm step, good for fifteen minutes. */
  ticket: z.string(),
});
export type AccountDeletionChecked = z.infer<typeof accountDeletionCheckedSchema>;

// POST account-deletion/confirm.
export const confirmAccountDeletionWebSchema = z.object({ ticket: z.string().min(1).max(300) });
export type ConfirmAccountDeletionWebInput = z.infer<typeof confirmAccountDeletionWebSchema>;
