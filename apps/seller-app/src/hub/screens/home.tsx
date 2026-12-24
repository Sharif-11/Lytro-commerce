import { DeletionWindowCard } from '../../account/deletion';
import { canBuy } from '../../config';
import { useFocusEffect, useNavigation, type NavigationProp } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useUpdateReady } from '../../lib/app-update';
import { NetBar } from '../../ui/net-bar';
import { UpdateReady } from '../ui/update-ready';
import { color } from '../../ui/theme';
import { bannersOf, setupOf, type Banner, type SetupItem } from '../../account/rules';
import { BannerStack, SetupCard } from '../../account/views';
import { CreditCoin } from '../../billing/credit-coin';
import {
  credits,
  planCardOf,
  playPlanCardOf,
  planPillOf,
  daysUntil as daysLeft,
  type PlanCard,
  type PlanPill,
} from '../../billing/rules';
import { bw } from '../../billing/words';
import { callFrom, goTo } from '../go';
import { useHub, useLoad, type Hub, type RootParams, type TabParams } from '../hub-context';
import { routeOf } from '../links';
import type { FunnelFigures, HomeView, OrderSummary, Viewer } from '../model';
import {
  ago,
  allows,
  flipped,
  itemsLine,
  jobsOf,
  orderStackOf,
  STACK_READ,
  stackActions,
  TILE_JOBS,
  taka,
  type Job,
} from '../rules';
import { Btn, Icon, IconButton, T, TealHeader, Thumb, type IconName } from '../ui/kit';
import { hw } from '../words';
import { HelpSheet, shopLink } from './help-sheet';
import { OverQuotaApi } from '../../over-quota/over-quota-api';
import { homeCardOf } from '../../over-quota/rules';
import { HomeLockCard } from '../../over-quota/ui';
import { useUnlock } from '../../over-quota/unlock';

type Nav = NavigationProp<RootParams> & NavigationProp<TabParams>;

const TILE_STYLE: Record<(typeof TILE_JOBS)[number], { bg: string; fg: string; icon: IconName }> = {
  toConfirm: { bg: '#ffefcc', fg: '#4a3200', icon: 'check' },
  toShip: { bg: '#d3f2ee', fg: '#043b36', icon: 'truck' },
  toVerify: { bg: '#dde8ff', fg: '#0b3a7a', icon: 'pay' },
  callsDue: { bg: '#efe3ff', fg: '#3a1f66', icon: 'call' },
};

const JOB_TONE: Record<Job['tone'], [string, string]> = {
  red: ['#ffdad6', '#410002'],
  marigold: ['#ffefcc', '#5a3c00'],
  teal: ['#d3f2ee', '#043b36'],
};

/** C-11d: the shop's orders waiting for confirmation, newest first, as Home's stack draws them. */
export interface StackOrders {
  orders: OrderSummary[];
  /** All that wait, the ones not read too, for the pill. */
  total: number;
}

/**
 * C-11, Home (B-01's look): this month's sales in the teal header, the + menu's four actions, the orders to confirm
 * stacked (C-11d…C-11f), today's work as tiles then the rest of the web's queue, the WhatsApp one-tap, and #477's funnel.
 */
export function HomeScreen(): React.JSX.Element {
  const hub = useHub();
  // C-92: a newer Lytro downloaded from Play, just above the tab bar.
  const update = useUpdateReady();
  const navigation = useNavigation<Nav>();
  // C-11d, case 9: the stack for those who may read orders; read again as the live connection tells of orders.
  const reads = allows(hub.viewer, 'orders:read');
  const stack = useLoad(
    (): Promise<StackOrders | null> =>
      reads
        ? hub.api
            .orders(`status=pending&page=1&limit=${String(STACK_READ)}`)
            .then((page) => ({ orders: page.orders, total: page.total }))
        : Promise.resolve(null),
    [hub.home, hub.liveAt, reads],
  );
  // C-11e: a new order that arrived while the app is open glows once the stack has read it.
  const arrival = useRef(0);
  const [glowAt, setGlowAt] = useState(0);
  useEffect(() => {
    if (hub.arrivedAt > 0) arrival.current = hub.arrivedAt;
  }, [hub.arrivedAt]);
  useEffect(() => {
    if (arrival.current === 0 || !stack.data) return;
    setGlowAt(arrival.current);
    arrival.current = 0;
  }, [stack.data]);
  const bell = useLoad(() => hub.api.notifications(null).then((page) => page.unread), [hub.bellAt]);
  // OQ-04 (OQ-12): once anything is locked past the plan's quota, one card says so, with its ways out.
  const overQuota = useMemo(() => new OverQuotaApi(hub.client), [hub.client]);
  const quota = useLoad(
    () => (reads ? overQuota.summary().catch(() => null) : Promise.resolve(null)),
    [hub.home, hub.liveAt, reads],
  );
  const unlocking = useUnlock({
    onDone: () => {
      quota.reload();
      stack.reload();
    },
  });
  const lockCard = quota.data ? homeCardOf(quota.data) : null;
  // Item 3: read again when Lytro's answer is pushed, and after the chat screen reads the thread (its dot).
  const chat = useLoad(() => hub.api.chat().then((view) => view), [hub.chatAt]);
  const [help, setHelp] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const planCard = usePlanCard(hub);
  const couriers = useLoad(
    () => (hub.home?.checklist ? hub.api.couriers().then((all) => all.length) : Promise.resolve(0)),
    [hub.home?.checklist === null],
  );
  const setup = hub.home?.checklist ? setupOf(hub.home.checklist, couriers.data ?? 0) : null;
  const tenant = hub.me?.tenant ?? null;
  // C-88: Home draws the trial's and the plan's end in its card (G-16…G-21), so its bands leave them out then.
  const banners = bannersOf(
    {
      summary: hub.notices,
      state: tenant?.state ?? null,
      periodEnd: tenant?.periodEnd ?? null,
      emailBounced: hub.me?.emailBounced === true,
      isOwner: hub.viewer.isOwner,
      plans: allows(hub.viewer, 'payments:read'),
      lifecycle: planCard === null,
      play: !canBuy(),
    },
    new Date(),
  );
  // C-91: the owner's notices waiting for "বুঝেছি", first in the queue as on the web.
  const toAck = hub.viewer.isOwner ? (hub.notices?.toAcknowledge ?? []) : [];
  const ackJob: Job | null =
    toAck.length > 0
      ? {
          key: 'ack',
          tone: 'marigold',
          icon: 'campaign',
          text: bw('jobAck', { count: toAck.length }),
          count: toAck.length,
          to: {
            kind: 'web',
            path: toAck.length === 1 ? `/notices/${toAck[0]?.id ?? ''}` : '/notices',
          },
        }
      : null;

  useFocusEffect(
    useCallback(() => {
      hub.reloadHome();
      bell.reload();
    }, []),
  );

  // A shop path opens its native screen where there is one (C2: the stock, D-19), else the dashboard's page.
  const openWeb = (path: string): void => {
    goTo(navigation, routeOf(hub.slug, `/${hub.slug}${path}`));
  };
  // C-11f: confirms the top order as Home's card always has; the next lifts to the top.
  const confirmNewest = (order: OrderSummary): void => {
    void hub.api
      .logCall(order.id, { outcome: 'confirmed' })
      .then(() => {
        hub.toast(hw('confirmedToast', { n: order.orderNumber }));
        hub.reloadHome();
        stack.reload();
      })
      .catch(() => {
        navigation.navigate('Order', { id: order.id });
      });
  };

  return (
    <View style={styles.screen}>
      <HomeBody
        shopName={hub.me?.tenant?.shopName ?? ''}
        logo={hub.me?.tenant?.logo?.urls.thumbnail ?? null}
        open={hub.me?.tenant?.suspended !== true}
        home={hub.home}
        jobs={[
          ...(ackJob ? [ackJob] : []),
          ...(hub.home && hub.me?.tenant
            ? jobsOf(hub.home, hub.viewer, hub.me.tenant, new Date())
            : []),
        ]}
        stack={stack.data ?? null}
        glowAt={glowAt}
        viewer={hub.viewer}
        unread={bell.data ?? 0}
        chatUnread={(chat.data?.unread ?? 0) > 0}
        refreshing={refreshing}
        onRefresh={() => {
          setRefreshing(true);
          hub.reloadHome();
          stack.reload();
          bell.reload();
          setTimeout(() => {
            setRefreshing(false);
          }, 600);
        }}
        onSearch={() => {
          // D-31: the one search, across orders, customers and products.
          navigation.navigate('Search');
        }}
        onChat={() => {
          if (chat.data?.enabled === true) navigation.navigate('Chat');
          else setHelp(true);
        }}
        onBell={() => {
          navigation.navigate('Bell');
        }}
        onNewOrder={() => {
          navigation.navigate('NewOrder', { at: Date.now() });
        }}
        onProduct={() => {
          openWeb('/products/new');
        }}
        onStock={() => {
          openWeb('/stock');
        }}
        onTopUp={() => {
          // PLAY-RELEASE-PLAN §2: the Play build's credit chip opens the wallet to look, never the top-up.
          navigation.navigate(
            'money',
            canBuy() ? { topUp: true, at: Date.now() } : { at: Date.now() },
          );
        }}
        onShare={() => {
          void Share.share({ message: `https://${shopLink(hub.slug)}` });
        }}
        onOrder={(order) => {
          navigation.navigate('Order', { id: order.id });
        }}
        onConfirm={confirmNewest}
        onCall={(order) => {
          callFrom(navigation, order);
        }}
        onAll={() => {
          navigation.navigate('orders', { tab: 'pending', at: Date.now() });
        }}
        onJob={(job) => {
          if (job.to.kind === 'orders')
            navigation.navigate('orders', { tab: job.to.tab, at: Date.now() });
          else if (job.to.kind === 'incomplete')
            navigation.navigate('orders', { tab: 'incomplete', at: Date.now() });
          // PR F: the money rows (billing, the plan, the wallet) open natively; anything else as the dashboard's.
          else goTo(navigation, routeOf(hub.slug, `/${hub.slug}${job.to.path}`));
        }}
        planCard={planCard}
        quota={
          lockCard && quota.data ? (
            <HomeLockCard
              view={quota.data}
              {...lockCard}
              onUnlockAll={() => {
                if (quota.data) unlocking.askAll(quota.data);
              }}
              onUpgrade={() => {
                navigation.navigate('Plans');
              }}
              onTopUp={() => {
                navigation.navigate('money', { topUp: true, at: Date.now() });
              }}
              onPlan={() => {
                navigation.navigate('Plans');
              }}
            />
          ) : null
        }
        deletion={<DeletionWindowCard />}
        planPill={planPillOf(tenant, new Date())}
        onPlans={
          allows(hub.viewer, 'payments:read')
            ? () => {
                navigation.navigate('Plans');
              }
            : undefined
        }
        banners={banners}
        onBanner={(to) => {
          if (to === '/plan') navigation.navigate('Plans');
          else goTo(navigation, routeOf(hub.slug, `/${hub.slug}${to}`));
        }}
        setup={setup}
        onSetup={(item: SetupItem) => {
          if (item.to === 'share') {
            void Share.share({ message: `https://${shopLink(hub.slug)}` }).then(() =>
              hub.account.linkShared().then(hub.reloadHome),
            );
          } else if (item.to !== null) openWeb(item.to);
        }}
        onPlanCard={(card) => {
          // PLAY-RELEASE-PLAN decision 5: the Play build's stuck cards open Lytro's chat.
          if (card.action === 'support') navigation.navigate('Chat');
          else if (card.action !== 'none')
            navigation.navigate(
              'Plans',
              card.action === 'renew' ? { renew: true, at: Date.now() } : undefined,
            );
        }}
        onWhatsapp={(phone) => {
          void hub.api.saveWhatsapp(phone).then(() => {
            hub.reloadHome();
          });
        }}
      />
      <HelpSheet
        open={help}
        onClose={() => {
          setHelp(false);
        }}
        chat={chat.data}
      />
      {update.ready ? <UpdateReady bottom={0} onUpdate={update.restart} /> : null}
      {unlocking.element}
    </View>
  );
}

/** Home as drawn, from its values alone (the preview build shows it with the sketch's). */
export function HomeBody(props: {
  shopName: string;
  logo: string | null;
  open: boolean;
  home: HomeView | null;
  jobs: Job[];
  /** C-11d: the orders waiting for confirmation; null or none draws no card. */
  stack: StackOrders | null;
  /** C-11e: when a new order last came onto the stack while open (0: none), for its glow and slide. */
  glowAt?: number;
  /** Who is looking: the stack's কল and কনফার্ম follow their permissions (case 9). */
  viewer: Viewer;
  unread: number;
  chatUnread: boolean;
  refreshing?: boolean;
  now?: Date;
  onRefresh?: () => void;
  onSearch: () => void;
  onChat: () => void;
  onBell: () => void;
  onNewOrder: () => void;
  onProduct: () => void;
  onStock: () => void;
  onTopUp: () => void;
  /** DL-06: an owner's account being deleted, with its cancel (PLAY-RELEASE-PLAN §1). */
  deletion?: React.ReactNode;
  /** PL-01 (decision 4): the Play build's fourth quick action shares the shop's link. */
  onShare?: () => void;
  onOrder: (order: OrderSummary) => void;
  onConfirm: (order: OrderSummary) => void;
  onCall: (order: OrderSummary) => void;
  onAll: () => void;
  onJob: (job: Job) => void;
  onWhatsapp: (phone: string) => void;
  /** PR F (G-16…G-21): the trial's or the plan's end, under the quick actions. */
  planCard?: PlanCard | null;
  /** OQ-04: the orders locked past the plan's quota, over the new orders. */
  quota?: React.ReactNode;
  /** C-11b (the owner 2026-12-12): the plan pill beside the sales; none while the shop isn't known. */
  planPill?: PlanPill | null;
  /** The pill opens Plans; absent for staff who can't see billing (the pill then has no arrow). */
  onPlans?: () => void;
  onPlanCard?: (card: PlanCard) => void;
  /** C-88: Lytro's and the shop's bands, under the quick actions. */
  banners?: Banner[];
  onBanner?: (to: string) => void;
  /** C-84: the set-up checklist, until its counted rows are done. */
  setup?: ReturnType<typeof setupOf>;
  onSetup?: (item: SetupItem) => void;
}): React.JSX.Element {
  const { home } = props;
  const insets = useSafeAreaInsets();
  const now = props.now ?? new Date();
  const tiles = TILE_JOBS.flatMap((key) => props.jobs.filter((job) => job.key === key));
  const rest = props.jobs.filter((job) => !(TILE_JOBS as readonly string[]).includes(job.key));
  const offer = home?.checklist && !home.checklist.whatsapp ? home.checklist.whatsappOffer : null;
  // C-11c: how far the page has scrolled; the teal is HEADER_SHRINK shorter once the quick actions have gone under it.
  const scrollY = useRef(new Animated.Value(0)).current;
  return (
    <>
      <TealHeader height={HEADER} shrink={{ scrollY, by: HEADER_SHRINK }}>
        <View style={styles.shopRow}>
          <View style={styles.logo}>
            {props.logo ? (
              <Thumb uri={props.logo} size={40} radius={12} />
            ) : (
              <T size={19} weight={700} color="#0e6b66">
                {Array.from(props.shopName)[0] ?? ''}
              </T>
            )}
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={17} weight={700} color="#fff" line={1.25} lines={1}>
              {props.shopName}
            </T>
            <View style={styles.openRow}>
              <View style={[styles.openDot, !props.open && { backgroundColor: '#ffb4a9' }]} />
              <T size={12.5} color="rgba(255,255,255,0.92)" clip>
                {props.open ? hw('shopOn') : hw('shopOff')}
              </T>
            </View>
          </View>
          <IconButton icon="search" label={hw('searchPh')} tint="#fff" onPress={props.onSearch} />
          <IconButton
            icon="chat"
            label={hw('chatT')}
            tint="#fff"
            dot={props.chatUnread}
            onPress={props.onChat}
          />
          <IconButton
            icon="bell"
            label={hw('bell')}
            tint="#fff"
            badge={props.unread}
            onPress={props.onBell}
          />
        </View>
        {home?.orders ? (
          <View style={styles.sales}>
            <T size={14} color="rgba(255,255,255,0.92)">
              {hw('monthSales')}{' '}
              <T size={12} color="rgba(255,255,255,0.85)">
                {hw('fromDelivered')}
              </T>
            </T>
            <View style={styles.salesRow}>
              <View style={styles.salesAmount}>
                <T size={42} weight={700} color="#fff" line={1.1} fit>
                  {taka(home.orders.monthSales)}
                </T>
              </View>
              {props.planPill ? (
                <PlanPillChip pill={props.planPill} onPress={props.onPlans} />
              ) : null}
            </View>
            <View style={styles.chips}>
              <View style={styles.glassChip}>
                <T size={13} color="#fff">
                  {hw('todayOrders')}{' '}
                  <T size={13} weight={700} color="#fff">
                    {String(home.orders.today)}
                  </T>
                </T>
              </View>
              <View style={styles.glassChip}>
                <T size={13} color="#fff">
                  {hw('toShipChip')}{' '}
                  <T size={13} weight={700} color="#fff">
                    {String(home.orders.toShip)}
                  </T>
                </T>
              </View>
              {home.balance ? (
                // The credit icon (the owner, 2026-12-11: the Lytro coin) before the number.
                <Pressable onPress={props.onTopUp} style={styles.balanceChip}>
                  <CreditCoin size={16} color="#0a5953" />
                  <T size={13} weight={600} color="#0a5953">
                    {credits(home.balance.amount)}
                  </T>
                </Pressable>
              ) : null}
            </View>
          </View>
        ) : null}
      </TealHeader>
      <Animated.ScrollView
        style={[styles.scroll, { marginTop: SCROLL_TOP + insets.top }]}
        contentContainerStyle={styles.scrollBody}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
          useNativeDriver: false,
        })}
        refreshControl={
          props.onRefresh ? (
            <RefreshControl
              refreshing={props.refreshing === true}
              onRefresh={props.onRefresh}
              progressViewOffset={0}
            />
          ) : undefined
        }
      >
        <NetBar />
        <View style={styles.actions}>
          <QuickAction
            icon="add"
            label={hw('qaNewOrder')}
            bg="#ffefcc"
            fg="#5a3c00"
            onPress={props.onNewOrder}
          />
          <QuickAction
            icon="camera"
            label={hw('qaProduct')}
            bg="#d3f2ee"
            fg="#043b36"
            onPress={props.onProduct}
          />
          <QuickAction
            icon="box"
            label={hw('qaStock')}
            bg="#dde8ff"
            fg="#0b3a7a"
            onPress={props.onStock}
          />
          {canBuy() ? (
            <QuickAction
              icon="wallet"
              label={hw('qaTopUp')}
              bg="#efe3ff"
              fg="#3a1f66"
              onPress={props.onTopUp}
            />
          ) : (
            <QuickAction
              icon="share"
              label="শপ শেয়ার"
              bg="#efe3ff"
              fg="#3a1f66"
              onPress={props.onShare ?? props.onTopUp}
            />
          )}
        </View>
        {props.banners && props.banners.length > 0 ? (
          <View style={{ marginTop: 12 }}>
            <BannerStack
              banners={props.banners}
              onAction={(to) => {
                props.onBanner?.(to);
              }}
            />
          </View>
        ) : null}
        {props.deletion}
        {props.planCard ? (
          <View
            style={[styles.planCard, props.planCard.tone === 'warn' ? styles.planCardWarn : null]}
          >
            <T
              size={16}
              weight={700}
              color={props.planCard.tone === 'warn' ? '#410002' : '#4a3200'}
            >
              {props.planCard.title}
            </T>
            <T
              size={13.5}
              line={1.5}
              color={props.planCard.tone === 'warn' ? '#410002' : '#4a3200'}
              style={{ marginTop: 4 }}
            >
              {props.planCard.body}
            </T>
            {props.planCard.button === '' ? null : (
              <View style={{ flexDirection: 'row', marginTop: 10 }}>
                <Btn
                  small
                  tone="outline"
                  {...(props.planCard.action === 'support' ? { icon: 'chat' as const } : {})}
                  label={props.planCard.button}
                  textColor={props.planCard.tone === 'warn' ? '#410002' : '#4a3200'}
                  {...(props.planCard.action === 'support'
                    ? {
                        style: {
                          backgroundColor: '#ffffff',
                          borderColor: props.planCard.tone === 'warn' ? '#410002' : '#4a3200',
                        },
                      }
                    : {})}
                  onPress={() => {
                    if (props.planCard) props.onPlanCard?.(props.planCard);
                  }}
                />
              </View>
            )}
          </View>
        ) : null}
        {props.quota}
        {props.stack && props.stack.orders.length > 0 ? (
          <OrderStackCard
            orders={props.stack.orders}
            total={props.stack.total}
            now={now}
            glowAt={props.glowAt ?? 0}
            viewer={props.viewer}
            onOrder={props.onOrder}
            onCall={props.onCall}
            onConfirm={props.onConfirm}
          />
        ) : null}
        {props.setup ? (
          <SetupCard
            done={props.setup.done}
            total={props.setup.total}
            items={props.setup.items}
            later={props.setup.later}
            onItem={(item) => {
              props.onSetup?.(item);
            }}
          />
        ) : null}
        {props.jobs.length > 0 ? (
          // The owner's fixes (item 8): the section stays, without its "আজকের কাজ" title; সব keeps its place.
          <View style={[styles.sec, styles.secEnd]}>
            <Pressable onPress={props.onAll} hitSlop={10}>
              <T size={14} weight={600} color={color.primary} clip>
                {hw('all')}
              </T>
            </Pressable>
          </View>
        ) : null}
        {tiles.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tiles}
          >
            {tiles.map((job) => {
              const look = TILE_STYLE[job.key as (typeof TILE_JOBS)[number]];
              return (
                <Pressable
                  key={job.key}
                  style={[styles.tile, { backgroundColor: look.bg }]}
                  onPress={() => {
                    props.onJob(job);
                  }}
                >
                  <View style={styles.tileTop}>
                    <Icon name={look.icon} size={20} color={look.fg} />
                    <T size={26} weight={700} color={look.fg} line={1}>
                      {String(job.count ?? '')}
                    </T>
                  </View>
                  <T size={13.5} weight={600} color={look.fg} line={1.3} style={{ marginTop: 10 }}>
                    {job.text}
                  </T>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}
        {rest.length > 0 ? (
          <View style={[styles.card, styles.jobsCard]}>
            {rest.map((job) => {
              const [bg, fg] = JOB_TONE[job.tone];
              return (
                <Pressable
                  key={job.key}
                  style={styles.jobRow}
                  onPress={() => {
                    props.onJob(job);
                  }}
                >
                  <View style={[styles.lead, { backgroundColor: bg }]}>
                    <Icon name={job.icon} size={20} color={fg} />
                  </View>
                  <T size={14.5} weight={500} style={{ flex: 1 }}>
                    {job.text}
                  </T>
                  {job.count !== null ? (
                    <View style={styles.jobCount}>
                      <T size={12.5} weight={700} color="#fff" line={1}>
                        {String(job.count)}
                      </T>
                    </View>
                  ) : null}
                  <Icon name="chev" size={20} color={color.outline} />
                </Pressable>
              );
            })}
          </View>
        ) : null}
        {offer ? (
          <View style={[styles.card, styles.waCard]}>
            <Icon name="whatsapp" size={26} color="#25D366" />
            <View style={{ flex: 1 }}>
              <T size={14.5} weight={700}>
                {hw('waAdd')}
              </T>
              <T size={12.5} color={color.onSurfaceVariant}>
                {hw('waAsk')}{' '}
                <T size={12.5} weight={700}>
                  {offer}
                </T>
              </T>
            </View>
            <Btn
              small
              tone="filled"
              label={hw('waYes')}
              style={{ height: 34 }}
              onPress={() => {
                props.onWhatsapp(offer);
              }}
            />
          </View>
        ) : null}
        {home?.funnel ? <Funnel week={home.funnel.week} today={home.funnel.today} /> : null}
        <View style={[styles.card, styles.fbCard]}>
          <View style={styles.fbTile}>
            <Icon name="facebook" size={26} color="#0866FF" />
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
              <T size={14.5} weight={700}>
                {hw('fbConnect')}
              </T>
              <View style={styles.soon}>
                <T size={11} weight={700} color="#5a3c00" line={1.3} clip>
                  {hw('soon')}
                </T>
              </View>
            </View>
            <T size={12.5} color={color.onSurfaceVariant}>
              {hw('fbLine')}
            </T>
          </View>
        </View>
      </Animated.ScrollView>
    </>
  );
}

function QuickAction(props: {
  icon: IconName;
  label: string;
  bg: string;
  fg: string;
  onPress: () => void;
}): React.JSX.Element {
  return (
    <Pressable accessibilityRole="button" onPress={props.onPress} style={styles.qa}>
      <View style={[styles.qaTile, { backgroundColor: props.bg }]}>
        <Icon name={props.icon} color={props.fg} />
      </View>
      <T size={12.5} weight={600} line={1.3} style={{ alignSelf: 'stretch', textAlign: 'center' }}>
        {props.label}
      </T>
    </Pressable>
  );
}

/** C-11d: how far a swipe goes before the next card comes up. */
const SWIPE_DP = 72;
/** C-11e: how long a new order glows on top. */
const GLOW_MS = 2000;
/** The sketch's shadows (orderStack): the top card's, its teal ring while it glows, and the edges'. */
const TOP_SHADOW = '0px 4px 16px rgba(16, 32, 31, 0.14)';
const GLOW_RING = '0px 0px 0px 3px rgba(23, 168, 158, 0.55)';

/**
 * C-11d…C-11f (the owner, 2026-12-13): the orders waiting for confirmation where Home's one new-order card was. One is
 * that card, now with a round কল before কনফার্ম; more lie under it as up to two card edges, "+N টি আরও" on its
 * corner. A swipe left or right flips through them; a tap opens the one on top; কনফার্ম confirms it and the next lifts
 * up. A new order heard while the app is open slides on top and glows for two seconds (C-11e).
 */
function OrderStackCard(props: {
  orders: OrderSummary[];
  total: number;
  now: Date;
  glowAt: number;
  viewer: Viewer;
  onOrder: (order: OrderSummary) => void;
  onCall: (order: OrderSummary) => void;
  onConfirm: (order: OrderSummary) => void;
}): React.JSX.Element | null {
  const [at, setAt] = useState(0);
  const [glowing, setGlowing] = useState(false);
  const x = useRef(new Animated.Value(0)).current;
  const lift = useRef(new Animated.Value(1)).current;
  const slideIn = useCallback(
    (duration: number) => {
      lift.setValue(0);
      Animated.timing(lift, { toValue: 1, duration, useNativeDriver: true }).start();
    },
    [lift],
  );
  // C-11e: the new order on top, sliding in, glowing a moment.
  useEffect(() => {
    if (props.glowAt === 0) return undefined;
    setAt(0);
    setGlowing(true);
    slideIn(260);
    const done = setTimeout(() => {
      setGlowing(false);
    }, GLOW_MS);
    return () => {
      clearTimeout(done);
    };
  }, [props.glowAt, slideIn]);
  // The handlers are made once; they read the latest count.
  const count = useRef(props.orders.length);
  count.current = props.orders.length;
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, move) =>
        count.current > 1 && Math.abs(move.dx) > 12 && Math.abs(move.dx) > Math.abs(move.dy) * 2,
      onPanResponderMove: (_, move) => {
        x.setValue(move.dx);
      },
      onPanResponderRelease: (_, move) => {
        if (Math.abs(move.dx) < SWIPE_DP) {
          Animated.spring(x, { toValue: 0, useNativeDriver: true }).start();
          return;
        }
        const way = move.dx < 0 ? 'next' : 'back';
        Animated.timing(x, {
          toValue: move.dx < 0 ? -420 : 420,
          duration: 150,
          useNativeDriver: true,
        }).start(() => {
          setAt((was) => flipped(was, count.current, way));
          x.setValue(0);
          slideIn(200);
        });
      },
      onPanResponderTerminate: () => {
        Animated.spring(x, { toValue: 0, useNativeDriver: true }).start();
      },
    }),
  ).current;
  const stack = orderStackOf(props.orders, props.total, at);
  if (!stack) return null;
  const order = stack.top;
  const can = stackActions(order, props.viewer);
  const deck = stack.edges > 0;
  return (
    <View style={[styles.stack, { paddingBottom: stack.edges * 8 }]}>
      {stack.edges === 2 ? <View style={[styles.edge, styles.edgeBack]} /> : null}
      {stack.edges >= 1 ? (
        <View style={[styles.edge, styles.edgeMiddle, { bottom: stack.edges === 2 ? 8 : 0 }]} />
      ) : null}
      <Animated.View
        style={{
          opacity: lift.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }),
          transform: [
            { translateX: x },
            { translateY: lift.interpolate({ inputRange: [0, 1], outputRange: [-14, 0] }) },
          ],
        }}
        {...pan.panHandlers}
      >
        <Pressable
          style={[
            styles.stackTop,
            // One order keeps the card's own shadow; a deck draws the sketch's, so its edges sit under it.
            deck
              ? { boxShadow: glowing ? `${GLOW_RING}, ${TOP_SHADOW}` : TOP_SHADOW }
              : [shadow, glowing ? { boxShadow: GLOW_RING } : null],
          ]}
          onPress={() => {
            props.onOrder(order);
          }}
        >
          {stack.more > 0 ? (
            <View style={styles.morePill}>
              <T size={11.5} weight={700} color="#fff" line={1.5}>
                {hw('stackMore', { count: stack.more })}
              </T>
            </View>
          ) : null}
          <Thumb uri={order.thumbs[0]} size={54} radius={14} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={12.5} weight={700} color="#8a5d00">
              {glowing ? hw('justNewOrder') : hw('newOrderCame')}
            </T>
            <T size={15.5} weight={700} lines={1}>
              {order.customerName ?? order.customerPhone ?? `#${order.orderNumber}`}
            </T>
            <T size={12.5} color={color.onSurfaceVariant}>
              <T size={12.5} weight={700}>
                {taka(order.grandTotal)}
              </T>
              {` · ${itemsLine(order)} · ${ago(order.createdAt, props.now)}`}
            </T>
          </View>
          {can.call ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={hw('call')}
              hitSlop={6}
              style={styles.callRound}
              onPress={() => {
                props.onCall(order);
              }}
            >
              <Icon name="call" size={20} color="#0e6b66" />
            </Pressable>
          ) : null}
          {can.confirm ? (
            <Btn
              small
              label={hw('confirm')}
              onPress={() => {
                props.onConfirm(order);
              }}
            />
          ) : null}
        </Pressable>
      </Animated.View>
    </View>
  );
}

/** G-27: #477's funnel, the week's by default, with the web's hint. */
function Funnel(props: { week: FunnelFigures; today: FunnelFigures }): React.JSX.Element {
  const [span, setSpan] = useState<'today' | 'week'>('week');
  const figures = span === 'week' ? props.week : props.today;
  const top = Math.max(1, figures.people);
  const steps: [string, number, boolean][] = [
    [hw('fnPeople'), figures.people, true],
    [hw('fnForm'), figures.form, true],
    [hw('fnPhone'), figures.phone, true],
    [hw('fnConfirm'), figures.confirm, true],
    [hw('fnOrders'), figures.orders, false],
  ];
  const hint =
    figures.people >= 20 && figures.form / top < 0.1
      ? hw('fnHintForms')
      : figures.phone - figures.orders > 0
        ? hw('fnHintPhones', { count: figures.phone - figures.orders })
        : null;
  return (
    <>
      <View style={styles.sec}>
        <T size={16} weight={700} style={{ flex: 1 }}>
          {span === 'week' ? hw('fnWeekT') : hw('fnTodayT')}
        </T>
        <View style={styles.segs}>
          {(['today', 'week'] as const).map((each) => (
            <Pressable
              key={each}
              onPress={() => {
                setSpan(each);
              }}
              style={[styles.seg, span === each && { backgroundColor: color.secondaryContainer }]}
            >
              <T size={12} weight={span === each ? 700 : 400}>
                {each === 'week' ? hw('fnWeek') : hw('fnToday')}
              </T>
            </Pressable>
          ))}
        </View>
      </View>
      <View
        style={[styles.card, { marginHorizontal: 16, paddingVertical: 10, paddingHorizontal: 14 }]}
      >
        {steps.map(([label, n, people]) => (
          <View key={label} style={{ paddingVertical: 5 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <T size={13.5}>{label}</T>
              <T size={13.5} weight={700}>
                {people ? hw('fnPeopleN', { count: n }) : hw('fnOrdersN', { count: n })}
              </T>
            </View>
            <View style={styles.barTrack}>
              <View
                style={[
                  styles.barFill,
                  // Never past the card: orders can outnumber counted visitors (own visits aren't counted, MO-6).
                  { width: `${String(Math.min(100, Math.max(1, Math.round((n / top) * 100))))}%` },
                ]}
              />
            </View>
          </View>
        ))}
        {hint ? (
          <View style={styles.fnHint}>
            <T size={12.5} color="#4a3200" line={1.45}>
              {hint}
            </T>
          </View>
        ) : null}
      </View>
    </>
  );
}

const shadow = { elevation: 3, shadowColor: '#10201f' };

/** C-11: the teal header's height, and where the page under it starts (both less the status bar's 32dp, as TealHeader). */
const HEADER = 300;
const SCROLL_TOP = 182;
/** C-11c: once the page has scrolled this far, the teal ends where the page starts. */
const HEADER_SHRINK = HEADER - 32 - SCROLL_TOP;

/** C-11b's five looks (the owner 2026-12-12); any other plan takes Basic's white glass, an expired shop red. */
const PILL_LOOK: Record<PlanPill['kind'], { bg: string; fg: string; ring?: string }> = {
  trial: { bg: '#f2a516', fg: '#3d2800' },
  ended: { bg: '#ba1a1a', fg: '#ffffff' },
  basic: { bg: 'rgba(255,255,255,0.2)', fg: '#ffffff', ring: 'rgba(255,255,255,0.6)' },
  starter: { bg: '#d6ecff', fg: '#0b3a7a' },
  growth: { bg: '#e9ddff', fg: '#3a1f66' },
  pro: { bg: '#10201f', fg: '#f2c14e' },
  other: { bg: 'rgba(255,255,255,0.2)', fg: '#ffffff', ring: 'rgba(255,255,255,0.6)' },
};

/** What the pill says: the trial's days left (or "ends today"), "expired", or the plan's own name. */
export function planPillText(pill: PlanPill): string {
  if (pill.kind === 'trial') {
    if (pill.days === 0) return hw('planTrialToday');
    return hw(pill.days === 1 ? 'planTrialDay' : 'planTrialDays', { count: pill.days });
  }
  if (pill.kind === 'ended') return hw('planEnded');
  return pill.name;
}

/** C-11b: the plan pill; with onPress it carries the arrow and opens Plans. */
function PlanPillChip(props: { pill: PlanPill; onPress?: () => void }): React.JSX.Element {
  const look = PILL_LOOK[props.pill.kind];
  const text = planPillText(props.pill);
  const body = (
    <View
      style={[
        styles.pill,
        { backgroundColor: look.bg, paddingRight: props.onPress ? 5 : 12 },
        look.ring ? { borderWidth: 1.5, borderColor: look.ring } : null,
      ]}
    >
      <T size={13} weight={700} color={look.fg} clip>
        {text}
      </T>
      {props.onPress ? <Icon name="chev" size={18} color={look.fg} /> : null}
    </View>
  );
  if (!props.onPress) return body;
  return (
    <Pressable
      onPress={props.onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={`${text}, ${hw('planOpen')}`}
    >
      {body}
    </Pressable>
  );
}

/**
 * G-16…G-21: which of the trial's or the plan's end cards Home shows. Read only when one may: the trial's last 5 days,
 * a plan's last 3, grace or read-only. The cheapest plan names the trial's price; the renewal's price and the plan's
 * credits a missed renewal would cancel come from the prices and the balance.
 */
function usePlanCard(hub: Hub): PlanCard | null {
  const tenant = hub.me?.tenant ?? null;
  const now = new Date();
  const state = tenant?.state ?? null;
  const left = daysLeft(tenant?.periodEnd ?? null, now);
  const maybe =
    state === 'grace' ||
    state === 'read_only' ||
    (state === 'trial' && left <= 5) ||
    (state === 'active' && left <= 3);
  const facts = useLoad(async () => {
    if (!maybe) return null;
    const terms = await hub.billing.terms().catch(() => []);
    const month = terms.find((term) => term.months === 1) ?? null;
    const own = terms.find((term) => term.id === tenant?.billingTerm?.id) ?? month;
    const [monthPrices, ownPrices, balance] = await Promise.all([
      month ? hub.billing.prices(month.id).catch(() => []) : Promise.resolve([]),
      own && own.id !== month?.id
        ? hub.billing.prices(own.id).catch(() => [])
        : Promise.resolve(null),
      hub.billing.balance().catch(() => null),
    ]);
    const prices = ownPrices ?? monthPrices;
    const renewal = prices.find((option) => option.move === 'renewal') ?? null;
    const cheapest = [...monthPrices].sort((a, b) => Number(a.price) - Number(b.price))[0] ?? null;
    return {
      renewal: renewal ? (renewal.amount ?? renewal.price) : null,
      onTrialPlan: renewal === null,
      prepaid: balance?.prepaid ?? null,
      cheapest: cheapest ? { name: cheapest.planName, price: cheapest.price } : null,
    };
  }, [maybe, state, tenant?.periodEnd]);
  // In grace, which card (the trial's or the plan's) waits for the prices.
  if (!maybe || !tenant || (state === 'grace' && !facts.data)) return null;
  return (canBuy() ? planCardOf : playPlanCardOf)(
    {
      state: tenant.state,
      planName: tenant.planName ?? null,
      periodEnd: tenant.periodEnd,
      lapseStages: tenant.lapseStages ?? null,
      onTrialPlan: state === 'trial' || (facts.data?.onTrialPlan ?? false),
      prepaid: facts.data?.prepaid ?? null,
      renewal: facts.data?.renewal ?? null,
      cheapest: facts.data?.cheapest ?? null,
    },
    now,
  );
}

const styles = StyleSheet.create({
  salesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  salesAmount: { flexShrink: 1, minWidth: 0 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 28,
    paddingLeft: 12,
    borderRadius: 14,
    flexShrink: 0,
  },
  planCard: {
    marginTop: 12,
    marginHorizontal: 16,
    padding: 14,
    borderRadius: 18,
    backgroundColor: '#fff8e6',
  },
  planCardWarn: { backgroundColor: '#ffdad6' },
  screen: { flex: 1, backgroundColor: color.surface },
  shopRow: {
    marginTop: 6,
    marginLeft: 16,
    marginRight: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  logo: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  openRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  openDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#7ef0c0' },
  sales: { position: 'absolute', left: 20, right: 20, top: 68 },
  chips: { flexDirection: 'row', gap: 8, marginTop: 8, alignItems: 'center' },
  glassChip: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderRadius: 14,
    paddingVertical: 3,
    paddingHorizontal: 10,
  },
  balanceChip: {
    marginLeft: 'auto',
    backgroundColor: '#fff',
    borderRadius: 14,
    paddingVertical: 3,
    paddingLeft: 6,
    paddingRight: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  scroll: { flex: 1 },
  scrollBody: { paddingBottom: 24 },
  card: { backgroundColor: color.surfaceLowest, borderRadius: 16, ...shadow },
  actions: {
    marginHorizontal: 16,
    paddingVertical: 14,
    paddingHorizontal: 8,
    flexDirection: 'row',
    justifyContent: 'space-around',
    backgroundColor: color.surfaceLowest,
    borderRadius: 16,
    ...shadow,
  },
  qa: { width: 74, alignItems: 'center', gap: 6 },
  qaTile: {
    width: 52,
    height: 52,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // C-11d: the sketch's orderStack -- the deck's room under the top card, its two edges, the card and its pill.
  stack: { marginTop: 12, marginHorizontal: 16 },
  edge: {
    position: 'absolute',
    height: 44,
    borderRadius: 16,
    backgroundColor: '#ffffff',
    boxShadow: '0px 2px 10px rgba(16, 32, 31, 0.10)',
  },
  edgeBack: { left: 14, right: 14, bottom: 0, opacity: 0.6 },
  edgeMiddle: { left: 7, right: 7, opacity: 0.85 },
  stackTop: {
    padding: 12,
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    backgroundColor: color.surfaceLowest,
    borderRadius: 16,
    borderLeftWidth: 5,
    borderLeftColor: color.accent,
  },
  morePill: {
    position: 'absolute',
    top: -9,
    right: 12,
    backgroundColor: '#10201f',
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 2,
  },
  callRound: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#d3f2ee',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sec: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 14,
    paddingBottom: 8,
    paddingHorizontal: 16,
    gap: 8,
  },
  secEnd: { justifyContent: 'flex-end' },
  tiles: { gap: 10, paddingHorizontal: 16 },
  tile: { width: 122, borderRadius: 18, padding: 12 },
  tileTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  jobsCard: { marginTop: 14, marginHorizontal: 16, paddingVertical: 4 },
  jobRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  lead: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  jobCount: {
    minWidth: 24,
    height: 24,
    borderRadius: 12,
    paddingHorizontal: 6,
    backgroundColor: '#10201f',
    alignItems: 'center',
    justifyContent: 'center',
  },
  waCard: {
    marginTop: 14,
    marginHorizontal: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  fbCard: {
    marginTop: 10,
    marginHorizontal: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    backgroundColor: '#ffffff',
    backgroundImage: 'linear-gradient(120deg, #ffffff 55%, #e8f1ff 100%)',
  },
  fbTile: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: '#e8f1ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  soon: { backgroundColor: '#ffefcc', borderRadius: 8, paddingHorizontal: 7, paddingVertical: 1 },
  segs: {
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: color.outline,
    borderRadius: 14,
    overflow: 'hidden',
  },
  seg: { paddingVertical: 3, paddingHorizontal: 10 },
  barTrack: { height: 8, borderRadius: 4, backgroundColor: color.surfaceLow, marginTop: 4 },
  barFill: { height: 8, borderRadius: 4, backgroundColor: color.primary },
  fnHint: {
    marginTop: 8,
    padding: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: '#fff8e6',
  },
});
