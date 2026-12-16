import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { Text } from './text';
import { color, font, typeStyle } from './theme';

interface ButtonProps {
  label: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

function Button(props: ButtonProps & { tone: 'filled' | 'amber' }): React.JSX.Element {
  const off = props.disabled === true || props.busy === true;
  const amber = props.tone === 'amber';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: off, busy: props.busy === true }}
      disabled={off}
      onPress={props.onPress}
      android_ripple={{ color: amber ? 'rgba(16,32,31,0.12)' : 'rgba(255,255,255,0.24)' }}
      style={[styles.button, amber ? styles.amber : styles.filled, off && styles.off, props.style]}
    >
      {props.busy ? (
        <ActivityIndicator color={amber ? color.onAccent : color.onPrimary} />
      ) : (
        <Text
          textBreakStrategy="simple"
          style={[styles.label, amber ? styles.amberLabel : styles.filledLabel]}
        >
          {props.label}
        </Text>
      )}
    </Pressable>
  );
}

/** The sketch's `.btn.f`: a screen's teal button where amber isn't drawn (O-01's এগিয়ে যান). */
export function FilledButton(props: ButtonProps): React.JSX.Element {
  return <Button {...props} tone="filled" />;
}

/** `.btn.am`, SELLER-APP-DESIGN §2.1: amber marks only the ONE main action of a screen (C-05's লগইন করুন). */
export function AmberButton(props: ButtonProps): React.JSX.Element {
  return <Button {...props} tone="amber" />;
}

/**
 * `.tbtn`: a teal text link. In the sketch it is an inline span, so its padding takes no room in the layout: the
 * press area reaches past the text without moving anything.
 */
export function TextButton(props: {
  label: string;
  onPress: () => void;
  style?: StyleProp<TextStyle>;
  disabled?: boolean;
}): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={props.disabled}
      onPress={props.onPress}
      hitSlop={{ top: 14, bottom: 14, left: 10, right: 10 }}
    >
      <Text textBreakStrategy="simple" style={[styles.text, props.style]}>
        {props.label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    height: 48,
    borderRadius: 24,
    paddingHorizontal: 22,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  filled: { backgroundColor: color.primary },
  amber: { backgroundColor: color.accent },
  off: { opacity: 0.55 },
  // The whole button's width, centred: Android lays a label out a pixel narrower than it measured and wraps its last
  // word out of a 48dp button (PL-16's "আপডেট করুন" read "আপডেট"); stretched, the label has the room it measured.
  label: { ...typeStyle(15, font.semibold), alignSelf: 'stretch', textAlign: 'center' },
  filledLabel: { color: color.onPrimary },
  amberLabel: { color: color.onAccent },
  text: { ...typeStyle(14, font.semibold), color: color.primary },
});
