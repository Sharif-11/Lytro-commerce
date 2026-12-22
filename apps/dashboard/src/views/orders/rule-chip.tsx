import { useTranslation } from 'react-i18next';
import { QuantityRuleKind, ruleTagText, type OrderQuantityRule } from '@lytronix/validators';
import { Icon } from '@/components/icon';

// QUANTITY-DISCOUNT-DESIGN QD-11, QD-12 (the sketch's `qd-order` and `qd-order-new`): an item's product's rule beside
// it, as a green chip; on New order with সরান, or, removed on this order, a grey chip with ফিরিয়ে দিন.

const CHIP =
  'inline-flex max-w-full items-center gap-1 rounded-full px-[9px] py-0.5 align-[1px] text-[12.5px] font-semibold';

/** The rule that worked on this item's product, if one did. */
export function RuleChip({ rule }: { rule: OrderQuantityRule }): React.JSX.Element {
  const { i18n } = useTranslation('orders');
  return (
    <span className={`${CHIP} bg-success-soft text-success`}>
      <Icon
        name={rule.kind === QuantityRuleKind.FreeDelivery ? 'truck' : 'percent'}
        className="size-[13px] flex-none"
      />
      {ruleTagText(rule, rule.stockUnit, i18n.language === 'en' ? 'en' : 'bn')}
    </span>
  );
}

/** QD-11: the chip with its remove control for this order only; removed, it says so and can be put back. */
export function RuleSwitch({
  rule,
  onRemoved,
}: {
  rule: OrderQuantityRule;
  onRemoved: (removed: boolean) => void;
}): React.JSX.Element {
  const { t } = useTranslation('orders');
  return (
    <span className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
      {rule.removed ? (
        <span className={`${CHIP} bg-neutral-100 text-neutral-700`}>{t('qdRemoved')}</span>
      ) : (
        <RuleChip rule={rule} />
      )}
      <button
        type="button"
        className="inline-flex items-center gap-1 text-[13px]"
        aria-label={`${rule.removed ? t('qdPutBack') : t('qdRemove')}: ${rule.productName}`}
        onClick={() => {
          onRemoved(!rule.removed);
        }}
      >
        {rule.removed ? <Icon name="undo" className="size-3.5 flex-none" /> : null}
        {rule.removed ? t('qdPutBack') : t('qdRemove')}
      </button>
    </span>
  );
}
