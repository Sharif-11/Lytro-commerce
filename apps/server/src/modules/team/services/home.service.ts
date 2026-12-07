import { Inject, Injectable } from '@nestjs/common';
import {
  BatchState,
  LOW_BALANCE_AMOUNT,
  limitOf,
  Permission,
  PlanPaymentKind,
  SalesBucket,
  SETUP_FIRST_GROUP,
  setupDoneOf,
} from '@lytronix/validators';
import { dhakaDate, dhakaDayStart, usageCycleStart } from '../../../common/time';
import { BalanceService } from '../../balance/services/balance.service';
import { toPaisa } from '../../balance/services/money';
import { ShopLinkSharing } from '../../balance/services/shop-link-sharing';
import { ProductService } from '../../catalogue/services/product.service';
import { DeliveryZoneService } from '../../delivery/services/delivery-zone.service';
import { BatchService } from '../../inventory/services/batch.service';
import { ListenerDevices } from '../../listener/services/listener-devices';
import { PaymentMethods } from '../../payment-methods/services/payment-methods';
import { PaymentsList } from '../../payment-review/services/payments-list';
import { StockService } from '../../inventory/services/stock.service';
import { IncompleteOrders } from '../../orders/services/incomplete-orders';
import { OrderService } from '../../orders/services/order.service';
import { daysEnding } from '../../visits/services/visit-days';
import { FUNNEL_DAYS, VisitReads } from '../../visits/services/visit-reads';
import { SalesFigures } from '../../orders/services/sales-figures';
import type { OrderHomeView } from '../../orders/types/orders';
import { MediaService } from '../../media/services/media.service';
import { PlanPaymentsService } from '../../payments/services/plan-payments.service';
import { ApiKeyService } from '../../public-api/services/api-key.service';
import { RequestQuota } from '../../public-api/services/request-quota';
import { SmsSettingsService } from '../../sms-events/services/sms-settings.service';
import { EssentialSmsUsageService } from '../../sms-usage/services/essential-sms-usage.service';
import { StaffService } from '../../staff/services/staff.service';
import type { TenantSummary } from '../../tenancy/types/tenant-summary';
import { TutorialLibrary } from '../../tutorials/services/tutorial-library';
import type { HomeFunnel, HomeView, SetupChecklist } from '../types/home';
import { WhatsAppOffer } from './whatsapp-offer';

// BAL-03: a top-up's payment. BIL-04, PLN-14: a plan's, a renewal's, an upgrade's or an add-on's.
const TOP_UP_KINDS = [PlanPaymentKind.TopUp];
const PLAN_KINDS = [
  PlanPaymentKind.Purchase,
  PlanPaymentKind.Renewal,
  PlanPaymentKind.Upgrade,
  PlanPaymentKind.Addon,
];

// BAL-13: at or below this, in paisa, the balance is low.
const LOW_BALANCE_PAISA = BigInt(LOW_BALANCE_AMOUNT) * 100n;

/**
 * TENANT-DASHBOARD-DESIGN §7.1: what Home shows, in one read -- the queue's counts, the "Right now" figures and the
 * set-up checklist (SUP-01). Every member may read it; each part is read only for a caller who holds its permission
 * (STF-11), so a staff member sees their own jobs and nothing more, and the checklist is the owner's.
 */
@Injectable()
export class HomeService {
  constructor(
    @Inject(StaffService) private readonly staff: StaffService,
    @Inject(ProductService) private readonly products: ProductService,
    @Inject(BatchService) private readonly batches: BatchService,
    @Inject(BalanceService) private readonly balance: BalanceService,
    @Inject(EssentialSmsUsageService) private readonly sms: EssentialSmsUsageService,
    @Inject(SmsSettingsService) private readonly smsSettings: SmsSettingsService,
    @Inject(PlanPaymentsService) private readonly payments: PlanPaymentsService,
    @Inject(RequestQuota) private readonly requests: RequestQuota,
    @Inject(DeliveryZoneService) private readonly zones: DeliveryZoneService,
    @Inject(MediaService) private readonly media: MediaService,
    @Inject(ShopLinkSharing) private readonly links: ShopLinkSharing,
    @Inject(ApiKeyService) private readonly keys: ApiKeyService,
    @Inject(OrderService) private readonly orders: OrderService,
    @Inject(SalesFigures) private readonly sales: SalesFigures,
    @Inject(StockService) private readonly stockLevels: StockService,
    @Inject(PaymentMethods) private readonly methods: PaymentMethods,
    @Inject(PaymentsList) private readonly shopPayments: PaymentsList,
    @Inject(ListenerDevices) private readonly phones: ListenerDevices,
    @Inject(TutorialLibrary) private readonly tutorials: TutorialLibrary,
    @Inject(WhatsAppOffer) private readonly whatsappOffer: WhatsAppOffer,
    @Inject(IncompleteOrders) private readonly incomplete: IncompleteOrders,
    @Inject(VisitReads) private readonly visits: VisitReads,
  ) {}

  async view(tenant: TenantSummary, userId: string | null, now = new Date()): Promise<HomeView> {
    const held =
      userId === null ? null : new Set((await this.staff.permissionsOf(tenant, userId)) ?? []);
    const may = (permission: Permission): boolean => held === null || held.has(permission);
    const counts = may(Permission.ProductsRead) || may(Permission.InventoryRead);

    // BIL-19: the payment needing the seller, among the kinds they may read.
    const attentionKinds = [
      ...(may(Permission.BalanceRead) ? TOP_UP_KINDS : []),
      ...(may(Permission.PaymentsRead) ? PLAN_KINDS : []),
    ];

    const [
      states,
      expiring,
      balance,
      freeSms,
      topUps,
      plans,
      needingYou,
      staff,
      fastSpend,
      short,
      orders,
      toVerify,
    ] = await Promise.all([
      counts ? this.products.stateCounts(tenant.id) : null,
      may(Permission.InventoryRead)
        ? this.batches.shopBatches(
            tenant.id,
            { state: BatchState.Expiring, page: 1, limit: 1 },
            false,
          )
        : null,
      may(Permission.BalanceRead) ? this.balance.current(tenant.id) : null,
      may(Permission.BalanceRead) ? this.sms.currentUsage(tenant.id, now) : null,
      may(Permission.BalanceRead) ? this.payments.beingChecked(tenant.id, TOP_UP_KINDS) : null,
      may(Permission.PaymentsRead) ? this.payments.beingChecked(tenant.id, PLAN_KINDS) : null,
      attentionKinds.length > 0
        ? this.payments.needingAttention(tenant.id, attentionKinds, now)
        : null,
      may(Permission.StaffRead) ? this.staff.countWithoutPassword(tenant.id) : null,
      may(Permission.KeysManage)
        ? this.requests.fastSpendAlertedAt(tenant.id, usageCycleStart(tenant, now))
        : null,
      may(Permission.InventoryRead) ? this.stockLevels.shortProducts(tenant.id) : null,
      may(Permission.OrdersRead) ? this.orderFigures(tenant.id, now) : null,
      may(Permission.PaymentsRead) ? this.shopPayments.toVerifyCount(tenant.id) : null,
    ]);
    // MORE-ORDERS-PLAN MO-4, MO-6: the incomplete orders to call and the funnel card, for whoever may read orders.
    const [incompleteOrders, funnel] = may(Permission.OrdersRead)
      ? await Promise.all([this.incomplete.count(tenant.id, now), this.funnelOf(tenant.id, now)])
      : [null, null];

    const checklist =
      userId === null ? await this.checklist(tenant.id, (states?.total ?? 0) > 0, now) : null;
    return {
      products:
        states && may(Permission.ProductsRead)
          ? { total: states.total, active: states.active }
          : null,
      stock:
        states && expiring
          ? { low: states.low, out: states.out, expiringBatches: expiring.total, short: short ?? 0 }
          : null,
      orders,
      balance:
        balance && freeSms
          ? {
              amount: balance.amount,
              low: toPaisa(balance.amount) <= LOW_BALANCE_PAISA,
              freeSms: {
                used: freeSms.monthly,
                limit: limitOf(tenant.planLimits, 'essential_sms_monthly'),
              },
            }
          : null,
      topUpsBeingChecked: topUps,
      paymentsBeingChecked: plans,
      paymentsToVerify: toVerify,
      paymentNeedingYou: needingYou,
      staffWithoutPassword: staff,
      fastSpendAlertedAt: fastSpend,
      checklist,
      // §7.49a: the set-up card's videos, the owner's alone; they fold with the card.
      tutorialsHead: checklist
        ? await this.tutorials.homeHead(tenant.id, setupDoneOf(checklist) === SETUP_FIRST_GROUP)
        : null,
      incompleteOrders,
      funnel,
    };
  }

  /** Slice 4.8b: Home's order figures, the month's sales the Sales page's own figure (STA-01). */
  private async orderFigures(tenantId: string, now: Date): Promise<OrderHomeView> {
    const [counts, month] = await Promise.all([
      this.orders.homeCounts(tenantId, now),
      this.sales.sales(tenantId, { bucket: SalesBucket.Month }, false, now),
    ]);
    return { ...counts, monthSales: month.totals.revenue };
  }

  /** MO-6: the visits' funnel with the orders shoppers placed over the same spans; never in the way of Home. */
  private async funnelOf(tenantId: string, now: Date): Promise<HomeFunnel | null> {
    try {
      const days = daysEnding(dhakaDate(now), FUNNEL_DAYS);
      const [funnel, todayOrders, weekOrders] = await Promise.all([
        this.visits.shopFunnel(tenantId, now),
        this.orders.countShopperPlacedSince(tenantId, dhakaDayStart(dhakaDate(now))),
        this.orders.countShopperPlacedSince(tenantId, dhakaDayStart(days[0] ?? dhakaDate(now))),
      ]);
      return {
        today: { ...funnel.today, orders: todayOrders },
        week: { ...funnel.week, orders: weekOrders },
        topChannel: funnel.topChannel,
      };
    } catch {
      return null;
    }
  }

  /** SUP-01: a link of the shop's was copied or shared -- recorded once, for every device. */
  recordLinkShared(tenantId: string, now = new Date()): Promise<void> {
    return this.links.record(tenantId, now);
  }

  /** SUP-01: the set-up items the server can tell, for the owner. */
  private async checklist(
    tenantId: string,
    firstProduct: boolean,
    now: Date,
  ): Promise<SetupChecklist> {
    const [delivery, logo, linkShared, keys, wallet, phones, smsEvents, whatsapp, owner] =
      await Promise.all([
        this.zones.settings(tenantId),
        this.media.logoOf(tenantId),
        this.links.shared(tenantId),
        this.keys.list(tenantId),
        this.methods.hasLiveAccount(tenantId),
        this.phones.list(tenantId),
        this.smsSettings.eventsChosen(tenantId),
        this.whatsappOffer.of(tenantId),
        this.staff.ownerContact(tenantId),
      ]);
    const inside = delivery.zones.find((zone) => zone.isHome);
    const outside = delivery.zones.find((zone) => zone.isFallback);
    return {
      deliveryCharges: {
        area: delivery.homeArea.label,
        inside: inside?.charge ?? '0.00',
        outside: outside?.charge ?? '0.00',
      },
      firstProduct,
      logo: logo !== null,
      linkShared,
      wallet,
      smsEvents,
      listenerPhone: phones.active > 0,
      whatsapp: whatsapp.set,
      whatsappOffer: whatsapp.offer,
      ownerPhone: Boolean(owner?.phone),
      apiKey: keys.some(
        (key) =>
          key.revokedAt === null &&
          (key.expiresAt === null || key.expiresAt.getTime() > now.getTime()),
      ),
    };
  }
}
