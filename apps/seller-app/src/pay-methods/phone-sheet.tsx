import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { failureOf, useHub, type Failure } from '../hub/hub-context';
import { ErrorNote } from '../hub/ui/failure';
import { Field } from '../hub/ui/field';
import { Btn, Sheet, T } from '../hub/ui/kit';
import { CODE_LENGTH, CodeBoxes } from '../ui/code-boxes';
import { color } from '../ui/theme';
import { PayMethodsApi } from './pay-methods-api';
import { phoneLocal, phoneSentTo, phoneToSend, phoneTyped } from './rules';
import { pw } from './words';

/** Where the sheet is: the number, the code sent to it, or the number refused as another account's. */
export type PhoneStep =
  | { kind: 'phone' }
  | { kind: 'code'; phone: string; minutes: number }
  | { kind: 'taken'; phone: string };

/** Seconds left of a wait started at `seconds` (0 once over); starts again whenever `round` changes. */
function useCountdown(seconds: number, round: number): number {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    setLeft(seconds);
    if (seconds <= 0) return undefined;
    const started = Date.now();
    const every = setInterval(() => {
      const rest = Math.max(0, seconds - Math.floor((Date.now() - started) / 1000));
      setLeft(rest);
      if (rest === 0) clearInterval(every);
    }, 500);
    return () => {
      clearInterval(every);
    };
  }, [seconds, round]);
  return left;
}

/**
 * The owner's phone (F-11; the web's payment-methods/phone-sheet, `sh-pm33-phone`, `sh-pm33-code`, `sh-pm33-taken`):
 * the number, its code, and a number on another account refused, offering another. The code is Lytro's cost. Resend
 * once its wait is over. Payment methods (F-10), SMS (O-25) and the ways to sign in (O-26) open the same sheet, with
 * their own title and lead; `onAdded` tells them once the number is on the account.
 */
export function PhoneSheet(props: {
  open: boolean;
  onClose: () => void;
  /** The title (default F-11's "ফোন নম্বর ভেরিফাই করুন"; O-25 and O-26 pass "ফোন নম্বর দিন"). */
  title?: string;
  /** The lead under the title (default F-11's built words). */
  lead?: string;
  /** The phone is verified and on the account (the server's answer). */
  onAdded: (phone: string) => void;
}): React.JSX.Element {
  const hub = useHub();
  const api = useMemo(() => new PayMethodsApi(hub.client), [hub.client]);
  const [typed, setTyped] = useState('');
  const [typedError, setTypedError] = useState<string | null>(null);
  const [step, setStep] = useState<PhoneStep>({ kind: 'phone' });
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [wait, setWait] = useState({ seconds: 0, round: 0 });
  const resendIn = useCountdown(wait.seconds, wait.round);
  const { open } = props;

  // Each opening starts from the number.
  useEffect(() => {
    if (!open) return;
    setTyped('');
    setTypedError(null);
    setStep({ kind: 'phone' });
    setCode('');
    setFailure(null);
    setCodeError(null);
  }, [open]);

  const send = (phone: string): void => {
    setBusy(true);
    setFailure(null);
    api
      .requestPhoneCode(phone)
      .then((issued) => {
        setCode('');
        setCodeError(null);
        setStep({ kind: 'code', phone, minutes: Math.ceil(issued.expiresInSeconds / 60) });
        setWait((was) => ({ seconds: issued.resendAfterSeconds, round: was.round + 1 }));
      })
      .catch((error: unknown) => {
        setFailure(failureOf(error));
      })
      .finally(() => {
        setBusy(false);
      });
  };

  const verify = (phone: string): void => {
    setBusy(true);
    setCodeError(null);
    setFailure(null);
    api
      .verifyPhone(phone, code)
      .then(() => {
        // The account's phone changed: `/me` (and with it the owner's SMS phone) is read again, as the web does.
        void hub.reloadMe();
        props.onAdded(phone);
        props.onClose();
      })
      .catch((error: unknown) => {
        const failed = failureOf(error);
        if (failed.code === 'conflict') setStep({ kind: 'taken', phone });
        else if (failed.offline) setFailure(failed);
        else setCodeError(failed.text);
      })
      .finally(() => {
        setBusy(false);
      });
  };

  const startAgain = (): void => {
    setStep({ kind: 'phone' });
    setTyped('');
    setCode('');
    setCodeError(null);
    setFailure(null);
  };

  return (
    <PhoneSheetBody
      open={open}
      onClose={props.onClose}
      {...(props.title !== undefined ? { title: props.title } : {})}
      {...(props.lead !== undefined ? { lead: props.lead } : {})}
      step={step}
      typed={typed}
      typedError={typedError}
      onTyped={(text) => {
        setTyped(phoneTyped(text));
        setTypedError(null);
      }}
      code={code}
      onCode={setCode}
      codeError={codeError}
      resendIn={resendIn}
      busy={busy}
      failure={failure}
      onSend={() => {
        const phone = phoneToSend(typed);
        if (phone === null) {
          setTypedError(pw('invalidPhone'));
          return;
        }
        setTypedError(null);
        send(phone);
      }}
      onVerify={() => {
        if (step.kind === 'code') verify(step.phone);
      }}
      onResend={() => {
        if (step.kind === 'code') send(step.phone);
      }}
      onOther={startAgain}
    />
  );
}

/** The sheet as drawn (F-11, and the code and the refusal after it), from what it is given. */
export function PhoneSheetBody(props: {
  open: boolean;
  onClose: () => void;
  title?: string;
  lead?: string;
  step: PhoneStep;
  typed: string;
  typedError: string | null;
  onTyped: (text: string) => void;
  code: string;
  onCode: (code: string) => void;
  codeError: string | null;
  resendIn: number;
  busy: boolean;
  failure: Failure | null;
  onSend: () => void;
  onVerify: () => void;
  onResend: () => void;
  onOther: () => void;
  /** The preview build: the field drawn focused, as the sketch draws it. */
  focusLook?: boolean;
}): React.JSX.Element {
  const { step } = props;
  if (step.kind === 'code') {
    return (
      <Sheet
        open={props.open}
        onClose={props.onClose}
        title={pw('codeTitle')}
        sub={pw('codeLead', { phone: phoneSentTo(step.phone) })}
      >
        <View style={styles.boxes}>
          <CodeBoxes
            value={props.code}
            onChange={props.onCode}
            label={pw('codeTitle')}
            disabled={props.busy}
            autoFocus
          />
        </View>
        <T
          size={13}
          color={props.codeError ? color.error : color.onSurfaceVariant}
          style={styles.valid}
        >
          {props.codeError ?? pw('codeValid', { minutes: step.minutes })}
        </T>
        <View style={styles.links}>
          {props.resendIn > 0 ? (
            <T size={13} color={color.onSurfaceVariant}>
              {pw('resendIn', { s: props.resendIn })}
            </T>
          ) : (
            <Pressable accessibilityRole="button" hitSlop={8} onPress={props.onResend}>
              <T size={13} weight={600} color={color.primary}>
                {pw('resend')}
              </T>
            </Pressable>
          )}
          <Pressable accessibilityRole="button" hitSlop={8} onPress={props.onOther}>
            <T size={13} weight={600} color={color.primary}>
              {pw('phoneOther')}
            </T>
          </Pressable>
        </View>
        <ErrorNote failure={props.failure} saving={false} />
        <View style={styles.foot}>
          <Btn
            label={pw('codeSubmit')}
            busy={props.busy}
            disabled={props.code.length < CODE_LENGTH}
            onPress={props.onVerify}
          />
        </View>
      </Sheet>
    );
  }
  if (step.kind === 'taken') {
    return (
      <Sheet open={props.open} onClose={props.onClose} title={props.title ?? pw('phoneTitle')}>
        <Field
          label={pw('phoneLabel')}
          value={phoneLocal(step.phone)}
          readOnly
          labelBg={color.surfaceLowest}
          error={pw('phoneTaken')}
          style={{ marginTop: 8 }}
        />
        <View style={styles.footTight}>
          <Btn label={pw('phoneOther')} onPress={props.onOther} />
        </View>
      </Sheet>
    );
  }
  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={props.title ?? pw('phoneTitle')}
      sub={props.lead ?? pw('phoneLead')}
    >
      <Field
        label={pw('phoneLabel')}
        value={props.typed}
        onChange={props.onTyped}
        keyboard="phone-pad"
        placeholder="01XXXXXXXXX"
        labelBg={color.surfaceLowest}
        {...(props.focusLook ? { focusLook: true } : {})}
        {...(props.typedError ? { error: props.typedError } : {})}
      />
      <ErrorNote failure={props.failure} saving={false} />
      <View style={styles.footTight}>
        <Btn label={pw('phoneSend')} busy={props.busy} onPress={props.onSend} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  boxes: { marginTop: 6 },
  valid: { textAlign: 'center', marginTop: 12, paddingHorizontal: 20 },
  links: { flexDirection: 'row', justifyContent: 'center', gap: 16, marginTop: 10 },
  foot: { paddingHorizontal: 16, paddingTop: 14 },
  // F-11: the button right under the field's own 14dp, as `padding:0 16px` draws it.
  footTight: { paddingHorizontal: 16 },
});
