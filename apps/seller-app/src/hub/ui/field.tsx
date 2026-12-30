import { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type KeyboardTypeOptions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { color, font } from '../../ui/theme';
import type { AddressFieldState } from '../model';
import { hw } from '../words';
import { Icon, T } from './kit';

/**
 * The sketch's `.tf` and `shTf`: an outlined field, its label in the border. After a message is read, a field to check
 * gets the marigold edge and "দেখে নিন"; one the message didn't have says "মেসেজে নেই" (Part 37's ReadMark, SH-04).
 * A picker (জেলা, থানা) is the same box, pressed.
 */
export function Field(props: {
  label: string;
  value: string;
  onChange?: (text: string) => void;
  onPress?: () => void;
  mark?: AddressFieldState | null;
  multiline?: boolean;
  /**
   * A multiline box this many lines tall at the least, growing with the words up to twice that, then scrolling inside
   * (the owner's fixes, item 11: the product's description).
   */
  minLines?: number;
  keyboard?: KeyboardTypeOptions;
  placeholder?: string;
  help?: string;
  max?: number;
  labelBg?: string;
  /** Shown, never typed in (C-62's amount, which the server sets). */
  readOnly?: boolean;
  /** Drawn focused, as the sketch draws the field being filled (B2's previews; C's say focusLook). */
  focused?: boolean;
  boxStyle?: StyleProp<ViewStyle>;
  style?: StyleProp<ViewStyle>;
  /** Text before what is typed (the price's ৳). */
  prefix?: string;
  /** Drawn focused without the keyboard (the preview build's screens, as the sketch draws a field being typed in). */
  focusLook?: boolean;
  /** A problem with what is typed, under the box in red. */
  error?: string;
  /** PR D: a pressed box without the drop-down mark (a day opened in a calendar, E-18). */
  noMark?: boolean;
  /** PF-02: a quiet note right after what is typed ("৳850 · সবগুলোর, আলাদা হলে নিচে"). */
  after?: string;
  /**
   * SHOP-LINK-CHANGE-DESIGN SL-03…SL-08: what is typed is good (green edge and label) or refused (red), the line under
   * the box being the caller's; `end` is drawn at the box's right (the sketch's ✓ or ⚠).
   */
  tone?: 'ok' | 'bad' | null;
  end?: React.ReactNode;
}): React.JSX.Element {
  const [typing, setFocused] = useState(false);
  const focused = typing || props.focused === true || props.focusLook === true;
  const check = props.mark === 'check';
  const edge =
    props.error || props.tone === 'bad'
      ? styles.bad
      : props.tone === 'ok'
        ? styles.good
        : focused
          ? styles.focus
          : check
            ? styles.check
            : null;
  const labelColour =
    props.tone === 'ok'
      ? GOOD
      : props.tone === 'bad'
        ? color.error
        : focused
          ? color.primary
          : color.onSurfaceVariant;
  // The label sits in the border, laid out in a full-width row rather than measured on its own: Android re-used an
  // absolutely placed label's measure between screens and dropped its last letter ("নাম" drawn "না"; C's ef1e59de).
  const label = (
    <View style={styles.labelRow} pointerEvents="none">
      <View style={[styles.label, { backgroundColor: props.labelBg ?? color.surfaceLowest }]}>
        <T size={12} color={labelColour} line={1.3} clip>
          {props.label}
        </T>
        {check ? <Mark text={hw('readCheck')} bg="#ffefcc" fg="#6b4a00" /> : null}
        {props.mark === 'missing' ? (
          <Mark text={hw('readMissing')} bg="#eef1f0" fg="#3a4644" />
        ) : null}
      </View>
    </View>
  );
  return (
    <View
      style={[styles.wrap, props.help || props.error ? { marginBottom: 28 } : null, props.style]}
    >
      {props.onPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={props.label}
          onPress={props.onPress}
          style={[styles.box, edge]}
        >
          {label}
          <T
            size={16}
            color={props.value === '' ? color.onSurfaceVariant : color.onSurface}
            lines={1}
            style={{ flex: 1 }}
          >
            {props.value === '' ? (props.placeholder ?? ' ') : props.value}
          </T>
          {props.noMark ? null : <Icon name="arrow-drop-down" size={22} />}
        </Pressable>
      ) : (
        <View
          style={[
            styles.box,
            edge,
            props.multiline ? { minHeight: 76, alignItems: 'flex-start' } : null,
            props.boxStyle,
          ]}
        >
          {label}
          {props.prefix ? (
            <T size={16} style={{ marginRight: 2 }}>
              {props.prefix}
            </T>
          ) : null}
          <TextInput
            editable={props.readOnly !== true}
            value={props.value}
            onChangeText={props.onChange}
            onFocus={() => {
              setFocused(true);
            }}
            onBlur={() => {
              setFocused(false);
            }}
            multiline={props.multiline}
            keyboardType={props.keyboard}
            placeholder={props.placeholder}
            placeholderTextColor={color.onSurfaceVariant}
            maxLength={props.max ?? 500}
            style={[
              styles.input,
              props.after ? { flexGrow: 0, flexShrink: 1, minWidth: 24 } : null,
              props.multiline ? { textAlignVertical: 'top' } : null,
              props.multiline && props.minLines
                ? {
                    minHeight: props.minLines * INPUT_LINE,
                    maxHeight: props.minLines * 2 * INPUT_LINE,
                  }
                : null,
            ]}
          />
          {props.after ? (
            <T
              size={12.5}
              color={color.onSurfaceVariant}
              lines={1}
              style={{ flex: 1, marginLeft: 4 }}
            >
              {props.after}
            </T>
          ) : null}
          {props.end ?? null}
        </View>
      )}
      {props.error ? (
        <T size={12} color={color.error} style={styles.help}>
          {props.error}
        </T>
      ) : props.help ? (
        <T size={12} color={color.onSurfaceVariant} style={styles.help}>
          {props.help}
        </T>
      ) : null}
    </View>
  );
}

/** One line of the box's 16dp text, as Android lays Hind Siliguri out (its own line spacing, about 1.5). */
const INPUT_LINE = 24;

/** The sketch's green for what may be taken as typed (SL-03's edge, label, ✓ and line). */
export const GOOD = '#1b6b34';

function Mark(props: { text: string; bg: string; fg: string }): React.JSX.Element {
  return (
    <View style={[styles.mark, { backgroundColor: props.bg }]}>
      <T size={10.5} weight={700} color={props.fg} line={1.6}>
        {props.text}
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginHorizontal: 16, marginBottom: 14 },
  box: {
    minHeight: 56,
    borderWidth: 1,
    borderColor: color.outline,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
  },
  focus: { borderWidth: 2, borderColor: color.primary, paddingHorizontal: 13 },
  check: { borderWidth: 2, borderColor: color.accent, paddingHorizontal: 13 },
  bad: { borderWidth: 2, borderColor: color.error, paddingHorizontal: 13 },
  good: { borderWidth: 2, borderColor: GOOD, paddingHorizontal: 13 },
  labelRow: { position: 'absolute', top: -10, left: 10, right: 10, flexDirection: 'row' },
  label: {
    paddingHorizontal: 4,
    flexDirection: 'row',
    alignItems: 'center',
  },
  input: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: 16,
    color: color.onSurface,
    padding: 0,
    includeFontPadding: false,
  },
  help: { position: 'absolute', left: 14, bottom: -19 },
  mark: {
    marginLeft: 6,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 6,
    justifyContent: 'center',
  },
});
