import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiBody, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import type { OauthProvider } from '@lytronix/validators';
import { SkipTenant } from '../../../common/decorators/skip-tenant';
import { ResponseMessage } from '../../../common/decorators/response-message';
import { ClientIp } from '../../../common/client-ip';
import { type HttpRequest, type HttpResponse } from '../../../common/http';
import { ZodValidationPipe } from '../../../common/pipes/validation.pipe';
import { GoogleIdTokenDto, OauthCallbackDto } from '../dto/auth.dto';
import { OauthSignedInBodyDto } from '../dto/auth-response.dto';
import { GoogleNonceDto, OauthProvidersDto, OauthUrlDto } from '../dto/identities-response.dto';
import { GoogleAppSignIn } from '../services/google-app-sign-in';
import { OauthService } from '../services/oauth.service';
import type { OauthAttached, OauthSignedIn } from '../types/oauth';

// Google and Facebook sign-in routes (AUTH-24). A provider that is switched off has no routes: it answers 404.
@ApiTags('Oauth')
@Controller('auth')
@SkipTenant()
export class OauthController {
  constructor(
    @Inject(OauthService) private readonly oauth: OauthService,
    @Inject(ClientIp) private readonly clientIp: ClientIp,
    @Inject(GoogleAppSignIn) private readonly googleApp: GoogleAppSignIn,
  ) {}

  @Get('providers')
  @ResponseMessage('OauthProvidersListed')
  @ApiOperation({
    summary: 'List the enabled OAuth providers',
    description:
      "`appGoogleClientId`: the web client ID the seller app asks Google's account sheet for, or null while the " +
      "app's Google sign-in is off.",
  })
  @ZodResponse({ type: OauthProvidersDto })
  providers(): { providers: OauthProvider[]; appGoogleClientId: string | null } {
    return {
      providers: this.oauth.enabledProviders(),
      appGoogleClientId: this.googleApp.appClientId(),
    };
  }

  // SELLER-APP-DESIGN §3.6 (O-01d): the seller app's Google sign-in, a one-time nonce and then Google's ID token. Both
  // answer 404 while it is off.
  @Post('google/nonce')
  @HttpCode(200)
  @ResponseMessage('GoogleSignInReady')
  @ApiOperation({ summary: "Get a one-time nonce for the seller app's Google sign-in" })
  @ZodResponse({ type: GoogleNonceDto })
  googleNonce(): Promise<{ nonce: string }> {
    return this.googleApp.issueNonce();
  }

  @Post('google/id-token')
  @HttpCode(200)
  @ResponseMessage('SignedIn')
  @ApiOperation({
    summary: "Sign in with the seller app's Google ID token",
    description:
      "Checks the token (Google's signature, the web client as audience, issuer, expiry, a verified email) and its " +
      'one-time nonce, then signs in as the web callback does: the same sign-in body and session cookie.',
  })
  @ApiBody({ type: GoogleIdTokenDto })
  @ZodResponse({ type: OauthSignedInBodyDto })
  async googleIdToken(
    @Body(new ZodValidationPipe(GoogleIdTokenDto.schema)) body: GoogleIdTokenDto,
    @Req() request: HttpRequest,
    @Res({ passthrough: true }) response: HttpResponse,
  ): Promise<Omit<OauthSignedIn, 'cookie'>> {
    const result = await this.googleApp.signIn(body.idToken, this.clientIp.context(request));
    response.setHeader('Set-Cookie', result.cookie);
    return {
      next: result.next,
      tenantId: result.tenantId,
      csrfToken: result.csrfToken,
      recovery: result.recovery,
    };
  }

  @Get('oauth/:provider/start')
  @ResponseMessage('OauthRedirectReady')
  @ApiOperation({ summary: 'Get the OAuth provider redirect URL' })
  @ZodResponse({ type: OauthUrlDto })
  start(@Param('provider') provider: string): Promise<{ url: string }> {
    return this.oauth.start(provider);
  }

  @Get('oauth/:provider/callback')
  @ResponseMessage('SignedIn')
  @ApiOperation({
    summary: 'Handle the OAuth provider callback',
    description:
      'Returns a sign-in body ({ next, tenantId, csrfToken, recovery }) for a normal sign-in, or an ' +
      'OauthAttached body ({ attached }) when this call instead attached a provider to an already ' +
      'signed-in account.',
  })
  @ApiQuery({ name: 'code', required: true, type: String })
  @ApiQuery({ name: 'state', required: true, type: String })
  async callback(
    @Param('provider') provider: string,
    @Query(new ZodValidationPipe(OauthCallbackDto.schema)) query: OauthCallbackDto,
    @Req() request: HttpRequest,
    @Res({ passthrough: true }) response: HttpResponse,
  ): Promise<Omit<OauthSignedIn, 'cookie'> | OauthAttached> {
    const result = await this.oauth.callback(
      provider,
      query.code,
      query.state,
      this.clientIp.context(request),
    );
    if (this.isAttached(result)) return result;
    response.setHeader('Set-Cookie', result.cookie);
    return {
      next: result.next,
      tenantId: result.tenantId,
      csrfToken: result.csrfToken,
      recovery: result.recovery,
    };
  }

  private isAttached(result: OauthSignedIn | OauthAttached): result is OauthAttached {
    return 'attached' in result;
  }
}
