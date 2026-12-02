import { OrderStatus, StockUnit } from '@lytronix/validators/enums';
import { sampleOfVariant, type SampleSet } from '@lytronix/validators';
import type { PlacedOrder, TrackedOrder } from '../api/storefront-api';

// ONBOARDING-FLOW-DESIGN §7.2 (the owner, 2026-11-30, PNG 28): a sample ordered in the seller's preview goes through like
// a real order and ends on the normal order-placed screen, saying nothing about samples -- and nothing is saved, so the
// server can't find it again. The order the server answered is kept in the seller's own browser for an hour (an
// http-only cookie, read only while that browser is still the shop's preview), so the order-placed page and its
// tracking page open as a real order's do.

/** As many lines as the cookie holds; a larger order shows its first ones. */
const LINES_KEPT = 12;

export interface SampleOrderLine {
  variantId: string | null;
  productName: string;
  /** Its choice ("সাইজ: M"), as the order-placed and tracking pages show a real line's. */
  attributes: { name: string; value: string; variantDefining: boolean }[];
  thumbnail: string | null;
  quantity: string;
  unitPrice: string;
  itemTotal: string;
}

export interface SampleOrder {
  orderNumber: string;
  trackingId: string;
  createdAt: string;
  subtotal: string;
  deliveryCharge: string;
  grandTotal: string;
  codAmount: string;
  items: SampleOrderLine[];
}

/** Whether an order body holds the preview's samples and nothing else: such an order is never made. */
export function ordersOnlySamples(set: SampleSet, body: unknown): boolean {
  const items = (body as { items?: unknown } | null)?.items;
  if (!Array.isArray(items) || items.length === 0) return false;
  return items.every((item) => {
    const variantId = (item as { variantId?: unknown } | null)?.variantId;
    return typeof variantId === 'string' && sampleOfVariant(set, variantId) !== null;
  });
}

/** The order the server answered, as the cookie keeps it. */
export function sampleOrderOf(placed: PlacedOrder): SampleOrder {
  return {
    orderNumber: placed.orderNumber,
    trackingId: placed.trackingId,
    createdAt: placed.createdAt,
    subtotal: placed.subtotal,
    deliveryCharge: placed.deliveryCharge,
    grandTotal: placed.grandTotal,
    codAmount: placed.codAmount,
    items: placed.items.slice(0, LINES_KEPT).map((item) => ({
      variantId: item.variantId,
      productName: item.productName,
      attributes: item.attributes.map(({ name, value, variantDefining }) => ({
        name,
        value,
        variantDefining,
      })),
      thumbnail: item.thumbnail,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      itemTotal: item.itemTotal,
    })),
  };
}

export function encodeSampleOrder(order: SampleOrder): string {
  return Buffer.from(JSON.stringify(order)).toString('base64url');
}

const isText = (value: unknown): value is string => typeof value === 'string';

/** The cookie's order, or null for anything that isn't one. */
export function decodeSampleOrder(value: string | undefined): SampleOrder | null {
  if (value === undefined || value === '') return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null) return null;
  const order = parsed as Record<string, unknown>;
  const texts = [
    'orderNumber',
    'trackingId',
    'createdAt',
    'subtotal',
    'deliveryCharge',
    'grandTotal',
    'codAmount',
  ];
  if (!texts.every((name) => isText(order[name])) || !Array.isArray(order['items'])) return null;
  const items = (order['items'] as unknown[]).flatMap((item): SampleOrderLine[] => {
    if (typeof item !== 'object' || item === null) return [];
    const line = item as Record<string, unknown>;
    const fits =
      (line['variantId'] === null || isText(line['variantId'])) &&
      (line['thumbnail'] === null || isText(line['thumbnail'])) &&
      ['productName', 'quantity', 'unitPrice', 'itemTotal'].every((name) => isText(line[name]));
    if (!fits) return [];
    return [
      { ...(line as unknown as SampleOrderLine), attributes: attributesOf(line['attributes']) },
    ];
  });
  return { ...(order as unknown as SampleOrder), items };
}

/** A kept line's choices; anything else in their place reads as none (a cookie from before they were kept). */
function attributesOf(value: unknown): SampleOrderLine['attributes'] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((each: unknown) => {
    const attribute = each as Record<string, unknown> | null;
    if (attribute === null || typeof attribute !== 'object') return [];
    const { name, value: text, variantDefining } = attribute;
    return isText(name) && isText(text) && typeof variantDefining === 'boolean'
      ? [{ name, value: text, variantDefining }]
      : [];
  });
}

const lineOf = (line: SampleOrderLine) => ({
  variantId: line.variantId,
  productName: line.productName,
  attributes: line.attributes,
  thumbnail: line.thumbnail,
  quantity: line.quantity,
  stockUnit: StockUnit.Piece,
  unitPrice: line.unitPrice,
  itemTotal: line.itemTotal,
  modifiers: [],
});

/** The order as its tracking page reads a real one: placed, waiting for the shop's call. */
export function trackedOfSample(order: SampleOrder): TrackedOrder {
  return {
    orderNumber: order.orderNumber,
    trackingId: order.trackingId,
    status: OrderStatus.Pending,
    timeline: [{ step: 'placed', at: order.createdAt }],
    items: order.items.map((line) => ({ ...lineOf(line), captured: [], components: [] })),
    subtotal: order.subtotal,
    deliveryCharge: order.deliveryCharge,
    discount: '0.00',
    grandTotal: order.grandTotal,
    codAmount: order.codAmount,
    taxes: [],
    due: order.codAmount,
    payment: null,
    courier: null,
    courierMessage: null,
    courierReturning: false,
    shopPhone: null,
  };
}
