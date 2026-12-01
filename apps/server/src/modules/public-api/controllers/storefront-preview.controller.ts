import { Body, Controller, Get, HttpCode, Inject, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { createZodDto, ZodResponse } from 'nestjs-zod';
import {
  SAMPLE_PREVIEW_HEADER,
  samplePreviewLinkSchema,
  samplePreviewOpenSchema,
  samplePreviewViewSchema,
  type SamplePreviewLink,
  type SamplePreviewOpen,
  type SamplePreviewView,
} from '@lytronix/validators';
import { ApiError } from '../../../common/api-error';
import { PublicApiRoute } from '../../../common/decorators/public-api';
import { ResponseMessage } from '../../../common/decorators/response-message';
import { StorefrontSecretGuard } from '../../../common/guards/storefront-secret.guard';
import { headerValue, type HttpResponse } from '../../../common/http';
import { ZodValidationPipe } from '../../../common/pipes/validation.pipe';
import { SamplePreviews } from '../../samples/services/sample-previews';
import { PublicKeyGuard, type PublicApiRequest } from '../guards/public-key.guard';

class SamplePreviewTokenDto extends createZodDto(samplePreviewLinkSchema) {}
class SamplePreviewOpenDto extends createZodDto(samplePreviewOpenSchema) {}
class SamplePreviewViewDto extends createZodDto(samplePreviewViewSchema) {}

/**
 * ONBOARDING-FLOW-DESIGN §7.2 (the owner, 2026-11-30): the seller's preview of their own shop with its sample
 * products. Not part of the public API: only the storefront's own server, holding its secret, is answered
 * (StorefrontSecretGuard), behind the public key's gate (the shop from the key, its per-minute limits). It trades the
 * dashboard's link for the browser's token, then says, for each of that browser's requests, which sample set its preview
 * shows. A link or token that ended, was signed out of, or names another shop answers 404, as one that never was.
 * Neither answer is ever kept.
 */
@ApiExcludeController()
@Controller('public/shop')
@PublicApiRoute()
@UseGuards(StorefrontSecretGuard, PublicKeyGuard)
export class StorefrontPreviewController {
  constructor(@Inject(SamplePreviews) private readonly samples: SamplePreviews) {}

  @Post('preview')
  @HttpCode(200)
  @ResponseMessage('SamplePreviewOpened')
  @ZodResponse({ type: SamplePreviewTokenDto })
  async open(
    @Body(new ZodValidationPipe(SamplePreviewOpenDto.schema)) body: SamplePreviewOpen,
    @Req() request: PublicApiRequest,
    @Res({ passthrough: true }) response: HttpResponse,
  ): Promise<SamplePreviewLink> {
    response.setHeader('Cache-Control', 'no-store');
    const opened = await this.samples.open(tenantIdOf(request), body.link);
    if (opened === null) throw new ApiError('not_found', 'SamplePreviewEnded', {});
    return opened;
  }

  @Get('preview')
  @ResponseMessage('SamplePreviewRead')
  @ZodResponse({ type: SamplePreviewViewDto })
  async read(
    @Req() request: PublicApiRequest,
    @Res({ passthrough: true }) response: HttpResponse,
  ): Promise<SamplePreviewView> {
    response.setHeader('Cache-Control', 'no-store');
    const token = headerValue(request.headers[SAMPLE_PREVIEW_HEADER]) ?? null;
    const preview = await this.samples.previewOf(tenantIdOf(request), token);
    if (preview === null) throw new ApiError('not_found', 'SamplePreviewEnded', {});
    return { samples: preview.samples?.key ?? null };
  }
}

function tenantIdOf(request: PublicApiRequest): string {
  if (!request.apiShop) throw new Error('the public key guard names the shop');
  return request.apiShop.row.id;
}
