import {
  addressCheckQuerySchema,
  createShopSchema,
  forgotPasswordSchema,
  passwordSigninSchema,
  requestEmailCodeSchema,
  requestSigninCodeSchema,
  setPasswordSchema,
  verifyForgotPasswordSchema,
  oauthCallbackSchema,
  verifyEmailCodeSchema,
  verifySigninCodeSchema,
  googleIdTokenSchema,
} from '@lytronix/validators';
import { createZodDto } from 'nestjs-zod';

// DTO classes are built from the shared schemas, so each request shape is written once (ENGINEERING §4).
export class RequestSigninCodeDto extends createZodDto(requestSigninCodeSchema) {}
export class VerifySigninCodeDto extends createZodDto(verifySigninCodeSchema) {}
export class PasswordSigninDto extends createZodDto(passwordSigninSchema) {}
export class ForgotPasswordDto extends createZodDto(forgotPasswordSchema) {}
export class VerifyForgotPasswordDto extends createZodDto(verifyForgotPasswordSchema) {}
export class SetPasswordDto extends createZodDto(setPasswordSchema) {}
export class RequestEmailCodeDto extends createZodDto(requestEmailCodeSchema) {}
export class VerifyEmailCodeDto extends createZodDto(verifyEmailCodeSchema) {}
export class CreateShopDto extends createZodDto(createShopSchema) {}
export class AddressCheckQueryDto extends createZodDto(addressCheckQuerySchema) {}
export class OauthCallbackDto extends createZodDto(oauthCallbackSchema) {}
export class GoogleIdTokenDto extends createZodDto(googleIdTokenSchema) {}
