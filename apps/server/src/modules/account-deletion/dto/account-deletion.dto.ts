import { createZodDto } from 'nestjs-zod';
import {
  checkAccountDeletionSchema,
  confirmAccountDeletionSchema,
  confirmAccountDeletionWebSchema,
  requestAccountDeletionCodeSchema,
} from '@lytronix/validators';
import { z } from 'zod';
import { codeIssuedSchema } from '../../identity/dto/auth-response.dto';

// PLAY-RELEASE-PLAN §1: the answers' shapes (what clients send is in @lytronix/validators).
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

/** The deletion as it now stands: started (an owner's, with its date) or done at once. */
export const accountDeletionStartedSchema = z.object({
  role: accountDeletionRoleSchema,
  deletesAt: z.string().nullable(),
});
export type AccountDeletionStarted = z.infer<typeof accountDeletionStartedSchema>;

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

export class AccountDeletionViewDto extends createZodDto(accountDeletionViewSchema) {}
export class ConfirmAccountDeletionDto extends createZodDto(confirmAccountDeletionSchema) {}
export class AccountDeletionStartedDto extends createZodDto(accountDeletionStartedSchema) {}
export class AccountDeletionCodeSentDto extends createZodDto(
  codeIssuedSchema.extend({ to: z.string() }),
) {}
export class RequestAccountDeletionCodeDto extends createZodDto(requestAccountDeletionCodeSchema) {}
export class CheckAccountDeletionDto extends createZodDto(checkAccountDeletionSchema) {}
export class AccountDeletionCheckedDto extends createZodDto(accountDeletionCheckedSchema) {}
export class ConfirmAccountDeletionWebDto extends createZodDto(confirmAccountDeletionWebSchema) {}
