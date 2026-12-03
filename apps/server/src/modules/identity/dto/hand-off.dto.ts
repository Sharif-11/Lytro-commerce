import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import {
  handOffLinkSchema,
  handOffRedeemSchema,
  handOffRequestSchema,
  handOffTargetSchema,
} from '@lytronix/validators';
import { signedInBodySchema } from './auth-response.dto';

// ONBOARDING-FLOW-DESIGN §7.7: the signed-in hand-off's request, link, trade and its answer.
export class HandOffRequestDto extends createZodDto(handOffRequestSchema) {}
export class HandOffLinkDto extends createZodDto(handOffLinkSchema) {}
export class HandOffRedeemDto extends createZodDto(handOffRedeemSchema) {}

// The trade's answer: a sign-in's, with the shop and the place Chrome lands; the cookie goes out as Set-Cookie.
export const handedOffBodySchema = signedInBodySchema.extend({
  slug: z.string(),
  to: handOffTargetSchema,
});
export class HandedOffBodyDto extends createZodDto(handedOffBodySchema) {}
