import { QuantityRuleKind, type OrderQuantityRule, type QuantityRule } from '@lytronix/validators';
import { fromPaisa } from '../../balance/services/money';

/** One priced line as the rules read it: its product, its pieces and what it comes to after its own discount. */
export interface RuleLine {
  productId: string | null;
  productName: string;
  /** QD-26: the product's stock unit, kept on the order's copy for the rule's words. */
  stockUnit: string;
  quantity: string;
  /** The line's total after its own discount, in paisa. */
  total: bigint;
  /** The rule that prices it: the order's kept copy on an edit (QD-14), else the product's today; null for none. */
  rule: QuantityRule | null;
}

export interface RulesOutcome {
  /** Each line's share of its product's cut, in paisa, in the lines' order. */
  cuts: bigint[];
  /** One copy per product that has a rule (QD-12). */
  rules: OrderQuantityRule[];
  /** QD-7: a met free delivery rule, not removed on this order. */
  freeDelivery: boolean;
}

/** Thousandths, so 2.5 কেজি and 3 পিস add up exactly (quantities have three decimals, UOM-03). */
const thousandths = (quantity: string): bigint => BigInt(Math.round(Number(quantity) * 1000));

/** A whole-taka amount in paisa, never more than `cap`. */
const wholeTakaAtMost = (paisa: bigint, cap: bigint): bigint => {
  const whole = (paisa / 100n) * 100n;
  return whole < cap ? whole : cap;
};

/**
 * QUANTITY-DISCOUNT-DESIGN QD-3..QD-13: each product's rule applied to its own lines. The pieces of a product, all its
 * designs and sizes, are added up (QD-3); at x or more (QD-4) and not removed on this order (QD-11):
 * - ৳y off once (QD-5), capped at the product's lines and never below ৳0 (QD-25);
 * - z% off the product's lines together, rounded down to whole taka (QD-6, QD-13);
 * - free delivery marks the order (QD-7).
 * A cut is shared across the product's lines in proportion to their totals, the last line taking the remainder, so each
 * line's total stays right for tax, returns and exports (QD-13).
 */
export function applyQuantityRules(
  lines: readonly RuleLine[],
  removed: ReadonlySet<string>,
): RulesOutcome {
  const cuts = lines.map(() => 0n);
  const rules: OrderQuantityRule[] = [];
  let freeDelivery = false;
  const byProduct = new Map<string, number[]>();
  lines.forEach((line, index) => {
    if (line.productId === null || line.rule === null) return;
    const held = byProduct.get(line.productId) ?? [];
    held.push(index);
    byProduct.set(line.productId, held);
  });
  for (const [productId, indexes] of byProduct) {
    const first = lines[indexes[0] ?? 0];
    const rule = first?.rule;
    if (!first || !rule) continue;
    const pieces = indexes.reduce(
      (sum, index) => sum + thousandths(lines[index]?.quantity ?? '0'),
      0n,
    );
    const met = pieces >= BigInt(rule.minQuantity) * 1000n;
    const isRemoved = removed.has(productId);
    const total = indexes.reduce((sum, index) => sum + (lines[index]?.total ?? 0n), 0n);
    let cut = 0n;
    if (met && !isRemoved) {
      if (rule.kind === QuantityRuleKind.FreeDelivery) freeDelivery = true;
      else if (rule.kind === QuantityRuleKind.Taka) {
        cut = wholeTakaAtMost(BigInt(rule.amount ?? 0) * 100n, total);
      } else {
        cut = wholeTakaAtMost((total * BigInt(rule.amount ?? 0)) / 100n, total);
      }
    }
    let left = cut;
    indexes.forEach((index, at) => {
      const lineTotal = lines[index]?.total ?? 0n;
      const share = at === indexes.length - 1 || total === 0n ? left : (cut * lineTotal) / total;
      const taken = share < lineTotal ? share : lineTotal;
      cuts[index] = taken;
      left -= taken;
    });
    rules.push({
      productId,
      productName: first.productName,
      minQuantity: rule.minQuantity,
      kind: rule.kind,
      amount: rule.amount,
      stockUnit: first.stockUnit,
      pieces: (Number(pieces) / 1000).toFixed(3),
      cut: fromPaisa(cut),
      met,
      removed: isRemoved,
    });
  }
  return { cuts, rules, freeDelivery };
}
