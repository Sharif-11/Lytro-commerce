import {
  useFocusEffect,
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { useCallback, useState } from 'react';
import { Dimensions, Image, Linking, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SITE_URL } from '../../config';
import { failureOf, useHub, useLoad, type RootParams } from '../../hub/hub-context';
import { allows, taka } from '../../hub/rules';
import {
  AppBar,
  Bar,
  Btn,
  IconButton,
  MenuRow,
  Note,
  Sheet,
  SkeletonRows,
  StatusChip,
  T,
  Thumb,
} from '../../hub/ui/kit';
import { color } from '../../ui/theme';
import type { ProductDetail, ProductStock, SalesRead } from '../model';
import {
  lastThirtyDays,
  productLink,
  shopHost,
  stockCells,
  stockTotals,
  type StockCell,
} from '../rules';
import { Dialog, DialogButton, FootBar, Section } from '../ui';
import { stockProductOf } from '../../stock/rules';
import { AddStockSheet } from '../../stock/screens/sheets';
import { withUnit } from '../../stock/words';
import { cw } from '../words';
import { limitGoOf, useLimitAsk } from '../../over-quota/limit-ask';
import { ShareSheet } from './products';

type Nav = NavigationProp<RootParams>;

/** The grid shows this many cells, then "সব দেখুন (n)". */
const SHOWN_CELLS = 6;

type Asking = 'archive' | 'cantDelete' | 'delete' | null;

/**
 * D-04, D-05, D-15, D-16: a product's page -- its photos, price and what it can sell, the stock by design and size (red
 * out, yellow low), the last 30 days -- with Edit at the foot and its ⋮: see it in the shop, copy, stock history,
 * archive, delete (refused when it has orders, archive offered instead).
 */
export function ProductScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteProp<RootParams, 'Product'>>();
  const id = route.params.id;
  const readStock = allows(hub.viewer, 'inventory:read');
  const readOrders = allows(hub.viewer, 'orders:read');
  const manage = allows(hub.viewer, 'products:manage');
  const product = useLoad(() => hub.catalogue.product(id), [id]);
  const stock = useLoad(
    () => (readStock ? hub.catalogue.stock(id) : Promise.resolve(null)),
    [id, readStock],
  );
  const sales = useLoad(() => {
    if (!readOrders) return Promise.resolve(null);
    const days = lastThirtyDays(new Date());
    return hub.catalogue.sales(id, days.from, days.to);
  }, [id, readOrders]);
  const [menu, setMenu] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [asking, setAsking] = useState<Asking>(null);
  const [orders, setOrders] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  // OQ-P3: a duplicate is adding; past the plan it reaches the same sheet.
  const limits = useLimitAsk(limitGoOf(navigation));

  useFocusEffect(
    useCallback(() => {
      product.reload();
      stock.reload();
    }, []),
  );

  const host = shopHost(hub.slug, hub.me?.tenant?.ownDomain ?? null, SITE_URL);
  const data = product.data;
  if (!data) {
    return (
      <View style={styles.screen}>
        <AppBar
          title=""
          onBack={() => {
            navigation.goBack();
          }}
        />
        {product.error ? (
          <Note kind="err" icon="warn">
            {failureOf(product.error).code === 'not_found'
              ? cw('notFound')
              : failureOf(product.error).text}
          </Note>
        ) : (
          <SkeletonRows rows={3} />
        )}
      </View>
    );
  }

  const remove = (hard: boolean): void => {
    setBusy(true);
    hub.catalogue
      .remove(data.id, hard)
      .then(() => {
        setAsking(null);
        hub.toast(cw(hard ? 'deleted' : 'archived', { name: data.name }));
        hub.reloadHome();
        navigation.goBack();
      })
      .catch((error: unknown) => {
        setAsking(null);
        hub.toast(failureOf(error).text);
      })
      .finally(() => {
        setBusy(false);
      });
  };

  return (
    <View style={styles.screen}>
      <ProductBody
        product={data}
        stock={stock.data ?? null}
        sales={sales.data ?? null}
        manage={manage}
        onBack={() => {
          navigation.goBack();
        }}
        onShare={() => {
          if (data.active) setSharing(true);
          else hub.toast(cw('inactiveShare'));
        }}
        onMore={() => {
          setMenu(true);
        }}
        onSales={() => {
          navigation.navigate('ProductSales', { id: data.id, name: data.name });
        }}
        onAddStock={
          allows(hub.viewer, 'inventory:manage')
            ? () => {
                // C2 (D-20…D-22): the stock page's own sheet; a product not counted yet starts its count.
                setAdding(true);
              }
            : null
        }
        onEdit={() => {
          if (data.kind === 'combo') navigation.navigate('Combo', { id: data.id });
          else navigation.navigate('ProductForm', { id: data.id, at: Date.now() });
        }}
      />
      <Sheet
        open={menu}
        onClose={() => {
          setMenu(false);
        }}
      >
        <View style={styles.menuHead}>
          <Thumb uri={data.images[0]?.urls.thumbnail} size={44} radius={12} />
          <View style={{ flex: 1 }}>
            <T size={16} weight={700} lines={1}>
              {data.name}
            </T>
            <T size={13} color={color.onSurfaceVariant}>
              {`${taka(data.basePrice)} · ${cw('designsN', { n: Math.max(1, data.designs.length) })}`}
            </T>
          </View>
        </View>
        <View style={styles.divider} />
        {data.archived ? null : (
          <MenuRow
            icon="open-in-new"
            label={cw('seeInShop')}
            onPress={() => {
              setMenu(false);
              void Linking.openURL(productLink(host, data.id));
            }}
          />
        )}
        {manage ? (
          <MenuRow
            icon="copy"
            label={cw('copy')}
            sub={cw('copyNote')}
            onPress={() => {
              setMenu(false);
              limits
                .run((yes) => hub.catalogue.duplicate(data.id, yes), { owner: 'product' })
                .then((made) => {
                  if (made === null) return;
                  hub.toast(cw('copied'));
                  navigation.navigate('ProductForm', { id: made.id, at: Date.now() });
                })
                .catch(() => {
                  hub.toast(cw('copyFailed'));
                });
            }}
          />
        ) : null}
        {readStock && data.stockTracking === 'tracked' && data.kind !== 'combo' ? (
          <MenuRow
            icon="clock"
            label={cw('history')}
            sub={cw('historyNote')}
            onPress={() => {
              setMenu(false);
              navigation.navigate('StockHistory', { id: data.id });
            }}
          />
        ) : null}
        {manage && data.archived ? (
          <MenuRow
            icon="unarchive"
            label={cw('restore')}
            onPress={() => {
              setMenu(false);
              hub.catalogue
                .restore(data.id)
                .then(() => {
                  hub.toast(cw('restored', { name: data.name }));
                  product.reload();
                })
                .catch((error: unknown) => {
                  hub.toast(failureOf(error).text);
                });
            }}
          />
        ) : null}
        {manage && !data.archived ? (
          <MenuRow
            icon="box"
            label={cw('archive')}
            sub={cw('archiveNote')}
            onPress={() => {
              setMenu(false);
              setAsking('archive');
            }}
          />
        ) : null}
        {manage ? (
          <>
            <View style={styles.divider} />
            <MenuRow
              icon="delete-outline"
              label={cw('remove')}
              sub={cw('removeNote')}
              red
              onPress={() => {
                setMenu(false);
                if (data.hasOrders) {
                  setOrders(null);
                  setAsking('cantDelete');
                  void hub.catalogue.orderCount(data.id).then(setOrders, () => undefined);
                } else setAsking('delete');
              }}
            />
          </>
        ) : null}
      </Sheet>
      <Dialog
        open={asking === 'archive'}
        title={cw('archiveTitle', { name: data.name })}
        body={cw('archiveBody')}
        onClose={() => {
          setAsking(null);
        }}
      >
        <DialogButton
          label={cw('archiveDo')}
          tone="filled"
          busy={busy}
          onPress={() => {
            remove(false);
          }}
        />
        <DialogButton
          label={cw('keep')}
          tone="text"
          onPress={() => {
            setAsking(null);
          }}
        />
      </Dialog>
      <Dialog
        open={asking === 'cantDelete'}
        title={cw('cantDelete')}
        body={
          orders !== null && orders > 0 ? cw('cantDeleteBody', { n: orders }) : cw('cantDeleteSome')
        }
        onClose={() => {
          setAsking(null);
        }}
      >
        {data.archived ? null : (
          <DialogButton
            label={cw('archiveInstead')}
            tone="filled"
            busy={busy}
            onPress={() => {
              remove(false);
            }}
          />
        )}
        <DialogButton
          label={cw('ok')}
          tone="text"
          onPress={() => {
            setAsking(null);
          }}
        />
      </Dialog>
      <Dialog
        open={asking === 'delete'}
        title={cw('deleteTitle', { name: data.name })}
        body={cw('deleteBody')}
        onClose={() => {
          setAsking(null);
        }}
      >
        <DialogButton
          label={cw('deleteDo')}
          tone="danger"
          busy={busy}
          onPress={() => {
            remove(true);
          }}
        />
        <DialogButton
          label={cw('cancel')}
          tone="text"
          onPress={() => {
            setAsking(null);
          }}
        />
      </Dialog>
      <ShareSheet
        product={sharing ? data : null}
        host={host}
        onClose={() => {
          setSharing(false);
        }}
      />
      <AddStockSheet
        open={adding}
        product={adding ? stockProductOf(data, stock.data ?? null) : null}
        variantId={null}
        onClose={() => {
          setAdding(false);
        }}
        onDone={() => {
          setAdding(false);
          product.reload();
          stock.reload();
        }}
      />
      {limits.element}
    </View>
  );
}

/** D-04 as drawn, from what the page holds (the preview build draws it with the sketch's values). */
export function ProductBody(props: {
  product: ProductDetail;
  stock: ProductStock | null;
  sales: SalesRead | null;
  manage: boolean;
  /** Photos drawn as the sketch's grey tiles (the preview build). */
  photoCount?: number;
  onBack: () => void;
  onShare: () => void;
  onMore: () => void;
  onSales: () => void;
  onAddStock: (() => void) | null;
  onEdit: () => void;
}): React.JSX.Element {
  const { product, stock } = props;
  const insets = useSafeAreaInsets();
  const width = Dimensions.get('window').width;
  const [photo, setPhoto] = useState(0);
  const [everyOpen, setEveryOpen] = useState(false);
  const tracked = product.stockTracking === 'tracked' && product.kind !== 'combo';
  const cells = tracked && stock ? stockCells(product, stock) : [];
  const totals = tracked && stock ? stockTotals(stock) : null;
  const photos = product.images;
  const photoCount = props.photoCount ?? photos.length;
  const heroHeight = 268 + insets.top;
  const sold = props.sales?.totals.units[0];
  const unitsSold = sold ? String(Number(sold.quantity)) : '0';
  const chip =
    product.kind === 'combo' ? (
      <StatusChip tone="x" label={cw('comboTag')} />
    ) : !tracked ? (
      <StatusChip tone="x" label={cw('untracked')} />
    ) : totals ? (
      totals.canSell <= 0 ? (
        <StatusChip tone="short" label={cw('outStock')} />
      ) : (
        <StatusChip
          tone={product.stockState === 'low' ? 'p' : 'd'}
          label={cw('canSell', { n: withUnit(totals.canSell, product.stockUnit) })}
        />
      )
    ) : null;
  return (
    <View style={{ flex: 1 }}>
      <Bar light />
      <ScrollView contentContainerStyle={{ paddingBottom: 90 + insets.bottom }}>
        <View style={{ height: heroHeight, backgroundColor: color.surfaceContainer }}>
          {photos.length > 0 ? (
            <ScrollView
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={(event) => {
                setPhoto(Math.round(event.nativeEvent.contentOffset.x / width));
              }}
            >
              {photos.map((image) => (
                <Image
                  key={image.id}
                  source={{ uri: image.urls.main }}
                  style={{ width, height: heroHeight }}
                  resizeMode="cover"
                />
              ))}
            </ScrollView>
          ) : null}
          <View style={[styles.heroButtons, { top: insets.top + 2 }]}>
            <IconButton
              icon="back"
              label="back"
              tint="#fff"
              style={styles.heroButton}
              onPress={props.onBack}
            />
            <View style={{ flex: 1 }} />
            <IconButton
              icon="share"
              label={cw('more')}
              tint="#fff"
              style={styles.heroButton}
              onPress={props.onShare}
            />
            <IconButton
              icon="more"
              label={cw('more')}
              tint="#fff"
              style={[styles.heroButton, { marginLeft: 6 }]}
              onPress={props.onMore}
            />
          </View>
          {photoCount > 1 ? (
            <View style={styles.counter}>
              <T size={12} color="#fff" line={1.3} style={{ fontFamily: 'sans-serif' }}>
                {`${String(photo + 1)} / ${String(photoCount)}`}
              </T>
            </View>
          ) : null}
        </View>
        <View style={styles.head}>
          <T size={20} weight={700}>
            {product.name}
          </T>
          <View style={styles.priceRow}>
            <T size={22} weight={700}>
              {taka(product.basePrice)}
            </T>
            {chip}
            {product.archived ? <StatusChip tone="x" label={cw('archivedTag')} /> : null}
            {!product.active && !product.archived ? (
              <StatusChip tone="x" label={cw('inactive')} />
            ) : null}
          </View>
          {totals ? (
            <T size={12.5} color={color.onSurfaceVariant} style={{ marginTop: 2 }}>
              {cw('waitingOnHand', { w: totals.waiting, h: totals.onHand })}
            </T>
          ) : null}
        </View>
        {cells.length > 1 ? (
          <>
            <Section
              title={cw('stockBy')}
              action={
                cells.length >= SHOWN_CELLS
                  ? {
                      label: cw('seeAllN', { n: cells.length }),
                      onPress: () => {
                        setEveryOpen(true);
                      },
                    }
                  : null
              }
            />
            <View style={styles.grid}>
              {cells.slice(0, SHOWN_CELLS).map((cell) => (
                <Cell key={cell.variantId} cell={cell} />
              ))}
            </View>
            <T
              size={12}
              color={color.onSurfaceVariant}
              style={{ paddingTop: 6, paddingHorizontal: 20 }}
            >
              {cw('redYellow')}
            </T>
          </>
        ) : null}
        {props.sales ? (
          <>
            <Section
              title={cw('last30')}
              action={{ label: cw('seeSales'), onPress: props.onSales }}
            />
            <View style={styles.tiles}>
              {[
                [sold && sold.unit !== 'piece' ? cw('amountSold') : cw('unitsSold'), unitsSold],
                [cw('amountSold'), taka(props.sales.totals.revenue)],
                [cw('ordersWord'), String(props.sales.totals.orders)],
              ].map(([label, value]) => (
                <View key={label} style={styles.tile}>
                  <T size={12} color={color.onSurfaceVariant}>
                    {label}
                  </T>
                  <T weight={700} size={14}>
                    {value}
                  </T>
                </View>
              ))}
            </View>
          </>
        ) : null}
      </ScrollView>
      <Sheet
        open={everyOpen}
        onClose={() => {
          setEveryOpen(false);
        }}
        title={cw('stockBy')}
        scroll
      >
        {cells.map((cell) => (
          <View key={cell.variantId} style={styles.everyRow}>
            <View style={[styles.everyDot, { backgroundColor: CELL_BG[cell.tone] }]} />
            <T size={15} weight={500} style={{ flex: 1 }}>
              {cell.label}
            </T>
            <View style={{ alignItems: 'flex-end' }}>
              <T size={14} weight={600}>
                {cw('canSell', { n: withUnit(cell.available, product.stockUnit) })}
              </T>
              <T size={12.5} color={color.onSurfaceVariant}>
                {cw('waitingOnHand', { w: cell.waiting, h: cell.onHand })}
              </T>
            </View>
          </View>
        ))}
      </Sheet>
      {props.manage && !product.archived ? (
        <FootBar>
          {props.onAddStock && product.kind !== 'combo' ? (
            <Btn
              label={cw('addStock')}
              icon="box"
              tone="outline"
              style={{ flex: 1 }}
              onPress={props.onAddStock}
            />
          ) : null}
          <Btn label={cw('edit')} icon="edit" style={{ flex: 1.3 }} onPress={props.onEdit} />
        </FootBar>
      ) : null}
    </View>
  );
}

const CELL_BG: Record<StockCell['tone'], string> = {
  ok: '#eef8f1',
  low: '#fff3d6',
  out: '#ffdad6',
};

function Cell(props: { cell: StockCell }): React.JSX.Element {
  return (
    <View style={[styles.cell, { backgroundColor: CELL_BG[props.cell.tone] }]}>
      <T size={12.5} weight={600} lines={1} style={{ textAlign: 'center' }}>
        {props.cell.label}
      </T>
      <T size={12.5} style={{ textAlign: 'center' }}>
        {String(props.cell.available)}
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface },
  heroButtons: { position: 'absolute', left: 4, right: 4, flexDirection: 'row' },
  heroButton: { backgroundColor: 'rgba(0,0,0,0.3)' },
  counter: {
    position: 'absolute',
    bottom: 10,
    right: 12,
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 10,
    paddingVertical: 2,
    paddingHorizontal: 9,
  },
  head: { paddingTop: 12, paddingHorizontal: 16, paddingBottom: 4 },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4, flexWrap: 'wrap' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 16 },
  cell: {
    width: (Dimensions.get('window').width - 32 - 12) / 3,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 10,
  },
  tiles: { flexDirection: 'row', gap: 8, paddingHorizontal: 16 },
  tile: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: color.surfaceLow,
  },
  menuHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 6,
    paddingHorizontal: 20,
    paddingBottom: 10,
  },
  divider: { height: 1, backgroundColor: color.outlineVariant, opacity: 0.7, marginHorizontal: 16 },
  everyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  everyDot: { width: 14, height: 14, borderRadius: 7 },
});
