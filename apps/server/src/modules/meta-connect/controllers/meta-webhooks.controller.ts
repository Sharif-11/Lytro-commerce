import { randomBytes } from 'node:crypto';
import { Body, Controller, HttpCode, Inject, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import { ApiError } from '../../../common/api-error';
import { PublicApiRoute } from '../../../common/decorators/public-api';
import { ResponseMessage } from '../../../common/decorators/response-message';
import { SkipTenant } from '../../../common/decorators/skip-tenant';
import { OkDto } from '../../../common/dto/ok.dto';
import { MetaDataDeletionDto } from '../dto/meta-connect.dto';
import { MetaConnectService } from '../services/meta-connect.service';
import { MetaConnectSettings } from '../services/meta-connect-settings';
import { SignedRequest } from '../services/signed-request';

// The status page Meta shows the person, on the website.
const STATUS_PAGE = 'https://lytro.app/facebook-data-deletion';
// A signed request is short; anything longer isn't Meta's.
const SIGNED_REQUEST_MAX = 4096;

// FACEBOOK-CONNECT-PLAN FC-15: Meta's own callbacks, signed with the app secret. Data deletion ends every connection the
// person made and deletes Lytro's keys; imported products are the shop's own and stay. Deauthorize (Lytro removed in
// Facebook) ends them the same way.
@ApiTags('Facebook connect')
@Controller('public/meta')
@PublicApiRoute()
@SkipTenant()
export class MetaWebhooksController {
  private readonly signed = new SignedRequest();

  constructor(
    @Inject(MetaConnectService) private readonly connect: MetaConnectService,
    @Inject(MetaConnectSettings) private readonly settings: MetaConnectSettings,
  ) {}

  @Post('data-deletion')
  @HttpCode(200)
  @ResponseMessage('MetaDataDeletionReceived')
  @ApiOperation({
    summary:
      "Meta's data-deletion request: the person's Facebook connections end and Lytro's keys are deleted (FC-15)",
  })
  @ZodResponse({ type: MetaDataDeletionDto })
  async dataDeletion(
    @Body() body: { signed_request?: unknown },
  ): Promise<{ url: string; confirmation_code: string }> {
    const person = this.read(body);
    await this.connect.endForFacebookUser(person.userId, 'data_deletion');
    const code = randomBytes(8).toString('hex');
    return { url: `${STATUS_PAGE}?code=${code}`, confirmation_code: code };
  }

  @Post('deauthorize')
  @HttpCode(200)
  @ResponseMessage('MetaDisconnected')
  @ApiOperation({
    summary: "Lytro removed in the person's Facebook: their connections end (FC-10)",
  })
  @ZodResponse({ type: OkDto })
  async deauthorize(@Body() body: { signed_request?: unknown }): Promise<{ ok: true }> {
    const person = this.read(body);
    await this.connect.endForFacebookUser(person.userId, 'removed_in_facebook');
    return { ok: true };
  }

  private read(body: { signed_request?: unknown }): { userId: string } {
    const secret = this.settings.secret();
    const signed = typeof body.signed_request === 'string' ? body.signed_request : '';
    const person =
      secret && signed.length <= SIGNED_REQUEST_MAX ? this.signed.read(signed, secret) : null;
    if (!person) throw new ApiError('validation_error', 'MetaSignedRequestInvalid', {});
    return person;
  }
}
