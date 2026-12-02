import { Controller, Delete, HttpCode, Inject, Post, Req, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { createZodDto, ZodResponse } from 'nestjs-zod';
import { Permission, samplePreviewLinkSchema, type SamplePreviewLink } from '@lytronix/validators';
import { ApiError } from '../../../common/api-error';
import { Dashboard } from '../../../common/decorators/dashboard';
import { RequirePermission } from '../../../common/decorators/require-permission';
import { ResponseMessage } from '../../../common/decorators/response-message';
import { OkDto } from '../../../common/dto/ok.dto';
import { DashboardGuard, type DashboardRequest } from '../../identity/guards/dashboard.guard';
import { SessionGuard } from '../../identity/guards/session.guard';
import { SamplePreviews } from '../../samples/services/sample-previews';
import { PermissionGuard } from '../guards/permission.guard';

export class SamplePreviewLinkDto extends createZodDto(samplePreviewLinkSchema) {}

// ONBOARDING-FLOW-DESIGN §7.2 (the owner, 2026-11-30): শপটা দেখুন opens the seller's preview with its sample products,
// which only the shop's own people see; any of them may open it, as any of them may copy the shop's link (Home). Removing
// the samples changes what the shop's products look like to its seller, so it takes the products permission.
@ApiTags('Samples')
@Controller('samples')
@Dashboard({})
@UseGuards(SessionGuard, DashboardGuard, PermissionGuard)
export class SamplesController {
  constructor(@Inject(SamplePreviews) private readonly samples: SamplePreviews) {}

  @Post('preview')
  @HttpCode(200)
  @ResponseMessage('SamplePreviewLinkMade')
  @ApiOperation({
    summary:
      "A short-lived link that opens the shop's own pages with its sample products, for this signed-in person only",
  })
  @ZodResponse({ type: SamplePreviewLinkDto })
  preview(@Req() request: DashboardRequest): SamplePreviewLink {
    const session = request.session;
    if (!session) throw new ApiError('unauthenticated', 'SignInToContinue', {});
    return this.samples.link(this.tenantIdOf(request), session);
  }

  @Delete()
  @RequirePermission(Permission.ProductsManage)
  @ResponseMessage('SampleProductsRemoved')
  @ApiOperation({ summary: "Take the sample products out of the seller's preview, for good" })
  @ZodResponse({ type: OkDto })
  async remove(@Req() request: DashboardRequest): Promise<{ ok: true }> {
    await this.samples.remove(this.tenantIdOf(request));
    return { ok: true };
  }

  private tenantIdOf(request: DashboardRequest): string {
    const tenant = request.tenant;
    if (!tenant) throw new ApiError('forbidden', 'CreateShopToContinue', { next: 'create-shop' });
    return tenant.id;
  }
}
