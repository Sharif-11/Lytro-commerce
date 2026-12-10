import { useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextProps,
  type TextStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import bkash from '../../../assets/wallets/bkash.png';
import nagad from '../../../assets/wallets/nagad.png';
import { Bar, Icon, IconButton } from '../../hub/ui/kit';
import { HANG, pageFont } from '../../ui/theme';
import type { PayMethod } from '../model';
import {
  bankSteps,
  countdown,
  stepAmount,
  stepLine,
  stepLineOf,
  walletSteps,
  type StepPart,
} from '../rules';
import { bw } from '../words';

/** The page's wallet colours (apps/server/assets/pay/page.css `.ccard`), the bank teal-700. */
export const WALLET_COLOUR: Record<string, string> = {
  bkash: '#CF2772',
  nagad: '#D71E22',
  rocket: '#892c8c',
  upay: '#1f4e98',
  bank: '#0f766e',
};

const MARKS: Record<string, { source: number; ratio: number }> = {
  bkash: { source: bkash, ratio: 1434 / 624 },
  nagad: { source: nagad, ratio: 2400 / 1086 },
};

const TEXT_MARKS: Record<string, { word: string; colour: string }> = {
  rocket: { word: 'Rocket', colour: '#892c8c' },
  upay: { word: 'উপায়', colour: '#1f4e98' },
};

export interface Typed {
  transactionId: string;
  senderNumber: string;
}

export type TypedProblem = 'used' | 'shape' | 'sender' | null;

/**
 * G-46 (Nagad), G-46b (bKash), G-47 (a used TrxID) and G-56 (bank): the ONLY app screens drawn as the web payment page
 * (owner 2026-12-08, "here the send money screens only"): PAYMENT-PAGE-DESIGN §1.3–§1.5 and §8, the values of
 * apps/server/assets/pay/page.css, the steps of page/wallets.ts. The app keeps its own top bar (back, close), the phone's
 * safe area under the fixed button, and no "English" link.
 */
export function SendMoneyPage(props: {
  method: PayMethod;
  amount: string;
  expiresAt: string;
  now: Date;
  typed: Typed;
  problem: TypedProblem;
  busy: boolean;
  onTyped: (typed: Typed) => void;
  onVerify: () => void;
  onBack: () => void;
  onClose: () => void;
  onCopy: (value: string) => void;
}): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const bank = props.method.kind === 'bank';
  const colour = WALLET_COLOUR[props.method.method] ?? '#0b6cb3';
  const steps = bank
    ? props.method.bank
      ? bankSteps(props.method.bank, props.method.accountName, props.amount)
      : []
    : walletSteps(props.method.method, props.method.number ?? '', props.amount);
  const idProblem =
    props.problem === 'used'
      ? bw('ppUsed')
      : props.problem === 'shape'
        ? bw(bank ? 'ppBadRef' : 'ppBadShape')
        : null;
  return (
    <View style={styles.page}>
      <Bar />
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top, paddingBottom: 120 + insets.bottom }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.bar}>
          <IconButton icon="back" label={bw('back')} tint="#161d1c" onPress={props.onBack} />
          <View style={{ flex: 1 }} />
          <IconButton icon="close" label={bw('close')} onPress={props.onClose} />
        </View>
        <View style={styles.content}>
          <View style={styles.head}>
            <View style={styles.logoBox}>
              <HeadMark method={props.method.method} />
            </View>
            <View style={styles.headRight}>
              <View style={styles.divider} />
              <PageText size={24} weight={700} style={{ paddingRight: 12 }}>
                {`${stepAmount(props.amount)} ৳`}
              </PageText>
            </View>
          </View>
          {bank ? null : (
            <View style={styles.note}>
              <PageText size={12} color="#374151" line={20} style={{ textAlign: 'center' }}>
                <PageText size={12} weight={700} color="#374151" line={20}>
                  {bw('ppNoteLead')}
                </PageText>{' '}
                {bw('ppNote')}
              </PageText>
            </View>
          )}
          <View style={[styles.card, { backgroundColor: colour }]}>
            <PageText size={16} weight={500} color="#fff" line={24} style={styles.cardTitle}>
              {bank ? bw('ppEnterRef') : bw('ppEnterTrx')}
            </PageText>
            <PageInput
              value={props.typed.transactionId}
              placeholder={bank ? bw('ppEnterRef') : bw('ppEnterTrx')}
              bad={idProblem !== null}
              onChange={(transactionId) => {
                props.onTyped({ ...props.typed, transactionId });
              }}
              upper
            />
            {idProblem ? (
              <PageText size={12} weight={600} color="#fef9c3" style={styles.err}>
                {idProblem}
              </PageText>
            ) : null}
            {bank ? null : (
              <PageInput
                value={props.typed.senderNumber}
                placeholder={bw('ppSender')}
                bad={props.problem === 'sender'}
                second
                phone
                onChange={(senderNumber) => {
                  props.onTyped({ ...props.typed, senderNumber });
                }}
              />
            )}
            {props.problem === 'sender' ? (
              <PageText size={12} weight={600} color="#fef9c3" style={styles.err}>
                {bw('ppBadSender')}
              </PageText>
            ) : null}
            <View style={styles.ihead}>
              <PageText size={14} weight={700} color="#fff" style={{ letterSpacing: 0.7 }}>
                {bw('ppInstructions')}
              </PageText>
              <View style={styles.countdown}>
                <Icon name="schedule" size={14} color="#fff" />
                <PageText size={14} weight={600} color="#fff">
                  {countdown(props.expiresAt, props.now)}
                </PageText>
              </View>
            </View>
            {steps.map((step, index) => (
              <View
                key={index}
                style={[styles.li, index === steps.length - 1 ? { borderBottomWidth: 0 } : null]}
              >
                <View style={styles.bullet} />
                <Step parts={step} onCopy={props.onCopy} />
              </View>
            ))}
          </View>
          <PageText
            size={12}
            color="#374151"
            line={19.2}
            style={{ textAlign: 'center', marginTop: 4 }}
          >
            {bw('ppSecured')}
          </PageText>
        </View>
      </ScrollView>
      <View style={[styles.fixed, { paddingBottom: 10 + insets.bottom }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ busy: props.busy }}
          disabled={props.busy}
          onPress={props.onVerify}
          style={[styles.verify, { backgroundColor: colour }, props.busy ? { opacity: 0.7 } : null]}
        >
          <PageText size={16} weight={700} color="#fff" style={{ letterSpacing: 0.64 }}>
            {bw('ppVerify')}
          </PageText>
        </Pressable>
      </View>
    </View>
  );
}

/** The page's header mark: the wallet's own image in the grey box, or its coloured name (Rocket, Upay, the bank). */
function HeadMark(props: { method: string }): React.JSX.Element {
  const mark = MARKS[props.method];
  if (mark) {
    const width = Math.min(80, 30 * mark.ratio);
    return (
      <Image
        source={mark.source}
        resizeMode="contain"
        style={{ width, height: width / mark.ratio }}
      />
    );
  }
  const word = TEXT_MARKS[props.method];
  if (word)
    return (
      <PageText size={18} weight={700} color={word.colour}>
        {word.word}
      </PageText>
    );
  return (
    <PageText size={18} weight={700} color="#0f766e">
      {bw('bank')}
    </PageText>
  );
}

/**
 * How far a step's words stand over the middle of a কপি on their line: the page sets the button `vertical-align: middle`
 * against the words' x-height (measured on the sketch's G-56: 2.5 dp).
 */
const COPY_LIFT = 2.5;

/** One step: its words, the key ones in the page's pale yellow, the number with its black কপি. */
function Step(props: { parts: StepPart[]; onCopy: (value: string) => void }): React.JSX.Element {
  const copy = props.parts.find((part) => part.copy !== undefined)?.copy;
  // Laid out once at the taller line, then at the lines' own: a step wrapped with a key word on one line only.
  const [line, setLine] = useState(() => stepLine(props.parts));
  // A কপি beside the words (rather than wrapped under them) holds the row's line, and the words sit over its middle.
  const [besideWords, setBesideWords] = useState(false);
  return (
    <View style={styles.step}>
      <PageText
        size={12}
        color="#fff"
        line={line}
        style={besideWords ? { transform: [{ translateY: -COPY_LIFT }] } : null}
        onTextLayout={(event) => {
          const next = stepLineOf(
            event.nativeEvent.lines.map((each) => each.text),
            props.parts,
          );
          if (Math.abs(next - line) > 0.05) setLine(next);
        }}
      >
        {/* The hair space after the last word (HANG): Android may lay a line out a pixel short, and a last word that
            no longer fits drops to a hidden second line ("BRAC Bank" read "BRAC"). A whole space pushed a কপি beside the
            words 3.4dp past the page's 8. */}
        {props.parts.map((part, index) =>
          part.hl ? (
            <PageText key={index} size={16} weight={700} color="#fef9c3" line={line}>
              {part.text}
            </PageText>
          ) : (
            part.text
          ),
        )}
        {HANG}
      </PageText>
      {copy !== undefined ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${bw('ppCopy')} ${copy}`}
          onPress={() => {
            props.onCopy(copy);
          }}
          onLayout={(event) => {
            setBesideWords(event.nativeEvent.layout.y < 1);
          }}
          style={styles.copy}
        >
          <Icon name="copy" size={16} color="#fff" />
          <PageText size={14} weight={500} color="#fff">
            {bw('ppCopy')}
          </PageText>
        </Pressable>
      ) : null}
    </View>
  );
}

/** The page's `.inp`: white, centred, a yellow ring when refused. */
function PageInput(props: {
  value: string;
  placeholder: string;
  bad: boolean;
  second?: boolean;
  upper?: boolean;
  phone?: boolean;
  onChange: (value: string) => void;
}): React.JSX.Element {
  const [focused, setFocused] = useState(false);
  const size = props.second ? 13 : 15;
  return (
    <TextInput
      value={props.value}
      onChangeText={(text) => {
        props.onChange(
          props.phone ? text.replace(/[^\d+]/g, '') : props.upper ? text.toUpperCase() : text,
        );
      }}
      placeholder={props.placeholder}
      placeholderTextColor="#6b7280"
      autoCapitalize={props.upper ? 'characters' : 'none'}
      autoCorrect={false}
      keyboardType={props.phone ? 'phone-pad' : 'default'}
      maxLength={props.phone ? 30 : 64}
      onFocus={() => {
        setFocused(true);
      }}
      onBlur={() => {
        setFocused(false);
      }}
      style={[
        styles.input,
        props.second ? { marginTop: 8 } : null,
        {
          fontSize: size,
          fontFamily: props.value === '' ? pageFont.regular : pageFont.semibold,
          letterSpacing: props.value === '' ? 0 : size * 0.04,
        },
        props.bad ? styles.inputBad : focused ? styles.inputFocus : null,
      ]}
    />
  );
}

/** Hind Siliguri for both scripts, Latin too, as the page sets it (`pageFont`); ৳ in the same face. */
function PageText(props: {
  size: number;
  weight?: 400 | 500 | 600 | 700;
  color?: string;
  line?: number;
  style?: StyleProp<TextStyle>;
  onTextLayout?: TextProps['onTextLayout'];
  children: React.ReactNode;
}): React.JSX.Element {
  const family =
    props.weight === 700
      ? pageFont.bold
      : props.weight === 600
        ? pageFont.semibold
        : props.weight === 500
          ? pageFont.medium
          : pageFont.regular;
  return (
    <Text
      textBreakStrategy="simple"
      {...(props.onTextLayout ? { onTextLayout: props.onTextLayout } : {})}
      style={[
        {
          fontFamily: family,
          fontSize: props.size,
          lineHeight: props.line ?? props.size * 1.5,
          includeFontPadding: false,
          color: props.color ?? '#111827',
        },
        props.style,
      ]}
    >
      {props.children}
    </Text>
  );
}

const SHADOW_SM = {
  elevation: 1,
  shadowColor: '#000',
  shadowOpacity: 0.05,
  shadowRadius: 1,
  shadowOffset: { width: 0, height: 1 },
};

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#f0f9ff' },
  bar: { height: 64, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4 },
  content: { paddingHorizontal: 16 },
  head: {
    marginTop: 12,
    padding: 12,
    borderRadius: 16,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#f3f4f6',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    ...SHADOW_SM,
  },
  logoBox: {
    width: 96,
    height: 56,
    borderRadius: 8,
    backgroundColor: '#f3f4f6',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  headRight: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  divider: { width: 1, height: 32, backgroundColor: '#e5e7eb' },
  note: {
    marginTop: 16,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 4,
    backgroundColor: '#fefce8',
    borderWidth: 1,
    borderColor: '#fef9c3',
  },
  card: {
    marginTop: 8,
    marginBottom: 12,
    padding: 24,
    borderRadius: 12,
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 4 },
  },
  cardTitle: { textAlign: 'center', opacity: 0.95, marginBottom: 8 },
  input: {
    height: 44,
    borderRadius: 8,
    backgroundColor: '#fff',
    color: '#111827',
    textAlign: 'center',
    paddingHorizontal: 12,
    paddingVertical: 0,
    includeFontPadding: false,
    borderWidth: 2,
    borderColor: 'transparent',
    ...SHADOW_SM,
  },
  inputBad: { borderColor: '#fde047' },
  inputFocus: { borderColor: 'rgba(255,255,255,0.6)' },
  err: { marginTop: 6, textAlign: 'center' },
  ihead: {
    marginTop: 16,
    paddingBottom: 4,
    marginBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.15)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  countdown: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  li: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.15)',
  },
  bullet: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.85)' },
  step: { flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  copy: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: '#111827',
    marginLeft: 8,
    ...SHADOW_SM,
  },
  fixed: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 28,
    paddingHorizontal: 16,
    backgroundImage: 'linear-gradient(to top, #f0f9ff 60%, rgba(240,249,255,0))',
  },
  verify: {
    height: 52,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 15,
    shadowOffset: { width: 0, height: 10 },
  },
});
