import {
  useFocusEffect,
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, StyleSheet, TextInput, View } from 'react-native';
import { SearchPill } from '../../customers/ui';
import { goTo } from '../../hub/go';
import { failureOf, useHub, type Failure, type RootParams } from '../../hub/hub-context';
import { routeOf } from '../../hub/links';
import { allows, taka } from '../../hub/rules';
import { LoadFailed } from '../../hub/ui/failure';
import { AppBar, Btn, Icon, Note, SkeletonRows, T } from '../../hub/ui/kit';
import { color } from '../../ui/theme';
import type {
  ListenerPhones,
  PaymentFilter,
  PhoneReceipt,
  ShopPayment,
  ShopPaymentMethod,
} from '../model';
import {
  dayHeading,
  filtered,
  filters,
  groupByDay,
  methodName,
  orderRef,
  phoneHealth,
  receiptStatusOf,
  reviewLineOf,
  someWalletListens,
  spanWords,
  statusOf,
  statusOfTab,
  tabOf,
  tabsFor,
  tabWord,
  type PaymentTab,
} from '../rules';
import { DayHeading, EmptyPage, Lead, PayRow, TabChips, WaitingCard } from '../ui';
import { yw } from '../words';
import { ApproveSheet, FilterSheet, RejectSheet } from './payment-sheets';

type Nav = NavigationProp<RootParams>;

/** How long typing rests before the list asks the server (the web's 300 ms). */
const TYPING_REST_MS = 300;
/** A phone may verify a payment while the list is open, so what waits is read again this often (the web's). */
const WAITING_POLL_MS = 30_000;

/** One row of the list: a day's heading, a payment, or a receipt. */
type Item =
  | { kind: 'day'; key: string; label: string; first: boolean }
  | { kind: 'payment'; key: string; payment: ShopPayment }
  | { kind: 'receipt'; key: string; receipt: PhoneReceipt };

/** The rows a tab shows: the waiting ones as cards, every other payment and receipt by day (C-69, C-73). */
export function itemsOf(
  tab: PaymentTab,
  payments: readonly ShopPayment[],
  receipts: readonly PhoneReceipt[],
  now: Date,
): Item[] {
  if (tab === 'verify')
    return payments.map((payment) => ({ kind: 'payment', key: payment.id, payment }));
  const rows: Item[] = [];
  if (tab === 'receipts') {
    groupByDay(receipts, (receipt) => receipt.receivedAt).forEach((group, index) => {
      rows.push({
        kind: 'day',
        key: `d${group.key}`,
        label: dayHeading(group.iso, now),
        first: index === 0,
      });
      for (const receipt of group.rows) rows.push({ kind: 'receipt', key: receipt.id, receipt });
    });
    return rows;
  }
  groupByDay(payments, (payment) => payment.at).forEach((group, index) => {
    rows.push({
      kind: 'day',
      key: `d${group.key}`,
      label: dayHeading(group.iso, now),
      first: index === 0,
    });
    for (const payment of group.rows)
      rows.push({ kind: 'payment', key: `${payment.kind}-${payment.id}`, payment });
  });
  return rows;
}

/**
 * C-28, C-69…C-73, C-77…C-79: the shop's incoming money (the web's /payments). What waits to be verified first, as
 * cards with their two decisions; every other payment by status and day; the listener phones' receipts for whoever may
 * verify; the couriers' payouts on their own page. The waiting count is read again every 30 seconds.
 */
export function PaymentsScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteProp<RootParams, 'Payments'>>();
  const mayVerify = allows(hub.viewer, 'payments:verify');
  const mayPhones = allows(hub.viewer, 'listener:read');
  const mayPair = allows(hub.viewer, 'listener:manage');
  const mayMethods = allows(hub.viewer, 'wallets:read');
  const [tab, setTab] = useState<PaymentTab>(tabOf(route.params?.tab, mayVerify));
  useEffect(() => {
    if (route.params?.tab) setTab(tabOf(route.params.tab, mayVerify));
  }, [route.params?.at]);

  const [searching, setSearching] = useState(false);
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const wait = setTimeout(() => {
      setQ(typed.trim());
    }, TYPING_REST_MS);
    return () => {
      clearTimeout(wait);
    };
  }, [typed]);
  const [filter, setFilter] = useState<PaymentFilter>({});
  const [filtering, setFiltering] = useState(false);

  const [payments, setPayments] = useState<ShopPayment[]>([]);
  const [receipts, setReceipts] = useState<PhoneReceipt[]>([]);
  const [page, setPage] = useState<{
    page: number;
    pages: number;
    total: number;
    amount: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [waiting, setWaiting] = useState<number | null>(null);
  const [phones, setPhones] = useState<ListenerPhones | null>(null);
  const [methods, setMethods] = useState<ShopPaymentMethod[] | null>(null);
  const [everTotal, setEverTotal] = useState<number | null>(null);
  const [deciding, setDeciding] = useState<{
    kind: 'approve' | 'reject';
    payment: ShopPayment;
  } | null>(null);

  const load = useCallback(
    (at: number) => {
      setLoading(true);
      const read =
        tab === 'receipts'
          ? hub.payments.receipts(q, at).then((found) => {
              setReceipts((before) => (at === 1 ? found.receipts : [...before, ...found.receipts]));
              setPage({ page: found.page, pages: found.pages, total: found.total, amount: '0' });
            })
          : hub.payments
              .list(
                {
                  ...filter,
                  ...(q ? { q } : {}),
                  ...(statusOfTab(tab) ? { status: statusOfTab(tab) ?? undefined } : {}),
                },
                at,
              )
              .then((found) => {
                setPayments((before) =>
                  at === 1 ? found.payments : [...before, ...found.payments],
                );
                setPage(found);
              });
      read
        .then(() => {
          setFailure(null);
        })
        .catch((error: unknown) => {
          setFailure(failureOf(error));
        })
        .finally(() => {
          setLoading(false);
        });
    },
    [hub.payments, tab, q, filter],
  );

  const readWaiting = useCallback(() => {
    hub.payments
      .toVerify()
      .then(setWaiting)
      .catch(() => undefined);
  }, [hub.payments]);

  useFocusEffect(
    useCallback(() => {
      load(1);
      readWaiting();
      if (mayPhones)
        hub.payments
          .phones()
          .then(setPhones)
          .catch(() => undefined);
      if (mayMethods)
        hub.payments
          .methods()
          .then(setMethods)
          .catch(() => undefined);
      // C-77 is asked only of a shop with no wallet on: is there any payment at all?
      if (hub.home?.checklist?.wallet === false)
        hub.payments
          .list({}, 1)
          .then((found) => {
            setEverTotal(found.total);
          })
          .catch(() => undefined);
      const every = setInterval(() => {
        readWaiting();
        if (tab === 'verify') load(1);
      }, WAITING_POLL_MS);
      return () => {
        clearInterval(every);
      };
    }, [load, readWaiting, tab]),
  );

  const web = (path: string): void => {
    goTo(navigation, routeOf(hub.slug, `/${hub.slug}${path}`));
  };

  return (
    <View style={styles.screen}>
      <PaymentsBody
        tab={tab}
        tabs={tabsFor(mayVerify)}
        waiting={waiting}
        payments={payments}
        receipts={receipts}
        total={page ? { count: page.total, amount: page.amount } : null}
        loading={loading}
        failure={failure}
        phones={mayPhones ? phones : null}
        methods={methods}
        nothingYet={hub.home?.checklist?.wallet === false && everTotal === 0}
        canDecide={mayVerify && hub.viewer.readOnly !== true}
        mayPair={mayPair}
        mayMethods={mayMethods}
        searching={searching}
        typed={typed}
        filtered={filtered(filter)}
        now={new Date()}
        onBack={() => {
          navigation.goBack();
        }}
        onTab={(next) => {
          if (next === 'payouts') {
            navigation.navigate('Payouts');
            return;
          }
          setPayments([]);
          setReceipts([]);
          setPage(null);
          setTab(next);
        }}
        onSearch={() => {
          setSearching((was) => !was);
        }}
        onTyped={setTyped}
        onFilter={() => {
          setFiltering(true);
        }}
        onApprove={(payment) => {
          setDeciding({ kind: 'approve', payment });
        }}
        onReject={(payment) => {
          setDeciding({ kind: 'reject', payment });
        }}
        onOpen={(payment) => {
          navigation.navigate('Payment', { payment });
        }}
        onReceipt={(receipt) => {
          navigation.navigate('Receipt', {
            receipt,
            phone: phones?.devices.find((phone) => phone.id === receipt.deviceId)?.name ?? null,
          });
        }}
        onPhones={() => {
          web('/settings/listener');
        }}
        onAddAccount={() => {
          web('/settings/payment-methods');
        }}
        onMore={() => {
          if (!loading && page && page.page < page.pages) load(page.page + 1);
        }}
        onRetry={() => {
          load(1);
        }}
      />
      <FilterSheet
        open={filtering}
        filter={filter}
        now={new Date()}
        onClose={() => {
          setFiltering(false);
        }}
        onApply={(next) => {
          setFiltering(false);
          setFilter(next);
        }}
      />
      {deciding?.kind === 'approve' ? (
        <ApproveSheet
          payment={deciding.payment}
          now={new Date()}
          onClose={() => {
            setDeciding(null);
          }}
          onReject={() => {
            setDeciding({ kind: 'reject', payment: deciding.payment });
          }}
          onApprove={async (amount) => {
            await hub.payments.verify(deciding.payment.id, amount);
            setDeciding(null);
            hub.toast(
              yw('approved', {
                amount: taka(amount),
                order: orderRef(deciding.payment.order.orderNumber),
              }),
            );
            hub.reloadHome();
            load(1);
            readWaiting();
          }}
        />
      ) : null}
      {deciding?.kind === 'reject' ? (
        <RejectSheet
          payment={deciding.payment}
          onClose={() => {
            setDeciding(null);
          }}
          onReject={async (reason, note) => {
            await hub.payments.reject(deciding.payment.id, reason, note);
            setDeciding(null);
            hub.toast(yw('gotRejected'));
            hub.reloadHome();
            load(1);
            readWaiting();
          }}
        />
      ) : null}
    </View>
  );
}

/** C-28, C-69, C-73, C-77…C-79 as drawn, from what the screen holds (the preview build draws them with the sketch's). */
export function PaymentsBody(props: {
  tab: PaymentTab;
  tabs: readonly PaymentTab[];
  waiting: number | null;
  payments: readonly ShopPayment[];
  receipts: readonly PhoneReceipt[];
  total: { count: number; amount: string } | null;
  loading: boolean;
  failure: Failure | null;
  phones: ListenerPhones | null;
  methods: readonly ShopPaymentMethod[] | null;
  nothingYet: boolean;
  canDecide: boolean;
  mayPair: boolean;
  mayMethods: boolean;
  searching: boolean;
  typed: string;
  filtered: boolean;
  now: Date;
  onBack: () => void;
  onTab: (tab: PaymentTab) => void;
  onSearch: () => void;
  onTyped: (text: string) => void;
  onFilter: () => void;
  onApprove: (payment: ShopPayment) => void;
  onReject: (payment: ShopPayment) => void;
  onOpen: (payment: ShopPayment) => void;
  onReceipt: (receipt: PhoneReceipt) => void;
  onPhones: () => void;
  onAddAccount: () => void;
  onMore: () => void;
  onRetry: () => void;
}): React.JSX.Element {
  const search = useRef<React.ComponentRef<typeof TextInput>>(null);
  const health = props.phones ? phoneHealth(props.phones, props.now) : null;
  const paired = health !== null && health.kind !== 'none';
  const items = itemsOf(props.tab, props.payments, props.receipts, props.now);
  // C-28 draws the search alone over what waits; C-69 the filter beside it (the web filters every status, not receipts).
  const actions = [
    {
      icon: 'search' as const,
      label: yw(props.tab === 'receipts' ? 'searchReceipts' : 'search'),
      onPress: () => {
        props.onSearch();
        setTimeout(() => search.current?.focus(), 50);
      },
    },
    ...(filters(props.tab) && props.tab !== 'verify'
      ? [{ icon: 'tune' as const, label: yw('filterTitle'), onPress: props.onFilter }]
      : []),
  ];
  const phonesLine =
    health && props.tab !== 'payouts' && someWalletListens(props.methods) ? (
      health.kind === 'online' ? (
        // C-28's own line: 13px on the low surface, the SMS icon in teal, centred.
        <View style={styles.seen}>
          <Icon name="sms" size={20} color={color.primary} />
          <T size={13} line={1.45} style={{ flex: 1 }}>
            {yw('phoneSeen', { count: health.minutes })}
          </T>
        </View>
      ) : health.kind === 'offline' ? (
        <Note
          kind="info"
          icon="warn"
          style={styles.note}
          below={
            <View style={styles.noteBtn}>
              <Btn small tone="outline" label={yw('seePhones')} onPress={props.onPhones} />
            </View>
          }
        >
          {yw('phoneOff', { span: spanWords(health.since, props.now) })}
        </Note>
      ) : (
        <Note
          kind="calm"
          icon="sms"
          style={styles.note}
          below={
            props.mayPair ? (
              <View style={styles.noteBtn}>
                <Btn small label={yw('pair')} onPress={props.onPhones} />
              </View>
            ) : undefined
          }
        >
          {yw('noPhone')}
        </Note>
      )
    ) : null;
  const header = (
    <View>
      {props.searching ? (
        <SearchPill
          inputRef={search}
          value={props.typed}
          onChange={props.onTyped}
          placeholder={yw(props.tab === 'receipts' ? 'searchReceipts' : 'search')}
          {...(props.typed !== ''
            ? {
                onClear: () => {
                  props.onTyped('');
                },
              }
            : {})}
        />
      ) : null}
      <TabChips
        tabs={props.tabs.map((tab) => ({
          key: tab,
          label: tabWord(tab),
          ...(tab === 'verify' && props.waiting ? { count: props.waiting } : {}),
        }))}
        on={props.tab}
        onPick={props.onTab}
      />
      {phonesLine}
      {props.tab === 'receipts' && props.receipts.length > 0 ? <Lead>{yw('rLead')}</Lead> : null}
      {props.tab !== 'verify' &&
      props.tab !== 'receipts' &&
      props.total &&
      props.payments.length > 0 ? (
        <TotalLine count={props.total.count} amount={props.total.amount} />
      ) : null}
    </View>
  );
  if (props.nothingYet) {
    return (
      <View style={styles.screen}>
        <AppBar title={yw('title')} onBack={props.onBack} actions={actions} />
        <TabChips
          tabs={props.tabs.map((tab) => ({ key: tab, label: tabWord(tab) }))}
          on={props.tab}
          onPick={props.onTab}
        />
        <EmptyPage
          icon="pay"
          title={yw('newTitle')}
          line={yw('newLine')}
          {...(props.mayMethods
            ? { action: { label: yw('addAccount'), onPress: props.onAddAccount } }
            : {})}
        />
      </View>
    );
  }
  return (
    <View style={styles.screen}>
      <AppBar title={yw('title')} onBack={props.onBack} actions={actions} />
      {props.failure && items.length === 0 ? (
        <>
          {header}
          <LoadFailed title={yw('didntLoad')} failure={props.failure} onRetry={props.onRetry} />
        </>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.key}
          ListHeaderComponent={header}
          keyboardShouldPersistTaps="handled"
          onEndReachedThreshold={0.4}
          onEndReached={props.onMore}
          ListEmptyComponent={
            props.loading ? (
              <SkeletonRows />
            ) : (
              <T size={14} color={color.onSurfaceVariant} style={styles.quiet}>
                {props.tab === 'verify'
                  ? yw(props.typed ? 'emptyList' : 'empty')
                  : props.tab === 'receipts'
                    ? yw(paired ? 'rEmpty' : 'rNoPhone')
                    : yw('emptyList')}
              </T>
            )
          }
          ListFooterComponent={<View style={{ height: 24 }} />}
          renderItem={({ item }) => {
            if (item.kind === 'day') return <DayHeading label={item.label} first={item.first} />;
            if (item.kind === 'receipt') {
              const receipt = item.receipt;
              return (
                <PayRow
                  method={receipt.method ?? 'bkash'}
                  amount={receipt.amount ? taka(receipt.amount) : '—'}
                  state={receiptStatusOf(receipt.status)}
                  line={[receipt.senderNumber, receipt.transactionId].filter(Boolean).join(' · ')}
                  onPress={() => {
                    props.onReceipt(receipt);
                  }}
                />
              );
            }
            const payment = item.payment;
            if (props.tab === 'verify')
              return (
                <WaitingCard
                  payment={payment}
                  line={reviewLineOf(payment, paired)}
                  canDecide={props.canDecide}
                  onApprove={() => {
                    props.onApprove(payment);
                  }}
                  onReject={() => {
                    props.onReject(payment);
                  }}
                />
              );
            return (
              <PayRow
                method={payment.method}
                amount={taka(payment.amount)}
                state={statusOf(payment)}
                // C-69b's "মারিয়া আহমেদ · #261203-0003"; with no name (none given, or erased), what was paid with.
                line={[
                  payment.order.customerName ??
                    (payment.transactionId
                      ? `TrxID ${payment.transactionId}`
                      : methodName(payment.method)),
                  orderRef(payment.order.orderNumber),
                ].join(' · ')}
                onPress={() => {
                  props.onOpen(payment);
                }}
              />
            );
          }}
        />
      )}
    </View>
  );
}

/** C-69's lead: "12টি পেমেন্ট · মোট ৳18,450", the total in the page's own colour and weight. */
function TotalLine(props: { count: number; amount: string }): React.JSX.Element {
  const [before = '', after = ''] = yw('totalN', { count: props.count, amount: '\u0000' }).split(
    '\u0000',
  );
  return (
    <Lead>
      {before}
      <T size={13.5} weight={700}>
        {taka(props.amount)}
      </T>
      {after}
    </Lead>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface },
  note: { marginHorizontal: 16, marginBottom: 10 },
  seen: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: color.surfaceLow,
  },
  noteBtn: { flexDirection: 'row', marginTop: 8 },
  quiet: { paddingHorizontal: 20, paddingTop: 24, textAlign: 'center' },
});
