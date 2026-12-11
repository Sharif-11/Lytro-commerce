import { useFocusEffect, useNavigation, type NavigationProp } from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ShopHeader } from '../../catalogue/screens/products';
import { goTo } from '../../hub/go';
import { failureOf, useHub, useLoad, type RootParams } from '../../hub/hub-context';
import { routeOf } from '../../hub/links';
import { allows, taka } from '../../hub/rules';
import {
  Bar,
  Btn,
  Chip,
  Icon,
  IconButton,
  MenuRow,
  Note,
  Sheet,
  SkeletonRows,
  T,
  Thumb,
} from '../../hub/ui/kit';
import { color, font } from '../../ui/theme';
import type { StockPage, StockProduct } from '../model';
import { isTracked, kindOf, leadText, linesOf, rowOf, TONE_COLOR } from '../rules';
import { sw, withUnit } from '../words';
import { AddStockSheet, CostSheet, ProductPickSheet, SerialsSheet, WriteOffSheet } from './sheets';

type Nav = NavigationProp<RootParams>;
type Segment = 'all' | 'low' | 'out';
interface Open {
  kind: 'add' | 'cost' | 'writeOff' | 'serials';
  product: StockProduct;
  variantId: string | null;
}

/**
 * D-19…D-25: the শপ hub's স্টক -- only the products whose stock is counted, out and low first, each with what it can
 * sell; the stock's count and value for someone who may manage stock; স্টক গুনুন (the counts, G-39), the expiring
 * batches and the value as the dashboard's pages (E-21, E-22); স্টক যোগ picks the product first. A row opens its own
 * sheet: add stock, average cost, write off, the IMEIs still to give, its history.
 */
export function StockScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const manage = allows(hub.viewer, 'inventory:manage');
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const [searching, setSearching] = useState(false);
  const [segment, setSegment] = useState<Segment>('all');
  const [filtering, setFiltering] = useState(false);
  const [rows, setRows] = useState<StockProduct[]>([]);
  const [page, setPage] = useState<Pick<StockPage, 'page' | 'pages' | 'counts'> | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState<string | null>(null);
  const [row, setRow] = useState<StockProduct | null>(null);
  const [open, setOpen] = useState<Open | null>(null);
  const [picking, setPicking] = useState(false);
  const [round, setRound] = useState(0);
  const figures = useLoad(
    () => (manage ? hub.stock.figures() : Promise.resolve(null)),
    [manage, round],
  );
  const plain = search.trim() === '' && segment === 'all';
  const short = useLoad(
    () => (plain ? hub.stock.short().then((read) => read.products) : Promise.resolve([])),
    [plain, round],
  );

  const load = useCallback(
    (at: number) => {
      setLoading(true);
      hub.stock
        .page({ search, stock: segment === 'all' ? null : segment, page: at })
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
    [hub.stock, search, segment],
  );

  useFocusEffect(
    useCallback(() => {
      load(1);
    }, [load]),
  );

  useEffect(() => {
    const wait = setTimeout(() => {
      setSearch(typed);
    }, 300);
    return () => {
      clearTimeout(wait);
    };
  }, [typed]);

  const changed = (): void => {
    setOpen(null);
    setRound((n) => n + 1);
    load(1);
  };
  const web = (path: string): void => {
    goTo(navigation, routeOf(hub.slug, `/${hub.slug}${path}`));
  };
  const close = (): void => {
    setOpen(null);
  };

  return (
    <StockBody
      rows={rows.filter(isTracked)}
      lead={leadText(figures.data?.stockValue ?? null)}
      loading={loading}
      failed={failed}
      segment={segment}
      typed={typed}
      searching={searching}
      batches={rows.some((product) => kindOf(product).batch) || (page?.pages ?? 1) > 1}
      manage={manage}
      short={plain ? (short.data ?? []) : []}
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
      onOpen={setRow}
      onHub={web}
      onCounts={() => {
        navigation.navigate('StockCounts');
      }}
      onWeb={web}
      onAdd={
        manage
          ? () => {
              setPicking(true);
            }
          : null
      }
      sheets={
        <>
          <SegmentSheet
            open={filtering}
            value={segment}
            counts={page?.counts ?? null}
            onClose={() => {
              setFiltering(false);
            }}
            onPick={(next) => {
              setSegment(next);
              setFiltering(false);
            }}
          />
          <RowSheet
            product={row}
            manage={manage}
            onClose={() => {
              setRow(null);
            }}
            onAct={(kind, variantId) => {
              const product = row;
              setRow(null);
              if (product) setOpen({ kind, product, variantId });
            }}
            onHistory={(product) => {
              setRow(null);
              navigation.navigate('StockHistory', { id: product.productId });
            }}
            onProduct={(product) => {
              setRow(null);
              navigation.navigate('Product', { id: product.productId });
            }}
          />
          <ProductPickSheet
            open={picking}
            onClose={() => {
              setPicking(false);
            }}
            onPick={(product) => {
              setPicking(false);
              setOpen({ kind: 'add', product, variantId: null });
            }}
          />
          <AddStockSheet
            open={open?.kind === 'add'}
            product={open?.product ?? null}
            variantId={open?.variantId ?? null}
            onClose={close}
            onDone={changed}
          />
          <CostSheet
            open={open?.kind === 'cost'}
            product={open?.product ?? null}
            variantId={open?.variantId ?? null}
            onClose={close}
            onDone={changed}
          />
          <WriteOffSheet
            open={open?.kind === 'writeOff'}
            product={open?.product ?? null}
            variantId={open?.variantId ?? null}
            onClose={close}
            onDone={changed}
          />
          <SerialsSheet
            open={open?.kind === 'serials'}
            product={open?.product ?? null}
            variantId={open?.variantId ?? null}
            onClose={close}
            onDone={changed}
          />
        </>
      }
    />
  );
}

/** D-19 as drawn, from what the screen holds (the preview build draws it with the sketch's values). */
export function StockBody(props: {
  rows: readonly StockProduct[];
  lead: string;
  loading: boolean;
  failed: string | null;
  segment: Segment;
  typed: string;
  searching: boolean;
  /** INV-22: the shop may keep batches, so its expiring batches have a page. */
  batches: boolean;
  manage: boolean;
  short: readonly StockProduct[];
  onTyped: (text: string) => void;
  onSearch: (on: boolean) => void;
  onFilter: () => void;
  onMore: () => void;
  onRefresh: () => void;
  onOpen: (product: StockProduct) => void;
  onHub: (path: string) => void;
  onCounts: () => void;
  onWeb: (path: string) => void;
  onAdd: (() => void) | null;
  sheets?: React.ReactNode;
}): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const search = useRef<React.ComponentRef<typeof TextInput>>(null);
  const empty =
    props.searching && props.typed !== ''
      ? sw('noMatch')
      : props.segment === 'low'
        ? sw('noneLow')
        : props.segment === 'out'
          ? sw('noneOut')
          : sw('noneTracked');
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
            placeholder={sw('searchPh')}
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
      on="stock"
      onSearch={() => {
        props.onSearch(true);
      }}
      onFilter={props.onFilter}
      onHub={props.onHub}
    />
  );
  const header = (
    <View>
      <T size={13} color={color.onSurfaceVariant} style={styles.lead}>
        {props.lead}
        {props.segment !== 'all' ? (
          <T size={13} weight={600} color={color.primary}>
            {` · ${sw(props.segment === 'low' ? 'segLow' : 'segOut')}`}
          </T>
        ) : null}
      </T>
      {props.short.length > 0 ? (
        <Note kind="err" icon="warn">
          {sw('shortBanner', { n: props.short.length })}
        </Note>
      ) : null}
      {props.failed ? (
        <Note kind="err" icon="warn">
          {props.failed}
        </Note>
      ) : null}
    </View>
  );
  const footer = (
    <View>
      {props.manage && !props.searching ? (
        <View style={styles.buttons}>
          <Btn small tone="outline" label={sw('checkStock')} onPress={props.onCounts} />
          {props.batches ? (
            <Btn
              small
              tone="outline"
              label={sw('expiring')}
              onPress={() => {
                props.onWeb('/stock/expiring');
              }}
            />
          ) : null}
          <Btn
            small
            tone="outline"
            label={sw('valueLoss')}
            onPress={() => {
              props.onWeb('/stock/value');
            }}
          />
        </View>
      ) : null}
      <View style={{ height: 96 }} />
    </View>
  );
  return (
    <View style={styles.screen}>
      {top}
      <FlatList
        data={props.rows}
        keyExtractor={(product) => product.productId}
        ListHeaderComponent={header}
        ListFooterComponent={footer}
        onEndReachedThreshold={0.4}
        onEndReached={props.onMore}
        refreshing={false}
        onRefresh={props.onRefresh}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          props.loading ? (
            <SkeletonRows />
          ) : props.failed ? undefined : (
            <T size={14.5} color={color.onSurfaceVariant} style={styles.empty}>
              {empty}
            </T>
          )
        }
        renderItem={({ item }) => (
          <StockRowView
            product={item}
            onOpen={() => {
              props.onOpen(item);
            }}
          />
        )}
      />
      {props.onAdd && !props.searching ? (
        <Pressable accessibilityRole="button" style={styles.fab} onPress={props.onAdd}>
          <Icon name="box" color={color.onAccent} />
          <T size={15} weight={600} color={color.onAccent} clip>
            {sw('addStock')}
          </T>
        </Pressable>
      ) : null}
      {props.sheets}
    </View>
  );
}

/** D-19's row (the sketch's `r()`): photo, name, the variant wanting seeing to or how many, and the figure. */
function StockRowView(props: { product: StockProduct; onOpen: () => void }): React.JSX.Element {
  const row = rowOf(props.product);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={props.onOpen}
      android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
      style={styles.row}
    >
      <Thumb uri={props.product.image?.urls.thumbnail} size={52} radius={12} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={15.5} weight={500} line={1.35} lines={2}>
          {props.product.name}
        </T>
        {row.sub !== '' ? (
          <T size={13} color={color.onSurfaceVariant} line={1.4} lines={1}>
            {row.sub}
          </T>
        ) : null}
      </View>
      <T size={14} weight={700} color={TONE_COLOR[row.tone]}>
        {String(row.figure)}
      </T>
    </Pressable>
  );
}

/** INV-08's segments: every product, or the active ones low or out. */
function SegmentSheet(props: {
  open: boolean;
  value: Segment;
  counts: StockPage['counts'] | null;
  onClose: () => void;
  onPick: (segment: Segment) => void;
}): React.JSX.Element {
  const label = (segment: Segment): string => {
    const word = sw(segment === 'all' ? 'segAll' : segment === 'low' ? 'segLow' : 'segOut');
    const n = segment === 'all' ? null : props.counts?.[segment];
    return n == null ? word : `${word} (${String(n)})`;
  };
  return (
    <Sheet open={props.open} onClose={props.onClose} title={sw('filterTitle')}>
      <View style={styles.segments}>
        {(['all', 'low', 'out'] as const).map((segment) => (
          <Chip
            key={segment}
            label={label(segment)}
            height={36}
            on={props.value === segment}
            onPress={() => {
              props.onPick(segment);
            }}
          />
        ))}
      </View>
    </Sheet>
  );
}

/**
 * A stock row's own sheet (the web's RowSheet): each variant's on hand and what it can sell, what waits to ship, its
 * average cost; স্টক যোগ, গড় খরচ, লস হিসেবে বাদ দিন and the IMEIs still to give for someone who may manage stock; the
 * history and the product for anyone.
 */
function RowSheet(props: {
  product: StockProduct | null;
  manage: boolean;
  onClose: () => void;
  onAct: (kind: Open['kind'], variantId: string | null) => void;
  onHistory: (product: StockProduct) => void;
  onProduct: (product: StockProduct) => void;
}): React.JSX.Element {
  const product = props.product;
  const lines = product ? linesOf(product) : [];
  const held = lines.reduce((sum, line) => sum + line.onHand, 0);
  const missing = lines.find((line) => line.missing > 0) ?? null;
  return (
    <Sheet open={product !== null} onClose={props.onClose} scroll>
      {product ? (
        <>
          <View style={styles.sheetHead}>
            <Thumb uri={product.image?.urls.thumbnail} size={44} radius={12} />
            <T size={16} weight={700} lines={2} style={{ flex: 1 }}>
              {product.name}
            </T>
          </View>
          {lines.map((line) => (
            <View key={line.variantId} style={styles.lineRow}>
              <View style={{ flex: 1 }}>
                <T size={14.5} weight={500}>
                  {line.name || product.name}
                </T>
                <T size={12.5} color={color.onSurfaceVariant}>
                  {[
                    sw('onHandCanSell', {
                      onHand: withUnit(line.onHand, product.stockUnit),
                      canSell: withUnit(line.canSell, product.stockUnit),
                    }),
                    line.waiting > 0 ? sw('waitingN', { n: line.waiting }) : null,
                    props.manage && line.avgCost !== null
                      ? sw('avgCostOf', { amount: taka(line.avgCost) })
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </T>
              </View>
              <T size={14} weight={700} color={TONE_COLOR[line.state]}>
                {String(line.canSell)}
              </T>
            </View>
          ))}
          <View style={{ height: 8 }} />
          {props.manage ? (
            <>
              <MenuRow
                icon="add"
                label={sw('addStock')}
                onPress={() => {
                  props.onAct('add', null);
                }}
              />
              <MenuRow
                icon="payments"
                label={sw('costTitle')}
                onPress={() => {
                  props.onAct('cost', null);
                }}
              />
              {held > 0 ? (
                <MenuRow
                  icon="delete"
                  label={sw('writeOffTitle')}
                  red
                  onPress={() => {
                    props.onAct('writeOff', null);
                  }}
                />
              ) : null}
              {missing ? (
                <MenuRow
                  icon="qr-code"
                  label={sw('addMissing')}
                  sub={sw('serialsHeld', { held: missing.onHand, missing: missing.missing })}
                  onPress={() => {
                    props.onAct('serials', missing.variantId);
                  }}
                />
              ) : null}
            </>
          ) : null}
          <MenuRow
            icon="history"
            label={sw('history')}
            onPress={() => {
              props.onHistory(product);
            }}
          />
          <MenuRow
            icon="open-in-new"
            label={sw('seeProduct')}
            onPress={() => {
              props.onProduct(product);
            }}
          />
        </>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface },
  lead: { paddingHorizontal: 20, paddingBottom: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 10,
    paddingHorizontal: 16,
    minHeight: 56,
  },
  buttons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  empty: { textAlign: 'center', paddingTop: 44, paddingHorizontal: 32 },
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
  segments: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  sheetHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  lineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 6,
    paddingHorizontal: 20,
  },
});
