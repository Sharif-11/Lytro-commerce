import { Fragment, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import {
  NO_RULE,
  QuantityRuleKind,
  ruleExample,
  ruleProblems,
  ruleText,
  ruleUnitWords,
  type RuleDraft,
} from '@lytronix/validators';
import { Btn, Icon, Sheet, T } from '../../hub/ui/kit';
import { currentLanguage } from '../../i18n';
import { color, font } from '../../ui/theme';
import { cw } from '../words';
export { ruleRowText } from '../rules';

// QUANTITY-DISCOUNT-DESIGN QD-02..QD-06, QD-16 (the owner, 2026-12-10 and 15): the product's one rule as the owner wrote
// it -- `[ x ] পিস নিলে [ ▾ ]`, the product's own unit after the box, the ৳ or % box beside the picker, the picker's three
// choices as a dropdown under the line, the worked example (or the refusal) under it, নিয়ম সরান once set, and ঠিক আছে.

const taka = (amount: number): string => `৳${amount.toLocaleString('en-US')}`;

export function QuantityRuleSheet(props: {
  open: boolean;
  draft: RuleDraft;
  price: number;
  stockUnit: string;
  onClose: () => void;
  onDone: (draft: RuleDraft) => void;
  /** The preview build draws the picker open (QD-02) and a line being typed over no rule (QD-02, QD-06). */
  openPicker?: boolean;
  typed?: RuleDraft;
}): React.JSX.Element {
  const [draft, setDraft] = useState<RuleDraft>(NO_RULE);
  const [picking, setPicking] = useState(false);
  const [wasOpen, setWasOpen] = useState(false);
  if (props.open !== wasOpen) {
    setWasOpen(props.open);
    if (props.open) {
      setDraft(props.typed ?? props.draft);
      setPicking(props.openPicker === true);
    }
  }
  const lang = currentLanguage();
  const unit = ruleUnitWords(props.stockUnit);
  const plain = lang === 'en' ? unit.en.many : unit.bn.plain;
  const problems = ruleProblems(draft, props.price);
  const kinds = [
    { kind: QuantityRuleKind.FreeDelivery, title: cw('qdFree'), sub: cw('qdFreeSub') },
    { kind: QuantityRuleKind.Taka, title: cw('qdTaka'), sub: cw('qdTakaSub') },
    { kind: QuantityRuleKind.Percent, title: cw('qdPct'), sub: cw('qdPctSub') },
  ];
  const chosen = kinds.find((each) => each.kind === draft.kind);
  const wasSet = props.draft.kind !== null;
  const errors = [
    problems.min === 'tooSmall' ? cw('qdErrMin', { unit: plain }) : null,
    problems.min === 'tooLarge' ? cw('qdErrMax', { unit: plain }) : null,
    problems.amount === 'percentRange' ? cw('qdErrPct') : null,
    problems.amount === 'aboveTotal'
      ? cw('qdErrTotal', {
          x: draft.min,
          unit: lang === 'en' ? unit.en.many : unit.bn.of,
          total: taka(problems.total ?? 0),
        })
      : null,
  ].filter((each): each is string => each !== null);
  const help = (() => {
    const x = Number(draft.min);
    if (draft.kind === null || !Number.isInteger(x) || x < 1) {
      return cw('qdHelpEmpty', { unit: plain });
    }
    const amount = draft.kind === QuantityRuleKind.FreeDelivery ? null : Number(draft.amount);
    const rule = ruleText({ minQuantity: x, kind: draft.kind, amount }, props.stockUnit, lang);
    if (draft.kind === QuantityRuleKind.FreeDelivery) return cw('qdHelpFree', { rule });
    const example = ruleExample(draft, props.price);
    const values = {
      rule,
      x: draft.min,
      unit: plain,
      each: lang === 'en' ? unit.en.one : unit.bn.each,
      before: example ? taka(example.before) : '',
      after: example ? taka(example.after) : '',
    };
    return draft.kind === QuantityRuleKind.Taka
      ? cw('qdHelpTaka', values)
      : cw('qdHelpPct', values);
  })();
  const once = lang === 'en' ? 'once' : 'একবার';
  const set = (patch: Partial<RuleDraft>) => {
    setDraft((current) => ({ ...current, ...patch }));
  };
  const box = (bad: boolean | undefined, width: number) => [
    styles.box,
    { width },
    bad ? styles.bad : null,
  ];
  return (
    <Sheet open={props.open} onClose={props.onClose} title={cw('qdRow')} sub={cw('qdSub')}>
      <View style={styles.line}>
        <View style={box(problems.min !== undefined && problems.min !== 'required', 48)}>
          <TextInput
            value={draft.min}
            onChangeText={(text) => {
              set({ min: text.replace(/\D/g, '').slice(0, 3) });
            }}
            keyboardType="number-pad"
            placeholder="—"
            placeholderTextColor={color.onSurfaceVariant}
            style={styles.boxText}
            accessibilityLabel={cw('qdRow')}
          />
        </View>
        <T size={16} weight={600}>
          {cw('qdTake', { unit: plain })}
        </T>
        {draft.kind === QuantityRuleKind.Taka || draft.kind === QuantityRuleKind.Percent ? (
          <View
            style={box(
              problems.amount === 'percentRange' || problems.amount === 'aboveTotal',
              draft.kind === QuantityRuleKind.Taka ? 74 : 52,
            )}
          >
            {draft.kind === QuantityRuleKind.Taka ? (
              <T size={17} weight={600} color={color.onSurfaceVariant}>
                ৳
              </T>
            ) : null}
            <TextInput
              value={draft.amount}
              onChangeText={(text) => {
                set({ amount: text.replace(/\D/g, '').slice(0, 7) });
              }}
              keyboardType="number-pad"
              placeholder="0"
              placeholderTextColor={color.onSurfaceVariant}
              style={[styles.boxText, { flex: 1 }]}
              accessibilityLabel={chosen?.title}
            />
          </View>
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setPicking((was) => !was);
          }}
          style={[styles.pick, picking ? styles.pickOpen : null]}
        >
          <T
            size={15.5}
            weight={chosen ? 600 : 400}
            color={chosen ? color.onSurface : color.onSurfaceVariant}
            lines={1}
            style={{ flex: 1 }}
          >
            {chosen ? chosen.title : cw('qdSelect')}
          </T>
          <Icon name="expand" size={20} color={color.onSurfaceVariant} />
        </Pressable>
      </View>
      {picking ? (
        <View style={styles.menu}>
          {kinds.map((each) => (
            <Pressable
              key={each.kind}
              accessibilityRole="button"
              onPress={() => {
                setPicking(false);
                set({
                  kind: each.kind,
                  amount: each.kind === QuantityRuleKind.FreeDelivery ? '' : draft.amount,
                });
              }}
              style={[styles.option, each.kind === draft.kind ? styles.optionOn : null]}
            >
              <T size={15} weight={600}>
                {each.title}
              </T>
              <T size={13} color={color.onSurfaceVariant} line={1.33}>
                {each.sub}
              </T>
            </Pressable>
          ))}
        </View>
      ) : null}
      {picking ? (
        <View style={{ height: 12 }} />
      ) : (
        <View style={styles.under}>
          {errors.length > 0 ? (
            errors.map((error) => (
              <T key={error} size={13.5} weight={500} color={color.error} line={1.5}>
                {error}
              </T>
            ))
          ) : (
            <T size={13.5} color={color.onSurfaceVariant} line={1.5}>
              {/* QD-5: "একবার" stands out, as the sketch draws it: the cut is once, not for each piece. */}
              {help.split(once).map((part, index) => (
                <Fragment key={part}>
                  {index > 0 ? (
                    <T size={13.5} weight={700} color={color.onSurfaceVariant} line={1.5}>
                      {once}
                    </T>
                  ) : null}
                  {part}
                </Fragment>
              ))}
            </T>
          )}
        </View>
      )}
      {wasSet ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            props.onDone(NO_RULE);
          }}
          style={{ paddingHorizontal: 20, paddingBottom: 9 }}
        >
          <T size={15} weight={600} color={color.error}>
            {cw('qdRemove')}
          </T>
        </Pressable>
      ) : null}
      <View style={{ paddingHorizontal: 16 }}>
        <Btn
          label={cw('ok')}
          onPress={() => {
            if (errors.length > 0 || problems.kind || problems.min || problems.amount) return;
            props.onDone(draft);
          }}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    marginTop: -1,
  },
  box: {
    height: 52,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#6a7875',
    backgroundColor: '#fff',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 6,
  },
  bad: { borderWidth: 2, borderColor: '#ba1a1a' },
  boxText: {
    fontFamily: font.semibold,
    fontSize: 17,
    color: color.onSurface,
    textAlign: 'center',
    padding: 0,
    minWidth: 20,
  },
  pick: {
    flex: 1,
    minWidth: 0,
    height: 52,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#6a7875',
    backgroundColor: '#fff',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 12,
    paddingRight: 8,
  },
  pickOpen: { borderWidth: 2, borderColor: '#006b63' },
  menu: {
    marginTop: 6,
    marginHorizontal: 16,
    borderRadius: 14,
    backgroundColor: '#fff',
    paddingVertical: 6,
    elevation: 6,
    shadowColor: '#10201f',
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
  },
  option: { paddingHorizontal: 14, paddingVertical: 10, gap: 2 },
  optionOn: { backgroundColor: '#e6f4ea' },
  under: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12 },
});
