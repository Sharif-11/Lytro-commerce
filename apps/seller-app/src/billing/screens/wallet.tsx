import { canBuy } from '../../config';
import {
  useFocusEffect,
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { creditsOf } from '@lytronix/validators/common';
import { failureOf, useHub, useLoad, type RootParams, type TabParams } from '../../hub/hub-context';
import { taka } from '../../hub/rules';
import { Icon, IconButton, MenuRow, Note, Sheet, T, TealHeader } from '../../hub/ui/kit';
import { NetBar } from '../../ui/net-bar';
import { color } from '../../ui/theme';
import type { Balance, BillingPayment, LedgerEntry } from '../model';
import { credits, isPrepaidCancel, ledgerRow, topUpNotice, topUpPresets } from '../rules';
import { CreditCoin, CreditFigure } from '../credit-coin';
import { Banner, PayMarks, Row, Sec, WideBtn } from '../ui';
import { bw } from '../words';

type Nav = NavigationProp<RootParams> & NavigationProp<TabParams>;

/** Lytro's wallets as method keys ('bKash' → 'bkash'), once each, in the console's order. */
export function providersOf(wallets: readonly { provider: string }[]): string[] {
  return [...new Set(wallets.map((wallet) => wallet.provider.toLowerCase()))];
}

/**
 * The wallet tab (G-01…G-04): the credits in one total, a top-up being checked, the history in credits; the missed renewal
 * that cancelled a plan's credits (G-02) and the read-only shop's frozen credits (G-03). ⋮ leads to the plan, billing,
 * usage, add-ons and invoices.
 */
export function WalletScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteProp<TabParams, 'money'>>();
  const balance = useLoad(() => hub.billing.balance(), []);
  const payments = useLoad(
    () =>
      hub.billing
        .payments(1)
        .then((page) => page.payments)
        .catch(() => [] as BillingPayment[]),
    [],
  );
  const wallets = useLoad(() => hub.billing.platformWallets().catch(() => []), []);
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [cursor, setCursor] = useState<number | null>(null);
  const [round, setRound] = useState(0);
  const [menu, setMenu] = useState(false);
  const [topUp, setTopUp] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    let live = true;
    hub.billing
      .ledger(null)
      .then((page) => {
        if (!live) return;
        setEntries(page.entries);
        setCursor(page.nextCursor);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [hub.billing, round]);

  const reload = useCallback(() => {
    balance.reload();
    payments.reload();
    setRound((n) => n + 1);
  }, []);
  useFocusEffect(reload);

  // Home's টপ-আপ and a "credits are short" link open the sheet here.
  const params = route.params;
  useEffect(() => {
    if (params?.topUp && canBuy()) setTopUp(true);
  }, [params?.at]);

  const more = (): void => {
    if (cursor === null) return;
    void hub.billing.ledger(cursor).then((page) => {
      setEntries((now) => [...now, ...page.entries]);
      setCursor(page.nextCursor);
    });
  };

  const open = (screen: 'Plans' | 'Billing' | 'Usage' | 'Addons' | 'Invoices'): void => {
    setMenu(false);
    navigation.navigate(screen);
  };

  return (
    <View style={styles.screen}>
      <WalletBody
        balance={balance.data}
        state={hub.me?.tenant?.state ?? null}
        planName={hub.me?.tenant?.planName ?? null}
        payments={payments.data ?? []}
        entries={entries}
        hasMore={cursor !== null}
        now={new Date()}
        refreshing={refreshing}
        onRefresh={() => {
          setRefreshing(true);
          reload();
          setTimeout(() => {
            setRefreshing(false);
          }, 600);
        }}
        onMenu={() => {
          setMenu(true);
        }}
        onTopUp={() => {
          setTopUp(true);
        }}
        onPlans={() => {
          navigation.navigate('Plans');
        }}
        onSupport={() => {
          navigation.navigate('Chat');
        }}
        onPayment={(id) => {
          navigation.navigate('BillingPayment', { id });
        }}
        onMore={more}
      />
      <Sheet
        open={menu}
        onClose={() => {
          setMenu(false);
        }}
      >
        <MenuRow
          icon="workspace-premium"
          label={bw('planT')}
          onPress={() => {
            open('Plans');
          }}
        />
        <MenuRow
          icon="receipt"
          label={bw('billingT')}
          onPress={() => {
            open('Billing');
          }}
        />
        <MenuRow
          icon="speed"
          label={bw('usageRow')}
          onPress={() => {
            open('Usage');
          }}
        />
        <MenuRow
          icon="extension"
          label={bw('addonsRow')}
          onPress={() => {
            open('Addons');
          }}
        />
        <MenuRow
          icon="description"
          label={bw('invoicesRow')}
          onPress={() => {
            open('Invoices');
          }}
        />
      </Sheet>
      <TopUpSheet
        open={topUp}
        balance={balance.data}
        wallets={providersOf(wallets.data ?? [])}
        onClose={() => {
          setTopUp(false);
        }}
        onPay={async (amount) => {
          const payment = await hub.billing.quoteTopUp(amount);
          await hub.billing.openPage(payment.id, true, 'balance');
          setTopUp(false);
          navigation.navigate('Pay', { paymentId: payment.id, topUp: true });
        }}
      />
    </View>
  );
}

/** G-01…G-03 as drawn, from their values alone (the preview build shows them with the sketch's). */
export function WalletBody(props: {
  balance: Balance | null;
  state: string | null;
  planName: string | null;
  payments: BillingPayment[];
  entries: LedgerEntry[];
  hasMore: boolean;
  now: Date;
  refreshing?: boolean;
  onRefresh?: () => void;
  onMenu: () => void;
  onTopUp: () => void;
  onPlans: () => void;
  onPayment: (id: string) => void;
  onMore: () => void;
  /** PL-03, PL-04 (PLAY-RELEASE-PLAN §2): the Play build's wallet, status only; its stuck state opens Lytro's chat. */
  play?: boolean;
  onSupport?: () => void;
}): React.JSX.Element {
  const play = props.play ?? !canBuy();
  // PL-04: under a banner it stands 12dp clear, as প্ল্যান নিন did (padTop); under a note, as the note leaves it (pad).
  const supportBtn = (under: 'banner' | 'note'): React.JSX.Element => (
    <View style={under === 'banner' ? styles.padTop : styles.pad}>
      <WideBtn
        label="লিট্রো সাপোর্টে যোগাযোগ করুন"
        tone="outline"
        icon="chat"
        onPress={props.onSupport ?? props.onPlans}
      />
    </View>
  );
  const insets = useSafeAreaInsets();
  const total = props.balance ? creditsOf(props.balance.amount).toLocaleString('en-US') : '';
  const closed = props.balance?.frozen === true || props.state === 'read_only';
  const cancel = props.entries.find(isPrepaidCancel) ?? null;
  const notice = topUpNotice(props.payments);
  return (
    <>
      <TealHeader height={212}>
        <View style={styles.headRow}>
          <T size={20} weight={700} color="#fff" style={{ flex: 1, paddingLeft: 12 }}>
            {bw('walletT')}
          </T>
          <IconButton icon="more" label={bw('billingT')} tint="#fff" onPress={props.onMenu} />
        </View>
        <View style={styles.total}>
          <T size={14} color="rgba(255,255,255,0.92)">
            {bw('yourCredits')}
          </T>
          {/* The credit icon (the owner 2026-12-12: two coins; the web's `ci-credit-b`): 34dp, 8dp before the total. */}
          <View style={styles.totalRow}>
            {total !== '' ? <CreditCoin size={34} color="#fff" /> : null}
            <T size={36} weight={700} color="#fff" line={1.2}>
              {total}
            </T>
          </View>
        </View>
      </TealHeader>
      <ScrollView
        style={{ marginTop: 180 + insets.top }}
        contentContainerStyle={{ paddingBottom: 24 }}
        refreshControl={
          props.onRefresh ? (
            <RefreshControl refreshing={props.refreshing === true} onRefresh={props.onRefresh} />
          ) : undefined
        }
      >
        <NetBar />
        {closed && cancel ? (
          <>
            <Banner
              tone="red"
              icon="lock"
              text={bw('prepaidCancelled', {
                plan: props.planName ?? '',
                n: Math.abs(creditsOf(cancel.amount)).toLocaleString('en-US'),
              })}
              {...(play ? {} : { action: bw('takePlan'), onAction: props.onPlans })}
            />
            {play ? (
              supportBtn('banner')
            ) : (
              <View style={styles.padTop}>
                <WideBtn label={bw('takePlan')} onPress={props.onPlans} />
              </View>
            )}
          </>
        ) : closed ? (
          <>
            <Banner
              tone="red"
              icon="lock"
              text={bw('readOnlyBar')}
              {...(play ? {} : { action: bw('renew'), onAction: props.onPlans })}
            />
            <Note kind="calm" icon="lock">
              {bw('frozenNote')}
            </Note>
            {play ? (
              supportBtn('note')
            ) : (
              <View style={styles.pad}>
                <WideBtn label={bw('takePlan')} onPress={props.onPlans} />
              </View>
            )}
          </>
        ) : (
          <>
            {/* PL-03: the buttons' row goes, and the 12dp it stood clear of the header stays. */}
            {play ? (
              <View style={{ height: 12 }} />
            ) : (
              <View style={styles.buttons}>
                <WideBtn
                  label={bw('creditTopUp')}
                  icon="add"
                  onPress={props.onTopUp}
                  style={{ flexShrink: 0 }}
                />
                <WideBtn
                  label={bw('seePlans')}
                  tone="outline"
                  onPress={props.onPlans}
                  style={{ flex: 1, backgroundColor: '#fff' }}
                />
              </View>
            )}
            {notice?.state === 'checking' ? (
              <Note kind="info" icon="clock">
                {bw('topUpChecking', {
                  amount: taka(notice.amount),
                  credits: credits(notice.amount),
                })}
              </Note>
            ) : notice?.state === 'rejected' ? (
              <Pressable
                onPress={() => {
                  props.onPayment(notice.id);
                }}
              >
                <Note kind="err" icon="warn">
                  {bw('topUpRejected', { amount: taka(notice.amount), note: notice.note ?? '' })}
                </Note>
              </Pressable>
            ) : null}
          </>
        )}
        <Sec title={bw('history')} />
        {props.entries.length === 0 ? (
          <T size={13.5} color={color.onSurfaceVariant} style={{ paddingHorizontal: 20 }}>
            {bw('nothingYet')}
          </T>
        ) : null}
        {props.entries.map((entry) => {
          const row = ledgerRow(entry, props.payments, props.now);
          return (
            <Row
              key={entry.id}
              pad={20}
              padV={9}
              titleSize={14.5}
              title={row.title}
              sub={row.sub}
              right={
                // The credit icon (`ci-credit-b`'s history): −[coins]2,775.
                <CreditFigure
                  figure={row.amount}
                  size={14}
                  textSize={14}
                  color={row.plus ? '#14521a' : color.error}
                />
              }
            />
          );
        })}
        {props.hasMore ? (
          <Pressable onPress={props.onMore} style={styles.more}>
            <T size={14} weight={600} color={color.primary}>
              {bw('showEarlier')}
            </T>
          </Pressable>
        ) : null}
      </ScrollView>
    </>
  );
}

/**
 * G-04: a credit top-up of ৳10/20/50/100, as 1,000…10,000 credits. It waits for Lytro's check: a top-up is never trusted.
 * Nothing moves until "৳50 পাঠান", which opens the payment natively.
 */
export function TopUpSheet(props: {
  open: boolean;
  balance: Balance | null;
  wallets: readonly string[];
  onClose: () => void;
  onPay: (amount: number) => Promise<void>;
  initial?: number;
}): React.JSX.Element {
  const min = props.balance?.topUpMin ?? 10;
  const max = props.balance?.topUpMax ?? 2000;
  const presets = topUpPresets(min, max);
  const amounts = presets.length > 0 ? presets : [min];
  const [amount, setAmount] = useState(
    props.initial ?? (amounts.includes(50) ? 50 : (amounts[0] ?? min)),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={bw('creditTopUp')}
      sub={bw('topUpSub', {
        min: taka(min),
        minCredits: credits(min),
        max: taka(max),
        maxCredits: credits(max),
      })}
    >
      <View style={styles.amounts}>
        {amounts.map((value) => (
          <Pressable
            key={value}
            accessibilityRole="radio"
            accessibilityState={{ checked: value === amount }}
            onPress={() => {
              setAmount(value);
            }}
            style={[styles.amount, value === amount ? styles.amountOn : null]}
          >
            <T
              size={15}
              weight={700}
              color={value === amount ? color.onSecondaryContainer : color.onSurfaceVariant}
              line={1.3}
            >
              {taka(value)}
            </T>
            {/* The credit icon (`ci-topup-b`): ৳50 over [coins]5,000, the coins 3dp before the number. */}
            <View style={styles.choiceCredits}>
              <CreditCoin
                size={13}
                color={value === amount ? color.onSecondaryContainer : color.onSurfaceVariant}
                style={{ marginRight: 3 }}
              />
              <T
                size={11}
                color={value === amount ? color.onSecondaryContainer : color.onSurfaceVariant}
                line={1.3}
                style={{ opacity: 0.8 }}
              >
                {creditsOf(value).toLocaleString('en-US')}
              </T>
            </View>
          </Pressable>
        ))}
      </View>
      <View style={styles.becomes}>
        <Icon name="add" size={20} color="#043b36" />
        <T size={14} weight={600} color="#043b36">
          {bw('becomes', { amount: taka(amount), credits: credits(amount) })}
        </T>
      </View>
      <PayMarks lead={bw('howToSend')} methods={props.wallets} />
      <T size={12.5} color={color.onSurfaceVariant} line={1.5} style={styles.note}>
        {bw('topUpNote')}
      </T>
      {error ? (
        <Note kind="err" icon="warn">
          {error}
        </Note>
      ) : null}
      <View style={{ paddingHorizontal: 16 }}>
        <WideBtn
          label={bw('send', { amount: taka(amount) })}
          busy={busy}
          onPress={() => {
            setBusy(true);
            setError(null);
            props
              .onPay(amount)
              .catch((failure: unknown) => {
                setError(failureOf(failure).text);
              })
              .finally(() => {
                setBusy(false);
              });
          }}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface },
  headRow: { marginTop: 4, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4 },
  total: { position: 'absolute', top: 60, left: 20, right: 20 },
  totalRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  choiceCredits: { flexDirection: 'row', alignItems: 'center' },
  buttons: {
    flexDirection: 'row',
    gap: 10,
    paddingTop: 12,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  padTop: { paddingTop: 12, paddingHorizontal: 16, paddingBottom: 8 },
  pad: { paddingHorizontal: 16, paddingBottom: 8 },
  more: { paddingVertical: 14, alignItems: 'center' },
  amounts: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 12 },
  amount: {
    flex: 1,
    height: 54,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: color.outlineVariant,
    backgroundColor: color.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  amountOn: { backgroundColor: color.secondaryContainer, borderColor: 'transparent' },
  becomes: {
    marginHorizontal: 16,
    marginBottom: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: '#e6f4f1',
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  note: { paddingHorizontal: 20, paddingBottom: 12 },
});
