import { Body, Controller, HttpCode, Inject, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { createZodDto, ZodResponse } from 'nestjs-zod';
import { z } from 'zod';
import { tourStepSchema, type TourStepInput } from '@lytronix/validators';
import { ApiError } from '../../../common/api-error';
import { Dashboard } from '../../../common/decorators/dashboard';
import { ResponseMessage } from '../../../common/decorators/response-message';
import { ZodValidationPipe } from '../../../common/pipes/validation.pipe';
import { DashboardGuard, type DashboardRequest } from '../../identity/guards/dashboard.guard';
import { SessionGuard } from '../../identity/guards/session.guard';
import { TourStepLog } from '../services/tour-step-log';

class TourStepDto extends createZodDto(tourStepSchema) {}
class TourStepOkDto extends createZodDto(z.object({ ok: z.literal(true) })) {}

// ONBOARDING-FLOW-DESIGN §7.11: the new shop's tour tells which step its owner reached and what they chose. It changes
// nothing of the shop's, so it is taken while the shop is read-only too.
@ApiTags('Onboarding')
@Controller('tour')
@Dashboard({ readOnlyWrite: true })
@UseGuards(SessionGuard, DashboardGuard)
export class TourStepsController {
  constructor(@Inject(TourStepLog) private readonly log: TourStepLog) {}

  @Post('steps')
  @HttpCode(200)
  @ResponseMessage('TourStepNoted')
  @ApiOperation({
    summary: "A step of the new shop's tour its owner reached, or the choice they made at it",
  })
  @ApiBody({ type: TourStepDto })
  @ZodResponse({ type: TourStepOkDto })
  async mark(
    @Req() request: DashboardRequest,
    @Body(new ZodValidationPipe(tourStepSchema)) body: TourStepInput,
  ) {
    const tenant = request.tenant;
    if (!tenant) throw new ApiError('forbidden', 'CreateShopToContinue', { next: 'create-shop' });
    await this.log.mark(
      {
        tenantId: tenant.id,
        sessionUserId: request.session?.userId ?? null,
        setupOperatorId: request.session?.setupOperatorId ?? null,
      },
      body,
      new Date(),
    );
    return { ok: true as const };
  }
}
