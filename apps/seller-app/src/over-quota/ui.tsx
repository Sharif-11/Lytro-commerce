import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { CreditCoin } from '../billing/credit-coin';
import { credits } from '../billing/rules';
import { Switch } from '../catalogue/ui';
import { Btn, Icon, Note, Sheet, T } from '../hub/ui/kit';
import { color } from '../ui/theme';
import type { OverQuotaView } from './model';
import { lockLine, lockWayOf, type DownLine, type SheetRow, type SheetView } from './rules';
import { ow } from './words';

// OVER-QUOTA-ORDERS-DESIGN's pieces, as the sketch draws them (docs/brand/lytro-seller-app-v2.html, oqCard, oqWays,
// oqUnlockBtn, oqProduct, oqStore, oqSeat): the marigold card of a locked order, the three ways out wherever a limit is
// reached, the open padlock on every unlock button and the closed one on what is locked (OQ-16).

/** The card's marigold and its words' brown (`oqCard`). */
const CARD_BG = '#fff8e6';
const CARD_FG = '#4a3200';
const CARD_EDGE = '#f2c46b';
const LOCK_TINT = '#8a5d00';

/**
 * The sketch's `oqUnlockBtn` and every "{X} ক্রেডিট দিয়ে …" button: amber, the OPEN padlock first, its words wrapping
 * when they must (two lines inside the order's card), never cut. `dim`: short of credits, it stays, greyed.
 */
export function OpenLockBtn(props: {
  label: string;
  onPress: () => void;
  busy?: boolean;
  dim?: boolean;
  style?: StyleProp<ViewStyle>;
}): React.JSX.Element {
  const off = props.busy === true || props.dim === true;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: off, busy: props.busy === true }}
      accessibilityLabel={props.label}
      disabled={off}
      onPress={props.onPress}
      android_ripple={{ color: 'rgba(16,32,31,0.12)' }}
      style={[styles.lockBtn, props.dim ? styles.dim : null, props.style]}
    >
      {props.busy ? (
        <ActivityIndicator color={color.onAccent} />
      ) : (
        <>
          <Icon name="lockOpen" size={20} color={color.onAccent} />
          <T
            size={15}
            weight={600}
            line={1.3}
            color={color.onAccent}
            style={{ flexShrink: 1, textAlign: 'center' }}
          >
            {props.label}
          </T>
        </>
      )}
    </Pressable>
  );
}

/**
 * The three ways wherever a limit is reached (`oqWays`, §3a): the credits, upgrade, top up; short of credits the top-up
 * leads and the credits button stays, greyed.
 */
export function Ways(props: {
  use: string;
  short: boolean;
  busy?: boolean;
  onUse: () => void;
  onUpgrade: () => void;
  onTopUp: () => void;
  top?: number;
}): React.JSX.Element {
  const use = (
    <OpenLockBtn
      label={props.use}
      dim={props.short}
      busy={props.busy === true}
      onPress={props.onUse}
    />
  );
  const upgrade = (
    <Btn tone="outline" label={ow('upgrade')} onPress={props.onUpgrade} style={styles.wide} />
  );
  return (
    <View style={[styles.ways, { marginTop: props.top ?? 12 }]}>
      {props.short ? (
        <>
          <Btn label={ow('topUp')} onPress={props.onTopUp} style={styles.wide} />
          {upgrade}
          {use}
        </>
      ) : (
        <>
          {use}
          {upgrade}
          <Btn tone="outline" label={ow('topUp')} onPress={props.onTopUp} style={styles.wide} />
        </>
      )}
    </View>
  );
}

/** "আপনার আছে [coin] 4,350 ক্রেডিট": the coin before the figure, inside the line (`oqCr`). */
export function HaveCredits(props: {
  amount: string;
  size: number;
  color: string;
  line?: number;
  after?: string;
}): React.JSX.Element {
  return (
    <T size={props.size} line={props.line ?? 1.55} color={props.color}>
      {`${ow('have')} `}
      <InlineCoin color={props.color} />
      {credits(props.amount)}
      {props.after ? ` · ${props.after}` : ''}
    </T>
  );
}

/** The coin inside a line of words, 4dp before its figure (`oqCr`). */
export function InlineCoin(props: { color: string }): React.JSX.Element {
  return (
    <View style={styles.coinWrap}>
      <CreditCoin size={14} color={props.color} />
    </View>
  );
}

/** Words that keep together on one line (the sketch's white-space:nowrap): "প্রোডাক্ট দেখুন ›". */
const together = (text: string): string => text.replace(/ /g, '\u00a0');

/**
 * OQ-D1, OQ-D3 (`oqDown`): under the smaller plan's button, a line per extra with the way to lower it, what it costs a
 * month while it stays, and how it is paid.
 */
export function DownBox(props: {
  lines: DownLine[];
  monthly: { text: string; amount: string };
  how: string;
  onLink: (link: DownLine['link']) => void;
}): React.JSX.Element {
  const linkWord = (link: DownLine['link']): string =>
    ow(link === 'products' ? 'dSeeProducts' : link === 'files' ? 'dSeeFiles' : 'dSeeTeam');
  return (
    <View style={styles.downBox}>
      {props.lines.map((line) => (
        <View key={line.link} style={styles.downLine}>
          <View style={{ marginTop: 1 }}>
            <Icon name="add" size={20} color={LOCK_TINT} />
          </View>
          <Pressable
            accessibilityRole="link"
            style={{ flex: 1 }}
            onPress={() => {
              props.onLink(line.link);
            }}
          >
            <T size={13.5} line={1.45} color={CARD_FG}>
              {`${line.text} `}
              <InlineCoin color={CARD_FG} />
              {`${credits(line.amount)} `}
              <T size={13.5} weight={700} color={color.primary}>
                {together(`${linkWord(line.link)} ›`)}
              </T>
            </T>
          </Pressable>
        </View>
      ))}
      <T size={13.5} line={1.5} color={CARD_FG} style={{ marginTop: 8 }}>
        <T size={13.5} weight={700} line={1.5} color={CARD_FG}>
          {`${props.monthly.text} `}
          <InlineCoin color={CARD_FG} />
          {`${credits(props.monthly.amount)}।`}
        </T>
        {` ${props.how}`}
      </T>
    </View>
  );
}

/** OQ-D2: nothing extra on the smaller plan: what fits, each in green. */
export function FitLines(props: { lines: string[] }): React.JSX.Element {
  return (
    <View>
      {props.lines.map((line) => (
        <View key={line} style={styles.fitLine}>
          <View style={{ marginTop: 1 }}>
            <Icon name="check" size={20} color="#1b6b34" />
          </View>
          <T size={13.5} line={1.45} color="#14521a" style={{ flex: 1 }}>
            {line}
          </T>
        </View>
      ))}
    </View>
  );
}

/**
 * OQ-02, OQ-05, OQ-06 (`oqCard`): a locked order's card on top of the order: what is locked and why, then the way out
 * this person has (OQ-15: staff who may not spend the credits are told who can).
 */
export function LockCard(props: {
  view: OverQuotaView;
  busy?: boolean;
  onUnlock: () => void;
  onUpgrade: () => void;
  onTopUp: () => void;
  onPlan: () => void;
}): React.JSX.Element {
  const { view } = props;
  const way = lockWayOf(view);
  const p = (text: string): React.JSX.Element => (
    <T size={14} line={1.55} color={CARD_FG} style={{ marginTop: 6 }}>
      {text}
    </T>
  );
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Icon name="lock" size={20} color={LOCK_TINT} />
        <T size={16} weight={700} color={CARD_FG}>
          {ow('title')}
        </T>
      </View>
      {p(lockLine(view))}
      {way === 'trial' ? (
        <View style={{ marginTop: 12 }}>
          <Btn label={ow('choosePlan')} onPress={props.onPlan} style={styles.wide} />
        </View>
      ) : way === 'staff' ? (
        p(ow('askOwner'))
      ) : (
        <>
          {way === 'short'
            ? p(
                ow('needs', {
                  need: credits(view.rates.unlock),
                  have: credits(view.credits),
                }),
              )
            : null}
          <Ways
            use={ow('unlock', { credits: credits(view.rates.unlock) })}
            short={way === 'short'}
            busy={props.busy === true}
            onUse={props.onUnlock}
            onUpgrade={props.onUpgrade}
            onTopUp={props.onTopUp}
          />
          {way === 'pay' ? (
            <View style={{ marginTop: 6 }}>
              <HaveCredits amount={view.credits} size={14} color={CARD_FG} after={ow('fake')} />
            </View>
          ) : null}
        </>
      )}
    </View>
  );
}

/** OQ-04: Home's card once anything is locked: unlock them all with credits, upgrade, top up (or a trial's plan). */
export function HomeLockCard(props: {
  view: OverQuotaView;
  title: string;
  body: string;
  way: 'trial' | 'staff' | 'short' | 'pay';
  unlockAll: string;
  onUnlockAll: () => void;
  onUpgrade: () => void;
  onTopUp: () => void;
  onPlan: () => void;
}): React.JSX.Element {
  return (
    <View style={[styles.card, styles.homeCard]}>
      <View style={styles.homeHead}>
        <View style={{ marginTop: 2 }}>
          <Icon name="lock" size={20} color={LOCK_TINT} />
        </View>
        <T size={15.5} weight={700} line={1.4} color={CARD_FG} style={{ flex: 1 }}>
          {props.title}
        </T>
      </View>
      <T size={13.5} line={1.5} color={CARD_FG} style={{ marginTop: 6 }}>
        {props.body}
      </T>
      {props.way === 'trial' ? (
        <View style={{ marginTop: 12 }}>
          <Btn label={ow('choosePlan')} onPress={props.onPlan} style={styles.wide} />
        </View>
      ) : props.way === 'staff' ? null : (
        <>
          <Ways
            use={props.unlockAll}
            short={props.way === 'short'}
            onUse={props.onUnlockAll}
            onUpgrade={props.onUpgrade}
            onTopUp={props.onTopUp}
          />
          <View style={{ marginTop: 8 }}>
            <HaveCredits amount={props.view.credits} size={13} line={1.45} color={CARD_FG} />
          </View>
        </>
      )}
    </View>
  );
}

/** OQ-01, OQ-08: the line over the orders: how many are locked, and "সব আনলক ›" (a trial's "প্ল্যান নিন ›"). */
export function ListTop(props: {
  lead: string;
  words: string;
  link: string | null;
  onPress: () => void;
}): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={props.link === null}
      onPress={props.onPress}
      style={styles.top}
    >
      <Note kind="info" icon="lock" style={{ marginHorizontal: 0, marginBottom: 0 }}>
        <T size={13.5} weight={700} line={1.5} color={CARD_FG}>
          {props.lead}
        </T>
        {props.words}
        {props.link ? (
          <T size={13.5} weight={700} line={1.5} color={CARD_FG}>
            {props.link}
          </T>
        ) : null}
      </Note>
    </Pressable>
  );
}

/** The "লক করা" chip on a locked row (OQ-01): the marigold of the order's own pill. */
export function LockedChip(): React.JSX.Element {
  return (
    <View style={styles.chip}>
      <T size={12} weight={600} line={1.2} color={CARD_FG} clip>
        {ow('locked')}
      </T>
    </View>
  );
}

/**
 * A sheet's line (`kv`): its words muted, its figure on the right; the total bold. Long words wrap (decision 23's
 * "আপনার টপ-আপ করা ক্রেডিট থেকে কাটা হবে"), the figure keeps to one line.
 */
export function SheetLine(props: { row: SheetRow }): React.JSX.Element {
  return (
    <View style={styles.kv}>
      <T
        size={14.5}
        weight={props.row.bold ? 700 : 400}
        color={color.onSurfaceVariant}
        style={{ flexShrink: 1 }}
      >
        {props.row.k}
      </T>
      <T size={14.5} weight={props.row.bold ? 700 : 600} clip style={{ textAlign: 'right' }}>
        {props.row.v}
      </T>
    </View>
  );
}

/** An add-on offered under a sheet's ways: its question and, in teal, the add-on with its price. */
function AddonLine(props: { ask: string; line: string; onPress: () => void }): React.JSX.Element {
  return (
    <Pressable accessibilityRole="link" onPress={props.onPress} hitSlop={6}>
      <T size={13.5} color={color.onSurfaceVariant}>
        {`${props.ask} `}
        <T size={13.5} weight={700} color={color.primary}>
          {props.line}
        </T>
      </T>
    </Pressable>
  );
}

/**
 * OQ-P1, OQ-P2, OQ-P4, OQ-S1, OQ-ST1, OQ-ST2 (`oqProduct`, `oqStore`, `oqSeat`): a limit's sheet -- its lines, the repeat
 * line, what is short, the three ways, then the add-ons that apply and (storage outside a product) the ask-once switch.
 * What was typed stays where it was: the sheet only asks.
 */
export function LimitSheetModal(props: {
  open: boolean;
  view: SheetView | null;
  busy: boolean;
  failure: string | null;
  /** The add-ons on sale for this sheet, as their lines ("+500 প্রোডাক্ট অ্যাড-অন · ৳149"). */
  addons: { products: string | null; storage: string | null };
  askOnce?: { on: boolean; onChange: (on: boolean) => void } | null;
  onUse: () => void;
  onUpgrade: () => void;
  onTopUp: () => void;
  onAddons: () => void;
  onClose: () => void;
}): React.JSX.Element {
  const view = props.view;
  const storage = view?.askOnce === true;
  const products = view?.addons.products && props.addons.products ? props.addons.products : null;
  const space = view?.addons.storage && props.addons.storage ? props.addons.storage : null;
  return (
    <Sheet
      open={props.open && view !== null}
      onClose={props.onClose}
      title={view?.title ?? ''}
      bottom={storage ? 28 : 18}
    >
      {view ? (
        <>
          <View style={styles.rows}>
            {view.rows.map((row) => (
              <SheetLine key={row.k} row={row} />
            ))}
          </View>
          {view.repeat ? (
            <T size={13.5} color={color.onSurfaceVariant} style={styles.repeat}>
              {ow('repeat')}
            </T>
          ) : null}
          {view.short ? (
            <Note kind="err" icon="info">
              {view.short}
            </Note>
          ) : null}
          {props.failure ? (
            <Note kind="err" icon="warn">
              {props.failure}
            </Note>
          ) : null}
          <View style={{ paddingHorizontal: 16 }}>
            <Ways
              use={view.use}
              short={view.short !== null}
              busy={props.busy}
              onUse={props.onUse}
              onUpgrade={props.onUpgrade}
              onTopUp={props.onTopUp}
              top={4}
            />
            {storage && space ? (
              <View style={{ paddingTop: 12, paddingHorizontal: 4 }}>
                <AddonLine ask={ow('sManyAsk')} line={space} onPress={props.onAddons} />
              </View>
            ) : null}
          </View>
          {!storage && products ? (
            <View style={styles.addon}>
              <AddonLine ask={ow('pManyAsk')} line={products} onPress={props.onAddons} />
            </View>
          ) : null}
          {!storage && space ? (
            <View style={styles.addon}>
              <AddonLine ask={ow('sManyAsk')} line={space} onPress={props.onAddons} />
            </View>
          ) : null}
          {storage && props.askOnce ? (
            <View style={styles.askOnce}>
              <Switch
                on={props.askOnce.on}
                onChange={props.askOnce.onChange}
                label={ow('askOnce')}
              />
              <T size={14} line={1.45} style={{ flex: 1 }}>
                {ow('askOnce')}
              </T>
            </View>
          ) : null}
        </>
      ) : null}
    </Sheet>
  );
}

/** OQ-P3 (and the seat's and the storage's): staff who may not spend the credits are told to ask the owner. */
export function OwnerOnlySheet(props: {
  open: boolean;
  title: string;
  sub: string;
  onClose: () => void;
}): React.JSX.Element {
  return (
    <Sheet open={props.open} onClose={props.onClose} title={props.title} sub={props.sub}>
      <View style={{ paddingHorizontal: 16 }}>
        <Btn label={ow('ok')} onPress={props.onClose} style={styles.wide} />
      </View>
    </Sheet>
  );
}

/**
 * OQ-P5, OQ-S4, OQ-ST3 (the owner, 2026-12-25; §3a): a trial past its products, storage or seats has one way out,
 * "প্ল্যান নিন" (as OQ-05's card): no credits, no padlock, no repeat line, no add-ons. What was typed stays where it was.
 */
export function TrialLimitSheet(props: {
  open: boolean;
  title: string;
  sub: string | null;
  onPlan: () => void;
  onClose: () => void;
}): React.JSX.Element {
  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={props.title}
      {...(props.sub ? { sub: props.sub } : {})}
    >
      <View style={{ paddingHorizontal: 16 }}>
        <Btn label={ow('choosePlan')} onPress={props.onPlan} style={styles.wide} />
      </View>
    </Sheet>
  );
}

/** OQ-03: one unlock (or all of them): what it takes, what there is, what stays, and that nothing comes back. */
export function UnlockSheet(props: {
  open: boolean;
  ask: { title: string; take: string; have: string; left: string } | null;
  label: string;
  busy: boolean;
  failure: string | null;
  onUnlock: () => void;
  onClose: () => void;
}): React.JSX.Element {
  const ask = props.ask;
  return (
    <Sheet open={props.open && ask !== null} onClose={props.onClose} title={ask?.title ?? ''}>
      {ask ? (
        <>
          <View style={styles.unlockRows}>
            <SheetLine row={{ k: ow('kvUnlock'), v: ask.take }} />
            <SheetLine row={{ k: ow('have'), v: ask.have }} />
            <SheetLine row={{ k: ow('kvLeft'), v: ask.left }} />
          </View>
          <Note kind="calm" icon="info">
            {ow('noRefund')}
          </Note>
          {props.failure ? (
            <Note kind="err" icon="warn">
              {props.failure}
            </Note>
          ) : null}
          <View style={{ paddingHorizontal: 16 }}>
            <OpenLockBtn label={props.label} busy={props.busy} onPress={props.onUnlock} />
          </View>
        </>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  lockBtn: {
    alignSelf: 'stretch',
    minHeight: 48,
    borderRadius: 24,
    paddingVertical: 10,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: color.accent,
  },
  dim: { opacity: 0.45 },
  wide: { alignSelf: 'stretch' },
  ways: { gap: 8 },
  coinWrap: { width: 18, height: 14, paddingRight: 4, transform: [{ translateY: 2 }] },
  downBox: {
    marginTop: 10,
    paddingTop: 8,
    paddingHorizontal: 12,
    paddingBottom: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: CARD_EDGE,
    backgroundColor: CARD_BG,
  },
  downLine: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 6 },
  fitLine: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 8 },
  card: {
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: CARD_EDGE,
    backgroundColor: CARD_BG,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  homeCard: { marginTop: 12, marginBottom: 0 },
  homeHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  top: { marginHorizontal: 16, marginBottom: 12 },
  chip: {
    flexShrink: 0,
    height: 24,
    paddingHorizontal: 9,
    borderRadius: 12,
    justifyContent: 'center',
    backgroundColor: '#ffefcc',
  },
  kv: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: color.outlineVariant,
  },
  rows: { paddingHorizontal: 20, paddingBottom: 4 },
  unlockRows: { paddingHorizontal: 20, paddingBottom: 8 },
  repeat: { paddingTop: 4, paddingHorizontal: 20, paddingBottom: 12 },
  addon: { paddingTop: 10, paddingHorizontal: 20 },
  askOnce: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 14,
    paddingHorizontal: 20,
  },
});
