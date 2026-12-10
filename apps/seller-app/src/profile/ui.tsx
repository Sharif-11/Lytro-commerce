import { useState } from 'react';
import { Image, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Icon, T } from '../hub/ui/kit';
import { color, font } from '../ui/theme';
import { GOOGLE_PNG } from './google-mark';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, type PasswordCheck, type WayRow } from './rules';
import { pw } from './words';

/**
 * The sketch's `.tf` for a secret (the password sheet): its label in the border, teal and 2dp while typing, the value
 * hidden. Never logged: the value lives in the sheet's state until it is sent.
 */
export function SecretField(props: {
  label: string;
  value: string;
  onChange: (text: string) => void;
  placeholder?: string;
  error?: string;
  autoComplete: 'current-password' | 'new-password';
}): React.JSX.Element {
  const [focused, setFocused] = useState(false);
  const edge = props.error ? styles.bad : focused ? styles.focus : null;
  return (
    <View style={[styles.wrap, props.error ? { marginBottom: 28 } : null]}>
      <View style={[styles.box, edge]}>
        <View style={styles.labelRow} pointerEvents="none">
          <View style={styles.label}>
            <T size={12} color={focused ? color.primary : color.onSurfaceVariant} line={1.3}>
              {props.label}
            </T>
          </View>
        </View>
        <TextInput
          accessibilityLabel={props.label}
          value={props.value}
          onChangeText={props.onChange}
          onFocus={() => {
            setFocused(true);
          }}
          onBlur={() => {
            setFocused(false);
          }}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete={props.autoComplete}
          maxLength={PASSWORD_MAX_LENGTH}
          placeholder={props.placeholder}
          placeholderTextColor={color.onSurfaceVariant}
          style={styles.input}
        />
      </View>
      {props.error ? (
        <T size={12} color={color.error} style={styles.help}>
          {props.error}
        </T>
      ) : null}
    </View>
  );
}

/** The prototype's `.rules`: the three rules under the new password, each green once met. */
export function PasswordRules(props: { check: PasswordCheck }): React.JSX.Element {
  const rules: [keyof PasswordCheck, string][] = [
    ['length', pw('r1', { min: PASSWORD_MIN_LENGTH, max: PASSWORD_MAX_LENGTH })],
    ['digit', pw('r2')],
    ['notPhone', pw('r3')],
  ];
  return (
    <View style={styles.rules}>
      {rules.map(([key, label]) => {
        const tint = props.check[key] ? '#14521a' : color.onSurfaceVariant;
        return (
          <View key={key} style={styles.rule}>
            <Icon name="check" size={16} color={tint} />
            <T size={14} color={tint}>
              {label}
            </T>
          </View>
        );
      })}
    </View>
  );
}

/** A way's mark in O-26's lead tile: the phone and the email in teal, Google's and Facebook's own marks. */
export function WayMark(props: { kind: WayRow['kind'] }): React.JSX.Element {
  switch (props.kind) {
    case 'google':
      return (
        <Image
          source={{ uri: GOOGLE_PNG }}
          accessibilityLabel={pw('google')}
          style={{ width: 20, height: 20 }}
        />
      );
    case 'facebook':
      return <Icon name="facebook" size={22} />;
    case 'email':
      return <Icon name="sms" size={20} color={color.primary} />;
    default:
      return <Icon name="call" size={20} color={color.primary} />;
  }
}

/** O-26's `row(lead, t, s, act)`: the mark, the way and its value, and its one action. */
export function WayRowView(props: {
  row: WayRow;
  onAdd: () => void;
  onRemove: () => void;
}): React.JSX.Element {
  const { row } = props;
  return (
    <View style={styles.way}>
      <View style={styles.wayLead}>
        <WayMark kind={row.kind} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={15.5} weight={500} line={1.35}>
          {row.title}
        </T>
        <T
          size={13}
          color={color.onSurfaceVariant}
          line={1.4}
          lines={1}
          {...(row.latin ? { style: { fontFamily: 'sans-serif' } } : {})}
        >
          {row.value}
        </T>
      </View>
      {row.action === 'add' ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${addLabel(row.kind)} · ${row.title}`}
          onPress={props.onAdd}
          android_ripple={{ color: 'rgba(16,32,31,0.12)' }}
          style={styles.add}
        >
          <T size={13.5} weight={600} color={color.primary} clip>
            {addLabel(row.kind)}
          </T>
        </Pressable>
      ) : row.action === 'remove' ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${pw('remove')} · ${row.title}`}
          onPress={props.onRemove}
          android_ripple={{ color: 'rgba(186,26,26,0.12)' }}
          style={styles.remove}
        >
          <T size={13.5} weight={600} color={color.error} clip>
            {pw('remove')}
          </T>
        </Pressable>
      ) : null}
    </View>
  );
}

/** The web's own word for each add: যোগ করুন for a phone (the sketch's), ইমেইল যোগ, কানেক্ট for a provider. */
function addLabel(kind: WayRow['kind']): string {
  if (kind === 'email') return pw('addEmail');
  if (kind === 'phone') return pw('add');
  return pw('connect');
}

/** A sheet's muted line (13.5, the sheet's lead), 20dp from the sides. */
export function SheetLine(props: { children: React.ReactNode; top?: number }): React.JSX.Element {
  return (
    <View style={{ paddingHorizontal: 20, paddingBottom: 12, paddingTop: props.top ?? 0 }}>
      <T size={13.5} color={color.onSurfaceVariant} line={1.5}>
        {props.children}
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
  bad: { borderWidth: 2, borderColor: color.error, paddingHorizontal: 13 },
  labelRow: { position: 'absolute', top: -10, left: 10, right: 10, flexDirection: 'row' },
  label: { paddingHorizontal: 4, backgroundColor: color.surfaceLowest },
  input: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: 16,
    color: color.onSurface,
    padding: 0,
    includeFontPadding: false,
  },
  help: { position: 'absolute', left: 14, bottom: -19 },
  rules: { gap: 4, paddingHorizontal: 20, paddingBottom: 12 },
  rule: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  way: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
    paddingVertical: 12,
    paddingHorizontal: 16,
    minHeight: 56,
  },
  wayLead: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginTop: 2,
    backgroundColor: color.surfaceLow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  add: {
    height: 36,
    borderRadius: 18,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: color.outline,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  remove: {
    height: 36,
    borderRadius: 18,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
