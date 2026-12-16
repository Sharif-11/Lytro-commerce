import {
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { Text } from './text';
import { color, font, typeStyle } from './theme';

/**
 * The sketch's `.tf`: an outlined field with its label in the border (Material's outlined text field). Teal and 2px
 * while typing (`.tf.focus`), red when it holds an error. The value is digits or a password, in the phone's Roboto,
 * as the sketch's `.num`.
 */
/**
 * Where the sketch's CSS sets the value's first line: Roboto's ascent (0.928 em) under half of what 1.45 adds to its
 * height (1.172 em), so the value sits on the sketch's baseline at 1.067 em from the top of its line.
 */
const BASELINE_DROP = (1.45 - 1.172) / 2;

export function OutlinedField(
  props: TextInputProps & {
    label: string;
    focused: boolean;
    invalid?: boolean;
    /** The value's size: the sketch draws the phone at 17px on O-01, 16px elsewhere. */
    size?: number;
    trailing?: React.ReactNode;
    /** The box's own spacing where a sketch draws it otherwise (O-01d: 10 under it). */
    boxStyle?: StyleProp<ViewStyle>;
  },
): React.JSX.Element {
  const { label, focused, invalid = false, size = 16, trailing, style, boxStyle, ...input } = props;
  const tone = invalid ? color.error : focused ? color.primary : null;
  const border = focused || invalid ? 2 : 1;
  // As the sketch's CSS lays it out: the value's line (the field's 16px at 1.45, or the value's own if larger) inside a
  // 56px box, padding 16 + 12, the border taking its share.
  const line = Math.max(16, size) * 1.45;
  const height = Math.max(line, 56 - 28 - 2 * border);
  return (
    <View
      style={[styles.box, { borderWidth: border }, tone ? { borderColor: tone } : null, boxStyle]}
    >
      <Text textBreakStrategy="simple" style={[styles.label, tone ? { color: tone } : null]}>
        {label}
      </Text>
      <TextInput
        {...input}
        style={[styles.input, { fontSize: size, height, paddingTop: size * BASELINE_DROP }, style]}
        placeholderTextColor={color.onSurfaceVariant}
        underlineColorAndroid="transparent"
        cursorColor={color.primary}
        selectionColor="rgba(0,107,99,0.3)"
      />
      {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    marginHorizontal: 16,
    marginBottom: 14,
    borderColor: color.outline,
    borderRadius: 8,
    paddingTop: 16,
    paddingBottom: 12,
    paddingHorizontal: 14,
  },
  label: {
    ...typeStyle(12, font.regular),
    position: 'absolute',
    top: -9,
    left: 10,
    paddingHorizontal: 4,
    backgroundColor: color.surface,
    color: color.onSurfaceVariant,
  },
  input: {
    paddingHorizontal: 0,
    paddingBottom: 0,
    margin: 0,
    includeFontPadding: false,
    textAlignVertical: 'top',
    color: color.onSurface,
  },
  trailing: { position: 'absolute', right: 12, top: 16 },
});
