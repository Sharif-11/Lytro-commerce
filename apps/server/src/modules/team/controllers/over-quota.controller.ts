import { Body, Controller, Get, Inject, Put, Req, UseGuards } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import { Permission } from '@lytronix/validators';
import { ApiError } from '../../../common/api-error';
import { Dashboard } from '../../../common/decorators/dashboard';
import { RequirePermission } from '../../../common/decorators/require-permission';
import { ResponseMessage } from '../../../common/decorators/response-message';
import { ZodValidationPipe } from '../../../common/pipes/validation.pipe';
import { DashboardGuard, type DashboardRequest } from '../../identity/guards/dashboard.guard';
import { SessionGuard } from '../../identity/guards/session.guard';
import type { TenantSummary } from '../../tenancy/types/tenant-summary';
import { OverQuotaDto, OverQuotaSettingsDto, type OverQuotaView } from '../dto/over-quota.dto';
import { PermissionGuard } from '../guards/permission.guard';
import { CatalogueRequest } from '../services/catalogue-request';
import { OverQuotaSummary } from '../services/over-quota-summary';

// OVER-QUOTA-ORDERS-DESIGN (approved by the owner 2026-12-22): past the plan's limits. Anyone who sees the shop's orders
// reads where it stands (Home's card, the list's line); spending its credits, or switching them to be spent on their
// own, is for whoever may manage its balance (OQ-15).
@ApiTags('Over quota')
@Controller('over-quota')
@Dashboard({})
@UseGuards(SessionGuard, DashboardGuard, PermissionGuard)
export class OverQuotaController {
  constructor(
    @Inject(OverQuotaSummary) private readonly summary: OverQuotaSummary,
    @Inject(CatalogueRequest) private readonly request: CatalogueRequest,
  ) {}

  @Get()
  @RequirePermission(Permission.OrdersRead)
  @ApiOperation({
    summary:
      "The month's orders against the quota, how many wait locked, the rates past a plan's limits, the credits and the two switches (OQ-8, OQ-12, OQ-14)",
  })
  @ZodResponse({ type: OverQuotaDto })
  async get(@Req() request: DashboardRequest): Promise<OverQuotaView> {
    return this.summary.of(
      this.shopOf(request),
      await this.request.holds(request, Permission.BalanceManage),
      new Date(),
    );
  }

  @Put('settings')
  @RequirePermission(Permission.OrdersRead)
  @ResponseMessage('OverQuotaSettingsSaved')
  @ApiOperation({
    summary:
      'Unlock orders past the quota with credits as they arrive, and pay for uploads past the storage without asking (OQ-8, OQ-S4); both off by default',
  })
  @ApiBody({ type: OverQuotaSettingsDto })
  @ZodResponse({ type: OverQuotaDto })
  async set(
    @Body(new ZodValidationPipe(OverQuotaSettingsDto.schema)) body: OverQuotaSettingsDto,
    @Req() request: DashboardRequest,
  ): Promise<OverQuotaView> {
    return this.summary.set(
      this.shopOf(request),
      await this.request.holds(request, Permission.BalanceManage),
      body,
      new Date(),
    );
  }

  private shopOf(request: DashboardRequest): TenantSummary {
    const tenant = request.tenant;
    if (!tenant) throw new ApiError('forbidden', 'CreateShopToContinue', { next: 'create-shop' });
    return tenant;
  }
}
