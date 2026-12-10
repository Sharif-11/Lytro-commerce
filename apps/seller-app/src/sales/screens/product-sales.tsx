import {
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Kv, MenuPage, Segs } from '../../billing/ui';
import { failureOf, useHub, type Failure, type RootParams } from '../../hub/hub-context';
import { taka } from '../../hub/rules';
import { LoadFailed } from '../../hub/ui/failure';
import { Note, SkeletonRows, T } from '../../hub/ui/kit';
import { color } from '../../ui/theme';
import type { SalesRead } from '../model';
import { sold, todayOf, trendPeriod, unitsOf } from '../rules';
import { saw } from '../words';
import { Bars } from './sales';

type Nav = NavigationProp<RootParams>;

/**
 * E-03: one product month by month (the web's sales/$productId; STA-03): the last 12 months by revenue or by units, this
 * month's pieces and taka, and its average cost and profit for whoever may see costs.
 */
export function ProductSalesScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteProp<RootParams, 'ProductSales'>>();
  const [data, setData] = useState<SalesRead | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const load = useCallback(() => {
    setFailure(null);
    hub.sales
      .sales({ ...trendPeriod(todayOf(new Date())), bucket: 'month', productId: route.params.id })
      .then(setData)
      .catch((error: unknown) => {
        setFailure(failureOf(error));
      });
  }, [hub.sales, route.params.id]);
  useEffect(load, [load]);
  return (
    <ProductSalesBody
      name={route.params.name ?? null}
      data={data}
      failure={failure}
      onBack={() => {
        navigation.goBack();
      }}
      onRetry={load}
    />
  );
}

/** E-03 as drawn, from what the screen holds. */
export function ProductSalesBody(props: {
  name: string | null;
  data: SalesRead | null;
  failure: Failure | null;
  onBack: () => void;
  onRetry: () => void;
  by?: 'revenue' | 'units';
}): React.JSX.Element {
  const [by, setBy] = useState<'revenue' | 'units'>(props.by ?? 'revenue');
  const rows = props.data?.buckets ?? [];
  const latest = rows.at(-1);
  const profit = latest?.profit;
  const units = unitsOf(latest);
  return (
    <MenuPage
      title={props.name ? saw('trend', { name: props.name }) : saw('trendPlain')}
      onBack={props.onBack}
    >
      <Segs
        items={[
          { key: 'revenue', label: saw('byRevenue') },
          { key: 'units', label: saw('byUnits') },
        ]}
        on={by}
        onPick={(key) => {
          setBy(key === 'units' ? 'units' : 'revenue');
        }}
      />
      {props.failure && !props.data ? (
        <LoadFailed title={saw('didntLoad')} failure={props.failure} onRetry={props.onRetry} />
      ) : !props.data ? (
        <SkeletonRows rows={3} />
      ) : !sold(props.data.totals) ? (
        <Note kind="calm" icon="info" style={styles.note}>
          {saw('trendNone')}
        </Note>
      ) : (
        <>
          <Bars
            bucket="month"
            rows={rows.map((row) => ({
              from: row.from,
              to: row.to,
              revenue: by === 'units' ? String(unitsOf(row)) : row.revenue,
            }))}
            {...(by === 'units' ? { value: (row: { revenue: string }) => row.revenue } : {})}
          />
          <View style={styles.kvs}>
            <Kv
              k={saw('thisMonthIn')}
              v={`${saw('unitsPcs', { n: units })} · ${taka(latest?.revenue ?? '0')}`}
            />
            {profit ? (
              <>
                <Kv
                  k={saw('avgCost')}
                  v={taka(units > 0 ? Number(profit.costOfGoods) / units : 0)}
                />
                <Kv k={saw('profit')} v={taka(profit.profit)} />
              </>
            ) : null}
          </View>
          <T size={12.5} color={color.onSurfaceVariant} style={styles.hidden}>
            {saw('profitHidden')}
          </T>
        </>
      )}
    </MenuPage>
  );
}

const styles = StyleSheet.create({
  note: { marginHorizontal: 16, marginTop: 8 },
  kvs: { paddingTop: 14, paddingHorizontal: 20 },
  hidden: { paddingVertical: 10, paddingHorizontal: 20 },
});
