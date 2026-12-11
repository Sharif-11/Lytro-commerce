import { useFocusEffect, useNavigation, type NavigationProp } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { ShopHeader } from '../../catalogue/screens/products';
import { goTo } from '../../hub/go';
import { failureOf, useHub, type Failure, type RootParams } from '../../hub/hub-context';
import { routeOf } from '../../hub/links';
import { allows, taka } from '../../hub/rules';
import { LoadFailed } from '../../hub/ui/failure';
import { Icon, SkeletonRows, StatusChip, T } from '../../hub/ui/kit';
import { TabChips } from '../../payments/ui';
import { color, HANG } from '../../ui/theme';
import type { PurchaseSummary } from '../model';
import { PURCHASE_SEGMENTS, purchaseLine, purchaseStatus, type PurchaseSegment } from '../rules';
import { uw } from '../words';

type Nav = NavigationProp<RootParams>;

/**
 * E-17: the শপ hub's purchases (the web's /purchases; PUR-02, PUR-05): খোলা holds what is on order, ড্রাফট and সব the
 * rest, সাপ্লায়ার its own page. Each purchase with its supplier, items and what comes next, its total and state; a draft
 * opens its form (E-18), anything else its page with মাল এসেছে (E-19). সাপ্লায়ারকে অর্ডার for whoever may change stock.
 */
export function PurchasesScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const [segment, setSegment] = useState<PurchaseSegment>('open');
  const [rows, setRows] = useState<PurchaseSummary[]>([]);
  const [page, setPage] = useState<{ page: number; pages: number; total: number } | null>(null);
  const [drafts, setDrafts] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState<Failure | null>(null);
  const load = useCallback(
    (at: number) => {
      setLoading(true);
      hub.purchasing
        .purchases(segment, at)
        .then((found) => {
          setRows((before) =>
            at === 1 ? found.purchaseOrders : [...before, ...found.purchaseOrders],
          );
          setPage(found);
          setFailure(null);
        })
        .catch((error: unknown) => {
          setFailure(failureOf(error));
        })
        .finally(() => {
          setLoading(false);
        });
    },
    [hub.purchasing, segment],
  );
  useFocusEffect(
    useCallback(() => {
      load(1);
      hub.purchasing
        .drafts()
        .then(setDrafts)
        .catch(() => undefined);
    }, [load]),
  );
  return (
    <PurchasesBody
      segment={segment}
      rows={rows}
      drafts={drafts}
      loading={loading}
      failure={failure}
      none={segment === 'all' && page?.total === 0}
      onSegment={(next) => {
        setRows([]);
        setSegment(next);
      }}
      onHub={(path) => {
        goTo(navigation, routeOf(hub.slug, `/${hub.slug}${path}`));
      }}
      onOpen={(purchase) => {
        navigation.navigate('Purchase', { id: purchase.id });
      }}
      onSuppliers={() => {
        navigation.navigate('Suppliers');
      }}
      onSearch={() => {
        navigation.navigate('Search');
      }}
      onAdd={
        allows(hub.viewer, 'inventory:manage')
          ? () => {
              navigation.navigate('Purchase', { at: Date.now() });
            }
          : null
      }
      onMore={() => {
        if (!loading && page && page.page < page.pages) load(page.page + 1);
      }}
      onRetry={() => {
        load(1);
      }}
    />
  );
}

/** E-17 as drawn, from what the screen holds. */
export function PurchasesBody(props: {
  segment: PurchaseSegment;
  rows: readonly PurchaseSummary[];
  drafts: number | null;
  loading: boolean;
  failure: Failure | null;
  none: boolean;
  onSegment: (segment: PurchaseSegment) => void;
  onHub: (path: string) => void;
  onOpen: (purchase: PurchaseSummary) => void;
  onSuppliers: () => void;
  onSearch: () => void;
  onAdd: (() => void) | null;
  onMore: () => void;
  onRetry: () => void;
}): React.JSX.Element {
  // The owner's fixes (item 15): the bar, the hub's chips and the segments stay put while a long list scrolls.
  const top = (
    <View>
      {/* The hub's search is the one search (D-31); its filter opens the suppliers, purchasing's only other list. */}
      <ShopHeader
        on="purchases"
        onSearch={props.onSearch}
        onFilter={props.onSuppliers}
        onHub={props.onHub}
      />
      <TabChips
        tabs={PURCHASE_SEGMENTS.map((segment) => ({
          key: segment,
          label: uw(segment),
          ...(segment === 'drafts' && props.drafts ? { count: props.drafts } : {}),
        }))}
        on={props.segment}
        onPick={props.onSegment}
        bottom={6}
      />
    </View>
  );
  const header = (
    <View>
      {props.failure ? (
        <LoadFailed title={uw('didntLoad')} failure={props.failure} onRetry={props.onRetry} />
      ) : null}
    </View>
  );
  return (
    <View style={styles.screen}>
      {top}
      <FlatList
        data={props.rows}
        keyExtractor={(row) => row.id}
        ListHeaderComponent={header}
        onEndReachedThreshold={0.4}
        onEndReached={props.onMore}
        ListEmptyComponent={
          props.failure ? undefined : props.loading ? (
            <SkeletonRows rows={3} />
          ) : (
            <T size={14.5} color={color.onSurfaceVariant} line={1.5} style={styles.quiet}>
              {props.none
                ? uw('empty')
                : props.segment === 'drafts'
                  ? uw('noDrafts')
                  : uw('noneOpen')}
            </T>
          )
        }
        ListFooterComponent={
          <View style={{ paddingBottom: 96 }}>
            <Pressable
              accessibilityRole="button"
              onPress={props.onSuppliers}
              style={styles.suppliers}
            >
              <T size={14} weight={600} color={color.primary}>
                {uw('suppliers') + HANG}
              </T>
            </Pressable>
          </View>
        }
        renderItem={({ item }) => {
          const state = purchaseStatus(item.status);
          return (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                props.onOpen(item);
              }}
              android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
              style={styles.row}
            >
              <View style={styles.lead}>
                <Icon name="box" size={20} color="#0b3a7a" />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <T size={15} weight={500} line={1.35} lines={1}>
                  {item.supplier?.name ?? uw('noSupplier')}
                </T>
                <T size={13} color={color.onSurfaceVariant} line={1.4} lines={1}>
                  {purchaseLine(item)}
                </T>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                {item.total !== undefined ? (
                  <T size={14} weight={700}>
                    {taka(item.total)}
                  </T>
                ) : null}
                <StatusChip tone={state.tone} label={state.word} />
              </View>
            </Pressable>
          );
        }}
      />
      {props.onAdd ? (
        <Pressable accessibilityRole="button" style={styles.fab} onPress={props.onAdd}>
          <Icon name="add" color={color.onAccent} />
          <T size={15} weight={600} color={color.onAccent} clip>
            {uw('newPurchase')}
          </T>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface },
  quiet: { paddingHorizontal: 24, paddingTop: 24, textAlign: 'center' },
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
  suppliers: { alignSelf: 'flex-start', paddingVertical: 8, paddingHorizontal: 26 },
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 16,
    height: 56,
    paddingLeft: 16,
    paddingRight: 20,
    borderRadius: 16,
    backgroundColor: color.accent,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    elevation: 6,
  },
});
