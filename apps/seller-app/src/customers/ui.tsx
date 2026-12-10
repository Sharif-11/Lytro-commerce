import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import type { OrderSummary } from '../hub/model';
import { taka } from '../hub/rules';
import { Icon, IconButton, T, Thumb } from '../hub/ui/kit';
import { color, font } from '../ui/theme';
import type { CustomerSummary } from './model';
import { customerName, initialOf } from './rules';
import { pw } from './words';

/** The sketch's `.lead` for a customer: a 40dp round tile with their first letter, bold on teal's lightest. */
export function CustomerLead(props: { name: string }): React.JSX.Element {
  return (
    <View style={styles.lead}>
      <T size={14} weight={700} color="#043b36" line={1.2}>
        {initialOf(props.name)}
      </T>
    </View>
  );
}

/**
 * A customer's row: D-28's (the sketch's `c()`: lead, name, the line under it, the last order's day on the right) and
 * D-31's (8dp taller padding gone, no day).
 */
export function CustomerRow(props: {
  customer: CustomerSummary;
  line: string;
  right?: string | null;
  compact?: boolean;
  onOpen: () => void;
}): React.JSX.Element {
  const name = customerName(props.customer);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={props.onOpen}
      android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
      style={[styles.row, props.compact ? styles.rowCompact : null]}
    >
      <CustomerLead name={name} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={15.5} weight={500} line={1.35} lines={1}>
          {name}
        </T>
        <T size={13} color={color.onSurfaceVariant} line={1.4} lines={1}>
          {props.line}
        </T>
      </View>
      {props.right ? (
        <T size={12.5} color={color.onSurfaceVariant}>
          {props.right}
        </T>
      ) : null}
    </Pressable>
  );
}

/** The sketch's `lineRow`: a 56dp photo, a bold name, its line, and the amount under them. */
export function LineRow(props: {
  thumb: string | null | undefined;
  title: string;
  sub: string;
  amount: string;
  onPress: () => void;
}): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={props.onPress}
      android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
      style={styles.line}
    >
      <Thumb uri={props.thumb} size={56} radius={12} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={15} weight={600} lines={1}>
          {props.title}
        </T>
        <T size={12.5} color={color.onSurfaceVariant} lines={1}>
          {props.sub}
        </T>
        <T size={14} weight={600}>
          {props.amount}
        </T>
      </View>
    </Pressable>
  );
}

/** An order as a `lineRow` (D-29's and D-31's): its photo, a title, a line, and its total. */
export function OrderLine(props: {
  order: OrderSummary;
  title: string;
  sub: string;
  onOpen: () => void;
}): React.JSX.Element {
  return (
    <LineRow
      thumb={props.order.thumbs[0]}
      title={props.title}
      sub={props.sub}
      amount={taka(props.order.grandTotal)}
      onPress={props.onOpen}
    />
  );
}

/**
 * D-28's search box (the sketch's 44dp pill, its icon and "নাম বা ফোনের শেষ 4 ডিজিট"), and D-31's (46dp, no icon, the
 * back arrow before it) when `tall`.
 */
export function SearchPill(props: {
  value: string;
  onChange: (text: string) => void;
  placeholder: string;
  inputRef?: React.Ref<React.ComponentRef<typeof TextInput>>;
  autoFocus?: boolean;
  tall?: boolean;
  onClear?: () => void;
  /** Told when the box gains (true) and loses (false) the keyboard. */
  onFocus?: (focused: boolean) => void;
}): React.JSX.Element {
  return (
    <View style={props.tall ? styles.pillTall : styles.pill}>
      {props.tall ? null : <Icon name="search" size={20} color={color.onSurfaceVariant} />}
      <TextInput
        ref={props.inputRef}
        autoFocus={props.autoFocus}
        value={props.value}
        onChangeText={props.onChange}
        placeholder={props.placeholder}
        placeholderTextColor={color.onSurfaceVariant}
        returnKeyType="search"
        onFocus={() => {
          props.onFocus?.(true);
        }}
        onBlur={() => {
          props.onFocus?.(false);
        }}
        style={[styles.input, { fontSize: props.tall ? 15 : 14 }]}
      />
      {props.onClear ? (
        <IconButton
          icon="close"
          label={pw('clear')}
          size={20}
          style={{ width: 36, height: 36, marginRight: -10 }}
          onPress={props.onClear}
        />
      ) : null}
    </View>
  );
}

/** A list's quiet line: nothing yet, nothing found. */
export function QuietLine(props: { children: string }): React.JSX.Element {
  return (
    <T size={14.5} color={color.onSurfaceVariant} line={1.5} style={styles.quiet}>
      {props.children}
    </T>
  );
}

const styles = StyleSheet.create({
  lead: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#d3f2ee',
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  rowCompact: { paddingVertical: 8 },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  pill: {
    marginHorizontal: 16,
    marginBottom: 8,
    height: 44,
    borderRadius: 22,
    backgroundColor: color.surfaceContainer,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  pillTall: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    backgroundColor: color.surfaceContainer,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  input: {
    flex: 1,
    fontFamily: font.regular,
    color: color.onSurface,
    padding: 0,
    includeFontPadding: false,
  },
  quiet: { paddingHorizontal: 24, paddingVertical: 32, textAlign: 'center' },
});
