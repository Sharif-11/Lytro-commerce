import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { OrderSummary } from '../../hub/model';
import { taka } from '../../hub/rules';
import { CheckBox } from '../../hub/ui/dialog';
import { Bar, Btn, IconButton, T, Thumb } from '../../hub/ui/kit';
import { hw, hwOf } from '../../hub/words';
import { FootBar } from '../../settings/kit';
import { color } from '../../ui/theme';
import { pickStateOf } from '../select';
import { pw, pwCount } from '../words';

/** C-53's bar in place of the teal header: ✕, "Nটি সিলেক্টেড" and সব, on the picked rows' tint. */
export function SelectBar(props: {
  count: number;
  onClose: () => void;
  onAll: () => void;
}): React.JSX.Element {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingTop: insets.top }]}>
      <Bar />
      <View style={styles.barRow}>
        <IconButton
          icon="close"
          label={hw('close')}
          tint={color.onSurface}
          onPress={props.onClose}
        />
        <T size={19} weight={500} line={1.47} style={{ flex: 1 }} lines={1}>
          {pw('selectedN', { count: props.count })}
        </T>
        <Pressable accessibilityRole="button" onPress={props.onAll} hitSlop={6} style={styles.all}>
          <T size={14} weight={600} color={color.primary} clip>
            {pw('selectAll')}
          </T>
        </Pressable>
      </View>
    </View>
  );
}

/**
 * C-53's row: the tick, the photo, who and "#number · courier", and the amount. A row that can't print is greyed
 * with why (short of stock, or its address not shown yet).
 */
export function SelectRow(props: {
  order: OrderSummary;
  on: boolean;
  onPress: () => void;
}): React.JSX.Element {
  const { order } = props;
  const state = pickStateOf(order);
  const courier = order.parcel ? hwOf('courier_', order.parcel.courierKey) : null;
  const who = order.customerName ?? order.customerPhone ?? hw('incNoName');
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: props.on, disabled: state !== 'ok' }}
      disabled={state !== 'ok'}
      onPress={props.onPress}
      style={[styles.row, props.on ? styles.rowOn : null, state !== 'ok' ? { opacity: 0.8 } : null]}
    >
      {state === 'ok' ? <CheckBox on={props.on} /> : <View style={{ width: 20 }} />}
      <Thumb uri={order.thumbs[0]} size={48} radius={12} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={15.5} weight={500} line={1.35} lines={1}>
          {who}
        </T>
        <T size={12.5} color={color.onSurfaceVariant} lines={1}>
          {courier ? `#${order.orderNumber} · ${courier}` : `#${order.orderNumber}`}
        </T>
        {state !== 'ok' ? (
          <T size={12.5} weight={500} color="#7a4d00" line={1.4}>
            {state === 'short' ? pw('cantPrint') : pw('notYetPrintable')}
          </T>
        ) : null}
      </View>
      <T size={14} weight={700}>
        {taka(order.grandTotal)}
      </T>
    </Pressable>
  );
}

/** C-53's foot: "Nটি লেবেল প্রিন্ট", greyed until one is picked. */
export function SelectFoot(props: { count: number; onPrint: () => void }): React.JSX.Element {
  return (
    <FootBar>
      <Btn
        icon="print"
        label={pwCount('printN', 'printNOne', props.count)}
        disabled={props.count === 0}
        onPress={props.onPrint}
        style={{ flex: 1 }}
      />
    </FootBar>
  );
}

const styles = StyleSheet.create({
  bar: { backgroundColor: '#e6f4f1' },
  barRow: { height: 64, flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: 4 },
  all: { paddingVertical: 8, paddingHorizontal: 10, marginRight: 12 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 10,
    paddingHorizontal: 16,
    minHeight: 56,
    backgroundColor: color.surface,
  },
  rowOn: { backgroundColor: '#e6f4f1' },
});
