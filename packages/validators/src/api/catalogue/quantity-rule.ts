import { z } from 'zod';
import { StockUnit } from '../../db/enums';

/**
 * QUANTITY-DISCOUNT-DESIGN QD-1 (the owner, 2026-12-10): one optional rule on a product, "buy x or more of it and get
 * ONE benefit" -- delivery free, ৳y off the product's line once, or z% off it. No tiers.
 */
export enum QuantityRuleKind {
  FreeDelivery = 'free_delivery',
  Taka = 'taka',
  Percent = 'percent',
}

/** QD-23, QD-26a: x is a whole number from 2 (a rule at 1 is just a lower price) to 999, in every unit. */
export const QUANTITY_RULE_MIN = 2;
export const QUANTITY_RULE_MAX = 999;
/** QD-24: a percent from 1 to 90, as offers (OF-18). */
export const QUANTITY_RULE_PERCENT_MIN = 1;
export const QUANTITY_RULE_PERCENT_MAX = 90;
/** QD-25: whole taka from 1; the product's price caps it further (quantityRuleTooLarge). */
export const QUANTITY_RULE_TAKA_MAX = 1_000_000;

const minQuantity = z.int().min(QUANTITY_RULE_MIN).max(QUANTITY_RULE_MAX);

/** The rule as a product holds it and every surface reads it; `amount` is null for free delivery. */
export const quantityRuleSchema = z.discriminatedUnion('kind', [
  z
    .object({
      minQuantity,
      kind: z.literal(QuantityRuleKind.FreeDelivery),
      amount: z.null().optional(),
    })
    .strict(),
  z
    .object({
      minQuantity,
      kind: z.literal(QuantityRuleKind.Taka),
      amount: z.int().min(1).max(QUANTITY_RULE_TAKA_MAX),
    })
    .strict(),
  z
    .object({
      minQuantity,
      kind: z.literal(QuantityRuleKind.Percent),
      amount: z.int().min(QUANTITY_RULE_PERCENT_MIN).max(QUANTITY_RULE_PERCENT_MAX),
    })
    .strict(),
]);
export type QuantityRuleInput = z.infer<typeof quantityRuleSchema>;

/** The rule as it is read back: `amount` always present, null for free delivery. */
export interface QuantityRule {
  minQuantity: number;
  kind: QuantityRuleKind;
  amount: number | null;
}

/** The read shape of an input rule. */
export function quantityRuleOf(input: QuantityRuleInput): QuantityRule {
  return {
    minQuantity: input.minQuantity,
    kind: input.kind,
    amount: input.kind === QuantityRuleKind.FreeDelivery ? null : input.amount,
  };
}

/**
 * QD-25: a ৳ cut larger than x pieces cost at the product's price can never be taken whole (the cut is capped at the
 * line), so the form refuses it, naming what x pieces cost.
 */
export function quantityRuleTooLarge(rule: QuantityRule | null, price: number): boolean {
  if (rule === null || rule.kind !== QuantityRuleKind.Taka || rule.amount === null) return false;
  return rule.amount > rule.minQuantity * price;
}

const RULE_KINDS: readonly string[] = Object.values(QuantityRuleKind);
const STOCK_UNITS: readonly string[] = Object.values(StockUnit);

function isRuleKind(value: string): value is QuantityRuleKind {
  return RULE_KINDS.includes(value);
}

function isStockUnit(value: string): value is StockUnit {
  return STOCK_UNITS.includes(value);
}

/** QD-35: the rule on a product read, or null when it has none. Stored as three columns (tenant.products). */
export function quantityRuleFromColumns(row: {
  qtyRuleMin: number | null;
  qtyRuleKind: string | null;
  qtyRuleAmount: number | null;
}): QuantityRule | null {
  if (row.qtyRuleMin === null || row.qtyRuleKind === null) return null;
  const kind = row.qtyRuleKind;
  if (!isRuleKind(kind)) return null;
  return { minQuantity: row.qtyRuleMin, kind, amount: row.qtyRuleAmount };
}

/** QD-7, QD-20: what made an order's delivery free -- a product's rule or a free delivery offer. */
export enum DeliveryFreeBy {
  Rule = 'rule',
  Offer = 'offer',
}

/**
 * QD-12, QD-14 (§7.1): the copy of one product's rule an order was priced with -- the rule as it stood, the pieces
 * counted, the cut it took (0 for free delivery, or when short or removed), and whether the seller removed it on this
 * order (QD-11). An edit re-applies the rule from this copy, never from the product today.
 */
export interface OrderQuantityRule {
  productId: string;
  productName: string;
  minQuantity: number;
  kind: QuantityRuleKind;
  amount: number | null;
  /** QD-26: the product's stock unit when the order was placed, for the rule's words. */
  stockUnit: string;
  /** The product's pieces on the order, all its designs and sizes together (QD-3). */
  pieces: string;
  /** The ৳ or % cut it took off the product's lines; "0.00" for free delivery and when not met or removed. */
  cut: string;
  /** Whether the pieces reached x when priced (QD-4). */
  met: boolean;
  /** QD-11: removed by the seller on this order. */
  removed: boolean;
}

/**
 * QD-26 (the owner, 2026-12-15: "x unit nile, not x nile"): the product's stock unit in the rule's words -- Bangla's
 * plain, "in each" (প্রতি পিসে) and "of" (পিসের) forms; English's plural and one.
 */
export const QUANTITY_RULE_UNIT_WORDS: Record<
  StockUnit,
  { bn: { plain: string; each: string; of: string }; en: { many: string; one: string } }
> = {
  [StockUnit.Piece]: {
    bn: { plain: 'পিস', each: 'পিসে', of: 'পিসের' },
    en: { many: 'pcs', one: 'piece' },
  },
  [StockUnit.Kg]: {
    bn: { plain: 'কেজি', each: 'কেজিতে', of: 'কেজির' },
    en: { many: 'kg', one: 'kg' },
  },
  [StockUnit.G]: {
    bn: { plain: 'গ্রাম', each: 'গ্রামে', of: 'গ্রামের' },
    en: { many: 'g', one: 'g' },
  },
  [StockUnit.Liter]: {
    bn: { plain: 'লিটার', each: 'লিটারে', of: 'লিটারের' },
    en: { many: 'L', one: 'litre' },
  },
  [StockUnit.Ml]: {
    bn: { plain: 'মিলি', each: 'মিলিতে', of: 'মিলির' },
    en: { many: 'ml', one: 'ml' },
  },
  [StockUnit.Dozen]: {
    bn: { plain: 'ডজন', each: 'ডজনে', of: 'ডজনের' },
    en: { many: 'dozen', one: 'dozen' },
  },
  [StockUnit.Pack]: {
    bn: { plain: 'প্যাক', each: 'প্যাকে', of: 'প্যাকের' },
    en: { many: 'packs', one: 'pack' },
  },
  [StockUnit.Box]: {
    bn: { plain: 'বক্স', each: 'বক্সে', of: 'বক্সের' },
    en: { many: 'boxes', one: 'box' },
  },
};

/** A stock unit's rule words; an unknown one reads as pieces. */
export function ruleUnitWords(unit: string): (typeof QUANTITY_RULE_UNIT_WORDS)[StockUnit] {
  return QUANTITY_RULE_UNIT_WORDS[isStockUnit(unit) ? unit : StockUnit.Piece];
}

const takaText = (amount: number): string => `৳${amount.toLocaleString('en-US')}`;

/**
 * QD-10: the rule in words, as the product page, the form and an order say it -- "3 পিস বা বেশি নিলে ডেলিভারি চার্জ ফ্রি",
 * "4 পিস বা বেশি নিলে ৳500 ছাড়", "5 পিস বা বেশি নিলে 8% ছাড়".
 */
export function ruleText(rule: QuantityRule, unit: string, lang: 'bn' | 'en'): string {
  const words = ruleUnitWords(unit);
  const x = rule.minQuantity;
  if (lang === 'en') {
    const lead = `Buy ${String(x)} ${words.en.many} or more:`;
    if (rule.kind === QuantityRuleKind.FreeDelivery) return `${lead} free delivery`;
    if (rule.kind === QuantityRuleKind.Taka) return `${lead} ${takaText(rule.amount ?? 0)} off`;
    return `${lead} ${String(rule.amount ?? 0)}% off`;
  }
  const lead = `${String(x)} ${words.bn.plain} বা বেশি নিলে`;
  if (rule.kind === QuantityRuleKind.FreeDelivery) return `${lead} ডেলিভারি চার্জ ফ্রি`;
  if (rule.kind === QuantityRuleKind.Taka) return `${lead} ${takaText(rule.amount ?? 0)} ছাড়`;
  return `${lead} ${String(rule.amount ?? 0)}% ছাড়`;
}

/**
 * QD-40: the short tag on a product's card -- "3 পিস নিলে ডেলিভারি ফ্রি", "4 পিস নিলে ৳500 ছাড়", "5 পিস নিলে 8% ছাড়".
 */
export function ruleTagText(rule: QuantityRule, unit: string, lang: 'bn' | 'en'): string {
  const words = ruleUnitWords(unit);
  const x = String(rule.minQuantity);
  if (lang === 'en') {
    const lead = `Buy ${x} ${words.en.many}:`;
    if (rule.kind === QuantityRuleKind.FreeDelivery) return `${lead} free delivery`;
    if (rule.kind === QuantityRuleKind.Taka) return `${lead} ${takaText(rule.amount ?? 0)} off`;
    return `${lead} ${String(rule.amount ?? 0)}% off`;
  }
  const lead = `${x} ${words.bn.plain} নিলে`;
  if (rule.kind === QuantityRuleKind.FreeDelivery) return `${lead} ডেলিভারি ফ্রি`;
  if (rule.kind === QuantityRuleKind.Taka) return `${lead} ${takaText(rule.amount ?? 0)} ছাড়`;
  return `${lead} ${String(rule.amount ?? 0)}% ছাড়`;
}

/** QD-10: the nudge while short -- "আর 2 পিস নিলে ডেলিভারি চার্জ ফ্রি". */
export function ruleNudgeText(
  rule: QuantityRule,
  unit: string,
  short: number,
  lang: 'bn' | 'en',
): string {
  const words = ruleUnitWords(unit);
  const n = String(short);
  if (lang === 'en') {
    const lead = `${n} more ${words.en.many}`;
    if (rule.kind === QuantityRuleKind.FreeDelivery) return `${lead} for free delivery`;
    if (rule.kind === QuantityRuleKind.Taka) return `${lead} for ${takaText(rule.amount ?? 0)} off`;
    return `${lead} for ${String(rule.amount ?? 0)}% off`;
  }
  const lead = `আর ${n} ${words.bn.plain} নিলে`;
  if (rule.kind === QuantityRuleKind.FreeDelivery) return `${lead} ডেলিভারি চার্জ ফ্রি`;
  if (rule.kind === QuantityRuleKind.Taka) return `${lead} ${takaText(rule.amount ?? 0)} ছাড়`;
  return `${lead} ${String(rule.amount ?? 0)}% ছাড়`;
}

/** An item's goods before its product's rule cut: what its line shows, with the cut on a line of its own (QD-12). */
export function goodsBeforeRule(item: { itemTotal: string; ruleDiscount?: string | null }): number {
  return Number(item.itemTotal) + Number(item.ruleDiscount ?? 0);
}

/** QD-10: a cart or checkout line's note once met -- "4 পিস নিয়েছেন: ৳500 ছাড় পেয়েছেন". */
export function ruleMetText(
  rule: QuantityRule,
  unit: string,
  pieces: number,
  lang: 'bn' | 'en',
): string {
  const words = ruleUnitWords(unit);
  const n = String(pieces);
  if (lang === 'en') {
    const lead = `${n} ${words.en.many} in the cart:`;
    if (rule.kind === QuantityRuleKind.FreeDelivery) return `${lead} free delivery`;
    if (rule.kind === QuantityRuleKind.Taka) return `${lead} ${takaText(rule.amount ?? 0)} off`;
    return `${lead} ${String(rule.amount ?? 0)}% off`;
  }
  const lead = `${n} ${words.bn.plain} নিয়েছেন:`;
  if (rule.kind === QuantityRuleKind.FreeDelivery) return `${lead} ডেলিভারি চার্জ ফ্রি`;
  if (rule.kind === QuantityRuleKind.Taka) {
    return `${lead} ${takaText(rule.amount ?? 0)} ছাড় পেয়েছেন`;
  }
  return `${lead} ${String(rule.amount ?? 0)}% ছাড় পেয়েছেন`;
}

// The product form's line as typed, shared by the web dashboard and the seller app (one definition).

/**
 * QUANTITY-DISCOUNT-DESIGN §2 (the owner, 2026-12-10): the product form's one line, `[ x ] পিস নিলে [ ▾ ]`, as typed --
 * the quantity box, the kind picked, and the ৳ or % box. An empty quantity box is no rule.
 */
export interface RuleDraft {
  min: string;
  kind: QuantityRuleKind | null;
  amount: string;
}

export const NO_RULE: RuleDraft = { min: '', kind: null, amount: '' };

/** A saved rule as the form shows it. */
export function draftOf(rule: QuantityRule | null | undefined): RuleDraft {
  // Absent from a server older than the rule: a product without one.
  if (rule === null || rule === undefined) return NO_RULE;
  return {
    min: String(rule.minQuantity),
    kind: rule.kind,
    amount: rule.amount === null ? '' : String(rule.amount),
  };
}

/** What a line says is wrong before asking the server (QD-23, QD-24, QD-25). */
export interface RuleProblems {
  min?: 'tooSmall' | 'tooLarge' | 'required';
  kind?: 'required';
  amount?: 'required' | 'percentRange' | 'aboveTotal';
  /** QD-25: what x pieces cost at the price, for the message. */
  total?: number;
}

const whole = (typed: string): number | null => (/^\d+$/.test(typed.trim()) ? Number(typed) : null);

/**
 * The line's problems, given the product's price: x from 2 to 999 (QD-23), a kind once x is typed, a % from 1 to 90
 * (QD-24), and a ৳ cut no more than x pieces cost (QD-25). An empty line has none.
 */
export function ruleProblems(draft: RuleDraft, price: number): RuleProblems {
  const min = draft.min.trim();
  if (min === '' && draft.kind === null) return {};
  const problems: RuleProblems = {};
  const x = whole(min);
  if (x === null) problems.min = 'required';
  else if (x < QUANTITY_RULE_MIN) problems.min = 'tooSmall';
  else if (x > QUANTITY_RULE_MAX) problems.min = 'tooLarge';
  if (draft.kind === null) problems.kind = 'required';
  if (draft.kind === QuantityRuleKind.Taka || draft.kind === QuantityRuleKind.Percent) {
    const amount = whole(draft.amount);
    if (amount === null || amount < 1) problems.amount = 'required';
    else if (
      draft.kind === QuantityRuleKind.Percent &&
      (amount < QUANTITY_RULE_PERCENT_MIN || amount > QUANTITY_RULE_PERCENT_MAX)
    ) {
      problems.amount = 'percentRange';
    } else if (
      draft.kind === QuantityRuleKind.Taka &&
      x !== null &&
      price > 0 &&
      amount > x * price
    ) {
      problems.amount = 'aboveTotal';
      problems.total = x * price;
    }
  }
  return problems;
}

/** The rule as the server takes it; null for an empty line (no rule), undefined while it is not complete. */
export function ruleBody(draft: RuleDraft): QuantityRuleInput | null | undefined {
  const x = whole(draft.min);
  if (draft.min.trim() === '' && draft.kind === null) return null;
  if (x === null || draft.kind === null) return undefined;
  if (draft.kind === QuantityRuleKind.FreeDelivery) {
    return { minQuantity: x, kind: QuantityRuleKind.FreeDelivery };
  }
  const amount = whole(draft.amount);
  if (amount === null) return undefined;
  return draft.kind === QuantityRuleKind.Taka
    ? { minQuantity: x, kind: QuantityRuleKind.Taka, amount }
    : { minQuantity: x, kind: QuantityRuleKind.Percent, amount };
}

/** QD-6, QD-25: the worked example under the line -- x pieces at the price, and what they come to after the cut. */
export function ruleExample(
  draft: RuleDraft,
  price: number,
): { before: number; after: number } | null {
  const x = whole(draft.min);
  const amount = whole(draft.amount);
  if (x === null || amount === null || price <= 0) return null;
  const before = x * price;
  if (draft.kind === QuantityRuleKind.Taka) return { before, after: Math.max(before - amount, 0) };
  if (draft.kind === QuantityRuleKind.Percent) {
    return { before, after: before - Math.floor((before * amount) / 100) };
  }
  return null;
}
