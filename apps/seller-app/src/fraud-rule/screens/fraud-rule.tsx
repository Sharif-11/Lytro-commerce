import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { holds } from '../../couriers/rules';
import { SmallButton } from '../../couriers/ui';
import { failureOf, useHub, useLoad, type Failure, type RootParams } from '../../hub/hub-context';
import { ErrorNote, LoadFailed } from '../../hub/ui/failure';
import { Field } from '../../hub/ui/field';
import { Btn, Note, SkeletonRows, T } from '../../hub/ui/kit';
import { Group, Lead, Page, SetRow, SwitchRow, Tag } from '../../settings/kit';
import { color } from '../../ui/theme';
import { FraudRuleApi } from '../fraud-rule-api';
import {
  amountText,
  changesRule,
  costText,
  minProblem,
  ruleBody,
  ruleChanged,
  steadfastConnected,
  type FraudRule,
} from '../rules';
import { frw } from '../words';

type Nav = NavigationProp<RootParams>;

/**
 * F-16, Settings › Fake order check (the web's settings/fraud-checks, FraudRuleView; FRD-05, D7-50): the check runs on
 * tap from the order by default; here every new COD order can be checked by itself, from a smallest amount if one is
 * set. Then where the figures come from (Steadfast with the shop's own keys, the shop's past orders) and what a check
 * costs. Staff who may read but not change it see the rule without the switch or Save.
 */
export function FraudChecksScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const api = useMemo(() => new FraudRuleApi(hub.client), [hub.client]);
  const rule = useLoad(() => api.rule(), [api]);
  const seesCouriers = holds(hub.viewer, 'couriers:manage', 'orders:manage');
  const couriers = useLoad(
    () => (seesCouriers ? api.connections() : Promise.resolve(null)),
    [api, seesCouriers],
  );
  const readsBalance = holds(hub.viewer, 'balance:read');
  const rates = useLoad(
    () => (readsBalance ? api.rates() : Promise.resolve(null)),
    [api, readsBalance],
  );
  const [saved, setSaved] = useState<FraudRule | null>(null);
  const [on, setOn] = useState(false);
  const [min, setMin] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);

  useEffect(() => {
    if (!rule.data) return;
    setSaved(rule.data);
    setOn(rule.data.codOrders);
    setMin(amountText(rule.data.minAmount));
  }, [rule.data]);

  return (
    <FraudRuleBody
      rule={saved}
      loadFailure={rule.error && !rule.data ? failureOf(rule.error) : null}
      readOnly={!changesRule(hub.viewer)}
      on={on}
      min={min}
      problem={problem}
      failure={failure}
      busy={busy}
      steadfast={steadfastConnected(couriers.data ?? null)}
      canConnect={holds(hub.viewer, 'couriers:manage')}
      cost={costText(rates.data ?? null)}
      onRetry={rule.reload}
      onToggle={(next) => {
        setOn(next);
        setProblem(null);
      }}
      onMin={(text) => {
        setMin(text);
        setProblem(null);
      }}
      onConnect={() => {
        navigation.navigate('Couriers');
      }}
      onSave={() => {
        const wrong = minProblem(min);
        if (wrong) {
          setProblem(wrong);
          return;
        }
        setBusy(true);
        setFailure(null);
        api
          .save(ruleBody(on, min))
          .then((answer) => {
            setSaved(answer);
            setOn(answer.codOrders);
            setMin(amountText(answer.minAmount));
            hub.toast(frw('p37FrRuleSaved'));
          })
          .catch((error: unknown) => {
            const found = failureOf(error);
            const fields = found.details.fields;
            const field = Array.isArray(fields)
              ? (fields as { field?: unknown; message?: unknown }[]).find(
                  (each) => each.field === 'minAmount',
                )
              : undefined;
            if (field && typeof field.message === 'string') setProblem(field.message);
            else setFailure(found);
          })
          .finally(() => {
            setBusy(false);
          });
      }}
    />
  );
}

/** F-16 as drawn, from what the screen holds (the preview build draws it with the sketch's values). */
export function FraudRuleBody(props: {
  rule: FraudRule | null;
  loadFailure: Failure | null;
  readOnly: boolean;
  on: boolean;
  min: string;
  problem: string | null;
  failure: Failure | null;
  busy: boolean;
  /** Steadfast connected; undefined while unknown (not read, or not allowed). */
  steadfast: boolean | undefined;
  canConnect: boolean;
  cost: string | null;
  onRetry: () => void;
  onToggle: (on: boolean) => void;
  onMin: (text: string) => void;
  onConnect: () => void;
  onSave: () => void;
  /** The preview's amount field drawn focused. */
  focusLook?: boolean;
}): React.JSX.Element {
  const dirty =
    props.rule !== null && !props.readOnly && ruleChanged(props.rule, props.on, props.min);
  return (
    <Page
      title={frw('title')}
      {...(dirty
        ? {
            foot: (
              <Btn
                label={frw('save')}
                busy={props.busy}
                onPress={props.onSave}
                style={{ flex: 1 }}
              />
            ),
          }
        : {})}
    >
      <Lead bottom={10} line={1.5}>
        {frw('p37FrRuleLead')}
      </Lead>
      {props.readOnly ? <Note kind="calm">{frw('p37FrRuleRo')}</Note> : null}
      {props.failure ? <ErrorNote failure={props.failure} /> : null}
      {props.loadFailure ? (
        <LoadFailed title={frw('loadFailed')} failure={props.loadFailure} onRetry={props.onRetry} />
      ) : props.rule === null ? (
        <SkeletonRows rows={2} />
      ) : (
        <>
          {props.readOnly ? (
            <View style={styles.roRow}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <T size={15} weight={500} line={1.35}>
                  {frw('p37FrRuleOn')}
                </T>
                <T size={13} color={color.onSurfaceVariant} line={1.4}>
                  {frw('p37FrRuleOnD')}
                </T>
              </View>
              <Tag
                label={props.on ? frw('p37On') : frw('p37Off')}
                {...(props.on ? {} : { bg: '#ececec', fg: '#3d3d3d' })}
              />
            </View>
          ) : (
            <SwitchRow
              title={frw('p37FrRuleOn')}
              sub={frw('p37FrRuleOnD')}
              on={props.on}
              onChange={props.onToggle}
            />
          )}
          {props.on ? (
            <Field
              label={frw('p37FrRuleMin')}
              value={props.min}
              prefix="৳"
              keyboard="decimal-pad"
              placeholder={frw('p37EveryOrder')}
              help={frw('p37FrRuleMinD')}
              readOnly={props.readOnly}
              labelBg={color.surface}
              onChange={props.onMin}
              style={{ marginTop: 8 }}
              {...(props.problem ? { error: props.problem } : {})}
              {...(props.focusLook ? { focusLook: true } : {})}
            />
          ) : (
            <Lead size={13}>{frw('p37FrRuleOffD')}</Lead>
          )}
        </>
      )}
      <Group title={frw('p37FrSources')} />
      <SetRow
        icon="truck"
        title={frw('p37FrSrcSf')}
        sub={props.steadfast === false ? frw('p37FrSrcSfNo') : frw('p37FrSrcSfD')}
        right={
          props.steadfast === true ? (
            <Tag label={frw('p37Connected')} />
          ) : props.steadfast === false && props.canConnect ? (
            <SmallButton tone="outline" label={frw('p37Connect')} onPress={props.onConnect} />
          ) : (
            <View />
          )
        }
      />
      <SetRow icon="store" title={frw('p37FrSrcOwn')} sub={frw('p37FrSrcOwnD')} bare />
      {props.cost !== null ? (
        <View style={styles.cost}>
          <T size={12.5} color={color.onSurfaceVariant} line={1.45}>
            {props.cost}
          </T>
        </View>
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  roRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 9,
    paddingHorizontal: 20,
    minHeight: 56,
  },
  cost: { paddingVertical: 8, paddingHorizontal: 20 },
});
