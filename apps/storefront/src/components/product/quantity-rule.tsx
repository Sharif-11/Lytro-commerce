import {
  ruleMetText,
  ruleNudgeText,
  ruleTagText,
  ruleText,
  type OrderQuantityRule,
  type QuantityRule,
} from '@lytronix/validators';
import { money, type Words } from '@/lib/i18n/words';
import { Icon } from '../icon';

// QUANTITY-DISCOUNT-DESIGN QD-10, QD-40 (the sketch's `qd-pp*`, `qd-home-tag`): a product's rule as the shopper reads
// it, in the product's own unit (QD-26) -- under the price, as a card's tag, and as the summary's nudge and cut lines.

/** QD-10: the rule under the price, in words ("3 পিস বা বেশি নিলে ডেলিভারি চার্জ ফ্রি"). */
export function RuleLine({
  rule,
  unit,
  words,
}: {
  rule: QuantityRule;
  unit: string;
  words: Words;
}) {
  return (
    <div className="qd-pr">
      <Icon name="tag" />
      <span>{ruleText(rule, unit, words.language)}</span>
    </div>
  );
}

/** QD-40: the short tag under a card's price ("3 পিস নিলে ডেলিভারি ফ্রি"); it may wrap to two lines. */
export function RuleTag({ rule, unit, words }: { rule: QuantityRule; unit: string; words: Words }) {
  return (
    <span className="qd-ct">
      <Icon name="tag" />
      <span>{ruleTagText(rule, unit, words.language)}</span>
    </span>
  );
}

const shortBy = (rule: OrderQuantityRule): number =>
  Math.max(Math.ceil(rule.minQuantity - Number(rule.pieces)), 0);

/**
 * QD-10 (`qd-cart`, `qd-checkout`): where a cart line's product stands with its rule -- the nudge while short, what it
 * brought once met. One note a product, under the last of its lines (`last`), since its pieces are counted together.
 */
export function RuleNote({
  rules,
  productId,
  last,
  words,
}: {
  rules: readonly OrderQuantityRule[] | undefined;
  productId: string | undefined;
  last: boolean;
  words: Words;
}) {
  const rule = last ? rules?.find((each) => each.productId === productId) : undefined;
  if (rule === undefined || rule.removed) return null;
  return rule.met ? (
    <div className="qd-sfn ok">
      {ruleMetText(rule, rule.stockUnit, Number(rule.pieces), words.language)}
    </div>
  ) : (
    <div className="qd-sfn nudge">
      {ruleNudgeText(rule, rule.stockUnit, shortBy(rule), words.language)}
    </div>
  );
}

/** QD-10, QD-17 (`qd-cart`, `qd-checkout`): each product's cut as its own line of the sum, named. */
export function RuleCuts({
  rules,
  words,
}: {
  rules: readonly OrderQuantityRule[] | undefined;
  words: Words;
}) {
  return (rules ?? [])
    .filter((rule) => !rule.removed && Number(rule.cut) > 0)
    .map((rule) => (
      <div className="r qd-cut" key={rule.productId}>
        <span className="k">
          {words.t('qd_cut')} · {rule.productName}
        </span>
        <span>−{money(rule.cut)}</span>
      </div>
    ));
}

/**
 * QD-10 (`qd-pp`): the product page's own summary -- a nudge while short ("আর 2 পিস নিলে ডেলিভারি চার্জ ফ্রি"), and once
 * met the cut as its own line with the rule under it. Free delivery shows on the delivery line (`FreeDeliveryValue`).
 */
export function RuleRows({ rules, words }: { rules: readonly OrderQuantityRule[]; words: Words }) {
  return (
    <>
      {rules.map((rule) => {
        if (rule.removed) return null;
        if (!rule.met) {
          return (
            <div className="hint qd-nudge" key={rule.productId}>
              {ruleNudgeText(rule, rule.stockUnit, shortBy(rule), words.language)}
            </div>
          );
        }
        if (Number(rule.cut) <= 0) return null;
        return (
          <div key={rule.productId}>
            <div className="r qd-cut">
              <span className="k">{words.t('qd_cut')}</span>
              <span>−{money(rule.cut)}</span>
            </div>
            <div className="hint qd-ok">{ruleText(rule, rule.stockUnit, words.language)}</div>
          </div>
        );
      })}
    </>
  );
}

/** QD-7, OD-7: a free delivery line's value -- the charge struck, then ফ্রি. */
export function FreeDeliveryValue({ waived, words }: { waived: string | null; words: Words }) {
  return (
    <span className="qd-free">
      {waived !== null && Number(waived) > 0 ? <s>{money(waived)}</s> : null}
      <b>{words.t('qd_free')}</b>
    </span>
  );
}

/** The goods before every rule's cut, from the lines' totals after them (the summary's পণ্যের দাম). */
export function beforeCuts(
  itemTotal: number,
  rules: readonly OrderQuantityRule[] | undefined,
): number {
  return itemTotal + (rules ?? []).reduce((sum, rule) => sum + Number(rule.cut), 0);
}
