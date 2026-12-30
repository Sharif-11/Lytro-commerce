import { OperatorCreatedShopsController } from './controllers/operator-created-shops.controller';
import { CreatedShopsService } from './services/created-shops.service';
import { CREATED_SHOPS_STORE } from './tokens';
import { DrizzleCreatedShopsStore } from '../../database/adapters/created-shops.adapter';
import { TutorialsModule } from '../tutorials/tutorials.module';
import { SamplesModule } from '../samples/samples.module';
import { SamplesController } from './controllers/samples.controller';
import { OverQuotaController } from './controllers/over-quota.controller';
import { OverQuotaSummary } from './services/over-quota-summary';
import { SeatOverLimit } from './services/seat-over-limit';
import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AuditModule } from '../audit/audit.module';
import { IdentityModule } from '../identity/identity.module';
import { StaffModule } from '../staff/staff.module';
import { TenancyModule } from '../tenancy/tenancy.module';
import { EdgeCacheModule } from '../shared/edge-cache/edge-cache.module';
import { OperatorModule } from '../operator/operator.module';
import { BalanceModule } from '../balance/balance.module';
import { BillingModule } from '../billing/billing.module';
import { BrandModule } from '../brand/brand.module';
import { PaymentMethodsModule } from '../payment-methods/payment-methods.module';
import { PaymentReviewModule } from '../payment-review/payment-review.module';
import { GatewayModule } from '../gateway/gateway.module';
import { ListenerModule } from '../listener/listener.module';
import { ListenerReceiptsModule } from '../listener-receipts/listener-receipts.module';
import { LytroPaymentsModule } from '../lytro-payments/lytro-payments.module';
import { LytroReceiptsModule } from '../lytro-receipts/lytro-receipts.module';
import { OperatorPaymentMethodsController } from './controllers/operator-payment-methods.controller';
import { PaymentSessionsModule } from '../payment-sessions/payment-sessions.module';
import { DomainsModule } from '../domains/domains.module';
import { PaymentsModule } from '../payments/payments.module';
import { PlatformSettingsModule } from '../platform-settings/platform-settings.module';
import { FairUseModule } from '../fair-use/fair-use.module';
import { ClientIp } from '../../common/client-ip';
import { IdempotencyModule } from '../../common/idempotency/idempotency.module';
import { ActivityController } from './controllers/activity.controller';
import { RolesController } from './controllers/roles.controller';
import { StaffAuthController } from './controllers/staff-auth.controller';
import { BalanceController } from './controllers/balance.controller';
import { OperatorRatesController } from './controllers/operator-rates.controller';
import { OperatorBalanceController } from './controllers/operator-balance.controller';
import { OperatorTenantLifecycleController } from './controllers/operator-tenant-lifecycle.controller';
import { PlansController } from './controllers/plans.controller';
import { OperatorAddonsController } from './controllers/operator-addons.controller';
import { OperatorPlansController } from './controllers/operator-plans.controller';
import {
  OperatorBillingTermsController,
  OperatorPlanPricesController,
} from './controllers/operator-billing-terms.controller';
import { OperatorPlanLimitOverridesController } from './controllers/operator-plan-limit-overrides.controller';
import { OperatorPlatformWalletsController } from './controllers/operator-platform-wallets.controller';
import { PlatformWalletsController } from './controllers/platform-wallets.controller';
import { HomeController } from './controllers/home.controller';
import { HomeService } from './services/home.service';
import { OperatorSettingsController } from './controllers/operator-settings.controller';
import { AddonsController } from './controllers/addons.controller';
import { BillingController } from './controllers/billing.controller';
import { OperatorPaymentQueueController } from './controllers/operator-payment-queue.controller';
import { OperatorPaymentPagesController } from './controllers/operator-payment-pages.controller';
import { PaymentsController } from './controllers/payments.controller';
import { ListenerController } from './controllers/listener.controller';
import { OperatorListenerController } from './controllers/operator-listener.controller';
import { ShopSettingsController } from './controllers/shop-settings.controller';
import { ShopLinkController } from './controllers/shop-link.controller';
import { OperatorShopLinkController } from './controllers/operator-shop-link.controller';
import { ShopLinkModule } from '../shop-link/shop-link.module';
import { BrandController } from './controllers/brand.controller';
import { StorefrontDesignController } from './controllers/storefront-design.controller';
import { StorefrontDesignModule } from '../storefront-design/storefront-design.module';
import { ShopDomainController } from './controllers/shop-domain.controller';
import { AdTrackingController } from './controllers/ad-tracking.controller';
import { ApiKeysController } from './controllers/api-keys.controller';
import { CatalogFeedController } from './controllers/catalog-feed.controller';
import { PublicApiModule } from '../public-api/public-api.module';
import { DataExportController } from './controllers/data-export.controller';
import { DataExportModule } from '../data-export/data-export.module';
import { SmsEventsModule } from '../sms-events/sms-events.module';
import { MessagingModule } from '../shared/messaging/messaging.module';
import { SmsUsageModule } from '../sms-usage/sms-usage.module';
import { ActivityListService } from './services/activity-list.service';
import { StaffSigninService } from './services/staff-signin.service';
import { ShopSettingsService } from './services/shop-settings.service';
import { WhatsAppOffer } from './services/whatsapp-offer';
import { StaffController } from './controllers/staff.controller';
import { CatalogueModule } from '../catalogue/catalogue.module';
import { DeliveryModule } from '../delivery/delivery.module';
import { InventoryModule } from '../inventory/inventory.module';
import { PurchasingModule } from '../purchasing/purchasing.module';
import { OrdersModule } from '../orders/orders.module';
import { OrdersController } from './controllers/orders.controller';
import { CouriersController } from './controllers/couriers.controller';
import { SmsController } from './controllers/sms.controller';
import { FraudChecksController } from './controllers/fraud-checks.controller';
import { NotificationsController, PushController } from './controllers/notifications.controller';
import { NoticesController } from './controllers/notices.controller';
import { OperatorNoticesController } from './controllers/operator-notices.controller';
import { OperatorDegradedModeController } from './controllers/operator-degraded-mode.controller';
import { DegradedSwitch } from '../degraded-mode/services/degraded-switch';
import { OperatorCourierAreasController } from './controllers/operator-courier-areas.controller';
import { OperatorLocationsController } from './controllers/operator-locations.controller';
import { OperatorCourierRetiringController } from './controllers/operator-courier-retiring.controller';
import { OperatorCouriersController } from './controllers/operator-couriers.controller';
import { OperatorCredentialUsesController } from './controllers/operator-credential-uses.controller';
import { DrizzleCredentialUseLog } from '../../database/adapters/credential-use-log.adapter';
import { CREDENTIAL_USE_LOG, CredentialUseExport } from './services/credential-use-export';
import { AddressReadsModule } from '../address-reads/address-reads.module';
import { FraudChecksModule } from '../fraud-checks/fraud-checks.module';
import { MediaCostsModule } from '../media-costs/media-costs.module';
import { ReconciliationModule } from '../reconciliation/reconciliation.module';
import { OperatorReconciliationController } from './controllers/operator-reconciliation.controller';
import { HelpLineModule } from '../help-line/help-line.module';
import { LegalModule } from '../legal/legal.module';
import { PaymentMethodRetiringModule } from '../payment-method-types/payment-method-retiring.module';
import { ReportsModule } from '../reports/reports.module';
import { ManualEntriesModule } from '../manual-entries/manual-entries.module';
import { PaymentEvidenceModule } from '../payment-evidence/payment-evidence.module';
import { OperatorManualEntriesController } from './controllers/operator-manual-entries.controller';
import { OperatorMediaCostsController } from './controllers/operator-media-costs.controller';
import { OperatorPaymentMethodTypesController } from './controllers/operator-payment-method-types.controller';
import { HelpLineController } from './controllers/help-line.controller';
import { LegalVersionsController } from './controllers/legal-versions.controller';
import { OperatorReportsController } from './controllers/operator-reports.controller';
import { CouriersModule } from '../couriers/couriers.module';
import { CustomersController } from './controllers/customers.controller';
import { SalesController } from './controllers/sales.controller';
import { TaxClassesController } from './controllers/tax-classes.controller';
import { OffersController } from './controllers/offers.controller';
import { PaymentMethodsController } from './controllers/payment-methods.controller';
import { CustomersModule } from '../customers/customers.module';
import { ShoppersModule } from '../shoppers/shoppers.module';
import { MediaModule } from '../media/media.module';
import { MediaController } from './controllers/media.controller';
import { UsageController } from './controllers/usage.controller';
import { LimitSuggestionsInterceptor } from './interceptors/limit-suggestions.interceptor';
import { UsageModule } from '../usage/usage.module';
import {
  ProductPurchasesController,
  PurchaseOrdersController,
} from './controllers/purchase-orders.controller';
import { SuppliersController } from './controllers/suppliers.controller';
import { InventoryController } from './controllers/inventory.controller';
import { SerialChecksController } from './controllers/serial-checks.controller';
import {
  InventoryFiguresController,
  StockChecksController,
} from './controllers/stock-checks.controller';
import { BatchesController } from './controllers/batches.controller';
import { DeliveryZonesController } from './controllers/delivery-zones.controller';
import { LocationsController } from './controllers/locations.controller';
import { AttributesController } from './controllers/attributes.controller';
import { CatalogueSetupController } from './controllers/catalogue-setup.controller';
import { CategoriesController } from './controllers/categories.controller';
import { ProductsController } from './controllers/products.controller';
import { OptionSetsController } from './controllers/option-sets.controller';
import {
  OperatorAttributesController,
  OperatorOptionSetsController,
  OperatorPresetsController,
} from './controllers/operator-catalogue.controller';
import { CatalogueRequest } from './services/catalogue-request';
import { OperatorRecentChangesController } from './controllers/operator-recent-changes.controller';
import { OperatorShops } from './services/operator-shops';
import { OperatorOverQuotaReads } from './services/operator-over-quota';
import { OperatorShopReads } from './services/operator-shop-reads';
import { OperatorShopVisits } from './services/operator-shop-visits';
import { VisitsModule } from '../visits/visits.module';
import { OperatorShopReadsController } from './controllers/operator-shop-reads.controller';
import { OperatorShopActionsController } from './controllers/operator-shop-actions.controller';
import { NotificationsModule } from '../notifications/notifications.module';
import { NoticesModule } from '../notices/notices.module';

// The team's HTTP routes. They sit outside the staff module because they need the identity and tenancy gates,
// and tenancy already imports the staff module. Slice 1's balance/rates routes, and slice 2's plan/term
// routes, landed here too, for the same reason, rather than in their own thin HTTP module -- `billing` itself
// is Phase 2's actual plan/term/invoice logic module (PHASE-2-PLAN.md's architecture table), not an HTTP layer.
@Module({
  imports: [
    // ONBOARDING-FLOW-DESIGN §7.2: শপটা দেখুন's preview link, and removing the sample products.
    SamplesModule,
    // D9-32: a shop's settings drop the pages Cloudflare keeps.
    EdgeCacheModule,
    NotificationsModule,
    NoticesModule,
    CouriersModule,
    IdentityModule,
    TenancyModule,
    // SHOP-LINK-CHANGE-DESIGN: the shop link's change, from Settings › Shop details, the app and the console.
    ShopLinkModule,
    StaffModule,
    AuditModule,
    OperatorModule,
    BalanceModule,
    BillingModule,
    PaymentsModule,
    PlatformSettingsModule,
    // PF-14: the public pay-as-you-go API charge the developer docs show.
    FairUseModule,
    IdempotencyModule,
    DataExportModule,
    SmsEventsModule,
    MessagingModule,
    SmsUsageModule,
    CatalogueModule,
    DeliveryModule,
    InventoryModule,
    PurchasingModule,
    OrdersModule,
    CustomersModule,
    ShoppersModule,
    PublicApiModule,
    MediaModule,
    UsageModule,
    BrandModule,
    StorefrontDesignModule,
    PaymentMethodsModule,
    PaymentSessionsModule,
    PaymentReviewModule,
    GatewayModule,
    ListenerModule,
    ListenerReceiptsModule,
    AddressReadsModule,
    // §7.49a: Home's set-up card head; also the tutorials' own routes.
    TutorialsModule,
    FraudChecksModule,
    MediaCostsModule,
    ReconciliationModule,
    PaymentMethodRetiringModule,
    HelpLineModule,
    LegalModule,
    ReportsModule,
    ManualEntriesModule,
    PaymentEvidenceModule,
    LytroPaymentsModule,
    LytroReceiptsModule,
    DomainsModule,
    // VISIT-COUNTER-PLAN VC-10: the console's visit columns and card.
    VisitsModule,
  ],
  controllers: [
    StaffController,
    RolesController,
    StaffAuthController,
    ActivityController,
    BalanceController,
    OperatorRatesController,
    OperatorBalanceController,
    OperatorTenantLifecycleController,
    OperatorShopReadsController,
    OperatorCreatedShopsController,
    OperatorShopActionsController,
    OperatorShopLinkController,
    OperatorRecentChangesController,
    OperatorMediaCostsController,
    OperatorReconciliationController,
    OperatorPaymentMethodTypesController,
    HelpLineController,
    LegalVersionsController,
    OperatorReportsController,
    OperatorManualEntriesController,
    OperatorPaymentPagesController,
    PaymentsController,
    ListenerController,
    OperatorListenerController,
    PlansController,
    OperatorPlansController,
    OperatorAddonsController,
    OperatorBillingTermsController,
    OperatorPlanPricesController,
    OperatorPlanLimitOverridesController,
    OperatorPlatformWalletsController,
    OperatorPaymentMethodsController,
    PlatformWalletsController,
    OperatorSettingsController,
    BillingController,
    AddonsController,
    OperatorPaymentQueueController,
    ShopSettingsController,
    ShopLinkController,
    BrandController,
    StorefrontDesignController,
    SamplesController,
    OverQuotaController,
    ShopDomainController,
    ApiKeysController,
    AdTrackingController,
    CatalogFeedController,
    DataExportController,
    CatalogueSetupController,
    AttributesController,
    CategoriesController,
    ProductsController,
    OptionSetsController,
    OperatorPresetsController,
    OperatorAttributesController,
    OperatorOptionSetsController,
    LocationsController,
    DeliveryZonesController,
    InventoryController,
    SerialChecksController,
    StockChecksController,
    InventoryFiguresController,
    BatchesController,
    SuppliersController,
    PurchaseOrdersController,
    ProductPurchasesController,
    OrdersController,
    CouriersController,
    SmsController,
    FraudChecksController,
    NotificationsController,
    PushController,
    NoticesController,
    OperatorNoticesController,
    OperatorDegradedModeController,
    OperatorCouriersController,
    OperatorCredentialUsesController,
    OperatorCourierAreasController,
    OperatorLocationsController,
    OperatorCourierRetiringController,
    CustomersController,
    TaxClassesController,
    OffersController,
    PaymentMethodsController,
    SalesController,
    MediaController,
    UsageController,
    HomeController,
  ],
  providers: [
    CreatedShopsService,
    { provide: CREATED_SHOPS_STORE, useClass: DrizzleCreatedShopsStore },
    // SEC-11 (Slice 9.7): a shop's credential uses as a CSV.
    { provide: CREDENTIAL_USE_LOG, useClass: DrizzleCredentialUseLog },
    CredentialUseExport,
    DegradedSwitch,
    OperatorShops,
    OperatorShopReads,
    OperatorOverQuotaReads,
    OperatorShopVisits,
    StaffSigninService,
    ActivityListService,
    ClientIp,
    ShopSettingsService,
    WhatsAppOffer,
    HomeService,
    CatalogueRequest,
    OverQuotaSummary,
    SeatOverLimit,
    // LIM-01: a refusal at a plan limit says what would give the shop room.
    { provide: APP_INTERCEPTOR, useClass: LimitSuggestionsInterceptor },
  ],
})
export class TeamModule {}
