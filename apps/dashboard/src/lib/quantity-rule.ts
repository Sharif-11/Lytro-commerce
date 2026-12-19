import {
  QUANTITY_RULE_MAX,
  QUANTITY_RULE_MIN,
  QUANTITY_RULE_PERCENT_MAX,
  QUANTITY_RULE_PERCENT_MIN,
  QuantityRuleKind,
  type QuantityRule,
  type QuantityRuleInput,
} from '@lytronix/validators';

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
export function draftOf(rule: QuantityRule | null): RuleDraft {
  if (rule === null) return NO_RULE;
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
