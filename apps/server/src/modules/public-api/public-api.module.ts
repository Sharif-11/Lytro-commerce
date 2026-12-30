import { DrizzleCreatedShopPublicFlags } from '../../database/adapters/created-shops.adapter';
import { CREATED_SHOP_PUBLIC_FLAGS } from './tokens';
import { Module } from '@nestjs/common';
import { ClientIp } from '../../common/client-ip';
import { VisitsModule } from '../visits/visits.module';
import { apiOrigin, mainOrigin } from '../../common/shop-address';
import { StorefrontShopper } from '../../common/storefront-shopper';
import type { Env } from '../../config/env';
import { ENV } from '../../config/tokens';
import {
  DrizzleAdTrackingStore,
  DrizzleCatalogFeedStore,
} from '../../database/adapters/ad-tracking.adapter';
import { DrizzleCardFactsStore } from '../../database/adapters/card-facts.adapter';
import {
  DrizzlePublicCatalogueStore,
  PostgresCatalogueSearch,
} from '../../database/adapters/public-catalogue.adapter';
import {
  DrizzleApiKeyStore,
  DrizzleApiUsageStore,
} from '../../database/adapters/public-api.adapter';
import { BrandModule } from '../brand/brand.module';
import { StorefrontDesignModule } from '../storefront-design/storefront-design.module';
import { PaymentMethodsModule } from '../payment-methods/payment-methods.module';
import { PaymentSessionsModule } from '../payment-sessions/payment-sessions.module';
import { DomainsModule } from '../domains/domains.module';
import { CatalogueModule } from '../catalogue/catalogue.module';
import { FairUseModule } from '../fair-use/fair-use.module';
import { PlatformSettingsModule } from '../platform-settings/platform-settings.module';
import { ShoppersModule } from '../shoppers/shoppers.module';
import { SamplesModule } from '../samples/samples.module';
import { TenancyModule } from '../tenancy/tenancy.module';
import { UsageWarningsModule } from '../usage-warnings/usage-warnings.module';
import { PublicCatalogueController } from './controllers/public-catalogue.controller';
import { PublicFeedController } from './controllers/public-feed.controller';
import { PublicShopController } from './controllers/public-shop.controller';
import { StorefrontCatalogueController } from './controllers/storefront-catalogue.controller';
import { StorefrontPreviewController } from './controllers/storefront-preview.controller';
import { CatalogFeedGuard } from './guards/catalog-feed.guard';
import { PublicKeyGuard } from './guards/public-key.guard';
import { AdTrackingService } from './services/ad-tracking.service';
import { ApiKeyAuthenticator } from './services/api-key-authenticator';
import { PublicApiEraser } from './services/public-api-eraser';
import { ApiKeyService } from './services/api-key.service';
import { CardFacts } from './services/card-facts';
import { CatalogFeedCsv } from './services/catalog-feed-csv';
import { CatalogFeedService, type CatalogFeedSettings } from './services/catalog-feed.service';
import { CATALOGUE_CACHE_DEFAULTS, CatalogueCache } from './services/catalogue-cache';
import { CatalogueVersionReader } from './services/catalogue-version-reader';
import { PublicApiHost } from './services/public-api-host';
import { PublicCatalogue } from './services/public-catalogue';
import { RequestLimits } from './services/request-limits';
import { RequestQuota } from './services/request-quota';
import { ApiCharges } from './services/api-charges';
import { NotificationsModule } from '../notifications/notifications.module';
import { VisitorLimit } from './services/visitor-limit';
import { BalanceModule } from '../balance/balance.module';
import { DeliveryModule } from '../delivery/delivery.module';
import { MediaModule } from '../media/media.module';
import { OrdersModule } from '../orders/orders.module';
import { IdempotencyModule } from '../../common/idempotency/idempotency.module';
import { QueueModule } from '../shared/queue/queue.module';
import { MetaConversionsModule } from '../shared/meta-conversions/meta-conversions.module';
import { EdgeCacheModule } from '../shared/edge-cache/edge-cache.module';
import { PublicDeliveryController } from './controllers/public-delivery.controller';
import { PublicOrdersController } from './controllers/public-orders.controller';
import { PublicShopperController } from './controllers/public-shopper.controller';
import { PublicPaymentMethodsController } from './controllers/public-payment-methods.controller';
import { StorefrontContextController } from './controllers/storefront-context.controller';
import { ShopLinkModule } from '../shop-link/shop-link.module';
import { MetaPurchaseSender } from './services/meta-purchase-sender';
import { MetaShopEventSender } from './services/meta-shop-event-sender';
import { MetaShopEvents } from './services/meta-shop-events';
import { ShopPixelSender } from './services/shop-pixel-sender';
import { MetaSignalsModule } from '../meta-signals/meta-signals.module';
import { OrderLimits } from './services/order-limits';
import { PublicOrderService } from './services/public-order.service';
import { StorefrontContextService } from './services/storefront-context.service';
import { ShopperGate } from './services/shopper-gate';
import { StorefrontKeyService } from './services/storefront-key.service';
import {
  AD_TRACKING_STORE,
  API_CLOCK,
  API_KEY_STORE,
  API_USAGE_STORE,
  CARD_FACTS_STORE,
  CATALOG_FEED_SETTINGS,
  CATALOG_FEED_STORE,
  CATALOGUE_CACHE_SETTINGS,
  CATALOGUE_SEARCH,
  PUBLIC_CATALOGUE_STORE,
} from './tokens';

// D3-1, D3-2, D3-7: the public API -- a shop's public keys, the gate every public API route sits behind (key,
// website, shop open, per-visitor and per-cycle limits), the API host itself, and the public catalogue with its memory
// cache, ad tracking and the Meta catalog feed (Slice 9); a shopper's orders and their tracking, with Meta's
// server-side purchase (Phase 4 Slice 4.2). Depends on tenancy (hosts), catalogue (the activity log a key's changes are
// written to, and the products it shows), orders (making and tracking them), the queue (Meta's purchases) and platform
// settings (the cache lifetimes and the per-minute limits); billing reaches it for the day-60 deletion.
@Module({
  imports: [
    BalanceModule,
    DeliveryModule,
    IdempotencyModule,
    MediaModule,
    OrdersModule,
    QueueModule,
    // LND-16: the Conversions API client, shared with Lytro's own events (MKT-02).
    MetaConversionsModule,
    // MORE-ORDERS-PLAN MO-1, MO-2: what Meta matches a shopper's order by, kept with it.
    MetaSignalsModule,
    // D9-32: a Pixel's change drops the pages Cloudflare keeps.
    EdgeCacheModule,
    TenancyModule,
    // SHOP-LINK-CHANGE-DESIGN SLC-14: tracking links sent with an old link that has stopped.
    ShopLinkModule,
    CatalogueModule,
    PlatformSettingsModule,
    // PAYG-FAIR-USE-PLAN: locked orders, the paused storefront and the API charge, and its warnings (PF-36).
    FairUseModule,
    NotificationsModule,
    UsageWarningsModule,
    BrandModule,
    StorefrontDesignModule,
    PaymentMethodsModule,
    PaymentSessionsModule,
    // Slice 13: the storefront's context and the catalog feed name the shop's own domain while it serves.
    DomainsModule,
    // Slice 4.4b: shoppers' accounts, sign-in and saved addresses.
    ShoppersModule,
    // ONBOARDING-FLOW-DESIGN §7.2: the seller's preview with its sample products, priced and ordered in it.
    SamplesModule,
    // VISIT-COUNTER-PLAN: the storefront's page views, counted in Redis.
    VisitsModule,
  ],
  controllers: [
    PublicShopController,
    PublicCatalogueController,
    StorefrontCatalogueController,
    StorefrontPreviewController,
    PublicFeedController,
    StorefrontContextController,
    PublicDeliveryController,
    PublicOrdersController,
    PublicShopperController,
    PublicPaymentMethodsController,
  ],
  providers: [
    { provide: CREATED_SHOP_PUBLIC_FLAGS, useClass: DrizzleCreatedShopPublicFlags },
    { provide: API_KEY_STORE, useClass: DrizzleApiKeyStore },
    { provide: API_USAGE_STORE, useClass: DrizzleApiUsageStore },
    { provide: API_CLOCK, useValue: (): Date => new Date() },
    StorefrontKeyService,
    StorefrontContextService,
    ShopperGate,
    { provide: PUBLIC_CATALOGUE_STORE, useClass: DrizzlePublicCatalogueStore },
    { provide: CATALOGUE_SEARCH, useClass: PostgresCatalogueSearch },
    { provide: CATALOGUE_CACHE_SETTINGS, useValue: CATALOGUE_CACHE_DEFAULTS },
    // SB-10: the cards' kept facts and the minute pass that works them out again.
    { provide: CARD_FACTS_STORE, useClass: DrizzleCardFactsStore },
    CardFacts,
    { provide: AD_TRACKING_STORE, useClass: DrizzleAdTrackingStore },
    { provide: CATALOG_FEED_STORE, useClass: DrizzleCatalogFeedStore },
    {
      provide: CATALOG_FEED_SETTINGS,
      inject: [ENV],
      useFactory: (env: Env): CatalogFeedSettings => ({
        feedUrl: (token) => `${apiOrigin(env)}/v1/feeds/meta/${token}.csv`,
        shopOrigin: (slug, ownDomain) => mainOrigin(env, slug, ownDomain),
      }),
    },
    AdTrackingService,
    CatalogFeedService,
    CatalogFeedCsv,
    CatalogFeedGuard,
    CatalogueCache,
    CatalogueVersionReader,
    PublicCatalogue,
    ClientIp,
    StorefrontShopper,
    ApiKeyAuthenticator,
    ApiKeyService,
    PublicApiEraser,
    RequestLimits,
    RequestQuota,
    ApiCharges,
    VisitorLimit,
    OrderLimits,
    PublicOrderService,
    MetaPurchaseSender,
    ShopPixelSender,
    MetaShopEventSender,
    MetaShopEvents,
    PublicKeyGuard,
    PublicApiHost,
  ],
  exports: [
    // For the payment page's own gate.
    API_CLOCK,
    ApiKeyAuthenticator,
    VisitorLimit,
    ApiKeyService,
    // For the dashboard's ad tracking and feed screens (team).
    AdTrackingService,
    CatalogFeedService,
    // For the queue's worker that tells Meta of a shopper's purchase (LND-16).
    MetaPurchaseSender,
    MetaShopEventSender,
    // For the queue's minute pass over the cards' kept facts (SB-10).
    CardFacts,
    PublicApiEraser,
    PublicApiHost,
    RequestQuota,
    ApiCharges,
  ],
})
export class PublicApiModule {}
