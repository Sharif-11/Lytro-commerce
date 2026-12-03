import { Controller, Get, Inject, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import type { MetaAppCheckCode, OperatorMetaConnectionView } from '@lytronix/validators';
import { ResponseMessage } from '../../../common/decorators/response-message';
import { SkipTenant } from '../../../common/decorators/skip-tenant';
import { OperatorSessionGuard } from '../../operator/guards/operator-session.guard';
import { MetaAppCheckDto, OperatorMetaConnectionDto } from '../dto/meta-connect.dto';
import type { MetaGraph } from '../ports/meta-graph';
import { MetaConnectService } from '../services/meta-connect.service';
import { MetaConnectSettings } from '../services/meta-connect-settings';
import { META_GRAPH } from '../tokens';

// FACEBOOK-CONNECT-PLAN FC-40, FC-41: the console's "অ্যাপ যাচাই করুন" (a result code, never the secret) and the shop
// page's read-only Facebook card. Support explains; it never acts in a seller's Facebook.
@ApiTags('Operator Facebook connect')
@Controller('operator/meta')
@SkipTenant()
@UseGuards(OperatorSessionGuard)
export class OperatorMetaController {
  constructor(
    @Inject(MetaConnectService) private readonly connect: MetaConnectService,
    @Inject(MetaConnectSettings) private readonly settings: MetaConnectSettings,
    @Inject(META_GRAPH) private readonly graph: MetaGraph,
  ) {}

  @Post('check')
  @ResponseMessage('MetaAppChecked')
  @ApiOperation({
    summary: "Check Lytro's Meta app ID and secret with Meta; a result code only (FC-40)",
  })
  @ZodResponse({ type: MetaAppCheckDto })
  async check(): Promise<{ code: MetaAppCheckCode }> {
    const config = await this.settings.config();
    if (!config.secretSet) return { code: 'no_secret' };
    if (!config.appId) return { code: 'no_app_id' };
    return { code: await this.graph.appWorks() };
  }

  @Get('tenants/:tenantId')
  @ResponseMessage('MetaConnectionRetrieved')
  @ApiOperation({ summary: "A shop's Facebook connection, read-only, never the key (FC-41)" })
  @ZodResponse({ type: OperatorMetaConnectionDto })
  shop(
    @Param('tenantId', new ParseUUIDPipe()) tenantId: string,
  ): Promise<OperatorMetaConnectionView> {
    return this.connect.forOperator(tenantId);
  }
}
