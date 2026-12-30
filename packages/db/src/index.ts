// Public entry point of the database package. Consumers import from '@lytronix/db' only.
export * from './schema';
export { DatabaseConnector, type Database, type DatabaseHandle, type PoolSettings } from './client';
export { MigrationRunner } from './migrate';
export { ReadRoleGrants, READ_ROLE } from './read-role';
export { DatabaseProbe, type DatabaseServing } from './database-probe';
export { ActivityLogPurger } from './purge-activity-log';
export { QueueBootstrapper } from './bootstrap-queue';
export { TestDatabasePreparer, type PreparedDatabase } from './prepare-database';
export { OperatorCreator } from './create-operator';
export { OperatorTwoFactorReset } from './reset-operator-2fa';
export { TransactionRunner, type Executor, type Transaction } from './transactions';
export {
  TenantRepository,
  type TenantLookupRow,
  type TenantSummaryRow,
  type TenantSearchCursor,
  type TenantSearchFilters,
  type TenantSearchRow,
  type BalanceRow,
  type BillingInfoRow,
  type PayAsYouGoShopRow,
  type LapsingCandidateRow,
  type LifecycleFactsRow,
  type StageLengthsSnapshot,
  type PaygCandidateRow,
  type DeletedShopRow,
  type ContactDetailsRow,
  type RevocationCandidateRow,
  type PlanSnapshotRow,
  type NewTenantValues,
} from './repositories/tenancy/tenant.repository';
export {
  TenantDomainRepository,
  type DomainToCheckRow,
} from './repositories/tenancy/tenant-domain.repository';
export { SlugRepository } from './repositories/tenancy/slug.repository';
export {
  ShopLinkRepository,
  type LastLinkChangeRow,
  type LinkShopRow,
  type SlugHistoryRow,
} from './repositories/tenancy/shop-link.repository';
export {
  ChallengeRepository,
  type ChallengeRow,
} from './repositories/identity/challenge.repository';
export { AccountRepository, type AcceptedTerms } from './repositories/identity/account.repository';
export {
  AccountDeletionRepository,
  FORMER_STAFF_NAME,
  type LiveOwnedShop,
} from './repositories/identity/account-deletion.repository';
export { OauthStateRepository } from './repositories/identity/oauth-state.repository';
export {
  SignInFailureRepository,
  type FailureScope,
} from './repositories/identity/sign-in-failure.repository';
export { SignupAttemptRepository } from './repositories/identity/signup-attempt.repository';
export { TrialCreationRepository } from './repositories/identity/trial-creation.repository';
export {
  SessionRepository,
  type SessionRow,
  type NewSession,
} from './repositories/identity/session.repository';
export { ActivityLogRepository } from './repositories/audit/activity-log.repository';
export {
  JobOutboxRepository,
  type ClaimedOutboxRow,
} from './repositories/queue/job-outbox.repository';
export { RoleRepository } from './repositories/staff/role.repository';
export { UserRepository } from './repositories/staff/user.repository';
export {
  SmsRepository,
  type ClaimedSmsMessage,
  type NewSmsMessage,
  type FailedSmsRow,
  type ShopMessages,
} from './repositories/messaging/sms.repository';
export {
  MailRepository,
  type ClaimedMailMessage,
  type NewMailMessage,
} from './repositories/messaging/mail.repository';
export {
  MailSuppressionRepository,
  type NewMailSuppression,
} from './repositories/messaging/mail-suppression.repository';
export {
  NotificationRepository,
  type NewNotification,
  type NotificationRecipient,
} from './repositories/notifications/notification.repository';
export {
  NoticeRepository,
  type NoticeAcknowledgmentRow,
  type NoticeBoardFilter,
  type NoticeBoardRow,
  type NoticeCounts,
  type NoticeAudienceShop,
  type NoticeShop,
  type NoticeShopFacts,
  type NoticeViewer,
  type RateChangeRow,
} from './repositories/notifications/notice.repository';
export {
  PushSubscriptionRepository,
  type NewPushSubscription,
} from './repositories/notifications/push-subscription.repository';
export {
  PhonePushTokenRepository,
  type NewPhonePushToken,
  type PhonePushTarget,
} from './repositories/notifications/phone-push-token.repository';
export {
  EssentialSmsUsageRepository,
  type NewEssentialSmsUsage,
} from './repositories/messaging/essential-sms-usage.repository';
export {
  SmsLogRepository,
  type NewSmsLogEntry,
  type SmsLogPage,
  type SmsReportRow,
} from './repositories/messaging/sms-log.repository';
export {
  SmsSettingsRepository,
  type SmsSettingsChange,
} from './repositories/messaging/sms-settings.repository';
export {
  SmsEventCountsRepository,
  type SmsEventCounts,
} from './repositories/messaging/sms-event-counts.repository';
export {
  OperatorAccountRepository,
  type OperatorAccountRow,
  type NewOperatorAccount,
} from './repositories/operator/operator-account.repository';
export {
  OperatorBackupCodeRepository,
  type OperatorBackupCodeRow,
} from './repositories/operator/operator-backup-code.repository';
export {
  OperatorSessionRepository,
  type OperatorSessionRow,
  type NewOperatorSession,
} from './repositories/operator/operator-session.repository';
export {
  PlatformAuditLogRepository,
  type NewPlatformAuditEntry,
} from './repositories/platform/platform-audit-log.repository';
export { PlatformSettingsRepository } from './repositories/platform/platform-settings.repository';
export {
  RequestErrorRepository,
  type NewRequestError,
  type RequestErrorRow,
} from './repositories/platform/request-error.repository';
export {
  ChatRepository,
  type ChatInboxRow,
  type ChatPerson,
  type NewChatMessage,
  type NewChatPhoto,
} from './repositories/platform/chat.repository';
export {
  CreatedShopRepository,
  type CreatedShopRow,
  type SpentSetupLink,
} from './repositories/platform/created-shops.repository';
export {
  TutorialRepository,
  type TutorialOldFiles,
} from './repositories/platform/tutorial.repository';
export { TourStepRepository } from './repositories/platform/tour-steps.repository';
export {
  IncompleteOrderRepository,
  type IncompleteDraft,
} from './repositories/orders/incomplete-orders.repository';
export { PlatformAdEventRepository } from './repositories/platform/platform-ad-events.repository';
export {
  MetaOrderMatchRepository,
  type MetaOrderNews,
} from './repositories/platform/meta-order-matches.repository';
export { MetaConnectionRepository } from './repositories/platform/meta-connections.repository';
export {
  FacebookImportRepository,
  type AiImportSpendRow,
} from './repositories/platform/facebook-import.repository';
export { ShopReadinessRepository } from './repositories/platform/shop-readiness.repository';
export {
  ShopVisitRepository,
  type ShopVisitDayAdd,
  type ShopVisitDayRow,
  type ShopVisitSpan,
} from './repositories/platform/shop-visits.repository';
export {
  MediaCostRepository,
  type MediaCostAlertRow,
  type MediaCostDayRow,
} from './repositories/media/media-costs.repository';
export {
  ShopDayRepository,
  type ShopDayRow,
  type ShopFigure,
} from './repositories/platform/shop-day.repository';
export {
  ReportsRepository,
  type ReportShopRow,
  type ShopCountRow,
} from './repositories/platform/reports.repository';
export {
  BalanceLedgerRepository,
  type LedgerFilters,
  type LedgerCursor,
} from './repositories/balance/balance-ledger.repository';
export { RatesRepository } from './repositories/balance/rates.repository';
export { ShopSettingsRepository } from './repositories/balance/shop-settings.repository';
export {
  BrandIdentityRepository,
  type BrandIdentityValues,
} from './repositories/brand/brand-identity.repository';
export {
  OffersRepository,
  type OfferDesignRow,
  type OfferHolderRow,
  type OfferItemRow,
  type OfferListRow,
  type OfferPickDesignRow,
  type OfferPickRow,
  type OfferProductRow,
  type OfferSizeRow,
} from './repositories/catalogue/offers.repository';
export {
  StorefrontDesignRepository,
  type StorefrontCardKey,
  type StorefrontCardRow,
  type StorefrontDesignValues,
  type StorefrontFigures,
  type StorefrontSaleSummary,
  type StorefrontTargetRow,
} from './repositories/brand/storefront-design.repository';
export {
  PlansRepository,
  type NewPlan,
  type PlanEdit,
} from './repositories/billing/plans.repository';
export {
  BillingTermsRepository,
  PlanPricesRepository,
  type NewBillingTerm,
  type BillingTermEdit,
} from './repositories/billing/billing-terms.repository';
export { PlanAssignmentsRepository } from './repositories/billing/plan-assignments.repository';
export { PlanLimitOverridesRepository } from './repositories/billing/plan-limit-overrides.repository';
export {
  ApiKeyRepository,
  type ApiShopRow,
  type NewApiKey,
} from './repositories/api/api-key.repository';
export {
  ApiUsageRepository,
  type ApiUsageCounts,
  type ApiUsageDayRow,
  type ApiUsageRow,
} from './repositories/api/api-usage.repository';
export { UsageWarningRepository } from './repositories/usage/usage-warning.repository';
export {
  LeaseRepository,
  LimitEventRepository,
  ServiceStateRepository,
  type ExactVerdict,
} from './repositories/platform/limits.repository';
export {
  JobHeartbeatRepository,
  type ArchiveState,
  type ScheduledJobBeat,
} from './repositories/platform/job-heartbeat.repository';
export {
  CapacityRepository,
  type CapacityFigures,
} from './repositories/platform/capacity.repository';
export {
  CREDENTIAL_USE_EXPORT_MAX_ROWS,
  CredentialUseExportRepository,
  type CredentialUseRow,
} from './repositories/platform/credential-use-export.repository';
export {
  LytroPaymentMethodsRepository,
  type NewPlatformBankAccount,
} from './repositories/billing/lytro-payment-methods.repository';
export {
  PlatformWalletsRepository,
  type NewPlatformWallet,
  type UpdatePlatformWallet,
} from './repositories/billing/platform-wallets.repository';
export {
  InvoiceCountersRepository,
  InvoicesRepository,
  type InvoiceLine,
  type NewInvoice,
} from './repositories/billing/invoices.repository';
export {
  AddonRepository,
  type AddonEdit,
  type AddonRow,
  type NewAddonValues,
} from './repositories/billing/addon.repository';
export {
  AddonPurchaseRepository,
  addonUnitList,
  type ActiveAddonRow,
  type AddonActivation,
  type AddonPurchaseRow,
  type AddonUnits,
  type CountingAllowance,
  type CyclePackFields,
  type NewAddonPurchaseValues,
  type PackPurchaseRow,
  type PaymentAddonRow,
  type RenewingAddonRow,
  type TenantTotal,
} from './repositories/billing/addon-purchase.repository';
export {
  PlanPaymentsRepository,
  UsedTransactionIdsRepository,
  type NewPlanPayment,
  type PaymentNeedingAttentionRow,
  type TenantPaymentFilter,
  type TenantPaymentRow,
} from './repositories/billing/plan-payments.repository';
export {
  IdempotencyKeysRepository,
  type IdempotencyScope,
} from './repositories/platform/idempotency-keys.repository';
export {
  ScheduledPlanChangesRepository,
  type NewScheduledPlanChange,
} from './repositories/billing/scheduled-plan-changes.repository';
export { DataExportsRepository } from './repositories/tenancy/data-exports.repository';
export { AttributeRepository } from './repositories/catalogue/attribute.repository';
export { DesignRepository, type DesignRow } from './repositories/catalogue/design.repository';
export { CategoryRepository } from './repositories/catalogue/category.repository';
export {
  ProductRepository,
  type ProductListFilter,
  type ProductListRow,
  type ProductStateCounts,
  type ProductPatch,
  type ProductExportRow,
  type ProductVariantExportRow,
} from './repositories/catalogue/product.repository';
export { VariantRepository, type VariantPatch } from './repositories/catalogue/variant.repository';
export { AdTrackingRepository } from './repositories/api/ad-tracking.repository';
export { CatalogFeedRepository } from './repositories/api/catalog-feed.repository';
export {
  PublicCatalogueRepository,
  prefixQuery,
  type CatalogueVersions,
  type FeedAttributeRow,
  type FeedImageRow,
  type FeedVariantRow,
  type FeedVideoRow,
  type PublicProductFilter,
  type PublicProductRow,
  type PublicCardFacts,
  type PublicSwatchRow,
  type CategoryProductCount,
} from './repositories/catalogue/public-catalogue.repository';
export { PresetRepository, type PresetPatch } from './repositories/catalogue/preset.repository';
export {
  SizeChartRepository,
  type SizeChartContent,
  type SizeChartOwner,
} from './repositories/catalogue/size-chart.repository';
export { OptionSetRepository } from './repositories/catalogue/option-set.repository';
export {
  ComboRepository,
  type ComboPartRow,
  type ComboPartStockRow,
  type PartVariantStockRow,
  type ComboUseRow,
  type PartVariantRow,
} from './repositories/catalogue/combo.repository';
export { CatalogueDataRepository } from './repositories/catalogue/catalogue-data.repository';
export { CardFactsRepository } from './repositories/catalogue/card-facts.repository';
export {
  StockRepository,
  type NewStockMovement,
  type OutgoingRow,
  type ReferencedMovementRow,
  type ReturnedRow,
  type ShortfallRow,
  type StockHistoryRow,
  type StockValueRow,
  type StockVariantRow,
  type VariantStockRow,
} from './repositories/inventory/stock.repository';
export { SerialRepository, type NewSerial } from './repositories/inventory/serial.repository';
export {
  MediaRepository,
  type MediaOutcome,
  type MediaSize,
  type MediaUsedBy,
  type MediaUses,
  type NewMedia,
  type NewMediaObject,
  type ProductImageRow,
  type ProductPhotoPlacement,
} from './repositories/media/media.repository';
export {
  ReservationRepository,
  type NewReservation,
  type NewShortfall,
} from './repositories/inventory/reservation.repository';
export {
  StockBatchRepository,
  type NewStockBatch,
  type StockBatchListRow,
} from './repositories/inventory/stock-batch.repository';
export {
  StockCheckRepository,
  type StockCheckLineRow,
  type StockCheckRow,
  type StockCheckSummaryRow,
} from './repositories/inventory/stock-check.repository';
export {
  OrderRepository,
  type NewOrderCall,
  type NewOrderHistory,
  type NewOrderLine,
  type NewOrderPayment,
  type OrderLinePatch,
  type OrderListFilter,
  type OrderPatch,
  type OrderRow,
  type OrderHomeCounts,
  type OrderSummaryRow,
} from './repositories/orders/order.repository';
export { CustomerRepository } from './repositories/orders/customer.repository';
export {
  OrderExtractionRepository,
  type NewOrderExtraction,
} from './repositories/orders/order-extraction.repository';
export {
  FraudCheckRepository,
  type FraudOrderFacts,
  type NewFraudCheck,
  type OwnOrderCounts,
} from './repositories/fraud/fraud-check.repository';
export {
  SalesRepository,
  type BestSellerRow,
  type SalesDayCost,
  type SalesDayLines,
  type SalesDayOrders,
  type SalesPeriod,
} from './repositories/orders/sales.repository';
export { TaxClassRepository } from './repositories/catalogue/tax-class.repository';
export {
  ModifierRepository,
  type ModifierGroupRow,
  type NewModifierGroup,
} from './repositories/catalogue/modifier.repository';
export {
  PaymentMethodRepository,
  type NewPaymentAccount,
} from './repositories/payments/payment-method.repository';
export {
  PaymentSessionRepository,
  type NewPaymentSession,
  type PaymentDecision,
  type PaymentSubmission,
} from './repositories/payments/payment-session.repository';
export {
  ListenerRepository,
  type ListenerShopRow,
  type NewListenerDevice,
} from './repositories/listener/listener.repository';
export {
  GatewayCredentialUseRepository,
  type NewGatewayCredentialUse,
} from './repositories/payments/gateway-credential-use.repository';
export {
  CourierRepository,
  type CourierConnectionPatch,
  type CourierParcelPatch,
  type NewCourierCredentialUse,
  type NewCourierEvent,
  type NewCourierParcel,
  type NewCourierPayout,
  type ParcelCheckWindow,
  type PayoutParcelRow,
  type BlockingParcelRow,
  type CourierCredentialUseRow,
  type CourierShopFacts,
} from './repositories/couriers/courier.repository';
export {
  CourierAdapterRepository,
  type CourierAdapterPatch,
} from './repositories/couriers/courier-adapter.repository';
export {
  PaymentMethodTypeRepository,
  type PaymentMethodTypePatch,
} from './repositories/payments/payment-method-type.repository';
export {
  CourierAreaRepository,
  type CourierAreaFilter,
  type CourierAreaRefreshCounts,
  type CourierAreaSummary,
  type ListedCourierArea,
  type MatchedCourierArea,
} from './repositories/couriers/courier-area.repository';
export {
  LytroMessageRepository,
  type NewLytroMessage,
} from './repositories/listener/lytro-message.repository';
export {
  RawMessageRepository,
  type NewCourierRawMessage,
  type NewGatewayAnswer,
} from './repositories/couriers/raw-message.repository';
export {
  ReconciliationRepository,
  type ChargedOrderFee,
  type DifferenceFilter,
  type LedgerAgainst,
  type ListedReconciliationDifference,
  type PaymentFigure,
  type Window as ReconciliationWindow,
} from './repositories/billing/reconciliation.repository';
export {
  ListenerMessageRepository,
  type ListenerMessageCounts,
  type ListenerMessageFilter,
  type ListenerMessageOutcome,
  type ListenerMessageRow,
  type NewListenerMessage,
} from './repositories/listener/listener-message.repository';
export {
  PaymentListRepository,
  type PaymentListFilter,
  type PaymentListRow,
} from './repositories/payments/payment-list.repository';
export {
  PaymentPageReportRepository,
  type PaymentPageReportRow,
} from './repositories/payments/payment-page-report.repository';
export {
  ShopperRepository,
  type NewShopperAddress,
  type ShopperPatch,
} from './repositories/orders/shopper.repository';
export {
  SupplierRepository,
  type SupplierListRow,
  type SupplierPatch,
} from './repositories/purchasing/supplier.repository';
export {
  PurchaseOrderRepository,
  type PurchaseLinePatch,
  type PurchaseLineRow,
  type PurchaseOrderPatch,
  type PurchaseOrderRow,
  type PurchaseOrderSummaryRow,
  type PurchaseUnitsRow,
} from './repositories/purchasing/purchase-order.repository';
export {
  PurchaseReceiptRepository,
  type PurchaseHistoryRow,
  type PurchaseReceiptLineRow,
  type PurchaseReceiptRow,
} from './repositories/purchasing/purchase-receipt.repository';
export { LocationRepository, type LocationList } from './repositories/delivery/location.repository';
export {
  DeliveryZoneRepository,
  type DeliveryZonePatch,
  type ZoneAreas,
  type ZoneLimitedProduct,
} from './repositories/delivery/delivery-zone.repository';
export {
  PlatformLibraryRepository,
  type PlatformOptionSetPatch,
} from './repositories/catalogue/platform-library.repository';
export type { TenantOperatorFactsRow } from './repositories/tenancy/tenant.repository';
export type {
  AuditListFilters,
  AuditListRow,
  RecentAuditEntryRow,
} from './repositories/platform/platform-audit-log.repository';
export type { QueuedPlanPaymentRow } from './repositories/billing/plan-payments.repository';
export {
  ManualEntryRepository,
  type ManualEntryFilters,
  type ManualEntryRow,
} from './repositories/billing/manual-entry.repository';
export { PaymentEvidenceRepository } from './repositories/billing/payment-evidence.repository';
