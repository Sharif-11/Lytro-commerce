import { bdMobileNumber } from '@lytronix/validators/common';
import { useEffect, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../ui/text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { t, useLanguage } from '../../i18n';
import type { AppSession, SignedIn } from '../../session/app-session';
import { AppBar } from '../../ui/brand-bar';
import { AmberButton } from '../../ui/buttons';
import { CODE_LENGTH } from '../../ui/code-boxes';
import { Head } from '../../ui/head';
import { useHumanCheck } from '../../ui/human-check';
import { OutlinedField } from '../../ui/outlined-field';
import { HANG, color, typeStyle, ui } from '../../ui/theme';
import { CodeScreen } from './code';

/** What POST /auth/forgot-password answers (the web's CodeIssued). */
interface CodeIssued {
  expiresInSeconds?: number;
  resendAfterSeconds?: number;
}

/** The server's own words when it refused, else the app's general one (API-CONTRACT §2.6). */
function wordsOf(error: unknown): string {
  const message = (error as { message?: unknown }).message;
  return typeof message === 'string' && message !== '' ? message : t('wrong');
}

/**
 * C-06 (the web's forgot-password, AUTH-17): the phone number, then the reset code (the web's forgot-password/verify,
 * AUTH-18, drawn as O-02 with its own title). The answer is the same whether or not the number has an account. A right
 * code opens a session that must set a password (AUTH-19): `onVerified` goes on to G-36.
 */
export function ForgotFlow(props: {
  session: AppSession;
  onVerified: (answer: SignedIn) => void;
  onBack: () => void;
}): React.JSX.Element {
  const { session } = props;
  const human = useHumanCheck();
  const [phone, setPhone] = useState('');
  const [phoneInvalid, setPhoneInvalid] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<{
    phone: string;
    expiresAt: number;
    resendAt: number;
    minutes: number;
  } | null>(null);
  const [code, setCode] = useState('');
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (sent === null) return undefined;
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => {
      clearInterval(timer);
    };
  }, [sent]);

  useEffect(() => {
    const handler = BackHandler.addEventListener('hardwareBackPress', () => {
      if (sent !== null) {
        setSent(null);
        setCode('');
        setError(null);
      } else props.onBack();
      return true;
    });
    return () => {
      handler.remove();
    };
  }, [sent, props]);

  const send = (to: string, again: boolean): void => {
    setBusy(true);
    setError(null);
    void (async () => {
      try {
        const turnstileToken = await human.next();
        const issued = await session.api.post<CodeIssued>(
          again ? '/auth/forgot-password/resend' : '/auth/forgot-password',
          { phone: to, ...(turnstileToken ? { turnstileToken } : {}) },
        );
        const at = Date.now();
        const expiresIn = issued.expiresInSeconds ?? 600;
        setNow(at);
        setCode('');
        setSent({
          phone: to,
          expiresAt: at + expiresIn * 1000,
          resendAt: at + (issued.resendAfterSeconds ?? 60) * 1000,
          minutes: Math.ceil(expiresIn / 60),
        });
      } catch (failure) {
        setError(wordsOf(failure));
      } finally {
        setBusy(false);
      }
    })();
  };

  if (sent !== null) {
    const left = (at: number): number => Math.max(0, Math.ceil((at - now) / 1000));
    const expired = left(sent.expiresAt) === 0;
    return (
      <CodeScreen
        title={t('resetCode')}
        phone={sent.phone}
        code={code}
        onCode={(next) => {
          setCode(next);
          setError(null);
          if (next.length !== CODE_LENGTH || busy || expired) return;
          setBusy(true);
          session.api
            .post<SignedIn>('/auth/forgot-password/verify', { phone: sent.phone, code: next })
            .then(async (answer) => {
              await session.signedIn(answer.csrfToken);
              props.onVerified(answer);
            })
            .catch((failure: unknown) => {
              setCode('');
              setError(wordsOf(failure));
            })
            .finally(() => {
              setBusy(false);
            });
        }}
        resendIn={left(sent.resendAt)}
        minutes={sent.minutes}
        expired={expired}
        busy={busy}
        error={error}
        onResend={() => {
          send(sent.phone, true);
        }}
        onOtherNumber={() => {
          setSent(null);
          setCode('');
          setError(null);
        }}
        autoFocus
        humanCheck={human.element}
      />
    );
  }

  return (
    <ForgotScreen
      phone={phone}
      onPhone={(next) => {
        setPhone(next);
        setPhoneInvalid(false);
        setError(null);
      }}
      phoneInvalid={phoneInvalid}
      busy={busy}
      error={error}
      onSend={() => {
        const local = bdMobileNumber(phone);
        setPhoneInvalid(local === null);
        if (local === null) {
          setError(t('badPhone'));
          return;
        }
        send(local, false);
      }}
      onBack={props.onBack}
      humanCheck={human.element}
    />
  );
}

/** C-06 as drawn: the phone, রিসেট কোড পাঠান, and the web's line on what happens next. */
export function ForgotScreen(props: {
  phone: string;
  onPhone: (phone: string) => void;
  phoneInvalid: boolean;
  busy: boolean;
  error: string | null;
  onSend: () => void;
  onBack: () => void;
  humanCheck?: React.ReactNode;
  /** The preview draws the field as typed in, as the sketch does. */
  focused?: boolean;
}): React.JSX.Element {
  useLanguage();
  const [focus, setFocus] = useState(props.focused === true);
  return (
    <SafeAreaView style={ui.screen} edges={['top', 'bottom']}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <AppBar title={t('resetBar')} onBack={props.onBack} />
        <Head title={t('resetTitle')} lead={t('resetLead')} under="bar" />
        <View style={styles.fieldTop}>
          <OutlinedField
            label={`${t('phone')}${HANG}`}
            focused={focus}
            invalid={props.phoneInvalid}
            value={props.phone}
            onChangeText={props.onPhone}
            onFocus={() => {
              setFocus(true);
            }}
            onBlur={() => {
              setFocus(props.focused === true);
            }}
            onSubmitEditing={props.onSend}
            placeholder="01XXXXXXXXX"
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            maxLength={14}
            size={18}
          />
        </View>
        {props.error ? (
          <Text textBreakStrategy="simple" style={styles.error}>
            {props.error}
          </Text>
        ) : null}
        <View style={styles.side}>
          <AmberButton
            label={`${t('resetSend')}${HANG}`}
            busy={props.busy}
            onPress={props.onSend}
          />
        </View>
        <Text textBreakStrategy="simple" style={styles.note}>
          {t('resetSame')}
        </Text>
        {props.humanCheck}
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
  note: {
    ...typeStyle(13, undefined, 1.5),
    color: color.onSurfaceVariant,
    paddingTop: 14,
    paddingHorizontal: 20,
  },
});
