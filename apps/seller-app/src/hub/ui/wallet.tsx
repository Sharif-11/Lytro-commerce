import { Image, Pressable, StyleSheet, View } from 'react-native';
import { logoOf } from '../../ui/brand-logos';
import { color } from '../../ui/theme';
import { Icon, T } from './kit';

/*
 * The wallets' own marks (the owner, 2026-12-08: "use bkash nagad original logo"; docs/brand/third-party, unaltered:
 * never recoloured, stretched or cropped), from the app's one brand lookup (item 19). Each keeps its own shape.
 */

/** A wallet's mark at a height, its width from its own shape; null for a method without one (Rocket, Upay, cash). */
export function WalletMark(props: {
  method: string;
  height: number;
  maxWidth: number;
}): React.JSX.Element | null {
  const mark = logoOf(props.method);
  if (!mark) return null;
  const width = Math.min(props.maxWidth, props.height * mark.ratio);
  return (
    <Image
      source={mark.source}
      accessibilityLabel={props.method}
      resizeMode="contain"
      style={{ width, height: width / mark.ratio }}
    />
  );
}

/** F-38b's chip: the wallet's mark in a chip (its name for one without a mark), ticked when chosen. */
export function WalletChip(props: {
  method: string;
  label: string;
  on: boolean;
  onPress: () => void;
}): React.JSX.Element {
  const marked = logoOf(props.method) !== null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.label}
      accessibilityState={{ selected: props.on }}
      onPress={props.onPress}
      style={[styles.chip, props.on && styles.on]}
    >
      {props.on ? <Icon name="check" size={16} color={color.onSecondaryContainer} /> : null}
      {marked ? (
        <View style={styles.markBox}>
          <WalletMark method={props.method} height={16} maxWidth={46} />
        </View>
      ) : (
        <T
          size={13.5}
          weight={500}
          color={props.on ? color.onSecondaryContainer : color.onSurfaceVariant}
        >
          {props.label}
        </T>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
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
  on: { backgroundColor: color.secondaryContainer, borderColor: 'transparent', paddingLeft: 8 },
  markBox: { height: 16, justifyContent: 'center' },
});
