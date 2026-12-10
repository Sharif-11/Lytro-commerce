import { bdMobileNumber } from '@lytronix/validators/common';
import { useCallback, useEffect, useState } from 'react';
import { BackHandler } from 'react-native';
import { googleOnPhone, signInWithGoogle } from '../../../modules/lytro-google/src';
import { FACEBOOK_SIGN_IN } from '../../config';
import { t } from '../../i18n';
import type { AppSession, SignedIn } from '../../session/app-session';
import { CODE_LENGTH } from '../../ui/code-boxes';
import { useHumanCheck } from '../../ui/human-check';
import { CodeScreen } from './code';
import { PasswordScreen } from './password';
import { WelcomeScreen } from './welcome';
import { liveWays } from './welcome-layout';

/** What POST /auth/phone/code answers (the web's useRequestSigninCode). */
interface CodeIssued {
  expiresInSeconds?: number;
  resendAfterSeconds?: number;
}

/**
 * What GET /auth/providers answers: the sign-in providers switched on, and the web client ID the app's Google sign-in
 * asks Google for, set only once the owner's Android client is registered (null: the Google row stays hidden).
 */
interface Providers {
  providers: string[];
  appGoogleClientId?: string | null;
}

type Step =
  | { kind: 'welcome' }
  | { kind: 'code'; phone: string; expiresAt: number; resendAt: number; minutes: number }
  | { kind: 'password' };

/** The server's own words when it refused, else the app's general one (API-CONTRACT §2.6). */
function wordsOf(error: unknown): string {
  const message = (error as { message?: unknown }).message;
  return typeof message === 'string' && message !== '' ? message : t('wrong');
}

/** Whole seconds left until a moment, never below 0. */
function secondsUntil(at: number, now: number): number {
  return Math.max(0, Math.ceil((at - now) / 1000));
}

/**
 * SELLER-APP-PLAN SA-18, SA-23, SA-38: the web's one way in, drawn as sketch O-01b (O-01c while typing), O-02 and C-05.
 * The phone number, then the code it texts (filled from the SMS by the keyboard) or a password; Google too once the
 * server names its client for the app (O-01d). A new number goes on to create the shop
 * in the dashboard's own pages; a staff member signs in on the web's staff page, and a forgotten password is reset on
 * the web's own, both inside the app.
 */
export function SignInScreen(props: {
  session: AppSession;
  onSignedIn: (answer: SignedIn) => void;
  /** A dashboard page to show inside the app: the staff sign-in, the password reset. */
  onWebPage: (path: string) => void;
}): React.JSX.Element {
  const { session, onSignedIn, onWebPage } = props;
  const [step, setStep] = useState<Step>({ kind: 'welcome' });
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [agreed, setAgreed] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [phoneInvalid, setPhoneInvalid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const human = useHumanCheck();
  const [providers, setProviders] = useState<Providers | null>(null);
  const [googleFailed, setGoogleFailed] = useState(false);
  // Which button shows the wait: the phone's এগিয়ে যান, or the Google row while its sheet and the server answer.
  const [googleBusy, setGoogleBusy] = useState(false);

  // O-01d: which other ways in are live. Offline or refused, none: the phone is always there.
  useEffect(() => {
    let current = true;
    session.api
      .get<Providers>('/auth/providers')
      .then((answer) => {
        if (current) setProviders(answer);
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [session]);
  const googleClientId = providers?.appGoogleClientId ?? null;
  const live = liveWays({
    googleClientId,
    googleOnPhone,
    googleFailed,
    facebookListed: providers?.providers.includes('facebook') ?? false,
    facebookSwitch: FACEBOOK_SIGN_IN,
  });

  // The code screen's two clocks: until it can be sent again, and until it stops working.
  useEffect(() => {
    if (step.kind !== 'code') return undefined;
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => {
      clearInterval(timer);
    };
  }, [step.kind]);

  const toWelcome = useCallback(() => {
    setError(null);
    setCode('');
    setStep({ kind: 'welcome' });
  }, []);

  useEffect(() => {
    if (step.kind === 'welcome') return undefined;
    const handler = BackHandler.addEventListener('hardwareBackPress', () => {
      toWelcome();
      return true;
    });
    return () => {
      handler.remove();
    };
  }, [step.kind, toWelcome]);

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

  /** The typed number as the server takes it, or null with the field marked. */
  function readPhone(): string | null {
    const local = bdMobileNumber(phone);
    setPhoneInvalid(local === null);
    setError(local === null ? t('badPhone') : null);
    return local;
  }

  const sendCode = (to: string): Promise<void> =>
    run(async () => {
      const turnstileToken = await human.next();
      const issued = await session.api.post<CodeIssued>('/auth/phone/code', {
        phone: to,
        ...(turnstileToken ? { turnstileToken } : {}),
      });
      const at = Date.now();
      const expiresIn = issued.expiresInSeconds ?? 600;
      setNow(at);
      setCode('');
      setStep({
        kind: 'code',
        phone: to,
        expiresAt: at + expiresIn * 1000,
        resendAt: at + (issued.resendAfterSeconds ?? 60) * 1000,
        minutes: Math.ceil(expiresIn / 60),
      });
    });

  const finish = async (answer: SignedIn): Promise<void> => {
    await session.signedIn(answer.csrfToken);
    onSignedIn(answer);
  };

  /**
   * O-01d, O-03: Google's own account sheet, for a one-time nonce the server issued, then the server checks the ID token
   * and signs the account in as the web's Google sign-in does (no phone step after it). The sheet failing for any reason
   * but the seller's own cancel (the owner's Android client not registered yet, say) shows the web's words and hides
   * the row for this session, so the phone is the way in.
   */
  const google = async (clientId: string): Promise<void> => {
    setGoogleBusy(true);
    try {
      await run(async () => {
        const { nonce } = await session.api.post<{ nonce: string }>('/auth/google/nonce');
        const answer = await signInWithGoogle(clientId, nonce);
        if (answer.outcome === 'cancelled') return;
        if (answer.outcome !== 'token') {
          setGoogleFailed(true);
          throw new Error(t('googleNotConfirmed'));
        }
        await finish(
          await session.api.post<SignedIn>('/auth/google/id-token', { idToken: answer.idToken }),
        );
      });
    } finally {
      setGoogleBusy(false);
    }
  };

  if (step.kind === 'code') {
    const expired = secondsUntil(step.expiresAt, now) === 0;
    return (
      <CodeScreen
        phone={step.phone}
        code={code}
        onCode={(next) => {
          setCode(next);
          setError(null);
          if (next.length !== CODE_LENGTH || busy || expired) return;
          void run(async () => {
            try {
              await finish(
                await session.api.post<SignedIn>('/auth/phone/verify', {
                  phone: step.phone,
                  code: next,
                }),
              );
            } catch (failure) {
              setCode('');
              throw failure;
            }
          });
        }}
        resendIn={secondsUntil(step.resendAt, now)}
        minutes={step.minutes}
        expired={expired}
        busy={busy}
        error={error}
        onResend={() => {
          void sendCode(step.phone);
        }}
        onOtherNumber={toWelcome}
        autoFocus
        humanCheck={human.element}
      />
    );
  }

  if (step.kind === 'password') {
    return (
      <PasswordScreen
        phone={phone}
        onPhone={(next) => {
          setPhone(next);
          setPhoneInvalid(false);
        }}
        password={password}
        onPassword={setPassword}
        busy={busy}
        error={error}
        phoneInvalid={phoneInvalid}
        onSignIn={() => {
          const local = readPhone();
          if (local === null) return;
          void run(async () => {
            await finish(
              await session.api.post<SignedIn>('/auth/signin', { phone: local, password }),
            );
          });
        }}
        onForgot={() => {
          onWebPage('/forgot-password');
        }}
        onUseCode={toWelcome}
      />
    );
  }

  return (
    <WelcomeScreen
      phone={phone}
      onPhone={(next) => {
        setPhone(next);
        setPhoneInvalid(false);
        setError(null);
      }}
      agreed={agreed}
      onAgreed={setAgreed}
      busy={busy && !googleBusy}
      googleBusy={googleBusy}
      error={error}
      phoneInvalid={phoneInvalid}
      onGoOn={() => {
        if (!agreed) return;
        const local = readPhone();
        if (local !== null) void sendCode(local);
      }}
      onUsePassword={() => {
        setError(null);
        setPhoneInvalid(false);
        setStep({ kind: 'password' });
      }}
      onStaff={() => {
        onWebPage('/staff-sign-in');
      }}
      live={live}
      onGoogle={
        googleClientId === null
          ? undefined
          : () => {
              if (agreed && !busy) void google(googleClientId);
            }
      }
      // O-01d's Facebook row is built and off (config.ts FACEBOOK_SIGN_IN): O-04's hand-off comes with Meta.
      humanCheck={human.element}
    />
  );
}
