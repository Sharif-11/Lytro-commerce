import {
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { Kv, MenuPage } from '../../billing/ui';
import { goTo } from '../../hub/go';
import { failureOf, useHub, type Failure, type RootParams } from '../../hub/hub-context';
import { routeOf } from '../../hub/links';
import { allows, taka } from '../../hub/rules';
import { LoadFailed } from '../../hub/ui/failure';
import { AppBar, Btn, Icon, Note, SkeletonRows, T } from '../../hub/ui/kit';
import { color } from '../../ui/theme';
import type { CourierPayout, CourierPayoutDetail, PhoneReceipt, ShopPayment } from '../model';
import {
  courierName,
  dayInWords,
  levelWord,
  methodName,
  momentWords,
  orderRef,
  payoutLine,
  receiptStatusOf,
  rejectWord,
  sourceWord,
  statusOf,
} from '../rules';
import { EmptyPage, Lead, MoneyHead } from '../ui';
import { yw } from '../words';

type Nav = NavigationProp<RootParams>;

/** C-71: one payment's details (the web's PaymentDetailSheet, VER-12), its order a tap away. */
export function PaymentScreen(): React.JSX.Element {
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteProp<RootParams, 'Payment'>>();
  return (
    <PaymentBody
      payment={route.params.payment}
      now={new Date()}
      onBack={() => {
        navigation.goBack();
      }}
      onOrder={() => {
        navigation.navigate('Order', { id: route.params.payment.order.id });
      }}
    />
  );
}

export function PaymentBody(props: {
  payment: ShopPayment;
  now: Date;
  onBack: () => void;
  onOrder: () => void;
}): React.JSX.Element {
  const { payment } = props;
  return (
    <MenuPage
      title={yw('detailTitle')}
      onBack={props.onBack}
      foot={<Btn label={yw('openOrder')} onPress={props.onOrder} style={{ flex: 1 }} />}
    >
      <MoneyHead method={payment.method} amount={taka(payment.amount)} state={statusOf(payment)} />
      {payment.test ? (
        <Note kind="calm" icon="info" style={styles.note}>
          {yw('testNote')}
        </Note>
      ) : null}
      <View style={styles.kvs}>
        <Kv k={yw('wallet')} v={methodName(payment.method)} />
        {payment.senderNumber ? <Kv k={yw('sender')} v={payment.senderNumber} /> : null}
        {payment.transactionId ? <Kv k="TrxID" v={payment.transactionId} /> : null}
        <Kv k={yw('order')} v={orderRef(payment.order.orderNumber)} />
        <Kv k={yw('fromWhere')} v={sourceWord(payment.source)} />
        {payment.verificationLevel ? (
          <Kv k={yw('how')} v={levelWord(payment.verificationLevel)} />
        ) : null}
        {payment.rejectReason ? (
          <Kv k={yw('whyRejected')} v={rejectWord(payment.rejectReason)} />
        ) : null}
        {payment.note ? <Kv k={yw('note')} v={payment.note} /> : null}
        {payment.decidedAt ? (
          <>
            <Kv k={yw('who')} v={payment.decidedBy?.name ?? yw('system')} />
            <Kv k={yw('when')} v={momentWords(payment.decidedAt, props.now)} />
          </>
        ) : (
          <Kv k={yw('when')} v={momentWords(payment.at, props.now)} />
        )}
      </View>
    </MenuPage>
  );
}

/** C-74: one receipt the phone read (the web's ReceiptSheet): what it read, and the SMS itself until it goes (LSN-17). */
export function ReceiptScreen(): React.JSX.Element {
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteProp<RootParams, 'Receipt'>>();
  return (
    <ReceiptBody
      receipt={route.params.receipt}
      phone={route.params.phone}
      now={new Date()}
      onBack={() => {
        navigation.goBack();
      }}
    />
  );
}

export function ReceiptBody(props: {
  receipt: PhoneReceipt;
  /** The phone that read it, for someone who may see the phones. */
  phone: string | null;
  now: Date;
  onBack: () => void;
}): React.JSX.Element {
  const { receipt } = props;
  return (
    <MenuPage title={yw('rTitle')} onBack={props.onBack}>
      <MoneyHead
        method={receipt.method ?? 'bkash'}
        amount={receipt.amount ? taka(receipt.amount) : '—'}
        state={receiptStatusOf(receipt.status)}
      />
      <View style={[styles.kvs, { paddingBottom: 12 }]}>
        {receipt.senderNumber ? <Kv k={yw('sender')} v={receipt.senderNumber} /> : null}
        {receipt.transactionId ? <Kv k="TrxID" v={receipt.transactionId} /> : null}
        {receipt.orderNumber ? <Kv k={yw('order')} v={orderRef(receipt.orderNumber)} /> : null}
        <Kv k={yw('rGot')} v={momentWords(receipt.receivedAt, props.now)} />
        {props.phone ? (
          <Kv k={yw('rPhone')} v={`${props.phone} · ${yw('listenerSuffix')}`} />
        ) : null}
      </View>
      {receipt.status === 'unmatched' ? (
        <Note kind="calm" style={styles.note}>
          {yw('rWaits')}
        </Note>
      ) : null}
      {receipt.text ? (
        <View style={styles.sms}>
          <T size={14} line={1.5}>
            {receipt.text}
          </T>
        </View>
      ) : null}
      <T size={12.5} color={color.onSurfaceVariant} style={styles.gone}>
        {yw('rGone')}
      </T>
    </MenuPage>
  );
}

/**
 * C-75: what couriers paid the shop (the web's PayoutsList; CRR-17), in their own figures, newest first. None connected
 * says to connect one; connected and none paid says the night check brings them.
 */
export function PayoutsScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const [rows, setRows] = useState<CourierPayout[]>([]);
  const [page, setPage] = useState<{ page: number; pages: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [connected, setConnected] = useState<number | null>(null);
  const mayConnect = allows(hub.viewer, 'couriers:manage');
  const load = useCallback(
    (at: number) => {
      setLoading(true);
      hub.payments
        .payouts(at)
        .then((found) => {
          setRows((before) => (at === 1 ? found.payouts : [...before, ...found.payouts]));
          setPage(found);
          setFailure(null);
          if (
            at === 1 &&
            found.payouts.length === 0 &&
            (mayConnect || allows(hub.viewer, 'orders:manage'))
          )
            void hub.payments
              .couriersConnected()
              .then(setConnected)
              .catch(() => undefined);
        })
        .catch((error: unknown) => {
          setFailure(failureOf(error));
        })
        .finally(() => {
          setLoading(false);
        });
    },
    [hub.payments],
  );
  useEffect(() => {
    load(1);
  }, [load]);
  return (
    <PayoutsBody
      rows={rows}
      loading={loading}
      failure={failure}
      noCourier={connected === 0}
      mayConnect={mayConnect}
      onBack={() => {
        navigation.goBack();
      }}
      onOpen={(payout) => {
        navigation.navigate('Payout', { payout });
      }}
      onConnect={() => {
        goTo(navigation, routeOf(hub.slug, `/${hub.slug}/settings/couriers`));
      }}
      onMore={() => {
        if (!loading && page && page.page < page.pages) load(page.page + 1);
      }}
      onRetry={() => {
        load(1);
      }}
    />
  );
}

export function PayoutsBody(props: {
  rows: readonly CourierPayout[];
  loading: boolean;
  failure: Failure | null;
  noCourier: boolean;
  mayConnect: boolean;
  onBack: () => void;
  onOpen: (payout: CourierPayout) => void;
  onConnect: () => void;
  onMore: () => void;
  onRetry: () => void;
}): React.JSX.Element {
  return (
    <View style={styles.screen}>
      <AppBar title={yw('payouts')} onBack={props.onBack} />
      {props.failure && props.rows.length === 0 ? (
        <LoadFailed title={yw('didntLoad')} failure={props.failure} onRetry={props.onRetry} />
      ) : (
        <FlatList
          data={props.rows}
          keyExtractor={(row) => row.id}
          onEndReachedThreshold={0.4}
          onEndReached={props.onMore}
          ListHeaderComponent={props.rows.length > 0 ? <Lead>{yw('payoutsLead')}</Lead> : undefined}
          ListEmptyComponent={
            props.loading ? (
              <SkeletonRows />
            ) : props.noCourier ? (
              <EmptyPage
                icon="truck"
                title={yw('payouts')}
                line={yw('pNoCourier')}
                {...(props.mayConnect
                  ? { action: { label: yw('connectFirst'), onPress: props.onConnect } }
                  : {})}
              />
            ) : (
              <EmptyPage icon="truck" title={yw('payouts')} line={yw('pEmpty')} />
            )
          }
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                props.onOpen(item);
              }}
              android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
              style={styles.row}
            >
              <View style={styles.lead}>
                <Icon name="truck" size={20} color="#0b3a7a" />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <T size={15.5} weight={500} line={1.35}>
                  {`${courierName(item.courierKey)} · ${taka(item.amount)}`}
                </T>
                <T size={13} color={color.onSurfaceVariant} line={1.4}>
                  {payoutLine(item)}
                </T>
              </View>
              <Icon name="chev" size={20} color="#3a4644" />
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

/** C-76: one payout (the web's PayoutSheet): its three figures, how and when, and the shop's orders in it. */
export function PayoutScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteProp<RootParams, 'Payout'>>();
  const { payout } = route.params;
  const [detail, setDetail] = useState<CourierPayoutDetail | null>(null);
  useEffect(() => {
    hub.payments
      .payout(payout.id)
      .then(setDetail)
      .catch(() => undefined);
  }, [hub.payments, payout.id]);
  return (
    <PayoutBody
      payout={payout}
      orders={detail?.orders ?? null}
      onBack={() => {
        navigation.goBack();
      }}
      onOrder={(id) => {
        navigation.navigate('Order', { id });
      }}
    />
  );
}

export function PayoutBody(props: {
  payout: CourierPayout;
  orders: CourierPayoutDetail['orders'] | null;
  onBack: () => void;
  onOrder: (id: string) => void;
}): React.JSX.Element {
  const { payout } = props;
  const name = courierName(payout.courierKey);
  const dash = '–';
  const others = payout.parcels - payout.ours;
  return (
    <MenuPage title={yw('payoutT', { p: payout.payoutId })} onBack={props.onBack}>
      <View style={styles.tiles}>
        {(
          [
            [yw('pAmount'), taka(payout.amount)],
            [yw('pCharges'), payout.charges === null ? dash : taka(payout.charges)],
            [yw('pTotal'), payout.total === null ? dash : taka(payout.total)],
          ] as const
        ).map(([label, value]) => (
          <View key={label} style={styles.tile}>
            <T size={12} color={color.onSurfaceVariant}>
              {label}
            </T>
            <T size={14} weight={700}>
              {value}
            </T>
          </View>
        ))}
      </View>
      <View style={styles.kvs}>
        <Kv k={yw('pMethod')} v={payout.method ?? dash} />
        <Kv k={yw('pPaid')} v={dayInWords(payout.paidAt)} />
        <Kv k={yw('pMade')} v={payout.madeAt ? dayInWords(payout.madeAt) : dash} />
      </View>
      <T size={14} weight={700} style={styles.heading}>
        {yw('pOrders')}
      </T>
      <View style={styles.kvs}>
        {props.orders === null ? (
          <SkeletonRows rows={2} />
        ) : (
          props.orders.map((order) => (
            <Pressable
              key={order.orderId}
              accessibilityRole="button"
              onPress={() => {
                props.onOrder(order.orderId);
              }}
              style={styles.order}
            >
              <T size={14}>{orderRef(order.orderNumber ?? '')}</T>
              <T size={14}>{taka(order.cod)}</T>
            </Pressable>
          ))
        )}
      </View>
      <T size={13} color={color.onSurfaceVariant} line={1.5} style={styles.others}>
        {[others > 0 ? yw('pOthers', { n: others }) : null, yw('pNote', { c: name })]
          .filter(Boolean)
          .join(' ')}
      </T>
    </MenuPage>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface },
  kvs: { paddingHorizontal: 20 },
  note: { marginHorizontal: 16, marginBottom: 12 },
  sms: {
    marginHorizontal: 20,
    marginBottom: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: color.surfaceLow,
  },
  gone: { paddingHorizontal: 20 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 10,
    paddingHorizontal: 16,
    minHeight: 56,
  },
  lead: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#dde8ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tiles: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 10 },
  tile: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: color.surfaceLow,
  },
  heading: { paddingTop: 14, paddingHorizontal: 20, paddingBottom: 4 },
  order: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: color.outlineVariant,
  },
  others: { paddingTop: 10, paddingHorizontal: 20 },
});
