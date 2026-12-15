import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../ui/text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { t, useLanguage } from '../../i18n';
import { BrandBar } from '../../ui/brand-bar';
import { TextButton } from '../../ui/buttons';
import { CodeBoxes } from '../../ui/code-boxes';
import { Head } from '../../ui/head';
import { color, font, typeStyle, ui } from '../../ui/theme';

/**
 * Sketch O-02 (SELLER-APP-PLAN SA-23): the code texted to the number. Six boxes, filled from the keyboard's SMS
 * suggestion in one tap; the sixth digit signs in, with no button. How long the code works, when it can be sent again,
 * and অন্য নম্বর দিন back to the number.
 */
export function CodeScreen(props: {
  phone: string;
  code: string;
  onCode: (code: string) => void;
  /** Seconds until it can be sent again; 0 shows the link. */
  resendIn: number;
  /** The code's life in minutes, as the server set it; 0 once it has run out. */
  minutes: number;
  expired: boolean;
  busy: boolean;
  error: string | null;
  onResend: () => void;
  onOtherNumber: () => void;
  autoFocus?: boolean;
  humanCheck?: React.ReactNode;
  /** E2: the reset code's title ("রিসেট কোড দিন") in place of the sign-in's. */
  title?: string;
}): React.JSX.Element {
  useLanguage();
  const note = props.error ?? (props.expired ? t('codeExpired') : null);
  return (
    <SafeAreaView style={ui.screen} edges={['top', 'bottom']}>
      <ScrollView keyboardShouldPersistTaps="handled">
        <BrandBar onBack={props.onOtherNumber} step={1} />
        <Head title={props.title ?? t('codeTitle')} lead={t('codeLead', { phone: props.phone })} />
        <View style={styles.boxes}>
          <CodeBoxes
            value={props.code}
            onChange={props.onCode}
            label={t('codeTitle')}
            disabled={props.busy}
            autoFocus={props.autoFocus}
          />
        </View>
        <Text textBreakStrategy="simple" style={[styles.valid, note ? styles.wrong : null]}>
          {note ?? t('codeValid', { minutes: props.minutes })}
        </Text>
        <View style={styles.links}>
          {props.resendIn > 0 ? (
            <Text textBreakStrategy="simple" style={styles.wait}>
              {t('resendIn', { s: props.resendIn })}
            </Text>
          ) : (
            <TextButton label={t('resend')} onPress={props.onResend} style={styles.link} />
          )}
          <TextButton label={t('otherNumber')} onPress={props.onOtherNumber} style={styles.link} />
        </View>
        {props.humanCheck}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  boxes: { marginTop: 26 },
  valid: { ...typeStyle(13), color: color.onSurfaceVariant, textAlign: 'center', marginTop: 14 },
  wrong: { color: color.error, paddingHorizontal: 20 },
  links: { flexDirection: 'row', justifyContent: 'center', gap: 16, marginTop: 10 },
  wait: { ...typeStyle(13.5), color: color.onSurfaceVariant },
  link: { ...typeStyle(13.5, font.semibold), color: color.primary },
});
