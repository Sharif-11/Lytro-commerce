import { Controller, Get, Inject, Param, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodResponse, createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { ResponseMessage } from '../../../common/decorators/response-message';
import { SkipTenant } from '../../../common/decorators/skip-tenant';
import { OperatorSessionGuard } from '../../operator/guards/operator-session.guard';
import { AccountDeletionService } from '../services/account-deletion.service';

const shopDeletionSchema = z.object({
  deletion: z
    .object({
      requestedAt: z.string(),
      deletesAt: z.string(),
      cancelledAt: z.string().nullable(),
      doneAt: z.string().nullable(),
    })
    .nullable(),
});
class OperatorShopDeletionDto extends createZodDto(shopDeletionSchema) {}

/**
 * PLAY-RELEASE-PLAN §1.2: the console's read-only view of an account deletion that took a shop -- scheduled for a date,
 * cancelled, or done. The operator changes nothing here.
 */
@ApiTags('Operator Tenants')
@Controller('operator/tenants')
@SkipTenant()
@UseGuards(OperatorSessionGuard)
export class OperatorAccountDeletionController {
  constructor(@Inject(AccountDeletionService) private readonly deletions: AccountDeletionService) {}

  @Get(':id/account-deletion')
  @ResponseMessage('OperatorShopRetrieved')
  @ApiOperation({
    summary: 'The newest account deletion that took this shop, if its owner asked for one',
  })
  @ZodResponse({ type: OperatorShopDeletionDto })
  async find(@Param('id') id: string): Promise<z.infer<typeof shopDeletionSchema>> {
    return { deletion: await this.deletions.ofShop(id) };
  }
}
