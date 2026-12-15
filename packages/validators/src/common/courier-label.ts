import { LIVE_PARCEL_STATES, type CourierKey, type ParcelState } from '../db/enums';
import { COURIER_NAMES } from './notification-kinds';

// The courier label (TENANT-DASHBOARD-DESIGN §7.47, laid out as Steadfast's own label; SELLER-APP-PLAN SA-12): the
// rules both the dashboard and the seller app print it by, so the web's sheet and the app's Bluetooth printer print the
// same label. What each fact is, its barcode, and when it was printed; each app draws the label itself.

/** A parcel as a label reads it. A courier key and a state are the server's words (the web's enums, the app's text). */
export interface LabelParcel {
  courierKey: CourierKey | `${CourierKey}`;
  state: ParcelState | `${ParcelState}`;
  consignmentId: string | null;
  /** The weight sent with the booking, kg; absent from an older answer. */
  weightKg?: string | null;
}

/** What a label reads of an order. */
export interface LabelOrder {
  orderNumber: string;
  courierName: string | null;
  trackingCode: string | null;
  parcel: LabelParcel | null;
  items: readonly { weightKg?: string | null; quantity: string }[];
}

/** The booking the label stands for: a parcel still live with its courier, holding the courier's consignment ID. */
function bookedParcel(order: LabelOrder): LabelParcel | null {
  const parcel = order.parcel;
  return parcel &&
    (LIVE_PARCEL_STATES as readonly string[]).includes(parcel.state) &&
    parcel.consignmentId
    ? parcel
    : null;
}

/** What the barcode and the QR hold: the courier's consignment ID once booked through Lytro, else the order number. */
export function labelCode(order: LabelOrder): string {
  return bookedParcel(order)?.consignmentId ?? order.orderNumber;
}

/** The ID row: the consignment ID, or the tracking code typed for a parcel sent by hand; null with neither. */
export function labelId(order: LabelOrder): string | null {
  return bookedParcel(order)?.consignmentId ?? order.trackingCode ?? null;
}

/** The Courier row: the order's courier, or its booked parcel's; null before either. */
export function labelCourier(order: LabelOrder): string | null {
  const parcel = bookedParcel(order);
  return (
    order.courierName ??
    (parcel
      ? ((COURIER_NAMES as Readonly<Record<string, string>>)[parcel.courierKey] ?? null)
      : null)
  );
}

/** The Weight row in kg: the weight sent with the booking, else the items' weights; null with none. */
export function labelWeightKg(order: LabelOrder): number | null {
  const sent = Number(bookedParcel(order)?.weightKg ?? 0);
  if (sent > 0) return Number(sent.toFixed(3));
  const summed = order.items.reduce(
    (sum, item) => sum + Number(item.weightKg ?? 0) * Number(item.quantity),
    0,
  );
  return summed > 0 ? Number(summed.toFixed(3)) : null;
}

// Dhaka keeps UTC+6 all year (no daylight saving since 2009).
const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;
const two = (n: number): string => String(n).padStart(2, '0');

/**
 * "18/11/26 05:18pm" in Dhaka, in either language: when a courier label was printed, as Steadfast's labels write it
 * (TENANT-DASHBOARD-DESIGN §7.47). Worked out by hand rather than with Intl, so a phone's JavaScript engine writes it
 * the same as the browser.
 */
export function formatPrintedAt(iso: string): string {
  const at = new Date(new Date(iso).getTime() + DHAKA_OFFSET_MS);
  const hours = at.getUTCHours();
  const twelve = hours % 12 === 0 ? 12 : hours % 12;
  const day = `${two(at.getUTCDate())}/${two(at.getUTCMonth() + 1)}/${two(at.getUTCFullYear() % 100)}`;
  return `${day} ${two(twelve)}:${two(at.getUTCMinutes())}${hours < 12 ? 'am' : 'pm'}`;
}

// Code 128 (ISO/IEC 15417), set B: symbols 0 to 105 as their 11 modules, 1 a bar and 0 a space, as the standard
// lists them (python-barcode 0.15.1's barcode/charsets/code128.py holds the same table); the stop is 13 modules.

const SYMBOLS: readonly string[] = [
  '11011001100',
  '11001101100',
  '11001100110',
  '10010011000',
  '10010001100',
  '10001001100',
  '10011001000',
  '10011000100',
  '10001100100',
  '11001001000',
  '11001000100',
  '11000100100',
  '10110011100',
  '10011011100',
  '10011001110',
  '10111001100',
  '10011101100',
  '10011100110',
  '11001110010',
  '11001011100',
  '11001001110',
  '11011100100',
  '11001110100',
  '11101101110',
  '11101001100',
  '11100101100',
  '11100100110',
  '11101100100',
  '11100110100',
  '11100110010',
  '11011011000',
  '11011000110',
  '11000110110',
  '10100011000',
  '10001011000',
  '10001000110',
  '10110001000',
  '10001101000',
  '10001100010',
  '11010001000',
  '11000101000',
  '11000100010',
  '10110111000',
  '10110001110',
  '10001101110',
  '10111011000',
  '10111000110',
  '10001110110',
  '11101110110',
  '11010001110',
  '11000101110',
  '11011101000',
  '11011100010',
  '11011101110',
  '11101011000',
  '11101000110',
  '11100010110',
  '11101101000',
  '11101100010',
  '11100011010',
  '11101111010',
  '11001000010',
  '11110001010',
  '10100110000',
  '10100001100',
  '10010110000',
  '10010000110',
  '10000101100',
  '10000100110',
  '10110010000',
  '10110000100',
  '10011010000',
  '10011000010',
  '10000110100',
  '10000110010',
  '11000010010',
  '11001010000',
  '11110111010',
  '11000010100',
  '10001111010',
  '10100111100',
  '10010111100',
  '10010011110',
  '10111100100',
  '10011110100',
  '10011110010',
  '11110100100',
  '11110010100',
  '11110010010',
  '11011011110',
  '11011110110',
  '11110110110',
  '10101111000',
  '10100011110',
  '10001011110',
  '10111101000',
  '10111100010',
  '11110101000',
  '11110100010',
  '10111011110',
  '10111101110',
  '11101011110',
  '11110101110',
  '11010000100',
  '11010010000',
  '11010011100',
];
const START_B = 104;
const STOP = '1100011101011';

/**
 * A text's Code 128 modules in set B (ASCII 32 to 126): the start, each character, the checksum, the stop. An order
 * number is digits and a hyphen; a character outside the set throws.
 */
export function code128(text: string): string {
  // Set B is ASCII alone, so reading UTF-16 units one by one is exact: anything wider is outside it.
  const values: number[] = [];
  for (let at = 0; at < text.length; at += 1) {
    const code = text.charCodeAt(at);
    if (code < 32 || code > 126)
      throw new Error(`code128: character ${String(at)} is outside set B`);
    values.push(code - 32);
  }
  const checksum = values.reduce((sum, value, index) => sum + value * (index + 1), START_B) % 103;
  return [START_B, ...values, checksum].map((value) => SYMBOLS[value] ?? '').join('') + STOP;
}

/** The bars of Code 128 modules, each bar's first module and its width in modules (a label draws them as boxes). */
export function barsOf(modules: string): { at: number; width: number }[] {
  const bars: { at: number; width: number }[] = [];
  for (let at = 0; at < modules.length; at += 1) {
    if (modules[at] !== '1') continue;
    const last = bars[bars.length - 1];
    if (last && last.at + last.width === at) last.width += 1;
    else bars.push({ at, width: 1 });
  }
  return bars;
}

/** One of the order's items as the 3 × 3 label and the roll name it (ORD-19, PD-9). */
export interface LabelItem {
  productName: string;
  quantity: string;
  sku?: string | null;
  attributes: readonly { value: string; variantDefining: boolean; design?: boolean }[];
  /** ATR-08: what the customer was asked, "name: value". */
  captured?: readonly { name: string; value: string }[];
  /** MNU-01, PF-08: the add-ons the customer ticked, each by its name. */
  modifiers?: readonly { optionName: string }[];
}

/**
 * An item on the label (ORD-19; PD-9, Part 40's `pd-print`): "name ×qty", and a design's line its variant and SKU,
 * "Irani burka (Stripe · 54 · IB-D2-54) ×1". The add-ons ticked come on every line, before the SKU (the owner
 * 2026-12-14, decision 9: "+ নিকাব"). The SKU is last, so a label can keep it from breaking across lines.
 */
export function labelItemParts(item: LabelItem): {
  name: string;
  details: string[];
  quantity: string;
} {
  const design = item.attributes.some((attribute) => attribute.design === true);
  const variant = [
    ...item.attributes.filter((each) => each.variantDefining).map((each) => each.value),
    ...(item.captured ?? []).map((each) => `${each.name}: ${each.value}`),
  ].join(' · ');
  const addOns = (item.modifiers ?? []).map((each) => `+ ${each.optionName}`);
  return {
    name: item.productName,
    details: design
      ? [variant, ...addOns, item.sku ?? null].filter((each): each is string => Boolean(each))
      : addOns,
    quantity: `×${String(Number(item.quantity))}`,
  };
}
