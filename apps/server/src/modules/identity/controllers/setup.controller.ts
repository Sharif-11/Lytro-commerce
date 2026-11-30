import { Body, Controller, Get, HttpCode, Inject, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { createZodDto, ZodResponse } from 'nestjs-zod';
import { z } from 'zod';
import {
  MediaKind,
  MediaPurpose,
  setupEnterSchema,
  type SetupEnterInput,
} from '@lytronix/validators';
import { ApiError } from '../../../common/api-error';
import { ClientIp } from '../../../common/client-ip';
import { AllowPendingPassword } from '../../../common/decorators/allow-pending-password';
import { ResponseMessage } from '../../../common/decorators/response-message';
import { SkipTenant } from '../../../common/decorators/skip-tenant';
import { OkDto } from '../../../common/dto/ok.dto';
import type { HttpRequest, HttpResponse } from '../../../common/http';
import { ZodValidationPipe } from '../../../common/pipes/validation.pipe';
import { MediaService } from '../../media/services/media.service';
import { imageViewSchema } from '../../../common/dto/media-views.dto';
import type { ImageView } from '../../../common/media-links';
import { SessionGuard } from '../guards/session.guard';
import type { SessionRecord } from '../ports/session-store';
import { HandoverSteps } from '../services/handover-steps';
import { SessionService } from '../services/session.service';

const WELCOME_PHOTOS = 5;

class SetupEnterDto extends createZodDto(setupEnterSchema) {}

const setupEnteredSchema = z.object({
  slug: z.string(),
  csrfToken: z.string(),
  operator: z.string().nullable(),
  endsAt: z.string(),
});
class SetupEnteredDto extends createZodDto(setupEnteredSchema) {}

const handoverWelcomeSchema = z.object({
  shopName: z.string(),
  slug: z.string(),
  logo: imageViewSchema.nullable(),
  // The shop's newest product photos, up to five thumbnails, beside the "+N" of the rest.
  photos: z.array(z.string()),
  productCount: z.number(),
  categoryCount: z.number(),
  // CS-8: the terms come with the first password, for a shop Lytro created whose seller has not taken them yet.
  termsOwed: z.boolean(),
});
class HandoverWelcomeDto extends createZodDto(handoverWelcomeSchema) {}

interface HandoverWelcome {
  shopName: string;
  slug: string;
  logo: ImageView | null;
  photos: string[];
  productCount: number;
  categoryCount: number;
  termsOwed: boolean;
}

// OPERATOR-CREATED-SHOPS-PLAN CS-3, CS-8: setup mode's way in and out, and the seller's welcome at the first sign-in.
@ApiTags('Auth')
@Controller('setup')
@SkipTenant()
export class SetupController {
  constructor(
    @Inject(HandoverSteps) private readonly handover: HandoverSteps,
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(MediaService) private readonly media: MediaService,
    @Inject(ClientIp) private readonly clientIp: ClientIp,
  ) {}

  @Post('enter')
  @HttpCode(200)
  @ResponseMessage('SetupModeStarted')
  @ApiOperation({
    summary:
      "Spends the console's one-time setup link and opens a Lytro setup session in the shop it names, on its own cookie (CS-3)",
  })
  @ApiBody({ type: SetupEnterDto })
  @ZodResponse({ type: SetupEnteredDto })
  async enter(
    @Body(new ZodValidationPipe(SetupEnterDto.schema)) body: SetupEnterInput,
    @Req() request: HttpRequest,
    @Res({ passthrough: true }) response: HttpResponse,
  ): Promise<z.infer<typeof setupEnteredSchema>> {
    const entered = await this.handover.enter(body.code, this.clientIp.context(request));
    response.setHeader('Set-Cookie', entered.cookie);
    return {
      slug: entered.slug,
      csrfToken: entered.csrfToken,
      operator: entered.operator,
      endsAt: entered.endsAt.toISOString(),
    };
  }

  @Post('leave')
  @HttpCode(200)
  @UseGuards(SessionGuard)
  @ResponseMessage('SetupModeEnded')
  @ApiOperation({ summary: "Ends this browser's Lytro setup session, the bar's “বের হন” (CS-3)" })
  @ZodResponse({ type: OkDto })
  async leave(
    @Req() request: HttpRequest & { session: SessionRecord },
    @Res({ passthrough: true }) response: HttpResponse,
  ): Promise<{ ok: true }> {
    if (request.session.setupOperatorId === null) {
      throw new ApiError('forbidden', 'RequestNotAccepted', {});
    }
    await this.sessions.endSetup(request.session);
    response.setHeader('Set-Cookie', this.sessions.clearSetupCookie());
    return { ok: true };
  }

  @Get('welcome')
  @AllowPendingPassword()
  @UseGuards(SessionGuard)
  @ResponseMessage('HandoverWelcomeRetrieved')
  @ApiOperation({
    summary:
      'What Lytro set up in the shop, for its seller\'s first sign-in: "Lytro আপনার জন্য এই শপ সাজিয়েছে" (CS-8)',
  })
  @ZodResponse({ type: HandoverWelcomeDto })
  async welcome(
    @Req() request: HttpRequest & { session: SessionRecord },
  ): Promise<HandoverWelcome> {
    const tenantId = request.session.tenantId;
    if (tenantId === null) throw new ApiError('not_found', 'NotCreatedByLytro', {});
    const facts = await this.handover.welcomeOf(request.session);
    if (facts === null) throw new ApiError('not_found', 'NotCreatedByLytro', {});
    const recent = await this.media.list(tenantId, { kind: MediaKind.Image, page: 1, limit: 20 });
    const photos = recent.media
      .filter((each) => each.purpose === MediaPurpose.ProductImage && each.urls !== null)
      .slice(0, WELCOME_PHOTOS)
      .map((each) => each.urls?.thumbnail ?? '');
    return { ...facts, logo: await this.media.logoOf(tenantId), photos };
  }
}
