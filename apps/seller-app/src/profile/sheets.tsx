import { NAME_MAX_LENGTH } from '@lytronix/validators/common';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { failureOf, type Failure } from '../hub/hub-context';
import { TextButton } from '../hub/ui/dialog';
import { ErrorNote } from '../hub/ui/failure';
import { Field } from '../hub/ui/field';
import { Btn, Choice, Sheet, T } from '../hub/ui/kit';
import { color } from '../ui/theme';
import { CodeBoxes } from '../ui/code-boxes';
import type { ProfileApi } from './profile-api';
import {
  checkPassword,
  codeReady,
  EMAIL_MAX_LENGTH,
  emailReady,
  languageName,
  passwordReady,
} from './rules';
import { PasswordRules, SecretField, SheetLine } from './ui';
import { pw } from './words';

/**
 * Change password (AUTH-20, the web's ChangePasswordSheet): the current one, the new one twice with its rules ticking
 * as typed, and that every other device signs out. A staff sign-in changes the shop's password for them (TEN-31) and,
 * forgotten, asks the owner. The values stay in this sheet until sent, and are cleared whenever it opens.
 */
export function PasswordSheet(props: {
  open: boolean;
  staff: boolean;
  api: ProfileApi;
  onClose: () => void;
  onChanged: () => void;
}): React.JSX.Element {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [mismatch, setMismatch] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  useEffect(() => {
    if (!props.open) return;
    setCurrent('');
    setNext('');
    setAgain('');
    setMismatch(false);
    setFailure(null);
  }, [props.open]);
  const save = (): void => {
    if (next !== again) {
      setMismatch(true);
      return;
    }
    setMismatch(false);
    setBusy(true);
    setFailure(null);
    props.api
      .changePassword(props.staff, { currentPassword: current, newPassword: next })
      .then(() => {
        setCurrent('');
        setNext('');
        setAgain('');
        props.onChanged();
      })
      .catch((error: unknown) => {
        setFailure(failureOf(error));
      })
      .finally(() => {
        setBusy(false);
      });
  };
  return (
    <Sheet open={props.open} onClose={props.onClose} title={pw('chpwTitle')} scroll>
      <SecretField
        label={pw('pwCurrent')}
        value={current}
        onChange={setCurrent}
        autoComplete="current-password"
      />
      {props.staff ? <SheetLine>{pw('staffForgot')}</SheetLine> : null}
      <SecretField
        label={pw('pwNew')}
        value={next}
        onChange={setNext}
        placeholder={pw('pwPh')}
        autoComplete="new-password"
      />
      <SecretField
        label={pw('pwAgain')}
        value={again}
        onChange={setAgain}
        autoComplete="new-password"
        {...(mismatch ? { error: pw('pwMismatch') } : {})}
      />
      <PasswordRules check={checkPassword(next)} />
      <SheetLine>{pw('pwOthersOut')}</SheetLine>
      <ErrorNote failure={failure} saving={false} />
      <View style={styles.foot}>
        <Btn
          label={pw('pwSave')}
          onPress={save}
          busy={busy}
          disabled={!passwordReady(current, next)}
        />
      </View>
    </Sheet>
  );
}

/** F-36's নাম (the polish): the person's own name in this shop, which the menu's card shows. 1 to 60 characters. */
export function NameSheet(props: {
  open: boolean;
  name: string | null;
  api: ProfileApi;
  onClose: () => void;
  onSaved: (name: string) => void;
}): React.JSX.Element {
  const [name, setName] = useState(props.name ?? '');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  useEffect(() => {
    if (!props.open) return;
    setName(props.name ?? '');
    setFailure(null);
  }, [props.open]);
  const typed = name.trim();
  const save = (): void => {
    setBusy(true);
    setFailure(null);
    props.api
      .rename(typed)
      .then((saved) => {
        props.onSaved(saved.name);
      })
      .catch((error: unknown) => {
        setFailure(failureOf(error));
      })
      .finally(() => {
        setBusy(false);
      });
  };
  return (
    <Sheet open={props.open} onClose={props.onClose} title={pw('nameTitle')}>
      <Field label={pw('yourName')} value={name} onChange={setName} max={NAME_MAX_LENGTH} />
      <ErrorNote failure={failure} />
      <View style={styles.foot}>
        <Btn
          label={pw('save')}
          onPress={save}
          busy={busy}
          disabled={typed === '' || typed === (props.name ?? '')}
        />
      </View>
    </Sheet>
  );
}

/**
 * Add an email (AUTH-26, the web's AddEmailSheet): the address, then the six-digit code sent to it, with আবার পাঠান
 * once its wait is over. An address on another account is refused with the server's own words.
 */
export function EmailSheet(props: {
  open: boolean;
  api: ProfileApi;
  onClose: () => void;
  onAdded: (email: string) => void;
}): React.JSX.Element {
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  useEffect(() => {
    if (!props.open) return;
    setEmail('');
    setSentTo(null);
    setCode('');
    setFailure(null);
  }, [props.open]);
  useEffect(() => {
    if (wait <= 0) return undefined;
    const timer = setTimeout(() => {
      setWait((left) => left - 1);
    }, 1000);
    return () => {
      clearTimeout(timer);
    };
  }, [wait]);
  const send = (value: string): void => {
    setBusy(true);
    setFailure(null);
    props.api
      .requestCode('email', value)
      .then((issued) => {
        setSentTo(value);
        setCode('');
        setWait(issued.resendAfterSeconds);
      })
      .catch((error: unknown) => {
        setFailure(failureOf(error));
      })
      .finally(() => {
        setBusy(false);
      });
  };
  const verify = (): void => {
    if (sentTo === null) return;
    setBusy(true);
    setFailure(null);
    props.api
      .verify('email', sentTo, code)
      .then(() => {
        props.onAdded(sentTo);
      })
      .catch((error: unknown) => {
        setFailure(failureOf(error));
      })
      .finally(() => {
        setBusy(false);
      });
  };
  if (sentTo !== null)
    return (
      <Sheet
        open={props.open}
        onClose={props.onClose}
        title={pw('codeTitle')}
        sub={pw('codeLead', { email: sentTo })}
      >
        <CodeBoxes label={pw('codeTitle')} value={code} onChange={setCode} autoFocus />
        <SheetLine top={12}>{pw('codeValid')}</SheetLine>
        <ErrorNote failure={failure} saving={false} />
        <View style={styles.foot}>
          <Btn label={pw('verify')} onPress={verify} busy={busy} disabled={!codeReady(code)} />
          {wait > 0 ? (
            <T size={14} color={color.onSurfaceVariant} style={styles.wait}>
              {pw('resendIn', { seconds: wait })}
            </T>
          ) : (
            <TextButton
              label={pw('resend')}
              onPress={() => {
                send(sentTo);
              }}
              style={{ alignSelf: 'center' }}
            />
          )}
        </View>
      </Sheet>
    );
  return (
    <Sheet open={props.open} onClose={props.onClose} title={pw('emailTitle')} sub={pw('emailLead')}>
      <Field
        label={pw('email')}
        value={email}
        onChange={setEmail}
        keyboard="email-address"
        max={EMAIL_MAX_LENGTH}
        labelBg={color.surfaceLowest}
      />
      <ErrorNote failure={failure} saving={false} />
      <View style={styles.foot}>
        <Btn
          label={pw('sendCode')}
          onPress={() => {
            send(email.trim());
          }}
          busy={busy}
          disabled={!emailReady(email)}
        />
      </View>
    </Sheet>
  );
}

/** I18N-02 (the web's LanguageCard as a sheet): the two languages in their own words, the one in use chosen. */
export function LanguageSheet(props: {
  open: boolean;
  language: 'bn' | 'en';
  onClose: () => void;
  onPick: (language: 'bn' | 'en') => void;
}): React.JSX.Element {
  return (
    <Sheet open={props.open} onClose={props.onClose} title={pw('language')} sub={pw('langHint')}>
      {(['bn', 'en'] as const).map((each) => (
        <Choice
          key={each}
          on={props.language === each}
          title={languageName(each)}
          onPress={() => {
            props.onPick(each);
          }}
        />
      ))}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  foot: { paddingHorizontal: 16, gap: 6, paddingTop: 4 },
  wait: { textAlign: 'center', paddingVertical: 8 },
});
