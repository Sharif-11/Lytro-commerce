import { canBuy } from '../../config';
import {
  useFocusEffect,
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { useCallback, useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { creditsOf } from '@lytronix/validators/common';
import { failureOf, useHub, useLoad, type RootParams } from '../../hub/hub-context';
import { allows, taka } from '../../hub/rules';
import { Icon, MenuRow, Note, T } from '../../hub/ui/kit';
import { color } from '../../ui/theme';
import type { BillingPayment, BillingTerm, Plan, PlanPriceOption } from '../model';
import {
  credits,
  dayMonth,
  daysUntil,
  genitive,
  invoiceNo,
  paymentChip,
  paymentLine,
  paymentName,
  planNotice,
  rowTime,
  termCredit,
} from '../rules';
import { Banner, Card, Kv, MenuPage, PayChip, PayMark, Pill, Row, StateChip, WideBtn } from '../ui';
import { bw } from '../words';
import { termLabelOf } from './plans';

type Nav = NavigationProp<RootParams>;

/** The credits a plan payment gives once checked (Basic's 5,000), from its plan's fee; null for a plan without them. */
export function paymentCredit(
  payment: BillingPayment,
  plans: readonly Plan[],
  monthPrices: readonly PlanPriceOption[],
): string | null {
  if (payment.kind === 'top_up' || payment.kind === 'addon' || payment.planId === null) return null;
  const plan = plans.find((each) => each.id === payment.planId) ?? null;
  const months = payment.billingTerm?.months ?? 1;
  const monthly =
    monthPrices.find((each) => each.planId === payment.planId)?.price ??
    (months === 1 ? payment.amount : null);
  const credit = termCredit(plan, monthly, months, payment.amount);
  return creditsOf(credit) > 0 ? credit : null;
}

/**
 * Billing (E-04, G-09, G-10): the plan the shop is on with রিনিউ and প্ল্যান বদলান, trust first's notes on the newest
 * plan payment (on and being checked; not found and back as it was), and every payment to Lytro with its wallet's mark.
 * Under them: usage, add-ons, invoices, and stopping at the period's end (E-09; a shop on a plan closes no other way).
 */
export function BillingScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const [pages, setPages] = useState<BillingPayment[]>([]);
  const [page, setPage] = useState(1);
  const [last, setLast] = useState(1);
  const [round, setRound] = useState(0);
  const plans = useLoad(() => hub.billing.plans().catch(() => [] as Plan[]), []);
  const terms = useLoad(() => hub.billing.terms().catch(() => [] as BillingTerm[]), []);
  const month = terms.data?.find((term) => term.months === 1) ?? null;
  const monthPrices = useLoad(
    () => (month === null ? Promise.resolve([]) : hub.billing.prices(month.id).catch(() => [])),
    [month?.id],
  );
  const cancellation = useLoad(
    () => hub.billing.cancellation().catch(() => ({ cancelledAt: null })),
    [round],
  );
  const [stop, setStop] = useState(false);

  useEffect(() => {
    let live = true;
    hub.billing
      .payments(1)
      .then((first) => {
        if (!live) return;
        setPages(first.payments);
        setPage(1);
        setLast(first.pages);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [hub.billing, round]);
  useFocusEffect(
    useCallback(() => {
      setRound((n) => n + 1);
    }, []),
  );

  const tenant = hub.me?.tenant ?? null;
  // PLAY-RELEASE-PLAN §2, PL-05: the Play build's billing is the plan and the history only, nothing to pay.
  const manage = canBuy() && allows(hub.viewer, 'payments:manage');
  const now = new Date();
  const deleted = tenant?.lapseStages
    ? tenant.lapseStages.grace +
      tenant.lapseStages.readOnly +
      tenant.lapseStages.locked +
      tenant.lapseStages.archived
    : 0;
  return (
    <>
      <BillingBody
        state={tenant?.state ?? null}
        planName={tenant?.planName ?? null}
        termLabel={termLabelOf(tenant?.billingTerm)}
        periodEnd={tenant?.periodEnd ?? null}
        payments={pages}
        creditOf={(payment) => paymentCredit(payment, plans.data ?? [], monthPrices.data ?? [])}
        manage={manage}
        cancelledAt={cancellation.data?.cancelledAt ?? null}
        hasMore={page < last}
        now={now}
        onMore={() => {
          void hub.billing.payments(page + 1).then((next) => {
            setPages((all) => [...all, ...next.payments]);
            setPage(next.page);
            setLast(next.pages);
          });
        }}
        onPayment={(id) => {
          navigation.navigate('BillingPayment', { id });
        }}
        onRenew={() => {
          navigation.navigate('Plans', { renew: true, at: Date.now() });
        }}
        onPlans={() => {
          navigation.navigate('Plans');
        }}
        onStop={() => {
          setStop(true);
        }}
        onUndo={() => {
          void hub.billing.undoStop().then(() => {
            hub.toast(bw('undone'));
            setRound((n) => n + 1);
          });
        }}
      />
      <StopDialog
        open={stop}
        date={tenant?.periodEnd ? dayMonth(tenant.periodEnd) : ''}
        viewOnly={tenant?.lapseStages?.grace ?? 3}
        deleted={deleted}
        onClose={() => {
          setStop(false);
        }}
        onStop={async () => {
          await hub.billing.stopAtEnd();
          setStop(false);
          setRound((n) => n + 1);
        }}
      />
    </>
  );
}

/** E-04, G-09, G-10 as drawn, from their values (the preview build shows them with the sketch's). */
export function BillingBody(props: {
  state: string | null;
  planName: string | null;
  termLabel: string;
  periodEnd: string | null;
  payments: BillingPayment[];
  creditOf: (payment: BillingPayment) => string | null;
  manage: boolean;
  cancelledAt: string | null;
  hasMore: boolean;
  now: Date;
  onMore: () => void;
  onPayment: (id: string) => void;
  onRenew: () => void;
  onPlans: () => void;
  onStop: () => void;
  onUndo: () => void;
}): React.JSX.Element {
  const notice = planNotice(props.payments);
  const trusted = notice !== null && notice.trustedAt !== null && notice.trustedAt !== undefined;
  const credit = notice ? props.creditOf(notice) : null;
  const lapsing = props.state === 'active' || props.state === 'grace';
  const left = daysUntil(props.periodEnd, props.now);
  const back = notice?.state === 'rejected' ? notice : null;
  const backBar = back !== null;
  return (
    <MenuPage title={bw('billingT')}>
      {back ? (
        <Banner
          tone="red"
          icon="warn"
          text={
            trusted
              ? bw('trustedBackBar', { amount: taka(back.amount) })
              : bw('rejectedBar', { amount: taka(back.amount), note: back.note ?? '' })
          }
          action={bw('seeNote')}
          onAction={() => {
            props.onPayment(back.id);
          }}
        />
      ) : null}
      {props.cancelledAt !== null && props.periodEnd !== null ? (
        <Banner
          tone="amber"
          icon="info"
          text={bw('stopBanner', { date: dayMonth(props.periodEnd) })}
          {...(props.manage ? { action: bw('undo'), onAction: props.onUndo } : {})}
        />
      ) : null}
      <Card
        style={[styles.planCard, backBar || props.cancelledAt !== null ? { marginTop: 12 } : null]}
      >
        <T size={12.5} color={color.onSurfaceVariant}>
          {bw('currentPlan')}
        </T>
        <View style={styles.planTitle}>
          <T size={17} weight={700}>
            {props.state === 'trial'
              ? bw('trialName')
              : props.termLabel
                ? `${props.planName ?? ''} · ${props.termLabel}`
                : (props.planName ?? '')}
          </T>
          {notice?.state === 'checking' && trusted ? (
            <Pill label={bw('st.trusted')} tone="p" />
          ) : null}
        </View>
        {lapsing && props.periodEnd !== null && !trusted ? (
          <T size={13} color={color.onSurfaceVariant}>
            {bw('untilLeft', { date: dayMonth(props.periodEnd), n: left })}
          </T>
        ) : null}
        {props.manage && !trusted && !backBar ? (
          <View style={styles.planButtons}>
            {lapsing ? (
              <>
                <WideBtn label={bw('renew')} onPress={props.onRenew} style={styles.small} />
                <WideBtn
                  label={bw('changePlan')}
                  tone="outline"
                  onPress={props.onPlans}
                  style={styles.small}
                />
              </>
            ) : (
              <WideBtn
                label={bw('seePlans')}
                tone="outline"
                onPress={props.onPlans}
                style={styles.small}
              />
            )}
          </View>
        ) : null}
      </Card>
      {notice?.state === 'checking' ? (
        trusted ? (
          <>
            <Note kind="info" icon="clock">
              {bw(notice.kind === 'addon' ? 'trustedAddonLead' : 'trustedLead')}
            </Note>
            {credit !== null ? (
              <Note kind="calm" icon="wallet">
                {bw('creditsAfterCheck', { plan: genitivePlan(notice), credits: credits(credit) })}
              </Note>
            ) : null}
          </>
        ) : (
          <Note kind="info" icon="clock">
            {bw('pendingNow', { amount: taka(notice.amount) })}
          </Note>
        )
      ) : null}
      {back ? (
        <Note kind="err" icon="warn">
          {bw(trusted ? 'trustedBackLead' : 'rejectedLead')}
        </Note>
      ) : null}
      {props.payments.length === 0 ? (
        <T
          size={13.5}
          color={color.onSurfaceVariant}
          line={1.5}
          style={{ paddingHorizontal: 20, paddingVertical: 8 }}
        >
          {bw('blEmpty')}
        </T>
      ) : null}
      {props.payments.map((payment) => (
        <PaymentRow
          key={payment.id}
          payment={payment}
          now={props.now}
          onPress={() => {
            props.onPayment(payment.id);
          }}
        />
      ))}
      {props.hasMore ? (
        <Pressable onPress={props.onMore} style={styles.more}>
          <T size={14} weight={600} color={color.primary}>
            {bw('showEarlier')}
          </T>
        </Pressable>
      ) : null}
      {back ? (
        <>
          {credit !== null && trusted ? (
            <T
              size={12.5}
              color={color.onSurfaceVariant}
              style={{ paddingVertical: 8, paddingHorizontal: 20 }}
            >
              {bw('noCreditGiven')}
            </T>
          ) : null}
          {props.manage ? (
            <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
              <WideBtn label={bw('payAgain')} onPress={props.onPlans} />
            </View>
          ) : null}
        </>
      ) : null}
      {props.manage && props.state === 'active' && props.cancelledAt === null ? (
        <View style={styles.links}>
          <MenuRow
            icon="power-settings-new"
            label={bw('closeShopRow')}
            red
            onPress={props.onStop}
          />
        </View>
      ) : null}
    </MenuPage>
  );
}

function genitivePlan(payment: BillingPayment): string {
  return genitive(payment.planName ?? '');
}

/** G-09/G-10's row (`gBillRow`): the wallet's mark (a receipt for credits), the name, the line, the amount and its chip. */
function PaymentRow(props: {
  payment: BillingPayment;
  now: Date;
  onPress: () => void;
}): React.JSX.Element {
  const chip = paymentChip(props.payment);
  const method = props.payment.method;
  return (
    <Row
      onPress={props.onPress}
      titleSize={15}
      lead={
        method !== null && method !== 'balance' ? (
          <PayMark method={method} size={40} />
        ) : (
          <View style={[styles.lead, { backgroundColor: '#d3f2ee' }]}>
            <Icon name="receipt" size={20} color="#043b36" />
          </View>
        )
      }
      title={paymentName(props.payment)}
      sub={paymentLine(props.payment, props.now)}
      right={
        <View style={{ alignItems: 'flex-end', gap: 2 }}>
          <T size={14} weight={700}>
            {taka(props.payment.amount)}
          </T>
          <Pill label={chip.label} tone={chip.tone} />
        </View>
      }
    />
  );
}

/** E-09, the dialog (`dlgOn`): the subscription stops at the period's end; a shop on a plan closes no other way. */
function StopDialog(props: {
  open: boolean;
  date: string;
  viewOnly: number;
  deleted: number;
  onClose: () => void;
  onStop: () => Promise<void>;
}): React.JSX.Element {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Modal
      visible={props.open}
      transparent
      animationType="fade"
      onRequestClose={props.onClose}
      statusBarTranslucent
    >
      <Pressable style={styles.scrim} onPress={props.onClose} />
      <View style={styles.dialog}>
        <T size={20} weight={700} line={1.35}>
          {bw('closeShopRow')}
        </T>
        <T size={14.5} color={color.onSurfaceVariant} line={1.55} style={{ marginTop: 10 }}>
          {bw('stopNote', { viewOnly: props.viewOnly, deleted: props.deleted })}
        </T>
        {error ? (
          <T size={13} color={color.error} style={{ marginTop: 8 }}>
            {error}
          </T>
        ) : null}
        <View style={{ gap: 4, marginTop: 18 }}>
          <WideBtn
            tone="danger"
            label={bw('stopBtn', { date: props.date })}
            busy={busy}
            onPress={() => {
              setBusy(true);
              setError(null);
              props
                .onStop()
                .catch((failure: unknown) => {
                  setError(failureOf(failure).text);
                })
                .finally(() => {
                  setBusy(false);
                });
            }}
          />
          <WideBtn tone="text" label={bw('keep')} onPress={props.onClose} />
        </View>
      </View>
    </Modal>
  );
}

/**
 * One payment to Lytro (E-05; E-10 and G-49…G-55 once paid in the app): what for, how, when, the invoice, and what its
 * state means. A request nothing was sent for can be finished (natively) or cancelled; a rejected, lapsed or cancelled
 * one paid again.
 */
export function BillingPaymentScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteProp<RootParams, 'BillingPayment'>>();
  const id = route.params.id;
  const found = useLoad(async () => {
    for (let page = 1; page <= 5; page += 1) {
      const result = await hub.billing.payments(page);
      const hit = result.payments.find((payment) => payment.id === id);
      if (hit) return hit;
      if (page >= result.pages) break;
    }
    return null;
  }, [id]);
  const [busy, setBusy] = useState(false);
  const payment = found.data;
  const topUp = payment?.kind === 'top_up';
  const manage = canBuy() && allows(hub.viewer, topUp ? 'balance:manage' : 'payments:manage');
  const now = new Date();
  const finish = (): void => {
    if (!payment) return;
    setBusy(true);
    void hub.billing
      .openPage(payment.id, topUp, 'billing')
      .then(() => {
        navigation.navigate('Pay', { paymentId: payment.id, topUp });
      })
      .catch((failure: unknown) => {
        hub.toast(failureOf(failure).text);
      })
      .finally(() => {
        setBusy(false);
      });
  };
  const again = (): void => {
    if (topUp)
      navigation.navigate('Tabs', { screen: 'money', params: { topUp: true, at: Date.now() } });
    else
      navigation.navigate(
        'Plans',
        payment?.kind === 'renewal' ? { renew: true, at: Date.now() } : undefined,
      );
  };
  const foot =
    payment && manage && !payment.earlierShop ? (
      payment.state === 'awaiting' ? (
        <View style={{ flex: 1, gap: 8 }}>
          <WideBtn label={bw('finishPaying')} busy={busy} onPress={finish} />
          <WideBtn
            tone="outline"
            label={bw('cancelThis')}
            style={{ borderColor: color.error }}
            onPress={() => {
              void hub.billing.cancelPayment(payment.id, topUp).then(() => {
                hub.toast(bw('cancelledToast'));
                found.reload();
              });
            }}
          />
        </View>
      ) : payment.state === 'rejected' ||
        payment.state === 'expired' ||
        payment.state === 'cancelled' ? (
        canBuy() ? (
          <WideBtn label={bw('payAgain')} onPress={again} style={{ flex: 1 }} />
        ) : null
      ) : null
    ) : null;
  if (!payment)
    return (
      <MenuPage title={bw('paymentT')}>
        {found.error ? (
          <Note kind="err" icon="warn">
            {failureOf(found.error).text}
          </Note>
        ) : null}
      </MenuPage>
    );
  const chip = paymentChip(payment);
  const trusted = payment.trustedAt !== null && payment.trustedAt !== undefined;
  const lead =
    payment.state === 'awaiting'
      ? bw('awaitingLead', {
          hours: Math.max(
            1,
            Math.ceil(
              (new Date(payment.quotedAt).getTime() + 24 * 3600 * 1000 - now.getTime()) / 3600000,
            ),
          ),
        })
      : payment.state === 'checking'
        ? bw(
            trusted
              ? payment.kind === 'addon'
                ? 'trustedAddonLead'
                : 'trustedLead'
              : 'checkingLead',
          )
        : payment.state === 'rejected'
          ? bw(trusted ? 'trustedBackLead' : 'rejectedLead')
          : payment.state === 'expired'
            ? bw('expiredLead')
            : payment.state === 'cancelled'
              ? bw('cancelledLead')
              : null;
  return (
    <MenuPage title={bw('paymentT')} foot={foot}>
      <View style={{ paddingHorizontal: 20, paddingBottom: 8 }}>
        <T size={28} weight={700}>
          {taka(payment.amount)}
        </T>
        <View style={{ flexDirection: 'row' }}>
          <StateChip label={chip.label} tone={chip.tone} />
        </View>
      </View>
      <View style={{ paddingHorizontal: 20 }}>
        <Kv k={bw('what')} v={paymentName(payment)} />
        {payment.method !== null ? (
          <Kv
            k={bw('how')}
            v={
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                {payment.method === 'balance' ? (
                  <T size={14.5} weight={600}>
                    {bw('fromCreditsShort')}
                  </T>
                ) : (
                  <PayChip method={payment.method} />
                )}
                {payment.transactionId ? (
                  <T size={14.5} weight={600}>
                    {bw('trx', { trx: payment.transactionId })}
                  </T>
                ) : null}
              </View>
            }
          />
        ) : null}
        {payment.senderNumber ? <Kv k={bw('sentFrom')} v={payment.senderNumber} /> : null}
        <Kv
          k={payment.submittedAt ? bw('submittedAt') : bw('requestedAt')}
          v={rowTime(payment.submittedAt ?? payment.quotedAt, now)}
        />
        <Kv
          k={bw('taxInvoice')}
          v={payment.invoice ? invoiceNo(payment.invoice.number) : bw('afterPaid')}
        />
      </View>
      <View style={{ height: 12 }} />
      {payment.state === 'rejected' && payment.note ? (
        <Note kind="err" icon="warn">
          {bw('supportNote', { note: payment.note })}
        </Note>
      ) : null}
      {lead ? (
        <Note kind={payment.state === 'rejected' ? 'err' : 'calm'} icon="clock">
          {lead}
        </Note>
      ) : null}
    </MenuPage>
  );
}

const styles = StyleSheet.create({
  planCard: { marginHorizontal: 16, marginBottom: 12, paddingVertical: 12, paddingHorizontal: 14 },
  planTitle: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  planButtons: { flexDirection: 'row', gap: 8, marginTop: 10 },
  small: { height: 36, alignSelf: 'auto', paddingHorizontal: 14 },
  lead: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  more: { paddingVertical: 14, alignItems: 'center' },
  links: { marginTop: 8 },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(4,20,19,0.42)' },
  dialog: {
    position: 'absolute',
    left: 24,
    right: 24,
    top: '30%',
    backgroundColor: color.surface,
    borderRadius: 28,
    paddingTop: 24,
    paddingHorizontal: 22,
    paddingBottom: 14,
    elevation: 12,
  },
});
