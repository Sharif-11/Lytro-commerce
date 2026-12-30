import { Body, Controller, Get, Inject, Param, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import type {
  OperatorShopLink,
  OperatorShopLinkChangeInput,
  OperatorShopLinkCheck,
  OperatorShopRenameInput,
  ShopLinkCheckQuery,
} from '@lytronix/validators';
import { ApiError } from '../../../common/api-error';
import { ClientIp } from '../../../common/client-ip';
import { ResponseMessage } from '../../../common/decorators/response-message';
import { SkipTenant } from '../../../common/decorators/skip-tenant';
import { ZodValidationPipe } from '../../../common/pipes/validation.pipe';
import {
  OperatorSessionGuard,
  type OperatorSessionRequest,
} from '../../operator/guards/operator-session.guard';
import { ShopLinks } from '../../shop-link/services/shop-links';
import {
  OperatorShopLinkChangeDto,
  OperatorShopLinkCheckDto,
  OperatorShopLinkDto,
  OperatorShopRenameDto,
  ShopLinkCheckQueryDto,
} from '../dto/shop-link.dto';

// SHOP-LINK-CHANGE-DESIGN SLC-16 (approved 2026-12-29): the console changes a shop's link or renames it by the seller's
// rules, with a reason for both audit logs; the seller's wait doesn't apply, and a console change neither uses it nor
// starts it. A taken name names the shop that holds it.
@ApiTags('Operator Tenants')
@Controller('operator/tenants')
@SkipTenant()
@UseGuards(OperatorSessionGuard)
export class OperatorShopLinkController {
  constructor(
    @Inject(ShopLinks) private readonly links: ShopLinks,
    @Inject(ClientIp) private readonly clientIp: ClientIp,
  ) {}

  @Get(':id/link')
  @ResponseMessage('ShopLinkRetrieved')
  @ApiOperation({
    summary: "A shop's name and link, its newest change, and its old links still working (SLC-16)",
  })
  @ZodResponse({ type: OperatorShopLinkDto })
  view(@Param('id') id: string): Promise<OperatorShopLink> {
    return this.links.operatorView(id);
  }

  @Get(':id/link/check')
  @ResponseMessage('ShopLinkChecked')
  @ApiOperation({
    summary:
      'What a typed link name makes for the shop, and the shop that holds it when taken (SLC-16)',
  })
  @ZodResponse({ type: OperatorShopLinkCheckDto })
  check(
    @Param('id') id: string,
    @Query(new ZodValidationPipe(ShopLinkCheckQueryDto.schema)) query: ShopLinkCheckQuery,
  ): Promise<OperatorShopLinkCheck> {
    return this.links.operatorCheck(id, query.address);
  }

  @Put(':id/link')
  @ResponseMessage('ShopLinkChanged')
  @ApiOperation({
    summary: "Change a shop's link, with a reason; the seller's wait doesn't apply (SLC-16)",
  })
  @ApiBody({ type: OperatorShopLinkChangeDto })
  @ZodResponse({ type: OperatorShopLinkDto })
  async change(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(OperatorShopLinkChangeDto.schema))
    body: OperatorShopLinkChangeInput,
    @Req() request: OperatorSessionRequest,
  ): Promise<OperatorShopLink> {
    await this.links.change(id, body.address, {
      kind: 'operator',
      operatorId: this.operatorOf(request),
      reason: body.reason,
      ip: this.clientIp.resolve(request),
    });
    return this.links.operatorView(id);
  }

  @Put(':id/name')
  @ResponseMessage('ShopRenamed')
  @ApiOperation({
    summary:
      'Rename a shop, with a reason; the link made from the new name follows unless the current one is kept (SLC-16, SLC-19)',
  })
  @ApiBody({ type: OperatorShopRenameDto })
  @ZodResponse({ type: OperatorShopLinkDto })
  async rename(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(OperatorShopRenameDto.schema)) body: OperatorShopRenameInput,
    @Req() request: OperatorSessionRequest,
  ): Promise<OperatorShopLink> {
    await this.links.rename(id, body.shopName, body.address, {
      operatorId: this.operatorOf(request),
      reason: body.reason,
      ip: this.clientIp.resolve(request),
    });
    return this.links.operatorView(id);
  }

  private operatorOf(request: OperatorSessionRequest): string {
    const session = request.operatorSession;
    if (!session) throw new ApiError('unauthenticated', 'SignInToContinue', {});
    return session.operatorId;
  }
}
