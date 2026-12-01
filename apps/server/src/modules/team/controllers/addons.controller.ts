import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import { AddonKind, Permission } from '@lytronix/validators';
import { LytroReceipts } from '../../lytro-receipts/services/lytro-receipts';
import { AddressReads } from '../../address-reads/services/address-reads';
import { ApiError } from '../../../common/api-error';
import { ClientIp } from '../../../common/client-ip';
import { Dashboard } from '../../../common/decorators/dashboard';
import { RequirePermission } from '../../../common/decorators/require-permission';
import { ResponseMessage } from '../../../common/decorators/response-message';
import { IdempotencyInterceptor } from '../../../common/idempotency/idempotency.interceptor';
import { ZodValidationPipe } from '../../../common/pipes/validation.pipe';
import { AddonPackService } from '../../billing/services/addon-pack.service';
import { AddonPurchaseService } from '../../billing/services/addon-purchase.service';
import type {
  AddonOffer,
  AddonPriceView,
  AddonPurchaseResult,
  AddonQuote,
  ShopAddons,
  ShopPack,
} from '../../billing/types/addon';
import { DashboardGuard, type DashboardRequest } from '../../identity/guards/dashboard.guard';
import { PaymentEvidence } from '../../payment-evidence/services/payment-evidence';
import { SessionGuard } from '../../identity/guards/session.guard';
import { PermissionGuard } from '../guards/permission.guard';
import {
  AddonOfferListDto,
  AddonPriceDto,
  AddonPurchaseResultDto,
  AddonQuoteDto,
  ShopAddonsDto,
  ShopPackListDto,
} from '../dto/addons-response.dto';
import {
  AddonPriceQueryDto,
  BuyPacksDto,
  ConfirmAddonDto,
  QuoteAddonDto,
  SetAddonRenewalDto,
  SetPackAutoBuyDto,
} from '../dto/billing.dto';
import { SetupRefused } from '../../../common/decorators/setup-refused';

// PLN-13, PLN-14, BRN-05: a shop's add-ons -- what is for sale and at what price, buying one from the balance, and
// what the shop has now. Paying by wallet follows in Slice 10a.2.
/** The shop's add-ons as its routes answer them, each with an allowance's uses left (Slice 7.7). */
type ShopAddonsWithUses = ShopAddons & {
  addons: (ShopAddons['addons'][number] & { usesLeft: number | null })[];
};

@ApiTags('Add-ons')
@Controller('addons')
// OPERATOR-CREATED-SHOPS-PLAN CS-5: only the shop's owner changes this; a Lytro setup session is refused.
@SetupRefused()
@Dashboard({})
@UseGuards(SessionGuard, DashboardGuard, PermissionGuard)
export class AddonsController {
  constructor(
    @Inject(PaymentEvidence) private readonly evidence: PaymentEvidence,
    @Inject(LytroReceipts) private readonly lytroReceipts: LytroReceipts,
    @Inject(AddonPurchaseService) private readonly addons: AddonPurchaseService,
    @Inject(AddonPackService) private readonly packs: AddonPackService,
    @Inject(ClientIp) private readonly clientIp: ClientIp,
    @Inject(AddressReads) private readonly reads: AddressReads,
  ) {}

  @Get()
  @RequirePermission(Permission.PaymentsRead)
  @ResponseMessage('AddonsListed')
  @ApiOperation({ summary: 'List the add-ons for sale, each priced to the period end' })
  @ZodResponse({ type: AddonOfferListDto })
  offers(@Req() request: DashboardRequest): Promise<AddonOffer[]> {
    return this.addons.offers(this.tenantIdOf(request));
  }

  @Get('price')
  @RequirePermission(Permission.PaymentsRead)
  @ResponseMessage('AddonPriced')
  @ApiOperation({ summary: 'What any quantity of one add-on costs now, held nowhere (PLN-14)' })
  @ZodResponse({ type: AddonPriceDto })
  price(
    @Query(new ZodValidationPipe(AddonPriceQueryDto.schema)) query: AddonPriceQueryDto,
    @Req() request: DashboardRequest,
  ): Promise<AddonPriceView> {
    return this.addons.price(this.tenantIdOf(request), query);
  }

  @Get('mine')
  @RequirePermission(Permission.PaymentsRead)
  @ResponseMessage('ShopAddonsRetrieved')
  @ApiOperation({ summary: "The shop's active add-ons and its brand identity entitlement" })
  @ZodResponse({ type: ShopAddonsDto })
  async mine(@Req() request: DashboardRequest): Promise<ShopAddonsWithUses> {
    const tenantId = this.tenantIdOf(request);
    return this.withUsesLeft(tenantId, await this.addons.mine(tenantId));
  }

  @Post('quote')
  @RequirePermission(Permission.PaymentsManage)
  @ResponseMessage('AddonQuoted')
  @ApiOperation({ summary: 'Quote an add-on for the rest of the period' })
  @ZodResponse({ type: AddonQuoteDto })
  quote(
    @Body(new ZodValidationPipe(QuoteAddonDto.schema)) body: QuoteAddonDto,
    @Req() request: DashboardRequest,
  ): Promise<AddonQuote> {
    return this.addons.quote(this.tenantIdOf(request), body);
  }

  @Post('purchase')
  @UseInterceptors(IdempotencyInterceptor)
  @RequirePermission(Permission.PaymentsManage)
  @ResponseMessage('AddonPurchased')
  @ApiOperation({
    summary: 'Pay a quoted add-on from the balance, or submit a wallet payment for review',
  })
  @ZodResponse({ type: AddonPurchaseResultDto })
  async purchase(
    @Body(new ZodValidationPipe(ConfirmAddonDto.schema)) body: ConfirmAddonDto,
    @Req() request: DashboardRequest,
  ): Promise<AddonPurchaseResult> {
    const tenantId = this.tenantIdOf(request);
    if (body.method === 'balance') {
      return this.addons.confirmFromBalance(
        body.paymentId,
        tenantId,
        this.clientIp.resolve(request),
      );
    }
    if (!body.transactionId || !body.senderNumber || body.amountPaid === undefined) {
      throw new ApiError('validation_error', 'TransactionIdRequired', {});
    }
    const { transactionId, senderNumber, amountPaid } = body;
    const payment = await this.evidence.withKept(
      { tenantId, uploader: 'seller' },
      body.evidenceKey,
      async (evidenceId) =>
        this.lytroReceipts.afterSubmit(
          await this.addons.submitWalletPayment(body.paymentId, tenantId, {
            transactionId,
            senderNumber,
            amountPaid: amountPaid.toFixed(2),
            evidenceId,
          }),
        ),
    );
    return { payment, invoice: null };
  }

  @Post('packs')
  @UseInterceptors(IdempotencyInterceptor)
  @RequirePermission(Permission.PaymentsManage)
  @ResponseMessage('AddonPurchased')
  @ApiOperation({ summary: 'Buy request packs from the balance, at once' })
  @ZodResponse({ type: AddonPurchaseResultDto })
  buyPacks(
    @Body(new ZodValidationPipe(BuyPacksDto.schema)) body: BuyPacksDto,
    @Req() request: DashboardRequest,
  ): Promise<AddonPurchaseResult> {
    return this.packs.buy(this.tenantIdOf(request), body, this.clientIp.resolve(request));
  }

  @Patch('auto-buy')
  @RequirePermission(Permission.PaymentsManage)
  @ResponseMessage('PackAutoBuyUpdated')
  @ApiOperation({ summary: 'Switch auto-buy of request packs on or off' })
  @ZodResponse({ type: ShopPackListDto })
  setAutoBuy(
    @Body(new ZodValidationPipe(SetPackAutoBuyDto.schema)) body: SetPackAutoBuyDto,
    @Req() request: DashboardRequest,
  ): Promise<ShopPack[]> {
    return this.packs.setAutoBuy(this.tenantIdOf(request), body, this.clientIp.resolve(request));
  }

  @Patch('mine/:id')
  @RequirePermission(Permission.PaymentsManage)
  @ResponseMessage('AddonRenewalUpdated')
  @ApiOperation({ summary: 'Switch an add-on’s renewal on or off' })
  @ZodResponse({ type: ShopAddonsDto })
  async setRenewal(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(SetAddonRenewalDto.schema)) body: SetAddonRenewalDto,
    @Req() request: DashboardRequest,
  ): Promise<ShopAddonsWithUses> {
    const tenantId = this.tenantIdOf(request);
    const mine = await this.addons.setRenewal(
      tenantId,
      id,
      body.renews,
      this.clientIp.resolve(request),
    );
    return this.withUsesLeft(tenantId, mine);
  }

  /** PLN-20 (Slice 7.7): an allowance shows the uses it still has; any other add-on, none. */
  private async withUsesLeft(tenantId: string, mine: ShopAddons): Promise<ShopAddonsWithUses> {
    const allowances = await this.reads.allowances(tenantId);
    const left = new Map(allowances.map((allowance) => [allowance.purchaseId, allowance.left]));
    return {
      ...mine,
      addons: mine.addons.map((addon) => ({
        ...addon,
        usesLeft: addon.kind === AddonKind.Allowance ? (left.get(addon.id) ?? 0) : null,
      })),
    };
  }

  private tenantIdOf(request: DashboardRequest): string {
    const tenant = request.tenant;
    if (!tenant) {
      throw new ApiError('forbidden', 'CreateShopToContinue', { next: 'create-shop' });
    }
    return tenant.id;
  }
}
