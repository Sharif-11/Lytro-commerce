import { useFocusEffect, useNavigation, type NavigationProp } from '@react-navigation/native';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { MenuPage, Radio, Segs, WideBtn } from '../../billing/ui';
import { failureOf, useHub, type Failure, type RootParams } from '../../hub/hub-context';
import { taka } from '../../hub/rules';
import { DatesSheet } from '../../hub/ui/dates-sheet';
import { LoadFailed } from '../../hub/ui/failure';
import { Note, Sheet, SkeletonRows, T, Thumb } from '../../hub/ui/kit';
import { unitsText } from '../../stock/rules';
import { color, HANG } from '../../ui/theme';
import type { BestSeller, SalesBucket, SalesPeriod, SalesRead } from '../model';
import {
  barHeights,
  barName,
  barValue,
  BUCKETS,
  bucketFor,
  bucketWord,
  chartTitle,
  datesProblem,
  longestPeriod,
  periodName,
  periodOf,
  periodLine,
  PERIOD_KEYS,
  sold,
  todayOf,
} from '../rules';
import { saw } from '../words';

type Nav = NavigationProp<RootParams>;

/** The best sellers on the page; সব দেখুন shows the server's most (the web's 5 and 50). */
const ON_THE_PAGE = 5;
const ALL = 50;

/**
 * E-01, E-02: Sales (the web's /sales; STA-01…STA-04). A period, this month first, and its split (week, month, quarter,
 * year; a new period takes the split it opens with); only delivered orders, by the day they came. The figures, the bars,
 * profit for whoever may see costs, and the best sellers, each opening its month by month (E-03).
 */
export function SalesScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const [period, setPeriod] = useState<SalesPeriod>(() =>
    periodOf('thisMonth', todayOf(new Date())),
  );
  const [bucket, setBucket] = useState<SalesBucket>(() => bucketFor(period));
  const [data, setData] = useState<SalesRead | null>(null);
  const [ever, setEver] = useState<boolean | null>(null);
  const [best, setBest] = useState<BestSeller[]>([]);
  const [all, setAll] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [choosing, setChoosing] = useState(false);

  const load = useCallback(() => {
    setFailure(null);
    hub.sales
      .sales({ from: period.from, to: period.to, bucket })
      .then((read) => {
        setData(read);
        // Only asked when this period is empty: a shop that never sold, or a period without a sale.
        if (!sold(read.totals))
          void hub.sales
            .sales({ ...longestPeriod(todayOf(new Date())), bucket: 'year' })
            .then((longest) => {
              setEver(sold(longest.totals));
            })
            .catch(() => undefined);
      })
      .catch((error: unknown) => {
        setFailure(failureOf(error));
      });
    hub.sales
      .bestSellers({
        from: period.from,
        to: period.to,
        by: 'units',
        limit: all ? ALL : ON_THE_PAGE,
      })
      .then((read) => {
        setBest(read.products);
      })
      .catch(() => undefined);
  }, [hub.sales, period, bucket, all]);

  useFocusEffect(load);

  return (
    <>
      <SalesBody
        data={data}
        ever={ever}
        period={period}
        bucket={bucket}
        best={best}
        failure={failure}
        onBack={() => {
          navigation.goBack();
        }}
        onPeriod={() => {
          setChoosing(true);
        }}
        onBucket={setBucket}
        onAll={() => {
          setAll(true);
        }}
        onProduct={(seller) => {
          if (seller.productId)
            navigation.navigate('ProductSales', { id: seller.productId, name: seller.name });
        }}
        onRetry={load}
      />
      <PeriodSheet
        open={choosing}
        period={period}
        now={new Date()}
        onClose={() => {
          setChoosing(false);
        }}
        onDone={(next) => {
          setChoosing(false);
          setPeriod(next);
          // A new period takes the split it opens with (agreed 2026-11-03).
          setBucket(bucketFor(next));
        }}
      />
    </>
  );
}

/** The sketch's `tile3`: two or three figures side by side. */
export function Tiles(props: {
  tiles: readonly { label: string; value: string; note?: string }[];
}): React.JSX.Element {
  return (
    <View style={styles.tiles}>
      {props.tiles.map((tile) => (
        <View key={tile.label} style={styles.tile}>
          <T size={12} color={color.onSurfaceVariant}>
            {tile.label}
          </T>
          <T size={16} weight={700}>
            {tile.value}
          </T>
          {tile.note ? (
            <T size={11.5} color={color.onSurfaceVariant}>
              {tile.note}
            </T>
          ) : null}
        </View>
      ))}
    </View>
  );
}

/** The sketch's `bars`: a bar for each bucket, its value over it, the last one teal; its names under them. */
export function Bars(props: {
  bucket: SalesBucket;
  rows: readonly { from: string; to: string; revenue: string }[];
  value?: (row: { from: string; to: string; revenue: string }) => string;
}): React.JSX.Element {
  const heights = barHeights(props.rows);
  // Past six bars, each keeps its width and the chart scrolls sideways, opened on the newest.
  const many = props.rows.length > 6;
  const width = many ? { width: 34 } : { flex: 1 };
  const chart = (
    <View>
      <View style={styles.bars}>
        {props.rows.map((row, index) => (
          <View key={row.from} style={[styles.barColumn, width]}>
            <T size={10.5} color={color.onSurfaceVariant} line={1.3}>
              {props.value ? props.value(row) : barValue(row.revenue)}
            </T>
            <View
              style={[
                styles.bar,
                {
                  height: heights[index] ?? 4,
                  backgroundColor: index === props.rows.length - 1 ? color.primary : '#a6d9d1',
                },
              ]}
            />
          </View>
        ))}
      </View>
      <View style={styles.barNames}>
        {props.rows.map((row) => (
          <T
            key={row.from}
            size={11.5}
            color={color.onSurfaceVariant}
            style={[width, { textAlign: 'center' }]}
          >
            {barName(props.bucket, row)}
          </T>
        ))}
      </View>
    </View>
  );
  return many ? (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      ref={(view) => {
        view?.scrollToEnd({ animated: false });
      }}
    >
      {chart}
    </ScrollView>
  ) : (
    chart
  );
}

/** E-01 as drawn, from what the screen holds (the preview build draws it with the sketch's values). */
export function SalesBody(props: {
  data: SalesRead | null;
  ever: boolean | null;
  period: SalesPeriod;
  bucket: SalesBucket;
  best: readonly BestSeller[];
  failure: Failure | null;
  onBack: () => void;
  onPeriod: () => void;
  onBucket: (bucket: SalesBucket) => void;
  onAll: () => void;
  onProduct: (seller: BestSeller) => void;
  onRetry: () => void;
}): React.JSX.Element {
  const data = props.data;
  const profit = data?.totals.profit;
  return (
    <MenuPage
      title={saw('title')}
      onBack={props.onBack}
      actions={[{ icon: 'cal', label: saw('periodT'), onPress: props.onPeriod }]}
    >
      <Segs
        items={BUCKETS.map((bucket) => ({ key: bucket, label: bucketWord(bucket) }))}
        on={props.bucket}
        onPick={(key) => {
          props.onBucket(key as SalesBucket);
        }}
      />
      <Pressable accessibilityRole="button" onPress={props.onPeriod}>
        <T size={13} color={color.onSurfaceVariant} style={styles.line}>
          {periodLine(props.period)}
        </T>
      </Pressable>
      {props.failure && !data ? (
        <LoadFailed title={saw('didntLoad')} failure={props.failure} onRetry={props.onRetry} />
      ) : !data ? (
        <SkeletonRows rows={3} />
      ) : !sold(data.totals) ? (
        props.ever === null ? (
          <SkeletonRows rows={2} />
        ) : (
          <Note kind="calm" icon="info" style={styles.note}>
            {props.ever ? saw('none') : saw('empty')}
          </Note>
        )
      ) : (
        <>
          <Tiles
            tiles={[
              { label: saw('orders'), value: String(data.totals.orders) },
              {
                label: saw('revenue'),
                value: taka(data.totals.revenue),
                note: saw('taxIn', { amount: taka(data.totals.tax) }),
              },
              ...(profit ? [{ label: saw('profit'), value: taka(profit.profit) }] : []),
            ]}
          />
          <T size={15} weight={700} style={styles.chartTitle}>
            {chartTitle(data.bucket)}
          </T>
          <Bars bucket={data.bucket} rows={data.buckets} />
          {profit ? null : (
            <T size={12.5} color={color.onSurfaceVariant} style={styles.hidden}>
              {saw('profitHidden')}
            </T>
          )}
          {props.best.length > 0 ? (
            <>
              <View style={styles.sec}>
                <T size={16} weight={600}>
                  {saw('best')}
                </T>
                <Pressable accessibilityRole="button" onPress={props.onAll} hitSlop={8}>
                  <T size={13} weight={600} color={color.primary}>
                    {saw('seeAll') + HANG}
                  </T>
                </Pressable>
              </View>
              {props.best.map((seller) => (
                <Pressable
                  key={`${seller.productId ?? seller.name}-${seller.stockUnit}`}
                  accessibilityRole="button"
                  disabled={seller.productId === null}
                  onPress={() => {
                    props.onProduct(seller);
                  }}
                  android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
                  style={styles.best}
                >
                  <Thumb uri={null} size={44} radius={10} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <T size={15} weight={500} line={1.35} lines={1}>
                      {seller.name}
                    </T>
                    <T size={13} color={color.onSurfaceVariant} line={1.4}>
                      {seller.stockUnit === 'piece'
                        ? saw('unitsPcs', { n: Number(seller.units) })
                        : unitsText([{ unit: seller.stockUnit, quantity: seller.units }])}
                    </T>
                  </View>
                  <T size={14} weight={700}>
                    {taka(seller.revenue)}
                  </T>
                </Pressable>
              ))}
            </>
          ) : null}
        </>
      )}
    </MenuPage>
  );
}

/**
 * E-02: the period (the web's PeriodSheet): this month, last month, the last 3 months, this year, or dates picked, at
 * most 5 years (SALES_PERIOD_DAYS_MAX). Picking দিন opens the calendar; ঠিক আছে takes the period.
 */
export function PeriodSheet(props: {
  open: boolean;
  period: SalesPeriod;
  now: Date;
  onClose: () => void;
  onDone: (period: SalesPeriod) => void;
}): React.JSX.Element {
  const [draft, setDraft] = useState(props.period);
  const [dates, setDates] = useState(false);
  useEffect(() => {
    if (props.open) setDraft(props.period);
  }, [props.open]);
  const problem = datesProblem(draft.from, draft.to);
  return (
    <>
      <Sheet open={props.open && !dates} onClose={props.onClose} title={saw('periodT')}>
        {PERIOD_KEYS.map((key) => (
          <Pressable
            key={key}
            accessibilityRole="radio"
            accessibilityState={{ checked: draft.key === key }}
            onPress={() => {
              if (key === 'custom') setDates(true);
              else setDraft(periodOf(key, todayOf(props.now)));
            }}
            style={styles.periodRow}
          >
            <Radio on={draft.key === key} />
            <T size={15}>{periodName(key)}</T>
            {key === 'custom' ? (
              <T size={12.5} color={color.onSurfaceVariant} style={{ marginLeft: 'auto' }}>
                {saw('max')}
              </T>
            ) : null}
          </Pressable>
        ))}
        {problem ? (
          <T size={13} color={color.error} style={styles.problem}>
            {saw(problem === 'order' ? 'datesOrder' : 'datesLong')}
          </T>
        ) : null}
        <View style={styles.done}>
          <WideBtn
            label={saw('done')}
            disabled={problem !== null}
            onPress={() => {
              props.onDone(draft);
            }}
          />
        </View>
      </Sheet>
      <DatesSheet
        open={props.open && dates}
        from={draft.key === 'custom' ? draft.from : null}
        to={draft.key === 'custom' ? draft.to : null}
        now={props.now}
        onClose={() => {
          setDates(false);
        }}
        onApply={(range) => {
          setDates(false);
          if (range.from && range.to) setDraft({ key: 'custom', from: range.from, to: range.to });
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  line: { paddingHorizontal: 20, paddingBottom: 8 },
  note: { marginHorizontal: 16, marginTop: 8 },
  tiles: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 10 },
  tile: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: color.surfaceLow,
  },
  chartTitle: { paddingTop: 4, paddingHorizontal: 20, paddingBottom: 6 },
  bars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
    height: 120,
    paddingHorizontal: 20,
  },
  barColumn: { alignItems: 'center', gap: 4 },
  bar: { alignSelf: 'stretch', borderTopLeftRadius: 6, borderTopRightRadius: 6 },
  barNames: { flexDirection: 'row', gap: 10, paddingTop: 4, paddingHorizontal: 20 },
  hidden: { paddingTop: 10, paddingHorizontal: 20 },
  // The sketch's `sec()` sets its own 12dp over the heading (the class's 18 is overridden).
  sec: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  best: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 8,
    paddingHorizontal: 16,
    minHeight: 56,
  },
  periodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  problem: { paddingHorizontal: 20, paddingBottom: 6 },
  done: { paddingTop: 6, paddingHorizontal: 16 },
});
