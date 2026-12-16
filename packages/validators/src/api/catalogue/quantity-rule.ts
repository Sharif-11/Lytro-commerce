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

/** QD-35: the rule as every read returns it (dashboard, app, storefront, the public API). */
export const quantityRuleReadSchema = z.object({
  minQuantity: z.int(),
  kind: z.enum(QuantityRuleKind),
  amount: z.int().nullable(),
});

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

/** QD-12, QD-35: an order's (or an estimate's) copy of a rule, as the routes return it. */
export const orderQuantityRuleSchema = z.object({
  productId: z.string(),
  productName: z.string(),
  minQuantity: z.int(),
  kind: z.enum(QuantityRuleKind),
  amount: z.int().nullable(),
  stockUnit: z.string(),
  pieces: z.string(),
  cut: z.string(),
  met: z.boolean(),
  removed: z.boolean(),
});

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
    const lead = `${x}+ ${words.en.many}:`;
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
