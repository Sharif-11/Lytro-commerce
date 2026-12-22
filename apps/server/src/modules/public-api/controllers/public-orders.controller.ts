import { orderQuantityRuleSchema } from '../../../common/quantity-rule-dto';
import { Body, Controller, Get, Inject, Param, Post, Req, Res } from '@nestjs/common';
import { ApiBody, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { createZodDto, ZodResponse } from 'nestjs-zod';
import { z } from 'zod';
import {
  AttributeDataType,
  type OrderAccess,
  OrderStatus,
  PaymentSessionState,
  SAMPLE_PREVIEW_HEADER,
  publicOrderSchema,
  StockUnit,
  type PublicOrderInput,
  type TenantState,
  coercedDateField,
} from '@lytronix/validators';
import { ApiError } from '../../../common/api-error';
import { ClientIp } from '../../../common/client-ip';
import { ServedWhilePaused, TakesOrders } from '../../../common/decorators/public-api';
import { ResponseMessage } from '../../../common/decorators/response-message';
import { headerValue, type HttpResponse } from '../../../common/http';
import { resolveLanguage } from '../../../common/i18n/accept-language';
import { apiKeyCaller, requestHashOf } from '../../../common/idempotency/idempotency.service';
import { ZodValidationPipe } from '../../../common/pipes/validation.pipe';
import { contactHidden, trackingShowsShopPhone } from '../../fair-use/services/fair-use-rules';
import { FairUseSwitch } from '../../fair-use/services/fair-use-switch';
import { OrderPricing } from '../../orders/services/order-pricing';
import { OrderTracking } from '../../orders/services/order-tracking';
import type { TrackedOrderView } from '../../orders/types/orders';
import { TenantService } from '../../tenancy/services/tenant.service';
import type { PublicApiRequest } from '../guards/public-key.guard';
import { OrderLimits } from '../services/order-limits';
import { PaymentSessions } from '../../payment-sessions/services/payment-sessions';
import { SamplePreviews } from '../../samples/services/sample-previews';
import { PublicOrderService } from '../services/public-order.service';
import { MetaShopEvents } from '../services/meta-shop-events';
import { API_CLOCK } from '../tokens';
import { openedPaymentSchema, taxLineSchema } from '../../team/dto/orders.dto';
import { PublicApi } from './public-shop.controller';
import type { CreatedShopPublicFlags } from '../ports/created-shop-flags';
import { CREATED_SHOP_PUBLIC_FLAGS } from '../tokens';

// ORD-02: the route a shopper's order is made at, as its idempotency key is scoped to it (D4-8).
const PLACE_PATH = '/v1/orders';
// ORD-05: a tracking ID's form; anything else is not one.
const TRACKING_ID = /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/;

const itemSchema = z.object({
  variantId: z.string().nullable(),
  productName: z.string(),
  attributes: z.array(
    z.object({
      name: z.string(),
      value: z.string(),
      dataType: z.enum(AttributeDataType),
      unitKind: z.string().nullable(),
      variantDefining: z.boolean(),
    }),
  ),
  // ATR-20 (PD-6): the photo the line was ordered with.
  thumbnail: z.string().nullable(),
  quantity: z.string(),
  stockUnit: z.enum(StockUnit),
  unitPrice: z.string(),
  itemTotal: z.string(),
  // QD-17: its share of its product's rule cut, already off `itemTotal`.
  ruleDiscount: z.string(),
  modifiers: z.array(
    z.object({ groupName: z.string(), optionName: z.string(), priceChange: z.string() }),
  ),
});
const totals = {
  subtotal: z.string(),
  deliveryCharge: z.string(),
  discount: z.string(),
  grandTotal: z.string(),
  codAmount: z.string(),
  taxes: z.array(taxLineSchema),
  // QUANTITY-DISCOUNT-DESIGN QD-17: each cut and the free delivery, as checkout showed them.
  quantityRules: z.array(orderQuantityRuleSchema),
  deliveryWaived: z.string(),
};
export class PublicOrderBodyDto extends createZodDto(publicOrderSchema) {}
export class PlacedOrderDto extends createZodDto(
  z.object({
    orderNumber: z.string(),
    trackingId: z.string(),
    status: z.enum(OrderStatus),
    createdAt: coercedDateField(),
    items: z.array(itemSchema),
    ...totals,
    purchaseEventId: z.string(),
    payment: openedPaymentSchema.nullable(),
  }),
) {}
export class TrackedOrderDto extends createZodDto(
  z.object({
    orderNumber: z.string(),
    trackingId: z.string(),
    status: z.enum(OrderStatus),
    timeline: z.array(
      z.object({
        step: z.enum(['placed', 'confirmed', 'shipped', 'delivered', 'cancelled']),
        at: coercedDateField(),
      }),
    ),
    items: z.array(
      itemSchema.extend({
        captured: z.array(z.object({ name: z.string(), value: z.string() })),
        components: z.array(
          z.object({
            productName: z.string(),
            attributes: itemSchema.shape.attributes,
            quantity: z.string(),
          }),
        ),
      }),
    ),
    ...totals,
    due: z.string(),
    courier: z
      .object({
        name: z.string().nullable(),
        trackingCode: z.string().nullable(),
        trackingLink: z.string().nullable(),
      })
      .nullable(),
    courierMessage: z
      .object({ en: z.string().nullable(), bn: z.string().nullable(), at: coercedDateField() })
      .nullable(),
    // Slice 6.7: the courier says the parcel is going back to the shop.
    courierReturning: z.boolean(),
    payment: openedPaymentSchema.extend({ state: z.enum(PaymentSessionState) }).nullable(),
    // PFQ-5: a pay-as-you-go shop's phone, for this order's tracking page once the seller has seen the shopper's phone.
    shopPhone: z.string().nullable(),
  }),
) {}

// ORD-02, ORD-17, ORD-21, RTE-06, RTE-08 (Phase 4 Slice 4.2): a shopper's cash-on-delivery order, placed once per
// Idempotency-Key, and its tracking by ID. Both sit behind the public key's gate; each has its own per-minute windows.
@ApiTags('Public API')
@Controller('public')
@PublicApi()
export class PublicOrdersController {
  constructor(
    @Inject(PublicOrderService) private readonly orders: PublicOrderService,
    @Inject(OrderTracking) private readonly tracking: OrderTracking,
    @Inject(OrderLimits) private readonly limits: OrderLimits,
    @Inject(ClientIp) private readonly clientIp: ClientIp,
    @Inject(API_CLOCK) private readonly clock: () => Date,
    @Inject(PaymentSessions) private readonly sessions: PaymentSessions,
    @Inject(FairUseSwitch) private readonly fairUse: FairUseSwitch,
    @Inject(TenantService) private readonly tenants: TenantService,
    @Inject(CREATED_SHOP_PUBLIC_FLAGS) private readonly createdShops: CreatedShopPublicFlags,
    @Inject(SamplePreviews) private readonly samples: SamplePreviews,
    @Inject(OrderPricing) private readonly pricing: OrderPricing,
    @Inject(MetaShopEvents) private readonly metaEvents: MetaShopEvents,
  ) {}

  @TakesOrders()
  @Post('orders')
  @ResponseMessage('OrderCreated')
  @ApiOperation({
    summary:
      "A shopper's order; it holds its stock and runs once per Idempotency-Key. Cash on delivery starts pending; an order needing an advance starts unverified with its payment page (ORD-02, ORD-21, PAY-01)",
  })
  @ApiHeader({ name: 'Idempotency-Key', required: true })
  @ApiBody({ type: PublicOrderBodyDto })
  @ZodResponse({ type: PlacedOrderDto })
  async place(
    @Body(new ZodValidationPipe(PublicOrderBodyDto.schema)) body: PublicOrderInput,
    @Req() request: PublicApiRequest,
    @Res({ passthrough: true }) response: HttpResponse,
  ): Promise<PlacedOrderDto> {
    const shop = request.apiShop;
    const key = request.apiKey;
    if (!shop || !key) throw new Error('the public key guard names the shop and its key');
    const idempotencyKey = headerValue(request.headers['idempotency-key']);
    if (!idempotencyKey)
      throw new ApiError('idempotency_key_required', 'IdempotencyKeyRequired', {});
    const tenantId = shop.row.id;
    // OPERATOR-CREATED-SHOPS-PLAN CS-10: a shop Lytro created takes no order until its seller first signs in.
    if ((await this.createdShops.flags(tenantId)).ordersPaused) {
      throw new ApiError('tenant_offline', 'OrdersOpenSoon', { ordersPaused: true });
    }
    await this.limits.admitOrder(shop, request, this.clock());
    // ONBOARDING-FLOW-DESIGN §7.2 (the owner, 2026-11-30): in the seller's preview, an order of sample products alone
    // ends like a real one and saves nothing -- no order, message, Pixel or Conversions API event, stock or fraud
    // check; a cart mixing them with the shop's own products orders the shop's own, the samples dropped unsaid. It
    // meets the same limits first, so a preview can't be used to try more orders than a shopper may.
    const set = await this.samples.samplesOf(
      tenantId,
      headerValue(request.headers[SAMPLE_PREVIEW_HEADER]) ?? null,
    );
    if (set !== null && this.samples.onlySamples(set, body.items)) {
      const language = resolveLanguage(headerValue(request.headers['accept-language']));
      const priced = await this.pricing.estimate(
        tenantId,
        { locationId: body.locationId, deliveryChoice: body.deliveryChoice, items: body.items },
        this.samples.orderable(set, body.items, language),
      );
      return this.samples.placedOf(set, body.items, priced, language);
    }
    const order =
      set === null ? body : { ...body, items: this.samples.withoutSamples(set, body.items) };
    const placed = await this.orders.place(
      shop,
      order,
      key,
      this.clientIp.resolve(request),
      {
        scope: { tenantId, caller: apiKeyCaller(key.id) },
        key: idempotencyKey,
        path: PLACE_PATH,
        requestHash: requestHashOf(order),
      },
      // MO-1: what Meta matches the buyer by, for a shop that tells Meta of its orders.
      this.metaEvents.shopperOf(request),
    );
    if (!placed.replayed) return placed.order;
    response.setHeader('Idempotent-Replay', 'true');
    // The first answer, as it was sent; the response schema reads it again on the way out.
    return placed.body as PlacedOrderDto;
  }

  @Get('track/:trackingId')
  @ServedWhilePaused()
  @ResponseMessage('OrderTracked')
  @ApiOperation({
    summary:
      "An order by its tracking ID: status, timeline, items, totals and, once shipped, its courier -- never the customer's address or phone (ORD-17)",
  })
  @ZodResponse({ type: TrackedOrderDto })
  async track(
    @Param('trackingId') trackingId: string,
    @Req() request: PublicApiRequest,
  ): Promise<TrackedOrderView> {
    const shop = request.apiShop;
    if (!shop) throw new Error('the public key guard names the shop');
    const now = this.clock();
    await this.limits.admitTracking(shop, request, now);
    const id = trackingId.toUpperCase();
    if (!TRACKING_ID.test(id)) throw new ApiError('not_found', 'OrderNotFound', {});
    const tracked = await this.tracking.track(shop.row.id, id);
    // Slice 5.2: an unverified order's open payment, so the shopper can go back to it.
    const payment = await this.sessions.ofTracked(shop.row.id, id, now);
    return {
      ...tracked.view,
      payment,
      shopPhone: await this.shopPhoneFor(shop.row, tracked.access),
    };
  }

  /** PFQ-5: the shop's phone a tracking page may show where its storefront hides it (PF-40); null everywhere else. */
  private async shopPhoneFor(
    shop: { id: string; state: TenantState },
    access: OrderAccess,
  ): Promise<string | null> {
    const hidden = contactHidden(await this.fairUse.isOn(), shop.state);
    if (!trackingShowsShopPhone(hidden, access)) return null;
    const contact = await this.tenants.runStandalone((tx) =>
      this.tenants.findContactDetails(tx, shop.id),
    );
    return contact?.contactPhone ?? null;
  }
}
