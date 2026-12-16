import { StyleSheet, TextInput, View } from 'react-native';
import { Text } from './text';
import { color } from './theme';

export const CODE_LENGTH = 6;

/**
 * The sketch's `.otp` (O-02): six boxes, the one being typed in teal. One field lies over them, so Android's keyboard
 * offers the code from the SMS (Gboard's "From Messages") and fills all six in one tap, with no SMS permission
 * (SELLER-APP-PLAN SA-23).
 */
export function CodeBoxes(props: {
  value: string;
  onChange: (code: string) => void;
  label: string;
  disabled?: boolean;
  autoFocus?: boolean;
}): React.JSX.Element {
  const at = Math.min(props.value.length, CODE_LENGTH - 1);
  return (
    <View style={[styles.row, props.disabled ? styles.dim : null]}>
      {Array.from({ length: CODE_LENGTH }, (_, index) => (
        <View key={index} style={[styles.box, index === at ? styles.on : null]}>
          <Text textBreakStrategy="simple" style={styles.digit}>
            {props.value[index] ?? ''}
          </Text>
        </View>
      ))}
      <TextInput
        accessibilityLabel={props.label}
        value={props.value}
        onChangeText={(text) => {
          props.onChange(text.replace(/\D/g, '').slice(0, CODE_LENGTH));
        }}
        editable={props.disabled !== true}
        keyboardType="number-pad"
        autoComplete="sms-otp"
        textContentType="oneTimeCode"
        importantForAutofill="yes"
        maxLength={CODE_LENGTH}
        autoFocus={props.autoFocus}
        caretHidden
        contextMenuHidden={false}
        underlineColorAndroid="transparent"
        style={styles.input}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, justifyContent: 'center', alignSelf: 'center' },
  dim: { opacity: 0.6 },
  box: {
    width: 44,
    height: 56,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: color.outlineVariant,
    backgroundColor: color.surfaceLowest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  on: { borderWidth: 2, borderColor: color.primary },
  digit: {
    fontSize: 24,
    fontWeight: '500',
    includeFontPadding: false,
    color: color.onSurface,
  },
  // Over the boxes, its own text unseen: taps land in it, the keyboard types into it.
  input: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    color: 'transparent',
    backgroundColor: 'transparent',
    fontSize: 1,
    padding: 0,
  },
});
