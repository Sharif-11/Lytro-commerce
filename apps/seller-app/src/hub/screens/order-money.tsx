import { useEffect, useState } from 'react';
import { Linking, Pressable, Share, StyleSheet, View } from 'react-native';
import { copyText } from '../../../modules/lytro-share/src';
import { color } from '../../ui/theme';
import { failureOf, useHub, type Failure } from '../hub-context';
import type { Order, OrderPayment, PaymentLink } from '../model';
import {
  amountOf,
  autoVerified,
  clock,
  dayWord,
  isWallet,
  linkAmounts,
  localPhone,
  PAY_METHODS,
  paymentReady,
  refundable,
  taka,
  voidable,
  whatsappLink,
  type PayMethod,
} from '../rules';
import { Dialog, DialogText, Segments, TextButton } from '../ui/dialog';
import { ErrorNote } from '../ui/failure';
import { Field } from '../ui/field';
import { Btn, Icon, Note, Sheet, T } from '../ui/kit';
import { WalletChip, WalletMark } from '../ui/wallet';
import { hw, hwOf } from '../words';

/** A payment's way, as the web names it (bKash, ক্যাশ, ব্যাংক…). */
export const methodWord = (method: string): string => hwOf('m_', method);

/**
 * The order's payments (the web's PaymentsCard, ORD-15, PAY-20): each with its way, amount, TrxID and who recorded it;
 * রিফান্ড and ভয়েড where allowed, a voided or refunded one struck through. Shown once the order has a payment; with
 * none, ⋮ records one or sends a link.
 */
export function PaymentsCard(props: {
  order: Order;
  now: Date;
  canRecord: boolean;
  canLink: boolean;
  onRecord: () => void;
  onLink: () => void;
  onVoid: (payment: OrderPayment) => void;
  onRefund: (payment: OrderPayment) => void;
}): React.JSX.Element | null {
  const hub = useHub();
  if (props.order.payments.length === 0) return null;
  const when = (iso: string): string => `${dayWord(iso, props.now)} ${clock(iso)}`;
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <T size={15} weight={700} style={{ flex: 1 }}>
          {hw('paymentsT')}
        </T>
        {props.canRecord ? (
          <TextButton label={hw('recordTitle')} onPress={props.onRecord} style={{ padding: 0 }} />
        ) : null}
      </View>
      {props.order.payments.map((payment) => {
        const gone = payment.voided !== null || payment.refunded !== null;
        const auto = autoVerified(payment);
        const cashLike = payment.method === 'cash_on_delivery' || payment.method === 'cash';
        const by =
          payment.verificationLevel === 'listener'
            ? hw('byListener', { t: when(payment.verifiedAt) })
            : payment.verificationLevel === 'gateway'
              ? hw('byGateway', { w: methodWord(payment.method), t: when(payment.verifiedAt) })
              : hw('payBy', { w: payment.verifiedBy?.name ?? '', t: when(payment.verifiedAt) });
        const sub = [payment.senderNumber, auto ? null : by].filter(Boolean).join(' · ');
        const mayVoid = voidable(payment, hub.viewer);
        const mayRefund = refundable(payment, hub.viewer);
        return (
          <View key={payment.id} style={{ paddingTop: 12 }}>
            <View style={styles.payRow}>
              <MethodTile method={payment.method} />
              <View style={{ flex: 1 }}>
                <T
                  size={15}
                  weight={600}
                  color={gone ? color.onSurfaceVariant : color.onSurface}
                  style={gone ? styles.struck : null}
                >
                  {`${taka(payment.amount)} · ${
                    cashLike || !payment.transactionId
                      ? methodWord(payment.method)
                      : hw('trxIdOf', { id: payment.transactionId })
                  }`}
                </T>
                {sub ? (
                  <T size={12.5} color={color.onSurfaceVariant}>
                    {sub}
                  </T>
                ) : null}
                {auto ? (
                  <T size={12.5} color={color.onSurfaceVariant}>
                    {gone ? by : `${hw('autoVerifiedTag')} · ${by}`}
                  </T>
                ) : null}
                {payment.voided ? (
                  <T size={12.5} color={color.error}>
                    {hw('voided', { r: payment.voided.reason })}
                  </T>
                ) : null}
                {payment.refunded ? (
                  <T size={12.5} color={color.onSurfaceVariant}>
                    {hw('refundedLine', {
                      n: payment.refunded.note,
                      w: payment.refunded.by?.name ?? '',
                      t: when(payment.refunded.at),
                    })}
                  </T>
                ) : null}
              </View>
            </View>
            {mayVoid || mayRefund ? (
              <View style={styles.payActions}>
                {mayRefund ? (
                  <TextButton
                    label={hw('refundIt')}
                    onPress={() => {
                      props.onRefund(payment);
                    }}
                  />
                ) : null}
                {mayVoid ? (
                  <TextButton
                    label={hw('voidIt')}
                    onPress={() => {
                      props.onVoid(payment);
                    }}
                  />
                ) : null}
              </View>
            ) : null}
            {auto && mayRefund ? (
              <View style={styles.noVoid}>
                <Icon name="lock" size={14} color={color.onSurfaceVariant} />
                <T size={12.5} color={color.onSurfaceVariant} style={{ flex: 1 }}>
                  {hw('noVoid')}
                </T>
              </View>
            ) : null}
          </View>
        );
      })}
      {props.canLink ? (
        <Btn
          small
          tone="outline"
          icon="share"
          label={hw('linkSend')}
          onPress={props.onLink}
          style={{ alignSelf: 'flex-start', marginTop: 12 }}
        />
      ) : null}
    </View>
  );
}

/** The web's MethodMark: bKash's and Nagad's own marks in a white tile with a hairline; the rest by name or icon. */
function MethodTile(props: { method: string }): React.JSX.Element {
  if (props.method === 'bkash' || props.method === 'nagad')
    return (
      <View style={styles.markTile}>
        <WalletMark method={props.method} height={30} maxWidth={32} />
      </View>
    );
  if (props.method === 'cash_on_delivery' || props.method === 'cash' || props.method === 'bank')
    return (
      <View style={[styles.markTile, styles.iconTile]}>
        <Icon
          name={
            props.method === 'cash_on_delivery'
              ? 'truck'
              : props.method === 'bank'
                ? 'store'
                : 'pay'
          }
          size={20}
          color={color.onSurfaceVariant}
        />
      </View>
    );
  return (
    <View style={styles.markTile}>
      <T size={11} weight={700} color={props.method === 'rocket' ? '#8a1d6a' : '#b3261e'}>
        {methodWord(props.method)}
      </T>
    </View>
  );
}

/**
 * C-61, C-100: পেমেন্ট রেকর্ড করুন (ORD-15, ORD-22). How it came, with bKash's and Nagad's own marks (F-38b); the amount,
 * never more than is due; a wallet's number and TrxID, a bank's reference. A failed save keeps what is typed and says
 * why inside the sheet, with its error ID.
 */
export function RecordPaymentSheet(props: {
  open: boolean;
  order: Order;
  onClose: () => void;
  onSaved: (order: Order, toast: string) => void;
  preset?: { method: PayMethod; amount: string; sender: string; reference: string };
  presetFailure?: Failure;
}): React.JSX.Element {
  const hub = useHub();
  const [method, setMethod] = useState<PayMethod | null>(null);
  const [amount, setAmount] = useState('');
  const [sender, setSender] = useState('');
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  useEffect(() => {
    if (!props.open) return;
    setMethod(props.preset?.method ?? null);
    setAmount(props.preset?.amount ?? '');
    setSender(props.preset?.sender ?? '');
    setReference(props.preset?.reference ?? '');
    setFailure(props.presetFailure ?? null);
  }, [props.open]);
  const due = amountOf(props.order.due);
  const wallet = isWallet(method);
  const ready = paymentReady({ method, amount, sender, reference, due });
  const save = (): void => {
    if (method === null || !ready) return;
    const value = amountOf(amount);
    const number = wallet ? localPhone(sender) : null;
    setBusy(true);
    setFailure(null);
    hub.api
      .recordPayment(props.order.id, {
        method,
        amount: value.toFixed(2),
        ...(number ? { senderNumber: number } : {}),
        ...(method !== 'cash' && reference.trim() ? { transactionId: reference.trim() } : {}),
      })
      .then((next) => {
        props.onSaved(next, hw('paidToast', { a: taka(value), m: methodWord(method) }));
      })
      .catch((error: unknown) => {
        setFailure(failureOf(error));
      })
      .finally(() => {
        setBusy(false);
      });
  };
  return (
    <Sheet open={props.open} onClose={props.onClose} title={hw('recordTitle')} scroll>
      <T size={13.5} weight={600} style={styles.label}>
        {hw('payMethod')}
      </T>
      <View style={styles.chips}>
        {PAY_METHODS.map((each) => (
          <WalletChip
            key={each}
            method={each}
            label={methodWord(each)}
            on={method === each}
            onPress={() => {
              setMethod(each);
            }}
          />
        ))}
      </View>
      <Field
        label={hw('payAmount')}
        value={amount}
        onChange={(text) => {
          setAmount(text.replace(/[^\d.০-৯]/g, ''));
        }}
        keyboard="decimal-pad"
        prefix="৳"
        focused={props.preset !== undefined}
        labelBg="#fff"
        max={12}
      />
      {wallet ? (
        <>
          <Field
            label={hw('paySender')}
            value={sender}
            onChange={setSender}
            keyboard="phone-pad"
            placeholder="01XXXXXXXXX"
            labelBg="#fff"
            max={14}
          />
          <Field
            label={hw('trxId')}
            value={reference}
            onChange={setReference}
            labelBg="#fff"
            max={64}
          />
        </>
      ) : method === 'bank' ? (
        <Field
          label={hw('payReference')}
          value={reference}
          onChange={setReference}
          labelBg="#fff"
          max={64}
        />
      ) : null}
      <T size={12.5} color={color.onSurfaceVariant} style={styles.help}>
        {hw('payHelp', { a: taka(props.order.due) })}
      </T>
      <ErrorNote failure={failure} />
      <View style={styles.pad}>
        <Btn label={hw('save')} busy={busy} disabled={!ready} onPress={save} />
      </View>
    </Sheet>
  );
}

/**
 * C-62, C-63: পেমেন্ট লিংক পাঠান (PAY-24). The advance or all that's due where they differ, the amount the server sets,
 * then the ready link: কপি, the customer's WhatsApp with the message written in, or শেয়ার. Nothing reaches the
 * customer until it is sent.
 */
export function PaymentLinkSheet(props: {
  open: boolean;
  order: Order;
  onClose: () => void;
  presetLink?: PaymentLink;
}): React.JSX.Element {
  const hub = useHub();
  const amounts = linkAmounts(props.order);
  const [full, setFull] = useState(false);
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<PaymentLink | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  useEffect(() => {
    if (!props.open) return;
    setFull(false);
    setLink(props.presetLink ?? null);
    setFailure(null);
  }, [props.open]);
  const asked = amounts.choosing ? (full ? amounts.due : amounts.advance) : amounts.one;
  const noMethod = failure?.details.reason === 'no_payment_method';
  const make = (): void => {
    setBusy(true);
    setFailure(null);
    hub.api
      .paymentLink(props.order.id, amounts.choosing && full)
      .then(setLink)
      .catch((error: unknown) => {
        setFailure(failureOf(error));
      })
      .finally(() => {
        setBusy(false);
      });
  };
  if (link) {
    const message = hw('linkMessage', {
      o: props.order.orderNumber,
      a: taka(link.amount),
      u: link.paymentUrl,
    });
    const shown = link.paymentUrl.replace(/^https?:\/\//, '');
    const phone = props.order.customerPhone;
    return (
      <Sheet open={props.open} onClose={props.onClose} title={hw('linkReady')}>
        <View style={styles.linkBox}>
          <T size={14} lines={1} style={{ flex: 1 }}>
            {shown}
          </T>
          <TextButton
            label={hw('copy')}
            onPress={() => {
              if (copyText(link.paymentUrl)) hub.toast(hw('linkCopied'));
            }}
          />
        </View>
        <T size={13} color={color.onSurfaceVariant} style={[styles.help, { paddingBottom: 10 }]}>
          {hw('linkOpen')}
        </T>
        <View style={styles.bubble}>
          <T size={13.5} line={1.5}>
            {hw('linkMessage', {
              o: props.order.orderNumber,
              a: taka(link.amount),
              u: shown,
            })}
          </T>
        </View>
        <View style={styles.row}>
          {phone ? (
            <Pressable
              accessibilityRole="button"
              style={styles.waBtn}
              onPress={() => {
                void Linking.openURL(whatsappLink(phone, message));
              }}
            >
              <Icon name="whatsapp" size={20} color="#fff" />
              <T size={15} weight={600} color="#fff">
                {hw('whatsapp')}
              </T>
            </Pressable>
          ) : null}
          <Btn
            tone="outline"
            icon="share"
            label={hw('share')}
            onPress={() => {
              void Share.share({ message });
            }}
            style={{ flex: 1 }}
          />
        </View>
      </Sheet>
    );
  }
  return (
    <Sheet open={props.open} onClose={props.onClose} title={hw('linkSend')}>
      {amounts.choosing ? (
        <Segments
          options={[
            { key: 'advance', label: hw('linkAdvance') },
            { key: 'all', label: hw('linkAll') },
          ]}
          value={full ? 'all' : 'advance'}
          onChange={(key) => {
            setFull(key === 'all');
          }}
        />
      ) : null}
      <Field
        label={hw('payAmount')}
        value={String(asked % 1 === 0 ? asked : asked.toFixed(2))}
        prefix="৳"
        readOnly
        focused
        labelBg="#fff"
      />
      <T size={13} color={color.onSurfaceVariant} style={styles.help}>
        {hw('linkOne', { a: taka(asked) })}
      </T>
      {noMethod ? (
        <Note kind="info" icon="warn">
          {hw('linkNoMethod')}
        </Note>
      ) : (
        <ErrorNote failure={failure} saving={false} />
      )}
      {noMethod ? null : (
        <View style={styles.pad}>
          <Btn icon="link" label={hw('linkMake')} busy={busy} onPress={make} />
        </View>
      )}
    </Sheet>
  );
}

/** C-64: void a payment recorded by mistake, with why; it stays struck through and stops counting. */
export function VoidDialog(props: {
  payment: OrderPayment | null;
  order: Order;
  onClose: () => void;
  onDone: (order: Order) => void;
  presetReason?: string;
}): React.JSX.Element {
  const hub = useHub();
  const [reason, setReason] = useState(props.presetReason ?? '');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  useEffect(() => {
    setReason(props.presetReason ?? '');
    setFailure(null);
  }, [props.payment?.id]);
  const payment = props.payment;
  return (
    <Dialog
      open={payment !== null}
      onClose={props.onClose}
      title={hw('voidTitle')}
      buttons={
        <>
          <Btn
            tone="danger"
            label={hw('voidIt')}
            busy={busy}
            disabled={reason.trim() === ''}
            onPress={() => {
              if (!payment) return;
              setBusy(true);
              setFailure(null);
              hub.api
                .voidPayment(props.order.id, payment.id, reason.trim())
                .then(props.onDone)
                .catch((error: unknown) => {
                  setFailure(failureOf(error));
                })
                .finally(() => {
                  setBusy(false);
                });
            }}
          />
          <Btn tone="text" label={hw('refundKeep')} onPress={props.onClose} />
        </>
      }
    >
      <DialogText>{hw('voidHelp')}</DialogText>
      <Field
        label={hw('voidReason')}
        value={reason}
        onChange={setReason}
        focused={props.presetReason !== undefined}
        labelBg="#f4fbf9"
        max={500}
        style={styles.dialogField}
      />
      <ErrorNote failure={failure} />
    </Dialog>
  );
}

/** C-65: a record that the money went back; Lytro sends none, and the amount goes back on the order's due. */
export function RefundDialog(props: {
  payment: OrderPayment | null;
  order: Order;
  onClose: () => void;
  onDone: (order: Order) => void;
}): React.JSX.Element {
  const hub = useHub();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  useEffect(() => {
    setNote('');
    setFailure(null);
  }, [props.payment?.id]);
  const payment = props.payment;
  return (
    <Dialog
      open={payment !== null}
      onClose={props.onClose}
      title={hw('refundTitle')}
      buttons={
        <>
          <Btn
            tone="filled"
            label={hw('refundGo')}
            busy={busy}
            disabled={note.trim() === ''}
            onPress={() => {
              if (!payment) return;
              setBusy(true);
              setFailure(null);
              hub.api
                .refundPayment(props.order.id, payment.id, note.trim())
                .then(props.onDone)
                .catch((error: unknown) => {
                  setFailure(failureOf(error));
                })
                .finally(() => {
                  setBusy(false);
                });
            }}
          />
          <Btn tone="text" label={hw('refundKeep')} onPress={props.onClose} />
        </>
      }
    >
      <DialogText>{hw('refundText', { a: taka(payment?.amount ?? '0') })}</DialogText>
      <Field
        label={hw('refundNote')}
        value={note}
        onChange={setNote}
        placeholder={hw('refundPh')}
        labelBg="#f4fbf9"
        max={500}
        style={styles.dialogField}
      />
      <ErrorNote failure={failure} />
    </Dialog>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 14,
    backgroundColor: color.surfaceLowest,
    borderRadius: 16,
    elevation: 2,
    shadowColor: '#10201f',
  },
  cardHead: { flexDirection: 'row', alignItems: 'center' },
  payRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  struck: { textDecorationLine: 'line-through' },
  payActions: { flexDirection: 'row', gap: 4, marginLeft: 42 },
  noVoid: { flexDirection: 'row', gap: 6, marginLeft: 52, marginTop: 2 },
  markTile: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.outlineVariant,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  iconTile: { backgroundColor: color.surfaceLow, borderWidth: 0 },
  label: { paddingHorizontal: 20, paddingBottom: 6 },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
  help: { paddingHorizontal: 20, paddingBottom: 12 },
  pad: { paddingHorizontal: 16 },
  row: { flexDirection: 'row', gap: 10, paddingHorizontal: 16 },
  linkBox: {
    marginHorizontal: 16,
    marginBottom: 10,
    paddingVertical: 10,
    paddingLeft: 12,
    paddingRight: 2,
    borderRadius: 12,
    backgroundColor: color.surfaceLow,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bubble: {
    marginHorizontal: 16,
    marginBottom: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    borderBottomRightRadius: 14,
    borderBottomLeftRadius: 4,
    backgroundColor: '#dcf8c6',
  },
  waBtn: {
    flex: 1.3,
    height: 48,
    paddingHorizontal: 22,
    borderRadius: 24,
    backgroundColor: '#25D366',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  dialogField: { marginHorizontal: 0, marginTop: 16, marginBottom: 0 },
});
