import { Body, Controller, Get, Inject, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import type { AiImportReportView, AiImportSettingsView } from '@lytronix/validators';
import { ApiError } from '../../../common/api-error';
import { ResponseMessage } from '../../../common/decorators/response-message';
import { SkipTenant } from '../../../common/decorators/skip-tenant';
import { ZodValidationPipe } from '../../../common/pipes/validation.pipe';
import {
  OperatorSessionGuard,
  type OperatorSessionRequest,
} from '../../operator/guards/operator-session.guard';
import {
  AiImportReportDto,
  AiImportReportQueryDto,
  AiImportSettingsDto,
  AiImportSettingsViewDto,
} from '../dto/facebook-import.dto';
import { AiImportReport } from '../services/ai-import-report';

// FACEBOOK-CONNECT-PLAN FC-42, FC-44: the console's Settings › AI ইমপোর্ট and the spend report.
@ApiTags('Operator AI import')
@Controller('operator/ai-import')
@SkipTenant()
@UseGuards(OperatorSessionGuard)
export class OperatorAiImportController {
  constructor(@Inject(AiImportReport) private readonly report: AiImportReport) {}

  @Get()
  @ResponseMessage('AiImportSettingsRetrieved')
  @ApiOperation({
    summary:
      "The AI import's switch, model, rates and price, with this month's spend (FC-42, FC-65)",
  })
  @ZodResponse({ type: AiImportSettingsViewDto })
  settings(): Promise<AiImportSettingsView> {
    return this.report.settings();
  }

  @Put()
  @ResponseMessage('AiImportSettingsSaved')
  @ApiOperation({
    summary: 'Save the AI import settings; each change in the platform audit log (FC-42)',
  })
  @ApiBody({ type: AiImportSettingsDto })
  @ZodResponse({ type: AiImportSettingsViewDto })
  save(
    @Body(new ZodValidationPipe(AiImportSettingsDto.schema)) body: AiImportSettingsDto,
    @Req() request: OperatorSessionRequest,
  ): Promise<AiImportSettingsView> {
    const session = request.operatorSession;
    if (!session) throw new ApiError('unauthenticated', 'SignInToContinue', {});
    return this.report.save(body, session.operatorId);
  }

  @Get('report')
  @ResponseMessage('AiImportReportRetrieved')
  @ApiOperation({
    summary:
      'Per shop for a month: posts AI-read, real cost, and what was charged from where (FC-44)',
  })
  @ZodResponse({ type: AiImportReportDto })
  spend(
    @Query(new ZodValidationPipe(AiImportReportQueryDto.schema)) query: AiImportReportQueryDto,
  ): Promise<AiImportReportView> {
    return this.report.month(query.month);
  }
}
