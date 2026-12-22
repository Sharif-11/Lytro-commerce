import {
  ORDER_CONFIRMED_BY_PAYMENT_NOTE,
  OrderHistoryField,
  OrderPaymentStatus,
  OrderStatus,
  StockUnit,
  VerificationLevel,
} from '@lytronix/validators';
import { formatTaka } from '@lytronix/ui';
import type { Order, OrderHistory, OrderItem, OrderPayment, OrderSummary } from '@/types/orders';

// The fixes PR (the owner's, 2026-11-14): what the order page and list read from an order that confirmed itself, a
// payment verified automatically, and an item's quantity in its unit. Plain functions, so the tests read them too.

/** A history entry the server wrote when a verified advance payment confirmed the order, with no call (item 2). */
export const confirmedByPayment = (entry: Pick<OrderHistory, 'field' | 'note'>): boolean =>
  entry.field === OrderHistoryField.Confirmed && entry.note === ORDER_CONFIRMED_BY_PAYMENT_NOTE;

/** An order its verified advance payment confirmed: no confirm call is needed. */
export const autoConfirmed = (order: Pick<Order, 'history'>): boolean =>
  order.history.some(confirmedByPayment);

/**
 * A payment verified with no one's hand on it -- the shopper's gateway checkout, or the listener matching its SMS (item
 * 4). It can be refunded, never voided. A payment from a server that doesn't say how counts as staff's.
 */
export const autoVerified = (payment: Pick<OrderPayment, 'verificationLevel'>): boolean =>
  payment.verificationLevel === VerificationLevel.Listener ||
  payment.verificationLevel === VerificationLevel.Gateway;

/** A confirmed order with money already verified on it: the list says so beside its items (item 2). */
export const advancePaid = (order: Pick<OrderSummary, 'status' | 'paymentStatus'>): boolean =>
  order.status === OrderStatus.Confirmed &&
  (order.paymentStatus === OrderPaymentStatus.Paid ||
    order.paymentStatus === OrderPaymentStatus.PartiallyPaid);

/**
 * How many of an item, in its unit (item 3): "2" pieces, "1.5" kg. A pack of a shared stock counts in pieces, its size
 * named by its variant.
 */
export function quantityOf(item: Pick<OrderItem, 'quantity' | 'stockUnit' | 'packAmount'>): {
  amount: string;
  unit: StockUnit;
} {
  return {
    amount: String(Number(item.quantity)),
    unit: item.packAmount !== null ? StockUnit.Piece : item.stockUnit,
  };
}

/**
 * The owner, 2026-12-15 (APP-ORDER-CHIPS-DESIGN §6, answer 1): the quantity chip's price of one WITHOUT the add-ons, so
 * the add-ons beside it, each with its price, read as a sum (৳500 + ৳130 = ৳630, the unit price, MNU-02).
 */
export function oneWithoutAddOns(item: Pick<OrderItem, 'unitPrice' | 'modifiers'>): string {
  const addOns = item.modifiers.reduce((sum, modifier) => sum + Number(modifier.priceChange), 0);
  return String(Number(item.unitPrice) - addOns);
}

/**
 * The owner, 2026-12-19 (ADDON-QUANTITY-DESIGN): an add-on is on every piece of its line (each combo, each kg), as it is
 * charged, so the seller sees how many and what they come to: "গিফট র‍্যাপ × 2 +৳100".
 */
/**
 * New order's line (the owner, 2026-12-19): its add-ons with the line's count and what they come to, "Gift wrap × 2 +৳100";
 * at one piece the price of one, a free one by name alone.
 */
export function addOnsText(
  rows: readonly { name: string; price: string }[],
  quantity: number,
): string {
  return rows
    .map((row) => {
      const total = Math.round(Number(row.price) * quantity * 100) / 100;
      const name = quantity === 1 ? row.name : `${row.name} × ${String(quantity)}`;
      return total === 0 ? name : `${name} +${formatTaka(String(total))}`;
    })
    .join(', ');
}

export function addOnCounted(
  item: Pick<OrderItem, 'quantity'>,
  modifier: Pick<OrderItem['modifiers'][number], 'priceChange'>,
): { count: number; total: number } {
  const count = Number(item.quantity);
  return { count, total: Math.round(Number(modifier.priceChange) * count * 100) / 100 };
}

/** The pictures the lightbox steps through, in the order's item order: one for each item that has one. */
export function picturesOf(items: readonly OrderItem[]): { itemId: string; url: string }[] {
  return items.flatMap((item) =>
    item.thumbnail ? [{ itemId: item.id, url: item.thumbnail.largeUrl ?? item.thumbnail.url }] : [],
  );
}
