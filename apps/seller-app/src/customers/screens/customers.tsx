import {
  useFocusEffect,
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, StyleSheet, TextInput, View } from 'react-native';
import { failureOf, useHub, type Failure, type RootParams } from '../../hub/hub-context';
import { LoadFailed } from '../../hub/ui/failure';
import { AppBar, SkeletonRows } from '../../hub/ui/kit';
import { color } from '../../ui/theme';
import type { CustomerPage, CustomerSummary } from '../model';
import { lastDay, rowLine, searchText } from '../rules';
import { CustomerRow, QuietLine, SearchPill } from '../ui';
import { pw } from '../words';

type Nav = NavigationProp<RootParams>;

/** How long typing rests before the list asks the server (the web's). */
const TYPING_REST_MS = 250;

/**
 * D-28: the customers, who ordered last first, found by name or the phone's last 4 digits (GET /customers?q=), a page
 * at a time as the list scrolls; each opens its customer (D-29).
 */
export function CustomersScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteProp<RootParams, 'Customers'>>();
  const asked = route.params?.q ?? '';
  const [typed, setTyped] = useState(asked);
  const [q, setQ] = useState(searchText(asked));
  const [rows, setRows] = useState<CustomerSummary[]>([]);
  const [page, setPage] = useState<Pick<CustomerPage, 'page' | 'pages' | 'total'> | null>(null);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState<Failure | null>(null);

  useEffect(() => {
    const wait = setTimeout(() => {
      setQ(searchText(typed));
    }, TYPING_REST_MS);
    return () => {
      clearTimeout(wait);
    };
  }, [typed]);

  const load = useCallback(
    (at: number) => {
      setLoading(true);
      hub.people
        .customers(q, at)
        .then((found) => {
          setRows((before) => (at === 1 ? found.customers : [...before, ...found.customers]));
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
    [hub.people, q],
  );

  useFocusEffect(
    useCallback(() => {
      load(1);
    }, [load]),
  );

  return (
    <CustomersBody
      rows={rows}
      loading={loading}
      failure={failure}
      q={q}
      typed={typed}
      now={new Date()}
      onTyped={setTyped}
      onBack={() => {
        navigation.goBack();
      }}
      onOpen={(customer) => {
        navigation.navigate('Customer', { id: customer.id });
      }}
      onMore={() => {
        if (!loading && page && page.page < page.pages) load(page.page + 1);
      }}
      onRetry={() => {
        load(1);
      }}
    />
  );
}

/** D-28 as drawn, from what the screen holds (the preview build draws it with the sketch's values). */
export function CustomersBody(props: {
  rows: readonly CustomerSummary[];
  loading: boolean;
  failure: Failure | null;
  /** The search as sent (searchText of what is typed). */
  q: string;
  typed: string;
  now: Date;
  onTyped: (text: string) => void;
  onBack: () => void;
  onOpen: (customer: CustomerSummary) => void;
  onMore: () => void;
  onRetry: () => void;
}): React.JSX.Element {
  const search = useRef<React.ComponentRef<typeof TextInput>>(null);
  return (
    <View style={styles.screen}>
      <AppBar
        title={pw('title')}
        onBack={props.onBack}
        actions={[
          {
            icon: 'search',
            label: pw('custSearch'),
            onPress: () => {
              search.current?.focus();
            },
          },
        ]}
      />
      <SearchPill
        inputRef={search}
        value={props.typed}
        onChange={props.onTyped}
        placeholder={pw('custSearch')}
        {...(props.typed !== ''
          ? {
              onClear: () => {
                props.onTyped('');
              },
            }
          : {})}
      />
      {props.failure && props.rows.length === 0 ? (
        <LoadFailed
          title={pw('customersDidntLoad')}
          failure={props.failure}
          onRetry={props.onRetry}
        />
      ) : (
        <FlatList
          data={props.rows}
          keyExtractor={(row) => row.id}
          keyboardShouldPersistTaps="handled"
          onEndReachedThreshold={0.4}
          onEndReached={props.onMore}
          ListEmptyComponent={
            props.loading ? (
              <SkeletonRows />
            ) : (
              <QuietLine>
                {props.q === '' ? pw('custEmpty') : pw('custNoMatch', { q: props.q })}
              </QuietLine>
            )
          }
          ListFooterComponent={<View style={{ height: 24 }} />}
          renderItem={({ item }) => (
            <CustomerRow
              customer={item}
              line={rowLine(item)}
              right={lastDay(item.lastOrderAt, props.now)}
              onOpen={() => {
                props.onOpen(item);
              }}
            />
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface },
});
