import {
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { FlatList, StyleSheet, View } from 'react-native';
import { failureOf, useHub, useLoad, type RootParams } from '../../hub/hub-context';
import { clock, dayWord } from '../../hub/rules';
import { AppBar, Note, SkeletonRows, T } from '../../hub/ui/kit';
import { color } from '../../ui/theme';
import type { ProductDetail, StockMovement } from '../model';
import { mergedMovements, signed } from '../rules';
import { cw, cwOf } from '../words';

type Nav = NavigationProp<RootParams>;

/** At most this many variants are read for "সব ডিজাইন", each its newest page. */
const MOST_VARIANTS = 24;

/**
 * D-18: the product's stock history, every design together, newest first: sold (with its order), back, added, counted
 * again, lost. Each variant's movements come from its own GET …/stock-history, as the web's sheet reads them.
 */
export function StockHistoryScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteProp<RootParams, 'StockHistory'>>();
  const id = route.params.id;
  const read = useLoad(async () => {
    const product = await hub.catalogue.product(id);
    const stock = await hub.catalogue.stock(id);
    const holders = stock.shared
      ? [stock.shared.variantId]
      : stock.variants.map((row) => row.variantId).slice(0, MOST_VARIANTS);
    const pages = await Promise.all(
      holders.map((variantId) =>
        hub.catalogue
          .history(id, variantId)
          .then((page) => ({ variantId, movements: page.movements })),
      ),
    );
    return { product, movements: mergedMovements(pages) };
  }, [id]);
  return (
    <View style={styles.screen}>
      <AppBar
        title={cw('history')}
        onBack={() => {
          navigation.goBack();
        }}
      />
      {read.data ? (
        <HistoryBody product={read.data.product} movements={read.data.movements} now={new Date()} />
      ) : read.error ? (
        <Note kind="err" icon="warn">
          {failureOf(read.error).text}
        </Note>
      ) : (
        <SkeletonRows rows={5} />
      )}
    </View>
  );
}

export function HistoryBody(props: {
  product: ProductDetail;
  movements: readonly (StockMovement & { variantId: string })[];
  now: Date;
}): React.JSX.Element {
  const names = new Map(
    props.product.variantAttributes.flatMap((attribute) =>
      attribute.options.map((option) => [option.id, option.value] as const),
    ),
  );
  const labelOf = new Map(
    props.product.variants.map((variant) => [
      variant.id,
      variant.optionIds.flatMap((option) => names.get(option) ?? []).join(' · '),
    ]),
  );
  return (
    <FlatList
      data={props.movements}
      keyExtractor={(movement) => `${movement.variantId}-${String(movement.id)}`}
      ListHeaderComponent={
        <T
          size={13}
          color={color.onSurfaceVariant}
          style={{ paddingHorizontal: 20, paddingBottom: 8 }}
        >
          {cw('historyAll', { name: props.product.name })}
        </T>
      }
      ListEmptyComponent={
        <T
          size={14}
          color={color.onSurfaceVariant}
          style={{ paddingHorizontal: 20, paddingTop: 12 }}
        >
          {cw('historyNone')}
        </T>
      }
      renderItem={({ item }) => {
        const delta = Number(item.delta);
        const order = item.order;
        const title =
          order && item.reason === 'sale'
            ? order.combo
              ? cw('mvSoldCombo', { combo: order.combo, n: order.number })
              : cw('mvSold', { n: order.number })
            : order && item.reason === 'return_received'
              ? cw('mvBack', { n: order.number })
              : cwOf('mv_', item.reason);
        const when = `${dayWord(item.createdAt, props.now)} ${clock(item.createdAt)}`;
        const sub = [labelOf.get(item.variantId) || null, item.note, item.actor?.name ?? null, when]
          .filter(Boolean)
          .join(' · ');
        return (
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <T size={14.5} weight={500} line={1.35}>
                {title}
              </T>
              <T size={13} color={color.onSurfaceVariant} line={1.4}>
                {sub}
              </T>
            </View>
            <T weight={700} color={delta < 0 ? color.error : '#14521a'}>
              {signed(item.delta)}
            </T>
          </View>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 9,
    paddingHorizontal: 20,
    minHeight: 56,
  },
});
