import { StyleSheet, View } from 'react-native';
import {
  DeliveryFreeBy,
  QuantityRuleKind,
  ruleTagText,
  type OrderQuantityRule,
} from '@lytronix/validators';
import { currentLanguage } from '../../i18n';
import { withUnit } from '../../stock/words';
import type { Order } from '../model';
import { count, taka, workingRules } from '../rules';
export { workingRules } from '../rules';
import { hw } from '../words';
import { Icon, T } from './kit';

// QUANTITY-DISCOUNT-DESIGN QD-12, QD-13 (the sketch's order screens): each item's rule as a green chip, and the হিসাব
// card -- the goods, each met rule's cut as its own line with the rule under it, the delivery struck and ফ্রি with who
// made it free, and what the customer pays. After a return took the pieces below x, the cut stays and says so (QD-15).

/** QD-12: the green chip under an item whose product's rule worked on this order. */
export function RuleChip(props: { rule: OrderQuantityRule }): React.JSX.Element {
  const free = props.rule.kind === QuantityRuleKind.FreeDelivery;
  return (
    <View style={styles.chip}>
      <Icon name={free ? 'truck' : 'spark'} size={14} color="#14521a" />
      <T size={12.5} weight={700} color="#14521a" line={1.35}>
        {ruleTagText(props.rule, props.rule.stockUnit, currentLanguage())}
      </T>
    </View>
  );
}

function Row(props: { label: string; value: React.ReactNode; strong?: boolean; green?: boolean }) {
  return (
    <View style={styles.row}>
      <T
        size={props.strong ? 16.5 : 14}
        weight={props.strong ? 700 : 400}
        color={props.strong ? undefined : '#3a4644'}
        style={{ flex: 1 }}
      >
        {props.label}
      </T>
      {typeof props.value === 'string' ? (
        <T
          size={props.strong ? 16.5 : 14}
          weight={props.strong || props.green ? 700 : 400}
          color={props.green ? '#14521a' : undefined}
        >
          {props.value}
        </T>
      ) : (
        props.value
      )}
    </View>
  );
}

const Why = (props: { text: string }) => (
  <T size={12.5} color="#3a4644" line={1.45} style={{ marginTop: -3, marginBottom: 4 }}>
    {props.text}
  </T>
);

/** QD-12, QD-13: the order's হিসাব card, drawn only when a rule worked on it or delivery was made free. */
export function RuleMoney(props: { order: Order }): React.JSX.Element | null {
  const { order } = props;
  const rules = workingRules(order);
  const waived = Number(order.deliveryWaived ?? 0);
  if (rules.length === 0 && waived <= 0) return null;
  const lang = currentLanguage();
  const cuts = rules.reduce((sum, rule) => sum + Number(rule.cut), 0);
  const zone = order.deliveryZone ? order.deliveryZone.name[lang] : hw('deliveryCharge');
  const freeRule = rules.find((rule) => rule.kind === QuantityRuleKind.FreeDelivery);
  const left = (productId: string) =>
    order.items
      .filter((item) => item.productId === productId)
      .reduce((sum, item) => sum + count(item.quantity) - count(item.returnedQuantity), 0);
  return (
    <View style={styles.card}>
      <T size={15} weight={700} style={{ marginBottom: 4 }}>
        {hw('qdMoney')}
      </T>
      <Row label={hw('goodsPrice')} value={taka(Number(order.subtotal) + cuts)} />
      {rules
        .filter((rule) => Number(rule.cut) > 0)
        .map((rule) => {
          const remaining = left(rule.productId);
          return (
            <View key={rule.productId}>
              <Row
                label={hw('qdCutRow', { name: rule.productName })}
                value={`−${taka(rule.cut)}`}
                green
              />
              <Why
                text={
                  remaining < rule.minQuantity
                    ? hw('qdReturned', {
                        left: withUnit(String(remaining), rule.stockUnit),
                        min: withUnit(String(rule.minQuantity), rule.stockUnit),
                      })
                    : ruleTagText(rule, rule.stockUnit, lang)
                }
              />
            </View>
          );
        })}
      <Row
        label={hw('qdDeliveryRow', { zone })}
        value={
          waived > 0 ? (
            <T size={14}>
              <T size={14} color="#6a7875" style={{ textDecorationLine: 'line-through' }}>
                {taka(waived)}
              </T>
              <T size={14} weight={700} color="#14521a">
                {` ${hw('qdFree')}`}
              </T>
            </T>
          ) : (
            taka(order.deliveryCharge)
          )
        }
      />
      {waived > 0 ? (
        <Why
          text={
            order.deliveryFreeBy === DeliveryFreeBy.Offer || !freeRule
              ? hw('qdOfferWhy', { amount: taka(waived) })
              : hw('qdFreeWhy', {
                  name: freeRule.productName,
                  rule: ruleTagText(freeRule, freeRule.stockUnit, lang),
                  amount: taka(waived),
                })
          }
        />
      ) : null}
      <View style={styles.line} />
      <Row label={hw('qdPays')} value={taka(order.grandTotal)} strong />
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 2,
    backgroundColor: '#e3f3e6',
    marginTop: 6,
  },
  card: {
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 14,
    borderRadius: 16,
    backgroundColor: '#fff',
    elevation: 2,
    shadowColor: '#10201f',
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 2 },
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingVertical: 5 },
  line: { height: 1, backgroundColor: '#dbe4e1', marginVertical: 6 },
});
