import { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { localPhone } from '../lib/phone';
import { currentLanguage, setLanguage, t } from '../i18n';
import type { AppSession, SignedIn } from '../session/app-session';
import { MainButton, QuietButton } from '../ui/buttons';
import { useHumanCheck } from '../ui/human-check';
import { color, ui } from '../ui/theme';

type Step =
  { kind: 'phone' } | { kind: 'code'; phone: string; waitS: number } | { kind: 'password' };

/** The server's own words when it refused, else the app's general one (API-CONTRACT §2.6). */
function wordsOf(error: unknown): string {
  const message = (error as { message?: unknown }).message;
  return typeof message === 'string' && message !== '' ? message : t('wrong');
}

/**
 * SELLER-APP-PLAN SA-18, SA-23, SA-38 (sketch O-01, O-02, C-03..C-05): the web's one way in. The phone number, then the
 * code it texts (Android offers it from the SMS: no SMS permission) or a password. A new number goes on to create the
 * shop in the dashboard's own pages. Google comes once its client is set up; Facebook stays hidden until Meta's review.
 */
export function SignInScreen(props: {
  session: AppSession;
  onSignedIn: (answer: SignedIn) => void;
}): React.JSX.Element {
  const { session, onSignedIn } = props;
  const [step, setStep] = useState<Step>({ kind: 'phone' });
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [, setLanguageShown] = useState(currentLanguage());
  const human = useHumanCheck();

  useEffect(() => {
    if (step.kind !== 'code' || step.waitS <= 0) return undefined;
    const timer = setTimeout(() => {
      setStep({ ...step, waitS: step.waitS - 1 });
    }, 1000);
    return () => {
      clearTimeout(timer);
    };
  }, [step]);

  async function run(work: () => Promise<void>): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (failure) {
      setError(wordsOf(failure));
    } finally {
      setBusy(false);
    }
  }

  const sendCode = (to: string): Promise<void> =>
    run(async () => {
      const turnstileToken = await human.next();
      const issued = await session.api.post<{ resendAfterSeconds?: number }>('/auth/phone/code', {
        phone: to,
        ...(turnstileToken ? { turnstileToken } : {}),
      });
      setCode('');
      setStep({ kind: 'code', phone: to, waitS: issued.resendAfterSeconds ?? 60 });
    });

  const finish = async (answer: SignedIn): Promise<void> => {
    await session.signedIn(answer.csrfToken);
    onSignedIn(answer);
  };

  const languageSwitch = (
    <Pressable
      accessibilityRole="button"
      style={styles.language}
      onPress={() => {
        const next = currentLanguage() === 'bn' ? 'en' : 'bn';
        setLanguage(next);
        setLanguageShown(next);
      }}
    >
      <Text style={styles.languageText}>{currentLanguage() === 'bn' ? 'EN' : 'বাং'}</Text>
    </Pressable>
  );

  return (
    <SafeAreaView style={ui.screen}>
      <KeyboardAvoidingView style={styles.fill} behavior="height">
        <ScrollView contentContainerStyle={ui.pad} keyboardShouldPersistTaps="handled">
          <View style={styles.top}>
            <Text style={styles.brand}>lytro</Text>
            {languageSwitch}
          </View>

          {step.kind === 'phone' || step.kind === 'password' ? (
            <>
              <Text style={ui.title}>{t('welcome')}</Text>
              <Text style={ui.lead}>{t('welcomeLead')}</Text>
              <Text style={ui.label}>{t('phone')}</Text>
              <TextInput
                style={ui.input}
                value={phone}
                onChangeText={setPhone}
                placeholder="01XXXXXXXXX"
                keyboardType="phone-pad"
                autoComplete="tel"
                textContentType="telephoneNumber"
                maxLength={14}
              />
            </>
          ) : null}

          {step.kind === 'password' ? (
            <>
              <Text style={ui.label}>{t('password')}</Text>
              <TextInput
                style={ui.input}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoComplete="password"
              />
            </>
          ) : null}

          {step.kind === 'code' ? (
            <>
              <Text style={ui.title}>{t('codeTitle')}</Text>
              <Text style={ui.lead}>
                {t('codeLead')} {step.phone}
              </Text>
              <Text style={ui.label}>{t('code')}</Text>
              <TextInput
                style={[ui.input, styles.code]}
                value={code}
                onChangeText={(value) => {
                  setCode(value.replace(/\D/g, '').slice(0, 6));
                }}
                keyboardType="number-pad"
                autoComplete="sms-otp"
                textContentType="oneTimeCode"
                maxLength={6}
                autoFocus
              />
            </>
          ) : null}

          {error ? <Text style={ui.error}>{error}</Text> : null}
          {step.kind !== 'code' ? human.element : null}

          {step.kind === 'phone' ? (
            <>
              <MainButton
                label={t('goOn')}
                busy={busy}
                onPress={() => {
                  const local = localPhone(phone);
                  if (local === null) setError(t('badPhone'));
                  else void sendCode(local);
                }}
              />
              <QuietButton
                label={t('withPassword')}
                onPress={() => {
                  setError(null);
                  setStep({ kind: 'password' });
                }}
              />
              <Text style={styles.terms}>{t('terms')}</Text>
            </>
          ) : null}

          {step.kind === 'password' ? (
            <>
              <MainButton
                label={t('signIn')}
                busy={busy}
                onPress={() => {
                  const local = localPhone(phone);
                  if (local === null) {
                    setError(t('badPhone'));
                    return;
                  }
                  void run(async () => {
                    await finish(
                      await session.api.post<SignedIn>('/auth/signin', { phone: local, password }),
                    );
                  });
                }}
              />
              <QuietButton
                label={t('withCode')}
                onPress={() => {
                  setError(null);
                  setStep({ kind: 'phone' });
                }}
              />
            </>
          ) : null}

          {step.kind === 'code' ? (
            <>
              <MainButton
                label={t('signIn')}
                busy={busy}
                disabled={code.length < 6}
                onPress={() => {
                  void run(async () => {
                    await finish(
                      await session.api.post<SignedIn>('/auth/phone/verify', {
                        phone: step.phone,
                        code,
                      }),
                    );
                  });
                }}
              />
              {step.waitS > 0 ? (
                <Text style={styles.wait}>{t('resendIn', { s: step.waitS })}</Text>
              ) : (
                <QuietButton
                  label={t('resend')}
                  onPress={() => {
                    void sendCode(step.phone);
                  }}
                />
              )}
              {human.element}
            </>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { fontSize: 26, fontWeight: '800', color: color.primary },
  language: {
    borderWidth: 1,
    borderColor: color.outlineVariant,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  languageText: { fontSize: 14, fontWeight: '600', color: color.onSurfaceVariant },
  code: { letterSpacing: 8, fontSize: 24 },
  terms: { fontSize: 13, lineHeight: 19, color: color.onSurfaceVariant, textAlign: 'center' },
  wait: { fontSize: 14, color: color.onSurfaceVariant, textAlign: 'center', paddingVertical: 12 },
});
