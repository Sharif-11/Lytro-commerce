import { MetaOrderNews } from '../../meta-signals/services/meta-order-news';
import { Inject, Injectable } from '@nestjs/common';
import type {
  InsertOrder,
  NewOrderHistory,
  OrderHomeCounts,
  OrderPatch,
  SelectOrderLineComponent,
  Transaction,
} from '@lytronix/db';
import {
  ActorType,
  AttributeDataType,
  AuditAction,
  bdMobileNumber,
  CallOutcome,
  FieldProblemCode,
  FulfillmentStatus,
  FulfilmentType,
  fulfilmentProblems,
  MEASURED_STOCK_UNITS,
  OrderAccess,
  type OrderLockReason,
  OrderHistoryField,
  OrderPaymentStatus,
  OrderSource,
  OrderStatus,
  ParcelState,
  ServerFieldProblemCode,
  SHIPPED_FULFILLMENT,
  SmsEvent,
  StatusOverride,
  StockUnit,
  visibleOrderStatus,
  type CancelOrderInput,
  CancelReason,
  type CreateOrderInput,
  type LogCallInput,
  type OrderListQuery,
  type OverrideOrderInput,
  type UpdateOrderInput,
  type OrderQuantityRule,
  type QuantityRule,
  DeliveryFreeBy,
} from '@lytronix/validators';
import { ApiError, FieldsError, type InvalidField } from '../../../common/api-error';
import { largeImageUrlOf } from '../../../common/media-links';
import { OrderKept } from '../../../common/errors/order-kept';
import {
  IdempotencyService,
  type IdempotencyClaim,
} from '../../../common/idempotency/idempotency.service';
import { DAY_MS, dhakaDate, dhakaDayStart, startOfDayDhaka } from '../../../common/time';
import { toPaisa } from '../../balance/services/money';
import { CatalogueActivity, type ResolvedActor } from '../../catalogue/services/catalogue-activity';
import type { CatalogueActor, OrderableVariant } from '../../catalogue/types/catalogue';
import { CustomerService } from '../../customers/services/customer.service';
import { LocationService } from '../../delivery/services/location.service';
import type { DeliveryPlace, ResolvedZoneView } from '../../delivery/types/delivery';
import { ReservationService } from '../../inventory/services/reservation.service';
import { IncompleteOrders } from './incomplete-orders';
import { OrderCombos } from './order-combos';
import { OrderAccessSteps } from './order-access-steps';
import { QuotaLocks, type QuotaShop } from './quota-locks';
import { OrderMask } from './order-mask';
import { milli } from '../../inventory/services/stock-state';
import { FraudCheckQueue } from '../../fraud-checks/services/fraud-check-queue';
import { PlatformAdEvents } from '../../platform-ads/services/platform-ad-events';
import { ShopLive } from '../../shared/live/shop-live';
import { SmsEventQueue } from '../../sms-events/services/sms-event-queue';
import { StaffService } from '../../staff/services/staff.service';
import type { OrderStore } from '../ports/order-store';
import { ORDER_STORE } from '../tokens';
import type {
  LineCapturedSnapshot,
  LineModifierSnapshot,
  NewOrderLine,
  OrderComponentView,
  OrderCreated,
  OrderItemView,
  OrderLineRecord,
  OrderPage,
  OrderPerson,
  OrderQuote,
  OrderRecord,
  OrderView,
  OrderWarning,
  UnnumberedOrder,
} from '../types/orders';
import type { HandlingShop } from './handling-quota';
import { newTrackingId, orderNumberOf } from './order-numbers';
import {
  chooseModifiers,
  OrderPricing,
  priceWithModifiers,
  taxesOf,
  type OrderPrice,
  type PricingLine,
  type UnnamedAddOns,
} from './order-pricing';
import { PaymentRecorder, paymentEntryOf } from './payment-recorder';

// ORD-05: how many tracking IDs are drawn before giving up; a clash is one in a trillion.
const TRACKING_DRAWS = 5;
// LIF-16: how many orders the export reads at a time.
const EXPORT_BATCH = 500;
// ORD-09 (Slice 4.8a): how many of the shop's couriers the ship sheet offers as chips.
const RECENT_COURIERS = 8;
// ORD-12: an order with any of these has had money verified on it, so it is cancelled or returned instead.
const PAID: readonly OrderPaymentStatus[] = [
  OrderPaymentStatus.PartiallyPaid,
  OrderPaymentStatus.Paid,
  OrderPaymentStatus.Refunded,
];

/** QD-39: the rules staff removed on the order, by product, for its activity entry; nothing when none is removed. */
function removedRulesOf(rules: readonly OrderQuantityRule[]): { removedRules?: string } {
  const removed = rules.filter((rule) => rule.removed).map((rule) => rule.productName);
  return removed.length === 0 ? {} : { removedRules: removed.join(', ') };
}

function money(value: number): string {
  return value.toFixed(2);
}

function quantityText(value: number): string {
  return value.toFixed(3);
}

/** An item as entered, and (ORD-11) the stored line it keeps, when it is one already on the order. */
interface ItemEntry {
  item: CreateOrderInput['items'][number];
  kept: OrderLineRecord | null;
}

/** QD-14: the rule a line is priced by -- the order's kept copy of its product's, else the product's own now. */
function ruleOfLine(
  kept: OrderQuantityRule | undefined,
  own: QuantityRule | null,
): QuantityRule | null {
  if (kept === undefined) return own;
  return { minQuantity: kept.minQuantity, kind: kept.kind, amount: kept.amount };
}

/** One item ready to price and store: its snapshot, and what pricing reads of it. */
interface PlannedLine {
  /** ORD-06: its unit price was set by hand, so the history records it. */
  byHand: boolean;
  /** MNU-02: the unit price the server works out -- the variant's, with the choices priced in. */
  workedPrice: string;
  row: Omit<NewOrderLine, 'position' | 'itemTotal' | 'deliveryCharge' | 'advance' | 'taxAmount'>;
  pricing: PricingLine;
  kept: OrderLineRecord | null;
}

/** What makes one new order, whoever enters it: staff from the dashboard (ORD-01), or a shopper through a key (ORD-02). */
export interface NewOrderSpec {
  source: OrderSource;
  type: FulfilmentType;
  customerName: string | null;
  phone: string | null;
  /** A delivery's thana, or (ONBOARDING-FLOW-DESIGN §7.2) the inside or outside a shopper chose; null for the rest. */
  place: DeliveryPlace | null;
  deliveryAddress: string | null;
  tableRef: string | null;
  items: CreateOrderInput['items'];
  discount: string;
  /** ORD-06: the delivery charge staff set by hand, or null to work it out. */
  byHand: string | null;
  /** QD-11: the products whose rule staff removed on this order; a shopper's order removes none. */
  removedRules?: readonly string[];
  confirmed: boolean;
  notes: string | null;
  /** LND-07: what the shopper wrote for the shop. */
  shopperNote: string | null;
  /** The staff member who entered it, or null for a shopper's order. */
  by: string | null;
  /** Whom the activity entry names (API-21: the key, for a shopper's order), and what else it records. */
  actor: ResolvedActor;
  audited: Record<string, unknown>;
  /** ORD-02: refused what a shopper may not order, rather than warned. */
  shopper: boolean;
  /** MNU-02: what an add-on group an item does not name takes; left out, its defaults. */
  unnamedAddOns?: UnnamedAddOns;
  /** PAY-01 (Phase 5 Slice 5.2): whether a shopper can pay an advance online; null for staff. */
  onlinePayment: OnlinePayment | null;
  /**
   * PYG-22 (PF-1, PF-20): how it starts -- locked for a pay-as-you-go shop's order from Lytro with fair use on, open
   * otherwise. A locked order makes no customer until its phone is shown (PF-27, CUS-01 amended).
   */
  access?: OrderAccess;
  /** OVER-QUOTA-ORDERS-DESIGN §5: why a locked order is locked -- pay-as-you-go or past the plan's quota. */
  lockReason?: OrderLockReason | null;
  /** MORE-ORDERS-PLAN MO-4: the incomplete order this one was made from (অর্ডার বানান), marked with it. */
  fromIncompleteId?: string | null;
}

/**
 * Slice 5.2: a shopper's way to pay an advance -- ready (the shop takes online payments and the shopper said where to
 * return), not sent (the shopper said nothing), or unavailable (the shop has no payment method shoppers can use).
 */
export type OnlinePayment = 'ready' | 'not_sent' | 'unavailable';

// CRR-12: how much of a parcel's news its order shows.
const PARCEL_NEWS_SHOWN = 50;

// The server acting on its own: the minute pass cancelling an order whose advance never came (D5-4).
const SYSTEM: ResolvedActor = { id: null, ip: null, type: ActorType.System };

/** A new order as made, for its caller to word, or the reply its idempotency key already holds. */
export type OrderMade =
  | { replayed: true; body: unknown }
  | {
      replayed: false;
      order: OrderRecord;
      lines: OrderLineRecord[];
      warnings: OrderWarning[];
    };

/** Where an order goes: the thana, and the zone and rate per kg it was priced with. */
interface Destination {
  location: ResolvedZoneView['location'] | null;
  zone: {
    id: string;
    name: { en: string; bn: string };
    charge: string;
    noDelivery: boolean;
  } | null;
  extraChargePerKg: string;
}

function totalsOf(
  price: OrderPrice,
): Pick<
  OrderRecord,
  | 'subtotal'
  | 'deliveryCharge'
  | 'discount'
  | 'grandTotal'
  | 'advanceDue'
  | 'codAmount'
  | 'due'
  | 'deliveryWaived'
  | 'deliveryFreeBy'
  | 'quantityRules'
> {
  return {
    subtotal: price.subtotal,
    // QD-7, QD-12: what delivery free took off, by what, and the copy of each rule it was priced with.
    deliveryWaived: price.deliveryWaived,
    deliveryFreeBy: price.deliveryFreeBy,
    quantityRules: price.quantityRules,
    deliveryCharge: price.deliveryCharge,
    discount: price.discount,
    grandTotal: price.grandTotal,
    advanceDue: price.advanceDue,
    codAmount: price.codAmount,
    // ORD-06: what is due before any payment; the payments recorded on it come off it (PaymentRecorder).
    due: price.grandTotal,
  };
}

/** ORD-47: a photo as an order keeps it, with its large rendition for the lightbox. */
function pictureOf(
  mediaId: string | null,
  url: string | null,
): { mediaId: string; url: string; largeUrl: string } | null {
  return mediaId !== null && url !== null ? { mediaId, url, largeUrl: largeImageUrlOf(url) } : null;
}

/**
 * The owner, 2026-11-19: a combo's item as ordered, with its SKU, unit and photo. A component written before those were
 * kept (its unit is null) shows its variant's current ones, from `current`.
 */
function componentView(
  component: SelectOrderLineComponent,
  current: ReadonlyMap<string, OrderableVariant>,
): OrderComponentView {
  const now =
    component.stockUnit === null && component.variantId !== null
      ? current.get(component.variantId)
      : undefined;
  return {
    partPosition: component.partPosition,
    productId: component.productId,
    variantId: component.variantId,
    productName: component.productName,
    attributes: component.attributeValues,
    quantity: component.quantity,
    sku: component.sku ?? now?.sku ?? null,
    stockUnit: component.stockUnit ?? now?.stockUnit ?? StockUnit.Piece,
    thumbnail:
      pictureOf(component.thumbnailMediaId, component.thumbnailUrl) ??
      (now?.thumbnail ? pictureOf(now.thumbnail.mediaId, now.thumbnail.url) : null),
  };
}

function itemView(
  line: OrderLineRecord,
  components: SelectOrderLineComponent[],
  current: ReadonlyMap<string, OrderableVariant>,
): Omit<OrderItemView, 'short' | 'ahead'> {
  return {
    components: components
      .filter((component) => component.orderLineId === line.id)
      .map((component) => componentView(component, current)),
    id: line.id,
    productId: line.productId,
    variantId: line.variantId,
    productName: line.productName,
    sku: line.sku,
    attributes: line.attributeValues,
    captured: line.capturedValues,
    thumbnail: pictureOf(line.thumbnailMediaId, line.thumbnailUrl),
    stockUnit: line.stockUnit,
    listPrice: line.listPrice,
    unitPrice: line.unitPrice,
    quantity: line.quantity,
    packAmount: line.packAmount,
    itemDiscount: line.itemDiscount,
    ruleDiscount: line.ruleDiscount,
    itemTotal: line.itemTotal,
    weightKg: line.weightKg,
    ownDeliveryCharge: line.ownDeliveryCharge,
    deliveryMode: line.deliveryMode,
    deliveryCharge: line.deliveryCharge,
    paymentPolicy: line.paymentPolicy,
    advance: line.advance,
    taxClassName: line.taxClassName,
    taxRate: line.taxRate,
    taxAmount: line.taxAmount,
    modifiers: line.modifiers,
    returnedQuantity: line.returnedQuantity,
  };
}

function statusOf(order: OrderRecord): OrderStatus {
  return visibleOrderStatus({
    paymentStatus: order.paymentStatus,
    fulfillmentStatus: order.fulfillmentStatus,
    confirmed: order.confirmedAt !== null,
    override: order.statusOverride,
  });
}

/**
 * ORD-01 to ORD-14, ORD-41, ORD-45, ORD-46, ORD-51, ORD-52, PRD-07, MNU-04 (Phase 4 Slice 4.1): a shop's orders as staff
 * enter and handle them. An order is made in one transaction -- its idempotency key, the day's number, its customer, its
 * items priced by `priceOrder` and snapshotted, the stock they hold, its history and its activity entry -- all or
 * nothing. Its items change until it ships, holding their stock afresh; a call confirms it, holds it until a call-back
 * time, or cancels it with its reason, letting its stock go; staff may hold it or put it in review by hand; and before it
 * ships, with nothing paid, it may be deleted. Every change works its customer's figures out again (CUS-01).
 */
@Injectable()
export class OrderService {
  constructor(
    @Inject(MetaOrderNews) private readonly metaNews: MetaOrderNews,
    @Inject(ORDER_STORE) private readonly store: OrderStore,
    @Inject(OrderPricing) private readonly pricing: OrderPricing,
    @Inject(ReservationService) private readonly reservations: ReservationService,
    @Inject(CustomerService) private readonly customers: CustomerService,
    @Inject(LocationService) private readonly locations: LocationService,
    @Inject(CatalogueActivity) private readonly activity: CatalogueActivity,
    @Inject(StaffService) private readonly staff: StaffService,
    @Inject(IdempotencyService) private readonly idempotency: IdempotencyService,
    @Inject(PaymentRecorder) private readonly payments: PaymentRecorder,
    @Inject(OrderCombos) private readonly combos: OrderCombos,
    @Inject(SmsEventQueue) private readonly smsEvents: SmsEventQueue,
    @Inject(FraudCheckQueue) private readonly fraudChecks: FraudCheckQueue,
    @Inject(OrderAccessSteps) private readonly access: OrderAccessSteps,
    @Inject(QuotaLocks) private readonly quota: QuotaLocks,
    @Inject(PlatformAdEvents) private readonly platformAds: PlatformAdEvents,
    @Inject(IncompleteOrders) private readonly incomplete: IncompleteOrders,
    // The live orders (the owner, 2026-12-13): an order made by hand or changed, told to the shop's open screens once its
    // transaction has committed, so Home's stack and the lists read it at once. A refused change tells nothing.
    @Inject(ShopLive) private readonly live: Pick<ShopLive, 'orderChanged'>,
  ) {}

  /**
   * OVER-QUOTA-ORDERS-DESIGN OQ-3, OQ-4, OQ-15: an order locked past the plan's quota, opened with credits -- name, phone,
   * address, note and every action at once. Short of credits it is refused and the order stays locked; a trial's can't
   * be bought (OQ-5); a second tap charges nothing.
   */
  async unlockQuota(shop: QuotaShop, orderId: string, actor: CatalogueActor): Promise<OrderView> {
    const tenantId = shop.id;
    const who = await this.activity.resolve(tenantId, actor);
    const done = await this.store.run(tenantId, async (tx) => {
      const order = await this.find(tx, tenantId, orderId, true);
      const opened = await this.quota.unlockWithin(tx, shop, order, who, 'credits', new Date());
      return this.viewWithin(tx, tenantId, opened, []);
    });
    await this.live.orderChanged(tenantId, orderId);
    return done;
  }

  /** OQ-12: every order locked past the quota, opened together for the credits the seller saw. */
  async unlockAllQuota(
    shop: QuotaShop,
    credits: number,
    actor: CatalogueActor,
  ): Promise<{ unlocked: number; charged: string }> {
    const who = await this.activity.resolve(shop.id, actor);
    const done = await this.store.run(shop.id, (tx) =>
      this.quota.unlockAllWithin(tx, shop, who, credits, new Date()),
    );
    for (const id of done.unlocked) await this.live.orderChanged(shop.id, id);
    return { unlocked: done.unlocked.length, charged: done.charged };
  }

  /**
   * PYG-22 (PAYG-FAIR-USE-PLAN PF-2, PF-31): a locked pay-as-you-go order's phone shown, ৳7 from the balance -- its name,
   * phone and note, and its customer made. Short of balance the step is refused and the order stays locked. A second tap
   * on an order already opened charges nothing.
   */
  async showPhone(shop: HandlingShop, orderId: string, actor: CatalogueActor): Promise<OrderView> {
    const tenantId = shop.id;
    const who = await this.activity.resolve(tenantId, actor);
    const done = await this.store.run(tenantId, async (tx) => {
      const order = await this.find(tx, tenantId, orderId, true);
      const shown = await this.access.showPhoneWithin(tx, tenantId, order, who, new Date(), shop);
      return this.viewWithin(tx, tenantId, shown, []);
    });
    await this.live.orderChanged(tenantId, orderId);
    return done;
  }

  /**
   * ORD-01, ORD-07, ORD-22, PRD-07, D4-8: an order entered by staff, holding its stock, once per idempotency key; a
   * payment received as it was entered is saved with it, verified (agreed 2026-10-30).
   */
  async create(
    tenantId: string,
    input: CreateOrderInput,
    actor: CatalogueActor,
    claim: IdempotencyClaim,
  ): Promise<OrderCreated> {
    const type = input.fulfilmentType ?? FulfilmentType.Delivery;
    const place = type === FulfilmentType.Delivery ? await this.pricing.placeOf(input) : null;
    const who = await this.activity.resolve(tenantId, actor);
    const byHand = type === FulfilmentType.Delivery && input.deliveryCharge != null;
    const created = await this.store.run(tenantId, async (tx): Promise<OrderCreated> => {
      const made = await this.makeWithin(tx, tenantId, claim, {
        source: OrderSource.Dashboard,
        type,
        customerName: input.customerName ?? null,
        phone: input.phone ?? null,
        place,
        deliveryAddress: input.deliveryAddress ?? null,
        tableRef: input.tableRef ?? null,
        items: input.items,
        discount: money(input.discount ?? 0),
        byHand: byHand ? money(input.deliveryCharge ?? 0) : null,
        removedRules: input.removedRules ?? [],
        confirmed: input.status === OrderStatus.Confirmed,
        notes: input.notes ?? null,
        shopperNote: null,
        by: who.id,
        actor: who,
        audited: {},
        shopper: false,
        onlinePayment: null,
        fromIncompleteId: input.fromIncompleteId ?? null,
      });
      if (made.replayed) return made;
      const order =
        input.payment !== undefined
          ? await this.payments.recordWithin(
              tx,
              tenantId,
              made.order,
              paymentEntryOf(input.payment),
              who,
              'payment.',
            )
          : made.order;
      const view = await this.viewWithin(tx, tenantId, order, made.warnings);
      await this.idempotency.completeWithin(tx, claim, 201, view);
      return { replayed: false, order: view };
    });
    if (!created.replayed) await this.live.orderChanged(tenantId, created.order.id);
    return created;
  }

  /** Runs `work` in one of the shop's transactions, for a caller making an order with `makeWithin` (ORD-02). */
  inTransaction<T>(tenantId: string, work: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.store.run(tenantId, work);
  }

  /**
   * ORD-01, ORD-02, ORD-07, PRD-07, D4-8: one new order, whoever enters it, in the caller's transaction: its
   * idempotency key, its customer, its items priced by `priceOrder` and snapshotted, the stock they hold, its history,
   * the day's number and its activity entry. A shopper's order is refused what staff are only warned of (DLV-06,
   * DLV-07) and what a shopper may not order (PRD-06, D4-2). The caller words the reply and stores it with the key.
   */
  async makeWithin(
    tx: Transaction,
    tenantId: string,
    claim: IdempotencyClaim,
    spec: NewOrderSpec,
  ): Promise<OrderMade> {
    const claimed = await this.idempotency.claimWithin(tx, claim);
    if (claimed.replay) return { replayed: true, body: claimed.body };
    const now = new Date();
    // KNOWN-GAPS §75 and §98's lock order: products and levels, then the customer, then the day's counter.
    const access = spec.access ?? OrderAccess.Open;
    const customerId =
      spec.phone !== null && access === OrderAccess.Open
        ? await this.customers.claimWithin(tx, tenantId, spec.phone)
        : null;
    const variants = await this.pricing.variantsWithin(
      tx,
      tenantId,
      spec.items.map((item) => item.variantId),
    );
    const destination = await this.destinationWithin(tx, tenantId, spec.type, spec.place);
    const entries = spec.items.map((item) => ({ item, kept: null }));
    const planned = this.plan(entries, variants, spec.unnamedAddOns);
    // CMB-03: each combo item's components, checked before anything is written.
    const components = await this.combos.plan(tx, tenantId, entries, variants);
    if (spec.shopper) this.refuseForShopper(destination, planned, variants);
    const price = this.priceOf(spec.type, destination, planned, spec.discount, {
      byHand: spec.byHand,
      removedRules: spec.removedRules ?? [],
      freeDeliveryOffer: await this.pricing.freeDeliveryOfferWithin(
        tx,
        tenantId,
        planned.map((line) => line.row.productId),
      ),
    });
    // PAY-01, LND-10, D5-9 (Phase 5 Slice 5.2): a shopper's order needing an advance waits on its payment, Unverified,
    // until the payment is verified -- refused when the shopper has no way to pay it.
    const awaitsPayment = spec.shopper && toPaisa(price.advanceDue) > 0n;
    if (awaitsPayment) this.refuseUnpayable(spec.onlinePayment);
    const made = await this.insertOrder(tx, {
      tenantId,
      source: spec.source,
      fulfilmentType: spec.type,
      customerId,
      customerName: spec.customerName,
      customerPhone: spec.phone,
      locationId: destination.location?.id ?? null,
      deliveryAddress: spec.deliveryAddress,
      tableRef: spec.tableRef,
      ...this.zoneColumns(destination),
      confirmedAt: spec.confirmed ? now : null,
      confirmedBy: spec.confirmed ? spec.by : null,
      ...totalsOf(price),
      ...(awaitsPayment ? { paymentStatus: OrderPaymentStatus.PendingVerification } : {}),
      deliveryChargeByHand: spec.byHand !== null,
      notes: spec.notes,
      shopperNote: spec.shopperNote,
      createdBy: spec.by,
      createdAt: now,
      updatedAt: now,
      access,
      lockReason: access === OrderAccess.Open ? null : (spec.lockReason ?? null),
    });
    const lines = await this.store.insertLines(tx, tenantId, made.id, this.rowsOf(planned, price));
    await this.combos.write(tx, tenantId, lines, components);
    const holds = await this.combos.holdsOf(tx, tenantId, lines);
    await this.combos.naming(holds, lines, () =>
      this.reservations.reserve(
        tx,
        tenantId,
        { orderId: made.id, awaitingPayment: false, lines: holds },
        now,
      ),
    );
    const by = { id: spec.by, ip: spec.actor.ip };
    await this.store.insertHistory(tx, tenantId, [
      {
        orderId: made.id,
        field: OrderHistoryField.Created,
        oldValue: null,
        newValue: awaitsPayment
          ? OrderStatus.Unverified
          : spec.confirmed
            ? OrderStatus.Confirmed
            : OrderStatus.Pending,
        note: null,
        changedBy: spec.by,
      },
      ...this.byHandHistory(made.id, planned, by),
      ...(spec.byHand !== null
        ? [
            this.deliveryHistory(
              made.id,
              this.workedOut(spec.type, destination, planned, price),
              price,
              by,
            ),
          ]
        : []),
    ]);
    await this.customers.recountWithin(tx, tenantId, [customerId]);
    // ORD-04 (D4-4), KNOWN-GAPS §98: the number last, so the day's counter is held only while the order is finished
    // and other orders of the shop wait on it briefly; a rollback still gives the number back.
    const day = dhakaDate(now);
    const order = await this.store.numberOrder(
      tx,
      tenantId,
      made.id,
      orderNumberOf(day, await this.store.nextNumber(tx, tenantId, day)),
    );
    // SMS-01 (Slice 7.2): the shopper's "order placed", and the owner's alert for one from outside the shop.
    await this.smsEvents.queue(tx, {
      tenantId,
      orderId: order.id,
      events: [SmsEvent.OrderPlaced, SmsEvent.NewOrderAlert],
    });
    // FRD-05, D7-50 (Slice 7.5): a delivery collecting cash, from any source, is checked apart from the order, by the
    // shop's rule; queued here so it commits with the order or not at all.
    if (
      order.fulfilmentType === FulfilmentType.Delivery &&
      order.customerPhone !== null &&
      toPaisa(order.codAmount) > 0n
    ) {
      await this.fraudChecks.queue(tx, {
        tenantId,
        orderId: order.id,
        phone: order.customerPhone,
        codAmount: order.codAmount,
      });
    }
    // MORE-ORDERS-PLAN MO-4: an order from the phone settles its incomplete orders at the shop, with the order.
    if (order.customerPhone !== null) {
      await this.incomplete.settleWithin(
        tx,
        tenantId,
        order.customerPhone,
        spec.fromIncompleteId ? { id: spec.fromIncompleteId, orderId: order.id } : null,
      );
    }
    // MKT-02, MKT-04: a shop's first order makes it active for Lytro's own ads; told to Meta once, with the order.
    await this.platformAds.orderMadeWithin(tx, tenantId);
    await this.activity.record(
      tx,
      tenantId,
      spec.actor,
      AuditAction.OrderCreated,
      { type: 'order', id: order.id },
      {
        orderNumber: order.orderNumber,
        items: lines.length,
        grandTotal: order.grandTotal,
        ...removedRulesOf(order.quantityRules),
        ...spec.audited,
      },
    );
    return {
      replayed: false,
      order,
      lines,
      warnings: this.warningsOf(destination, planned, variants),
    };
  }

  /** D4-9: what an order would come to, priced as creation prices it, without making it or holding stock. */
  async quote(tenantId: string, input: CreateOrderInput): Promise<OrderQuote> {
    const type = input.fulfilmentType ?? FulfilmentType.Delivery;
    const place = type === FulfilmentType.Delivery ? await this.pricing.placeOf(input) : null;
    return this.store.run(tenantId, async (tx) => {
      const variants = await this.pricing.variantsWithin(
        tx,
        tenantId,
        input.items.map((item) => item.variantId),
      );
      const destination = await this.destinationWithin(tx, tenantId, type, place);
      const planned = this.plan(
        input.items.map((item) => ({ item, kept: null })),
        variants,
      );
      const price = this.priceOf(type, destination, planned, money(input.discount ?? 0), {
        byHand:
          type === FulfilmentType.Delivery && input.deliveryCharge != null
            ? money(input.deliveryCharge)
            : null,
        removedRules: input.removedRules ?? [],
        freeDeliveryOffer: await this.pricing.freeDeliveryOfferWithin(
          tx,
          tenantId,
          planned.map((line) => line.row.productId),
        ),
      });
      return {
        items: planned.map((line, index) => ({
          variantId: line.row.variantId ?? '',
          productName: line.row.productName,
          listPrice: line.row.listPrice,
          unitPrice: line.row.unitPrice,
          quantity: line.row.quantity,
          modifiers: line.row.modifiers ?? [],
          itemTotal: price.lines[index]?.itemTotal ?? '0.00',
          deliveryCharge: price.lines[index]?.deliveryCharge ?? '0.00',
          advance: price.lines[index]?.advance ?? '0.00',
          ruleDiscount: price.lines[index]?.ruleDiscount ?? '0.00',
        })),
        quantityRules: price.quantityRules,
        deliveryWaived: price.deliveryWaived,
        deliveryFreeBy: price.deliveryFreeBy,
        deliveryZone: destination.zone
          ? {
              id: destination.zone.id,
              name: destination.zone.name,
              charge: destination.zone.charge,
            }
          : null,
        subtotal: price.subtotal,
        deliveryCharge: price.deliveryCharge,
        discount: price.discount,
        grandTotal: price.grandTotal,
        advanceDue: price.advanceDue,
        codAmount: price.codAmount,
        // TAX-03: what the total includes, a line per class.
        taxes: taxesOf(
          planned.map((line, index) => ({
            taxClassName: line.row.taxClassName ?? null,
            taxRate: line.row.taxRate ?? null,
            taxAmount: price.lines[index]?.tax ?? '0.00',
          })),
        ),
        warnings: this.warningsOf(destination, planned, variants),
      };
    });
  }

  /** ORD-14: one order, everything its detail shows. */
  get(tenantId: string, orderId: string): Promise<OrderView> {
    return this.store.run(tenantId, async (tx) =>
      this.viewWithin(tx, tenantId, await this.find(tx, tenantId, orderId, false), []),
    );
  }

  /** ORD-13, ORD-45, ORD-52: a page of the shop's orders, newest first. */
  /** ORD-09 (Slice 4.8a): the couriers the shop has shipped with, the most recent first, for the ship sheet. */
  recentCouriers(tenantId: string): Promise<string[]> {
    return this.store.run(tenantId, (tx) =>
      this.store.recentCouriers(tx, tenantId, RECENT_COURIERS),
    );
  }

  /**
   * Slice 4.8b: Home's order figures -- to confirm, calls due, deliveries to ship, and the orders placed today and
   * yesterday on the Asia/Dhaka calendar.
   */
  homeCounts(tenantId: string, now: Date): Promise<OrderHomeCounts> {
    const todayStart = startOfDayDhaka(now);
    return this.store.run(tenantId, (tx) =>
      this.store.homeCounts(tx, tenantId, {
        now,
        todayStart,
        yesterdayStart: new Date(todayStart.getTime() - DAY_MS),
      }),
    );
  }

  /**
   * ADM-03 (Slice 8.2): the shop's orders counted by the status the seller sees (ORD-41), every status named, for the
   * operator's shop page: counts, never the orders themselves.
   */
  async countByStatus(tenantId: string): Promise<Record<OrderStatus, number>> {
    const rows = await this.store.run(tenantId, (tx) => this.store.countByStatus(tx, tenantId));
    const found = new Map(rows.map((row) => [row.status, row.count]));
    return Object.fromEntries(
      Object.values(OrderStatus).map((status) => [status, found.get(status) ?? 0]),
    ) as Record<OrderStatus, number>;
  }

  /** VISIT-COUNTER-PLAN VC-10: the orders placed since the moment, beside the shop's visits on the console's card. */
  /** MORE-ORDERS-PLAN MO-6: the funnel's last step -- the orders shoppers placed themselves since the time. */
  countShopperPlacedSince(tenantId: string, since: Date): Promise<number> {
    return this.store.run(tenantId, (tx) =>
      this.store.countShopperPlacedSince(tx, tenantId, since),
    );
  }

  countPlacedSince(tenantId: string, since: Date): Promise<number> {
    return this.store.run(tenantId, (tx) => this.store.countPlacedSince(tx, tenantId, since));
  }

  async list(tenantId: string, query: OrderListQuery): Promise<OrderPage> {
    const from = query.dateFrom !== undefined ? dhakaDayStart(query.dateFrom) : null;
    const before =
      query.dateTo !== undefined ? new Date(dhakaDayStart(query.dateTo).getTime() + DAY_MS) : null;
    if (from !== null && before !== null && from >= before) {
      throw new FieldsError([
        {
          field: 'dateTo',
          problem: ServerFieldProblemCode.OutOfRange,
          messageKey: 'PeriodEndsBeforeItStarts',
        },
      ]);
    }
    const search = query.q !== undefined ? (bdMobileNumber(query.q) ?? query.q) : null;
    return this.store.run(tenantId, async (tx) => {
      const { rows, total } = await this.store.listOrders(
        tx,
        tenantId,
        {
          status: query.status ?? null,
          paymentStatus: query.paymentStatus ?? null,
          fulfillmentStatus: query.fulfillmentStatus ?? null,
          source: query.source ?? null,
          cancelReason: query.cancelReason ?? null,
          from,
          before,
          search,
          customerId: query.customerId ?? null,
          holdingVariantId: query.variantId ?? null,
          productId: query.productId ?? null,
          attention: query.attention === 'any',
          lockedOnly: query.access === 'locked',
          shortOnly: query.short === 'yes',
          ids: query.ids ?? null,
          courier: query.courier ?? null,
          payment: query.payment ?? null,
        },
        { offset: (query.page - 1) * query.limit, limit: query.limit },
      );
      const locked = await this.store.countLocked(tx, tenantId);
      // INV-25 (OB-11): the "স্টক কম" chip's count.
      const short = await this.store.countShort(tx, tenantId);
      const areas = new Map(
        await Promise.all(
          [
            ...new Set(rows.flatMap((row) => (row.locationId !== null ? [row.locationId] : []))),
          ].map(async (id) => [id, await this.locations.areaOf(id)] as const),
        ),
      );
      return {
        orders: rows.map((row) =>
          new OrderMask(row.access).row({
            id: row.id,
            orderNumber: row.orderNumber,
            status: statusOf(row),
            paymentStatus: row.paymentStatus,
            fulfillmentStatus: row.fulfillmentStatus,
            source: row.source,
            fulfilmentType: row.fulfilmentType,
            customerName: row.customerName,
            customerPhone: row.customerPhone,
            customerErased: row.customerErasedAt !== null,
            tableRef: row.tableRef,
            items: row.items,
            grandTotal: row.grandTotal,
            codAmount: row.codAmount,
            cancelReason: row.cancelReason,
            holdUntil: row.holdUntil,
            createdAt: row.createdAt,
            access: row.access,
            lockReason: row.lockReason,
            area: row.locationId !== null ? (areas.get(row.locationId) ?? null) : null,
            zone:
              row.fulfilmentType === FulfilmentType.Delivery && row.locationId === null
                ? row.deliveryZoneName
                : null,
            unansweredCalls: row.unansweredCalls,
            parcel: row.parcel,
            attention: row.attention,
            deliveryAddress: row.deliveryAddress,
            short: row.short,
            thumbs: row.thumbs,
            firstItem: row.firstItem,
          }),
        ),
        locked,
        short,
        page: query.page,
        limit: query.limit,
        total,
        pages: Math.ceil(total / query.limit),
      };
    });
  }

  /**
   * ORD-11: changes the customer's details, the items, the prices and the notes until the order ships. Changed items
   * hold their stock afresh in the same transaction, so an edit asking for more than is free is refused and the order
   * stays as it was; an item already on the order keeps the price, weight and delivery it was ordered at unless set
   * again. A changed thana takes its zone as it stands now. What is due and the payment status are worked out again from
   * the payments recorded on it, and a total below what is already paid is refused (ORD-43).
   */
  async update(
    tenantId: string,
    orderId: string,
    input: UpdateOrderInput,
    actor: CatalogueActor,
  ): Promise<OrderView> {
    const location = input.locationId != null ? await this.pricing.thanaOf(input.locationId) : null;
    const who = await this.activity.resolve(tenantId, actor);
    const done = await this.store.run(tenantId, async (tx) => {
      const order = await this.find(tx, tenantId, orderId, true);
      this.refuseClosed(order);
      // PYG-22: an order the shop hasn't confirmed yet can't be edited -- its address is still held back.
      this.refuseUnconfirmed(order);
      const live = await this.store.liveParcel(tx, tenantId, order.id);
      this.refuseOpenBooking(live);
      this.refuseStockEdit(order, input);
      const merged = {
        customerName: input.customerName !== undefined ? input.customerName : order.customerName,
        phone: input.phone !== undefined ? input.phone : order.customerPhone,
        fulfilmentType: input.fulfilmentType ?? order.fulfilmentType,
        locationId: input.locationId !== undefined ? input.locationId : order.locationId,
        deliveryAddress:
          input.deliveryAddress !== undefined ? input.deliveryAddress : order.deliveryAddress,
        tableRef: input.tableRef !== undefined ? input.tableRef : order.tableRef,
        deliveryCharge:
          input.deliveryCharge !== undefined
            ? input.deliveryCharge
            : order.deliveryChargeByHand
              ? Number(order.deliveryCharge)
              : null,
      };
      const problems = fulfilmentProblems({
        ...merged,
        // ONBOARDING-FLOW-DESIGN §7.2: a delivery priced by a shopper's inside or outside keeps that zone, no thana.
        deliveryZoneId:
          order.fulfilmentType === FulfilmentType.Delivery ? order.deliveryZoneId : null,
      });
      if (problems.length > 0) {
        throw new FieldsError(problems.map(({ field, problem }) => ({ field, problem })));
      }
      const type = merged.fulfilmentType;
      const delivering = type === FulfilmentType.Delivery;
      // A thana chosen again takes its zone as it stands now; otherwise the order keeps the zone it was priced with.
      const moved = delivering && (location !== null || order.fulfilmentType !== type);
      const destination: Destination = moved
        ? await this.destinationWithin(tx, tenantId, type, {
            kind: 'thana',
            location: location ?? (await this.pricing.thanaOf(merged.locationId ?? 0)),
          })
        : delivering
          ? {
              location: null,
              zone:
                order.deliveryZoneId !== null &&
                order.deliveryZoneName !== null &&
                order.zoneCharge !== null
                  ? {
                      id: order.deliveryZoneId,
                      name: order.deliveryZoneName,
                      charge: order.zoneCharge,
                      noDelivery: false,
                    }
                  : null,
              extraChargePerKg: order.extraChargePerKg,
            }
          : { location: null, zone: null, extraChargePerKg: '0.00' };

      const current = await this.store.listLines(tx, tenantId, [order.id]);
      const byId = new Map(current.map((line) => [line.id, line]));
      const entries: ItemEntry[] = (
        input.items ??
        current.map((line) => ({
          lineId: line.id,
          variantId: line.variantId ?? '',
          quantity: Number(line.quantity),
        }))
      ).map((item, index) => {
        if (!('lineId' in item) || item.lineId === undefined) return { item, kept: null };
        const kept = byId.get(item.lineId);
        if (!kept) {
          throw new FieldsError([
            {
              field: `items.${String(index)}.lineId`,
              problem: ServerFieldProblemCode.NotFound,
              messageKey: 'OrderItemNotFound',
            },
          ]);
        }
        if (kept.variantId !== item.variantId) {
          throw new ApiError('conflict', 'OrderItemChanged', { lineId: kept.id });
        }
        return { item, kept };
      });
      const variants = await this.pricing.variantsWithin(
        tx,
        tenantId,
        entries.map((entry) => entry.item.variantId),
      );
      // QD-14: re-priced from the copy of each rule the order kept; a rule removed on it stays removed unless the edit
      // says which are removed now.
      const planned = this.plan(entries, variants, 'defaults', order.quantityRules);
      // CMB-03: a new combo item's components; a kept one keeps what it was ordered with (agreed 2026-10-30).
      const components = await this.combos.plan(tx, tenantId, entries, variants);
      const byHand = delivering && merged.deliveryCharge !== null;
      const price = this.priceOf(
        type,
        destination,
        planned,
        input.discount !== undefined ? money(input.discount) : order.discount,
        {
          byHand: byHand ? money(merged.deliveryCharge ?? 0) : null,
          removedRules:
            input.removedRules ??
            order.quantityRules.filter((rule) => rule.removed).map((rule) => rule.productId),
          // OD-14: an order made free by an offer keeps it after the offer ends.
          freeDeliveryOffer:
            order.deliveryFreeBy === DeliveryFreeBy.Offer
              ? { minOrder: null }
              : await this.pricing.freeDeliveryOfferWithin(
                  tx,
                  tenantId,
                  planned.map((line) => line.row.productId),
                ),
        },
      );

      const now = new Date();
      const standing = await this.payments.standingWithin(tx, tenantId, order, price);
      const customerId =
        merged.phone !== null ? await this.customers.claimWithin(tx, tenantId, merged.phone) : null;
      const patch: OrderPatch = {
        fulfilmentType: type,
        customerId,
        customerName: merged.customerName,
        customerPhone: merged.phone,
        locationId: delivering ? merged.locationId : null,
        deliveryAddress: delivering ? merged.deliveryAddress : null,
        tableRef: type === FulfilmentType.DineIn ? merged.tableRef : null,
        ...(moved || !delivering ? this.zoneColumns(destination) : {}),
        ...totalsOf(price),
        ...standing,
        deliveryChargeByHand: byHand,
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      };
      const updated = await this.store.updateOrder(tx, tenantId, order.id, patch);

      const rows = this.rowsOf(planned, price);
      if (input.items !== undefined) {
        const keptIds = new Set(planned.flatMap((line) => (line.kept ? [line.kept.id] : [])));
        const fresh: NewOrderLine[] = [];
        for (const [index, row] of rows.entries()) {
          const kept = planned[index]?.kept ?? null;
          if (kept) {
            await this.store.updateLine(tx, tenantId, kept.id, {
              position: row.position,
              unitPrice: row.unitPrice,
              quantity: row.quantity,
              itemDiscount: row.itemDiscount,
              itemTotal: row.itemTotal,
              deliveryCharge: row.deliveryCharge,
              advance: row.advance,
              taxAmount: row.taxAmount,
              capturedValues: row.capturedValues,
            });
          } else {
            fresh.push(row);
          }
        }
        const inserted = await this.store.insertLines(tx, tenantId, order.id, fresh);
        await this.combos.write(tx, tenantId, inserted, components);
        const lines = await this.store.listLines(tx, tenantId, [order.id]);
        const held = lines.filter((line) => keptIds.has(line.id) || !byId.has(line.id));
        const holds = await this.combos.holdsOf(tx, tenantId, held);
        await this.combos.naming(holds, held, () =>
          this.reservations.replaceForOrder(
            tx,
            tenantId,
            { orderId: order.id, awaitingPayment: false, lines: holds },
            now,
          ),
        );
        // A released hold goes with the item it was for (migration 0083).
        await this.store.deleteLines(
          tx,
          tenantId,
          current.filter((line) => !keptIds.has(line.id)).map((line) => line.id),
        );
      } else {
        for (const [index, row] of rows.entries()) {
          const kept = planned[index]?.kept;
          if (kept) {
            await this.store.updateLine(tx, tenantId, kept.id, {
              itemTotal: row.itemTotal,
              deliveryCharge: row.deliveryCharge,
              advance: row.advance,
              taxAmount: row.taxAmount,
            });
          }
        }
      }

      const deliveryChanged =
        byHand && (!order.deliveryChargeByHand || order.deliveryCharge !== price.deliveryCharge);
      const paymentMoved: NewOrderHistory[] = [];
      this.payments.noteStanding(order, standing, null, who, paymentMoved);
      await this.store.insertHistory(tx, tenantId, [
        ...paymentMoved,
        ...this.byHandHistory(order.id, planned, who),
        ...(deliveryChanged
          ? [
              this.deliveryHistory(
                order.id,
                this.workedOut(type, destination, planned, price),
                price,
                who,
              ),
            ]
          : []),
      ]);
      await this.customers.recountWithin(tx, tenantId, [order.customerId, customerId]);
      await this.activity.record(
        tx,
        tenantId,
        who,
        AuditAction.OrderUpdated,
        { type: 'order', id: order.id },
        {
          orderNumber: order.orderNumber,
          fields: Object.keys(input),
          ...removedRulesOf(updated.quantityRules),
        },
      );
      const view = await this.viewWithin(
        tx,
        tenantId,
        updated,
        this.warningsOf(destination, planned, variants),
      );
      // ORD-11: what the courier was told stays as it was, so whoever changed this is told so.
      return live !== null ? { ...view, courierRecordUnchanged: true } : view;
    });
    await this.live.orderChanged(tenantId, orderId);
    return done;
  }

  /**
   * ORD-51: one call to the customer. Any call ends a call-back hold; a confirming call confirms a pending order; a call
   * back later holds it until that time; a cancelling call cancels it with its reason (ORD-52), letting its stock go.
   */
  async logCall(
    tenantId: string,
    orderId: string,
    input: LogCallInput,
    actor: CatalogueActor,
    now = new Date(),
  ): Promise<OrderView> {
    if (input.callBackAt !== undefined && input.callBackAt.getTime() <= now.getTime()) {
      throw new FieldsError([
        {
          field: 'callBackAt',
          problem: ServerFieldProblemCode.OutOfRange,
          messageKey: 'CallBackInPast',
        },
      ]);
    }
    const who = await this.activity.resolve(tenantId, actor);
    const done = await this.store.run(tenantId, async (tx) => {
      let order = await this.find(tx, tenantId, orderId, true);
      if (order.statusOverride === StatusOverride.Cancelled) {
        throw new ApiError('conflict', 'OrderIsCancelled', {});
      }
      // PYG-22 (PF-22): a call needs the phone, so a locked order's first step is showing it.
      this.access.refuseLocked(order);
      if (input.outcome === CallOutcome.Cancelled && this.shipped(order)) {
        throw new ApiError('conflict', 'OrderShippedReturnInstead', {});
      }
      if (input.outcome === CallOutcome.Cancelled) await this.refuseBooked(tx, tenantId, order);
      await this.store.insertCall(tx, tenantId, {
        orderId: order.id,
        outcome: input.outcome,
        callBackAt: input.callBackAt ?? null,
        note: input.note ?? null,
        calledBy: who.id,
      });
      const history: NewOrderHistory[] = [];
      const patch: OrderPatch = {};
      // The call-back hold ends with the next call, whatever it says.
      let override = order.statusOverride;
      if (order.holdUntil !== null) {
        override = null;
        Object.assign(patch, { statusOverride: null, holdUntil: null });
      }
      // D5-9 (agreed 2026-10-31): an order waiting on its advance is confirmed only once its payment is in.
      if (
        input.outcome === CallOutcome.Confirmed &&
        order.paymentStatus === OrderPaymentStatus.PendingVerification
      ) {
        throw new ApiError('conflict', 'AdvanceNotPaidYet', {});
      }
      // PF-3, PF-23: a call marked confirmed is step 2 -- ৳3, and the address shown.
      if (input.outcome === CallOutcome.Confirmed) {
        order = await this.access.confirmWithin(tx, tenantId, order, who);
      }
      if (input.outcome === CallOutcome.Confirmed && order.confirmedAt === null) {
        Object.assign(patch, { confirmedAt: now, confirmedBy: who.id });
        history.push({
          orderId: order.id,
          field: OrderHistoryField.Confirmed,
          oldValue: null,
          newValue: OrderStatus.Confirmed,
          note: input.note ?? null,
          changedBy: who.id,
        });
      }
      if (input.outcome === CallOutcome.CallBackLater && input.callBackAt !== undefined) {
        override = StatusOverride.Hold;
        Object.assign(patch, { statusOverride: StatusOverride.Hold, holdUntil: input.callBackAt });
      }
      if (override !== order.statusOverride) {
        history.push({
          orderId: order.id,
          field: OrderHistoryField.StatusOverride,
          oldValue: order.statusOverride,
          newValue: override,
          note: input.note ?? null,
          changedBy: who.id,
        });
      }
      let updated = await this.store.updateOrder(tx, tenantId, order.id, patch);
      await this.store.insertHistory(tx, tenantId, history);
      // MO-2: a shopper's order tells its shop's Meta pixel it was confirmed or delivered.
      await this.metaNews.afterHistoryWithin(tx, tenantId, history);
      if (input.outcome === CallOutcome.Cancelled && input.reason !== undefined) {
        updated = await this.cancelWithin(
          tx,
          tenantId,
          updated,
          input.reason,
          input.note ?? null,
          who,
          now,
        );
      }
      await this.activity.record(
        tx,
        tenantId,
        who,
        AuditAction.OrderCallLogged,
        { type: 'order', id: order.id },
        {
          orderNumber: order.orderNumber,
          outcome: input.outcome,
          ...(input.reason !== undefined ? { reason: input.reason } : {}),
        },
      );
      return this.viewWithin(tx, tenantId, updated, []);
    });
    await this.live.orderChanged(tenantId, orderId);
    return done;
  }

  /** ORD-10, ORD-52: cancels an order that has not shipped, with its reason, letting its stock go. Final. */
  async cancel(
    tenantId: string,
    orderId: string,
    input: CancelOrderInput,
    actor: CatalogueActor,
  ): Promise<OrderView> {
    const who = await this.activity.resolve(tenantId, actor);
    const done = await this.store.run(tenantId, async (tx) => {
      const order = await this.find(tx, tenantId, orderId, true);
      if (order.statusOverride === StatusOverride.Cancelled) {
        throw new ApiError('conflict', 'OrderIsCancelled', {});
      }
      if (this.shipped(order)) throw new ApiError('conflict', 'OrderShippedReturnInstead', {});
      await this.refuseBooked(tx, tenantId, order);
      const updated = await this.cancelWithin(
        tx,
        tenantId,
        order,
        input.reason,
        input.note ?? null,
        who,
        new Date(),
      );
      await this.activity.record(
        tx,
        tenantId,
        who,
        AuditAction.OrderStatusChanged,
        { type: 'order', id: order.id },
        { orderNumber: order.orderNumber, to: StatusOverride.Cancelled, reason: input.reason },
      );
      return this.viewWithin(tx, tenantId, updated, []);
    });
    await this.live.orderChanged(tenantId, orderId);
    return done;
  }

  /** ORD-41: holds the order, puts it in review, or (null) clears either; the worked-out status shows again. */
  async override(
    tenantId: string,
    orderId: string,
    input: OverrideOrderInput,
    actor: CatalogueActor,
  ): Promise<OrderView> {
    const who = await this.activity.resolve(tenantId, actor);
    const done = await this.store.run(tenantId, async (tx) => {
      const order = await this.find(tx, tenantId, orderId, true);
      if (order.statusOverride === StatusOverride.Cancelled) {
        throw new ApiError('conflict', 'OrderIsCancelled', {});
      }
      this.refuseOpenBooking(await this.store.liveParcel(tx, tenantId, order.id));
      const to = input.override as StatusOverride | null;
      if (to === order.statusOverride && order.holdUntil === null) {
        return this.viewWithin(tx, tenantId, order, []);
      }
      const updated = await this.store.updateOrder(tx, tenantId, order.id, {
        statusOverride: to,
        holdUntil: null,
      });
      await this.store.insertHistory(tx, tenantId, [
        {
          orderId: order.id,
          field: OrderHistoryField.StatusOverride,
          oldValue: order.statusOverride,
          newValue: to,
          note: input.note ?? null,
          changedBy: who.id,
        },
      ]);
      await this.activity.record(
        tx,
        tenantId,
        who,
        AuditAction.OrderStatusChanged,
        { type: 'order', id: order.id },
        { orderNumber: order.orderNumber, from: order.statusOverride, to },
      );
      return this.viewWithin(tx, tenantId, updated, []);
    });
    await this.live.orderChanged(tenantId, orderId);
    return done;
  }

  /**
   * ORD-12, agreed 2026-10-29: deletes an order that has not shipped and has no verified payment, letting its stock go;
   * its number is never given again, and the activity log keeps its summary. Anything else is cancelled or returned.
   */
  async delete(tenantId: string, orderId: string, actor: CatalogueActor): Promise<void> {
    const who = await this.activity.resolve(tenantId, actor);
    await this.store.run(tenantId, async (tx) => {
      const order = await this.find(tx, tenantId, orderId, true);
      if (this.shipped(order) || PAID.includes(order.paymentStatus)) {
        throw new ApiError('conflict', 'OrderCannotBeDeleted', {});
      }
      // CRR-28: an order booked with a courier has stock out and a parcel to answer for, so it is cancelled instead.
      if (
        order.fulfillmentStatus === FulfillmentStatus.Processing ||
        (await this.store.liveParcel(tx, tenantId, order.id)) !== null
      ) {
        throw new ApiError('conflict', 'OrderCannotBeDeleted', {});
      }
      await this.reservations.releaseOrder(tx, tenantId, order.id);
      try {
        await this.store.deleteOrder(tx, tenantId, order.id);
      } catch (error) {
        if (error instanceof OrderKept) throw new ApiError('conflict', 'OrderCannotBeDeleted', {});
        throw error;
      }
      await this.customers.recountWithin(tx, tenantId, [order.customerId]);
      await this.activity.record(
        tx,
        tenantId,
        who,
        AuditAction.OrderDeleted,
        { type: 'order', id: order.id },
        {
          orderNumber: order.orderNumber,
          grandTotal: order.grandTotal,
          status: statusOf(order),
        },
      );
    });
    await this.live.orderChanged(tenantId, orderId);
  }

  /** LIF-16: every order of the shop with its items, oldest first, for its data export. */
  exportAll(tenantId: string): Promise<{ order: OrderRecord; items: OrderLineRecord[] }[]> {
    return this.store.run(tenantId, async (tx) => {
      const all: { order: OrderRecord; items: OrderLineRecord[] }[] = [];
      let after: { createdAt: Date; id: string } | null = null;
      for (;;) {
        const batch = await this.store.listForExport(tx, tenantId, after, EXPORT_BATCH);
        const items = new Map<string, OrderLineRecord[]>();
        for (const line of await this.store.listLines(
          tx,
          tenantId,
          batch.map((order) => order.id),
        )) {
          items.set(line.orderId, [...(items.get(line.orderId) ?? []), line]);
        }
        // PYG-23 (PF-29): an export masks what the shop hasn't opened, as every screen does.
        all.push(
          ...batch.map((order) => ({
            order: new OrderMask(order.access).record(order),
            items: items.get(order.id) ?? [],
          })),
        );
        const last = batch.at(-1);
        if (!last || batch.length < EXPORT_BATCH) return all;
        after = { createdAt: last.createdAt, id: last.id };
      }
    });
  }

  // --- Building blocks ---

  private async find(
    tx: Transaction,
    tenantId: string,
    orderId: string,
    lock: boolean,
  ): Promise<OrderRecord> {
    const order = await this.store.findOrder(tx, tenantId, orderId, lock);
    if (!order) throw new ApiError('not_found', 'OrderNotFound', {});
    return order;
  }

  /** PAY-24 (Slice 5.2b): the order, locked in the caller's transaction, for a payment link made for it. */
  lockWithin(tx: Transaction, tenantId: string, orderId: string): Promise<OrderRecord> {
    return this.find(tx, tenantId, orderId, true);
  }

  /** ORD-52: goods that left the shop come back by a return, never by a cancellation or an edit. */
  private shipped(order: OrderRecord): boolean {
    return SHIPPED_FULFILLMENT.includes(order.fulfillmentStatus);
  }

  /** CRR-08, D6-11: while a booking is out, its answer lost, or not settled, the order doesn't change under it. */
  private refuseOpenBooking(parcel: { state: ParcelState; settledAt: Date | null } | null): void {
    if (parcel === null || (parcel.state === ParcelState.Booked && parcel.settledAt !== null)) {
      return;
    }
    throw new ApiError('conflict', 'OrderBookingOpen', { parcelState: parcel.state });
  }

  /** CRR-28: a booked order is cancelled by the route that deals with its parcel, never by one that would lose its stock. */
  private async refuseBooked(tx: Transaction, tenantId: string, order: OrderRecord): Promise<void> {
    if (
      order.fulfillmentStatus === FulfillmentStatus.Processing ||
      (await this.store.liveParcel(tx, tenantId, order.id)) !== null
    ) {
      throw new ApiError('conflict', 'OrderBookedCancelOnItsPage', {});
    }
  }

  /**
   * ORD-11, D6-7 (Slice 6.1): once booked its stock has left, so its items and whatever moves its totals stay as they were. The
   * customer's details and notes can still change, and the courier's record doesn't change with them.
   */
  private refuseStockEdit(order: OrderRecord, input: UpdateOrderInput): void {
    if (order.fulfillmentStatus !== FulfillmentStatus.Processing) return;
    if (
      input.items !== undefined ||
      input.discount !== undefined ||
      input.deliveryCharge !== undefined ||
      input.locationId !== undefined ||
      input.fulfilmentType !== undefined
    ) {
      throw new ApiError('conflict', 'OrderStockHasLeft', {});
    }
  }

  /** ORD-11: a cancelled order is final, and a shipped one changes by a return. */
  /** PYG-22: refuses an edit before the shop has confirmed an order it is opening, its address still held back. */
  private refuseUnconfirmed(order: OrderRecord): void {
    if (order.access === OrderAccess.Locked || order.access === OrderAccess.Phone) {
      throw new ApiError('conflict', 'OrderLocked', {});
    }
  }

  private refuseClosed(order: OrderRecord): void {
    if (order.statusOverride === StatusOverride.Cancelled) {
      throw new ApiError('conflict', 'OrderIsCancelled', {});
    }
    if (this.shipped(order)) throw new ApiError('conflict', 'OrderHasShipped', {});
  }

  /**
   * CRR-28, ORD-52: cancels a booked order with its reason, in the caller's transaction, once its parcel and stock are dealt with.
   * Its fee and count stay (PYG-04, QTA-01).
   */
  async cancelBookedWithin(
    tx: Transaction,
    tenantId: string,
    order: OrderRecord,
    input: CancelOrderInput,
    who: ResolvedActor,
    now: Date,
  ): Promise<OrderView> {
    const updated = await this.cancelWithin(
      tx,
      tenantId,
      order,
      input.reason,
      input.note ?? null,
      who,
      now,
    );
    await this.activity.record(
      tx,
      tenantId,
      who,
      AuditAction.OrderStatusChanged,
      { type: 'order', id: order.id },
      { orderNumber: order.orderNumber, to: StatusOverride.Cancelled, reason: input.reason },
    );
    return this.viewWithin(tx, tenantId, updated, []);
  }

  /**
   * D5-4 (Phase 5, agreed 2026-10-31): cancels, as the server, an order whose advance was not paid -- its payment window
   * ran out with no transaction ID typed, or its payment was rejected -- with the reason "advance not paid", its stock
   * let go and its payment failed, in the caller's transaction. An order already cancelled, shipped or no longer
   * waiting on its payment is left as it is; false then.
   */
  async cancelUnpaidWithin(
    tx: Transaction,
    tenantId: string,
    orderId: string,
    now: Date,
  ): Promise<boolean> {
    const order = await this.find(tx, tenantId, orderId, true);
    if (
      order.statusOverride === StatusOverride.Cancelled ||
      this.shipped(order) ||
      order.fulfillmentStatus === FulfillmentStatus.Processing ||
      order.paymentStatus !== OrderPaymentStatus.PendingVerification
    ) {
      return false;
    }
    await this.cancelWithin(tx, tenantId, order, CancelReason.AdvanceNotPaid, null, SYSTEM, now);
    await this.store.updateOrder(tx, tenantId, order.id, {
      paymentStatus: OrderPaymentStatus.PaymentFailed,
    });
    // ORD-08: the payment status's move is recorded like every other (found at the Phase 5 close-out).
    await this.store.insertHistory(tx, tenantId, [
      {
        orderId: order.id,
        field: OrderHistoryField.PaymentStatus,
        oldValue: order.paymentStatus,
        newValue: OrderPaymentStatus.PaymentFailed,
        note: CancelReason.AdvanceNotPaid,
        changedBy: SYSTEM.id,
      },
    ]);
    await this.activity.record(
      tx,
      tenantId,
      SYSTEM,
      AuditAction.OrderStatusChanged,
      { type: 'order', id: order.id },
      {
        orderNumber: order.orderNumber,
        to: StatusOverride.Cancelled,
        reason: CancelReason.AdvanceNotPaid,
      },
    );
    return true;
  }

  /** ORD-10, ORD-52: lets the order's stock go and marks it cancelled with its reason, in the caller's transaction. */
  private async cancelWithin(
    tx: Transaction,
    tenantId: string,
    order: OrderRecord,
    reason: CancelReason,
    note: string | null,
    who: ResolvedActor,
    now: Date,
  ): Promise<OrderRecord> {
    await this.reservations.releaseOrder(tx, tenantId, order.id);
    // Its page takes no more money: a session still awaiting payment closes, as when the order is paid another way. One
    // where the shopper typed an ID is left for staff (agreed 2026-11-01), and one at a wallet's checkout for its return,
    // which sends any money that moved there to staff (found missing at the Phase 5 close-out).
    await this.store.closeAwaitingPayment(tx, tenantId, order.id, true);
    const updated = await this.store.updateOrder(tx, tenantId, order.id, {
      statusOverride: StatusOverride.Cancelled,
      holdUntil: null,
      cancelReason: reason,
      cancelNote: note,
      cancelledAt: now,
    });
    // SMS-01 (Slice 7.2): every way an order is cancelled comes through here, so the shopper is told once.
    await this.smsEvents.queue(tx, {
      tenantId,
      orderId: order.id,
      events: [SmsEvent.OrderCancelled],
    });
    // MO-2: a shopper's order tells its shop's Meta pixel it was cancelled, once.
    await this.metaNews.newsWithin(tx, tenantId, order.id, 'cancelled', now);
    await this.store.insertHistory(tx, tenantId, [
      {
        orderId: order.id,
        field: OrderHistoryField.StatusOverride,
        oldValue: order.statusOverride,
        newValue: StatusOverride.Cancelled,
        note: note ?? reason,
        changedBy: who.id,
      },
    ]);
    await this.customers.recountWithin(tx, tenantId, [order.customerId]);
    return updated;
  }

  /** ORD-05: the order, not yet numbered, with a tracking ID no other order on the platform has. */
  private async insertOrder(
    tx: Transaction,
    values: Omit<InsertOrder, 'trackingId' | 'orderNumber'>,
  ): Promise<UnnumberedOrder> {
    for (let draw = 0; draw < TRACKING_DRAWS; draw += 1) {
      const order = await this.store.insertOrder(tx, { ...values, trackingId: newTrackingId() });
      if (order) return order;
    }
    throw new Error('no free tracking ID after several draws');
  }

  /**
   * DLV-02, MNU-04: a delivery's thana, zone and rate per kg, read now; nothing for a takeaway or dine-in. A shopper's
   * inside or outside (ONBOARDING-FLOW-DESIGN §7.2) has its zone and no thana.
   */
  private async destinationWithin(
    tx: Transaction,
    tenantId: string,
    type: FulfilmentType,
    place: DeliveryPlace | null,
  ): Promise<Destination> {
    if (type !== FulfilmentType.Delivery || place === null) {
      return { location: null, zone: null, extraChargePerKg: '0.00' };
    }
    const { zone, extraChargePerKg } = await this.pricing.deliveryWithin(tx, tenantId, place);
    return {
      location: place.kind === 'thana' ? place.location : null,
      zone: { id: zone.id, name: zone.label, charge: zone.charge, noDelivery: zone.noDelivery },
      extraChargePerKg,
    };
  }

  private zoneColumns(
    destination: Destination,
  ): Pick<OrderRecord, 'deliveryZoneId' | 'deliveryZoneName' | 'zoneCharge' | 'extraChargePerKg'> {
    return {
      deliveryZoneId: destination.zone?.id ?? null,
      deliveryZoneName: destination.zone?.name ?? null,
      zoneCharge: destination.zone?.charge ?? null,
      extraChargePerKg: destination.extraChargePerKg,
    };
  }

  /**
   * ORD-46, ATR-08, ATR-09, UOM-04: each item as it will be stored: an item already on the order keeps its snapshot; a
   * new one is read from its variant now. Every problem is refused at once, naming its field.
   */
  private plan(
    entries: ItemEntry[],
    variants: Map<string, OrderableVariant>,
    unnamed: UnnamedAddOns = 'defaults',
    keptRules: readonly OrderQuantityRule[] = [],
  ): PlannedLine[] {
    // QD-14: a product already on the order is priced by the copy of its rule the order kept; one new to it, by its own.
    const ruleKept = new Map(keptRules.map((rule) => [rule.productId, rule]));
    const problems: InvalidField[] = [];
    const planned: PlannedLine[] = [];
    entries.forEach(({ item, kept }, index) => {
      const at = (field: string) => `items.${String(index)}.${field}`;
      const variant = variants.get(item.variantId) ?? null;
      if (!kept && !variant) {
        problems.push({
          field: at('variantId'),
          problem: ServerFieldProblemCode.NotFound,
          messageKey: 'ProductNotFound',
        });
        return;
      }
      const stockUnit = kept?.stockUnit ?? variant?.stockUnit;
      const packAmount = kept ? kept.packAmount : (variant?.packAmount ?? null);
      const quantity = quantityText(item.quantity);
      const whole = milli(quantity) % 1000 === 0;
      const measured = stockUnit !== undefined && MEASURED_STOCK_UNITS.includes(stockUnit);
      if (!whole && (packAmount !== null || !measured)) {
        problems.push({ field: at('quantity'), problem: FieldProblemCode.NotWholeNumber });
      }
      let captured: LineCapturedSnapshot[] = kept?.capturedValues ?? [];
      if (item.captured !== undefined) {
        const asked = new Map((variant?.captured ?? []).map((row) => [row.attributeId, row]));
        captured = item.captured.flatMap((entry, position) => {
          const attribute = asked.get(entry.attributeId);
          if (!attribute) {
            problems.push({
              field: at(`captured.${String(position)}.attributeId`),
              problem: ServerFieldProblemCode.NotFound,
              messageKey: 'NotAskedWhenOrdering',
            });
            return [];
          }
          if (
            attribute.dataType === AttributeDataType.NumberWithUnit &&
            !Number.isFinite(Number(entry.value))
          ) {
            problems.push({
              field: at(`captured.${String(position)}.value`),
              problem: FieldProblemCode.NotANumber,
            });
          }
          return [{ attributeId: attribute.attributeId, name: attribute.name, value: entry.value }];
        });
      }
      // MNU-01, MNU-02 (Slice 4.6b, agreed 2026-10-30): the choices -- those named, each group not named taking its
      // defaults, or nothing for a shopper on the Lytro storefront -- checked against each group's least and most and
      // priced in at the options' prices now. A line kept
      // and given no choices keeps its own and its price; a price staff set by hand is final, the choices still kept.
      const choosing = item.modifiers !== undefined || !kept;
      const modifiers: LineModifierSnapshot[] = choosing
        ? chooseModifiers(
            variant?.modifierGroups ?? [],
            item.modifiers ?? [],
            at,
            problems,
            unnamed,
          )
        : kept.modifiers;
      const base = kept ? kept.listPrice : (variant?.price ?? '0.00');
      const workedPrice = choosing ? priceWithModifiers(base, modifiers) : kept.unitPrice;
      const byHand = item.unitPrice !== undefined;
      if (!byHand && toPaisa(workedPrice) < 0n) {
        problems.push({
          field: at('modifiers'),
          problem: ServerFieldProblemCode.OutOfRange,
          messageKey: 'PriceBelowZero',
        });
      }
      const unitPrice = item.unitPrice !== undefined ? money(item.unitPrice) : workedPrice;
      const itemDiscount =
        item.itemDiscount !== undefined ? money(item.itemDiscount) : (kept?.itemDiscount ?? '0.00');
      const snapshot = kept
        ? {
            productId: kept.productId,
            variantId: kept.variantId,
            productName: kept.productName,
            sku: kept.sku,
            attributeValues: kept.attributeValues,
            thumbnailMediaId: kept.thumbnailMediaId,
            thumbnailUrl: kept.thumbnailUrl,
            stockUnit: kept.stockUnit,
            listPrice: kept.listPrice,
            weightKg: kept.weightKg,
            ownDeliveryCharge: kept.ownDeliveryCharge,
            deliveryMode: kept.deliveryMode,
            paymentPolicy: kept.paymentPolicy,
            policyAdvance: kept.policyAdvance,
            // TAX-02: a line already on the order keeps the class and rate it was ordered under.
            taxClassName: kept.taxClassName,
            taxRate: kept.taxRate,
          }
        : variant && {
            productId: variant.productId,
            variantId: variant.variantId,
            productName: variant.productName,
            sku: variant.sku,
            attributeValues: variant.attributes,
            thumbnailMediaId: variant.thumbnail?.mediaId ?? null,
            thumbnailUrl: variant.thumbnail?.url ?? null,
            stockUnit: variant.stockUnit,
            listPrice: variant.price,
            weightKg: variant.weightKg,
            ownDeliveryCharge: variant.deliveryCharge,
            deliveryMode: variant.deliveryMode,
            paymentPolicy: variant.paymentPolicy,
            policyAdvance: variant.advanceAmount,
            taxClassName: variant.taxClass?.name ?? null,
            taxRate: variant.taxClass?.rate ?? null,
          };
      if (!snapshot) return;
      planned.push({
        byHand,
        workedPrice,
        row: {
          ...snapshot,
          capturedValues: captured,
          modifiers,
          unitPrice,
          quantity,
          packAmount,
          itemDiscount,
        },
        pricing: {
          unitPrice,
          quantity,
          itemDiscount,
          weightKg: snapshot.weightKg,
          ownDeliveryCharge: snapshot.ownDeliveryCharge,
          deliveryMode: snapshot.deliveryMode,
          paymentPolicy: snapshot.paymentPolicy,
          policyAdvance: snapshot.policyAdvance,
          taxRate: snapshot.taxRate,
          rule: {
            productId: snapshot.productId,
            productName: snapshot.productName,
            stockUnit: snapshot.stockUnit,
            quantityRule: ruleOfLine(
              snapshot.productId === null ? undefined : ruleKept.get(snapshot.productId),
              variant?.quantityRule ?? null,
            ),
          },
        },
        kept,
      });
    });
    if (problems.length > 0) throw new FieldsError(problems);
    return planned;
  }

  private priceOf(
    type: FulfilmentType,
    destination: Destination,
    planned: PlannedLine[],
    discount: string,
    delivery: {
      byHand: string | null;
      /** QD-11: the products whose rule is removed on this order. */
      removedRules?: readonly string[];
      /** OD-7: a running free delivery offer covering one of the products. */
      freeDeliveryOffer?: { minOrder: string | null } | null;
    },
  ): OrderPrice {
    return this.pricing.price({
      fulfilmentType: type,
      zoneCharge: destination.zone?.charge ?? null,
      extraChargePerKg: destination.extraChargePerKg,
      lines: planned.map((line) => line.pricing),
      discount,
      deliveryChargeByHand: delivery.byHand,
      removedRules: delivery.removedRules ?? [],
      freeDeliveryOffer: delivery.freeDeliveryOffer ?? null,
    });
  }

  /** ORD-06: the delivery charge the order would have had, had staff not set one by hand. */
  private workedOut(
    type: FulfilmentType,
    destination: Destination,
    planned: PlannedLine[],
    price: OrderPrice,
  ): string {
    return this.priceOf(type, destination, planned, price.discount, { byHand: null })
      .deliveryCharge;
  }

  private rowsOf(planned: PlannedLine[], price: OrderPrice): NewOrderLine[] {
    return planned.map((line, index) => {
      const priced = price.lines[index];
      if (!priced) throw new Error('every planned line is priced');
      return {
        ...line.row,
        position: index,
        itemTotal: priced.itemTotal,
        deliveryCharge: priced.deliveryCharge,
        advance: priced.advance,
        taxAmount: priced.tax,
        ruleDiscount: priced.ruleDiscount,
      };
    });
  }

  /** ORD-06: each price staff set by hand, new or changed, kept in the order's history. */
  private byHandHistory(
    orderId: string,
    planned: PlannedLine[],
    who: ResolvedActor,
  ): NewOrderHistory[] {
    return planned.flatMap((line) => {
      const { unitPrice, productName } = line.row;
      // A price moved only by its modifier choices (Slice 4.6b) is worked out, not set by hand.
      if (!line.byHand) return [];
      const previous = line.kept ? line.kept.unitPrice : line.workedPrice;
      if (unitPrice === previous) return [];
      return [
        {
          orderId,
          field: OrderHistoryField.UnitPrice,
          oldValue: previous,
          newValue: unitPrice,
          note: productName,
          changedBy: who.id,
        },
      ];
    });
  }

  private deliveryHistory(
    orderId: string,
    workedOut: string,
    price: OrderPrice,
    who: ResolvedActor,
  ): NewOrderHistory {
    return {
      orderId,
      field: OrderHistoryField.DeliveryCharge,
      oldValue: workedOut,
      newValue: price.deliveryCharge,
      note: null,
      changedBy: who.id,
    };
  }

  /**
   * PAY-01, WAL-08, WAL-17 (Slice 5.2): a shopper's order needing an advance, refused when it can't be paid -- the shop
   * has no payment method shoppers can use (none on with an active account, or its owner's phone not verified,
   * TVR-01), or the shopper said nothing of how to pay.
   */
  private refuseUnpayable(onlinePayment: OnlinePayment | null): void {
    if (onlinePayment === 'unavailable') {
      throw new ApiError('conflict', 'NoPaymentMethod', { reason: 'no_payment_method' });
    }
    if (onlinePayment !== 'ready') {
      throw new FieldsError([{ field: 'payment', problem: FieldProblemCode.Required }]);
    }
  }

  /** DLV-06, DLV-07: where the shop does not deliver, or a product may not go; staff are told and may go ahead. */
  private warningsOf(
    destination: Destination,
    planned: PlannedLine[],
    variants: Map<string, OrderableVariant>,
  ): OrderWarning[] {
    const zone = destination.zone;
    if (zone === null) return [];
    const warnings: OrderWarning[] = [];
    if (zone.noDelivery) {
      warnings.push({ code: 'zone_no_delivery', zone: zone.name, productName: null });
    }
    const named = new Set<string>();
    for (const line of planned) {
      const variant = line.row.variantId !== null ? variants.get(line.row.variantId ?? '') : null;
      if (!variant || named.has(variant.productId)) continue;
      if (variant.deliveryZoneIds.length > 0 && !variant.deliveryZoneIds.includes(zone.id)) {
        named.add(variant.productId);
        warnings.push({
          code: 'product_not_delivered_here',
          zone: zone.name,
          productName: variant.productName,
        });
      }
    }
    return warnings;
  }

  /**
   * ORD-02, PRD-06, ATR-07, DLV-06, DLV-07: what a shopper may not order, refused before anything is held, each naming
   * its product: one not on sale, and an address the shop or a product does not deliver to -- what staff are only
   * warned of. Stock is checked as it is held, so a sold-out item is refused there (ATR-07). One needing an advance is
   * paid online since Phase 5 (Slice 5.2), refused only when it can't be (`refuseUnpayable`).
   */
  private refuseForShopper(
    destination: Destination,
    planned: PlannedLine[],
    variants: Map<string, OrderableVariant>,
  ): void {
    for (const line of planned) {
      const variant = variants.get(line.row.variantId ?? '');
      if (!variant) continue;
      const named = { productId: variant.productId, variantId: variant.variantId };
      const product = { product: variant.productName };
      if (!variant.active) {
        throw new ApiError(
          'conflict',
          'ProductNotOnSale',
          { reason: 'product_unavailable', ...named },
          undefined,
          product,
        );
      }
    }
    const [warning] = this.warningsOf(destination, planned, variants);
    if (warning?.code === 'zone_no_delivery') {
      throw new ApiError('conflict', 'ShopDoesNotDeliverHere', {
        reason: warning.code,
        zone: warning.zone,
      });
    }
    if (warning?.code === 'product_not_delivered_here') {
      throw new ApiError(
        'conflict',
        'ProductNotDeliveredHere',
        { reason: warning.code, zone: warning.zone },
        undefined,
        { product: warning.productName ?? '' },
      );
    }
  }

  /** INV-25 (ORDERS-BEYOND-STOCK OB-10): whether any line of the order waits for stock, in the caller's transaction. */
  async shortWithin(tx: Transaction, tenantId: string, orderId: string): Promise<boolean> {
    return (await this.reservations.listShortfalls(tx, tenantId, [orderId])).length > 0;
  }

  /**
   * ORD-14: the order with its items, calls, history and payments, and who made each, in the caller's transaction;
   * with what it was just told (warnings, QTA-03's prompt) when it was just made or moved.
   */
  async viewWithin(
    tx: Transaction,
    tenantId: string,
    order: OrderRecord,
    warnings: OrderWarning[],
    limitPrompt: OrderView['limitPrompt'] = null,
  ): Promise<OrderView> {
    const [lines, calls, history, payments, parcel] = [
      await this.store.listLines(tx, tenantId, [order.id]),
      await this.store.listCalls(tx, tenantId, order.id),
      await this.store.listHistory(tx, tenantId, order.id),
      await this.store.listPayments(tx, tenantId, order.id),
      await this.store.latestParcel(tx, tenantId, order.id),
    ];
    const components = await this.store.listComponents(
      tx,
      tenantId,
      lines.map((line) => line.id),
    );
    // Components ordered before their SKU, unit and photo were kept show their variants' current ones.
    const dated = components.flatMap((component) =>
      component.stockUnit === null && component.variantId !== null ? [component.variantId] : [],
    );
    const current =
      dated.length > 0
        ? await this.pricing.variantsWithin(tx, tenantId, dated)
        : new Map<string, OrderableVariant>();
    const names = await this.staff.namesWithin(tx, tenantId, [
      ...calls.flatMap((call) => (call.calledBy !== null ? [call.calledBy] : [])),
      ...history.flatMap((row) => (row.changedBy !== null ? [row.changedBy] : [])),
      ...payments.flatMap((row) =>
        [row.verifiedBy, row.voidedBy, row.refundedBy].filter((id): id is string => id !== null),
      ),
      ...(order.confirmedBy !== null ? [order.confirmedBy] : []),
      ...(order.createdBy !== null ? [order.createdBy] : []),
    ]);
    const person = (id: string | null): OrderPerson | null =>
      id === null ? null : { id, name: names.get(id) ?? null };
    const location =
      order.locationId !== null ? await this.locations.thana(order.locationId) : null;
    const area = order.locationId !== null ? await this.locations.areaOf(order.locationId) : null;
    const parcelNews =
      parcel !== null
        ? await this.store.listParcelEvents(tx, tenantId, parcel.id, PARCEL_NEWS_SHOWN)
        : [];
    // INV-25 (ORDERS-BEYOND-STOCK OB-11): what each line still waits for.
    const waiting = new Map<string, number>();
    for (const row of await this.reservations.listShortfalls(tx, tenantId, [order.id])) {
      waiting.set(row.orderLineId, (waiting.get(row.orderLineId) ?? 0) + Number(row.quantity));
    }
    const shortOf = (lineId: string): string => (waiting.get(lineId) ?? 0).toFixed(3);
    // OB-12 (the owner on #448): what older orders wait for on the same stock, ahead of each waiting line.
    const ahead =
      waiting.size > 0
        ? await this.reservations.aheadOf(tx, tenantId, order.id)
        : new Map<string, { orders: number; quantity: string }>();
    // PYG-22, PYG-23: a pay-as-you-go order from Lytro shows only what the shop has opened of it.
    return new OrderMask(order.access).view({
      id: order.id,
      orderNumber: order.orderNumber,
      trackingId: order.trackingId,
      source: order.source,
      access: order.access,
      lockReason: order.lockReason,
      district: area?.zilla ?? null,
      status: statusOf(order),
      paymentStatus: order.paymentStatus,
      fulfillmentStatus: order.fulfillmentStatus,
      override: order.statusOverride,
      holdUntil: order.holdUntil,
      confirmedAt: order.confirmedAt,
      confirmedBy: person(order.confirmedBy),
      fulfilmentType: order.fulfilmentType,
      customerId: order.customerId,
      customerOrders:
        order.customerId !== null
          ? await this.customers.orderCountWithin(tx, tenantId, order.customerId)
          : null,
      customerErased: order.customerErasedAt !== null,
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      location,
      deliveryAddress: order.deliveryAddress,
      tableRef: order.tableRef,
      deliveryZone:
        order.deliveryZoneId !== null &&
        order.deliveryZoneName !== null &&
        order.zoneCharge !== null
          ? { id: order.deliveryZoneId, name: order.deliveryZoneName, charge: order.zoneCharge }
          : null,
      extraChargePerKg: order.extraChargePerKg,
      cancelReason: order.cancelReason,
      cancelNote: order.cancelNote,
      cancelledAt: order.cancelledAt,
      subtotal: order.subtotal,
      deliveryCharge: order.deliveryCharge,
      deliveryChargeByHand: order.deliveryChargeByHand,
      // QD-7, QD-12, QD-18: what delivery free took off, by what, and each rule the order was priced with.
      deliveryWaived: order.deliveryWaived,
      deliveryFreeBy: order.deliveryFreeBy,
      quantityRules: order.quantityRules,
      discount: order.discount,
      grandTotal: order.grandTotal,
      advanceDue: order.advanceDue,
      codAmount: order.codAmount,
      due: order.due,
      taxes: taxesOf(lines),
      courierName: order.courierName,
      trackingCode: order.trackingCode,
      trackingLink: order.trackingLink,
      shippedAt: order.shippedAt,
      deliveredAt: order.deliveredAt,
      handledAt: order.handledAt,
      notes: order.notes,
      shopperNote: order.shopperNote,
      createdBy: person(order.createdBy),
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
      items: lines.map((line) => ({
        ...itemView(line, components, current),
        short: shortOf(line.id),
        ahead: ahead.get(line.id) ?? null,
      })),
      short: [...waiting.values()].reduce((sum, value) => sum + value, 0).toFixed(3),
      calls: calls.map((call) => ({
        id: call.id,
        outcome: call.outcome,
        callBackAt: call.callBackAt,
        note: call.note,
        by: person(call.calledBy),
        at: call.calledAt,
      })),
      unansweredCalls: calls.filter((call) => call.outcome === CallOutcome.NoAnswer).length,
      history: history.map((row) => ({
        field: row.field,
        from: row.oldValue,
        to: row.newValue,
        note: row.note,
        by: person(row.changedBy),
        at: row.changedAt,
      })),
      payments: payments.map((row) => ({
        id: row.id,
        method: row.method,
        amount: row.amount,
        senderNumber: row.senderNumber,
        transactionId: row.transactionId,
        verifiedBy: person(row.verifiedBy),
        verifiedAt: row.verifiedAt,
        voided:
          row.voidedAt !== null && row.voidReason !== null
            ? { by: person(row.voidedBy), at: row.voidedAt, reason: row.voidReason }
            : null,
        refunded:
          row.refundedAt !== null && row.refundNote !== null
            ? { by: person(row.refundedBy), at: row.refundedAt, note: row.refundNote }
            : null,
        verificationLevel: row.verificationLevel,
        sessionId: row.sessionId,
      })),
      warnings,
      parcel:
        parcel === null
          ? null
          : {
              courierKey: parcel.courierKey,
              state: parcel.state,
              invoice: parcel.invoice,
              consignmentId: parcel.consignmentId,
              trackingCode: parcel.trackingCode,
              courierStatus: parcel.courierStatus,
              cod: parcel.cod,
              note: parcel.note,
              weightKg: parcel.weightKg,
              areaCode: parcel.areaCode,
              deliveryCharge: parcel.deliveryCharge,
              refusal: parcel.refusal,
              settled: parcel.settledAt !== null,
              settleProblem: parcel.settleProblem,
              createdAt: parcel.createdAt,
              reading: parcel.reading,
              cashCollected: parcel.cashCollected,
              codAtCourier: parcel.codAtCourier,
              lastNewsAt: parcel.lastNewsAt,
              noNews: parcel.checksStoppedAt !== null,
              attention: parcel.attention,
              paidAt: parcel.paidAt,
              payoutId: parcel.payoutId,
              news: parcelNews.map((row) => ({
                source: row.source,
                rawStatus: row.rawStatus,
                message: { en: row.messageEn, bn: row.messageBn },
                at: row.receivedAt,
              })),
            },
      courierRecordUnchanged: false,
      limitPrompt,
    });
  }
}
