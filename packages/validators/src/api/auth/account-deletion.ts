import { z } from 'zod';
import { codeField, phoneField } from '../identity/phone-signup/phone-signup-common';
import { turnstileTokenField } from './auth-code';

// PLAY-RELEASE-PLAN §1 (the owner, 2026-12-14/15): deleting an account, in the app (DL-01 to DL-11) and on
// lytro.app/delete-account. An owner's shops go offline at once and everything goes after seven days unless they cancel;
// a staff login, or an account that owns no shop, goes at once.

// POST me/deletion -- the code that confirms it.
export const confirmAccountDeletionSchema = z.object({ code: codeField });
export type ConfirmAccountDeletionInput = z.infer<typeof confirmAccountDeletionSchema>;

// POST account-deletion/code -- lytro.app/delete-account's first step. The same answer for every number.
export const requestAccountDeletionCodeSchema = z.object({
  phone: phoneField,
  turnstileToken: turnstileTokenField,
});
export type RequestAccountDeletionCodeInput = z.infer<typeof requestAccountDeletionCodeSchema>;

// POST account-deletion/check -- the code, and what would go.
export const checkAccountDeletionSchema = z.object({ phone: phoneField, code: codeField });
export type CheckAccountDeletionInput = z.infer<typeof checkAccountDeletionSchema>;

// POST account-deletion/confirm.
export const confirmAccountDeletionWebSchema = z.object({ ticket: z.string().min(1).max(300) });
export type ConfirmAccountDeletionWebInput = z.infer<typeof confirmAccountDeletionWebSchema>;
