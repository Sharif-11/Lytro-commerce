import { MaterialIcons } from '@expo/vector-icons';
import { PASSWORD_MAX_LENGTH } from '@lytronix/validators/common';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../ui/text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { t, useLanguage } from '../../i18n';
import { AppBar } from '../../ui/brand-bar';
import { AmberButton, TextButton } from '../../ui/buttons';
import { Head } from '../../ui/head';
import { OutlinedField } from '../../ui/outlined-field';
import { color, typeStyle, ui } from '../../ui/theme';

/**
 * Sketch C-05: sign-in with the phone number and a password, the web's other way in. লগইন করুন is the screen's one
 * main action, so it is amber; পাসওয়ার্ড ভুলে গেছেন? opens the web's reset, কোড দিয়ে লগইন goes back to the code.
 */
export function PasswordScreen(props: {
  phone: string;
  onPhone: (phone: string) => void;
  password: string;
  onPassword: (password: string) => void;
  busy: boolean;
  error: string | null;
  phoneInvalid: boolean;
  onSignIn: () => void;
  onForgot: () => void;
  onUseCode: () => void;
  /** Which field shows as typed in when the screen opens (the comparison draws C-05's password field). */
  initialFocus?: 'phone' | 'password';
}): React.JSX.Element {
  useLanguage();
  const [focus, setFocus] = useState<'phone' | 'password' | null>(props.initialFocus ?? null);
  return (
    <SafeAreaView style={ui.screen} edges={['top', 'bottom']}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <AppBar title={t('signIn')} onBack={props.onUseCode} />
        <Head title={t('passwordTitle')} lead={t('passwordLead')} under="bar" />
        <View style={styles.fieldTop}>
          <OutlinedField
            label={t('phone')}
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
            label={t('password')}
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
        <View style={styles.forgot}>
          <TextButton label={t('forgotPassword')} onPress={props.onForgot} />
        </View>
        <View style={styles.side}>
          <AmberButton label={t('signIn')} busy={props.busy} onPress={props.onSignIn} />
        </View>
        <View style={styles.useCode}>
          <TextButton label={t('useCode')} onPress={props.onUseCode} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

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
  forgot: { paddingHorizontal: 20, paddingBottom: 16, alignItems: 'flex-end' },
  side: { paddingHorizontal: 16 },
  useCode: { marginTop: 10, alignItems: 'center' },
});
