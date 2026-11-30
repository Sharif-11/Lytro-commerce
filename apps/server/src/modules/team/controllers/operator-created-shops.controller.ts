import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { createZodDto, ZodResponse } from 'nestjs-zod';
import { z } from 'zod';
import { createdShopCreateSchema, type CreatedShopCreateInput } from '@lytronix/validators';
import { ApiError } from '../../../common/api-error';
import { ClientIp } from '../../../common/client-ip';
import { ResponseMessage } from '../../../common/decorators/response-message';
import { SkipTenant } from '../../../common/decorators/skip-tenant';
import { ZodValidationPipe } from '../../../common/pipes/validation.pipe';
import {
  OperatorSessionGuard,
  type OperatorSessionRequest,
} from '../../operator/guards/operator-session.guard';
import {
  CreatedShopsService,
  type CreatedShopOptions,
  type CreatedShopView,
  type Handover,
} from '../services/created-shops.service';

class CreatedShopCreateDto extends createZodDto(createdShopCreateSchema) {}

const createdShopSchema = z.object({
  tenantId: z.string(),
  shopName: z.string(),
  slug: z.string(),
  shopUrl: z.string(),
  state: z.string(),
  phone: z.string().nullable(),
  planName: z.string(),
  planDays: z.number(),
  productCount: z.number(),
  createdAt: z.date().transform((d) => d.toISOString()),
  createdBy: z.string(),
  createdByEmail: z.string().nullable(),
  ordersPaused: z.boolean(),
  hiddenFromSearch: z.boolean(),
  sellerSignedInAt: z
    .date()
    .nullable()
    .transform((d) => d?.toISOString() ?? null),
  handedOverAt: z
    .date()
    .nullable()
    .transform((d) => d?.toISOString() ?? null),
  linkOpens: z.number(),
});
class CreatedShopDto extends createZodDto(createdShopSchema) {}
class CreatedShopListDto extends createZodDto(z.object({ shops: z.array(createdShopSchema) })) {}
class CreatedShopOptionsDto extends createZodDto(
  z.object({
    plans: z.array(z.object({ id: z.string(), name: z.string() })),
    businessTypes: z.array(z.object({ key: z.string(), labelEn: z.string(), labelBn: z.string() })),
  }),
) {}
class SetupLinkDto extends createZodDto(z.object({ url: z.string(), expiresAt: z.string() })) {}
class HandoverDto extends createZodDto(
  z.object({
    password: z.string(),
    phone: z.string(),
    dashboardUrl: z.string(),
    shopUrl: z.string(),
  }),
) {}

// OPERATOR-CREATED-SHOPS-PLAN (the owner, 2026-11-30): the console's shops Lytro creates for a seller (CS-1 to CS-11).
@ApiTags('Operator Tenants')
@Controller('operator/created-shops')
@SkipTenant()
@UseGuards(OperatorSessionGuard)
export class OperatorCreatedShopsController {
  constructor(
    @Inject(CreatedShopsService) private readonly shops: CreatedShopsService,
    @Inject(ClientIp) private readonly clientIp: ClientIp,
  ) {}

  @Get('options')
  @ResponseMessage('CreatedShopsRetrieved')
  @ApiOperation({ summary: 'The plans and shop types the new-shop form offers (CS-2)' })
  @ZodResponse({ type: CreatedShopOptionsDto })
  options(): Promise<CreatedShopOptions> {
    return this.shops.options();
  }

  @Get()
  @ResponseMessage('CreatedShopsRetrieved')
  @ApiOperation({
    summary: 'Every shop Lytro created for a seller and has not deleted, newest first (CS-11)',
  })
  @ZodResponse({ type: CreatedShopListDto })
  async list(): Promise<{ shops: CreatedShopView[] }> {
    return { shops: await this.shops.list() };
  }

  @Post()
  @HttpCode(201)
  @ResponseMessage('CreatedShopMade')
  @ApiOperation({
    summary:
      "Makes a real shop for a seller's Facebook page: no code sent, no approval, no password; orders paused and hidden from search until the seller first signs in, unless turned off (CS-1, CS-2, CS-9, CS-10)",
  })
  @ApiBody({ type: CreatedShopCreateDto })
  @ZodResponse({ type: CreatedShopDto })
  create(
    @Body(new ZodValidationPipe(CreatedShopCreateDto.schema)) body: CreatedShopCreateInput,
    @Req() request: OperatorSessionRequest,
  ): Promise<CreatedShopView> {
    return this.shops.create(body, this.operatorOf(request), this.clientIp.resolve(request));
  }

  @Get(':id')
  @ResponseMessage('CreatedShopRetrieved')
  @ApiOperation({ summary: 'One shop Lytro created, for its console page (CS-11)' })
  @ZodResponse({ type: CreatedShopDto })
  view(@Param('id') id: string): Promise<CreatedShopView> {
    return this.shops.view(this.idOf(id));
  }

  @Post(':id/setup-link')
  @HttpCode(200)
  @ResponseMessage('SetupLinkMade')
  @ApiOperation({
    summary:
      "The one-time link (60 seconds, burned on first use) that opens the shop's dashboard in Lytro setup mode, before the seller's first sign-in only (CS-3)",
  })
  @ZodResponse({ type: SetupLinkDto })
  setupLink(
    @Param('id') id: string,
    @Req() request: OperatorSessionRequest,
  ): Promise<{ url: string; expiresAt: string }> {
    return this.shops.setupLink(this.idOf(id), this.operatorOf(request));
  }

  @Post(':id/handover')
  @HttpCode(200)
  @ResponseMessage('HandoverMade')
  @ApiOperation({
    summary:
      "Makes the seller's temporary password now, replacing any earlier one, shown only in this answer; before the seller's first sign-in only (CS-7)",
  })
  @ZodResponse({ type: HandoverDto })
  handover(@Param('id') id: string, @Req() request: OperatorSessionRequest): Promise<Handover> {
    return this.shops.handover(
      this.idOf(id),
      this.operatorOf(request),
      this.clientIp.resolve(request),
    );
  }

  private idOf(raw: string): string {
    const parsed = z.guid().safeParse(raw);
    if (!parsed.success) throw new ApiError('not_found', 'NotCreatedByLytro', {});
    return parsed.data;
  }

  private operatorOf(request: OperatorSessionRequest): string {
    const session = request.operatorSession;
    if (!session) throw new ApiError('unauthenticated', 'SignInToContinue', {});
    return session.operatorId;
  }
}
