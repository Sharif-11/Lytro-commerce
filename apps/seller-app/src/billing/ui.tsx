import { NavigationContext } from '@react-navigation/native';
import { useContext } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import bkash from '../../assets/wallets/bkash.png';
import nagad from '../../assets/wallets/nagad.png';
import { AppBar, Btn, Icon, T, type IconName } from '../hub/ui/kit';
import { color } from '../ui/theme';
import type { ChipTone } from './rules';
import { walletName } from './rules';
import { bw } from './words';

/**
 * PR F's pieces, from the sketch's own helpers (docs/brand/lytro-seller-app-v2.html: menuPage, sec, kv, opt, segs, meter,
 * G.pill, pmMark, pmChip, pmMarks, optM, payHead, payState, footBar, bnr). One dp is one CSS px there.
 */

/** The wallets' original marks (docs/brand/third-party, unaltered), each at its own shape. */
const MARKS: Record<string, { source: number; ratio: number }> = {
  bkash: { source: bkash, ratio: 1434 / 624 },
  nagad: { source: nagad, ratio: 2400 / 1086 },
};

export function hasMark(method: string | null): boolean {
  return method !== null && MARKS[method] !== undefined;
}

/** The sketch's `pmMark`: a white tile with a hairline and the mark contained in it; the bank's store icon. */
export function PayMark(props: { method: string; size?: number }): React.JSX.Element {
  const size = props.size ?? 40;
  const mark = MARKS[props.method];
  return (
    <View style={[styles.markTile, { width: size, height: size }]}>
      {mark ? (
        <Image
          source={mark.source}
          accessibilityLabel={walletName(props.method)}
          resizeMode="contain"
          style={{ width: size - 8, height: size - 8 }}
        />
      ) : props.method === 'bank' ? (
        <Icon name="store" size={20} color={color.onSurfaceVariant} />
      ) : (
        <T size={11} weight={700} color={color.onSurfaceVariant}>
          {walletName(props.method)}
        </T>
      )}
    </View>
  );
}

/** The sketch's `pmChip`: a small pill with the mark (the name for a wallet without one). */
export function PayChip(props: { method: string }): React.JSX.Element {
  const mark = MARKS[props.method];
  return (
    <View style={styles.payChip}>
      {mark ? (
        <Image
          source={mark.source}
          accessibilityLabel={walletName(props.method)}
          resizeMode="contain"
          style={{ height: 17, width: Math.min(48, 17 * mark.ratio) }}
        />
      ) : (
        <T size={12.5} weight={700}>
          {walletName(props.method)}
        </T>
      )}
    </View>
  );
}

/** The sketch's `pmMarks`: a lead and the wallets' pills ("যেভাবে পাঠাবেন", "টাকায় দিলে"). */
export function PayMarks(props: {
  lead: string;
  methods: readonly string[];
}): React.JSX.Element | null {
  if (props.methods.length === 0) return null;
  return (
    <View style={styles.marks}>
      <T size={12.5} color={color.onSurfaceVariant}>
        {props.lead}
      </T>
      {props.methods.map((method) => (
        <PayChip key={method} method={method} />
      ))}
    </View>
  );
}

/** A plain page (`menuPage`): A's top bar with back, the body, and an optional foot bar. */
export function MenuPage(props: {
  title: string;
  children: React.ReactNode;
  foot?: React.ReactNode;
  onBack?: () => void;
  actions?: { icon: IconName; label: string; onPress: () => void }[];
}): React.JSX.Element {
  // Outside a navigator (the preview build) there is nowhere to go back to.
  const navigation = useContext(NavigationContext);
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.page}>
      <AppBar
        title={props.title}
        onBack={props.onBack ?? (() => navigation?.goBack())}
        {...(props.actions ? { actions: props.actions } : {})}
      />
      <ScrollView
        contentContainerStyle={{
          paddingBottom: props.foot ? 96 + insets.bottom : 24 + insets.bottom,
        }}
        keyboardShouldPersistTaps="handled"
      >
        {props.children}
      </ScrollView>
      {props.foot ? <FootBar>{props.foot}</FootBar> : null}
    </View>
  );
}

/** The sketch's `footBar`: the screen's step at the bottom, on the container tone. */
export function FootBar(props: { children: React.ReactNode }): React.JSX.Element {
  const insets = useSafeAreaInsets();
  return <View style={[styles.foot, { paddingBottom: 10 + insets.bottom }]}>{props.children}</View>;
}

/** The sketch's `sec`: a section's heading. */
export function Sec(props: {
  title: string;
  right?: React.ReactNode;
  first?: boolean;
}): React.JSX.Element {
  return (
    <View style={[styles.sec, props.first ? { paddingTop: 0 } : null]}>
      <T size={16} weight={700}>
        {props.title}
      </T>
      {props.right}
    </View>
  );
}

/** The sketch's `kv`: a key and its value on a hairline. */
export function Kv(props: { k: string; v: React.ReactNode }): React.JSX.Element {
  return (
    <View style={styles.kv}>
      <T size={14.5} color={color.onSurfaceVariant}>
        {props.k}
      </T>
      {typeof props.v === 'string' ? (
        <T size={14.5} weight={600} style={{ textAlign: 'right', flexShrink: 1 }}>
          {props.v}
        </T>
      ) : (
        props.v
      )}
    </View>
  );
}

/** The sketch's `rad`. */
export function Radio(props: { on: boolean }): React.JSX.Element {
  return <View style={[styles.radio, props.on ? styles.radioOn : null]} />;
}

/** The sketch's `opt` and `optM`: a radio row, teal-edged when chosen, with a wallet's mark when it names one. */
export function Opt(props: {
  on: boolean;
  title: React.ReactNode;
  sub?: string;
  mark?: string;
  disabled?: boolean;
  onPress: () => void;
}): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: props.on, disabled: props.disabled === true }}
      disabled={props.disabled}
      onPress={props.onPress}
      style={[
        styles.opt,
        props.on ? styles.optOn : null,
        props.disabled ? { opacity: 0.55 } : null,
      ]}
    >
      <Radio on={props.on} />
      {props.mark ? <PayMark method={props.mark} size={36} /> : null}
      <View style={{ flex: 1 }}>
        {typeof props.title === 'string' ? (
          <T size={15} weight={600}>
            {props.title}
          </T>
        ) : (
          props.title
        )}
        {props.sub ? (
          <T size={12.5} color={color.onSurfaceVariant} line={1.4}>
            {props.sub}
          </T>
        ) : null}
      </View>
    </Pressable>
  );
}

/** The sketch's `segs`: the terms, one picked. */
export function Segs(props: {
  items: { key: string; label: string }[];
  on: string | null;
  onPick: (key: string) => void;
}): React.JSX.Element {
  return (
    <View style={styles.segs}>
      {props.items.map((item) => (
        <Pressable
          key={item.key}
          accessibilityRole="tab"
          accessibilityState={{ selected: item.key === props.on }}
          onPress={() => {
            props.onPick(item.key);
          }}
          style={[styles.seg, item.key === props.on ? styles.segOn : null]}
        >
          <T size={13.5} weight={600} color={item.key === props.on ? '#06201c' : color.onSurface}>
            {item.label}
          </T>
        </Pressable>
      ))}
    </View>
  );
}

/** The sketch's `meter`: a limit's use, red when full, amber near it. */
export function Meter(props: {
  title: string;
  used: string;
  limit: string;
  pct: number;
}): React.JSX.Element {
  const fill = props.pct >= 95 ? color.error : props.pct >= 80 ? color.accent : color.primary;
  return (
    <View style={styles.meter}>
      <View style={styles.meterRow}>
        <T size={14.5} weight={600}>
          {props.title}
        </T>
        <T size={14.5}>{`${props.used} / ${props.limit}`}</T>
      </View>
      <View style={styles.meterTrack}>
        <View
          style={[
            styles.meterFill,
            { width: `${String(Math.min(100, Math.max(0, props.pct)))}%`, backgroundColor: fill },
          ]}
        />
      </View>
    </View>
  );
}

const PILLS: Record<ChipTone | 'new', [string, string]> = {
  p: ['#ffefcc', '#5a3c00'],
  c: ['#d3f2ee', '#043b36'],
  d: ['#dcf2dc', '#14521a'],
  x: ['#ececec', '#3d3d3d'],
  r: ['#ffdad6', '#410002'],
  new: ['#ffefcc', '#5a3c00'],
};

/**
 * A hair space to end a pill's word with (PR D's Part 0): Android may draw a label a pixel narrower than it measured
 * it, and the last word then drops to a line that isn't shown. kit's `clip` keeps that pixel with a whole space, which
 * also widens the pill by the space (4dp past G-05's and G-09's pills); a hair space keeps the pixel and the width.
 */
const HAIR = '\u200a';

/** The sketch's `G.pill`: a state in its tone. */
export function Pill(props: { label: string; tone: ChipTone | 'new' }): React.JSX.Element {
  const [bg, fg] = PILLS[props.tone];
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      <T size={12.5} weight={700} color={fg} line={1.25}>
        {props.label + HAIR}
      </T>
    </View>
  );
}

/** The sketch's `.st` chip under a row's amount. */
export function StateChip(props: { label: string; tone: ChipTone }): React.JSX.Element {
  const [bg, fg] = props.tone === 'c' ? ['#d3f2ee', '#043f3a'] : PILLS[props.tone];
  return (
    <View style={[styles.st, { backgroundColor: bg }]}>
      <T size={12} weight={600} color={fg} line={1.2}>
        {props.label + HAIR}
      </T>
    </View>
  );
}

/** The sketch's `bnr`: a banner across the page under the bar, with its action. */
export function Banner(props: {
  tone: 'red' | 'amber';
  icon: IconName;
  text: string;
  action?: string;
  onAction?: () => void;
}): React.JSX.Element {
  const [bg, fg] = props.tone === 'red' ? ['#ffdad6', '#410002'] : ['#fff8e6', '#4a3200'];
  return (
    <View style={[styles.banner, { backgroundColor: bg }]}>
      <Icon name={props.icon} size={20} color={fg} />
      <T size={13} color={fg} line={1.4} style={{ flex: 1 }}>
        {props.text}
      </T>
      {props.action ? (
        <Pressable onPress={props.onAction} hitSlop={8}>
          <T
            size={13}
            weight={700}
            color={fg}
            line={1.4}
            style={{ textDecorationLine: 'underline' }}
          >
            {props.action}
          </T>
        </Pressable>
      ) : null}
    </View>
  );
}

/** A white card (`.card`). */
export function Card(props: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  tonal?: boolean;
}): React.JSX.Element {
  return (
    <View
      style={[styles.card, props.tonal ? { backgroundColor: color.surfaceLow } : null, props.style]}
    >
      {props.children}
    </View>
  );
}

/** The amber main action at full width (`amberBtn`), or another tone. */
export function WideBtn(props: {
  label: string;
  onPress: () => void;
  tone?: 'amber' | 'outline' | 'danger' | 'text';
  busy?: boolean;
  disabled?: boolean;
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
}): React.JSX.Element {
  return (
    <Btn
      label={props.label}
      onPress={props.onPress}
      tone={props.tone ?? 'amber'}
      {...(props.busy !== undefined ? { busy: props.busy } : {})}
      {...(props.disabled !== undefined ? { disabled: props.disabled } : {})}
      {...(props.icon ? { icon: props.icon } : {})}
      style={[{ alignSelf: 'stretch' }, props.style]}
    />
  );
}

/** The sketch's `payHead`: what is being paid for, its mark, and the amount. */
export function PayHead(props: {
  method: string | null;
  what: string;
  amount: string;
}): React.JSX.Element {
  return (
    <Card style={styles.payHead}>
      {props.method ? (
        <PayMark method={props.method} size={44} />
      ) : (
        <View style={[styles.lead, { backgroundColor: '#d3f2ee' }]}>
          <Icon name="receipt" size={20} color="#043b36" />
        </View>
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={12.5} color={color.onSurfaceVariant}>
          {bw('payingFor')}
        </T>
        <T size={15.5} weight={700} lines={2}>
          {props.what}
        </T>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <T size={12} color={color.onSurfaceVariant}>
          {bw('payNow')}
        </T>
        <T size={20} weight={700}>
          {props.amount}
        </T>
      </View>
    </Card>
  );
}

/** The sketch's `payState`: a big round sign, the title and its line. */
export function PayState(props: {
  visual: React.ReactNode;
  title: string;
  text: string;
  extra?: React.ReactNode;
}): React.JSX.Element {
  return (
    <View style={styles.payState}>
      {props.visual}
      <T size={19} weight={700} line={1.35} style={{ marginTop: 14, textAlign: 'center' }}>
        {props.title}
      </T>
      <T
        size={14}
        color={color.onSurfaceVariant}
        line={1.55}
        style={{ marginTop: 6, textAlign: 'center' }}
      >
        {props.text}
      </T>
      {props.extra}
    </View>
  );
}

/** The sketch's `payIcon`: a 92dp circle with its sign. */
export function PayIcon(props: { bg: string; fg: string; icon: IconName }): React.JSX.Element {
  return (
    <View style={[styles.circle, { backgroundColor: props.bg }]}>
      <Icon name={props.icon} size={44} color={props.fg} />
    </View>
  );
}

/** The sketch's `noPin`: Lytro never asks for a PIN or an OTP. */
export function NoPin(): React.JSX.Element {
  return (
    <View style={styles.noPin}>
      <Icon name="shield" size={16} color={color.onSurfaceVariant} />
      <T size={12.5} color={color.onSurfaceVariant}>
        {bw('noPin')}
      </T>
    </View>
  );
}

/** The sketch's `.li` row with a lead, two lines and what sits on its right. */
export function Row(props: {
  lead?: React.ReactNode;
  title: string;
  sub?: string;
  right?: React.ReactNode;
  onPress?: () => void;
  pad?: number;
  /** The row's own top and bottom padding (the sketch's rows use 9, 10 or 12). */
  padV?: number;
  titleSize?: number;
}): React.JSX.Element {
  const body = (
    <>
      {props.lead}
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={props.titleSize ?? 15.5} weight={500} line={1.35}>
          {props.title}
        </T>
        {props.sub ? (
          <T size={13} color={color.onSurfaceVariant} line={1.4}>
            {props.sub}
          </T>
        ) : null}
      </View>
      {props.right}
    </>
  );
  const style = [
    styles.row,
    { paddingHorizontal: props.pad ?? 16, paddingVertical: props.padV ?? 10 },
  ];
  return props.onPress ? (
    <Pressable
      accessibilityRole="button"
      onPress={props.onPress}
      android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
      style={style}
    >
      {body}
    </Pressable>
  ) : (
    <View style={style}>{body}</View>
  );
}

export const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.surface },
  markTile: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.outlineVariant,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  payChip: {
    height: 30,
    minWidth: 58,
    paddingHorizontal: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: color.outlineVariant,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  marks: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  foot: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 12,
    paddingHorizontal: 16,
    backgroundColor: color.surfaceContainer,
    flexDirection: 'row',
    gap: 10,
  },
  sec: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  kv: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: color.outlineVariant,
  },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: color.outline },
  radioOn: { borderWidth: 6, borderColor: color.primary, backgroundColor: '#fff' },
  // The sketch's ring is an inset shadow that takes no room; Android's 2dp border does, so the padding gives it back.
  opt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 16,
    marginHorizontal: 16,
    marginBottom: 8,
    backgroundColor: color.surfaceLow,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  optOn: { backgroundColor: '#e6f4f1', borderColor: color.primary },
  segs: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: color.outline,
    borderRadius: 20,
    overflow: 'hidden',
  },
  seg: { flex: 1, alignItems: 'center', paddingVertical: 9 },
  segOn: { backgroundColor: '#cde8e3' },
  meter: { paddingVertical: 8, paddingHorizontal: 20 },
  meterRow: { flexDirection: 'row', justifyContent: 'space-between' },
  meterTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: '#e3ebe9',
    marginTop: 6,
    overflow: 'hidden',
  },
  meterFill: { height: 8, borderRadius: 4 },
  pill: {
    paddingVertical: 3,
    paddingHorizontal: 10,
    borderRadius: 14,
    alignSelf: 'center',
    flexShrink: 0,
  },
  st: {
    height: 24,
    paddingHorizontal: 9,
    borderRadius: 12,
    justifyContent: 'center',
    alignSelf: 'flex-end',
  },
  banner: {
    paddingVertical: 7,
    paddingHorizontal: 14,
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
  },
  card: { backgroundColor: color.surfaceLowest, borderRadius: 16 },
  payHead: {
    marginHorizontal: 16,
    marginBottom: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
  },
  lead: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  payState: { alignItems: 'center', paddingTop: 24, paddingHorizontal: 28, paddingBottom: 6 },
  circle: {
    width: 92,
    height: 92,
    borderRadius: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noPin: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 4,
    paddingHorizontal: 20,
    paddingBottom: 14,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10, minHeight: 56 },
});
