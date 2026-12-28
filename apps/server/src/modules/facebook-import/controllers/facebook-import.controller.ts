import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import {
  type FacebookDraftView,
  type FacebookImportEstimateView,
  type FacebookImportPageView,
  type FacebookImportRunView,
  type FacebookProductMarks,
  type FacebookSkippedView,
  type FacebookUndoPreview,
  type FacebookUndoResult,
  Permission,
} from '@lytronix/validators';
import { Dashboard } from '../../../common/decorators/dashboard';
import { RequirePermission } from '../../../common/decorators/require-permission';
import { ResponseMessage } from '../../../common/decorators/response-message';
import { SetupRefused } from '../../../common/decorators/setup-refused';
import { OkDto } from '../../../common/dto/ok.dto';
import { ZodValidationPipe } from '../../../common/pipes/validation.pipe';
import { DashboardGuard, type DashboardRequest } from '../../identity/guards/dashboard.guard';
import { SessionGuard } from '../../identity/guards/session.guard';
import { PermissionGuard } from '../../team/guards/permission.guard';
import { CatalogueRequest } from '../../team/services/catalogue-request';
import {
  FacebookDraftListDto,
  FacebookImportEstimateDto,
  FacebookImportEstimateQueryDto,
  FacebookImportPageDto,
  FacebookImportPriceDto,
  FacebookImportRunDto,
  FacebookImportStartDto,
  FacebookProductIdDto,
  FacebookProductIdsDto,
  FacebookProductMarksDto,
  FacebookSkippedListDto,
  FacebookUndoPreviewDto,
  FacebookUndoResultDto,
} from '../dto/facebook-import.dto';
import { FacebookImportService } from '../services/facebook-import.service';

// FACEBOOK-CONNECT-PLAN FC-20 to FC-37: products from the shop's own Facebook page, behind products:manage (reading
// behind products:read). A Lytro setup session never imports: it's the seller's own page (FC-14, FC-68).
@ApiTags('Facebook import')
@Controller('facebook-import')
@Dashboard({})
@UseGuards(SessionGuard, DashboardGuard, PermissionGuard)
export class FacebookImportController {
  constructor(
    @Inject(FacebookImportService) private readonly imports: FacebookImportService,
    @Inject(CatalogueRequest) private readonly request: CatalogueRequest,
  ) {}

  @Get()
  @RequirePermission(Permission.ProductsRead)
  @ResponseMessage('FacebookImportRetrieved')
  @ApiOperation({
    summary:
      "The import card: the page, the AI's terms for this shop, the open or latest import (FC-20)",
  })
  @ZodResponse({ type: FacebookImportPageDto })
  page(@Req() request: DashboardRequest): Promise<FacebookImportPageView> {
    return this.imports.page(this.request.tenantIdOf(request));
  }

  @Get('estimate')
  @RequirePermission(Permission.ProductsManage)
  @ResponseMessage('FacebookImportEstimated')
  @ApiOperation({
    summary: 'What an import of this period would bring, take in storage and cost (FC-20, FC-65)',
  })
  @ZodResponse({ type: FacebookImportEstimateDto })
  estimate(
    @Query(new ZodValidationPipe(FacebookImportEstimateQueryDto.schema))
    query: FacebookImportEstimateQueryDto,
    @Req() request: DashboardRequest,
  ): Promise<FacebookImportEstimateView> {
    return this.imports.estimate(this.request.tenantIdOf(request), query.periodDays);
  }

  @Post()
  @RequirePermission(Permission.ProductsManage)
  @SetupRefused()
  @ResponseMessage('FacebookImportStarted')
  @ApiOperation({
    summary: 'Start an import of the page’s posts; in the activity log (FC-20, FC-21)',
  })
  @ApiBody({ type: FacebookImportStartDto })
  @ZodResponse({ type: FacebookImportRunDto })
  async start(
    @Body(new ZodValidationPipe(FacebookImportStartDto.schema)) body: FacebookImportStartDto,
    @Req() request: DashboardRequest,
  ): Promise<FacebookImportRunView> {
    return this.imports.start(
      this.request.tenantIdOf(request),
      body,
      this.request.actorOf(request),
      await this.request.holds(request, Permission.BalanceManage),
    );
  }

  @Get('drafts')
  @RequirePermission(Permission.ProductsRead)
  @ResponseMessage('FacebookDraftsListed')
  @ApiOperation({ summary: 'The drafts waiting for a price, newest first (FC-25, FC-27)' })
  @ZodResponse({ type: FacebookDraftListDto })
  drafts(@Req() request: DashboardRequest): Promise<FacebookDraftView[]> {
    return this.imports.drafts(this.request.tenantIdOf(request));
  }

  @Get('products')
  @RequirePermission(Permission.ProductsRead)
  @ResponseMessage('FacebookProductsListed')
  @ApiOperation({
    summary: 'The products that came from the page, for the Products list’s mark (FC-35)',
  })
  @ZodResponse({ type: FacebookProductIdsDto })
  async products(@Req() request: DashboardRequest): Promise<{ productIds: string[] }> {
    return { productIds: await this.imports.fromFacebook(this.request.tenantIdOf(request)) };
  }

  @Get('products/:productId')
  @RequirePermission(Permission.ProductsRead)
  @ResponseMessage('FacebookProductMarksRetrieved')
  @ApiOperation({
    summary: 'Whether a product came from a post, and its "AI-এর সাজেশন" fields (FC-35, FC-37)',
  })
  @ZodResponse({ type: FacebookProductMarksDto })
  marks(
    @Param('productId') productId: string,
    @Req() request: DashboardRequest,
  ): Promise<FacebookProductMarks> {
    return this.imports.marks(
      this.request.tenantIdOf(request),
      this.request.idOf(productId, 'ProductNotFound'),
    );
  }

  @Post('posts/:postId/price')
  @RequirePermission(Permission.ProductsManage)
  @SetupRefused()
  @ResponseMessage('FacebookDraftPriced')
  @ApiOperation({ summary: 'A draft given its price and name, made a live product (FC-27, FC-72)' })
  @ApiBody({ type: FacebookImportPriceDto })
  @ZodResponse({ type: FacebookProductIdDto })
  async price(
    @Param('postId') postId: string,
    @Body(new ZodValidationPipe(FacebookImportPriceDto.schema)) body: FacebookImportPriceDto,
    @Req() request: DashboardRequest,
  ): Promise<{ productId: string }> {
    return this.imports.price(
      this.request.tenantIdOf(request),
      postId,
      body,
      this.request.actorOf(request),
      await this.request.holds(request, Permission.BalanceManage),
    );
  }

  @Post('posts/:postId/product')
  @HttpCode(200)
  @RequirePermission(Permission.ProductsManage)
  @SetupRefused()
  @ResponseMessage('FacebookPostBroughtIn')
  @ApiOperation({
    summary: '"এটা প্রোডাক্ট": a post left out brought in as a hidden draft (FC-22, FC-55)',
  })
  @ZodResponse({ type: OkDto })
  async asProduct(
    @Param('postId') postId: string,
    @Req() request: DashboardRequest,
  ): Promise<{ ok: true }> {
    await this.imports.asProduct(
      this.request.tenantIdOf(request),
      postId,
      this.request.actorOf(request),
    );
    return { ok: true };
  }

  @Get('runs/:runId')
  @RequirePermission(Permission.ProductsRead)
  @ResponseMessage('FacebookImportRetrieved')
  @ApiOperation({ summary: "One import's progress or summary (FC-21, FC-26)" })
  @ZodResponse({ type: FacebookImportRunDto })
  run(
    @Param('runId') runId: string,
    @Req() request: DashboardRequest,
  ): Promise<FacebookImportRunView> {
    return this.imports.run(this.request.tenantIdOf(request), this.runIdOf(runId));
  }

  @Get('runs/:runId/skipped')
  @RequirePermission(Permission.ProductsRead)
  @ResponseMessage('FacebookSkippedListed')
  @ApiOperation({ summary: 'The posts one import left out, with their reasons (FC-22, FC-55)' })
  @ZodResponse({ type: FacebookSkippedListDto })
  skipped(
    @Param('runId') runId: string,
    @Req() request: DashboardRequest,
  ): Promise<FacebookSkippedView[]> {
    return this.imports.skipped(this.request.tenantIdOf(request), this.runIdOf(runId));
  }

  @Post('runs/:runId/resume')
  @HttpCode(200)
  @RequirePermission(Permission.ProductsManage)
  @SetupRefused()
  @ResponseMessage('FacebookImportResumed')
  @ApiOperation({ summary: '"আবার শুরু": a stopped or paused import goes on (FC-32, FC-64)' })
  @ZodResponse({ type: FacebookImportRunDto })
  resume(
    @Param('runId') runId: string,
    @Req() request: DashboardRequest,
  ): Promise<FacebookImportRunView> {
    return this.imports.resume(this.request.tenantIdOf(request), this.runIdOf(runId));
  }

  @Post('runs/:runId/without-ai')
  @HttpCode(200)
  @RequirePermission(Permission.ProductsManage)
  @SetupRefused()
  @ResponseMessage('FacebookImportResumed')
  @ApiOperation({
    summary: '"AI ছাড়া বাকিগুলো আনুন": the rest of a paused import by the rules, free (FC-64)',
  })
  @ZodResponse({ type: FacebookImportRunDto })
  withoutAi(
    @Param('runId') runId: string,
    @Req() request: DashboardRequest,
  ): Promise<FacebookImportRunView> {
    return this.imports.withoutAi(this.request.tenantIdOf(request), this.runIdOf(runId));
  }

  @Get('runs/:runId/undo')
  @RequirePermission(Permission.ProductsManage)
  @ResponseMessage('FacebookImportRetrieved')
  @ApiOperation({
    summary: 'What undoing this import will delete and keep, for the confirm sheet (FC-28)',
  })
  @ZodResponse({ type: FacebookUndoPreviewDto })
  undoPreview(
    @Param('runId') runId: string,
    @Req() request: DashboardRequest,
  ): Promise<FacebookUndoPreview> {
    return this.imports.undoPreview(this.request.tenantIdOf(request), this.runIdOf(runId));
  }

  @Post('runs/:runId/undo')
  @HttpCode(200)
  @RequirePermission(Permission.ProductsManage)
  @SetupRefused()
  @ResponseMessage('FacebookImportUndoDone')
  @ApiOperation({
    summary:
      'Undo: the products and drafts the import made are deleted with their media; one with an order is kept ' +
      '(FC-28); in the activity log',
  })
  @ZodResponse({ type: FacebookUndoResultDto })
  undo(
    @Param('runId') runId: string,
    @Req() request: DashboardRequest,
  ): Promise<FacebookUndoResult> {
    return this.imports.undo(
      this.request.tenantIdOf(request),
      this.runIdOf(runId),
      this.request.actorOf(request),
    );
  }

  private runIdOf(raw: string): string {
    return this.request.idOf(raw, 'FacebookImportNotFound');
  }
}
