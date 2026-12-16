import { PASSWORD_MAX_LENGTH } from '@lytronix/validators/common';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../ui/text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { t, useLanguage } from '../../i18n';
import { checkPassword, passesEveryRule } from '../../lib/password-rules';
import { AppBar } from '../../ui/brand-bar';
import { AmberButton } from '../../ui/buttons';
import { Head } from '../../ui/head';
import { OutlinedField } from '../../ui/outlined-field';
import { HANG, color, typeStyle, ui } from '../../ui/theme';
import type { AppSession } from '../../session/app-session';
import { PasswordRules, refusalWords, useBack } from './staff';

/** Why a new password is asked: a staff member's first sign-in (G-35), or after a reset or a required change (G-36). */
export type NewPasswordFor = 'staff' | 'reset';

/**
 * G-35 (the web's staff-set-password, AUTH-19, AUTH-31, STF-13) and G-36 (the web's set-password?required after a reset,
 * AUTH-18, AUTH-19): the person's own password before the shop opens, with no পরে করব. The three rules show as they
 * are typed; সেভ waits until all three pass. A staff member's goes to POST /auth/staff/password, anyone else's to
 * POST /auth/password.
 */
export function NewPasswordScreen(props: {
  for: NewPasswordFor;
  password: string;
  onPassword: (password: string) => void;
  busy: boolean;
  error: string | null;
  onSave: () => void;
  /** G-36's back, to the sign-in; G-35 has none, as the sketch draws it. */
  onBack?: () => void;
  /** The preview draws the field as typed in, as the sketch does. */
  focused?: boolean;
}): React.JSX.Element {
  useLanguage();
  const [focus, setFocus] = useState(props.focused === true);
  const [tried, setTried] = useState(false);
  const check = checkPassword(props.password);
  const staff = props.for === 'staff';
  const save = (): void => {
    if (!passesEveryRule(check)) {
      setTried(true);
      return;
    }
    props.onSave();
  };
  const error = props.error ?? (tried && !passesEveryRule(check) ? t('rulesNotMet') : null);
  return (
    <SafeAreaView style={ui.screen} edges={['top', 'bottom']}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <AppBar
          title={staff ? t('newPasswordTitle') : t('resetBar')}
          {...(staff || !props.onBack ? {} : { onBack: props.onBack })}
        />
        <Head
          title={t('newPasswordTitle')}
          lead={staff ? t('staffPasswordLead') : t('newPasswordLead')}
          under="bar"
          loose={staff}
        />
        <View style={styles.fieldTop}>
          <OutlinedField
            label={`${t('newPassword')}${HANG}`}
            focused={focus}
            invalid={error !== null}
            value={props.password}
            onChangeText={(next) => {
              props.onPassword(next);
              setTried(false);
            }}
            onFocus={() => {
              setFocus(true);
            }}
            onBlur={() => {
              setFocus(props.focused === true);
            }}
            onSubmitEditing={save}
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="done"
            maxLength={PASSWORD_MAX_LENGTH}
            style={styles.secret}
          />
        </View>
        {error ? (
          <Text textBreakStrategy="simple" style={styles.error}>
            {error}
          </Text>
        ) : null}
        <PasswordRules check={check} />
        <View style={styles.side}>
          <AmberButton label={`${t('savePassword')}${HANG}`} busy={props.busy} onPress={save} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 24 },
  fieldTop: { paddingTop: 22 },
  secret: { letterSpacing: 3 },
  error: {
    ...typeStyle(13),
    color: color.error,
    paddingHorizontal: 30,
    marginTop: -8,
    marginBottom: 10,
  },
  side: { paddingHorizontal: 16 },
});

/**
 * G-35's and G-36's flow: the new password to POST /auth/staff/password (staff) or POST /auth/password (a reset, or a
 * sign-in that must set one), then on to the shops.
 */
export function NewPassword(props: {
  session: AppSession;
  for: NewPasswordFor;
  onDone: () => void;
  onBack?: () => void;
}): React.JSX.Element {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useBack(props.onBack);
  return (
    <NewPasswordScreen
      for={props.for}
      password={password}
      onPassword={(next) => {
        setPassword(next);
        setError(null);
      }}
      busy={busy}
      error={error}
      {...(props.onBack ? { onBack: props.onBack } : {})}
      onSave={() => {
        setBusy(true);
        setError(null);
        props.session.api
          .post(props.for === 'staff' ? '/auth/staff/password' : '/auth/password', {
            newPassword: password,
          })
          .then(props.onDone)
          .catch((failure: unknown) => {
            setError(refusalWords(failure));
          })
          .finally(() => {
            setBusy(false);
          });
      }}
    />
  );
}
