import { View } from 'react-native';
import { NO_RULE, QuantityRuleKind, type RuleDraft } from '@lytronix/validators';
import { color } from '../ui/theme';
import { FULL_VIEW, SHORT_VIEW } from './preview-values';
import { NEW_PRODUCT } from './rules';
import { FormBody, type FormView } from './screens/product-form';
import { QuantityRuleSheet, ruleRowText } from './screens/rule-sheet';

// QUANTITY-DISCOUNT-DESIGN QD-01..QD-07, QD-16 (LYTRO_PREVIEW builds only): the form's rule row and its sheet with the
// sketch's own values (হিজাব সেট – জর্জেট at ৳850; the strawberry cake at ৳900 a kg).

const nothing = (): void => undefined;
const HIJAB = 'হিজাব সেট – জর্জেট';

export type QdFormId =
  'QD-01' | 'QD-02' | 'QD-03' | 'QD-04' | 'QD-05' | 'QD-06' | 'QD-07' | 'QD-16';

const DRAFTS: Record<Exclude<QdFormId, 'QD-01' | 'QD-07'>, RuleDraft> = {
  'QD-02': { min: '3', kind: null, amount: '' },
  'QD-03': { min: '3', kind: QuantityRuleKind.FreeDelivery, amount: '' },
  'QD-04': { min: '4', kind: QuantityRuleKind.Taka, amount: '500' },
  'QD-05': { min: '5', kind: QuantityRuleKind.Percent, amount: '8' },
  'QD-06': { min: '1', kind: QuantityRuleKind.Percent, amount: '95' },
  'QD-16': { min: '2', kind: QuantityRuleKind.Taka, amount: '100' },
};

function Form(props: { view: FormView; name: string; price: string; scroll: number }) {
  return (
    <View style={{ flex: 1, backgroundColor: color.surface }}>
      <FormBody
        view={props.view}
        form={{ ...NEW_PRODUCT, name: props.name, price: props.price }}
        onBack={nothing}
        onMenu={nothing}
        onTile={nothing}
        onAdd={nothing}
        onName={nothing}
        onPrice={nothing}
        onNames={nothing}
        onDescription={nothing}
        onAddOption={nothing}
        onChangeOption={nothing}
        onItems={nothing}
        onRow={nothing}
        onSave={nothing}
        onAddons={nothing}
        onPhotos={nothing}
        initialScroll={props.scroll}
      />
    </View>
  );
}

export function QdFormPreview(props: { id: QdFormId }): React.JSX.Element {
  if (props.id === 'QD-01') return <Form view={SHORT_VIEW} name={HIJAB} price="850" scroll={250} />;
  if (props.id === 'QD-07') {
    const set = ruleRowText({ min: '3', kind: QuantityRuleKind.FreeDelivery, amount: '' }, 'piece');
    return (
      <Form
        view={{ ...FULL_VIEW, rows: { ...FULL_VIEW.rows, rule: set } }}
        name={HIJAB}
        price="850"
        scroll={330}
      />
    );
  }
  const cake = props.id === 'QD-16';
  const draft = DRAFTS[props.id];
  return (
    <>
      <Form
        view={SHORT_VIEW}
        name={cake ? 'স্ট্রবেরি কেক' : HIJAB}
        price={cake ? '900' : '850'}
        scroll={0}
      />
      <QuantityRuleSheet
        open
        draft={props.id === 'QD-02' || props.id === 'QD-06' ? NO_RULE : draft}
        typed={draft}
        price={cake ? 900 : 850}
        stockUnit={cake ? 'kg' : 'piece'}
        openPicker={props.id === 'QD-02'}
        onClose={nothing}
        onDone={nothing}
      />
    </>
  );
}
