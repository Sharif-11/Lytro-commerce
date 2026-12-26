import { MetaSignalsModule } from '../meta-signals/meta-signals.module';
import { Module } from '@nestjs/common';
import { FraudCheckQueueModule } from '../fraud-checks/fraud-check-queue.module';
import { PlatformAdEventsModule } from '../platform-ads/platform-ad-events.module';
import { SmsEventQueueModule } from '../sms-events/sms-event-queue.module';
import { LiveModule } from '../shared/live/live.module';
import { IdempotencyModule } from '../../common/idempotency/idempotency.module';
import { DrizzleIncompleteOrderStore } from '../../database/adapters/incomplete-orders.adapter';
import { DrizzleOrderStore } from '../../database/adapters/orders.adapter';
import { DrizzleSalesStore } from '../../database/adapters/sales.adapter';
import { BalanceModule } from '../balance/balance.module';
import { CatalogueModule } from '../catalogue/catalogue.module';
import { CustomersModule } from '../customers/customers.module';
import { DeliveryModule } from '../delivery/delivery.module';
import { InventoryModule } from '../inventory/inventory.module';
import { FairUseModule } from '../fair-use/fair-use.module';
import { PlatformSettingsModule } from '../platform-settings/platform-settings.module';
import { StaffModule } from '../staff/staff.module';
import { UsageWarningsModule } from '../usage-warnings/usage-warnings.module';
import { QuotaLocks } from './services/quota-locks';
import { HandlingQuota } from './services/handling-quota';
import { IncompleteOrders } from './services/incomplete-orders';
import { OrderAccessSteps } from './services/order-access-steps';
import { OrderFulfilment } from './services/order-fulfilment';
import { OrderPayments } from './services/order-payments';
import { OrderPicker } from './services/order-picker';
import { OrderPricing } from './services/order-pricing';
import { OrderCombos } from './services/order-combos';
import { OrderTracking } from './services/order-tracking';
import { OrderService } from './services/order.service';
import { OrdersEraser } from './services/orders-eraser';
import { PaymentRecorder } from './services/payment-recorder';
import { SalesFigures } from './services/sales-figures';
import { INCOMPLETE_ORDER_STORE, ORDER_NOTIFIER, ORDER_STORE, SALES_STORE } from './tokens';
import { BellOrderNotifier } from '../notifications/notifiers/bell-notifiers';
import { NotificationsModule } from '../notifications/notifications.module';

// D4-12: the orders module -- orders, their items, numbering, pricing (D4-9), the call log, status and tracking
// (ORD-17), the notice of a shopper's order (ORD-20, D4-10), moving an order by hand with its handling limits
// (Slice 4.3), and the payments staff record on it (Slice 4.3b). It depends on catalogue, inventory, delivery, balance (the shop's rate per kg, the pay-as-you-go fee),
// customers and the usage warnings; none of them depends back on it.
@Module({
  imports: [
    NotificationsModule,
    BalanceModule,
    CatalogueModule,
    CustomersModule,
    DeliveryModule,
    IdempotencyModule,
    InventoryModule,
    PlatformSettingsModule,
    // PAYG-FAIR-USE-PLAN: the switch that decides what a pay-as-you-go booking holds.
    FairUseModule,
    SmsEventQueueModule,
    FraudCheckQueueModule,
    // MKT-02, MKT-04: a shop's first order told to Lytro's own Meta pixel.
    PlatformAdEventsModule,
    // MO-2: a shopper's order's news told to its shop's own Meta pixel.
    MetaSignalsModule,
    StaffModule,
    UsageWarningsModule,
    // The live orders (the owner, 2026-12-13): an order made by hand or changed, told to the shop's open screens.
    LiveModule,
  ],
  providers: [
    { provide: ORDER_STORE, useClass: DrizzleOrderStore },
    { provide: ORDER_NOTIFIER, useExisting: BellOrderNotifier },
    { provide: SALES_STORE, useClass: DrizzleSalesStore },
    // MORE-ORDERS-PLAN MO-4: the shop's incomplete orders.
    { provide: INCOMPLETE_ORDER_STORE, useClass: DrizzleIncompleteOrderStore },
    IncompleteOrders,
    HandlingQuota,
    OrderAccessSteps,
    QuotaLocks,
    OrderFulfilment,
    OrderPayments,
    OrderPicker,
    OrderPricing,
    OrderCombos,
    OrderService,
    OrderTracking,
    OrdersEraser,
    PaymentRecorder,
    SalesFigures,
  ],
  exports: [
    // Slice 4.8a: New order's Add an item, for the orders routes.
    OrderPicker,
    // MO-4: the public draft route, the orders routes, Home and the console.
    IncompleteOrders,
    HandlingQuota,
    OrderAccessSteps,
    // OVER-QUOTA-ORDERS-DESIGN: orders past the plan's quota, for the public order route, the plan's start and Home.
    QuotaLocks,
    OrderFulfilment,
    OrderPayments,
    OrderService,
    OrderPricing,
    OrderTracking,
    OrdersEraser,
    PaymentRecorder,
    ORDER_NOTIFIER,
    SalesFigures,
  ],
})
export class OrdersModule {}
