import {
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ProductSummary } from '../../catalogue/model';
import { ProductRow } from '../../catalogue/screens/products';
import { failureOf, useHub, useLoad, type RootParams } from '../../hub/hub-context';
import type { OrderSummary, Viewer } from '../../hub/model';
import { Bar, IconButton, Note, SkeletonRows, T } from '../../hub/ui/kit';
import { hw, hwOf } from '../../hub/words';
import { color } from '../../ui/theme';
import type { CustomerSummary } from '../model';
import {
  mayRead,
  SEARCH_SHOWN,
  searchGroups,
  searchLine,
  searchText,
  type SearchGroupKey,
} from '../rules';
import { CustomerRow, OrderLine, SearchPill } from '../ui';
import { pw } from '../words';

type Nav = NavigationProp<RootParams>;

/** How long typing rests before the search runs (the web's). */
const TYPING_REST_MS = 250;

/** What one search found: the first few of each group, and how many in all. */
export interface Found {
  orders: { rows: readonly OrderSummary[]; total: number } | null;
  customers: { rows: readonly CustomerSummary[]; total: number } | null;
  products: { rows: readonly ProductSummary[]; total: number } | null;
}

/**
 * D-31, the one search (TENANT-DASHBOARD-DESIGN §7.32), from Home's header: orders by number, phone or name, then
 * customers, then products, each the first two with সব দেখুন and its count, for whoever may read them. Nothing found
 * says what to try.
 */
export function SearchScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const asked = useRoute<RouteProp<RootParams, 'Search'>>().params?.q ?? '';
  const [typed, setTyped] = useState(asked);
  const [q, setQ] = useState(searchText(asked));
  useEffect(() => {
    const wait = setTimeout(() => {
      setQ(searchText(typed));
    }, TYPING_REST_MS);
    return () => {
      clearTimeout(wait);
    };
  }, [typed]);

  const asks = (key: SearchGroupKey): boolean => q !== '' && mayRead(hub.viewer, key);
  const orders = useLoad(
    () => (asks('orders') ? hub.people.searchOrders(q, SEARCH_SHOWN) : Promise.resolve(null)),
    [q],
  );
  const customers = useLoad(
    () => (asks('customers') ? hub.people.customers(q, 1, SEARCH_SHOWN) : Promise.resolve(null)),
    [q],
  );
  const products = useLoad(
    () => (asks('products') ? hub.people.searchProducts(q) : Promise.resolve(null)),
    [q],
  );
  const error = orders.error ?? customers.error ?? products.error;

  return (
    <SearchBody
      typed={typed}
      q={q}
      viewer={hub.viewer}
      found={{
        orders: orders.data ? { rows: orders.data.orders, total: orders.data.total } : null,
        customers: customers.data
          ? { rows: customers.data.customers, total: customers.data.total }
          : null,
        products: products.data
          ? { rows: products.data.products, total: products.data.total }
          : null,
      }}
      loading={orders.loading || customers.loading || products.loading}
      failed={error ? failureOf(error).text : null}
      autoFocus
      onTyped={setTyped}
      onBack={() => {
        navigation.goBack();
      }}
      onOrder={(order) => {
        navigation.navigate('Order', { id: order.id });
      }}
      onCustomer={(customer) => {
        navigation.navigate('Customer', { id: customer.id });
      }}
      onProduct={(product) => {
        navigation.navigate('Product', { id: product.id });
      }}
      onSeeAll={(key) => {
        // The Orders tab's own search, and the শপ tab's products: neither takes the typed text yet.
        if (key === 'orders')
          navigation.navigate('Tabs', {
            screen: 'orders',
            params: { search: true, at: Date.now() },
          });
        else if (key === 'customers') navigation.navigate('Customers', { q });
        else
          navigation.navigate('Tabs', {
            screen: 'shop',
            params: { section: 'products', at: Date.now() },
          });
      }}
    />
  );
}

/** D-31 as drawn, from what the screen holds (the preview build draws it with the sketch's values). */
export function SearchBody(props: {
  typed: string;
  /** The search as sent (searchText of what is typed). */
  q: string;
  viewer: Viewer;
  found: Found;
  loading: boolean;
  failed: string | null;
  autoFocus?: boolean;
  onTyped: (text: string) => void;
  onBack: () => void;
  onOrder: (order: OrderSummary) => void;
  onCustomer: (customer: CustomerSummary) => void;
  onProduct: (product: ProductSummary) => void;
  onSeeAll: (key: SearchGroupKey) => void;
}): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const [focused, setFocused] = useState(false);
  const { found } = props;
  const groups = searchGroups(props.viewer, {
    orders: found.orders?.total ?? null,
    customers: found.customers?.total ?? null,
    products: found.products?.total ?? null,
  });

  const heading = (key: SearchGroupKey, seeAll: boolean, total: number): React.JSX.Element => (
    <View style={styles.heading}>
      <T size={13} weight={700} color={color.onSurfaceVariant} style={{ flex: 1 }}>
        {pw(
          key === 'orders' ? 'srchOrders' : key === 'customers' ? 'srchCustomers' : 'srchProducts',
        )}
      </T>
      {seeAll ? (
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => {
            props.onSeeAll(key);
          }}
        >
          <T size={13} weight={600} color={color.primary}>
            {pw('srchSeeAll', { count: total })}
          </T>
        </Pressable>
      ) : null}
    </View>
  );

  const group = (key: SearchGroupKey, seeAll: boolean, total: number): React.JSX.Element => (
    <View key={key}>
      {heading(key, seeAll, total)}
      {key === 'orders'
        ? (found.orders?.rows ?? []).slice(0, SEARCH_SHOWN).map((order) => (
            <OrderLine
              key={order.id}
              order={order}
              title={orderTitle(order)}
              sub={`#${order.orderNumber} · ${hwOf('st_', order.status)}`}
              onOpen={() => {
                props.onOrder(order);
              }}
            />
          ))
        : key === 'customers'
          ? (found.customers?.rows ?? []).slice(0, SEARCH_SHOWN).map((customer) => (
              <CustomerRow
                key={customer.id}
                customer={customer}
                line={searchLine(customer)}
                compact
                onOpen={() => {
                  props.onCustomer(customer);
                }}
              />
            ))
          : (found.products?.rows ?? []).slice(0, SEARCH_SHOWN).map((product) => (
              <ProductRow
                key={product.id}
                product={product}
                archived={false}
                onOpen={() => {
                  props.onProduct(product);
                }}
                onShare={null}
              />
            ))}
    </View>
  );

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <Bar />
      <View style={styles.top}>
        <IconButton icon="back" label={pw('back')} onPress={props.onBack} />
        <SearchPill
          tall
          autoFocus={props.autoFocus}
          value={props.typed}
          onChange={props.onTyped}
          placeholder={pw('searchPagePh')}
          onFocus={setFocused}
          // The clear button shows only while typing: the sketch draws none in the box.
          {...(focused && props.typed !== ''
            ? {
                onClear: () => {
                  props.onTyped('');
                },
              }
            : {})}
        />
      </View>
      <ScrollView keyboardShouldPersistTaps="handled">
        {props.q === '' ? (
          <T size={13.5} color={color.onSurfaceVariant} line={1.5} style={styles.hint}>
            {pw('srchType')}
          </T>
        ) : groups.length > 0 ? (
          <>
            {groups.map((each) => group(each.key, each.seeAll, each.total))}
            <T size={12.5} color={color.onSurfaceVariant} line={1.5} style={styles.hint}>
              {pw('srchNoneH')}
            </T>
          </>
        ) : props.loading ? (
          <SkeletonRows rows={3} />
        ) : props.failed ? (
          <Note kind="err" icon="warn" style={{ marginTop: 12 }}>
            {props.failed}
          </Note>
        ) : (
          <View style={styles.none}>
            <T size={15} weight={700} style={{ textAlign: 'center' }}>
              {pw('srchNoneT', { q: props.q })}
            </T>
            <T
              size={13.5}
              color={color.onSurfaceVariant}
              line={1.5}
              style={{ textAlign: 'center', marginTop: 4 }}
            >
              {pw('srchNoneH')}
            </T>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

/** Who an order is for, on the search's order row: the name, else the phone. */
function orderTitle(order: OrderSummary): string {
  return order.customerName ?? order.customerPhone ?? hw('incNoName');
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface },
  top: {
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 4,
    paddingRight: 4,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 10,
    paddingHorizontal: 20,
    paddingBottom: 4,
  },
  hint: { paddingVertical: 14, paddingHorizontal: 20 },
  none: { paddingHorizontal: 24, paddingVertical: 32 },
});
