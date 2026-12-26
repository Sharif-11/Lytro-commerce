import { canBuy } from '../../config';
import {
  useFocusEffect,
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  FlatList,
  PanResponder,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { UPDATE_CARD_ROOM, useUpdateReady } from '../../lib/app-update';
import { useNet } from '../../lib/net';
import { NetBar } from '../../ui/net-bar';
import { UpdateReady } from '../ui/update-ready';
import { color, font } from '../../ui/theme';
import {
  COURIER_FILTERS,
  LIST_TABS,
  listQuery,
  NO_FILTER,
  PAYMENT_FILTERS,
  type ListFilter,
  type ListTab,
} from '../hub-api';
import {
  failureOf,
  useHub,
  useLoad,
  type Failure,
  type RootParams,
  type TabParams,
} from '../hub-context';
import { callFrom } from '../go';
import { DatesSheet } from '../ui/dates-sheet';
import { LoadFailed } from '../ui/failure';
import type { IncompleteOrder, OrderSource, OrderSummary } from '../model';
import { ago, allows, count, itemsLine, taka, toneOf } from '../rules';
import {
  Btn,
  Chip,
  Icon,
  IconButton,
  Sheet,
  SkeletonRows,
  StatusChip,
  T,
  TealHeader,
  Thumb,
} from '../ui/kit';
import { hw, hwOf } from '../words';
import { bannersOf } from '../../account/rules';
import { BannerStack } from '../../account/views';
import { bw } from '../../billing/words';
import { allOrNone, toggled } from '../../print/select';
import { SelectBar, SelectFoot, SelectRow } from '../../print/screens/orders-select';
import { pw } from '../../print/words';
import { tabBarStyle } from '../ui/tab-bar';
import { shopLink } from './help-sheet';
import { OverQuotaApi } from '../../over-quota/over-quota-api';
import { listTopOf, quotaLocked } from '../../over-quota/rules';
import { ListTop, LockedChip } from '../../over-quota/ui';
import { useUnlock } from '../../over-quota/unlock';
import { ow } from '../../over-quota/words';

type Nav = NavigationProp<RootParams> & NavigationProp<TabParams>;
export type Tab = ListTab | 'incomplete';

const COUNTED: readonly ListTab[] = ['pending', 'confirmed', 'shipped'];
const PAGE = 20;

/** C-12…C-14, G-23, G-24: the orders, a tab at a time, swipe to confirm or call, the filter and the incomplete ones. */
export function OrdersScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteProp<TabParams, 'orders'>>();
  const [tab, setTab] = useState<Tab>('pending');
  const [filter, setFilter] = useState<ListFilter>(NO_FILTER);
  const [typed, setTyped] = useState('');
  const [filtering, setFiltering] = useState(false);
  // C-68: the dates sheet, opened from the filter with what it had chosen.
  const [dating, setDating] = useState<ListFilter | null>(null);
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [pages, setPages] = useState({ page: 0, pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState<Failure | null>(null);
  const search = useRef<React.ComponentRef<typeof TextInput>>(null);
  const insets = useSafeAreaInsets();
  const manage = allows(hub.viewer, 'orders:manage');
  // C-53: the orders picked to print their labels (press and hold a row), in the order picked; null while not picking.
  const [picked, setPicked] = useState<string[] | null>(null);
  const picking = picked !== null;
  // While picking, the foot bar stands where the tabs were, and Android's back lets go of the picks.
  useEffect(() => {
    navigation.setOptions({
      tabBarStyle: picking ? { display: 'none' } : tabBarStyle(insets.bottom),
    });
    if (!picking) return undefined;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      setPicked(null);
      return true;
    });
    return () => {
      back.remove();
    };
  }, [picking, navigation, insets.bottom]);
  const counts = useLoad(
    () =>
      Promise.all(
        COUNTED.map((each) =>
          hub.api.orders(listQuery(each, NO_FILTER, 1, new Date(), 1)).then((page) => page.total),
        ),
      ),
    [hub.home],
  );
  const incomplete = useLoad(() => hub.api.incomplete(), [hub.home]);
  // OQ-01, OQ-08 (OQ-13): how many orders are locked past the plan's quota, for the line over the list.
  const overQuota = useMemo(() => new OverQuotaApi(hub.client), [hub.client]);
  const quota = useLoad(() => overQuota.summary().catch(() => null), [hub.home, hub.liveAt]);

  // A job on Home, the search shortcut or a tapped notification picks the tab.
  const asked = route.params;
  useEffect(() => {
    if (asked?.tab) setTab(asked.tab);
    if (asked?.search) setTimeout(() => search.current?.focus(), 300);
  }, [asked?.tab, asked?.search, asked?.at]);

  const load = useCallback(
    (page: number) => {
      if (tab === 'incomplete') return;
      setLoading(true);
      hub.api
        .orders(listQuery(tab, filter, page, new Date(), PAGE))
        .then((found) => {
          setOrders((before) => (page === 1 ? found.orders : [...before, ...found.orders]));
          setPages({ page: found.page, pages: found.pages, total: found.total });
          setFailed(null);
        })
        .catch((error: unknown) => {
          setFailed(failureOf(error));
        })
        .finally(() => {
          setLoading(false);
        });
    },
    [hub.api, tab, filter],
  );

  // Another tab or filter starts from its first page; each visit (and each change while here) reads it again.
  useEffect(() => {
    setOrders([]);
  }, [tab, filter]);

  useFocusEffect(
    useCallback(() => {
      load(1);
      counts.reload();
      quota.reload();
    }, [load]),
  );
  // OQ-12: every locked order unlocked at once, from the line over the list.
  const unlocking = useUnlock({
    onDone: () => {
      load(1);
      counts.reload();
      quota.reload();
    },
  });
  const top = quota.data && tab !== 'incomplete' ? listTopOf(quota.data) : null;

  // C-92: a newer Lytro downloaded, its card just above the tab bar (the FAB stands over it).
  const update = useUpdateReady();
  // C-95: back online, the list reads again (the hub's figures and counts follow Home's).
  const { round } = useNet();
  useEffect(() => {
    if (round > 0) load(1);
  }, [round]);
  // The live orders (2026-12-13): an order placed or changed reads the list again -- while on its first page, so a
  // seller deep in the list keeps their place.
  useEffect(() => {
    if (hub.liveAt > 0 && pages.page <= 1) load(1);
  }, [hub.liveAt]);

  // The search waits for a pause in typing.
  useEffect(() => {
    const wait = setTimeout(() => {
      setFilter((before) => (before.q === typed ? before : { ...before, q: typed }));
    }, 350);
    return () => {
      clearTimeout(wait);
    };
  }, [typed]);

  const confirm = (order: OrderSummary): void => {
    void hub.api
      .logCall(order.id, { outcome: 'confirmed' })
      .then(() => {
        hub.toast(hw('confirmedToast', { n: order.orderNumber }));
        hub.reloadHome();
        load(1);
      })
      .catch((error: unknown) => {
        hub.toast(failureOf(error).text);
      });
  };
  const call = (order: OrderSummary): void => {
    callFrom(navigation, order);
  };

  const tabs: Tab[] = [
    'pending',
    ...(incomplete.data ? (['incomplete'] as const) : []),
    ...LIST_TABS.filter((each) => each !== 'pending'),
  ];
  const countOf = (each: Tab): number | null => {
    if (each === 'incomplete') return incomplete.data?.length ?? null;
    const at = COUNTED.indexOf(each);
    return at >= 0 ? (counts.data?.[at] ?? null) : null;
  };
  const filtered =
    filter.span !== null ||
    filter.source !== null ||
    filter.courier !== null ||
    filter.payment !== null ||
    filter.from !== null ||
    filter.short ||
    filter.locked;
  const nothingAtAll =
    !loading &&
    orders.length === 0 &&
    failed === null &&
    filter.q === '' &&
    !filtered &&
    tab === 'pending' &&
    (counts.data?.every((n) => n === 0) ?? false);

  return (
    <View style={styles.screen}>
      {picked !== null ? (
        <SelectBar
          count={picked.length}
          onClose={() => {
            setPicked(null);
          }}
          onAll={() => {
            setPicked(allOrNone(picked, orders));
          }}
        />
      ) : (
        <TealHeader height={172}>
          <View style={styles.titleRow}>
            <T size={22} weight={700} color="#fff" style={{ flex: 1, paddingLeft: 12 }}>
              {hw('orders')}
            </T>
            <IconButton
              icon="chat"
              label={hw('chatT')}
              tint="#fff"
              onPress={() => {
                navigation.navigate('Chat');
              }}
            />
            {/* C-53 (the owner, 2026-12-10): as the web's printer button, a tap starts picking orders to print;
                press and hold on a row still does too. */}
            {manage ? (
              <IconButton
                icon="print"
                label={pw('select')}
                tint="#fff"
                onPress={() => {
                  setPicked([]);
                }}
              />
            ) : null}
            <IconButton
              icon="tune"
              label={hw('filter')}
              tint="#fff"
              dot={filtered}
              onPress={() => {
                setFiltering(true);
              }}
            />
          </View>
          <View style={styles.searchBox}>
            <Icon name="search" size={20} color={color.onSurfaceVariant} />
            <TextInput
              ref={search}
              value={typed}
              onChangeText={setTyped}
              placeholder={hw('searchPh')}
              placeholderTextColor={color.onSurfaceVariant}
              returnKeyType="search"
              style={styles.searchInput}
            />
            {typed !== '' ? (
              <IconButton
                icon="close"
                label={hw('clear')}
                size={20}
                style={{ width: 36, height: 36 }}
                onPress={() => {
                  setTyped('');
                }}
              />
            ) : null}
          </View>
        </TealHeader>
      )}
      <View style={[styles.body, { marginTop: picking ? 0 : 140 + insets.top }]}>
        {/* C-94, C-95: no internet, and back again, under the header. */}
        <NetBar />
        {/* C-88, C-89: Lytro's and the shop's bands above the tabs; a read-only shop's orders change nothing. */}
        <BannerStack
          banners={bannersOf(
            {
              summary: hub.notices,
              state: hub.me?.tenant?.state ?? null,
              periodEnd: hub.me?.tenant?.periodEnd ?? null,
              emailBounced: hub.me?.emailBounced === true,
              isOwner: hub.viewer.isOwner,
              plans: allows(hub.viewer, 'payments:read'),
              lifecycle: true,
              play: !canBuy(),
            },
            new Date(),
          )}
          onAction={(to) => {
            if (to === '/plan') navigation.navigate('Plans');
            else navigation.navigate('Web', { path: `/${hub.slug}${to}` });
          }}
        />
        <OrderTabs tabs={tabs} tab={tab} countOf={countOf} onTab={setTab} />
        {tab === 'incomplete' ? (
          <IncompleteList
            items={incomplete.data ?? []}
            loading={incomplete.loading}
            onOpen={(item) => {
              navigation.navigate('Incomplete', { id: item.id });
            }}
          />
        ) : nothingAtAll ? (
          <OrdersEmpty
            onShare={() => {
              void Share.share({ message: `https://${shopLink(hub.slug)}` });
            }}
            onWrite={() => {
              navigation.navigate('NewOrder', { at: Date.now() });
            }}
          />
        ) : (
          <FlatList
            data={orders}
            keyExtractor={(order) => order.id}
            onEndReachedThreshold={0.4}
            onEndReached={() => {
              if (!loading && pages.page < pages.pages) load(pages.page + 1);
            }}
            refreshing={false}
            onRefresh={() => {
              load(1);
              counts.reload();
            }}
            ListHeaderComponent={
              failed ? (
                <View style={{ marginTop: 6 }}>
                  <LoadFailed
                    title={hw('ordersDidntLoad')}
                    failure={failed}
                    onRetry={() => {
                      load(1);
                    }}
                  />
                </View>
              ) : top && !picking ? (
                <View style={{ paddingTop: 12 }}>
                  <ListTop
                    {...top}
                    onPress={() => {
                      if (!quota.data) return;
                      if (quota.data.orders.trial) navigation.navigate('Plans');
                      else unlocking.askAll(quota.data);
                    }}
                  />
                </View>
              ) : undefined
            }
            ListEmptyComponent={
              loading ? (
                <SkeletonRows />
              ) : failed ? undefined : (
                <T size={14.5} color={color.onSurfaceVariant} style={styles.emptyTab}>
                  {hw('emptyTab')}
                </T>
              )
            }
            ListFooterComponent={
              orders.length > 0 && tab === 'pending' && manage && !picking ? (
                <View style={styles.hint}>
                  <Icon name="info" size={20} />
                  <T size={13} color={color.onSurfaceVariant}>
                    {hw('swipeHint')}
                  </T>
                </View>
              ) : (
                <View style={{ height: 88 }} />
              )
            }
            renderItem={({ item }) =>
              picked !== null ? (
                <SelectRow
                  order={item}
                  on={picked.includes(item.id)}
                  onPress={() => {
                    setPicked(toggled(picked, item));
                  }}
                />
              ) : (
                <OrderRow
                  order={item}
                  now={new Date()}
                  onOpen={() => {
                    navigation.navigate('Order', { id: item.id });
                  }}
                  onPick={
                    manage
                      ? () => {
                          setPicked(toggled([], item));
                        }
                      : null
                  }
                  onConfirm={
                    manage &&
                    (item.status === 'pending' || item.status === 'hold') &&
                    item.access !== 'locked'
                      ? () => {
                          confirm(item);
                        }
                      : null
                  }
                  onCall={
                    manage && item.customerPhone !== null && item.access !== 'locked'
                      ? () => {
                          call(item);
                        }
                      : null
                  }
                />
              )
            }
          />
        )}
      </View>
      {update.ready && !picking ? <UpdateReady bottom={0} onUpdate={update.restart} /> : null}
      {picked !== null ? (
        <SelectFoot
          count={picked.length}
          onPrint={() => {
            navigation.navigate('Print', { ids: picked });
            setPicked(null);
          }}
        />
      ) : null}
      {hub.viewer.readOnly === true && tab !== 'incomplete' && !picking ? (
        <View style={styles.readOnlyNote} pointerEvents="none">
          <Icon name="lock" size={20} color={color.onSurfaceVariant} />
          <T size={13} color={color.onSurfaceVariant} style={{ flex: 1 }}>
            {bw('readOnlyLine')}
          </T>
        </View>
      ) : null}
      {(manage || hub.viewer.readOnly === true) && !picking ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !manage }}
          disabled={!manage}
          style={[
            styles.fab,
            update.ready ? { bottom: 16 + UPDATE_CARD_ROOM } : null,
            manage ? null : { opacity: 0.4 },
          ]}
          onPress={() => {
            navigation.navigate('NewOrder', { at: Date.now() });
          }}
        >
          <Icon name="add" color={color.onAccent} />
          {/* The owner's fixes (item 17): read "+ নতুন" -- Android laid the label a pixel narrower than it measured it
              and put অর্ডার on a line the button doesn't show; one clipped line keeps both words. */}
          <T size={15} weight={600} color={color.onAccent} clip>
            {hw('newOrder')}
          </T>
        </Pressable>
      ) : null}
      <FilterSheet
        open={filtering}
        filter={filter}
        onClose={() => {
          setFiltering(false);
        }}
        onApply={(next) => {
          setFilter({ ...next, q: filter.q });
          setFiltering(false);
        }}
        onDates={(draft) => {
          setDating(draft);
          setFiltering(false);
        }}
      />
      {unlocking.element}
      <DatesSheet
        open={dating !== null}
        from={dating?.from ?? null}
        to={dating?.to ?? null}
        now={new Date()}
        onClose={() => {
          setDating(null);
        }}
        onApply={(range) => {
          setFilter({ ...(dating ?? filter), ...range, span: null, q: filter.q });
          setDating(null);
        }}
      />
    </View>
  );
}

/** The list's tabs (C-12, C-53), each with its count where the list counts it. */
export function OrderTabs(props: {
  tabs: readonly Tab[];
  tab: Tab;
  countOf: (tab: Tab) => number | null;
  onTab: (tab: Tab) => void;
}): React.JSX.Element {
  return (
    <View style={styles.tabsBar}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabs}
      >
        {props.tabs.map((each) => {
          const on = props.tab === each;
          const n = props.countOf(each);
          return (
            <Pressable
              key={each}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onPress={() => {
                props.onTab(each);
              }}
              style={[styles.tab, on && styles.tabOn]}
            >
              {each === 'incomplete' ? (
                <Icon name="call" size={16} color={on ? color.primary : color.onSurfaceVariant} />
              ) : null}
              <T
                size={14}
                weight={on ? 700 : 500}
                color={on ? color.primary : color.onSurfaceVariant}
                lines={1}
              >
                {hwOf('tab_', each)}
              </T>
              {n !== null && n > 0 ? (
                <View
                  style={[
                    styles.tabCount,
                    each === 'incomplete' ? styles.incCount : on ? styles.tabCountOn : null,
                  ]}
                >
                  <T
                    size={12}
                    weight={500}
                    line={1.6}
                    color={each === 'incomplete' ? '#5a3c00' : on ? '#fff' : color.onSurface}
                  >
                    {String(n)}
                  </T>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** One order's row (C-12): its photo, who, how much, where or what, its status, how long ago. Swipes when it may. */
export function OrderRow(props: {
  order: OrderSummary;
  now: Date;
  onOpen: () => void;
  onConfirm: (() => void) | null;
  onCall: (() => void) | null;
  /** C-53: press and hold to start picking orders to print. */
  onPick?: (() => void) | null;
}): React.JSX.Element {
  const { order } = props;
  const x = useRef(new Animated.Value(0)).current;
  // The handlers are made once; they read the row's latest callbacks.
  const latest = useRef(props);
  latest.current = props;
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, move) =>
        Math.abs(move.dx) > 12 && Math.abs(move.dx) > Math.abs(move.dy) * 2,
      onPanResponderMove: (_, move) => {
        const right = move.dx > 0 && latest.current.onConfirm !== null;
        const left = move.dx < 0 && latest.current.onCall !== null;
        x.setValue(right || left ? Math.max(-140, Math.min(140, move.dx)) : 0);
      },
      onPanResponderRelease: (_, move) => {
        if (move.dx > 112) latest.current.onConfirm?.();
        else if (move.dx < -112) latest.current.onCall?.();
        Animated.spring(x, { toValue: 0, useNativeDriver: true }).start();
      },
      onPanResponderTerminate: () => {
        Animated.spring(x, { toValue: 0, useNativeDriver: true }).start();
      },
    }),
  ).current;
  const short = count(order.short);
  const where = itemsLine(order);
  const who = order.customerName ?? order.customerPhone ?? hw('incNoName');
  // OQ-01: a locked row shows the closed padlock and the masked phone where the name goes, and "লক করা".
  const locked = quotaLocked(order);
  return (
    <View style={styles.swipe}>
      <View style={[styles.swipeBg, { backgroundColor: color.primary }]}>
        <Icon name="check" color="#fff" />
        <T size={14} weight={600} color="#fff" style={{ flex: 1 }}>
          {hw('confirm')}
        </T>
        <T size={14} weight={600} color="#fff">
          {hw('call')}
        </T>
        <Icon name="call" color="#fff" />
      </View>
      <Animated.View
        style={[styles.rowFg, { transform: [{ translateX: x }] }]}
        {...pan.panHandlers}
      >
        <Pressable
          onPress={props.onOpen}
          {...(props.onPick ? { onLongPress: props.onPick } : {})}
          android_ripple={{ color: 'rgba(22,29,28,0.06)' }}
          style={styles.row}
        >
          <Thumb uri={order.thumbs[0]} size={60} radius={14} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={styles.rowTop}>
              {locked ? (
                <View style={styles.lockedWho}>
                  <Icon name="lock" size={16} color="#8a5d00" />
                  <T size={15.5} weight={500} line={1.35} lines={1} style={{ flexShrink: 1 }}>
                    {order.customerPhone ?? ''}
                  </T>
                </View>
              ) : (
                <T size={15.5} weight={500} line={1.35} lines={1} style={{ flex: 1 }}>
                  {who}
                </T>
              )}
              <T size={15.5} weight={500} line={1.35}>
                {taka(order.grandTotal)}
              </T>
            </View>
            <T size={13} color={color.onSurfaceVariant} lines={1}>
              {`${where} · #${order.orderNumber}`}
            </T>
            <View style={styles.rowChips}>
              {locked ? (
                <LockedChip />
              ) : (
                <StatusChip tone={toneOf(order.status)} label={hwOf('st_', order.status)} />
              )}
              {short > 0 ? <StatusChip tone="short" label={hw('shortChip', { n: short })} /> : null}
              <T size={12.5} color={color.onSurfaceVariant}>
                {ago(order.createdAt, props.now)}
              </T>
            </View>
          </View>
        </Pressable>
      </Animated.View>
    </View>
  );
}

/** C-14: a shop with no order yet. */
function OrdersEmpty(props: { onShare: () => void; onWrite: () => void }): React.JSX.Element {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyCircle}>
        <Icon name="orders" size={56} color={color.primary} />
      </View>
      <T size={19} weight={700} style={{ marginTop: 18 }}>
        {hw('emptyT')}
      </T>
      <T size={14.5} color={color.onSurfaceVariant} style={{ marginTop: 6, textAlign: 'center' }}>
        {hw('emptyB')}
      </T>
      <View style={{ alignSelf: 'stretch', marginTop: 20, gap: 10 }}>
        <Btn icon="share" label={hw('shareLink')} onPress={props.onShare} />
        <Btn tone="outline" icon="add" label={hw('writeInbox')} onPress={props.onWrite} />
      </View>
    </View>
  );
}

/** G-24: the incomplete orders, one per phone. */
function IncompleteList(props: {
  items: IncompleteOrder[];
  loading: boolean;
  onOpen: (item: IncompleteOrder) => void;
}): React.JSX.Element {
  const now = new Date();
  return (
    <FlatList
      data={props.items}
      keyExtractor={(item) => item.id}
      ListHeaderComponent={
        <T size={13} color={color.onSurfaceVariant} line={1.5} style={styles.incLead}>
          {hw('incLead')}
        </T>
      }
      ListEmptyComponent={
        props.loading ? (
          <SkeletonRows />
        ) : (
          <T size={14.5} color={color.onSurfaceVariant} style={styles.emptyTab}>
            {hw('incNone')}
          </T>
        )
      }
      ListFooterComponent={<View style={{ height: 88 }} />}
      renderItem={({ item }) => {
        const first = item.lines[0];
        const page =
          item.pageKind === 'checkout' && item.lines.length > 1
            ? hw('incCheckoutN', { n: item.lines.length })
            : hwOf('incPage_', item.pageKind);
        return (
          <Pressable
            style={[styles.row, { alignItems: 'flex-start' }]}
            onPress={() => {
              props.onOpen(item);
            }}
          >
            <Thumb uri={first?.image} size={56} radius={14} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={styles.rowTop}>
                <T size={15.5} weight={500} style={{ flex: 1 }}>
                  {item.phone}
                </T>
                <T size={15.5} weight={500}>
                  {taka(item.total)}
                </T>
              </View>
              <T size={13.5}>{item.name ?? hw('incNoName')}</T>
              {first ? (
                <T size={13} color={color.onSurfaceVariant} lines={1}>
                  {[first.productName, first.label].filter((part) => part !== '').join(' · ')}
                </T>
              ) : null}
              <View style={styles.rowChips}>
                <Pill bg="#ffefcc" fg="#5a3c00" label={hw('incTag')} />
                <Pill
                  bg="#e8f0ff"
                  fg="#0b2a63"
                  label={item.channel.charAt(0).toUpperCase() + item.channel.slice(1)}
                />
                <T size={12} color={color.onSurfaceVariant} lines={1} style={{ flexShrink: 1 }}>
                  {`${page} · ${ago(item.updatedAt, now)}`}
                </T>
              </View>
            </View>
          </Pressable>
        );
      }}
    />
  );
}

function Pill(props: { bg: string; fg: string; label: string }): React.JSX.Element {
  return (
    <View
      style={{
        backgroundColor: props.bg,
        borderRadius: 14,
        paddingVertical: 3,
        paddingHorizontal: 10,
      }}
    >
      <T size={12.5} weight={700} color={props.fg} line={1.2}>
        {props.label}
      </T>
    </View>
  );
}

const SOURCES: readonly OrderSource[] = ['storefront', 'dashboard', 'landing_page', 'api'];

/** C-13: the filter sheet: the days, the courier, the payment, where it came from and the orders short of stock. */
function FilterSheet(props: {
  open: boolean;
  filter: ListFilter;
  onClose: () => void;
  onApply: (filter: ListFilter) => void;
  /** C-68: তারিখ সিলেক্ট করুন, with what is chosen so far. */
  onDates: (draft: ListFilter) => void;
}): React.JSX.Element {
  const [draft, setDraft] = useState(props.filter);
  useEffect(() => {
    if (props.open) setDraft(props.filter);
  }, [props.open, props.filter]);
  const spans: [ListFilter['span'], string][] = [
    ['today', hw('fToday')],
    ['week', hw('fWeek')],
    ['month', hw('fMonth')],
  ];
  return (
    <Sheet open={props.open} onClose={props.onClose}>
      <View style={styles.filterHead}>
        <T size={20} weight={700} style={{ flex: 1 }}>
          {hw('filter')}
        </T>
        <Pressable
          onPress={() => {
            setDraft(NO_FILTER);
          }}
          hitSlop={10}
        >
          <T size={14} weight={600} color={color.primary}>
            {hw('clear')}
          </T>
        </Pressable>
      </View>
      <T size={13.5} weight={600} style={styles.filterLabel}>
        {hw('fTime')}
      </T>
      <View style={styles.filterChips}>
        {spans.map(([span, label]) => (
          <Chip
            key={label}
            label={label}
            on={draft.span === span}
            onPress={() => {
              setDraft({
                ...draft,
                span: draft.span === span ? null : span,
                from: null,
                to: null,
              });
            }}
          />
        ))}
        <Chip
          label={hw('fPickDates')}
          on={draft.from !== null}
          onPress={() => {
            props.onDates(draft);
          }}
        />
      </View>
      <T size={13.5} weight={600} style={styles.filterLabel}>
        {hw('fCourier')}
      </T>
      <View style={styles.filterChips}>
        {COURIER_FILTERS.map((courier) => (
          <Chip
            key={courier}
            label={hwOf('fc_', courier)}
            on={draft.courier === courier}
            onPress={() => {
              setDraft({ ...draft, courier: draft.courier === courier ? null : courier });
            }}
          />
        ))}
      </View>
      <T size={13.5} weight={600} style={styles.filterLabel}>
        {hw('fPayment')}
      </T>
      <View style={styles.filterChips}>
        {PAYMENT_FILTERS.map((payment) => (
          <Chip
            key={payment}
            label={hwOf('fp_', payment)}
            on={draft.payment === payment}
            onPress={() => {
              setDraft({ ...draft, payment: draft.payment === payment ? null : payment });
            }}
          />
        ))}
      </View>
      <T size={13.5} weight={600} style={styles.filterLabel}>
        {hw('fFrom')}
      </T>
      <View style={styles.filterChips}>
        {SOURCES.map((source) => (
          <Chip
            key={source}
            label={hwOf('src_', source)}
            on={draft.source === source}
            onPress={() => {
              setDraft({ ...draft, source: draft.source === source ? null : source });
            }}
          />
        ))}
      </View>
      <T size={13.5} weight={600} style={styles.filterLabel}>
        {hw('fOther')}
      </T>
      <View style={[styles.filterChips, { paddingBottom: 14 }]}>
        <Chip
          label={hw('fShort')}
          on={draft.short}
          onPress={() => {
            setDraft({ ...draft, short: !draft.short });
          }}
        />
        {/* OQ-13: the orders locked past the plan's quota. */}
        <Chip
          label={ow('locked')}
          on={draft.locked}
          onPress={() => {
            setDraft({ ...draft, locked: !draft.locked });
          }}
        />
      </View>
      <View style={{ paddingHorizontal: 16 }}>
        <Btn
          label={hw('fSee')}
          onPress={() => {
            props.onApply(draft);
          }}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface },
  titleRow: { marginTop: 4, marginHorizontal: 4, flexDirection: 'row', alignItems: 'center' },
  searchBox: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 28,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#fff',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 16,
    paddingRight: 6,
  },
  searchInput: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: 14.5,
    color: color.onSurface,
    padding: 0,
    includeFontPadding: false,
  },
  body: { flex: 1 },
  tabsBar: {
    backgroundColor: color.surface,
    borderBottomWidth: 1,
    borderBottomColor: color.outlineVariant,
  },
  tabs: { paddingHorizontal: 8, gap: 2 },
  tab: {
    paddingTop: 12,
    paddingBottom: 10,
    paddingHorizontal: 10,
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
  },
  tabOn: { borderBottomColor: color.primary },
  tabCount: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    backgroundColor: '#dce4e1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabCountOn: { backgroundColor: color.primary },
  incCount: { backgroundColor: '#ffefcc', paddingHorizontal: 7 },
  swipe: { overflow: 'hidden' },
  swipeBg: {
    ...StyleSheet.absoluteFill,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 22,
    gap: 8,
  },
  rowFg: { backgroundColor: color.surface },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  lockedWho: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 },
  rowChips: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 5 },
  hint: {
    margin: 10,
    marginHorizontal: 16,
    marginBottom: 88,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: color.surfaceLow,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  emptyTab: { textAlign: 'center', paddingTop: 44, paddingHorizontal: 32 },
  empty: { alignItems: 'center', paddingTop: 44, paddingHorizontal: 32 },
  emptyCircle: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: color.secondaryContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  readOnlyNote: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 84,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: color.surfaceLow,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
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
  incLead: { paddingTop: 10, paddingHorizontal: 20, paddingBottom: 4 },
  filterHead: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 4,
    paddingLeft: 20,
    paddingRight: 18,
    paddingBottom: 8,
  },
  filterLabel: { paddingHorizontal: 20, paddingBottom: 6 },
  filterChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 20,
    paddingBottom: 10,
  },
});
