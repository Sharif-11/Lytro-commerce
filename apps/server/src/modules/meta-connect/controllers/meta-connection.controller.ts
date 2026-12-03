import { Body, Controller, Delete, Get, Inject, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import { type MetaConnectPageView, Permission } from '@lytronix/validators';
import { Dashboard } from '../../../common/decorators/dashboard';
import { RequirePermission } from '../../../common/decorators/require-permission';
import { ResponseMessage } from '../../../common/decorators/response-message';
import { SetupRefused } from '../../../common/decorators/setup-refused';
import { OkDto } from '../../../common/dto/ok.dto';
import { ZodValidationPipe } from '../../../common/pipes/validation.pipe';
import { RequestContext } from '../../../common/request-id/request-context';
import { DashboardGuard, type DashboardRequest } from '../../identity/guards/dashboard.guard';
import { SessionGuard } from '../../identity/guards/session.guard';
import { PermissionGuard } from '../../team/guards/permission.guard';
import { CatalogueRequest } from '../../team/services/catalogue-request';
import {
  MetaConnectFinishDto,
  MetaConnectPageDto,
  MetaConnectUrlDto,
} from '../dto/meta-connect.dto';
import { MetaConnectService } from '../services/meta-connect.service';

// FACEBOOK-CONNECT-PLAN FC-1 to FC-14: the shop's Facebook connection, behind settings:manage (FC-12). A Lytro setup
// session reads the card but can't connect, finish, retry or disconnect: it's the seller's own Facebook (FC-14).
@ApiTags('Facebook connect')
@Controller('meta-connection')
@Dashboard({})
@UseGuards(SessionGuard, DashboardGuard, PermissionGuard)
export class MetaConnectionController {
  constructor(
    @Inject(MetaConnectService) private readonly connect: MetaConnectService,
    @Inject(CatalogueRequest) private readonly request: CatalogueRequest,
    @Inject(RequestContext) private readonly context: RequestContext,
  ) {}

  @Get()
  @RequirePermission(Permission.SettingsManage)
  @ResponseMessage('MetaConnectionRetrieved')
  @ApiOperation({
    summary:
      'Whether Facebook connect is offered to this shop, and its connection: page, Pixel, catalogue and the four ' +
      'setup steps, never the key (FC-1, FC-8)',
  })
  @ZodResponse({ type: MetaConnectPageDto })
  get(@Req() request: DashboardRequest): Promise<MetaConnectPageView> {
    return this.connect.page(this.request.tenantIdOf(request), this.setupMode());
  }

  @Post('start')
  @RequirePermission(Permission.SettingsManage)
  @SetupRefused()
  @ResponseMessage('MetaConnectReady')
  @ApiOperation({ summary: "The address of Meta's window, with a one-time state (FC-1)" })
  @ZodResponse({ type: MetaConnectUrlDto })
  start(@Req() request: DashboardRequest): Promise<{ url: string }> {
    return this.connect.start(
      this.request.tenantIdOf(request),
      this.userIdOf(request),
      this.setupMode(),
    );
  }

  @Post('finish')
  @RequirePermission(Permission.SettingsManage)
  @SetupRefused()
  @ResponseMessage('MetaConnected')
  @ApiOperation({
    summary:
      "Meta's code back from the window: the connection saved, then the Pixel, server events, catalogue feed and " +
      'page set up; in the activity log (FC-1 to FC-6)',
  })
  @ApiBody({ type: MetaConnectFinishDto })
  @ZodResponse({ type: MetaConnectPageDto })
  finish(
    @Body(new ZodValidationPipe(MetaConnectFinishDto.schema)) body: MetaConnectFinishDto,
    @Req() request: DashboardRequest,
  ): Promise<MetaConnectPageView> {
    return this.connect.finish(
      this.request.tenantIdOf(request),
      this.userIdOf(request),
      this.setupMode(),
      body,
      this.request.actorOf(request),
    );
  }

  @Post('retry')
  @RequirePermission(Permission.SettingsManage)
  @SetupRefused()
  @ResponseMessage('MetaConnectionRetrieved')
  @ApiOperation({ summary: 'The setup steps not done yet, tried again (FC-5)' })
  @ZodResponse({ type: MetaConnectPageDto })
  retry(@Req() request: DashboardRequest): Promise<MetaConnectPageView> {
    return this.connect.retry(this.request.tenantIdOf(request), this.request.actorOf(request));
  }

  @Delete()
  @RequirePermission(Permission.SettingsManage)
  @SetupRefused()
  @ResponseMessage('MetaDisconnected')
  @ApiOperation({
    summary:
      "Disconnect: Lytro's key deleted and Lytro removed from the business; the Pixel ID and the catalogue feed " +
      'stay (FC-11)',
  })
  @ZodResponse({ type: OkDto })
  async disconnect(@Req() request: DashboardRequest): Promise<{ ok: true }> {
    await this.connect.disconnect(this.request.tenantIdOf(request), this.request.actorOf(request));
    return { ok: true };
  }

  private setupMode(): boolean {
    return this.context.setupOperatorId() !== undefined;
  }

  /** FC-1: the person, by their account (an owner's own session has no staff user). */
  private userIdOf(request: DashboardRequest): string {
    return request.session?.subscriberId ?? '';
  }
}
