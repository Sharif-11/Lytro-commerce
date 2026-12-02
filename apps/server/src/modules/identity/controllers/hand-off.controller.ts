import { Body, Controller, HttpCode, Inject, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import type { HandOffLink } from '@lytronix/validators';
import { ApiError } from '../../../common/api-error';
import { Dashboard } from '../../../common/decorators/dashboard';
import { ResponseMessage } from '../../../common/decorators/response-message';
import { SetupRefused } from '../../../common/decorators/setup-refused';
import { ZodValidationPipe } from '../../../common/pipes/validation.pipe';
import { HandOffLinkDto, HandOffRequestDto } from '../dto/hand-off.dto';
import { DashboardGuard, type DashboardRequest } from '../guards/dashboard.guard';
import { SessionGuard } from '../guards/session.guard';
import { SignInHandOff } from '../services/sign-in-hand-off';

// ONBOARDING-FLOW-DESIGN §7.7 (the owner, 2026-12-02): the link Chrome-এ খুলুন opens, for the signed-in person in the
// shop the request names -- an owner or a staff member alike, as each of them may install the app. Never in a Lytro
// setup session: that browser is the operator's, not the seller's.
@ApiTags('Auth')
@Controller('hand-off')
@Dashboard({})
@UseGuards(SessionGuard, DashboardGuard)
export class HandOffController {
  constructor(@Inject(SignInHandOff) private readonly handOff: SignInHandOff) {}

  @SetupRefused()
  @Post()
  @HttpCode(200)
  @ResponseMessage('HandOffLinkMade')
  @ApiOperation({
    summary:
      'A one-time, two-minute link that signs Chrome in as this person, in this shop, from an in-app browser',
  })
  @ApiBody({ type: HandOffRequestDto })
  @ZodResponse({ type: HandOffLinkDto })
  issue(
    @Body(new ZodValidationPipe(HandOffRequestDto.schema)) body: HandOffRequestDto,
    @Req() request: DashboardRequest,
  ): Promise<HandOffLink> {
    const { signedIn, session, tenant } = request;
    if (!signedIn || !session) throw new ApiError('unauthenticated', 'SignInToContinue', {});
    if (!tenant) throw new ApiError('forbidden', 'CreateShopToContinue', { next: 'create-shop' });
    return this.handOff.issue(
      { signedIn, tenantId: tenant.id, slug: tenant.slug, userId: session.userId },
      body.to,
    );
  }
}
