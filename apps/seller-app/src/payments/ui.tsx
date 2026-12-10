import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { PayMark } from '../billing/ui';
import { taka, type Tone } from '../hub/rules';
import { Btn, Icon, StatusChip, T } from '../hub/ui/kit';
import { color, HANG } from '../ui/theme';
import type { ShopPayment } from './model';
import { methodName, orderRef, type ReviewLine } from './rules';
import { yw } from './words';

/**
 * PR D's pieces for the shoppers' payments, from the sketch's own helpers (docs/brand/lytro-seller-app-v2.html: `wl`,
 * `pmMark` through LOGO(), `payRow`, `payChips`, C22's card and `kv`). One dp is one CSS px there.
 */

/** The sketch's `wl()` tiles for a wallet without a mark file: its name on its colours (Rocket, the bank, cash). */
const TILE: Record<string, [string, string]> = {
  rocket: ['#efe3ff', '#3a1f66'],
  bank: ['#dde8ff', '#0b3a7a'],
};

/**
 * A payment's mark: bKash's and Nagad's own marks in a white tile (the logo variants C-28b…C-79b, `pmMark`), every other
 * way its name on its colours (`wl`), as LOGO() leaves them.
 */
export function MethodTile(props: { method: string | null; size?: number }): React.JSX.Element {
  const size = props.size ?? 40;
  if (props.method === 'bkash' || props.method === 'nagad')
    return <PayMark method={props.method} size={size} />;
  const [bg, fg] = TILE[props.method ?? ''] ?? ['#e8efed', '#3a4644'];
  return (
    <View style={[styles.tile, { width: size, height: size, backgroundColor: bg }]}>
      <T size={11} weight={700} color={fg} line={1.2} style={styles.tileWord}>
        {methodName(props.method)}
      </T>
    </View>
  );
}

/** The sketch's `.chips` row: one chip on, with the waiting count after its word, scrolled sideways. */
export function TabChips<K extends string>(props: {
  tabs: readonly { key: K; label: string; count?: number }[];
  on: K;
  onPick: (key: K) => void;
  /** The space under the row: C-28's 10dp, E-17's 6. */
  bottom?: number;
}): React.JSX.Element {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={[styles.chips, { marginBottom: props.bottom ?? 10 }]}
      style={{ flexGrow: 0 }}
    >
      {props.tabs.map((tab) => {
        const on = tab.key === props.on;
        return (
          <Pressable
            key={tab.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => {
              props.onPick(tab.key);
            }}
            style={[styles.chip, on ? styles.chipOn : null]}
          >
            {on ? <Icon name="check" size={16} color={color.onSecondaryContainer} /> : null}
            <T
              size={13.5}
              weight={500}
              color={on ? color.onSecondaryContainer : color.onSurfaceVariant}
            >
              {/* A hair space at the end (HANG): laid out again under a sheet, Android dropped a chip's last letter. */}
              {`${tab.label}${tab.count ? ` ${String(tab.count)}` : ''}${HANG}`}
            </T>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** C-28's card: what waits, its sender and TrxID, why it waits, and the two decisions for whoever may verify. */
export function WaitingCard(props: {
  payment: ShopPayment;
  line: ReviewLine | null;
  canDecide: boolean;
  onApprove: () => void;
  onReject: () => void;
}): React.JSX.Element {
  const { payment } = props;
  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <MethodTile method={payment.method} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T size={18} weight={700} line={1.3}>
            {taka(payment.amount)}
          </T>
          <T size={12.5} color={color.onSurfaceVariant} lines={1}>
            {yw('orderNo', { order: orderRef(payment.order.orderNumber) })}
          </T>
        </View>
      </View>
      <View style={styles.grid}>
        <View style={{ flex: 1 }}>
          <T size={13} color={color.onSurfaceVariant}>
            {yw('sender')}
          </T>
          <T size={13} weight={600}>
            {payment.senderNumber ?? '–'}
          </T>
        </View>
        <View style={{ flex: 1 }}>
          <T size={13} color={color.onSurfaceVariant}>
            TrxID
          </T>
          <T size={13} weight={600}>
            {payment.transactionId ?? '–'}
          </T>
        </View>
      </View>
      {props.line ? (
        <View
          style={[
            styles.reason,
            props.line.tone === 'warn' ? styles.reasonWarn : styles.reasonCalm,
          ]}
        >
          <T
            size={12.5}
            color={props.line.tone === 'warn' ? '#4a3200' : color.onSurface}
            line={1.45}
          >
            {props.line.text}
          </T>
        </View>
      ) : null}
      {props.canDecide ? (
        <View style={styles.decide}>
          <Btn
            small
            tone="outline"
            label={yw('reject')}
            textColor={color.error}
            onPress={props.onReject}
            style={[styles.rejectBtn, { flex: 1 }]}
          />
          <Btn
            small
            tone="filled"
            icon="check"
            label={yw('approve')}
            onPress={props.onApprove}
            style={{ flex: 1.4 }}
          />
        </View>
      ) : null}
    </View>
  );
}

/** The sketch's `payRow`: the mark, the amount with its state, a line under it, and the chevron. */
export function PayRow(props: {
  method: string | null;
  amount: string;
  state: { word: string; tone: Tone };
  line: string;
  onPress: () => void;
}): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={props.onPress}
      android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
      style={styles.row}
    >
      <MethodTile method={props.method} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={styles.rowTop}>
          <T size={16.5} weight={700} line={1.35}>
            {props.amount}
          </T>
          <StatusChip tone={props.state.tone} label={props.state.word} />
        </View>
        <T size={12.5} color={color.onSurfaceVariant} lines={1}>
          {props.line}
        </T>
      </View>
      <Icon name="chev" size={20} color="#3a4644" />
    </Pressable>
  );
}

/** A day's heading over the rows (C-69's আজ, গতকাল). */
export function DayHeading(props: { label: string; first?: boolean }): React.JSX.Element {
  return (
    <T
      size={13}
      weight={700}
      color={color.onSurfaceVariant}
      style={[styles.day, props.first ? { paddingTop: 6 } : null]}
    >
      {props.label}
    </T>
  );
}

/** A quiet line over a list (C-69's count and total, C-73's and C-75's leads). */
export function Lead(props: { children: React.ReactNode }): React.JSX.Element {
  return (
    <T size={13.5} color={color.onSurfaceVariant} line={1.5} style={styles.lead}>
      {props.children}
    </T>
  );
}

/** The sketch's big head on a payment's or a receipt's page (C-71, C-74): the mark, the amount and its state. */
export function MoneyHead(props: {
  method: string | null;
  amount: string;
  state: { word: string; tone: Tone };
}): React.JSX.Element {
  return (
    <View style={styles.head}>
      <MethodTile method={props.method} />
      <View>
        <T size={26} weight={700} line={1.3}>
          {props.amount}
        </T>
        <View style={{ flexDirection: 'row' }}>
          <StatusChip tone={props.state.tone} label={props.state.word} />
        </View>
      </View>
    </View>
  );
}

/** The sketch's empty page (C-77): a round icon, a heading, its line, and the one button. */
export function EmptyPage(props: {
  icon: string;
  title: string;
  line: string;
  action?: { label: string; onPress: () => void };
}): React.JSX.Element {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyCircle}>
        <Icon name={props.icon} size={52} color={color.primary} />
      </View>
      <T size={18} weight={700} style={{ marginTop: 16, textAlign: 'center' }}>
        {props.title}
      </T>
      <T size={14.5} color={color.onSurfaceVariant} style={{ marginTop: 6, textAlign: 'center' }}>
        {props.line}
      </T>
      {props.action ? (
        <View style={{ alignSelf: 'stretch', marginTop: 18 }}>
          <Btn icon="add" label={props.action.label} onPress={props.action.onPress} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  // The sketch's tile word is Roboto 700 11px, the phone's own sans-serif.
  tileWord: { fontFamily: 'sans-serif', fontWeight: '700' },
  chips: { gap: 8, paddingHorizontal: 16 },
  chip: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: color.outlineVariant,
    backgroundColor: color.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chipOn: {
    backgroundColor: color.secondaryContainer,
    borderColor: 'transparent',
    paddingLeft: 8,
  },
  card: {
    marginHorizontal: 16,
    marginBottom: 10,
    padding: 14,
    borderRadius: 16,
    backgroundColor: color.surfaceLowest,
    elevation: 2,
    shadowColor: '#10201f',
    shadowOpacity: 0.07,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 1 },
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  grid: { flexDirection: 'row', gap: 10, marginTop: 10 },
  reason: { marginTop: 10, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 10 },
  reasonWarn: { backgroundColor: '#fff8e6' },
  reasonCalm: { backgroundColor: color.surfaceLow },
  decide: { flexDirection: 'row', gap: 8, marginTop: 12 },
  rejectBtn: { borderColor: color.error },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 10,
    paddingHorizontal: 16,
    minHeight: 56,
  },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  day: { paddingTop: 8, paddingHorizontal: 20, paddingBottom: 2 },
  lead: { paddingHorizontal: 20, paddingBottom: 8 },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingBottom: 10,
  },
  empty: { alignItems: 'center', paddingTop: 40, paddingHorizontal: 32 },
  emptyCircle: {
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: '#cde8e3',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
