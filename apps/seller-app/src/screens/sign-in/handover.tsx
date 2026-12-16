import { MaterialIcons } from '@expo/vector-icons';
import { PASSWORD_MAX_LENGTH } from '@lytronix/validators/common';
import { useCallback, useState } from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../ui/text';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { shopHost } from '../../catalogue/rules';
import { SITE_URL } from '../../config';
import { TealHeader } from '../../hub/ui/kit';
import { t, useLanguage } from '../../i18n';
import { checkPassword, passesEveryRule } from '../../lib/password-rules';
import { AppBar, Mark } from '../../ui/brand-bar';
import { AmberButton } from '../../ui/buttons';
import { OutlinedField } from '../../ui/outlined-field';
import { TermsBox } from '../../ui/terms-box';
import { HANG, color, font, typeStyle, ui } from '../../ui/theme';
import type { AppSession } from '../../session/app-session';
import { readyLines, type HandoverWelcome } from './rules';
import { PasswordRules, refusalWords, useBack } from './staff';

export type { HandoverWelcome } from './rules';

/**
 * C-09 (the web's set-password for a shop Lytro set up, CS-8 `cs-first`): the seller's first sign-in -- the shop with
 * its first photos, what is ready, and what only they add. শুরু করুন goes on to C-10.
 */
export function HandoverWelcomeScreen(props: {
  welcome: HandoverWelcome;
  onStart: () => void;
  /** The site the shop's address is on (the preview build draws the sketch's lytro.app). */
  site?: string;
}): React.JSX.Element {
  useLanguage();
  const insets = useSafeAreaInsets();
  const { welcome } = props;
  const rest = welcome.productCount - welcome.photos.length;
  return (
    <View style={ui.screen}>
      <TealHeader height={286}>
        <View style={styles.head}>
          <View style={styles.from}>
            <Mark size={16} />
            <Text textBreakStrategy="simple" style={styles.fromText} numberOfLines={1}>
              {welcome.shopName}
            </Text>
          </View>
          <Text textBreakStrategy="simple" style={styles.title}>
            {t('takeTitle')}
          </Text>
          <Text textBreakStrategy="simple" style={styles.lead}>
            {t('takeLead')}
          </Text>
        </View>
        <View style={styles.photos}>
          {welcome.photos.slice(0, 4).map((url) => (
            <Image key={url} source={{ uri: url }} style={styles.photo} />
          ))}
          {rest > 0 && welcome.photos.length < 4 ? (
            <View style={[styles.photo, styles.more]}>
              <Text textBreakStrategy="simple" style={styles.moreText}>{`+${String(rest)}`}</Text>
            </View>
          ) : null}
        </View>
      </TealHeader>
      {/* The header is laid over the screen's top (the sketch's hdr): the words start under it. */}
      <ScrollView
        style={{ marginTop: 286 - 32 + insets.top }}
        contentContainerStyle={[styles.body, { paddingBottom: 110 + insets.bottom }]}
      >
        <Text textBreakStrategy="simple" style={styles.group}>
          {t('takeReady')}
        </Text>
        {readyLines(welcome).map((line) => (
          <Line
            key={line.text}
            icon={line.icon}
            text={line.text}
            {...(line.icon === 'storefront'
              ? { sub: shopHost(welcome.slug, null, props.site ?? SITE_URL) }
              : {})}
          />
        ))}
        <Text textBreakStrategy="simple" style={[styles.group, styles.groupLater]}>
          {t('takeYours')}
        </Text>
        <Line icon="payments" text={t('takeWallet')} yours />
        <Line icon="local-shipping" text={t('takeCourier')} yours />
      </ScrollView>
      <View style={[styles.foot, { bottom: 34 + Math.max(0, insets.bottom - 20) }]}>
        <AmberButton label={`${t('takeStart')}${HANG}`} onPress={props.onStart} />
      </View>
    </View>
  );
}

/** One line of what is ready (teal) or what the seller adds (amber). */
function Line(props: {
  icon: React.ComponentProps<typeof MaterialIcons>['name'];
  text: string;
  sub?: string;
  yours?: boolean;
}): React.JSX.Element {
  return (
    <View style={styles.line}>
      <View
        style={[
          styles.lineLead,
          { backgroundColor: props.yours ? '#ffefcc' : color.secondaryContainer },
        ]}
      >
        <MaterialIcons
          name={props.icon}
          size={20}
          color={props.yours ? '#5a3c00' : color.onSecondaryContainer}
        />
      </View>
      <View style={{ flex: 1 }}>
        <Text textBreakStrategy="simple" style={styles.lineText}>
          {props.text}
        </Text>
        {props.sub ? (
          <Text textBreakStrategy="simple" style={styles.lineSub}>
            {props.sub}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/**
 * C-10 (CS-8 `cs-first-terms`): the shop made the seller's -- their own password (the three rules as they are typed),
 * the terms recorded as at sign-up, then শপ নিন. The temporary password stops working once theirs is set.
 */
export function TakeOverScreen(props: {
  password: string;
  onPassword: (password: string) => void;
  agreed: boolean;
  onAgreed: (agreed: boolean) => void;
  busy: boolean;
  error: string | null;
  onTake: () => void;
  onBack: () => void;
  /** The preview draws the field as typed in, as the sketch does. */
  focused?: boolean;
}): React.JSX.Element {
  useLanguage();
  const insets = useSafeAreaInsets();
  const [focus, setFocus] = useState(props.focused === true);
  const [tried, setTried] = useState(false);
  const check = checkPassword(props.password);
  const take = (): void => {
    if (!props.agreed) return;
    if (!passesEveryRule(check)) {
      setTried(true);
      return;
    }
    props.onTake();
  };
  const error = props.error ?? (tried && !passesEveryRule(check) ? t('rulesNotMet') : null);
  return (
    <SafeAreaView style={ui.screen} edges={['top']}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 110 + insets.bottom }}
      >
        <AppBar title={t('takeTermsTitle')} onBack={props.onBack} />
        <Text textBreakStrategy="simple" style={styles.termsLead}>
          {t('takeTermsLead')}
        </Text>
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
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
          maxLength={PASSWORD_MAX_LENGTH}
          style={styles.secret}
          trailing={<MaterialIcons name="lock" size={20} color={color.onSurfaceVariant} />}
        />
        {error ? (
          <Text textBreakStrategy="simple" style={styles.error}>
            {error}
          </Text>
        ) : null}
        <PasswordRules check={check} />
        <TermsBox agreed={props.agreed} onChange={props.onAgreed} words="takeTerms" card top={14} />
        <Text textBreakStrategy="simple" style={styles.note}>
          {t('takeTermsNote')}
        </Text>
      </ScrollView>
      <View style={[styles.foot, { bottom: 34 + Math.max(0, insets.bottom - 20) }]}>
        <AmberButton
          label={`${t('takeShop')}${HANG}`}
          busy={props.busy}
          disabled={!props.agreed}
          onPress={take}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  head: { position: 'absolute', top: 12, left: 20, right: 20 },
  from: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  fromText: { ...typeStyle(13), color: '#fff', opacity: 0.95, flexShrink: 1 },
  title: { ...typeStyle(23, font.bold, 1.35), color: '#fff', marginTop: 10 },
  lead: { ...typeStyle(14), color: '#fff', opacity: 0.92, marginTop: 6 },
  photos: { position: 'absolute', top: 158, left: 20, right: 20, flexDirection: 'row', gap: 8 },
  photo: {
    width: 72,
    height: 72,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.7)',
    backgroundColor: color.surfaceContainer,
  },
  more: { alignItems: 'center', justifyContent: 'center' },
  moreText: { ...typeStyle(16, font.bold), color: color.onSurfaceVariant },
  body: { paddingTop: 14, paddingHorizontal: 20 },
  group: { ...typeStyle(14, font.bold), marginBottom: 2 },
  groupLater: { marginTop: 8 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10, minHeight: 56 },
  lineLead: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lineText: typeStyle(15, font.medium, 1.35),
  lineSub: { ...typeStyle(13, font.regular, 1.4), color: color.onSurfaceVariant },
  foot: { position: 'absolute', left: 20, right: 20 },
  termsLead: {
    ...typeStyle(14.5),
    color: color.onSurfaceVariant,
    paddingTop: 4,
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  secret: { letterSpacing: 3, paddingRight: 32 },
  error: {
    ...typeStyle(13),
    color: color.error,
    paddingHorizontal: 30,
    marginTop: -8,
    marginBottom: 10,
  },
  note: {
    ...typeStyle(13),
    color: color.onSurfaceVariant,
    paddingTop: 14,
    paddingHorizontal: 20,
  },
});

/** C-09 then C-10's flow: the welcome, then the password and the terms to POST /auth/password, then the shop. */
export function Handover(props: {
  session: AppSession;
  welcome: HandoverWelcome;
  onDone: () => void;
  onBack: () => void;
}): React.JSX.Element {
  const [step, setStep] = useState<'look' | 'terms'>('look');
  const [password, setPassword] = useState('');
  const [agreed, setAgreed] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const back = useCallback(() => {
    if (step === 'terms') setStep('look');
    else props.onBack();
  }, [step, props]);
  useBack(back);
  if (step === 'look')
    return (
      <HandoverWelcomeScreen
        welcome={props.welcome}
        onStart={() => {
          setStep('terms');
        }}
      />
    );
  return (
    <TakeOverScreen
      password={password}
      onPassword={(next) => {
        setPassword(next);
        setError(null);
      }}
      agreed={agreed}
      onAgreed={setAgreed}
      busy={busy}
      error={error}
      onBack={back}
      onTake={() => {
        setBusy(true);
        setError(null);
        props.session.api
          .post('/auth/password', { newPassword: password, acceptTerms: true })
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
