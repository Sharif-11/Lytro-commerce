import {
  applyDecorators,
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { createZodDto, ZodResponse } from 'nestjs-zod';
import { z } from 'zod';
import {
  type MetaBrowserEventInput,
  metaBrowserEventSchema,
  orderDraftSchema,
  type OrderDraftInput,
  publicShopQuerySchema,
  SAMPLE_PREVIEW_HEADER,
  visitBeaconSchema,
  type VisitBeaconInput,
} from '@lytronix/validators';
import { ClientIp } from '../../../common/client-ip';
import { StorefrontShopper } from '../../../common/storefront-shopper';
import { VisitCounter, type VisitAnswer } from '../../visits/services/visit-counter';
import { VisitMarkers } from '../../visits/services/visit-markers';
import { IncompleteOrders } from '../../orders/services/incomplete-orders';
import { liveBrandSchema } from '../../../common/dto/brand.dto';
import { imageViewSchema } from '../../../common/dto/media-views.dto';
import { publicStorefrontSchema } from '../../../common/dto/storefront.dto';
import { headerValue, type HttpResponse } from '../../../common/http';
import { ZodValidationPipe } from '../../../common/pipes/validation.pipe';
import { PublicApiRoute, ServedWhilePaused } from '../../../common/decorators/public-api';
import { contactHidden, storefrontPaused } from '../../fair-use/services/fair-use-rules';
import { FairUseSwitch } from '../../fair-use/services/fair-use-switch';
import { ResponseMessage } from '../../../common/decorators/response-message';
import { BrandService } from '../../brand/services/brand.service';
import { DeliveryZoneService } from '../../delivery/services/delivery-zone.service';
import { MediaService } from '../../media/services/media.service';
import { StorefrontDesignService } from '../../storefront-design/services/storefront-design.service';
import { TenantService } from '../../tenancy/services/tenant.service';
import { PublicKeyGuard, type PublicApiRequest } from '../guards/public-key.guard';
import { OkDto } from '../../../common/dto/ok.dto';
import type { CreatedShopPublicFlags } from '../ports/created-shop-flags';
import { CREATED_SHOP_PUBLIC_FLAGS } from '../tokens';
import { AdTrackingService } from '../services/ad-tracking.service';
import { MetaShopEvents } from '../services/meta-shop-events';
import type { PublicShopView } from '../types/public-api';

/** MO-1: a shopper's browser event, copied to the shop's Meta pixel. */
class MetaBrowserEventDto extends createZodDto(metaBrowserEventSchema) {}

/** API-05, API-14: a public API route: on the API host at /v1/..., behind a public key and its limits. */
export const PublicApi = (): ClassDecorator & MethodDecorator =>
  applyDecorators(PublicApiRoute(), UseGuards(PublicKeyGuard));

const publicShopViewSchema = z.object({
  name: z.string(),
  // PYG-25 (PF-13, PF-35): a pay-as-you-go shop's storefront paused until it activates.
  paused: z.boolean(),
  // OPERATOR-CREATED-SHOPS-PLAN CS-10, CS-9, CS-11: a shop Lytro created, until its seller first signs in: ordering
  // says "শিগগিরই অর্ডার নেওয়া শুরু হবে", search engines are told not to list it, and its opens are counted.
  ordersPaused: z.boolean(),
  hiddenFromSearch: z.boolean(),
  countsOpens: z.boolean(),
  slug: z.string(),
  metaPixelId: z.string().nullable(),
  // BRN-07: the shop's own identity as tokens, for the storefront and the shop's own site; null for Lytro's default.
  brand: liveBrandSchema.nullable(),
  // TEN-16, TEN-30, DLV-01: what the storefront's header, footer and delivery line show.
  logo: z
    .object({ id: z.string(), urls: z.object({ main: z.string(), thumbnail: z.string() }) })
    .nullable(),
  // SB-5: the square icon for the browser tab and the installed app; null to make it from the logo.
  icon: imageViewSchema.nullable(),
  // SB-11 to SB-16: the storefront design, its photos and what it points at resolved.
  design: publicStorefrontSchema,
  // SB-9: what is on sale now, for the announcement that writes itself.
  sale: z.object({ products: z.number(), bestDiscount: z.number() }),
  // SB-32: how many active products the shop has, for the home's "সব প্রোডাক্ট · Nটি".
  productCount: z.number(),
  contact: z.object({
    phone: z.string().nullable(),
    email: z.string().nullable(),
    address: z.string().nullable(),
    // SFT-21 (UI/UX batch 2): where shoppers chat with the shop; added keys, each null when unset.
    whatsapp: z.string().nullable(),
    messenger: z.string().nullable(),
    facebookPage: z.string().nullable(),
  }),
  deliveryZones: z.array(
    z.object({
      id: z.string(),
      name: z.object({ en: z.string(), bn: z.string() }),
      charge: z.string(),
      noDelivery: z.boolean(),
      // STOREFRONT-BUILDER-PLAN BL-10: the home zone, everywhere else, or a zone of the shop's own, for the bar's
      // delivery line ("inside up to ৳70 · outside up to ৳130").
      kind: z.enum(['home', 'fallback', 'other']),
    }),
  ),
  // BL-10: what a kilo over the first adds to any zone's charge; the bar says "up to" only without it (RAT-14).
  extraDeliveryChargePerKg: z.string(),
});
export class PublicShopViewDto extends createZodDto(publicShopViewSchema) {}
export class VisitBeaconDto extends createZodDto(visitBeaconSchema) {}
export class OrderDraftDto extends createZodDto(orderDraftSchema) {}
export class VisitAnswerDto extends createZodDto(
  z.object({ counted: z.boolean(), self: z.boolean() }),
) {}
export class PublicShopQueryDto extends createZodDto(publicShopQuerySchema) {}

// D3-1, API-07: the public API's first route: which shop a public key belongs to. The catalogue's routes sit behind the
// same gate (public-catalogue.controller.ts).
@ApiTags('Public API')
@Controller('public/shop')
@PublicApi()
export class PublicShopController {
  constructor(
    @Inject(AdTrackingService) private readonly adTracking: AdTrackingService,
    @Inject(BrandService) private readonly brand: BrandService,
    @Inject(MediaService) private readonly media: MediaService,
    @Inject(TenantService) private readonly tenants: TenantService,
    @Inject(DeliveryZoneService) private readonly zones: DeliveryZoneService,
    @Inject(StorefrontDesignService) private readonly designs: StorefrontDesignService,
    @Inject(FairUseSwitch) private readonly fairUse: FairUseSwitch,
    @Inject(CREATED_SHOP_PUBLIC_FLAGS) private readonly createdShops: CreatedShopPublicFlags,
    @Inject(MetaShopEvents) private readonly metaEvents: MetaShopEvents,
    @Inject(VisitCounter) private readonly visits: VisitCounter,
    @Inject(StorefrontShopper) private readonly shoppers: StorefrontShopper,
    @Inject(ClientIp) private readonly clientIp: ClientIp,
    @Inject(VisitMarkers) private readonly markers: VisitMarkers,
    @Inject(IncompleteOrders) private readonly incomplete: IncompleteOrders,
  ) {}

  @Get()
  @ServedWhilePaused()
  @ResponseMessage('ShopRetrieved')
  @ApiOperation({
    summary:
      "The shop this public key belongs to: its name, logo, icon, contact details, delivery zones, the Meta Pixel its pages load, its brand identity's tokens and its storefront design; with `preview`, a signed link's draft, never kept by any cache (API-05, API-07, TEN-16, TEN-30, DLV-01, LND-15, BRN-07, SB-5, SB-12, SB-14)",
  })
  @ZodResponse({ type: PublicShopViewDto })
  async shop(
    @Query(new ZodValidationPipe(PublicShopQueryDto.schema)) query: PublicShopQueryDto,
    @Req() request: PublicApiRequest,
    @Res({ passthrough: true }) response: HttpResponse,
  ): Promise<PublicShopView> {
    const shop = request.apiShop;
    if (!shop) throw new Error('the public key guard names the shop');
    const tenantId = shop.row.id;
    const preview = query.preview ?? null;
    // SB-12: a draft is never kept by a browser, Cloudflare or the storefront's own cache.
    if (preview !== null) response.setHeader('Cache-Control', 'no-store');
    const design = await this.designs.live(tenantId, preview);
    const contact = await this.tenants.runStandalone((tx) =>
      this.tenants.findContactDetails(tx, tenantId),
    );
    const delivery = await this.zones.settings(tenantId);
    const fairUseOn = await this.fairUse.isOn();
    const figures = await this.designs.figures(tenantId);
    // PYG-29 (PF-15, PF-40, PFQ-4): a pay-as-you-go storefront shows no phone or email -- its address, Facebook page,
    // WhatsApp and Messenger stay (amended 2026-12-02) -- so the shop can't be used as a catalogue only.
    const hidden = contactHidden(fairUseOn, shop.row.state);
    const created = await this.createdShops.flags(tenantId);
    return {
      name: shop.row.shopName,
      // PYG-25 (PF-13, PF-35): its storefront shows "শিগগিরই আবার চালু হচ্ছে" until it activates.
      paused: storefrontPaused(fairUseOn, shop.row),
      ordersPaused: created.ordersPaused,
      hiddenFromSearch: created.hiddenFromSearch,
      countsOpens: created.countsOpens,
      slug: shop.row.slug,
      metaPixelId: await this.adTracking.pixelOf(tenantId),
      brand: await this.brand.live(tenantId),
      logo: await this.media.logoOf(tenantId),
      icon: await this.media.iconOf(tenantId),
      design,
      sale: figures.sale,
      productCount: figures.productCount,
      contact: {
        phone: hidden ? null : (contact?.contactPhone ?? null),
        email: hidden ? null : (contact?.contactEmail ?? null),
        address: contact?.businessAddress ?? null,
        // Small-fixes batch 4 (the owner, 2026-12-02: "no restriction, its free for everyone"): WhatsApp and Messenger
        // always show, pay-as-you-go included; the phone and email keep PF-15.
        whatsapp: contact?.whatsapp ?? null,
        messenger: contact?.messenger ?? null,
        facebookPage: contact?.facebookPage ?? null,
      },
      deliveryZones: delivery.zones.map((zone) => ({
        id: zone.id,
        name: zone.label,
        charge: zone.charge,
        noDelivery: zone.noDelivery,
        kind: zone.isHome ? 'home' : zone.isFallback ? 'fallback' : 'other',
      })),
      extraDeliveryChargePerKg: delivery.extraDeliveryChargePerKg,
    };
  }

  @Post('meta-events')
  @HttpCode(200)
  @ResponseMessage('Success')
  @ApiOperation({
    summary:
      "A shopper's AddToCart or InitiateCheckout, copied to the shop's own Meta pixel through its Conversions API under the browser's event ID, so Meta counts it once and still hears it when the Pixel is blocked; nothing for a shop that doesn't send server events, or one whose orders are paused (MO-1)",
  })
  @ApiBody({ type: MetaBrowserEventDto })
  @ZodResponse({ type: OkDto })
  async metaEvent(
    @Body(new ZodValidationPipe(MetaBrowserEventDto.schema)) body: MetaBrowserEventInput,
    @Req() request: PublicApiRequest,
  ): Promise<{ ok: true }> {
    const shop = request.apiShop;
    if (!shop) throw new Error('the public key guard names the shop');
    // ONBOARDING-FLOW-DESIGN §7.2: the seller's own preview tells Meta nothing, whatever it holds (the storefront sends
    // none from it; this holds whatever the caller). OPERATOR-CREATED-SHOPS-PLAN CS-10: a shop that takes no order has
    // no cart to tell of.
    if (headerValue(request.headers[SAMPLE_PREVIEW_HEADER]) !== undefined) return { ok: true };
    if (!(await this.createdShops.flags(shop.row.id)).ordersPaused) {
      await this.metaEvents.copy(shop.row.id, body, this.metaEvents.shopperOf(request));
    }
    return { ok: true };
  }

  @Post('visits')
  @HttpCode(200)
  @ServedWhilePaused()
  @ResponseMessage('Success')
  @ApiOperation({
    summary:
      "Counts one page view of the shop's storefront, or one Facebook preview of it, as its own server tells it; never a database write, and nothing about the shopper kept (VISIT-COUNTER-PLAN VC-1 to VC-9)",
  })
  @ZodResponse({ type: VisitAnswerDto })
  visit(
    @Body(new ZodValidationPipe(VisitBeaconDto.schema)) body: VisitBeaconInput,
    @Req() request: PublicApiRequest,
  ): Promise<VisitAnswer> {
    const shop = request.apiShop;
    if (!shop) throw new Error('the public key guard names the shop');
    // Only the storefront's own server vouches for a shopper: any other caller's view isn't counted.
    return this.visits.count(
      shop.row.id,
      body,
      {
        visitor: this.shoppers.of(request),
        address: this.clientIp.resolve(request) ?? 'unknown',
      },
      new Date(),
    );
  }

  @Post('order-drafts')
  @HttpCode(200)
  @ResponseMessage('Success')
  @ApiOperation({
    summary:
      "Keeps the order form as a shopper left it once they typed a valid phone, so the seller can call if no order follows; a null phone takes the visit's draft back. Only from the storefront's own server, never from the seller's own preview or the shop's own people, nothing for a shop whose orders are paused (MORE-ORDERS-PLAN MO-4)",
  })
  @ApiBody({ type: OrderDraftDto })
  @ZodResponse({ type: OkDto })
  async orderDraft(
    @Body(new ZodValidationPipe(OrderDraftDto.schema)) body: OrderDraftInput,
    @Req() request: PublicApiRequest,
  ): Promise<{ ok: true }> {
    const shop = request.apiShop;
    if (!shop) throw new Error('the public key guard names the shop');
    // Only the storefront's own server vouches for a shopper; any other caller's draft isn't kept.
    const visitor = this.shoppers.of(request);
    if (visitor === null) return { ok: true };
    // ONBOARDING-FLOW-DESIGN §7.2: the seller's own preview keeps nothing; VISIT-COUNTER-PLAN §4: nor the shop's own
    // people; OPERATOR-CREATED-SHOPS-PLAN CS-10: nor a shop that takes no order yet.
    if (headerValue(request.headers[SAMPLE_PREVIEW_HEADER]) !== undefined) return { ok: true };
    if (this.markers.isMember(body.member, shop.row.id)) return { ok: true };
    if ((await this.createdShops.flags(shop.row.id)).ordersPaused) return { ok: true };
    await this.incomplete.keep(
      shop.row.id,
      body,
      { visitor, address: this.clientIp.resolve(request) ?? 'unknown' },
      new Date(),
    );
    return { ok: true };
  }

  @Post('opened')
  @HttpCode(200)
  @ServedWhilePaused()
  @ResponseMessage('Success')
  @ApiOperation({
    summary:
      "Counts one opening of a shop Lytro created, before its seller's first sign-in, for the console's list; nothing for any other shop (CS-11)",
  })
  @ZodResponse({ type: OkDto })
  async opened(@Req() request: PublicApiRequest): Promise<{ ok: true }> {
    const shop = request.apiShop;
    if (!shop) throw new Error('the public key guard names the shop');
    if ((await this.createdShops.flags(shop.row.id)).countsOpens) {
      await this.createdShops.countOpen(shop.row.id);
    }
    return { ok: true };
  }
}
