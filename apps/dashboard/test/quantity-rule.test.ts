import { describe, expect, it } from 'vitest';
import { QuantityRuleKind } from '@lytronix/validators';
import {
  draftOf,
  NO_RULE,
  ruleBody,
  ruleExample,
  ruleProblems,
  type RuleDraft,
} from '../src/lib/quantity-rule';

// QUANTITY-DISCOUNT-DESIGN §2, QD-23..QD-25: the product form's `[ x ] পিস নিলে [ ▾ ]` line as typed.

const draft = (patch: Partial<RuleDraft>): RuleDraft => ({ ...NO_RULE, ...patch });

describe('the rule line (qd-form-*)', () => {
  it('an empty line is no rule and has no problem', () => {
    expect(ruleBody(NO_RULE)).toBeNull();
    expect(ruleProblems(NO_RULE, 850)).toEqual({});
  });

  it('a complete line is its rule; an incomplete one is not sent yet', () => {
    expect(ruleBody(draft({ min: '3', kind: QuantityRuleKind.FreeDelivery }))).toEqual({
      minQuantity: 3,
      kind: QuantityRuleKind.FreeDelivery,
    });
    expect(ruleBody(draft({ min: '4', kind: QuantityRuleKind.Taka, amount: '500' }))).toEqual({
      minQuantity: 4,
      kind: QuantityRuleKind.Taka,
      amount: 500,
    });
    expect(ruleBody(draft({ min: '4', kind: QuantityRuleKind.Taka }))).toBeUndefined();
    expect(ruleBody(draft({ min: '4' }))).toBeUndefined();
  });

  it('QD-23, QD-24: x below 2 and a percent above 90 are refused (qd-form-errors)', () => {
    expect(
      ruleProblems(draft({ min: '1', kind: QuantityRuleKind.Percent, amount: '95' }), 850),
    ).toMatchObject({
      min: 'tooSmall',
      amount: 'percentRange',
    });
  });

  it('QD-25: a ৳ cut above what x pieces cost is refused, naming the cost (qd-form-errors-taka)', () => {
    expect(
      ruleProblems(draft({ min: '4', kind: QuantityRuleKind.Taka, amount: '6000' }), 850),
    ).toMatchObject({
      amount: 'aboveTotal',
      total: 3400,
    });
  });

  it('the worked example under the line: ৳3,400 becomes ৳2,900, 8% of ৳4,250 leaves ৳3,910', () => {
    expect(
      ruleExample(draft({ min: '4', kind: QuantityRuleKind.Taka, amount: '500' }), 850),
    ).toEqual({
      before: 3400,
      after: 2900,
    });
    expect(
      ruleExample(draft({ min: '5', kind: QuantityRuleKind.Percent, amount: '8' }), 850),
    ).toEqual({
      before: 4250,
      after: 3910,
    });
  });

  it('a saved rule reads back as the line', () => {
    expect(draftOf({ minQuantity: 2, kind: QuantityRuleKind.Taka, amount: 100 })).toEqual({
      min: '2',
      kind: QuantityRuleKind.Taka,
      amount: '100',
    });
    expect(draftOf(null)).toEqual(NO_RULE);
  });
});
