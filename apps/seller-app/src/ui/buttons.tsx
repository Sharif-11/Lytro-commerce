import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { color } from './theme';

/** SELLER-APP-DESIGN §2.1: amber marks the ONE main action of a screen. */
export function MainButton(props: {
  label: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
}): React.JSX.Element {
  const off = props.disabled === true || props.busy === true;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: off, busy: props.busy === true }}
      disabled={off}
      onPress={props.onPress}
      style={({ pressed }) => [styles.main, off && styles.off, pressed && styles.pressed]}
    >
      {props.busy ? (
        <ActivityIndicator color={color.onAccent} />
      ) : (
        <Text style={styles.mainText}>{props.label}</Text>
      )}
    </Pressable>
  );
}

export function QuietButton(props: { label: string; onPress: () => void }): React.JSX.Element {
  return (
    <Pressable accessibilityRole="button" onPress={props.onPress} style={styles.quiet}>
      <Text style={styles.quietText}>{props.label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  main: {
    height: 52,
    borderRadius: 26,
    backgroundColor: color.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mainText: { fontSize: 17, fontWeight: '700', color: color.onAccent },
  off: { opacity: 0.55 },
  pressed: { opacity: 0.85 },
  quiet: { height: 48, alignItems: 'center', justifyContent: 'center' },
  quietText: { fontSize: 16, fontWeight: '600', color: color.primary },
});
