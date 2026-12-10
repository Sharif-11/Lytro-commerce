import { PURCHASE_REASON_MAX_LENGTH } from '@lytronix/validators/common';
import type { Tone } from '../hub/rules';
import { amount, unitsText } from '../stock/rules';
import type {
  Purchase,
  PurchaseItem,
  PurchaseLine,
  PurchaseStatus,
  PurchaseSummary,
  ReceivedItem,
} from './model';
import { uw, type PurchasingWordKey } from './words';
import { dayMonth } from '../billing/rules';

/** The purchases' chips (the web's PURCHASE_SEGMENTS): what is on order, the drafts, and every purchase. */
export const PURCHASE_SEGMENTS = ['open', 'drafts', 'all'] as const;
export type PurchaseSegment = (typeof PURCHASE_SEGMENTS)[number];

/** What each chip asks GET /purchase-orders for: খোলা is ordered and partly received (agreed in the 11.10 read). */
export const PURCHASE_STATUSES: Record<PurchaseSegment, string | null> = {
  open: 'ordered,partially_received',
  drafts: 'draft',
  all: null,
};

const STATUS: Record<PurchaseStatus, [Tone, PurchasingWordKey]> = {
  draft: ['x', 'draft'],
  ordered: ['s', 'ordered'],
  partially_received: ['p', 'partial'],
  received: ['d', 'received'],
  closed_short: ['x', 'closedShort'],
  cancelled: ['x', 'cancelled'],
};

/** A purchase's chip: its word and the sketch's `.st` tone. */
export function purchaseStatus(status: PurchaseStatus): { word: string; tone: Tone } {
  const [tone, key] = STATUS[status];
  return { word: uw(key), tone };
}

/** "PO-0007"; null for a draft (agreed in the 11.10 read). */
export const purchaseNumber = (number: number | null): string | null =>
  number === null ? null : `PO-${String(number).padStart(4, '0')}`;

/**
 * E-17's line under a purchase: its items, and what matters next: when it is due ("কবে আসবে 8 ডিসেম্বর"), what is
 * still to come ("বাকি 12টি"), or nothing more once it is done.
 */
export function purchaseLine(purchase: PurchaseSummary): string {
  const parts = [uw('itemsN', { count: purchase.items })];
  if (purchase.status === 'ordered' && purchase.expectedOn)
    parts.push(uw('expectedOn', { date: dayMonth(`${purchase.expectedOn}T06:00:00.000Z`) }));
  if (purchase.status === 'partially_received')
    parts.push(uw('outstandingN', { units: unitsText(purchase.outstanding) }));
  return parts.join(' · ');
}

/** One line of a purchase being written (E-18): a variant, how many, and its unit cost as typed (empty is unknown). */
export interface DraftItem {
  variantId: string;
  productId: string;
  name: string;
  quantity: number;
  cost: string;
}

/** A typed unit cost: a non-negative amount with at most two decimals, or null (unknown). */
export function costOf(typed: string): number | null {
  const clean = typed.trim();
  return /^\d+(\.\d{1,2})?$/.test(clean) ? Number(clean) : null;
}

/** What the purchase comes to at the costs known (the web's poTotal); null when no line has a cost. */
export function draftTotal(items: readonly DraftItem[]): number | null {
  const known = items.filter((item) => costOf(item.cost) !== null);
  if (known.length === 0) return null;
  return known.reduce((sum, item) => sum + item.quantity * (costOf(item.cost) ?? 0), 0);
}

/** The items as POST /purchase-orders takes them: each line at least one, its cost or null. */
export function draftLines(items: readonly DraftItem[]): PurchaseLine[] {
  return items
    .filter((item) => item.quantity > 0)
    .map((item) => ({
      variantId: item.variantId,
      quantity: item.quantity,
      unitCost: costOf(item.cost),
    }));
}

/** A purchase can be saved: a supplier picked or typed, and at least one item. */
export function draftReady(supplier: string, items: readonly DraftItem[]): boolean {
  return supplier.trim() !== '' && draftLines(items).length > 0;
}

/** A saved purchase's items as the form edits them. */
export function draftItemsOf(
  purchase: Purchase,
  nameOf: (item: PurchaseItem) => string,
): DraftItem[] {
  return purchase.items.map((item) => ({
    variantId: item.variantId,
    productId: item.productId,
    name: nameOf(item),
    quantity: amount(item.quantityOrdered),
    cost: item.unitCost == null ? '' : String(Number(item.unitCost)),
  }));
}

/** One item of a delivery as typed (E-19): how many came, and a batch's code and expiry, or the IMEIs. */
export interface Arrival {
  itemId: string;
  accepted: number;
  /** The polish (the web's receive sheet, PUR-04): units sent back, and why; they stay outstanding. */
  rejected: number;
  reason: string;
  code: string;
  expiresOn: string;
  serials: string;
}

/** A delivery starts with everything outstanding arriving (the web's sheet fills each item so). */
export function arrivalsOf(purchase: Purchase): Arrival[] {
  return purchase.items
    .filter((item) => amount(item.outstanding) > 0)
    .map((item) => ({
      itemId: item.id,
      accepted: amount(item.outstanding),
      rejected: 0,
      reason: '',
      code: '',
      expiresOn: '',
      serials: '',
    }));
}

/** The IMEIs typed for an item, one a line, each once. */
export function serialsOf(typed: string): string[] {
  return [
    ...new Set(
      typed
        .split(/\s+/)
        .map((each) => each.trim())
        .filter(Boolean),
    ),
  ];
}

/** How many stay outstanding after this delivery: what was outstanding, less what arrives now. */
export function leftAfter(purchase: Purchase, arrivals: readonly Arrival[]): number {
  return purchase.items.reduce((sum, item) => {
    const arrival = arrivals.find((each) => each.itemId === item.id);
    const outstanding = amount(item.outstanding);
    return sum + Math.max(0, outstanding - (arrival ? arrival.accepted : 0));
  }, 0);
}

/** How many go into stock with this delivery. */
export const takenNow = (arrivals: readonly Arrival[]): number =>
  arrivals.reduce((sum, arrival) => sum + Math.max(0, arrival.accepted), 0);

/** How many are sent back with this delivery. */
export const rejectedNow = (arrivals: readonly Arrival[]): number =>
  arrivals.reduce((sum, arrival) => sum + Math.max(0, arrival.rejected), 0);

/** An item's arrival is sent when anything was taken or sent back (the web's `sent`). */
const sent = (arrival: Arrival): boolean => arrival.accepted + arrival.rejected > 0;

/**
 * The rejected stepper moved: what was taken gives way, so taken and sent back together never pass what is
 * outstanding (the server's rule, PUR-04).
 */
export function withRejected(arrival: Arrival, outstanding: number, rejected: number): Arrival {
  const sentBack = Math.min(Math.max(0, rejected), outstanding);
  return {
    ...arrival,
    rejected: sentBack,
    accepted: Math.min(arrival.accepted, outstanding - sentBack),
  };
}

/** Units sent back need their reason (PUR-04), at most PURCHASE_REASON_MAX_LENGTH characters. */
export const reasonNeeded = (arrival: Arrival): boolean =>
  arrival.rejected > 0 && arrival.reason.trim() === '';

/**
 * A delivery can be recorded: something arrives or goes back, taken and sent back no more than is outstanding, a reason
 * for anything sent back, no expiry already past (the web's arrivalOk, PUR-04).
 */
export function arrivalsReady(
  purchase: Purchase,
  arrivals: readonly Arrival[],
  today: string,
): boolean {
  if (!arrivals.some(sent)) return false;
  return arrivals.every((arrival) => {
    const item = purchase.items.find((each) => each.id === arrival.itemId);
    if (!item) return false;
    if (arrival.accepted < 0 || arrival.rejected < 0) return false;
    if (arrival.accepted + arrival.rejected > amount(item.outstanding)) return false;
    if (reasonNeeded(arrival) || arrival.reason.trim().length > PURCHASE_REASON_MAX_LENGTH)
      return false;
    return arrival.expiresOn === '' || arrival.expiresOn >= today;
  });
}

/**
 * POST …/receipts' body: only the items arriving now, each with its cost as the purchase has it, a batch's code and
 * expiry on a product kept in batches, and the IMEIs typed on a serial-numbered one (the rest added later).
 */
export function receiveBody(
  purchase: Purchase,
  arrivals: readonly Arrival[],
): { items: ReceivedItem[] } {
  return {
    items: arrivals.filter(sent).map((arrival) => {
      const item = purchase.items.find((each) => each.id === arrival.itemId);
      const serials = item?.serialTracked
        ? serialsOf(arrival.serials).slice(0, arrival.accepted)
        : [];
      const batch =
        item?.batchTracked &&
        arrival.accepted > 0 &&
        (arrival.code.trim() !== '' || arrival.expiresOn !== '')
          ? {
              ...(arrival.code.trim() !== '' ? { batchCode: arrival.code.trim() } : {}),
              ...(arrival.expiresOn !== '' ? { expiresOn: arrival.expiresOn } : {}),
            }
          : null;
      return {
        itemId: arrival.itemId,
        accepted: arrival.accepted,
        ...(arrival.rejected > 0
          ? { rejected: arrival.rejected, rejectReason: arrival.reason.trim() }
          : {}),
        unitCost: item?.unitCost == null ? null : Number(item.unitCost),
        ...(batch ? { batch } : {}),
        ...(serials.length > 0 ? { serials } : {}),
      };
    }),
  };
}

/** Whether a purchase can take a delivery, and close short (something came, something is still to come). */
export const canReceive = (status: PurchaseStatus): boolean =>
  status === 'ordered' || status === 'partially_received';

export const canCloseShort = (purchase: Pick<Purchase, 'status'>): boolean =>
  purchase.status === 'partially_received';

/** How many days until a batch expires (YYYY-MM-DD), from today in Dhaka. */
export function daysUntil(day: string, today: string): number {
  return Math.round(
    (Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000,
  );
}
