import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { color } from '../../ui/theme';
import { failureOf, useHub, useLoad } from '../hub-context';
import type { CustomerSummary, FraudCheck } from '../model';
import { clock, dayWord, localPhone } from '../rules';
import { hw } from '../words';
import { Btn, Icon, Note, Sheet, SkeletonRows, T } from './kit';

/**
 * SH-04: under the phone, a past customer recognised by the shop's customer list (CUS-02), with what came back by the
 * phone's last delivery record (FRD-01, read without asking anyone); the record itself is one tap away.
 */
export function PastCustomer(props: { phone: string }): React.JSX.Element | null {
  const hub = useHub();
  const phone = localPhone(props.phone);
  const found = useLoad(
    () =>
      phone === null
        ? Promise.resolve(null)
        : Promise.all([
            hub.api.customerByPhone(phone),
            hub.api.latestFraudCheck(phone).catch(() => null),
          ]),
    [phone],
  );
  const [open, setOpen] = useState(false);
  const customer: CustomerSummary | null = found.data?.[0] ?? null;
  const check: FraudCheck | null = found.data?.[1] ?? null;
  if (phone === null || customer === null || customer.orderCount === 0) return null;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          setOpen(true);
        }}
        style={styles.line}
      >
        <Icon name="person" size={20} color="#0b2a63" />
        <T size={13} color="#0b2a63" style={{ flex: 1 }}>
          {hw('pastCustomer', { o: customer.orderCount })}
          {check ? hw('pastReturned', { r: check.ownOrders.returned }) : ''}
        </T>
        <T size={13} weight={700} color="#0b2a63">
          {hw('deliveryRecord')}
        </T>
      </Pressable>
      <FraudSheet
        open={open}
        phone={phone}
        onClose={() => {
          setOpen(false);
        }}
      />
    </>
  );
}

/** The phone's delivery record (the web's fraud check card): Steadfast's figures and the shop's own, and a fresh check. */
export function FraudSheet(props: {
  open: boolean;
  phone: string;
  onClose: () => void;
}): React.JSX.Element {
  const hub = useHub();
  const latest = useLoad(
    () => (props.open ? hub.api.latestFraudCheck(props.phone) : Promise.resolve(null)),
    [props.open, props.phone],
  );
  const [check, setCheck] = useState<FraudCheck | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const key = useRef('');
  useEffect(() => {
    setCheck(latest.data ?? null);
  }, [latest.data]);
  useEffect(() => {
    if (props.open) {
      key.current = `${props.phone}-${String(Date.now())}`;
      setError(null);
    }
  }, [props.open, props.phone]);
  const now = new Date();
  const steadfast = check?.sources.find((source) => source.source === 'steadfast');
  const run = (): void => {
    setBusy(true);
    setError(null);
    hub.api
      .runFraudCheck(props.phone, key.current)
      .then((fresh) => {
        setCheck(fresh);
        key.current = `${props.phone}-${String(Date.now())}`;
      })
      .catch((failure: unknown) => {
        setError(failureOf(failure).text);
      })
      .finally(() => {
        setBusy(false);
      });
  };
  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={hw('frT')}
      sub={`${props.phone} · ${hw('frLead')}`}
    >
      {latest.loading && check === null ? <SkeletonRows rows={1} /> : null}
      {!latest.loading && check === null ? <Note kind="calm">{hw('frNotYet')}</Note> : null}
      {check ? (
        <View style={styles.card}>
          <T size={14} weight={700}>
            {hw('frSf')}
          </T>
          {check.steadfast ? (
            <>
              <View style={styles.figures}>
                <Figure
                  label={hw('frDelivered')}
                  value={check.steadfast.deliveredPercent}
                  tone="#14521a"
                />
                <Figure
                  label={hw('frReturned')}
                  value={check.steadfast.returnedPercent}
                  tone="#7a1a12"
                />
                <Figure
                  label={hw('frCancelled')}
                  value={check.steadfast.cancelledPercent}
                  tone="#3a4644"
                />
              </View>
              {check.steadfast.doubtful ? (
                <T size={13} weight={600} color={color.error}>
                  {hw('frDoubtful')}
                </T>
              ) : null}
            </>
          ) : (
            <T size={13} color={color.onSurfaceVariant}>
              {steadfast?.state === 'not_connected'
                ? hw('frNotConnected')
                : steadfast?.state === 'failed'
                  ? hw('frFailed')
                  : hw('frNoHistory')}
            </T>
          )}
          <T size={14} weight={700} style={{ marginTop: 10 }}>
            {hw('frOwn')}
          </T>
          <T size={13.5}>
            {hw('frOwnN', {
              d: check.ownOrders.delivered,
              r: check.ownOrders.returned,
              c: check.ownOrders.cancelled,
            })}
          </T>
          <T size={12.5} color={color.onSurfaceVariant} style={{ marginTop: 8 }}>
            {hw('frChecked', { t: `${dayWord(check.checkedAt, now)} ${clock(check.checkedAt)}` })}
          </T>
        </View>
      ) : null}
      {error ? (
        <Note kind="err" icon="warn">
          {error}
        </Note>
      ) : null}
      <View style={{ paddingHorizontal: 16 }}>
        <Btn
          tone="outline"
          icon="shield"
          label={check ? hw('frAgain') : hw('frCheck')}
          busy={busy}
          onPress={run}
        />
      </View>
    </Sheet>
  );
}

function Figure(props: { label: string; value: number | null; tone: string }): React.JSX.Element {
  return (
    <View style={styles.figure}>
      <T size={18} weight={700} color={props.tone}>
        {props.value === null ? '—' : `${String(Math.round(props.value))}%`}
      </T>
      <T size={12} color={color.onSurfaceVariant}>
        {props.label}
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    marginTop: -6,
    marginHorizontal: 16,
    marginBottom: 14,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: '#eef3ff',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  card: {
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 14,
    borderRadius: 16,
    backgroundColor: color.surfaceLow,
    gap: 4,
  },
  figures: { flexDirection: 'row', gap: 8, marginVertical: 6 },
  figure: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
});
