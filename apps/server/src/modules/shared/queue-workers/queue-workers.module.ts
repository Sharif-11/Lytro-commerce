import { AccountDeletionModule } from '../../account-deletion/account-deletion.module';
import { Module } from '@nestjs/common';
import { IdempotencyModule } from '../../../common/idempotency/idempotency.module';
import { BillingModule } from '../../billing/billing.module';
import { DataExportModule } from '../../data-export/data-export.module';
import { InventoryModule } from '../../inventory/inventory.module';
import { MediaModule } from '../../media/media.module';
import { PaymentsModule } from '../../payments/payments.module';
import { MessagingModule } from '../messaging/messaging.module';
import { QueueModule } from '../queue/queue.module';
import { LifecycleTickWorker } from './services/lifecycle-tick-worker';
import { SmsRetryWorker } from './services/sms-retry-worker';
import { DataExportWorker } from './services/data-export-worker';
import { ShopDataDeletionWorker } from './services/shop-data-deletion-worker';
import { InventoryExpiryTickWorker } from './services/inventory-expiry-tick-worker';
import { ReservationExpiryTickWorker } from './services/reservation-expiry-tick-worker';
import { PaymentSessionExpiryTickWorker } from './services/payment-session-expiry-tick-worker';
import { ListenerPurgeTickWorker } from './services/listener-purge-tick-worker';
import { CouriersModule } from '../../couriers/couriers.module';
import { CourierBookingTickWorker } from './services/courier-booking-tick-worker';
import { CourierAreasTickWorker } from './services/courier-areas-tick-worker';
import { CourierNightTickWorker } from './services/courier-night-tick-worker';
import { GatewayReconcileTickWorker } from './services/gateway-reconcile-tick-worker';
import { LytroPaymentsModule } from '../../lytro-payments/lytro-payments.module';
import { GatewayModule } from '../../gateway/gateway.module';
import { ListenerModule } from '../../listener/listener.module';
import { ListenerReceiptsModule } from '../../listener-receipts/listener-receipts.module';
import { PaymentSessionsModule } from '../../payment-sessions/payment-sessions.module';
import { MediaDeleteWorker } from './services/media-delete-worker';
import { MediaProcessVideoWorker } from './services/media-process-video-worker';
import { MediaProcessWorker } from './services/media-process-worker';
import { RetiredSchedulesWorker } from './services/retired-schedules-worker';
import { MediaReconcileTickWorker } from './services/media-reconcile-tick-worker';
import { UsageModule } from '../../usage/usage.module';
import { DomainsModule } from '../../domains/domains.module';
import { DomainCheckTickWorker } from './services/domain-check-tick-worker';
import { IdempotencyPurgeTickWorker } from './services/idempotency-purge-tick-worker';
import { PublicApiModule } from '../../public-api/public-api.module';
import { CardFactsTickWorker } from './services/card-facts-tick-worker';
import { OfferScheduleTickWorker } from './services/offer-schedule-tick-worker';
import { CatalogueModule } from '../../catalogue/catalogue.module';
import { FacebookImportWorker } from './services/facebook-import-worker';
import { MetaPurchaseWorker } from './services/meta-purchase-worker';
import { PlatformAdsModule } from '../../platform-ads/platform-ads.module';
import { PlatformAdWorker } from './services/platform-ad-worker';
import { MetaShopEventWorker } from './services/meta-shop-event-worker';
import { MetaConnectTickWorker } from './services/meta-connect-tick-worker';
import { FacebookImportModule } from '../../facebook-import/facebook-import.module';
import { MetaConnectModule } from '../../meta-connect/meta-connect.module';
import { MetaSignalsModule } from '../../meta-signals/meta-signals.module';
import { SmsEventsModule } from '../../sms-events/sms-events.module';
import { SmsEventWorker } from './services/sms-event-worker';
import { FraudChecksModule } from '../../fraud-checks/fraud-checks.module';
import { MediaCostsModule } from '../../media-costs/media-costs.module';
import { ReportsModule } from '../../reports/reports.module';
import { PaymentEvidenceModule } from '../../payment-evidence/payment-evidence.module';
import { LiveChatModule } from '../../live-chat/live-chat.module';
import { ShopLinkModule } from '../../shop-link/shop-link.module';
import { TutorialsModule } from '../../tutorials/tutorials.module';
import { TutorialFilesTickWorker } from './services/tutorial-files-tick-worker';
import { VisitFlushTickWorker } from './services/visit-flush-tick-worker';
import { IncompletePurgeTickWorker } from './services/incomplete-purge-tick-worker';
import { OrdersModule } from '../../orders/orders.module';
import { VisitsModule } from '../../visits/visits.module';
import { FraudCheckWorker } from './services/fraud-check-worker';
import { PackAutoBuyWorker } from './services/pack-auto-buy-worker';
import { UsageNoticeWorker } from './services/usage-notice-worker';
import { NotificationsModule } from '../../notifications/notifications.module';
import { NotificationPurgeTickWorker } from './services/notification-purge-tick-worker';
import { NotificationPushWorker } from './services/notification-push-worker';
import { NoticesModule } from '../../notices/notices.module';
import { NoticePublishTickWorker } from './services/notice-publish-tick-worker';
import { RequestErrorPurgeTickWorker } from './services/request-error-purge-tick-worker';
import { MediaCostTickWorker } from './services/media-cost-tick-worker';
import { CapacityTickWorker } from './services/capacity-tick-worker';
import { ApiChargeTickWorker } from './services/api-charge-tick-worker';
import { EdgePurgeWorker } from './services/edge-purge-worker';
import { EdgeCacheModule } from '../edge-cache/edge-cache.module';
import { ShopDayTickWorker } from './services/shop-day-tick-worker';
import { EvidenceSweepWorker } from './services/evidence-sweep-worker';
import { ChatTickWorker } from './services/chat-tick-worker';
import { ReconciliationModule } from '../../reconciliation/reconciliation.module';
import { ReconciliationTickWorker } from './services/reconciliation-tick-worker';
import { RawMessagePurgeTickWorker } from './services/raw-message-purge-tick-worker';

// D27/D2-6: registers pg-boss queues and their work handlers. Kept apart from QueueModule (the queue mechanism
// itself, SCL-08, D25) and from MessagingModule/BillingModule (the delivery/lifecycle business rules), so
// adding a worker never touches either of those. PaymentsModule is imported directly (BIL-15's own sweep)
// since BillingModule doesn't re-export it, even though it imports it for its own internal use.
@Module({
  imports: [
    CatalogueModule,
    // PLAY-RELEASE-PLAN §1.1: the lifecycle tick runs account deletions' day-7 step.
    AccountDeletionModule,
    MetaConnectModule,
    // FACEBOOK-CONNECT-PLAN PR 2: the import job and its video attach.
    FacebookImportModule,
    PaymentSessionsModule,
    ListenerModule,
    ListenerReceiptsModule,
    GatewayModule,
    LytroPaymentsModule,
    CouriersModule,
    QueueModule,
    MessagingModule,
    BillingModule,
    DataExportModule,
    PaymentsModule,
    InventoryModule,
    MediaModule,
    PublicApiModule,
    // MO-1, MO-2: the order matches the shop events worker reads and purges.
    MetaSignalsModule,
    // MKT-02: Lytro's own events to its Meta pixel.
    PlatformAdsModule,
    UsageModule,
    DomainsModule,
    IdempotencyModule,
    SmsEventsModule,
    FraudChecksModule,
    MediaCostsModule,
    ReportsModule,
    PaymentEvidenceModule,
    LiveChatModule,
    // SHOP-LINK-CHANGE-DESIGN: the lifecycle tick's shop link pass.
    ShopLinkModule,
    TutorialsModule,
    // VISIT-COUNTER-PLAN VC-5: the hourly flush.
    VisitsModule,
    // MORE-ORDERS-PLAN MO-4: the nightly purge of incomplete orders.
    OrdersModule,
    NotificationsModule,
    NoticesModule,
    ReconciliationModule,
    EdgeCacheModule,
  ],
  providers: [
    SmsRetryWorker,
    LifecycleTickWorker,
    DataExportWorker,
    ShopDataDeletionWorker,
    InventoryExpiryTickWorker,
    ReservationExpiryTickWorker,
    PaymentSessionExpiryTickWorker,
    ListenerPurgeTickWorker,
    GatewayReconcileTickWorker,
    CourierBookingTickWorker,
    CourierNightTickWorker,
    CourierAreasTickWorker,
    MediaProcessWorker,
    MediaProcessVideoWorker,
    MediaDeleteWorker,
    MediaReconcileTickWorker,
    RetiredSchedulesWorker,
    UsageNoticeWorker,
    PackAutoBuyWorker,
    MetaPurchaseWorker,
    FacebookImportWorker,
    PlatformAdWorker,
    MetaShopEventWorker,
    MetaConnectTickWorker,
    CardFactsTickWorker,
    OfferScheduleTickWorker,
    DomainCheckTickWorker,
    IdempotencyPurgeTickWorker,
    SmsEventWorker,
    FraudCheckWorker,
    NotificationPushWorker,
    RequestErrorPurgeTickWorker,
    MediaCostTickWorker,
    CapacityTickWorker,
    ApiChargeTickWorker,
    EdgePurgeWorker,
    ShopDayTickWorker,
    EvidenceSweepWorker,
    ChatTickWorker,
    TutorialFilesTickWorker,
    VisitFlushTickWorker,
    IncompletePurgeTickWorker,
    ReconciliationTickWorker,
    RawMessagePurgeTickWorker,
    NotificationPurgeTickWorker,
    NoticePublishTickWorker,
  ],
})
export class QueueWorkersModule {}
