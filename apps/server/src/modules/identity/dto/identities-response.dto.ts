import { z } from 'zod';
import { createZodDto } from 'nestjs-zod';
import { IdentityKind, OauthProvider } from '@lytronix/validators';

export const identitiesListSchema = z.object({
  identities: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(IdentityKind),
      value: z.string(),
    }),
  ),
});
export class IdentitiesListDto extends createZodDto(identitiesListSchema) {}

export const oauthAttachedSchema = z.object({ attached: z.enum(IdentityKind) });
export class OauthAttachedDto extends createZodDto(oauthAttachedSchema) {}

export const oauthUrlSchema = z.object({ url: z.string() });
export class OauthUrlDto extends createZodDto(oauthUrlSchema) {}

// AUTH-24's providers, and the web client ID the seller app asks Google for once its Google sign-in is on
// (SELLER-APP-DESIGN §3.6; null: off, and the app hides its Google row).
export const oauthProvidersSchema = z.object({
  providers: z.array(z.enum(OauthProvider)),
  appGoogleClientId: z.string().nullable(),
});
export class OauthProvidersDto extends createZodDto(oauthProvidersSchema) {}

// The seller app's one-time value for Google's account sheet, which Google puts in the ID token.
export const googleNonceSchema = z.object({ nonce: z.string() });
export class GoogleNonceDto extends createZodDto(googleNonceSchema) {}
