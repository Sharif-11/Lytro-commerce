import { createZodDto } from 'nestjs-zod';
import {
  accountDeletionCheckedSchema,
  accountDeletionStartedSchema,
  accountDeletionViewSchema,
  checkAccountDeletionSchema,
  confirmAccountDeletionSchema,
  confirmAccountDeletionWebSchema,
  requestAccountDeletionCodeSchema,
} from '@lytronix/validators';
import { z } from 'zod';
import { codeIssuedSchema } from '../../identity/dto/auth-response.dto';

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
