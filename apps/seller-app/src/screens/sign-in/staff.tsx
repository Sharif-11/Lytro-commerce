import { MaterialIcons } from '@expo/vector-icons';
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  bdMobileNumber,
} from '@lytronix/validators/common';
import { useEffect, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../ui/text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { t, useLanguage } from '../../i18n';
import type { PasswordRuleCheck } from '../../lib/password-rules';
import type { AppSession, SignedIn } from '../../session/app-session';
import { AppBar } from '../../ui/brand-bar';
import { AmberButton } from '../../ui/buttons';
import { Head } from '../../ui/head';
import { OutlinedField } from '../../ui/outlined-field';
import { HANG, color, typeStyle, ui } from '../../ui/theme';

/**
 * G-34 (the web's staff-sign-in, AUTH-31): staff sign in with their phone and the password the owner set. A forgotten
 * password is the owner's to reset, and the screen says so. Its own route, POST /auth/staff/signin.
 */
export function StaffSignInScreen(props: {
  phone: string;
  onPhone: (phone: string) => void;
  password: string;
  onPassword: (password: string) => void;
  busy: boolean;
  error: string | null;
  phoneInvalid: boolean;
  onSignIn: () => void;
  onBack: () => void;
  /** Which field shows as typed in when the screen opens (the comparison draws G-34's password field). */
  initialFocus?: 'phone' | 'password';
}): React.JSX.Element {
  useLanguage();
  const [focus, setFocus] = useState<'phone' | 'password' | null>(props.initialFocus ?? null);
  return (
    <SafeAreaView style={ui.screen} edges={['top', 'bottom']}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <AppBar title={t('staffTitle')} onBack={props.onBack} />
        <Head title={t('staffTitle')} lead={t('staffLead')} under="bar" loose />
        <View style={styles.fieldTop}>
          <OutlinedField
            label={`${t('phone')}${HANG}`}
            focused={focus === 'phone'}
            invalid={props.phoneInvalid}
            value={props.phone}
            onChangeText={props.onPhone}
            onFocus={() => {
              setFocus('phone');
            }}
            onBlur={() => {
              setFocus(null);
            }}
            placeholder="01XXXXXXXXX"
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            maxLength={14}
          />
          <OutlinedField
            label={`${t('password')}${HANG}`}
            focused={focus === 'password'}
            value={props.password}
            onChangeText={props.onPassword}
            onFocus={() => {
              setFocus('password');
            }}
            onBlur={() => {
              setFocus(null);
            }}
            onSubmitEditing={props.onSignIn}
            secureTextEntry
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="go"
            maxLength={PASSWORD_MAX_LENGTH}
            style={styles.secret}
            trailing={<MaterialIcons name="lock" size={20} color={color.onSurfaceVariant} />}
          />
        </View>
        {props.error ? (
          <Text textBreakStrategy="simple" style={styles.error}>
            {props.error}
          </Text>
        ) : null}
        <View style={styles.side}>
          <AmberButton label={`${t('signIn')}${HANG}`} busy={props.busy} onPress={props.onSignIn} />
        </View>
        <Text textBreakStrategy="simple" style={styles.note}>
          {t('staffForgot')}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

/**
 * G-35, G-36 (and C-10's password): the new password with the web's three rules, each turning green as it is met
 * (the web's PasswordRules); সেভ waits until all three pass.
 */
export function PasswordRules(props: { check: PasswordRuleCheck }): React.JSX.Element {
  const rules: [keyof PasswordRuleCheck, string][] = [
    ['length', t('ruleLength', { min: PASSWORD_MIN_LENGTH, max: PASSWORD_MAX_LENGTH })],
    ['digit', t('ruleDigit')],
    ['notPhone', t('ruleNotPhone')],
  ];
  return (
    <View style={styles.rules}>
      {rules.map(([key, label]) => {
        const met = props.check[key];
        return (
          <View key={key} style={styles.rule}>
            <MaterialIcons name="check" size={16} color={met ? MET : color.onSurfaceVariant} />
            <Text
              textBreakStrategy="simple"
              style={[styles.ruleText, { color: met ? MET : color.onSurfaceVariant }]}
            >
              {`${label}${HANG}`}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/** The sketch's met rule (#14521a). */
const MET = '#14521a';

const styles = StyleSheet.create({
  content: { paddingBottom: 24 },
  fieldTop: { paddingTop: 22 },
  secret: { letterSpacing: 3, paddingRight: 32 },
  error: {
    ...typeStyle(13),
    color: color.error,
    paddingHorizontal: 30,
    marginTop: -8,
    marginBottom: 10,
  },
  side: { paddingHorizontal: 16 },
  note: {
    ...typeStyle(13, undefined, 1.5),
    color: color.onSurfaceVariant,
    paddingTop: 14,
    paddingHorizontal: 20,
  },
  rules: { paddingHorizontal: 20, paddingBottom: 14 },
  rule: { flexDirection: 'row', gap: 8, alignItems: 'center', height: 25.65 },
  ruleText: typeStyle(13.5),
});

/** The server's own words when it refused, else the app's general one (API-CONTRACT §2.6). */
export function refusalWords(error: unknown): string {
  const message = (error as { message?: unknown }).message;
  return typeof message === 'string' && message !== '' ? message : t('wrong');
}

/**
 * G-34's flow: the phone checked as the welcome checks it, then POST /auth/staff/signin. A first sign-in, or the first
 * after an owner's reset, goes on to G-35 (`next: 'set-password'`); else the shops.
 */
export function StaffSignIn(props: {
  session: AppSession;
  onSignedIn: (answer: SignedIn) => void;
  onBack: () => void;
}): React.JSX.Element {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [phoneInvalid, setPhoneInvalid] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useBack(props.onBack);
  return (
    <StaffSignInScreen
      phone={phone}
      onPhone={(next) => {
        setPhone(next);
        setPhoneInvalid(false);
        setError(null);
      }}
      password={password}
      onPassword={setPassword}
      busy={busy}
      error={error}
      phoneInvalid={phoneInvalid}
      onBack={props.onBack}
      onSignIn={() => {
        const local = bdMobileNumber(phone);
        setPhoneInvalid(local === null);
        if (local === null) {
          setError(t('badPhone'));
          return;
        }
        setBusy(true);
        setError(null);
        props.session.api
          .post<SignedIn>('/auth/staff/signin', { phone: local, password })
          .then(async (answer) => {
            await props.session.signedIn(answer.csrfToken);
            props.onSignedIn(answer);
          })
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

/** Android's back on a sign-in step goes where the screen's own back does. */
export function useBack(onBack: (() => void) | undefined): void {
  useEffect(() => {
    if (!onBack) return undefined;
    const handler = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => {
      handler.remove();
    };
  }, [onBack]);
}
