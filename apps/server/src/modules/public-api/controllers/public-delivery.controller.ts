import { orderQuantityRuleSchema } from '../../../common/quantity-rule-dto';
import { Body, Controller, Get, HttpCode, Inject, Post, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { createZodDto, ZodResponse } from 'nestjs-zod';
import { z } from 'zod';
import {
  PaymentPolicy,
  SAMPLE_PREVIEW_HEADER,
  StockState,
  deliveryEstimateSchema,
  type DeliveryEstimateInput,
  DeliveryFreeBy,
} from '@lytronix/validators';
import { TakesOrders } from '../../../common/decorators/public-api';
import { headerValue } from '../../../common/http';
import { resolveLanguage } from '../../../common/i18n/accept-language';
import { ResponseMessage } from '../../../common/decorators/response-message';
import { ZodValidationPipe } from '../../../common/pipes/validation.pipe';
import { LocationService } from '../../delivery/services/location.service';
import type { LocationsView } from '../../delivery/types/delivery';
import { OrderPricing, type DeliveryEstimate } from '../../orders/services/order-pricing';
import { taxLineSchema } from '../../team/dto/orders.dto';
import { SamplePreviews } from '../../samples/services/sample-previews';
import type { PublicApiRequest } from '../guards/public-key.guard';
import { unnamedAddOnsFor } from '../services/unnamed-add-ons';
import { PublicApi } from './public-shop.controller';

const bilingual = z.object({ en: z.string(), bn: z.string() });
const thana = z.object({
  id: z.number(),
  nameEn: z.string(),
  nameBn: z.string(),
  cityCode: z.string().nullable(),
});
export class PublicLocationsDto extends createZodDto(
  z.object({
    cities: z.array(z.object({ code: z.string(), nameEn: z.string(), nameBn: z.string() })),
    zillas: z.array(
      z.object({ id: z.number(), nameEn: z.string(), nameBn: z.string(), thanas: z.array(thana) }),
    ),
  }),
) {}
export class DeliveryEstimateBodyDto extends createZodDto(deliveryEstimateSchema) {}
export class DeliveryEstimateDto extends createZodDto(
  z.object({
    lines: z.array(
      z.object({
        variantId: z.string(),
        onSale: z.boolean(),
        price: z.string().nullable(),
        stockState: z.enum(StockState).nullable(),
        available: z.boolean(),
        itemTotal: z.string().nullable(),
        advance: z.string().nullable(),
        paymentPolicy: z.enum(PaymentPolicy).nullable(),
        choicesFit: z.boolean(),
        ruleDiscount: z.string().nullable(),
      }),
    ),
    subtotal: z.string(),
    zone: z
      .object({ id: z.string(), name: bilingual, charge: z.string(), noDelivery: z.boolean() })
      .nullable(),
    deliveryCharge: z.string().nullable(),
    range: z.object({ from: z.string(), to: z.string() }).nullable(),
    deliverable: z.boolean(),
    notDeliveredHere: z.array(z.string()),
    taxes: z.array(taxLineSchema),
    advance: z.string().nullable(),
    // QUANTITY-DISCOUNT-DESIGN QD-10, QD-35: each product's rule (met or short, its cut), and delivery made free.
    quantityRules: z.array(orderQuantityRuleSchema),
    freeDelivery: z.boolean(),
    deliveryWaived: z.string(),
    deliveryFreeBy: z.enum(DeliveryFreeBy).nullable(),
  }),
) {}

// CUS-08, SFT-20, LND-08 (D4-9), pulled forward from Phase 4 Slice 4.2 for the storefront (agreed 2026-10-29): the
// canonical thana list, and what delivering a cart's items to a thana would cost, priced by the one function an order
// is priced by.
@ApiTags('Public API')
@Controller('public')
@PublicApi()
export class PublicDeliveryController {
  constructor(
    @Inject(LocationService) private readonly locations: LocationService,
    @Inject(OrderPricing) private readonly pricing: OrderPricing,
    @Inject(SamplePreviews) private readonly samples: SamplePreviews,
  ) {}

  @TakesOrders()
  @Get('locations')
  @ResponseMessage('LocationsListed')
  @ApiOperation({ summary: 'The canonical zillas, cities and thanas every address uses (CUS-08)' })
  @ZodResponse({ type: PublicLocationsDto })
  list(): Promise<LocationsView> {
    return this.locations.list();
  }

  @TakesOrders()
  @Post('delivery-estimate')
  @HttpCode(200)
  @ResponseMessage('DeliveryEstimated')
  @ApiOperation({
    summary:
      "These items as they stand now, and what their delivery would cost to a thana, or the range across the shop's zones before one is chosen (SFT-20, ORD-06a)",
  })
  @ZodResponse({ type: DeliveryEstimateDto })
  async estimate(
    @Body(new ZodValidationPipe(DeliveryEstimateBodyDto.schema)) body: DeliveryEstimateInput,
    @Req() request: PublicApiRequest,
  ): Promise<DeliveryEstimate> {
    const shop = request.apiShop;
    if (!shop) throw new Error('the public key guard names the shop');
    // ONBOARDING-FLOW-DESIGN §7.2: in the seller's preview its sample products are priced as any product is; anywhere
    // else a sample's ID is a variant the shop doesn't have.
    const set = await this.samples.samplesOf(
      shop.row.id,
      headerValue(request.headers[SAMPLE_PREVIEW_HEADER]) ?? null,
    );
    const language = resolveLanguage(headerValue(request.headers['accept-language']));
    return this.pricing.estimate(
      shop.row.id,
      body,
      set === null ? undefined : this.samples.orderable(set, body.items, language),
      unnamedAddOnsFor(request.apiKey),
    );
  }
}
