import { withUnit } from '../stock/words';
import type { LineAttribute, OrderComponent, OrderItem } from './model';
import { count, taka } from './rules';
import { hw } from './words';

// The owner, 2026-12-15 (APP-ORDER-CHIPS-DESIGN §2): "use chip for each variant selected by customer in seller app so that
// seller can easily see which variant to be delivered and add on separately and in detail". An item's chips in the web's
// order (item-chips.tsx): the design, the SKU, the quantity in its unit × the price of one without the add-ons, each
// option by its name, what the customer typed; the add-ons apart, each with its price; a combo's insides; what came back.

/** One item's chips, in the order they are drawn. */
export interface ItemChipsView {
  design: { label: string | null; value: string; photo: string | null } | null;
  sku: string | null;
  /** "1 পিস" / "1 কম্বো", and "× ৳500" (the price of one, add-ons apart), and a pack's "মোট 10 লিটার". */
  quantity: { amount: string; each: string | null };
  options: { name: string; value: string }[];
  typed: { name: string; value: string }[];
  /**
   * The add-ons' box (the owner, 2026-12-19, `AQ-01`): an add-on is on every piece, so the head sums what they come to
   * for the line, and each chip says how many: "গিফট র‍্যাপ × 2" "+৳100".
   */
  addOns: { sum: string; list: { name: string; price: string }[] } | null;
  /** OC-05: how many came back, or 0. */
  back: number;
}

/** An add-on's price on its chip: "+৳50", "−৳20", or "ফ্রি" when it adds nothing (it was still chosen). */
export function addOnPrice(change: string | undefined): string {
  const value = Number(change ?? 0);
  if (!Number.isFinite(value) || value === 0) return hw('ocFree');
  return value > 0 ? `+${taka(value)}` : `−${taka(-value)}`;
}

/** The design chip: its value alone when it already says "ডিজাইন 2", else "ডিজাইন সাদা". */
function designOf(
  attributes: readonly LineAttribute[],
  photo: string | null,
): ItemChipsView['design'] {
  const design = attributes.find((attribute) => attribute.design === true);
  if (!design) return null;
  return {
    label: design.value.startsWith(design.name) ? null : design.name,
    value: design.value,
    photo,
  };
}

function optionsOf(attributes: readonly LineAttribute[]): ItemChipsView['options'] {
  return attributes
    .filter((attribute) => attribute.variantDefining && attribute.design !== true)
    .map((attribute) => ({ name: attribute.name, value: attribute.value }));
}

/** A count as typed on the order: 2, 1.5, never 2.000. */
const amountOf = (value: string | number): string => String(Number(value));

/**
 * A line's add-ons with its count, as the order chips say them (the owner, 2026-12-19, ADDON-QUANTITY-DESIGN): an
 * add-on is on every piece, so "গিফট র‍্যাপ × 2 +৳100"; at one piece its price of one; a free one ফ্রি. For New order
 * and Edit order, whose quantity changes on the screen.
 */
export function addOnsLine(
  addOns: readonly { name: string; price: string }[] | undefined,
  quantity: number,
): string {
  return (addOns ?? [])
    .map((addOn) => {
      const name = quantity === 1 ? addOn.name : `${addOn.name} × ${amountOf(quantity)}`;
      return `${name} ${addOnPrice(String(Number(addOn.price) * quantity))}`;
    })
    .join(', ');
}

/** OC-01 to OC-06: an order line's chips. */
export function itemChipsOf(item: OrderItem): ItemChipsView {
  const combo = item.components.length > 0;
  const quantity = count(item.quantity);
  const addOns = item.modifiers.reduce((sum, each) => sum + Number(each.priceChange ?? 0), 0);
  // The unit price holds the add-ons (MNU-02); the chip shows one piece without them, so the line reads as a sum.
  const each = Number(item.unitPrice) - addOns;
  const pack =
    item.packAmount !== null && item.packAmount !== undefined && !combo
      ? ` · ${hw('ocPack', { amount: withUnit(amountOf(quantity * Number(item.packAmount)), item.stockUnit ?? 'piece') })}`
      : '';
  const unit = item.packAmount !== null && item.packAmount !== undefined ? 'piece' : item.stockUnit;
  return {
    design: designOf(item.attributes, item.thumbnail?.url ?? null),
    sku: item.sku ?? null,
    quantity: {
      amount: combo
        ? hw('ocCombo', { n: amountOf(quantity) })
        : withUnit(amountOf(quantity), unit ?? 'piece'),
      each: `× ${taka(each)}${pack}`,
    },
    options: optionsOf(item.attributes),
    typed: item.captured.map((one) => ({ name: one.name, value: one.value })),
    addOns:
      item.modifiers.length === 0
        ? null
        : {
            sum: addOnPrice(String(addOns * quantity)),
            list: item.modifiers.map((modifier) => ({
              name:
                quantity === 1
                  ? modifier.optionName
                  : `${modifier.optionName} × ${amountOf(quantity)}`,
              price: addOnPrice(String(Number(modifier.priceChange ?? 0) * quantity)),
            })),
          },
    back: count(item.returnedQuantity),
  };
}

/** OC-03: one item inside a combo: its design, SKU, the units for every combo (and in each, when more than one), options. */
export function componentChipsOf(part: OrderComponent, combos: number): ItemChipsView {
  const one = Number(part.quantity ?? 1);
  return {
    design: designOf(part.attributes ?? [], part.thumbnail?.url ?? null),
    sku: part.sku ?? null,
    quantity: {
      amount: withUnit(amountOf(one * combos), part.stockUnit ?? 'piece'),
      each: combos > 1 ? hw('ocPerCombo', { n: amountOf(one) }) : null,
    },
    options: optionsOf(part.attributes ?? []),
    typed: [],
    addOns: null,
    back: 0,
  };
}
