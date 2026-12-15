import type { AccountDeletionChecked, AccountDeletionStarted } from '../dto/account-deletion.dto';
import { Body, Controller, HttpCode, Inject, Post, Req } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import { ClientIp } from '../../../common/client-ip';
import { ResponseMessage } from '../../../common/decorators/response-message';
import { SkipTenant } from '../../../common/decorators/skip-tenant';
import type { HttpRequest } from '../../../common/http';
import { ZodValidationPipe } from '../../../common/pipes/validation.pipe';
import { CodeIssuedDto } from '../../identity/dto/auth-response.dto';
import { HumanCheck } from '../../identity/services/human-check';
import type { CodeIssued } from '../../identity/types/code-issued';
import {
  AccountDeletionCheckedDto,
  AccountDeletionStartedDto,
  CheckAccountDeletionDto,
  ConfirmAccountDeletionWebDto,
  RequestAccountDeletionCodeDto,
} from '../dto/account-deletion.dto';
import { AccountDeletionService } from '../services/account-deletion.service';

/**
 * PLAY-RELEASE-PLAN §1.1 case 13 (Google Play's web deletion link): lytro.app/delete-account, for someone without the
 * app. A phone, a code to it, what would go, then the deletion -- the same rules as the app's. The answers never tell
 * whether a number has an account, and a number without one is sent nothing.
 */
@ApiTags('Auth')
@Controller('account-deletion')
@SkipTenant()
export class AccountDeletionController {
  constructor(
    @Inject(AccountDeletionService) private readonly deletions: AccountDeletionService,
    @Inject(ClientIp) private readonly clientIp: ClientIp,
    @Inject(HumanCheck) private readonly humanCheck: HumanCheck,
  ) {}

  @Post('code')
  @HttpCode(200)
  @ResponseMessage('CodeSent')
  @ApiOperation({
    summary: 'Send a deletion code, when the number has an account; the same answer either way',
  })
  @ApiBody({ type: RequestAccountDeletionCodeDto })
  @ZodResponse({ type: CodeIssuedDto })
  async code(
    @Body(new ZodValidationPipe(RequestAccountDeletionCodeDto.schema))
    body: RequestAccountDeletionCodeDto,
    @Req() request: HttpRequest,
  ): Promise<CodeIssued> {
    const ip = this.clientIp.resolve(request);
    // The site has no bot-check widget: without a token the strict per-address cap applies (HumanCheck).
    const asker =
      body.turnstileToken === undefined
        ? this.humanCheck.uncheckedAsker(ip)
        : await this.humanCheck.askerFor(body.turnstileToken, 'signin', ip);
    return this.deletions.webCode(body.phone, asker);
  }

  @Post('check')
  @HttpCode(200)
  @ResponseMessage('AccountDeletionRead')
  @ApiOperation({ summary: 'Check the code and see what deleting would take' })
  @ApiBody({ type: CheckAccountDeletionDto })
  @ZodResponse({ type: AccountDeletionCheckedDto })
  check(
    @Body(new ZodValidationPipe(CheckAccountDeletionDto.schema)) body: CheckAccountDeletionDto,
  ): Promise<AccountDeletionChecked> {
    return this.deletions.webCheck(body.phone, body.code);
  }

  @Post('confirm')
  @HttpCode(200)
  @ResponseMessage('AccountDeletionStarted')
  @ApiOperation({
    summary: "Delete: an owner's shops go offline now and everything goes after 7 days",
  })
  @ApiBody({ type: ConfirmAccountDeletionWebDto })
  @ZodResponse({ type: AccountDeletionStartedDto })
  confirm(
    @Body(new ZodValidationPipe(ConfirmAccountDeletionWebDto.schema))
    body: ConfirmAccountDeletionWebDto,
    @Req() request: HttpRequest,
  ): Promise<AccountDeletionStarted> {
    return this.deletions.webConfirm(body.ticket, this.clientIp.resolve(request));
  }
}
