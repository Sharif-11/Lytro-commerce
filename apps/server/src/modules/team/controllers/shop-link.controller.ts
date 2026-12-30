import { Body, Controller, Get, Inject, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import {
  Permission,
  type ChangeShopLinkInput,
  type ShopLinkCheck,
  type ShopLinkCheckQuery,
  type ShopLinkView,
} from '@lytronix/validators';
import { ApiError } from '../../../common/api-error';
import { ClientIp } from '../../../common/client-ip';
import { Dashboard } from '../../../common/decorators/dashboard';
import { RequirePermission } from '../../../common/decorators/require-permission';
import { ResponseMessage } from '../../../common/decorators/response-message';
import { ZodValidationPipe } from '../../../common/pipes/validation.pipe';
import { DashboardGuard, type DashboardRequest } from '../../identity/guards/dashboard.guard';
import { SessionGuard } from '../../identity/guards/session.guard';
import { ShopLinks } from '../../shop-link/services/shop-links';
import { PermissionGuard } from '../guards/permission.guard';
import {
  ChangeShopLinkDto,
  ShopLinkCheckDto,
  ShopLinkCheckQueryDto,
  ShopLinkViewDto,
} from '../dto/shop-link.dto';

// SHOP-LINK-CHANGE-DESIGN SLC-1, SLC-2, SLC-7, SLC-20 (approved 2026-12-29): the shop's link from Settings › Shop
// details and the app's F-07. Anyone with the settings permission sees the card; only the owner checks a name and
// changes the link -- the server refuses staff even with the permission. The plain dashboard guard keeps it to trial,
// paid and grace shops: read-only, locked, suspended and deleted shops can't change it (the console can).
@ApiTags('Shop link')
@Controller('shop/link')
@Dashboard({})
@UseGuards(SessionGuard, DashboardGuard, PermissionGuard)
export class ShopLinkController {
  constructor(
    @Inject(ShopLinks) private readonly links: ShopLinks,
    @Inject(ClientIp) private readonly clientIp: ClientIp,
  ) {}

  @Get()
  @RequirePermission(Permission.SettingsManage)
  @ResponseMessage('ShopLinkRetrieved')
  @ApiOperation({
    summary:
      "The shop's link, its old links still working with their last day, and when the owner may change it next (SLC-10)",
  })
  @ZodResponse({ type: ShopLinkViewDto })
  view(@Req() request: DashboardRequest): Promise<ShopLinkView> {
    return this.links.view(this.tenantIdOf(request), this.isOwner(request));
  }

  @Get('check')
  @RequirePermission(Permission.SettingsManage)
  @ResponseMessage('ShopLinkChecked')
  @ApiOperation({
    summary:
      'What a typed link name makes and whether it is free, with one free suggestion when taken (owner only, SLC-7)',
  })
  @ZodResponse({ type: ShopLinkCheckDto })
  check(
    @Query(new ZodValidationPipe(ShopLinkCheckQueryDto.schema)) query: ShopLinkCheckQuery,
    @Req() request: DashboardRequest,
  ): Promise<ShopLinkCheck> {
    this.ownerOnly(request);
    return this.links.check(this.tenantIdOf(request), query.address);
  }

  @Put()
  @RequirePermission(Permission.SettingsManage)
  @ResponseMessage('ShopLinkChanged')
  @ApiOperation({
    summary:
      "Change the shop's link to the one a typed name makes, or take back an old link still working (owner only, SLC-9, SLC-11)",
  })
  @ApiBody({ type: ChangeShopLinkDto })
  @ZodResponse({ type: ShopLinkViewDto })
  async change(
    @Body(new ZodValidationPipe(ChangeShopLinkDto.schema)) body: ChangeShopLinkInput,
    @Req() request: DashboardRequest,
  ): Promise<ShopLinkView> {
    this.ownerOnly(request);
    const tenantId = this.tenantIdOf(request);
    await this.links.change(tenantId, body.address, {
      kind: 'owner',
      subscriberId: request.session?.subscriberId ?? null,
      ip: this.clientIp.resolve(request),
    });
    return this.links.view(tenantId, true);
  }

  /** DashboardGuard narrows the session to the shop: the owner's own session names no staff row. */
  private isOwner(request: DashboardRequest): boolean {
    return request.session?.userId === null;
  }

  private ownerOnly(request: DashboardRequest): void {
    if (!this.isOwner(request)) throw new ApiError('forbidden', 'ShopLinkOwnerOnly', {});
  }

  private tenantIdOf(request: DashboardRequest): string {
    const tenant = request.tenant;
    if (!tenant) throw new ApiError('forbidden', 'CreateShopToContinue', { next: 'create-shop' });
    return tenant.id;
  }
}
