import {
  useFocusEffect,
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { goTo } from '../../hub/go';
import {
  failureOf,
  useHub,
  useLoad,
  type RootParams,
  type ShopParams,
  type ShopSection,
  type TabParams,
} from '../../hub/hub-context';
import { routeOf } from '../../hub/links';
import { allows, taka } from '../../hub/rules';
import {
  AppBar,
  Bar,
  Btn,
  Chip,
  Icon,
  IconButton,
  Note,
  Sheet,
  SkeletonRows,
  T,
  Thumb,
} from '../../hub/ui/kit';
import { SITE_URL } from '../../config';
import { color, font } from '../../ui/theme';
import type { CategorySummary, ProductPage, ProductSummary } from '../model';
import {
  listQuery,
  NO_FILTER,
  priceRange,
  productLink,
  shopHost,
  stockLineOf,
  type ListFilter,
} from '../rules';
import { LinkLine, ShareGrid, Switch } from '../ui';
import { withUnit } from '../../stock/words';
import { cw } from '../words';

type Nav = NavigationProp<RootParams>;

/**
 * The শপ hub's own chips (the sketch's `shopTabs`): products, offers and stock native (C, C2), categories and purchases
 * the dashboard's pages for now (PRs E and D).
 */
const SHOP_TABS = [
  { key: 'tabProducts', section: 'products', path: '/products' },
  { key: 'tabOffers', section: 'offers', path: '/offers' },
  { key: 'tabCategories', section: null, path: '/categories' },
  { key: 'tabStock', section: 'stock', path: '/stock' },
  { key: 'tabPurchases', section: 'purchases', path: '/purchases' },
] as const;

/**
 * The শপ hub's header (the sketch's `shopPage`): শপ with search and the filter, then the hub's chips with the section
 * on. A chip opens its section, or the dashboard's page where it isn't native yet (`onHub` takes the shop's path).
 */
export function ShopHeader(props: {
  on: ShopSection;
  onSearch: () => void;
  onFilter: () => void;
  onHub: (path: string) => void;
}): React.JSX.Element {
  return (
    <>
      <AppBar
        title={cw('shopTitle')}
        actions={[
          { icon: 'search', label: cw('search'), onPress: props.onSearch },
          { icon: 'tune', label: cw('filter'), onPress: props.onFilter },
        ]}
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.hubChips}
      >
        {SHOP_TABS.map((tab) => (
          <Chip
            key={tab.key}
            label={cw(tab.key)}
            on={tab.section === props.on}
            onPress={() => {
              if (tab.section !== props.on) props.onHub(tab.path);
            }}
          />
        ))}
      </ScrollView>
    </>
  );
}

/** D-01…D-03: the শপ hub's products, filtered by category or archived, searched, with "প্রোডাক্ট যোগ". */
export function ProductsScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const [filter, setFilter] = useState<ListFilter>(NO_FILTER);
  const [typed, setTyped] = useState('');
  const [searching, setSearching] = useState(false);
  const [filtering, setFiltering] = useState(false);
  const [rows, setRows] = useState<ProductSummary[]>([]);
  const [page, setPage] = useState<Pick<
    ProductPage,
    'page' | 'pages' | 'total' | 'counts' | 'productLimit'
  > | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState<string | null>(null);
  const [sharing, setSharing] = useState<ProductSummary | null>(null);
  const route = useRoute<RouteProp<TabParams, 'shop'>>();
  const [saved, setSaved] = useState<NonNullable<NonNullable<ShopParams>['saved']> | null>(null);
  const categories = useLoad(() => hub.catalogue.categories(), []);

  // D-14: a product just saved: its link to share, over the list.
  const justSaved = route.params?.saved;
  useEffect(() => {
    if (justSaved !== undefined) setSaved(justSaved);
  }, [justSaved, route.params?.at]);
  const manage = allows(hub.viewer, 'products:manage');

  const load = useCallback(
    (at: number) => {
      setLoading(true);
      hub.catalogue
        .list(listQuery(filter, at))
        .then((found) => {
          setRows((before) => (at === 1 ? found.products : [...before, ...found.products]));
          setPage(found);
          setFailed(null);
        })
        .catch((error: unknown) => {
          setFailed(failureOf(error).text);
        })
        .finally(() => {
          setLoading(false);
        });
    },
    [hub.catalogue, filter],
  );

  useEffect(() => {
    setRows([]);
  }, [filter]);

  useFocusEffect(
    useCallback(() => {
      load(1);
    }, [load]),
  );

  useEffect(() => {
    const wait = setTimeout(() => {
      setFilter((before) => (before.search === typed ? before : { ...before, search: typed }));
    }, 350);
    return () => {
      clearTimeout(wait);
    };
  }, [typed]);

  const full =
    page !== null && page.productLimit !== null && page.counts.total >= page.productLimit;
  const add = (): void => {
    if (full) {
      hub.toast(cw('limitFull', { n: page.productLimit ?? 0 }));
      return;
    }
    navigation.navigate('Camera', { at: Date.now() });
  };

  return (
    <ProductsBody
      rows={rows}
      page={page}
      loading={loading}
      failed={failed}
      filter={filter}
      typed={typed}
      searching={searching}
      manage={manage}
      onTyped={setTyped}
      onSearch={(on) => {
        setSearching(on);
        if (!on) setTyped('');
      }}
      onFilter={() => {
        setFiltering(true);
      }}
      onMore={() => {
        if (!loading && page && page.page < page.pages) load(page.page + 1);
      }}
      onRefresh={() => {
        load(1);
      }}
      onOpen={(product) => {
        navigation.navigate('Product', { id: product.id });
      }}
      onShare={(product) => {
        if (product.active) setSharing(product);
        else hub.toast(cw('inactiveShare'));
      }}
      onHub={(path) => {
        goTo(navigation, routeOf(hub.slug, `/${hub.slug}${path}`));
      }}
      onAdd={manage ? add : null}
      sheets={
        <>
          <FilterSheet
            open={filtering}
            filter={filter}
            categories={categories.data ?? []}
            onClose={() => {
              setFiltering(false);
            }}
            onApply={(next) => {
              setFilter({ ...next, search: filter.search });
              setFiltering(false);
            }}
          />
          <ShareSheet
            product={sharing}
            host={shopHost(hub.slug, hub.me?.tenant?.ownDomain ?? null, SITE_URL)}
            onClose={() => {
              setSharing(null);
            }}
          />
          <SavedSheet
            product={saved}
            host={shopHost(hub.slug, hub.me?.tenant?.ownDomain ?? null, SITE_URL)}
            onClose={() => {
              setSaved(null);
            }}
            onAnother={() => {
              setSaved(null);
              add();
            }}
            onSee={() => {
              const id = saved?.id;
              setSaved(null);
              if (id) navigation.navigate('Product', { id });
            }}
          />
        </>
      }
    />
  );
}

/** D-01…D-03 as drawn, from what the screen holds (the preview build draws it with the sketch's values). */
export function ProductsBody(props: {
  rows: readonly ProductSummary[];
  page: Pick<ProductPage, 'page' | 'pages' | 'total' | 'counts' | 'productLimit'> | null;
  loading: boolean;
  failed: string | null;
  filter: ListFilter;
  typed: string;
  searching: boolean;
  manage: boolean;
  onTyped: (text: string) => void;
  onSearch: (on: boolean) => void;
  onFilter: () => void;
  onMore: () => void;
  onRefresh: () => void;
  onOpen: (product: ProductSummary) => void;
  onShare: (product: ProductSummary) => void;
  onHub: (path: string) => void;
  onAdd: (() => void) | null;
  sheets?: React.ReactNode;
}): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const search = useRef<React.ComponentRef<typeof TextInput>>(null);
  const filtered = props.filter.categoryId !== null || props.filter.archived;
  const nothingAtAll =
    !props.loading &&
    props.failed === null &&
    props.rows.length === 0 &&
    props.filter.search === '' &&
    !filtered &&
    (props.page?.counts.total ?? 0) === 0;
  const countLine =
    props.page === null
      ? null
      : props.searching && props.filter.search !== ''
        ? cw('shownOf', { all: props.page.total, n: props.rows.length })
        : cw('productsN', { n: props.page.total });

  // The owner's fixes (item 15): the bar, the search and the hub's chips stay put while a long list scrolls.
  const top = props.searching ? (
    <View style={{ paddingTop: insets.top, backgroundColor: color.surface }}>
      <Bar />
      <View style={styles.searchBar}>
        <IconButton
          icon="back"
          label="back"
          tint={color.onSurface}
          onPress={() => {
            props.onSearch(false);
          }}
        />
        <View style={styles.searchBox}>
          <TextInput
            ref={search}
            autoFocus
            value={props.typed}
            onChangeText={props.onTyped}
            placeholder={cw('search')}
            placeholderTextColor={color.onSurfaceVariant}
            returnKeyType="search"
            style={styles.searchInput}
          />
        </View>
        <IconButton
          icon="close"
          label="clear"
          onPress={() => {
            props.onTyped('');
            search.current?.focus();
          }}
        />
      </View>
    </View>
  ) : (
    <ShopHeader
      on="products"
      onSearch={() => {
        props.onSearch(true);
      }}
      onFilter={props.onFilter}
      onHub={props.onHub}
    />
  );
  const header = (
    <View>
      {countLine !== null && !nothingAtAll ? (
        <T
          size={13}
          color={color.onSurfaceVariant}
          style={{ paddingHorizontal: 20, paddingTop: props.searching ? 4 : 0, paddingBottom: 6 }}
        >
          {countLine}
          {filtered && !props.searching ? (
            <T size={13} weight={600} color={color.primary}>
              {` · ${props.filter.archived ? cw('archivedTag') : cw('filter')}`}
            </T>
          ) : null}
        </T>
      ) : null}
      {props.failed ? (
        <Note kind="err" icon="warn">
          {props.failed}
        </Note>
      ) : null}
    </View>
  );

  return (
    <View style={styles.screen}>
      {top}
      {nothingAtAll ? (
        <View style={{ flex: 1 }}>
          {header}
          <View style={styles.empty}>
            <View style={styles.emptyCircle}>
              <Icon name="camera" size={52} color={color.onSecondaryContainer} />
            </View>
            <T size={19} weight={700} style={{ marginTop: 16, textAlign: 'center' }}>
              {cw('emptyTitle')}
            </T>
            <T
              size={14.5}
              color={color.onSurfaceVariant}
              line={1.5}
              style={{ marginTop: 6, textAlign: 'center' }}
            >
              {cw('emptyLine')}
            </T>
          </View>
        </View>
      ) : (
        <FlatList
          data={props.rows}
          keyExtractor={(row) => row.id}
          ListHeaderComponent={header}
          onEndReachedThreshold={0.4}
          onEndReached={props.onMore}
          refreshing={false}
          onRefresh={props.onRefresh}
          ListEmptyComponent={
            props.loading ? (
              <SkeletonRows />
            ) : props.failed ? undefined : (
              <T size={14.5} color={color.onSurfaceVariant} style={styles.noMatch}>
                {cw('noMatch')}
              </T>
            )
          }
          ListFooterComponent={<View style={{ height: 96 }} />}
          renderItem={({ item }) => (
            <ProductRow
              product={item}
              archived={props.filter.archived}
              onOpen={() => {
                props.onOpen(item);
              }}
              onShare={
                props.filter.archived
                  ? null
                  : () => {
                      props.onShare(item);
                    }
              }
            />
          )}
        />
      )}
      {props.onAdd && !props.searching ? (
        <Pressable accessibilityRole="button" style={styles.fab} onPress={props.onAdd}>
          <Icon name="camera" color={color.onAccent} />
          {/* As Orders' button (item 17): one clipped line, so the label's last word can't drop to a hidden line. */}
          <T size={15} weight={600} color={color.onAccent} clip>
            {cw('addProduct')}
          </T>
        </Pressable>
      ) : null}
      {props.sheets}
    </View>
  );
}

/** D-01's row (the sketch's `prRow`): photo, name, what it can sell, its designs; the price and share. */
export function ProductRow(props: {
  product: ProductSummary;
  archived: boolean;
  onOpen: () => void;
  onShare: (() => void) | null;
}): React.JSX.Element {
  const { product } = props;
  const line = stockLineOf(product);
  const [text, tint] =
    line.kind === 'untracked'
      ? [cw('untracked'), color.onSurfaceVariant]
      : line.kind === 'out'
        ? [cw('outStock'), color.error]
        : line.kind === 'sell'
          ? [
              cw(line.low ? 'canSellLow' : 'canSell', { n: withUnit(line.n, product.stockUnit) }),
              line.low ? '#8a5a00' : color.onSurfaceVariant,
            ]
          : line.kind === 'combo'
            ? [cw('comboTag'), color.onSurfaceVariant]
            : [
                cw(
                  line.state === 'out' ? 'outStock' : line.state === 'low' ? 'lowStock' : 'inStock',
                ),
                line.state === 'out'
                  ? color.error
                  : line.state === 'low'
                    ? '#8a5a00'
                    : color.onSurfaceVariant,
              ];
  const designs = product.designCount ?? 0;
  const kinds = [
    designs > 0
      ? cw('designsN', { n: designs })
      : product.kind === 'combo'
        ? null
        : cw('designsN', { n: 1 }),
    props.archived ? cw('archivedTag') : product.active ? null : cw('inactive'),
  ].filter(Boolean);
  const price = priceRange(product);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={props.onOpen}
      android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
      style={styles.row}
    >
      <Thumb uri={product.image?.urls.thumbnail} size={60} radius={14} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={15.5} weight={500} line={1.35} lines={2}>
          {product.name}
        </T>
        <T size={12.5} color={tint} line={1.45}>
          {text}
        </T>
        {kinds.length > 0 ? (
          <T size={12.5} color={color.onSurfaceVariant} line={1.45}>
            {kinds.join(' · ')}
          </T>
        ) : null}
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <T weight={700} size={14}>
          {price.to === null ? taka(price.from) : `${taka(price.from)}+`}
        </T>
        {props.onShare ? (
          <IconButton
            icon="share"
            label={cw('more')}
            size={20}
            style={{ width: 36, height: 36 }}
            onPress={props.onShare}
          />
        ) : null}
      </View>
    </Pressable>
  );
}

/** D-02: filter by category, and the archived ones. */
function FilterSheet(props: {
  open: boolean;
  filter: ListFilter;
  categories: readonly CategorySummary[];
  onClose: () => void;
  onApply: (filter: ListFilter) => void;
}): React.JSX.Element {
  const [draft, setDraft] = useState(props.filter);
  const [wasOpen, setWasOpen] = useState(false);
  if (props.open !== wasOpen) {
    setWasOpen(props.open);
    if (props.open) setDraft(props.filter);
  }
  const chip = (label: string, id: string | null) => (
    <Chip
      key={id ?? 'all'}
      label={label}
      height={36}
      on={draft.categoryId === id}
      onPress={() => {
        setDraft({ ...draft, categoryId: id });
      }}
    />
  );
  return (
    <Sheet open={props.open} onClose={props.onClose} title={cw('filterTitle')} scroll>
      <View style={styles.filterChips}>
        {chip(cw('allCategories'), null)}
        {props.categories.map((category) => chip(category.name, category.id))}
        {chip(cw('noCategory'), 'uncategorized')}
      </View>
      <View style={styles.switchRow}>
        <View style={{ flex: 1 }}>
          <T size={15.5} weight={500} line={1.35}>
            {cw('showArchived')}
          </T>
          <T size={13} color={color.onSurfaceVariant}>
            {cw('showArchivedSub')}
          </T>
        </View>
        <Switch
          label={cw('showArchived')}
          on={draft.archived}
          onChange={(archived) => {
            setDraft({ ...draft, archived });
          }}
        />
      </View>
      <View style={styles.filterButtons}>
        <Btn
          label={cw('seeAll')}
          tone="outline"
          style={{ flex: 1 }}
          onPress={() => {
            props.onApply(NO_FILTER);
          }}
        />
        <Btn
          label={cw('see')}
          style={{ flex: 1.4 }}
          onPress={() => {
            props.onApply(draft);
          }}
        />
      </View>
    </Sheet>
  );
}

/** D-14: saved, with its link to copy or send, another to add, or the product to see. */
export function SavedSheet(props: {
  product: { id: string; name: string; price: string; thumb: string | null } | null;
  host: string;
  onClose: () => void;
  onAnother: () => void;
  onSee: () => void;
}): React.JSX.Element {
  const url = props.product ? productLink(props.host, props.product.id) : '';
  return (
    <Sheet open={props.product !== null} onClose={props.onClose}>
      {props.product ? (
        <>
          <View style={styles.savedHead}>
            <Thumb uri={props.product.thumb} size={56} radius={12} />
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Icon name="check" size={16} color="#14521a" />
                <T size={13} weight={700} color="#14521a">
                  {cw('saved')}
                </T>
              </View>
              <T size={17} weight={700} lines={2}>
                {`${props.product.name} · ${taka(props.product.price)}`}
              </T>
            </View>
          </View>
          <LinkLine url={url} />
          <ShareGrid url={url} title={props.product.name} />
          <View style={styles.filterButtons}>
            <Btn
              label={cw('another')}
              tone="outline"
              style={{ flex: 1 }}
              onPress={props.onAnother}
            />
            <Btn label={cw('see')} style={{ flex: 1 }} onPress={props.onSee} />
          </View>
        </>
      ) : null}
    </Sheet>
  );
}

/** A row's share (the owner, 2026-11-25): the product's link, copied or sent. */
export function ShareSheet(props: {
  product: { id: string; name: string } | null;
  host: string;
  onClose: () => void;
}): React.JSX.Element {
  const url = props.product ? productLink(props.host, props.product.id) : '';
  return (
    <Sheet open={props.product !== null} onClose={props.onClose} title={props.product?.name}>
      {props.product ? (
        <>
          <LinkLine url={url} />
          <ShareGrid url={url} title={props.product.name} />
        </>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface },
  hubChips: { gap: 8, paddingHorizontal: 16, paddingBottom: 8 },
  searchBar: {
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 4,
    paddingRight: 4,
  },
  searchBox: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    backgroundColor: color.surfaceContainer,
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  searchInput: {
    fontFamily: font.regular,
    fontSize: 15,
    color: color.onSurface,
    padding: 0,
    includeFontPadding: false,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 10,
    paddingHorizontal: 16,
    minHeight: 56,
  },
  noMatch: { textAlign: 'center', paddingTop: 44, paddingHorizontal: 32 },
  empty: { alignItems: 'center', paddingTop: 60, paddingHorizontal: 32 },
  emptyCircle: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: color.secondaryContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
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
  filterChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 6,
    paddingHorizontal: 20,
    minHeight: 56,
  },
  filterButtons: { flexDirection: 'row', gap: 10, paddingTop: 8, paddingHorizontal: 16 },
  savedHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 4,
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
});
