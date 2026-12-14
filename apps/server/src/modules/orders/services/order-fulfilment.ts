import { MetaOrderNews } from '../../meta-signals/services/meta-order-news';
import { Inject, Injectable } from '@nestjs/common';
import type {
  NewOrderHistory,
  OrderPatch,
  SelectOrderLineComponent,
  Transaction,
} from '@lytronix/db';
import {
  AuditAction,
  FieldProblemCode,
  FulfillmentStatus,
  FulfilmentType,
  OrderHistoryField,
  OrderPaymentStatus,
  OrderSource,
  OrderStatus,
  ParcelState,
  PaymentMethod,
  ReservationStatus,
  ServerFieldProblemCode,
  SmsEvent,
  StatusOverride,
  TenantState,
  type HandOverOrderInput,
  type ReturnOrderInput,
  type ShipOrderInput,
} from '@lytronix/validators';
import { ApiError, FieldsError } from '../../../common/api-error';
import {
  PayAsYouGoBillingService,
  type OrderFeeQuote,
} from '../../balance/services/payg-billing.service';
import { CatalogueActivity, type ResolvedActor } from '../../catalogue/services/catalogue-activity';
import type { CatalogueActor } from '../../catalogue/types/catalogue';
import { CustomerService } from '../../customers/services/customer.service';
import { milli } from '../../inventory/services/stock-state';
import { ReservationService } from '../../inventory/services/reservation.service';
import { StockReturnService } from '../../inventory/services/stock-return.service';
import { SmsEventQueue } from '../../sms-events/services/sms-event-queue';
import type { ReservationRecord } from '../../inventory/types/inventory';
import type { OrderStore } from '../ports/order-store';
import { FairUseSwitch } from '../../fair-use/services/fair-use-switch';
import { ShopLive } from '../../shared/live/shop-live';
import { ORDER_STORE } from '../tokens';
import { OrderAccessSteps } from './order-access-steps';
import type { OrderLineRecord, OrderRecord, OrderSerialItem, OrderView } from '../types/orders';
import { HandlingQuota, type HandlingPassed, type HandlingShop } from './handling-quota';
import { OrderService } from './order.service';
import { PaymentRecorder } from './payment-recorder';

function quantityText(units: number): string {
  return (units / 1000).toFixed(3);
}

/** Thrown to undo a check of the stock step, whose work is rolled back as soon as it has passed. */
const STOCK_CHECKED = Symbol('stock checked');

/** Read agreed 2026-11-04: what a booking set aside before calling its courier. */
export interface BookingAside {
  /** QTA-03: the period's limit it went past, for the prompt. */
  passed: HandlingPassed | null;
  fee: OrderFeeQuote | null;
  /** It took the order's place under the limits, so a refusal gives that back. */
  tookPlace: boolean;
}

/** Slice 6.2: what a courier reports of a parcel's end, and in whose words. */
export interface CourierDelivery {
  partly: boolean;
  /** What it says it collected; null when it doesn't say. */
  reported: string | null;
  /** What it was asked to collect, which for a courier taking whole taka can be just over what's due. */
  asked: string;
  line: string;
}

/** CRR-06: a parcel the courier accepted, as the order takes it. */
export interface AcceptedBooking {
  courierName: string;
  trackingCode: string | null;
  trackingLink: string | null;
  note: string;
  serials: Departure['serials'];
  fee: OrderFeeQuote | null;
  /** Close-out (A5): who booked it, who confirmed it when the minute pass settles it for them; else whoever settles it. */
  bookedBy?: string | null;
}

/** How a whole order leaves the shop by hand (D4-7): with a courier, or handed to its customer at the counter. */
interface Departure {
  type: 'ship' | 'hand_over';
  serials: { lineId: string; variantId?: string; serials: string[] }[];
  courier: Pick<OrderRecord, 'courierName' | 'trackingCode' | 'trackingLink'> | null;
}

/**
 * ORD-09, ORD-10, ORD-40 to ORD-43, INV-14, INV-15, INV-17, QTA-01 to QTA-07, PYG-02 to PYG-05 (Phase 4 Slice 4.3,
 * read agreed 2026-10-30): moving a whole order by hand until Phase 6's couriers. A delivery order is marked shipped
 * with its courier and a tracking code or link, then delivered; a takeaway or dine-in order is handed over in one
 * step. Either way, the first time an order leaves it is handled once and for all: counted toward the shop's handling
 * limits, charged the pay-as-you-go fee, and its held stock taken out -- earliest expiry first, with the serials
 * named -- all in one transaction, so a refusal leaves the order as it was. An order not yet confirmed by a call is
 * confirmed by whoever sends it. Delivery collects the cash on delivery, so nothing is left due. Units that come back
 * are returned item by item, each sellable again or damaged; the order is returned once every unit is back.
 */
@Injectable()
export class OrderFulfilment {
  constructor(
    @Inject(MetaOrderNews) private readonly metaNews: MetaOrderNews,
    @Inject(ORDER_STORE) private readonly store: OrderStore,
    @Inject(OrderService) private readonly orders: OrderService,
    @Inject(HandlingQuota) private readonly quota: HandlingQuota,
    @Inject(PayAsYouGoBillingService) private readonly payg: PayAsYouGoBillingService,
    @Inject(ReservationService) private readonly reservations: ReservationService,
    @Inject(StockReturnService) private readonly returns: StockReturnService,
    @Inject(CustomerService) private readonly customers: CustomerService,
    @Inject(CatalogueActivity) private readonly activity: CatalogueActivity,
    @Inject(PaymentRecorder) private readonly payments: PaymentRecorder,
    @Inject(SmsEventQueue) private readonly smsEvents: SmsEventQueue,
    @Inject(OrderAccessSteps) private readonly access: OrderAccessSteps,
    @Inject(FairUseSwitch) private readonly fairUse: FairUseSwitch,
    @Inject(ShopLive) private readonly live: Pick<ShopLive, 'orderChanged'>,
  ) {}

  /** ORD-09, D4-7: a delivery order sent with a courier, the whole order at once. */
  async ship(
    shop: HandlingShop,
    orderId: string,
    input: ShipOrderInput,
    actor: CatalogueActor,
  ): Promise<OrderView> {
    return this.depart(shop, orderId, actor, {
      type: 'ship',
      serials: input.serials ?? [],
      courier: {
        courierName: input.courierName,
        trackingCode: input.trackingCode ?? null,
        trackingLink: input.trackingLink ?? null,
      },
    });
  }

  /** Agreed 2026-10-30: a takeaway or dine-in order given to its customer -- shipped and delivered in one step. */
  async handOver(
    shop: HandlingShop,
    orderId: string,
    input: HandOverOrderInput,
    actor: CatalogueActor,
  ): Promise<OrderView> {
    return this.depart(shop, orderId, actor, {
      type: 'hand_over',
      serials: input.serials ?? [],
      courier: null,
    });
  }

  /** D6-10, CRR-09: refuses what can't be booked: what Mark shipped refuses, an open booking and one already booked. */
  async lockForBooking(tx: Transaction, tenantId: string, orderId: string): Promise<OrderRecord> {
    const order = await this.find(tx, tenantId, orderId);
    this.refuseDeparture(order, 'ship');
    const live = await this.store.liveParcel(tx, tenantId, order.id);
    if (live !== null) {
      this.refuseOpenBooking(live);
      throw new ApiError('conflict', 'OrderAlreadyBooked', {});
    }
    return order;
  }

  /** The order, held until the transaction ends. */
  lockWithin(tx: Transaction, tenantId: string, orderId: string): Promise<OrderRecord> {
    return this.find(tx, tenantId, orderId);
  }

  /**
   * Read agreed 2026-11-04: before a courier is called, the order takes its place under the limits and its fee is checked against
   * what the balance can spend, once ever: the courier's yes can't be taken back, so nothing may be left to refuse it after.
   * `handledAt` is what the counters read. The parcel holds the fee; the caller writes it there in this same transaction.
   */
  async setAsideWithin(
    tx: Transaction,
    shop: HandlingShop,
    order: OrderRecord,
    now: Date,
  ): Promise<BookingAside> {
    if (order.handledAt !== null) return { passed: null, fee: null, tookPlace: false };
    const passed = await this.quota.admitWithin(tx, shop, now);
    const fee = await this.holdFeeWithin(tx, shop, order);
    await this.store.updateOrder(tx, shop.id, order.id, { handledAt: now });
    return { passed, fee, tookPlace: true };
  }

  /**
   * PYG-22, PF-23 (PAYG-FAIR-USE-PLAN): a courier booked for an order being opened is its step 2 -- the ৳3 charged in
   * the booking's own first transaction, and kept if the courier then refuses (PYG-04 as amended). A locked order can't be
   * booked: its address is still held back. Open orders pass unchanged.
   */
  async openForBookingWithin(
    tx: Transaction,
    tenantId: string,
    order: OrderRecord,
    who: ResolvedActor,
  ): Promise<OrderRecord> {
    this.access.refuseLocked(order);
    return this.access.confirmWithin(tx, tenantId, order, who);
  }

  /**
   * PYG-02, PYG-03 and, with fair use on, their amendment (PF-4, PF-11): what a courier booking holds from the balance on
   * pay-as-you-go. With fair use off, the order fee (1.5%, at least ৳20) as before. With it on, a manual order's flat ৳10
   * and nothing for any other: an order from Lytro paid its way through its steps, and one placed on a trial or a plan
   * keeps the rule it arrived under (PF-33).
   */
  private async holdFeeWithin(
    tx: Transaction,
    shop: HandlingShop,
    order: OrderRecord,
  ): Promise<OrderFeeQuote | null> {
    // PREPAID-PLAN PP-15: a plan that charges usage fees (Basic) holds the order fee exactly as pay-as-you-go did.
    if (shop.usageFees) return this.payg.holdOrderFee(tx, shop.id, order.grandTotal);
    if (shop.state !== TenantState.PayAsYouGo) return null;
    if (!(await this.fairUse.isOn())) return this.payg.holdOrderFee(tx, shop.id, order.grandTotal);
    return order.source === OrderSource.Dashboard ? this.payg.holdBookingFee(tx, shop.id) : null;
  }

  /** Phase 6 close-out (A3): a parcel's IDs that came after it settled reach the order, where its tracking reads them. */
  async fillTrackingWithin(
    tx: Transaction,
    tenantId: string,
    order: OrderRecord,
    tracking: { trackingCode: string; trackingLink: string | null },
  ): Promise<void> {
    if (order.trackingCode !== null) return;
    await this.store.updateOrder(tx, tenantId, order.id, tracking);
  }

  /** QTA-01: a booking that came to nothing gives back the place it took; the order was never handled. */
  async giveBackPlaceWithin(tx: Transaction, tenantId: string, orderId: string): Promise<void> {
    await this.store.updateOrder(tx, tenantId, orderId, { handledAt: null });
  }

  /**
   * INV-14, INV-15: the stock step tried and undone, so what would refuse it after the courier's yes refuses the booking now.
   * The notice it may send is the stand-in's log line (D4-10); Phase 7's has to go out with the transaction.
   */
  async checkStockWithin(
    tx: Transaction,
    tenantId: string,
    order: OrderRecord,
    serials: Departure['serials'],
    who: ResolvedActor,
  ): Promise<void> {
    try {
      await tx.transaction(async (trial) => {
        await this.takeStockWithin(trial, tenantId, order, serials, who);
        // Rolling back is how a savepoint ends with nothing done, and only a throw does it.
        // eslint-disable-next-line @typescript-eslint/only-throw-error
        throw STOCK_CHECKED;
      });
    } catch (error) {
      if (error !== STOCK_CHECKED) throw error;
    }
  }

  /**
   * CRR-06, D6-7, QTA-01, PYG-02, INV-14, INV-15, ORD-51: the courier accepted, so the order takes it: on its first booking the fee
   * held is charged, its stock leaves with its serials, whoever booked it confirms it if no call had, and it moves to `processing`.
   * Booked again after a cancelled booking, it only changes courier: stock, fee and count already happened (QTA-01).
   */
  async settleBookingWithin(
    tx: Transaction,
    tenantId: string,
    order: OrderRecord,
    booking: AcceptedBooking,
    who: ResolvedActor,
    now: Date,
  ): Promise<OrderRecord> {
    const patch: OrderPatch = {
      courierName: booking.courierName,
      trackingCode: booking.trackingCode,
      trackingLink: booking.trackingLink,
    };
    const history: NewOrderHistory[] = [];
    if (order.fulfillmentStatus === FulfillmentStatus.Unfulfilled) {
      await this.takeStockWithin(tx, tenantId, order, booking.serials, who);
      if (booking.fee !== null) {
        await this.payg.chargeHeldOrderFee(tx, tenantId, order.id, order.grandTotal, booking.fee);
      }
      Object.assign(patch, { fulfillmentStatus: FulfillmentStatus.Processing });
      if (order.confirmedAt === null) {
        Object.assign(patch, { confirmedAt: now, confirmedBy: booking.bookedBy ?? who.id });
        history.push({
          orderId: order.id,
          field: OrderHistoryField.Confirmed,
          oldValue: null,
          newValue: OrderStatus.Confirmed,
          note: null,
          changedBy: who.id,
        });
      }
    }
    history.push(this.fulfilmentHistory(order, FulfillmentStatus.Processing, booking.note, who));
    const updated = await this.store.updateOrder(tx, tenantId, order.id, patch);
    await this.store.insertHistory(tx, tenantId, history);
    // MO-2: a shopper's order tells its shop's Meta pixel it was confirmed or delivered.
    await this.metaNews.afterHistoryWithin(tx, tenantId, history);
    await this.customers.recountWithin(tx, tenantId, [order.customerId]);
    await this.record(tx, tenantId, who, updated, OrderStatus.Processing);
    return updated;
  }

  /**
   * Read agreed 2026-11-04: only the booking is called off. The order keeps its stock out, its fee and its count, and stays
   * `processing`, to be booked again or marked shipped by hand; its courier and tracking go, with a line in its history.
   */
  async dropBookingWithin(
    tx: Transaction,
    tenantId: string,
    order: OrderRecord,
    note: string,
    who: ResolvedActor,
  ): Promise<OrderRecord> {
    const updated = await this.store.updateOrder(tx, tenantId, order.id, {
      courierName: null,
      trackingCode: null,
      trackingLink: null,
    });
    await this.store.insertHistory(tx, tenantId, [
      this.fulfilmentHistory(order, order.fulfillmentStatus, note, who),
    ]);
    return updated;
  }

  /**
   * ORD-10, CRR-28: a booked order cancelled: what stock it took comes back with the opposite movement, its serials in stock
   * again, before the order is cancelled. Its fee and count stay (PYG-04, QTA-01).
   */
  async takeBackStockWithin(
    tx: Transaction,
    tenantId: string,
    order: OrderRecord,
    who: ResolvedActor,
  ): Promise<void> {
    const consumed = (await this.reservations.listForOrder(tx, tenantId, order.id)).filter(
      (reservation) => reservation.status === ReservationStatus.Consumed,
    );
    if (consumed.length === 0) return;
    const named = await this.returns.serialsFor(tx, tenantId, consumed);
    for (const reservation of consumed) {
      const pack = reservation.packAmount;
      // INV-24: a size comes back counted in the packs it was ordered in.
      const units =
        pack === null
          ? milli(reservation.quantity)
          : Math.round((milli(reservation.quantity) * 1000) / milli(pack));
      const sent = named.get(reservation.id)?.sent;
      await this.returns.receive(
        tx,
        tenantId,
        {
          reservationId: reservation.id,
          sellable: quantityText(units),
          damaged: quantityText(0),
          serials: sent === undefined ? null : { sellable: sent, damaged: [] },
        },
        who,
      );
    }
  }

  /** ATR-13, CMB-07: what the order weighs, each item at its own weight; null when any item has none. */
  async weightWithin(tx: Transaction, tenantId: string, orderId: string): Promise<string | null> {
    const lines = await this.store.listLines(tx, tenantId, [orderId]);
    let grams = 0;
    for (const line of lines) {
      if (line.weightKg === null) return null;
      grams += (milli(line.weightKg) * milli(line.quantity)) / 1000;
    }
    return (grams / 1000).toFixed(3);
  }

  /**
   * CUS-12 (Slice 6.4): where an order goes, for choosing its courier area, and whose it is, so the same customer's next order
   * starts from the courier area picked before (ONBOARDING-FLOW-DESIGN §7.2); one this shop can't see is not found.
   */
  async placeOf(
    tenantId: string,
    orderId: string,
  ): Promise<{ locationId: number | null; customerId: string | null }> {
    const order = await this.store.run(tenantId, (tx) =>
      this.store.findOrder(tx, tenantId, orderId, false),
    );
    if (!order) throw new ApiError('not_found', 'OrderNotFound', {});
    return { locationId: order.locationId, customerId: order.customerId };
  }

  /** Slice 6.3: the order's items added up, for a courier that asks how many. */
  async quantityWithin(tx: Transaction, tenantId: string, orderId: string): Promise<string> {
    const lines = await this.store.listLines(tx, tenantId, [orderId]);
    return (lines.reduce((total, line) => total + milli(line.quantity), 0) / 1000).toFixed(3);
  }

  /** CRR-29, D6-12 (Slice 6.2): the courier stands behind having the parcel, so a booked order is shipped. Stock left at booking. */
  async courierShippedWithin(
    tx: Transaction,
    tenantId: string,
    order: OrderRecord,
    line: string,
    who: ResolvedActor,
    now: Date,
  ): Promise<OrderRecord> {
    const updated = await this.store.updateOrder(tx, tenantId, order.id, {
      fulfillmentStatus: FulfillmentStatus.Shipped,
      shippedAt: now,
    });
    await this.smsEvents.queue(tx, {
      tenantId,
      orderId: order.id,
      events: [SmsEvent.OrderShipped],
    });
    await this.store.insertHistory(tx, tenantId, [
      this.fulfilmentHistory(order, FulfillmentStatus.Shipped, line, who),
    ]);
    await this.customers.recountWithin(tx, tenantId, [order.customerId]);
    await this.record(tx, tenantId, who, updated, OrderStatus.Shipped);
    return updated;
  }

  /**
   * ORD-42, ORD-43, D6-6, CRR-29 (Slice 6.2, read agreed 2026-11-05): a courier's confirmed report of a parcel's end. The cash recorded
   * is what it reports, so ৳900 of ৳1,000 leaves ৳100 due, and more than is due records what's due; `differs` says staff should
   * look. No amount: a whole delivery collects what's due, as Mark delivered does, and a part of one records nothing, since nothing
   * says how much. Stock doesn't move: staff count what came back (ORD-10, INV-17).
   */
  async courierDeliveredWithin(
    tx: Transaction,
    tenantId: string,
    order: OrderRecord,
    report: CourierDelivery,
    who: ResolvedActor,
    now: Date,
  ): Promise<{ updated: OrderRecord; differs: boolean }> {
    const owed = Number(order.due);
    const reported = report.reported === null ? null : Number(report.reported);
    const collected = reported === null ? (report.partly ? 0 : owed) : Math.min(reported, owed);
    // Read agreed 2026-11-05: collecting the next whole taka up, as it was asked to, is no difference: the order is paid in full.
    const onlyRounding =
      reported !== null &&
      reported === Number(report.asked) &&
      reported > owed &&
      reported - owed < 1;
    const differs =
      reported !== null &&
      !onlyRounding &&
      (reported > owed || (!report.partly && reported !== owed));
    const to = report.partly ? FulfillmentStatus.PartiallyDelivered : FulfillmentStatus.Delivered;
    const history: NewOrderHistory[] = [this.fulfilmentHistory(order, to, report.line, who)];
    const standing: OrderPatch =
      collected > 0
        ? await this.payments.addWithin(
            tx,
            tenantId,
            order,
            {
              method: PaymentMethod.CashOnDelivery,
              amount: collected.toFixed(2),
              senderNumber: null,
              transactionId: null,
            },
            who,
            history,
          )
        : {};
    const updated = await this.store.updateOrder(tx, tenantId, order.id, {
      fulfillmentStatus: to,
      shippedAt: order.shippedAt ?? now,
      ...(report.partly ? {} : { deliveredAt: now }),
      ...standing,
    });
    await this.smsEvents.queue(tx, {
      tenantId,
      orderId: order.id,
      events: [SmsEvent.OrderDelivered],
    });
    await this.store.insertHistory(tx, tenantId, history);
    // MO-2: a shopper's order tells its shop's Meta pixel it was confirmed or delivered.
    await this.metaNews.afterHistoryWithin(tx, tenantId, history);
    await this.customers.recountWithin(tx, tenantId, [order.customerId]);
    await this.record(
      tx,
      tenantId,
      who,
      updated,
      report.partly ? OrderStatus.PartialDelivered : OrderStatus.Delivered,
    );
    return { updated, differs };
  }

  /** ORD-42, agreed 2026-10-30: a shipped order delivered, its cash on delivery collected. */
  async deliver(tenantId: string, orderId: string, actor: CatalogueActor): Promise<OrderView> {
    const who = await this.activity.resolve(tenantId, actor);
    return this.told(
      tenantId,
      orderId,
      this.store.run(tenantId, async (tx) => {
        const order = await this.find(tx, tenantId, orderId);
        if (order.statusOverride === StatusOverride.Cancelled) {
          throw new ApiError('conflict', 'OrderIsCancelled', {});
        }
        if (order.fulfillmentStatus !== FulfillmentStatus.Shipped) {
          throw new ApiError('conflict', 'OrderNotShipped', {});
        }
        const now = new Date();
        const history: NewOrderHistory[] = [];
        const patch: OrderPatch = {
          fulfillmentStatus: FulfillmentStatus.Delivered,
          deliveredAt: now,
          ...(await this.collectWithin(tx, tenantId, order, who, history)),
        };
        history.push(this.fulfilmentHistory(order, FulfillmentStatus.Delivered, null, who));
        const updated = await this.store.updateOrder(tx, tenantId, order.id, patch);
        await this.smsEvents.queue(tx, {
          tenantId,
          orderId: order.id,
          events: [SmsEvent.OrderDelivered],
        });
        await this.store.insertHistory(tx, tenantId, history);
        // MO-2: a shopper's order tells its shop's Meta pixel it was confirmed or delivered.
        await this.metaNews.afterHistoryWithin(tx, tenantId, history);
        await this.customers.recountWithin(tx, tenantId, [order.customerId]);
        await this.record(tx, tenantId, who, updated, OrderStatus.Delivered);
        return this.orders.viewWithin(tx, tenantId, updated, []);
      }),
    );
  }

  /**
   * ORD-10, INV-17: units of a shipped order that came back, each item's sellable again or damaged, and on a
   * serial-numbered product which serials. Stock comes back only for units marked sellable; the order is returned once
   * every unit of it is back.
   */
  async returnItems(
    tenantId: string,
    orderId: string,
    input: ReturnOrderInput,
    actor: CatalogueActor,
  ): Promise<OrderView> {
    const who = await this.activity.resolve(tenantId, actor);
    return this.told(
      tenantId,
      orderId,
      this.store.run(tenantId, async (tx) => {
        const order = await this.find(tx, tenantId, orderId);
        // D6-6: a parcel partly delivered has staff say which items came back.
        if (
          order.fulfillmentStatus !== FulfillmentStatus.Shipped &&
          order.fulfillmentStatus !== FulfillmentStatus.Delivered &&
          order.fulfillmentStatus !== FulfillmentStatus.PartiallyDelivered
        ) {
          throw new ApiError('conflict', 'OrderNotShipped', {});
        }
        const lines = new Map(
          (await this.store.listLines(tx, tenantId, [order.id])).map((line) => [line.id, line]),
        );
        const consumed = new Map<string, ReservationRecord[]>();
        for (const held of await this.reservations.listForOrder(tx, tenantId, order.id)) {
          if (held.status !== ReservationStatus.Consumed) continue;
          consumed.set(held.orderLineId, [...(consumed.get(held.orderLineId) ?? []), held]);
        }
        // CMB-05: a combo line's components, as ordered.
        const components = await this.store.listComponents(tx, tenantId, [...lines.keys()]);
        const notes: string[] = [];
        for (const [index, item] of input.items.entries()) {
          const line = lines.get(item.lineId);
          if (!line) {
            throw new FieldsError([
              {
                field: `items.${String(index)}.lineId`,
                problem: ServerFieldProblemCode.NotFound,
                messageKey: 'OrderItemNotFound',
              },
            ]);
          }
          const own = components.filter((component) => component.orderLineId === line.id);
          if (own.length > 0) {
            notes.push(
              await this.returnCombo(
                tx,
                tenantId,
                line,
                own,
                consumed.get(line.id) ?? [],
                item,
                index,
                who,
              ),
            );
            const returned = milli(line.returnedQuantity) + milli(String(item.sellable));
            lines.set(line.id, { ...line, returnedQuantity: quantityText(returned) });
            continue;
          }
          if (item.components !== undefined) {
            throw new FieldsError([
              {
                field: `items.${String(index)}.components`,
                problem: FieldProblemCode.NotAllowed,
                messageKey: 'ComboComponentNotOnLine',
              },
            ]);
          }
          const back = milli(String(item.sellable)) + milli(String(item.damaged));
          const returned = milli(line.returnedQuantity) + back;
          if (returned > milli(line.quantity)) {
            throw new ApiError(
              'conflict',
              'MoreReturnedThanShipped',
              { lineId: line.id },
              undefined,
              { product: line.productName },
            );
          }
          const reservationId = consumed.get(line.id)?.[0]?.id;
          if (reservationId !== undefined) {
            await this.returns.receive(
              tx,
              tenantId,
              {
                reservationId,
                sellable: quantityText(milli(String(item.sellable))),
                damaged: quantityText(milli(String(item.damaged))),
                serials: item.serials ?? null,
              },
              who,
            );
          }
          await this.store.updateLine(tx, tenantId, line.id, {
            returnedQuantity: quantityText(returned),
          });
          lines.set(line.id, { ...line, returnedQuantity: quantityText(returned) });
          notes.push(
            `${line.productName}: ${quantityText(milli(String(item.sellable)))} sellable, ${quantityText(milli(String(item.damaged)))} damaged`,
          );
        }
        const allBack = [...lines.values()].every(
          (line) => milli(line.returnedQuantity) === milli(line.quantity),
        );
        const history: NewOrderHistory[] = [
          {
            orderId: order.id,
            field: OrderHistoryField.Return,
            oldValue: null,
            newValue: null,
            note: [...notes, ...(input.note !== undefined ? [input.note] : [])].join('; '),
            changedBy: who.id,
          },
        ];
        if (allBack) {
          history.push(this.fulfilmentHistory(order, FulfillmentStatus.Returned, null, who));
        }
        // SB-10 (2026-11-20): marked updated even when only some items came back, since that changes what the shop's
        // cards count as ordered and sold (the card facts tick watches the orders' updated time).
        const updated = await this.store.updateOrder(
          tx,
          tenantId,
          order.id,
          allBack ? { fulfillmentStatus: FulfillmentStatus.Returned } : {},
        );
        await this.store.insertHistory(tx, tenantId, history);
        // MO-2: a shopper's order tells its shop's Meta pixel it was confirmed or delivered.
        await this.metaNews.afterHistoryWithin(tx, tenantId, history);
        await this.customers.recountWithin(tx, tenantId, [order.customerId]);
        await this.activity.record(
          tx,
          tenantId,
          who,
          AuditAction.OrderStatusChanged,
          { type: 'order', id: order.id },
          { orderNumber: order.orderNumber, to: 'return', items: input.items.length, allBack },
        );
        return this.orders.viewWithin(tx, tenantId, updated, []);
      }),
    );
  }

  /**
   * QTA-01, PYG-02, INV-15, ORD-51: the order leaving the shop for the first time, in one transaction: handled (counted
   * and, on pay-as-you-go, charged), its held stock taken out, confirmed if no call had, and marked shipped -- or, handed
   * over, delivered and its cash collected too.
   */
  private async depart(
    shop: HandlingShop,
    orderId: string,
    actor: CatalogueActor,
    departure: Departure,
  ): Promise<OrderView> {
    const who = await this.activity.resolve(shop.id, actor);
    return this.told(
      shop.id,
      orderId,
      this.store.run(shop.id, async (tx) => {
        let order = await this.find(tx, shop.id, orderId);
        this.refuseDeparture(order, departure.type);
        // PYG-22, PF-23: an order being opened leaves only once confirmed -- sending it is its step 2.
        this.access.refuseLocked(order);
        order = await this.access.confirmWithin(tx, shop.id, order, who);
        // D6-13: by hand stays, unless a booking is open: only a settled parcel leaves the order free to go on.
        const live = await this.store.liveParcel(tx, shop.id, order.id);
        if (live !== null) this.refuseOpenBooking(live);
        const now = new Date();
        const passed = await this.handleWithin(tx, shop, order, now);
        await this.takeStockWithin(tx, shop.id, order, departure.serials, who);
        const history: NewOrderHistory[] = [];
        const patch: OrderPatch = {
          fulfillmentStatus: FulfillmentStatus.Shipped,
          shippedAt: now,
          handledAt: order.handledAt ?? now,
          ...(departure.courier ?? {}),
        };
        if (order.confirmedAt === null) {
          Object.assign(patch, { confirmedAt: now, confirmedBy: who.id });
          history.push({
            orderId: order.id,
            field: OrderHistoryField.Confirmed,
            oldValue: null,
            newValue: OrderStatus.Confirmed,
            note: null,
            changedBy: who.id,
          });
        }
        const courierNote = departure.courier
          ? [
              departure.courier.courierName,
              departure.courier.trackingCode,
              departure.courier.trackingLink,
            ]
              .filter((part) => part !== null)
              .join(' · ')
          : null;
        history.push(this.fulfilmentHistory(order, FulfillmentStatus.Shipped, courierNote, who));
        let to = OrderStatus.Shipped;
        if (departure.type === 'hand_over') {
          Object.assign(patch, {
            fulfillmentStatus: FulfillmentStatus.Delivered,
            deliveredAt: now,
            ...(await this.collectWithin(tx, shop.id, order, who, history)),
          });
          history.push({
            ...this.fulfilmentHistory(order, FulfillmentStatus.Delivered, null, who),
            oldValue: FulfillmentStatus.Shipped,
          });
          to = OrderStatus.Delivered;
        }
        const updated = await this.store.updateOrder(tx, shop.id, order.id, patch);
        // SMS-01 (Slice 7.2): a hand-over is a takeaway's or a dine-in's, which send the shopper nothing; queued all the same,
        // so the one rule for who is sent what stays with the SMS.
        await this.smsEvents.queue(tx, {
          tenantId: shop.id,
          orderId: order.id,
          events: [to === OrderStatus.Delivered ? SmsEvent.OrderDelivered : SmsEvent.OrderShipped],
        });
        await this.store.insertHistory(tx, shop.id, history);
        // MO-2: a shopper's order tells its shop's Meta pixel it was confirmed or delivered.
        await this.metaNews.afterHistoryWithin(tx, shop.id, history);
        await this.customers.recountWithin(tx, shop.id, [order.customerId]);
        await this.record(tx, shop.id, who, updated, to);
        return this.orders.viewWithin(tx, shop.id, updated, [], passed);
      }),
    );
  }

  /** D4-7: what may leave: an order not cancelled, held or in review, not sent yet, and of the step's own kind. */
  private refuseDeparture(order: OrderRecord, type: Departure['type']): void {
    if (order.statusOverride === StatusOverride.Cancelled) {
      throw new ApiError('conflict', 'OrderIsCancelled', {});
    }
    if (
      order.statusOverride === StatusOverride.Hold ||
      order.statusOverride === StatusOverride.InReview
    ) {
      throw new ApiError('conflict', 'OrderOnHoldNotSent', {});
    }
    // Booked already (Phase 6), it has not left yet and its stock is out: Mark shipped moves it on (D6-13).
    if (
      order.fulfillmentStatus !== FulfillmentStatus.Unfulfilled &&
      order.fulfillmentStatus !== FulfillmentStatus.Processing
    ) {
      throw new ApiError('conflict', 'OrderAlreadySent', {});
    }
    // D5-9 (agreed 2026-10-31): an order waiting on its advance leaves only once its payment is in.
    if (order.paymentStatus === OrderPaymentStatus.PendingVerification) {
      throw new ApiError('conflict', 'AdvanceNotPaidYet', {});
    }
    const delivery = order.fulfilmentType === FulfilmentType.Delivery;
    if (type === 'ship' && !delivery) throw new ApiError('conflict', 'HandOverInstead', {});
    if (type === 'hand_over' && delivery) throw new ApiError('conflict', 'ShipInstead', {});
  }

  /** CRR-08, D6-11: a booking out with its courier, with its answer lost, or accepted and not settled stops other moves. */
  private refuseOpenBooking(parcel: { state: ParcelState; settledAt: Date | null }): void {
    if (parcel.state === ParcelState.Booked && parcel.settledAt !== null) return;
    throw new ApiError('conflict', 'OrderBookingOpen', { parcelState: parcel.state });
  }

  /**
   * QTA-01 to QTA-06, PYG-02 to PYG-05: the order's first handling -- counted toward the shop's limits and, on
   * pay-as-you-go, charged its fee from the balance -- in the caller's transaction, once ever.
   */
  private async handleWithin(
    tx: Transaction,
    shop: HandlingShop,
    order: OrderRecord,
    now: Date,
  ): Promise<HandlingPassed | null> {
    if (order.handledAt !== null) return null;
    const passed = await this.quota.admitWithin(tx, shop, now);
    // PYG-02 as amended (PF-11): with fair use on, a manual tracking entry or a hand-over charges nothing -- only a
    // courier booked through Lytro does.
    if (shop.usageFees || (shop.state === TenantState.PayAsYouGo && !(await this.fairUse.isOn()))) {
      await this.payg.chargeOrderFee(tx, shop.id, order.id, order.grandTotal);
    }
    return passed;
  }

  /**
   * CMB-05 (agreed 2026-10-30: whole combos only): `sellable` counts the combos that came back; every component returns
   * its units of them, sellable unless named damaged, with its serials. The line counts its combos back.
   */
  private async returnCombo(
    tx: Transaction,
    tenantId: string,
    line: OrderLineRecord,
    components: SelectOrderLineComponent[],
    consumed: ReservationRecord[],
    item: ReturnOrderInput['items'][number],
    index: number,
    who: ResolvedActor,
  ): Promise<string> {
    const at = (field: string) => `items.${String(index)}.${field}`;
    const combos = milli(String(item.sellable));
    if (milli(String(item.damaged)) > 0 || combos % 1000 !== 0 || combos === 0) {
      throw new FieldsError([
        {
          field: at('sellable'),
          problem: FieldProblemCode.NotAllowed,
          messageKey: 'ComboReturnsWhole',
        },
      ]);
    }
    const returned = milli(line.returnedQuantity) + combos;
    if (returned > milli(line.quantity)) {
      throw new ApiError('conflict', 'MoreReturnedThanShipped', { lineId: line.id }, undefined, {
        product: line.productName,
      });
    }
    const perCombo = new Map<string, number>();
    for (const component of components) {
      if (component.variantId === null) continue;
      perCombo.set(
        component.variantId,
        (perCombo.get(component.variantId) ?? 0) + milli(component.quantity),
      );
    }
    const named = item.components ?? [];
    named.forEach((entry, position) => {
      if (!perCombo.has(entry.variantId)) {
        throw new FieldsError([
          {
            field: at(`components.${String(position)}.variantId`),
            problem: ServerFieldProblemCode.NotFound,
            messageKey: 'ComboComponentNotOnLine',
          },
        ]);
      }
    });
    const damagedNotes: string[] = [];
    for (const reservation of consumed) {
      const per = perCombo.get(reservation.soldVariantId);
      if (per === undefined) continue;
      const units = (per * combos) / 1000;
      const entry = named.find((each) => each.variantId === reservation.soldVariantId);
      const damaged = milli(String(entry?.damaged ?? 0));
      if (damaged > units) {
        throw new ApiError(
          'conflict',
          'MoreReturnedThanShipped',
          { lineId: line.id, variantId: reservation.soldVariantId },
          undefined,
          { product: line.productName },
        );
      }
      await this.returns.receive(
        tx,
        tenantId,
        {
          reservationId: reservation.id,
          sellable: quantityText(units - damaged),
          damaged: quantityText(damaged),
          serials: entry?.serials ?? null,
        },
        who,
      );
      if (damaged > 0) {
        const name = components.find(
          (each) => each.variantId === reservation.soldVariantId,
        )?.productName;
        damagedNotes.push(`${name ?? ''} ${quantityText(damaged)} damaged`);
      }
    }
    await this.store.updateLine(tx, tenantId, line.id, {
      returnedQuantity: quantityText(returned),
    });
    return [`${line.productName}: ${quantityText(combos)} back`, ...damagedNotes].join(', ');
  }

  /** INV-14, INV-15: the stock the order holds taken out, each serial-numbered item with the serials named for it. */
  private async takeStockWithin(
    tx: Transaction,
    tenantId: string,
    order: OrderRecord,
    serials: Departure['serials'],
    who: ResolvedActor,
  ): Promise<void> {
    // INV-25 (ORDERS-BEYOND-STOCK OB-9): an order still waiting for stock can't leave -- not booked, handed over or
    // shipped -- even when the lines it does hold could; the courier is never called for it (CRR's stock trial runs
    // this before the call).
    await this.reservations.assertNotWaiting(tx, tenantId, [order.id]);
    const lines = new Map(
      (await this.store.listLines(tx, tenantId, [order.id])).map((line) => [line.id, line]),
    );
    const problems = serials.flatMap((item, index) =>
      lines.has(item.lineId)
        ? []
        : [
            {
              field: `serials.${String(index)}.lineId`,
              problem: ServerFieldProblemCode.NotFound,
              messageKey: 'OrderItemNotFound' as const,
            },
          ],
    );
    if (problems.length > 0) throw new FieldsError(problems);
    // CMB-05: a combo line's serials are named per component (its variant); any other item's by its line alone.
    const named = new Map(
      serials.map((item) => [`${item.lineId} ${item.variantId ?? ''}`, item.serials]),
    );
    const held = (await this.reservations.listForOrder(tx, tenantId, order.id)).filter(
      (reservation) => reservation.status === ReservationStatus.Active,
    );
    const stray = serials.flatMap((item, index) =>
      item.variantId === undefined ||
      held.some(
        (reservation) =>
          reservation.orderLineId === item.lineId && reservation.soldVariantId === item.variantId,
      )
        ? []
        : [
            {
              field: `serials.${String(index)}.variantId`,
              problem: ServerFieldProblemCode.NotFound,
              messageKey: 'ComboComponentNotOnLine' as const,
            },
          ],
    );
    if (stray.length > 0) throw new FieldsError(stray);
    await this.reservations.consume(
      tx,
      tenantId,
      held.map((reservation) => {
        const own = lines.get(reservation.orderLineId)?.variantId === reservation.soldVariantId;
        return {
          reservationId: reservation.id,
          serials:
            named.get(`${reservation.orderLineId} ${reservation.soldVariantId}`) ??
            (own ? named.get(`${reservation.orderLineId} `) : undefined) ??
            null,
        };
      }),
      who,
    );
  }

  /**
   * Agreed 2026-10-30: what is still due is collected on delivery -- recorded as a cash-on-delivery payment, verified by
   * whoever marks it -- so the order is paid and nothing is left due (ORD-43).
   */
  private async collectWithin(
    tx: Transaction,
    tenantId: string,
    order: OrderRecord,
    who: ResolvedActor,
    history: NewOrderHistory[],
  ): Promise<OrderPatch> {
    if (Number(order.due) <= 0) return {};
    return this.payments.addWithin(
      tx,
      tenantId,
      order,
      {
        method: PaymentMethod.CashOnDelivery,
        amount: order.due,
        senderNumber: null,
        transactionId: null,
      },
      who,
      history,
    );
  }

  private fulfilmentHistory(
    order: OrderRecord,
    to: FulfillmentStatus,
    note: string | null,
    who: ResolvedActor,
  ): NewOrderHistory {
    return {
      orderId: order.id,
      field: OrderHistoryField.FulfillmentStatus,
      oldValue: order.fulfillmentStatus,
      newValue: to,
      note,
      changedBy: who.id,
    };
  }

  private record(
    tx: Transaction,
    tenantId: string,
    who: ResolvedActor,
    order: OrderRecord,
    to: OrderStatus,
  ): Promise<void> {
    return this.activity.record(
      tx,
      tenantId,
      who,
      AuditAction.OrderStatusChanged,
      { type: 'order', id: order.id },
      { orderNumber: order.orderNumber, to, courier: order.courierName },
    );
  }

  /**
   * INV-14 (Slice 4.8a): the order's serial-numbered units, line by line and a combo's by component -- the serials
   * each can be sent with while it waits, and those it was sent with once it has gone -- for the ship, hand-over and
   * return sheets.
   */
  serials(tenantId: string, orderId: string): Promise<OrderSerialItem[]> {
    return this.store.run(tenantId, async (tx) => {
      const order = await this.store.findOrder(tx, tenantId, orderId, false);
      if (!order) throw new ApiError('not_found', 'OrderNotFound', {});
      const lines = new Map(
        (await this.store.listLines(tx, tenantId, [order.id])).map((line) => [line.id, line]),
      );
      const components = await this.store.listComponents(tx, tenantId, [...lines.keys()]);
      const held = await this.reservations.listForOrder(tx, tenantId, order.id);
      const serials = await this.returns.serialsFor(tx, tenantId, held);
      return held.flatMap((reservation) => {
        const found = serials.get(reservation.id);
        const line = lines.get(reservation.orderLineId);
        if (!found || !line) return [];
        const part = components.find(
          (each) => each.orderLineId === line.id && each.variantId === reservation.variantId,
        );
        return [
          {
            lineId: line.id,
            variantId: reservation.variantId,
            productName: part?.productName ?? line.productName,
            quantity: reservation.quantity,
            serialFormat: found.serialFormat,
            inStock: found.inStock,
            sent: found.sent,
          },
        ];
      });
    });
  }

  /**
   * The live orders (the owner, 2026-12-13): an order sent, delivered or returned, told to the shop's open screens once
   * its transaction has committed. A refused change tells nothing.
   */
  private async told<T>(tenantId: string, orderId: string, change: Promise<T>): Promise<T> {
    const done = await change;
    await this.live.orderChanged(tenantId, orderId);
    return done;
  }

  private async find(tx: Transaction, tenantId: string, orderId: string): Promise<OrderRecord> {
    const order = await this.store.findOrder(tx, tenantId, orderId, true);
    if (!order) throw new ApiError('not_found', 'OrderNotFound', {});
    return order;
  }
}
