import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Kv, MenuPage } from '../../billing/ui';
import { failureOf, useHub, type Failure, type RootParams } from '../../hub/hub-context';
import { allows, isoDay, taka } from '../../hub/rules';
import { LoadFailed } from '../../hub/ui/failure';
import { Btn, Icon, Note, Sheet, SkeletonRows, T } from '../../hub/ui/kit';
import { amount, unitsText } from '../../stock/rules';
import { Tiles } from '../../sales/screens/sales';
import { color } from '../../ui/theme';
import type { InventoryFigures, Purchase, ShopBatch } from '../model';
import { daysUntil } from '../rules';
import { uw, uwOf } from '../words';

type Nav = NavigationProp<RootParams>;

/**
 * E-21: the stock's value and this month's losses (the web's /stock/value; INV-18, D3-9), for whoever may see costs:
 * what is on hand at average cost and in which units, this month's losses by reason, then by category.
 */
export function StockValueScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const [figures, setFigures] = useState<InventoryFigures | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const load = useCallback(() => {
    hub.purchasing
      .figures()
      .then((read) => {
        setFigures(read);
        setFailure(null);
      })
      .catch((error: unknown) => {
        setFailure(failureOf(error));
      });
  }, [hub.purchasing]);
  useEffect(load, [load]);
  return (
    <StockValueBody
      figures={figures}
      failure={failure}
      onBack={() => {
        navigation.goBack();
      }}
      onRetry={load}
    />
  );
}

export function StockValueBody(props: {
  figures: InventoryFigures | null;
  failure: Failure | null;
  onBack: () => void;
  onRetry: () => void;
}): React.JSX.Element {
  const data = props.figures;
  return (
    <MenuPage title={uw('valueTitle')} onBack={props.onBack}>
      {props.failure && !data ? (
        <LoadFailed title={uw('valueDidntLoad')} failure={props.failure} onRetry={props.onRetry} />
      ) : !data ? (
        <SkeletonRows rows={3} />
      ) : (
        <>
          <Tiles
            tiles={[
              { label: uw('svTotal'), value: taka(data.stockValue.value), note: uw('svAtAvg') },
              { label: uw('units'), value: unitsText(data.stockValue.units) || '0' },
            ]}
          />
          <T size={15} weight={700} style={styles.heading}>
            {`${uw('svLosses')} · ${taka(data.losses.value)}`}
          </T>
          {data.losses.byReason.length === 0 ? (
            <T size={14.5} color={color.onSurfaceVariant} style={styles.loss}>
              {uw('lossesNone')}
            </T>
          ) : (
            data.losses.byReason.map((each) => (
              <View key={each.reason} style={styles.loss}>
                <T size={14.5}>{uwOf('loss_', each.reason)}</T>
                <T size={14.5} weight={600} color={color.error}>
                  {[unitsText(each.units), taka(each.value)].filter(Boolean).join(' · ')}
                </T>
              </View>
            ))
          )}
          {data.stockValue.unknownCost > 0 ? (
            <T size={12.5} color={color.onSurfaceVariant} style={styles.muted}>
              {uw('unknownCost')}
            </T>
          ) : null}
          {data.stockValue.byCategory.length > 0 ? (
            <>
              <T size={15} weight={700} style={styles.heading}>
                {uw('svByCat')}
              </T>
              <View style={styles.kvs}>
                {data.stockValue.byCategory.map((each) => (
                  <Kv
                    key={each.categoryId ?? 'none'}
                    k={each.name ?? uw('uncategorized')}
                    v={taka(each.value)}
                  />
                ))}
              </View>
            </>
          ) : null}
          <T size={12.5} color={color.onSurfaceVariant} style={styles.muted}>
            {uw('svGate')}
          </T>
        </>
      )}
    </MenuPage>
  );
}

/** A batch's name: its product, and its variant's values where the product has them. */
function batchName(products: Purchase['products'], batch: ShopBatch): string {
  if (batch.optionIds.length === 0) return batch.productName;
  const splits = products.find((each) => each.productId === batch.productId)?.splits ?? [];
  const values = new Map(
    splits.flatMap((split) => split.options.map((option) => [option.id, option.value])),
  );
  return `${batch.productName} · ${batch.optionIds
    .map((id) => values.get(id) ?? '')
    .filter(Boolean)
    .join(' ')}`;
}

/**
 * E-22: the batches expiring within 30 days and those expired (the web's /stock/expiring; INV-13), soonest first; an
 * expired one leaves the sellable count by itself. Whoever may change stock writes the expired off as a loss, asked
 * first with what it costs.
 */
export function ExpiringScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const [page, setPage] = useState<{ batches: ShopBatch[]; products: Purchase['products'] } | null>(
    null,
  );
  const [failure, setFailure] = useState<Failure | null>(null);
  const [asking, setAsking] = useState(false);
  const load = useCallback(() => {
    hub.purchasing
      .batches(null)
      .then((read) => {
        setPage(read);
        setFailure(null);
      })
      .catch((error: unknown) => {
        setFailure(failureOf(error));
      });
  }, [hub.purchasing]);
  useEffect(load, [load]);
  const expired = (page?.batches ?? []).filter((batch) => batch.state === 'expired');
  return (
    <>
      <ExpiringBody
        page={page}
        failure={failure}
        now={new Date()}
        onBack={() => {
          navigation.goBack();
        }}
        onWriteOff={
          allows(hub.viewer, 'inventory:manage') && expired.length > 0
            ? () => {
                setAsking(true);
              }
            : null
        }
        onRetry={load}
      />
      <WriteOffExpiredSheet
        open={asking}
        batches={expired}
        onClose={() => {
          setAsking(false);
        }}
        onConfirm={async () => {
          for (const batch of expired) await hub.purchasing.writeOff(batch.productId, batch.id);
          setAsking(false);
          hub.toast(uw('woDone'));
          load();
        }}
      />
    </>
  );
}

export function ExpiringBody(props: {
  page: { batches: ShopBatch[]; products: Purchase['products'] } | null;
  failure: Failure | null;
  now: Date;
  onBack: () => void;
  onWriteOff: (() => void) | null;
  onRetry: () => void;
}): React.JSX.Element {
  const today = isoDay(props.now);
  // As drawn: what is still expiring, soonest first, after the expired.
  const batches = [...(props.page?.batches ?? [])].sort(
    (a, b) => Number(b.state === 'expired') - Number(a.state === 'expired'),
  );
  return (
    <MenuPage title={uw('expiring')} onBack={props.onBack}>
      <T size={13} color={color.onSurfaceVariant} style={styles.lead}>
        {uw('expLead')}
      </T>
      {props.failure && !props.page ? (
        <LoadFailed
          title={uw('expiringDidntLoad')}
          failure={props.failure}
          onRetry={props.onRetry}
        />
      ) : !props.page ? (
        <SkeletonRows rows={3} />
      ) : batches.length === 0 ? (
        <Note kind="calm" icon="info" style={{ marginHorizontal: 16 }}>
          {uw('expiringNone')}
        </Note>
      ) : (
        <>
          {batches.map((batch) => {
            const gone = batch.state === 'expired';
            const days = batch.expiresOn ? daysUntil(batch.expiresOn, today) : 0;
            return (
              <View key={batch.id} style={styles.row}>
                <View style={styles.clock}>
                  <Icon name="clock" size={20} color="#5a3c00" />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T size={15} weight={500} line={1.35} lines={1}>
                    {batchName(props.page?.products ?? [], batch)}
                  </T>
                  <T size={13} color={color.onSurfaceVariant} line={1.4}>
                    {uw('batchN', {
                      code: batch.batchCode ?? '—',
                      units: unitsText([{ unit: batch.stockUnit, quantity: batch.quantity }]),
                    })}
                  </T>
                </View>
                <T
                  size={13}
                  weight={700}
                  color={gone ? color.error : days <= 7 ? '#8a5a00' : '#3a4644'}
                >
                  {gone ? uw('batchExpired') : uw('daysLeft', { n: days })}
                </T>
              </View>
            );
          })}
          {props.onWriteOff ? (
            <View style={styles.writeOff}>
              <Btn tone="outline" label={uw('writeOffExpired')} onPress={props.onWriteOff} />
            </View>
          ) : null}
        </>
      )}
    </MenuPage>
  );
}

/** The write-off asked first (the web's sh-writeoff): the expired batches, the units, the loss at average cost. */
function WriteOffExpiredSheet(props: {
  open: boolean;
  batches: readonly ShopBatch[];
  onClose: () => void;
  onConfirm: () => Promise<void>;
}): React.JSX.Element {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const units = props.batches.reduce((sum, batch) => sum + amount(batch.quantity), 0);
  const loss = props.batches.reduce(
    (sum, batch) => sum + amount(batch.quantity) * Number(batch.avgCost ?? 0),
    0,
  );
  return (
    <Sheet open={props.open} onClose={props.onClose} title={uw('woTitle')}>
      <View style={styles.kvs}>
        {props.batches.map((batch) => (
          <Kv
            key={batch.id}
            k={`${batch.productName} · ${batch.batchCode ?? '—'}`}
            v={unitsText([{ unit: batch.stockUnit, quantity: batch.quantity }])}
          />
        ))}
      </View>
      {loss > 0 ? (
        <T size={13.5} color={color.onSurfaceVariant} style={styles.lead}>
          {uw('woLoss', { amount: taka(loss) })}
        </T>
      ) : null}
      {error ? (
        <Note kind="err" icon="warn" style={{ marginHorizontal: 16, marginBottom: 12 }}>
          {error}
        </Note>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 8 }}>
        <Btn
          tone="danger"
          label={uw('woBtn', { n: units })}
          busy={busy}
          onPress={() => {
            setBusy(true);
            props
              .onConfirm()
              .catch((failure: unknown) => {
                setError(failureOf(failure).text);
              })
              .finally(() => {
                setBusy(false);
              });
          }}
          style={{ flex: 1 }}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  heading: { paddingTop: 6, paddingHorizontal: 20, paddingBottom: 2 },
  loss: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    paddingHorizontal: 20,
  },
  muted: { paddingVertical: 8, paddingHorizontal: 20 },
  kvs: { paddingHorizontal: 20 },
  lead: { paddingHorizontal: 20, paddingBottom: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 10,
    paddingHorizontal: 16,
    minHeight: 56,
  },
  clock: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#fff3d6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  writeOff: { paddingVertical: 10, paddingHorizontal: 16 },
});
