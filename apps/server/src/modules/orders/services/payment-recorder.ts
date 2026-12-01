import { MetaOrderNews } from '../../meta-signals/services/meta-order-news';
import { Inject, Injectable } from '@nestjs/common';
import type { NewOrderHistory, OrderPatch, Transaction } from '@lytronix/db';
import {
  AuditAction,
  FulfillmentStatus,
  ORDER_CONFIRMED_BY_PAYMENT_NOTE,
  OrderHistoryField,
  OrderPaymentStatus,
  OrderStatus,
  PaymentMethod,
  ServerFieldProblemCode,
  SmsEvent,
  StatusOverride,
  type OrderPaymentInput,
  type VerificationLevel,
} from '@lytronix/validators';
import { ApiError, FieldsError } from '../../../common/api-error';
import { UniqueViolation } from '../../../common/errors/unique-violation';
import { CatalogueActivity, type ResolvedActor } from '../../catalogue/services/catalogue-activity';
import { SmsEventQueue } from '../../sms-events/services/sms-event-queue';
import type { OrderStore } from '../ports/order-store';
import { ORDER_STORE } from '../tokens';
import { OrderAccessSteps } from './order-access-steps';
import type { OrderPaymentRecord, OrderRecord } from '../types/orders';

/**
 * A payment as it is recorded: by staff (ORD-15, ORD-22), the cash on delivery collected (ORD-43), or (Slice 5.3) one a
 * shopper typed on the payment page, verified by hand from its session (VER-01).
 */
export interface PaymentEntry {
  method: PaymentMethod;
  amount: string;
  senderNumber: string | null;
  transactionId: string | null;
  sessionId?: string;
  /** VER-12 (Slice 5.4b): how it was verified, when not by hand. */
  verificationLevel?: VerificationLevel;
  /** VER-11 (Slice 5.7): from a gateway's test environment. */
  test?: boolean;
}

/** What an order's payments make of it (ORD-06, ORD-43). */
type PaymentStanding = Pick<OrderRecord, 'due' | 'paymentStatus'>;

/** Money as whole paisa, so a sum of payments never drifts. */
function paisaOf(value: string): number {
  return Math.round(Number(value) * 100);
}

/** An amount as a message says it: whole taka without its paisa. */
function takaText(value: string): string {
  return value.endsWith('.00') ? value.slice(0, -3) : value;
}

/** ORD-06, ORD-44: a payment that counts toward what the order is paid -- neither voided nor (Slice 5.3) refunded. */
function counts(payment: OrderPaymentRecord): boolean {
  return payment.voidedAt === null && payment.refundedAt === null;
}

/** ORD-06, agreed 2026-10-30: what an order's payments add up to, in paisa -- a voided or refunded one no longer counts. */
function paidOf(payments: readonly OrderPaymentRecord[]): number {
  return payments.reduce((sum, row) => (counts(row) ? sum + paisaOf(row.amount) : sum), 0);
}

/** A payment as staff typed it. */
export function paymentEntryOf(input: OrderPaymentInput): PaymentEntry {
  return {
    method: input.method,
    amount: input.amount.toFixed(2),
    senderNumber: input.senderNumber ?? null,
    transactionId: input.transactionId ?? null,
  };
}

/** The history's words for a payment: its amount and method ("500.00 TK bkash"). */
export function paymentWords(payment: Pick<PaymentEntry, 'amount' | 'method'>): string {
  return `${payment.amount} TK ${payment.method.replaceAll('_', ' ')}`;
}

/**
 * ORD-06, ORD-15, ORD-22, ORD-43 (Phase 4 Slice 4.3b, read agreed 2026-10-30): money coming in on an order, in the
 * caller's transaction. A payment staff record is refused on a cancelled order and above what is due, and a
 * transaction ID is the shop's once recorded: refused while another live payment of the shop carries it, or when
 * another shop used it first (control.used_transaction_ids); only after this shop voids its payment may the ID be
 * recorded again. The order's due and payment status are worked out from its live payments every time: paid once they
 * meet the grand total (or, on a required-advance order, the advance), partially paid below that, unverified with none.
 */
@Injectable()
export class PaymentRecorder {
  constructor(
    @Inject(MetaOrderNews) private readonly metaNews: MetaOrderNews,
    @Inject(ORDER_STORE) private readonly store: OrderStore,
    @Inject(CatalogueActivity) private readonly activity: CatalogueActivity,
    @Inject(SmsEventQueue) private readonly smsEvents: SmsEventQueue,
    @Inject(OrderAccessSteps) private readonly access: OrderAccessSteps,
  ) {}

  /**
   * ORD-15, ORD-22: a payment staff received, verified by `who` as it is recorded, and the order updated with what it
   * leaves due. `field` prefixes the fields a refusal names (`payment.` when it comes with a new order).
   */
  async recordWithin(
    tx: Transaction,
    tenantId: string,
    order: OrderRecord,
    entry: PaymentEntry,
    who: ResolvedActor,
    field = '',
    action: AuditAction = AuditAction.OrderPaymentRecorded,
  ): Promise<OrderRecord> {
    if (order.statusOverride === StatusOverride.Cancelled) {
      throw new ApiError('conflict', 'OrderIsCancelled', {});
    }
    const due = paisaOf(order.due);
    if (due <= 0) throw new ApiError('conflict', 'OrderNothingDue', {});
    if (paisaOf(entry.amount) > due) {
      throw new FieldsError(
        [
          {
            field: `${field}amount`,
            problem: ServerFieldProblemCode.OutOfRange,
            messageKey: 'PaymentMoreThanDue',
            params: { due: takaText(order.due) },
          },
        ],
        'conflict',
        { due: order.due },
      );
    }
    if (entry.transactionId !== null) {
      await this.claimWithin(tx, tenantId, entry.transactionId, field);
    }
    const history: NewOrderHistory[] = [];
    let patch: OrderPatch;
    try {
      patch = await this.addWithin(tx, tenantId, order, entry, who, history);
    } catch (error) {
      // Another payment of the shop took the ID at the same moment (migration 0088's live-ID index).
      if (error instanceof UniqueViolation && error.target === 'transactionId') {
        throw this.taken(field);
      }
      throw error;
    }
    this.confirmByPayment(order, entry, patch, history);
    let updated = await this.store.updateOrder(tx, tenantId, order.id, patch);
    // PFQ-3 (PAYG-FAIR-USE-PLAN): a verified payment on an order the shop hasn't opened opens it fully -- both steps
    // charged -- when the balance covers them; else it stays as it was, the money recorded either way.
    updated = await this.access.openPaidWithin(tx, tenantId, updated, who, new Date());
    // Agreed 2026-11-01 (Slice 5.4 read): paid in full another way, the order's page awaiting money closes, so the
    // shopper cannot pay twice; one where the shopper typed an ID is left for staff.
    if (updated.paymentStatus === OrderPaymentStatus.Paid) {
      await this.store.closeAwaitingPayment(tx, tenantId, order.id);
    }
    await this.store.insertHistory(tx, tenantId, history);
    // MO-2: a shopper's order tells its shop's Meta pixel it was confirmed or delivered.
    await this.metaNews.afterHistoryWithin(tx, tenantId, history);
    await this.activity.record(
      tx,
      tenantId,
      who,
      action,
      { type: 'order', id: order.id },
      {
        orderNumber: order.orderNumber,
        method: entry.method,
        amount: entry.amount,
        transactionId: entry.transactionId,
      },
    );
    return updated;
  }

  /**
   * ORD-43: a payment added to the order, verified by `who`, and the order's due and payment status worked out again;
   * the history notes a payment status that moved. The caller saves the patch with its own changes.
   */
  async addWithin(
    tx: Transaction,
    tenantId: string,
    order: OrderRecord,
    entry: PaymentEntry,
    who: ResolvedActor,
    history: NewOrderHistory[],
  ): Promise<OrderPatch> {
    const payment = await this.store.insertPayment(tx, tenantId, {
      orderId: order.id,
      ...entry,
      verifiedBy: who.id,
    });
    // Agreed 2026-11-02 (Slice 5.4b read): however a payment came to carry an ID, a receipt holding it is used.
    if (entry.transactionId !== null) {
      await this.store.markReceiptUsed(
        tx,
        tenantId,
        entry.transactionId,
        payment.id,
        entry.sessionId ?? null,
      );
    }
    // SMS-01 (Slice 7.2): every payment that comes in verified, however it came, tells the shopper -- except cash on
    // delivery, which the delivered SMS covers.
    if (entry.method !== PaymentMethod.CashOnDelivery) {
      await this.smsEvents.queue(tx, {
        tenantId,
        orderId: order.id,
        events: [SmsEvent.PaymentVerified],
        amount: entry.amount,
      });
    }
    const standing = await this.standingWithin(tx, tenantId, order, order);
    this.noteStanding(order, standing, paymentWords(entry), who, history);
    return standing;
  }

  /**
   * ORD-06, ORD-43: what the order's live payments make of it at these totals -- what is due and its payment status. A
   * total below what is already paid is refused (agreed 2026-10-30: never more paid than the order comes to).
   */
  async standingWithin(
    tx: Transaction,
    tenantId: string,
    order: OrderRecord,
    totals: Pick<OrderRecord, 'grandTotal' | 'advanceDue'>,
  ): Promise<PaymentStanding> {
    const payments = await this.store.listPayments(tx, tenantId, order.id);
    const paid = paidOf(payments);
    const total = paisaOf(totals.grandTotal);
    if (paid > total) {
      throw new ApiError(
        'conflict',
        'OrderTotalBelowPaid',
        { paid: (paid / 100).toFixed(2) },
        undefined,
        {
          paid: takaText((paid / 100).toFixed(2)),
        },
      );
    }
    const due = ((total - paid) / 100).toFixed(2);
    // ORD-44 (Slice 5.3): every payment that came in given back is refunded.
    if (paid === 0 && payments.some((row) => row.voidedAt === null && row.refundedAt !== null)) {
      return { due, paymentStatus: OrderPaymentStatus.Refunded };
    }
    if (paid === 0) {
      // D5-9 (Slice 5.2): an order waiting on its advance online keeps waiting until money comes, whatever is edited.
      const waiting = order.paymentStatus === OrderPaymentStatus.PendingVerification;
      return {
        due,
        paymentStatus: waiting
          ? OrderPaymentStatus.PendingVerification
          : OrderPaymentStatus.Unverified,
      };
    }
    const advance = paisaOf(totals.advanceDue);
    if (paid >= total || (advance > 0 && paid >= advance)) {
      return { due, paymentStatus: OrderPaymentStatus.Paid };
    }
    return { due, paymentStatus: OrderPaymentStatus.PartiallyPaid };
  }

  /**
   * ORD-51 (fixes 2026-11-14, the owner): money in advance, verified -- however it was (staff, the listener, a gateway,
   * and whenever: with the order or later) -- confirms an order still waiting on its confirming call, so nobody calls a
   * shopper who has already paid. Any advance counts, the whole order or a part such as the delivery charge. Not cash on
   * delivery (it comes with the parcel), not an order already confirmed or on its way, held, in review or cancelled by
   * hand, nor one whose money was all given back. No person confirms it: the history says the payment did.
   */
  private confirmByPayment(
    order: OrderRecord,
    entry: PaymentEntry,
    patch: OrderPatch,
    history: NewOrderHistory[],
  ): void {
    if (
      entry.method === PaymentMethod.CashOnDelivery ||
      order.confirmedAt !== null ||
      order.statusOverride !== null ||
      order.fulfillmentStatus !== FulfillmentStatus.Unfulfilled ||
      order.paymentStatus === OrderPaymentStatus.Refunded
    ) {
      return;
    }
    Object.assign(patch, { confirmedAt: new Date(), confirmedBy: null });
    history.push({
      orderId: order.id,
      field: OrderHistoryField.Confirmed,
      oldValue: null,
      newValue: OrderStatus.Confirmed,
      note: ORDER_CONFIRMED_BY_PAYMENT_NOTE,
      changedBy: null,
    });
  }

  /** ORD-14: the history's line for a payment status that moved, with what moved it. */
  noteStanding(
    order: OrderRecord,
    standing: PaymentStanding,
    note: string | null,
    who: ResolvedActor,
    history: NewOrderHistory[],
  ): void {
    if (standing.paymentStatus === order.paymentStatus) return;
    history.push({
      orderId: order.id,
      field: OrderHistoryField.PaymentStatus,
      oldValue: order.paymentStatus,
      newValue: standing.paymentStatus,
      note,
      changedBy: who.id,
    });
  }

  /**
   * ORD-15, agreed 2026-10-30: the transaction ID registered to this shop, platform-wide, in the payment's transaction.
   * Refused while a live payment of the shop carries it, when another shop used it first, or when it was registered by
   * anything but one of this shop's order payments since voided (its plan payments use the same register, BIL-07).
   */
  private async claimWithin(
    tx: Transaction,
    tenantId: string,
    transactionId: string,
    field: string,
  ): Promise<void> {
    const use = await this.store.transactionUse(tx, tenantId, transactionId);
    if (use === 'live') throw this.taken(field);
    const held = await this.store.claimTransactionId(tx, tenantId, transactionId);
    if (!held.claimed && (held.tenantId !== tenantId || use !== 'voided')) {
      throw this.taken(field);
    }
  }

  private taken(field: string): FieldsError {
    return new FieldsError(
      [
        {
          field: `${field}transactionId`,
          problem: ServerFieldProblemCode.AlreadyUsed,
          messageKey: 'TransactionIdAlreadyUsed',
        },
      ],
      'conflict',
    );
  }
}
