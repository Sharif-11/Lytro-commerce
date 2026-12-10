import { Image, Pressable, StyleSheet, View } from 'react-native';
import bkash from '../../assets/wallets/bkash.png';
import nagad from '../../assets/wallets/nagad.png';
import { PayMark } from '../billing/ui';
import { Icon, T } from '../hub/ui/kit';
import { color } from '../ui/theme';
import type { AccountMethod } from './model';
import { methodName, type TagLook } from './rules';
import { pw } from './words';

/**
 * Payment methods' own pieces (E1): the sketch's `wl()` tiles and `pmMark` (F-10b, F-37b), F-38b's chips with the
 * wallets' marks, and a `.st` tag in given colours.
 */

/** The wallets' original marks (docs/brand/third-party, unaltered), each at its own shape. */
const MARKS: Partial<Record<AccountMethod, { source: number; ratio: number }>> = {
  bkash: { source: bkash, ratio: 1434 / 624 },
  nagad: { source: nagad, ratio: 2400 / 1086 },
};

/** The sketch's `wl()` colours for a method without a mark: Rocket's purple, the bank's blue, Upay's grey. */
const TILE: Record<string, [string, string]> = {
  rocket: ['#efe3ff', '#3a1f66'],
  bank: ['#dde8ff', '#0b3a7a'],
};

/**
 * A method's 40dp tile: bKash's and Nagad's original marks on white (`pmMark`, as F's PayMark draws them); Rocket, Upay
 * and the bank keep their coloured names (`wl()`), as the web shows them.
 */
export function MethodTile(props: { method: AccountMethod; size?: number }): React.JSX.Element {
  const size = props.size ?? 40;
  if (MARKS[props.method]) return <PayMark method={props.method} size={size} />;
  const [bg, fg] = TILE[props.method] ?? ['#e8efed', '#3a4644'];
  return (
    <View style={[styles.tile, { width: size, height: size, backgroundColor: bg }]}>
      <T size={11} weight={700} color={fg} line={1.2} clip>
        {props.method === 'bank' ? pw('bankTile') : methodName(props.method)}
      </T>
    </View>
  );
}

/** F-38b's wallet chip: the mark (or the name) in a 36dp chip, tonal with a tick when chosen. */
export function WalletChoice(props: {
  method: AccountMethod;
  on: boolean;
  onPress: () => void;
}): React.JSX.Element {
  const mark = MARKS[props.method];
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={methodName(props.method)}
      accessibilityState={{ checked: props.on }}
      onPress={props.onPress}
      style={[styles.chip, props.on ? styles.chipOn : null]}
    >
      {props.on ? <Icon name="check" size={16} color={color.onSecondaryContainer} /> : null}
      {mark ? (
        <Image
          source={mark.source}
          resizeMode="contain"
          style={{ height: 16, width: Math.min(46, 16 * mark.ratio) }}
        />
      ) : (
        <T
          size={13.5}
          weight={500}
          color={props.on ? color.onSecondaryContainer : color.onSurfaceVariant}
          clip
        >
          {methodName(props.method)}
        </T>
      )}
    </Pressable>
  );
}

/** A `.st` tag in the rule's colours. */
export function TagChip(props: { tag: TagLook }): React.JSX.Element {
  return (
    <View style={[styles.tag, { backgroundColor: props.tag.bg }]}>
      <T size={12} weight={600} color={props.tag.fg} line={1.2} clip>
        {props.tag.label}
      </T>
    </View>
  );
}

/** The sketch's `rad()`. */
export function Radio(props: { on: boolean }): React.JSX.Element {
  return <View style={[styles.radio, props.on ? styles.radioOn : null]} />;
}

const styles = StyleSheet.create({
  tile: {
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    overflow: 'hidden',
  },
  chip: {
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: color.outlineVariant,
    backgroundColor: color.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chipOn: {
    backgroundColor: color.secondaryContainer,
    borderColor: 'transparent',
    paddingLeft: 8,
  },
  tag: {
    flexShrink: 0,
    height: 24,
    paddingHorizontal: 9,
    borderRadius: 12,
    justifyContent: 'center',
    alignSelf: 'center',
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: color.outline,
    flexShrink: 0,
  },
  radioOn: { borderWidth: 6, borderColor: color.primary, backgroundColor: '#fff' },
});
