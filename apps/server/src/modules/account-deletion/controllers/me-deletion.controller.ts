import { Body, Controller, Get, HttpCode, Inject, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import type { AccountDeletionStarted, AccountDeletionView } from '../dto/account-deletion.dto';
import { ApiError } from '../../../common/api-error';
import { ClientIp } from '../../../common/client-ip';
import { Dashboard } from '../../../common/decorators/dashboard';
import { ResponseMessage } from '../../../common/decorators/response-message';
import { SetupRefused } from '../../../common/decorators/setup-refused';
import { OkDto } from '../../../common/dto/ok.dto';
import { ZodValidationPipe } from '../../../common/pipes/validation.pipe';
import { DashboardGuard, type DashboardRequest } from '../../identity/guards/dashboard.guard';
import { SessionGuard } from '../../identity/guards/session.guard';
import { isStaffSignIn } from '../../identity/services/staff-sign-in';
import type { CodeIssued } from '../../identity/types/code-issued';
import {
  AccountDeletionCodeSentDto,
  AccountDeletionStartedDto,
  AccountDeletionViewDto,
  ConfirmAccountDeletionDto,
} from '../dto/account-deletion.dto';
import { AccountDeletionService, type DeletionAsker } from '../services/account-deletion.service';

/**
 * PLAY-RELEASE-PLAN §1 (DL-01 to DL-11): deleting the signed-in person's account from the app's Account page -- an
 * owner's account with its shops (seven days to cancel), a staff sign-in's own login (TEN-31: that login only), or an
 * account with no shop. Open to a lapsed or archived shop's owner, since cancelling happens there; never to Lytro's
 * setup session (CS-5).
 */
@ApiTags('Me')
@Controller('me/deletion')
@SetupRefused()
@UseGuards(SessionGuard, DashboardGuard)
export class MeDeletionController {
  constructor(
    @Inject(AccountDeletionService) private readonly deletions: AccountDeletionService,
    @Inject(ClientIp) private readonly clientIp: ClientIp,
  ) {}

  @Get()
  @Dashboard({ lapsed: true, suspendedOwner: true, withoutShop: true, readOnlyWrite: true })
  @ResponseMessage('AccountDeletionRead')
  @ApiOperation({
    summary:
      'What deleting the account (or a staff login) would take, and the open deletion if any',
  })
  @ZodResponse({ type: AccountDeletionViewDto })
  view(@Req() request: DashboardRequest): Promise<AccountDeletionView> {
    return this.deletions.view(this.askerOf(request));
  }

  @Post('code')
  @HttpCode(200)
  @Dashboard({ lapsed: true, suspendedOwner: true, withoutShop: true, readOnlyWrite: true })
  @ResponseMessage('CodeSent')
  @ApiOperation({
    summary: "Send the code that confirms the deletion, to the account's own phone (or email)",
  })
  @ZodResponse({ type: AccountDeletionCodeSentDto })
  sendCode(@Req() request: DashboardRequest): Promise<CodeIssued & { to: string }> {
    return this.deletions.sendCode(this.askerOf(request));
  }

  @Post()
  @HttpCode(200)
  @Dashboard({ lapsed: true, suspendedOwner: true, withoutShop: true, readOnlyWrite: true })
  @ResponseMessage('AccountDeletionStarted')
  @ApiOperation({
    summary: 'Confirm the deletion with the code',
    description:
      "An owner's shops go offline at once and everything is deleted after 7 days unless cancelled (`deletesAt`). A staff login, or an account that owns no shop, is deleted at once (`deletesAt` null). Every session of the account ends.",
  })
  @ApiBody({ type: ConfirmAccountDeletionDto })
  @ZodResponse({ type: AccountDeletionStartedDto })
  confirm(
    @Req() request: DashboardRequest,
    @Body(new ZodValidationPipe(ConfirmAccountDeletionDto.schema)) body: ConfirmAccountDeletionDto,
  ): Promise<AccountDeletionStarted> {
    return this.deletions.confirm(this.askerOf(request), body.code);
  }

  @Post('cancel')
  @HttpCode(200)
  @Dashboard({ lapsed: true, suspendedOwner: true, withoutShop: true, readOnlyWrite: true })
  @ResponseMessage('AccountDeletionCancelled')
  @ApiOperation({ summary: "Cancel the account's deletion within the 7 days; its shops come back" })
  @ZodResponse({ type: OkDto })
  async cancel(@Req() request: DashboardRequest): Promise<{ ok: true }> {
    const asker = this.askerOf(request);
    if (asker.staffLogin) throw new ApiError('forbidden', 'OwnAccountNeedsOwnSignIn', {});
    await this.deletions.cancel(asker.subscriberId, asker.ip);
    return { ok: true };
  }

  private askerOf(request: DashboardRequest): DeletionAsker {
    const signedIn = request.signedIn ?? request.session;
    if (!signedIn) throw new ApiError('unauthenticated', 'SignInToContinue', {});
    const staffLogin =
      isStaffSignIn(signedIn) && signedIn.tenantId !== null && signedIn.userId !== null
        ? { tenantId: signedIn.tenantId, userId: signedIn.userId }
        : null;
    return {
      subscriberId: signedIn.subscriberId,
      staffLogin,
      ip: this.clientIp.resolve(request),
    };
  }
}
