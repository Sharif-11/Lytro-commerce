import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { failureOf, useHub } from '../../hub/hub-context';
import type { Order } from '../../hub/model';
import { isoDay, taka } from '../../hub/rules';
import { DatesSheet } from '../../hub/ui/dates-sheet';
import { Field } from '../../hub/ui/field';
import { Opt } from '../../billing/ui';
import { Btn, Chip, Note, Sheet, T } from '../../hub/ui/kit';
import { color } from '../../ui/theme';
import type { PaymentFilter, PaymentMethod, PaymentRejectReason, ShopPayment } from '../model';
import {
  approveFigures,
  arrivedAtFirst,
  dayInWords,
  FILTER_METHODS,
  methodName,
  momentWords,
  orderRef,
  rejectReady,
  rejectWord,
  REJECT_REASONS,
  reviewLineOf,
} from '../rules';
import { MethodTile } from '../ui';
import { yw } from '../words';

/** The person the order is for, once it is read (the list names only the order). */
function useOrderOf(payment: ShopPayment): Order | null {
  const hub = useHub();
  const [order, setOrder] = useState<Order | null>(null);
  useEffect(() => {
    let live = true;
    hub.api
      .order(payment.order.id)
      .then((found) => {
        if (live) setOrder(found);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [hub.api, payment.order.id]);
  return order;
}

/** "মারিয়া আহমেদ · অর্ডার #261203-0003": the list's name, else the order's once read, else the order alone. */
function whoLine(payment: ShopPayment, order: Order | null): string {
  const ref = yw('orderNo', { order: orderRef(payment.order.orderNumber) });
  const name = payment.order.customerName ?? order?.customerName ?? null;
  return name ? `${name} · ${ref}` : ref;
}

/**
 * C-29: approving a payment (the web's ApproveSheet; VER-01, PAY-15). The sketch's head and rows, its note, then what
 * arrived: it starts as what the SMS says, else what was asked, and can be changed (verify what arrived, Slice 5.3);
 * the order keeps what stays due. Nothing moves until the button with the amount on it is tapped.
 */
export function ApproveSheet(props: {
  payment: ShopPayment;
  now: Date;
  /** The preview build's order (the sketch's customer and due). */
  order?: Order | null;
  onClose: () => void;
  onReject: () => void;
  onApprove: (amount: string) => Promise<void>;
}): React.JSX.Element {
  const read = useOrderOf(props.payment);
  const order = props.order === undefined ? read : props.order;
  const { payment } = props;
  const [typed, setTyped] = useState(arrivedAtFirst(payment));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tooMuch, setTooMuch] = useState(false);
  const figures = approveFigures(payment, typed);
  const line = reviewLineOf(payment, false);
  const rows: [string, string][] = [
    [yw('sentFrom'), payment.senderNumber ?? '–'],
    ['TrxID', payment.transactionId ?? '–'],
    [yw('when'), momentWords(payment.at, props.now)],
    ...(order ? ([[yw('orderDue'), taka(order.due)]] as [string, string][]) : []),
  ];
  return (
    <Sheet open onClose={props.onClose}>
      <View style={styles.head}>
        <MethodTile method={payment.method} size={44} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T size={22} weight={700}>
            {taka(payment.amount)}
          </T>
          <T size={13} color={color.onSurfaceVariant} lines={1}>
            {whoLine(payment, order)}
          </T>
        </View>
      </View>
      <View style={styles.rows}>
        {rows.map(([label, value], index) => (
          <View key={label} style={[styles.kv, index > 0 ? styles.kvLine : null]}>
            <T size={14} color={color.onSurfaceVariant}>
              {label}
            </T>
            <T size={14} weight={700}>
              {value}
            </T>
          </View>
        ))}
      </View>
      <Field
        label={yw('arrived')}
        value={typed}
        prefix="৳"
        keyboard="decimal-pad"
        style={{ marginTop: -2 }}
        onChange={(text) => {
          setTyped(text.replace(/[^\d.]/g, ''));
          setTooMuch(false);
          setError(null);
        }}
        {...(tooMuch
          ? { error: yw('tooMuch') }
          : {
              help: figures.differs
                ? yw('smsHelp', {
                    sms: taka(payment.receipt?.amount ?? '0'),
                    asked: taka(payment.amount),
                  })
                : yw('askedHelp', { asked: taka(payment.amount) }),
            })}
      />
      {figures.amount !== null && figures.leftDue > 0 ? (
        <Note kind="calm" icon="info" style={styles.note}>
          {yw('leftDue', { amount: taka(figures.leftDue) })}
        </Note>
      ) : null}
      <Note kind="info" icon="info" small style={styles.note}>
        {line?.text ?? yw('checkInApp', { wallet: methodName(payment.method) })}
      </Note>
      {error ? (
        <Note kind="err" icon="warn" style={styles.note}>
          {error}
        </Note>
      ) : null}
      <View style={styles.buttons}>
        <Btn
          tone="outline"
          label={yw('reject')}
          textColor={color.error}
          onPress={props.onReject}
          style={[styles.rejectBtn, { flex: 1 }]}
        />
        <Btn
          icon="check"
          label={
            figures.amount !== null
              ? yw('approveAmount', { amount: taka(figures.amount) })
              : yw('approve')
          }
          busy={busy}
          disabled={figures.amount === null}
          onPress={() => {
            if (figures.amount === null) return;
            setBusy(true);
            props
              .onApprove(String(figures.amount))
              .catch((failure: unknown) => {
                const known = failureOf(failure);
                if (
                  known.code === 'validation_failed' ||
                  /amount/i.test(JSON.stringify(known.details))
                )
                  setTooMuch(true);
                else setError(known.text);
              })
              .finally(() => {
                setBusy(false);
              });
          }}
          style={{ flex: 1.6 }}
        />
      </View>
    </Sheet>
  );
}

/**
 * C-72: rejecting (the web's RejectSheet; PAY-14, D5-4). The sheet is the confirm: why (অন্য কারণ needs the note the
 * shopper reads), what happens to the order, then রাখুন or the red রিজেক্ট.
 */
export function RejectSheet(props: {
  payment: ShopPayment;
  /** The preview build's choice (the sketch's অন্য কারণ with its note). */
  start?: { reason: PaymentRejectReason; note: string; focused?: boolean };
  onClose: () => void;
  onReject: (reason: PaymentRejectReason, note?: string) => Promise<void>;
}): React.JSX.Element {
  const { payment } = props;
  const [reason, setReason] = useState<PaymentRejectReason>(
    props.start?.reason ?? 'no_payment_found',
  );
  const [note, setNote] = useState(props.start?.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sub = [
    methodName(payment.method),
    taka(payment.amount),
    payment.transactionId ? `TrxID ${payment.transactionId}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <Sheet open onClose={props.onClose} title={yw('rejectTitle')} sub={sub}>
      {REJECT_REASONS.map((each) => (
        <Opt
          key={each}
          on={reason === each}
          title={rejectWord(each)}
          onPress={() => {
            setReason(each);
          }}
        />
      ))}
      {reason === 'other' ? (
        <>
          <Field
            label={yw('note')}
            value={note}
            max={500}
            {...(props.start?.focused ? { focusLook: true } : {})}
            labelBg="#fff"
            style={{ marginTop: 0, marginBottom: 14 }}
            onChange={setNote}
          />
          <T size={12.5} color={color.onSurfaceVariant} style={styles.noteHelp}>
            {yw('noteNeed')}
          </T>
        </>
      ) : null}
      <Note kind="info" icon="warn" style={styles.rejectNote}>
        {payment.source === 'checkout'
          ? yw('rejectCheckout', { order: orderRef(payment.order.orderNumber) })
          : yw('rejectLink')}
      </Note>
      {error ? (
        <Note kind="err" icon="warn" style={styles.note}>
          {error}
        </Note>
      ) : null}
      <View style={styles.buttons}>
        <Btn tone="outline" label={yw('keep')} onPress={props.onClose} style={{ flex: 1 }} />
        <Btn
          tone="danger"
          label={yw('reject')}
          busy={busy}
          disabled={!rejectReady(reason, note)}
          onPress={() => {
            setBusy(true);
            props
              .onReject(reason, reason === 'other' ? note.trim() : undefined)
              .catch((failure: unknown) => {
                setError(failureOf(failure).text);
              })
              .finally(() => {
                setBusy(false);
              });
          }}
          style={{ flex: 1.3 }}
        />
      </View>
    </Sheet>
  );
}

/** "1 ডিসেম্বর" for a filter's day (YYYY-MM-DD), আজ for today, or যেকোনো দিন. */
function dayBox(day: string | undefined, today: string): string {
  if (!day) return yw('any');
  if (day === today) return yw('today');
  return dayInWords(`${day}T06:00:00.000Z`);
}

/**
 * C-70: the filter (the web's FilterSheet, PAY-19): how it came, one way or every way, and the days from and to.
 * মুছে দিন clears both; দেখুন applies them.
 */
export function FilterSheet(props: {
  open: boolean;
  filter: PaymentFilter;
  now: Date;
  onClose: () => void;
  onApply: (filter: PaymentFilter) => void;
}): React.JSX.Element {
  const [method, setMethod] = useState<PaymentMethod | undefined>(props.filter.method);
  const [from, setFrom] = useState<string | undefined>(props.filter.dateFrom);
  const [to, setTo] = useState<string | undefined>(props.filter.dateTo);
  const [dates, setDates] = useState(false);
  useEffect(() => {
    if (!props.open) return;
    setMethod(props.filter.method);
    setFrom(props.filter.dateFrom);
    setTo(props.filter.dateTo);
  }, [props.open]);
  const today = isoDay(props.now);
  return (
    <>
      <Sheet open={props.open && !dates} onClose={props.onClose} title={yw('filterTitle')}>
        <T size={13.5} weight={600} style={styles.label}>
          {yw('method')}
        </T>
        <View style={styles.methods}>
          <Chip
            label={yw('all')}
            on={method === undefined}
            height={36}
            onPress={() => {
              setMethod(undefined);
            }}
          />
          {FILTER_METHODS.map((each) => (
            <Chip
              key={each}
              label={methodName(each)}
              on={method === each}
              height={36}
              onPress={() => {
                setMethod(each);
              }}
            />
          ))}
        </View>
        <View style={styles.days}>
          {(
            [
              ['from', yw('from'), from],
              ['to', yw('to'), to],
            ] as const
          ).map(([key, label, value]) => (
            <Pressable
              key={key}
              accessibilityRole="button"
              onPress={() => {
                setDates(true);
              }}
              style={styles.dayBox}
            >
              <T size={12} color={color.onSurfaceVariant}>
                {label}
              </T>
              <T size={14} weight={600}>
                {dayBox(value, today)}
              </T>
            </Pressable>
          ))}
        </View>
        <View style={styles.buttons}>
          <Btn
            tone="outline"
            label={yw('clearFilter')}
            onPress={() => {
              props.onApply({});
            }}
            style={{ flex: 1 }}
          />
          <Btn
            label={yw('apply')}
            onPress={() => {
              props.onApply({
                ...(method ? { method } : {}),
                ...(from ? { dateFrom: from } : {}),
                ...(to ? { dateTo: to } : {}),
              });
            }}
            style={{ flex: 1.5 }}
          />
        </View>
      </Sheet>
      <DatesSheet
        open={props.open && dates}
        from={from ?? null}
        to={to ?? null}
        now={props.now}
        onClose={() => {
          setDates(false);
        }}
        onApply={(range) => {
          setFrom(range.from ?? undefined);
          setTo(range.to ?? undefined);
          setDates(false);
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 6,
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  rows: {
    marginHorizontal: 16,
    marginBottom: 14,
    paddingVertical: 4,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: color.surfaceLow,
  },
  kv: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 9 },
  kvLine: { borderTopWidth: 1, borderTopColor: color.outlineVariant },
  note: { marginHorizontal: 16, marginBottom: 14 },
  // C-72: the sketch's nt(), 12dp over the buttons (the polish).
  rejectNote: { marginHorizontal: 16, marginBottom: 12 },
  noteHelp: { paddingHorizontal: 20, paddingBottom: 10 },
  buttons: { flexDirection: 'row', gap: 10, paddingHorizontal: 16 },
  rejectBtn: { borderColor: color.error },
  label: { paddingHorizontal: 20, paddingBottom: 6 },
  methods: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
  days: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingBottom: 14 },
  dayBox: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: color.surfaceLow,
  },
});
