import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { t, useLanguage } from '../../i18n';
import { BrandBar } from '../../ui/brand-bar';
import { FilledButton, TextButton } from '../../ui/buttons';
import { Head } from '../../ui/head';
import { OutlinedField } from '../../ui/outlined-field';
import { TermsBox } from '../../ui/terms-box';
import { color, font, typeStyle, ui } from '../../ui/theme';

/**
 * Sketch O-01 (SELLER-APP-DESIGN §3.3, SELLER-APP-PLAN SA-18): one door for a new shop and a returning seller. The
 * phone number, এগিয়ে যান (teal: this screen has no amber), a password instead, the terms box ticked as it opens, and
 * the staff link. The sketch's Google and Facebook rows, with their অথবা lines, are left out until their sign-in is
 * built in the app; the phone field then sits 22px under the heading, as on every other sketched form.
 */
export function WelcomeScreen(props: {
  phone: string;
  onPhone: (phone: string) => void;
  agreed: boolean;
  onAgreed: (agreed: boolean) => void;
  busy: boolean;
  error: string | null;
  phoneInvalid: boolean;
  onGoOn: () => void;
  onUsePassword: () => void;
  onStaff: () => void;
  /** Cloudflare's check (SA-38): out of sight until it wants a tap. */
  humanCheck?: React.ReactNode;
}): React.JSX.Element {
  useLanguage();
  const [focused, setFocused] = useState(false);
  return (
    <SafeAreaView style={ui.screen} edges={['top', 'bottom']}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <BrandBar />
        <Head title={t('welcome')} lead={t('welcomeLead')} />
        <View style={styles.fieldTop}>
          <OutlinedField
            label={t('phone')}
            focused={focused}
            invalid={props.phoneInvalid}
            size={17}
            value={props.phone}
            onChangeText={props.onPhone}
            onFocus={() => {
              setFocused(true);
            }}
            onBlur={() => {
              setFocused(false);
            }}
            onSubmitEditing={props.onGoOn}
            placeholder="01XXXXXXXXX"
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            returnKeyType="go"
            maxLength={14}
          />
        </View>
        {props.error ? (
          <Text textBreakStrategy="simple" style={styles.error}>
            {props.error}
          </Text>
        ) : null}
        <View style={styles.side}>
          <FilledButton
            label={t('goOn')}
            busy={props.busy}
            disabled={!props.agreed}
            onPress={props.onGoOn}
          />
        </View>
        <View style={styles.usePassword}>
          <TextButton label={t('usePassword')} onPress={props.onUsePassword} />
        </View>
        {props.humanCheck}
        <TermsBox agreed={props.agreed} onChange={props.onAgreed} />
        <View style={styles.staff}>
          <TextButton label={t('staffLink')} onPress={props.onStaff} style={styles.staffText} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 24 },
  fieldTop: { paddingTop: 22 },
  error: {
    ...typeStyle(13),
    color: color.error,
    paddingHorizontal: 30,
    marginTop: -8,
    marginBottom: 10,
  },
  side: { paddingHorizontal: 16 },
  usePassword: { marginTop: 6, alignItems: 'center' },
  staff: { marginTop: 8, alignItems: 'center' },
  // The sketch's 13.5px link in a 14px line.
  staffText: { ...typeStyle(13.5, font.semibold), lineHeight: 20.3, color: color.primary },
});
