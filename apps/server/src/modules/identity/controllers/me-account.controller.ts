import { Body, Controller, HttpCode, Inject, Post, Put, Req, UseGuards } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import { ApiError } from '../../../common/api-error';
import { ClientIp } from '../../../common/client-ip';
import { Dashboard } from '../../../common/decorators/dashboard';
import { ResponseMessage } from '../../../common/decorators/response-message';
import { SetupRefused } from '../../../common/decorators/setup-refused';
import { ZodValidationPipe } from '../../../common/pipes/validation.pipe';
import { GoogleIdTokenDto } from '../dto/auth.dto';
import { GoogleNonceDto, OauthAttachedDto } from '../dto/identities-response.dto';
import { MeNameDto } from '../dto/identity.dto';
import { MeNameResponseDto, SignedOutEverywhereDto } from '../dto/me-response.dto';
import { DashboardGuard, type DashboardRequest } from '../guards/dashboard.guard';
import { OwnAccountGuard } from '../guards/own-account.guard';
import { SessionGuard } from '../guards/session.guard';
import { MeAccount, type AccountAsker } from '../services/me-account';
import type { OauthAttached } from '../types/oauth';

/**
 * SELLER-APP-DESIGN F-36 and O-26 (the seller app's polish, the owner 2026-12-10): the person's own account from the
 * app's Account page -- "সব ডিভাইস থেকে লগআউট", their name, and Google's কানেক্ট with Android's Credential Manager
 * (Google refuses its sign-in inside a web view). The person's own sign-in only: a staff sign-in is refused (TEN-31),
 * and so is a Lytro setup session (CS-5).
 */
@ApiTags('Me')
@Controller('me')
@SetupRefused()
@UseGuards(SessionGuard, OwnAccountGuard, DashboardGuard)
export class MeAccountController {
  constructor(
    @Inject(MeAccount) private readonly account: MeAccount,
    @Inject(ClientIp) private readonly clientIp: ClientIp,
  ) {}

  @Post('signout-everywhere')
  @HttpCode(200)
  @Dashboard({ lapsed: true, suspendedOwner: true, withoutShop: true, readOnlyWrite: true })
  @ResponseMessage('SignedOutEverywhere')
  @ApiOperation({
    summary: 'Sign the account out of every other session; this one stays signed in',
    description:
      "Every other live session of the signed-in account ends, and the phones they held hear nothing more. `ended`: how many. Written to the shop's activity log.",
  })
  @ZodResponse({ type: SignedOutEverywhereDto })
  signOutEverywhere(@Req() request: DashboardRequest): Promise<{ ended: number }> {
    return this.account.signOutEverywhere(this.askerOf(request));
  }

  @Put('name')
  @Dashboard({ lapsed: true, readOnlyWrite: true })
  @ResponseMessage('NameSaved')
  @ApiOperation({
    summary: "Change the signed-in person's own name in the shop the call names",
    description:
      "Kept on the person's own row in that shop, the owner's row for an owner's session (the name the Menu's card and the header's initial show).",
  })
  @ApiBody({ type: MeNameDto })
  @ZodResponse({ type: MeNameResponseDto })
  rename(
    @Req() request: DashboardRequest,
    @Body(new ZodValidationPipe(MeNameDto.schema)) body: MeNameDto,
  ): Promise<{ name: string }> {
    return this.account.rename(this.askerOf(request), body.name);
  }

  @Post('identities/google/nonce')
  @HttpCode(200)
  @Dashboard({ lapsed: true, withoutShop: true })
  @ResponseMessage('GoogleSignInReady')
  @ApiOperation({
    summary: "Get a one-time nonce for adding Google to the account with the seller app's ID token",
    description: "404 while the app's Google sign-in is off.",
  })
  @ZodResponse({ type: GoogleNonceDto })
  googleNonce(@Req() request: DashboardRequest): Promise<{ nonce: string }> {
    return this.account.googleNonce(this.askerOf(request));
  }

  @Post('identities/google/id-token')
  @HttpCode(200)
  @Dashboard({ lapsed: true, withoutShop: true })
  @ResponseMessage('IdentityAdded')
  @ApiOperation({
    summary: "Add Google to the account with the seller app's ID token",
    description:
      "The token is checked as the app's Google sign-in checks it, with a nonce issued to this account. A Google account someone else holds is refused with `conflict` (AUTH-26). 404 while the app's Google sign-in is off.",
  })
  @ApiBody({ type: GoogleIdTokenDto })
  @ZodResponse({ type: OauthAttachedDto })
  linkGoogle(
    @Req() request: DashboardRequest,
    @Body(new ZodValidationPipe(GoogleIdTokenDto.schema)) body: GoogleIdTokenDto,
  ): Promise<OauthAttached> {
    return this.account.linkGoogle(this.askerOf(request), body.idToken);
  }

  /** The session as signed in, the shop the call names and the person's row there (the guards have run). */
  private askerOf(request: DashboardRequest): AccountAsker {
    const signedIn = request.signedIn ?? request.session;
    if (!signedIn) throw new ApiError('unauthenticated', 'SignInToContinue', {});
    return {
      signedIn,
      tenant: request.tenant ?? null,
      userId: request.session?.userId ?? null,
      ip: this.clientIp.resolve(request),
    };
  }
}
