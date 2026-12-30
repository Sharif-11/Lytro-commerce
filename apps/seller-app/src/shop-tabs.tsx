import { PlanStatusScreen } from './billing/screens/plan-status';
import { AccountDeleteScreen } from './account/deletion';
import { MaterialIcons } from '@expo/vector-icons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import {
  createNavigationContainerRef,
  NavigationContainer,
  useIsFocused,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import * as Notifications from 'expo-notifications';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccountApi, type HelpLine, type NoticeSummary } from './account/account-api';
import { promptsLeft } from './account/rules';
import { NoticePrompt, SuspendedScreen } from './account/views';
import { BillingApi } from './billing/billing-api';
import { BillingPaymentScreen, BillingScreen } from './billing/screens/billing';
import { AddonsScreen, InvoicesScreen, UsageScreen } from './billing/screens/extras';
import { PayScreen } from './billing/screens/pay';
import { PlansScreen } from './billing/screens/plans';
import { WalletScreen } from './billing/screens/wallet';
import { CatalogueApi } from './catalogue/catalogue-api';
import type { SharedItem } from './catalogue/rules';
import { CameraScreen } from './catalogue/screens/camera';
import { ComboScreen } from './catalogue/screens/combo';
import { ProductScreen } from './catalogue/screens/product';
import { ProductFormScreen } from './catalogue/screens/product-form';
import { StockHistoryScreen } from './catalogue/screens/stock-history';
import { CustomersApi } from './customers/customers-api';
import { CustomerScreen } from './customers/screens/customer';
import { CustomersScreen } from './customers/screens/customers';
import { SearchScreen } from './customers/screens/search';
import { goTo } from './hub/go';
import { HubApi } from './hub/hub-api';
import { HubContext, type Hub, type RootParams, type TabParams } from './hub/hub-context';
import { routeOf } from './hub/links';
import type { HomeView, MeShop } from './hub/model';
import { BellScreen } from './hub/screens/bell';
import { ChatScreen } from './hub/screens/chat';
import { EditOrderScreen } from './hub/screens/edit-order';
import { HomeScreen } from './hub/screens/home';
import { IncompleteScreen } from './hub/screens/incomplete';
import { NewOrderScreen } from './hub/screens/new-order';
import { OrderScreen } from './hub/screens/order';
import { OrdersScreen } from './hub/screens/orders';
import { ChatBanner } from './hub/ui/chat-banner';
import { Bar, Toast, type ToastLine } from './hub/ui/kit';
import { limitGoOf, StorageAskHost } from './over-quota/limit-ask';
import { hw } from './hub/words';
import { currentLanguage, useLanguage } from './i18n';
import { HUBS, otherShopOf, type HubId } from './lib/hubs';
import { watchForUpdates } from './lib/app-update';
import { useNet } from './lib/net';
import { APP_HOST, canBuy } from './config';
import { chatAlerts, type ChatAlert } from './push/chat-alerts';
import { newOrderAlerts } from './push/new-order-alerts';
import { clearNewOrderNotices, refreshBadge, ringNewOrder } from './push/push';
import { ShopLive } from './push/shop-live';
import { NoticesApi } from './notices/notices-api';
import { ActivityScreen, NoticeScreen, NoticesScreen } from './notices/screens/notices';
import { OffersApi } from './offers/offers-api';
import { PaymentsApi } from './payments/payments-api';
import {
  PaymentScreen,
  PayoutScreen,
  PayoutsScreen,
  ReceiptScreen,
} from './payments/screens/payment-pages';
import { PaymentsScreen } from './payments/screens/payments';
import { PurchasingApi } from './purchasing/purchasing-api';
import { PurchaseScreen } from './purchasing/screens/purchase';
import { ExpiringScreen, StockValueScreen } from './purchasing/screens/stock-pages';
import { SuppliersScreen } from './purchasing/screens/suppliers';
import { MetaApi } from './meta/meta-api';
import { MetaScreen } from './meta/screens/meta';
import { BrandScreen } from './storefront/screens/brand';
import { DesignScreen } from './storefront/screens/design';
import { DomainScreen } from './storefront/screens/domain';
import { ProductOrderScreen } from './storefront/screens/product-order';
import { StorefrontScreen } from './storefront/screens/storefront';
import { ThemesScreen } from './storefront/screens/themes';
import { StorefrontApi } from './storefront/storefront-api';
import { SalesApi } from './sales/sales-api';
import { ProductSalesScreen } from './sales/screens/product-sales';
import { SalesScreen } from './sales/screens/sales';
import { OfferScreen } from './offers/screens/offer';
import { ApiKeysScreen } from './api-keys/screens/api-keys';
import { CategoriesScreen } from './categories/screens/categories';
import { CourierScreen } from './couriers/screens/courier';
import { CouriersScreen } from './couriers/screens/couriers';
import { DeliveryScreen } from './delivery/screens/delivery';
import { ExportScreen } from './export/screens/export';
import { FraudChecksScreen } from './fraud-rule/screens/fraud-rule';
import { ListenerScreen } from './listener/screens/listener';
import { MenuScreen } from './menu/screens/menu';
import { SettingsScreen } from './menu/screens/settings';
import { PhoneNotificationsScreen } from './notify/screens/phone';
import { NotificationPrefsScreen } from './notify/screens/prefs';
import { PaymentMethodsScreen } from './pay-methods/screens/payment-methods';
import { AccountScreen } from './profile/screens/account';
import { SignInWaysScreen } from './profile/screens/sign-in-ways';
import { ShopDetailsScreen } from './shop-details/screens/shop-details';
import { ShopLinkScreen } from './shop-details/screens/shop-link';
import { SmsScreen } from './sms/screens/sms';
import { tabBarStyle } from './hub/ui/tab-bar';
import { PrintScreen } from './print/screens/print';
import { PrinterFindScreen } from './print/screens/printer-find';
import { PrinterPaperScreen } from './print/screens/printer-paper';
import { PrinterTestScreen } from './print/screens/printer-test';
import { TaxScreen } from './tax/screens/tax';
import { TeamRolesScreen } from './team/screens/roles';
import { TeamScreen } from './team/screens/team';
import { TutorialPlayScreen } from './tutorials/screens/play';
import { TutorialsScreen } from './tutorials/screens/tutorials';
import type { AppSession } from './session/app-session';
import { ShopHub } from './shop-hub';
import { StockApi } from './stock/stock-api';
import { StockCountScreen } from './stock/screens/count';
import { StockCheckScreen, StockCountsScreen } from './stock/screens/counts';
import { color, font } from './ui/theme';
import { FilesScreen } from './over-quota/files';
import { WebScreen } from './web/web-screen';

const Tab = createBottomTabNavigator<TabParams>();
const Stack = createNativeStackNavigator<RootParams>();

/** A tapped notification's target: the hub it belongs to and the path to open there. */
export interface Target {
  hub: HubId;
  path: string;
  /** Changes on every tap, so the same link tapped twice opens again. */
  at: number;
}

/** Photos (and a video) shared to "নতুন প্রোডাক্ট" (SH-15, SH-16), waiting until the shop's screens are up. */
export interface SharedForProduct {
  items: SharedItem[];
  at: number;
}

/** What another app shared for New order (SH-01, SH-14), waiting until the shop's screens are up. */
export interface SharedForOrder {
  text: string | null;
  shot: boolean;
  at: number;
}

/** A dashboard page over the tabs, for what isn't native yet (an order's payments, the stock, the plan…). */
function WebPage(props: { session: AppSession; onSignedOut: () => void }): React.JSX.Element {
  const route = useRoute<RouteProp<RootParams, 'Web'>>();
  const focused = useIsFocused();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.page, { paddingTop: insets.top }]}>
      <Bar />
      <WebScreen
        session={props.session}
        path={route.params.path}
        focused={focused}
        onSignedOut={props.onSignedOut}
      />
    </View>
  );
}

function Tabs(props: {
  session: AppSession;
  slug: string;
  badge: number;
  onSignedOut: () => void;
}): React.JSX.Element {
  const insets = useSafeAreaInsets();
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: color.onSurface,
        tabBarInactiveTintColor: color.onSurfaceVariant,
        tabBarStyle: tabBarStyle(insets.bottom),
        tabBarLabelStyle: styles.tabLabel,
        tabBarItemStyle: { paddingTop: 12 },
        tabBarBadgeStyle: styles.badge,
      }}
    >
      {HUBS.map((hub) => (
        <Tab.Screen
          key={hub.id}
          name={hub.id}
          options={{
            title: hub.words[currentLanguage()],
            ...(hub.id === 'orders' && props.badge > 0 ? { tabBarBadge: props.badge } : {}),
            tabBarIcon: ({ color: tint, focused }) => (
              <View style={[styles.pill, focused && styles.pillOn]}>
                <MaterialIcons
                  name={hub.icon}
                  size={24}
                  color={focused ? color.onSecondaryContainer : tint}
                />
              </View>
            ),
          }}
        >
          {() =>
            hub.id === 'home' ? (
              <HomeScreen />
            ) : hub.id === 'orders' ? (
              <OrdersScreen />
            ) : hub.id === 'money' ? (
              <WalletScreen />
            ) : hub.id === 'shop' ? (
              <ShopHub />
            ) : (
              <MenuScreen />
            )
          }
        </Tab.Screen>
      ))}
    </Tab.Navigator>
  );
}

/**
 * SELLER-APP-PLAN SA-11, SA-25: the five tabs with the dashboard's words. Home and Orders are native (PR B: C-11…C-37,
 * SH, G-23…G-27), with the order, New order, the bell and the chat over the tabs; Shop is native (PR C: D-01…D-18,
 * D-37, D-38, SH-15…SH-18), with a product, its form, the camera, a combo and its stock history over the tabs; the
 * shop's offers and stock are its sections, and the counts, an offer, the customers and the one search open over the
 * tabs (C2: D-19…D-31, G-39); Wallet is native with PR F (G-01…G-56: credits, plans, billing, paying Lytro), its
 * screens over the tabs; Menu is native with E1 (F-01…F-38, O-25…O-27, S-07), its settings over the tabs. A page not
 * yet native (E2's storefront, domain, Meta, the activity and the notices) opens over the tabs as the dashboard's.
 */
export function ShopTabs(props: {
  session: AppSession;
  slug: string;
  target: Target | null;
  shared: SharedForOrder | null;
  onSharedTaken: () => void;
  photos: SharedForProduct | null;
  onPhotosTaken: () => void;
  onSignedOut: () => void;
  /** E2: the menu's বদলান: the shop picker (C-08) with the person's shops. */
  onPickShop: (shops: { slug: string; shopName: string; role: 'owner' | 'staff' }[]) => void;
  /**
   * SHOP-LINK-CHANGE-DESIGN (SLC-15, "after a change the app reloads the shop"): `me` answered with another link for this
   * shop -- changed here, on the web, or by Lytro -- so the app moves to it: the session's shop (the SHOP header), the
   * dashboard's paths, the live line and the links it shares.
   */
  onMoved: (slug: string) => void;
}): React.JSX.Element {
  const navigation = useRef(createNavigationContainerRef<RootParams>()).current;
  const [ready, setReady] = useState(false);
  const api = useMemo(() => new HubApi(props.session.api), [props.session]);
  const billing = useMemo(() => new BillingApi(props.session.api), [props.session]);
  const account = useMemo(() => new AccountApi(props.session.api), [props.session]);
  const [notices, setNotices] = useState<NoticeSummary | null>(null);
  const [help, setHelp] = useState<HelpLine | null>(null);
  // C-91: the important notices already put to the seller since the app opened (the web's "once a sign-in").
  const [prompted, setPrompted] = useState<ReadonlySet<string>>(() => new Set());
  const catalogue = useMemo(() => new CatalogueApi(props.session.api), [props.session]);
  const stock = useMemo(() => new StockApi(props.session.api), [props.session]);
  const offers = useMemo(() => new OffersApi(props.session.api), [props.session]);
  const people = useMemo(() => new CustomersApi(props.session.api), [props.session]);
  const payments = useMemo(() => new PaymentsApi(props.session.api), [props.session]);
  const sales = useMemo(() => new SalesApi(props.session.api), [props.session]);
  const board = useMemo(() => new NoticesApi(props.session.api), [props.session]);
  const purchasing = useMemo(() => new PurchasingApi(props.session.api), [props.session]);
  const storefront = useMemo(() => new StorefrontApi(props.session.api), [props.session]);
  const meta = useMemo(() => new MetaApi(props.session.api), [props.session]);
  const [me, setMe] = useState<MeShop | null>(null);
  const [home, setHome] = useState<HomeView | null>(null);
  const [toast, setToast] = useState<ToastLine | null>(null);
  // The owner's fixes (item 3): Lytro's chat answer while the app is open, and when the chat last changed (Home's dot).
  const [chatAlert, setChatAlert] = useState<ChatAlert | null>(null);
  const [chatAt, setChatAt] = useState(0);
  const chatSeen = useCallback(() => {
    setChatAt(Date.now());
  }, []);
  useEffect(
    () =>
      chatAlerts.listen((alert) => {
        setChatAt(alert.at);
        if (!chatAlerts.chatOpen) setChatAlert(alert);
      }),
    [],
  );
  const {
    target,
    shared,
    onSharedTaken,
    photos,
    onPhotosTaken,
    slug,
    onSignedOut,
    onPickShop,
    onMoved,
  } = props;
  // The live orders (the owner, 2026-12-13): when an order was placed or changed, a new one arrived, the bell changed.
  const [liveAt, setLiveAt] = useState(0);
  const [arrivedAt, setArrivedAt] = useState(0);
  const [bellAt, setBellAt] = useState(0);
  // F-36: a language picked on the account redraws every screen that reads the hub, and the tabs' titles.
  const language = useLanguage();

  const reloadHome = useCallback(() => {
    api
      .home()
      .then(setHome)
      .catch(() => undefined);
  }, [api]);
  // Only the newest read of `me` counts: an older answer arriving late could name the link the shop just left.
  const meRound = useRef(0);
  const reloadMe = useCallback(() => {
    meRound.current += 1;
    const round = meRound.current;
    return api
      .me()
      .then((answer) => {
        if (round === meRound.current) setMe(answer);
        return answer;
      })
      .catch(() => null);
  }, [api]);
  useEffect(() => {
    void reloadMe();
    reloadHome();
  }, [reloadMe, reloadHome]);
  // SHOP-LINK-CHANGE-DESIGN: the shop's link as `me` answers it is the one the app uses; it is read again each time the
  // app comes to the front, so a change made elsewhere (the web, Lytro) reaches this phone at once.
  useEffect(() => {
    const now = me?.tenant?.slug;
    if (now !== undefined && now !== slug) onMoved(now);
  }, [me, slug, onMoved]);
  useEffect(() => {
    const front = AppState.addEventListener('change', (state) => {
      if (state === 'active') void reloadMe();
    });
    return () => {
      front.remove();
    };
  }, [reloadMe]);

  /**
   * The live orders (C-11d…C-11g): the shop's live connection while the app is in front, closed behind. A new order goes
   * onto Home's stack with the new-order sound (heard live, or by its push when the connection is down), a changed one
   * reads the stack and the lists again, the bell its count; each time the connection opens, what it may have missed is
   * read again. Opening the app clears the one new-orders notice.
   */
  useEffect(() => {
    const session = props.session;
    const live = new ShopLive(APP_HOST);
    const changed = (): void => {
      setLiveAt(Date.now());
      reloadHome();
    };
    const bell = (): void => {
      setBellAt(Date.now());
      void refreshBadge(session);
    };
    const arrived = (at: number): void => {
      setArrivedAt(at);
      changed();
      bell();
    };
    const front = (state: string): void => {
      if (state !== 'active') {
        live.close();
        newOrderAlerts.live = false;
        return;
      }
      void clearNewOrderNotices();
      live.connect(slug, {
        onOrderPlaced: () => {
          void ringNewOrder();
          arrived(Date.now());
        },
        onOrderChanged: changed,
        onBell: bell,
        onState: (connected) => {
          newOrderAlerts.live = connected;
          if (connected) {
            changed();
            bell();
          }
        },
      });
    };
    // Unknown only before Android says: the app is starting in front.
    front(AppState.currentState ?? 'active');
    const watching = AppState.addEventListener('change', front);
    const pushed = newOrderAlerts.listen(arrived);
    return () => {
      watching.remove();
      pushed();
      live.close();
      newOrderAlerts.live = false;
    };
  }, [slug, reloadHome, props.session]);
  // C-92: one watch for a newer Lytro on Play, for the shop's tabs to show.
  useEffect(() => {
    watchForUpdates();
  }, []);
  // C-95: back online, the shop's figures are read again ("নতুন তথ্য আনা হচ্ছে").
  const { round } = useNet();
  useEffect(() => {
    if (round === 0) return;
    void reloadMe();
    reloadHome();
  }, [round]);

  const suspended = me?.tenant?.suspended === true;
  // C-88, C-91: Lytro's notices, read again every minute as the web's shell does (a suspended shop reads none).
  useEffect(() => {
    if (suspended) {
      void account
        .helpLine()
        .then(setHelp)
        .catch(() => undefined);
      return undefined;
    }
    const read = (): void => {
      account
        .noticeSummary()
        .then(setNotices)
        .catch(() => undefined);
    };
    read();
    const every = setInterval(read, 60_000);
    return () => {
      clearInterval(every);
    };
  }, [account, suspended]);

  const hub: Hub = useMemo(
    () => ({
      api,
      billing,
      account,
      notices,
      catalogue,
      stock,
      offers,
      people,
      payments,
      sales,
      board,
      purchasing,
      storefront,
      meta,
      slug,
      me,
      reloadMe,
      viewer: {
        isOwner: me?.isOwner ?? false,
        permissions: me?.permissions ?? [],
        readOnly: me?.tenant?.state === 'read_only',
      },
      home,
      reloadHome,
      toast: (text, action) => {
        // C-98: a tap that saves at once, with no internet, says so with বন্ধ করুন (the sketch's snack).
        const close =
          text === hw('offlineTap') ? { label: hw('close'), onPress: () => undefined } : null;
        const shown = action ?? close;
        setToast({ text, ...(shown ? { action: shown } : {}), at: Date.now() });
      },
      client: props.session.api,
      signOut: () => {
        void props.session.signOut().then(onSignedOut);
      },
      pickShop: () => {
        onPickShop(me?.shops ?? []);
      },
      chatAt,
      chatSeen,
      liveAt,
      arrivedAt,
      bellAt,
    }),
    [
      api,
      billing,
      account,
      catalogue,
      stock,
      offers,
      people,
      payments,
      sales,
      board,
      purchasing,
      storefront,
      meta,
      notices,
      slug,
      me,
      reloadMe,
      home,
      reloadHome,
      props.session,
      onSignedOut,
      onPickShop,
      language,
      chatAt,
      chatSeen,
      liveAt,
      arrivedAt,
      bellAt,
    ],
  );

  // SA-8: a tapped alert opens where it leads: its native screen, or the dashboard's page over the tabs. An alert sent
  // after the shop's link changed elsewhere names the new link: `me` is read first, and once the app has moved to it
  // (onMoved) the alert opens in the shop's own screens (F-07 for the link's own notices, `/settings/shop`).
  useEffect(() => {
    if (!target || !ready) return undefined;
    const open = (): void => {
      goTo(navigation as unknown as NavigationProp<RootParams>, routeOf(slug, target.path));
    };
    const other = otherShopOf(slug, target.path);
    if (other === null) {
      open();
      return undefined;
    }
    let live = true;
    void reloadMe().then((answer) => {
      if (live && answer?.tenant?.slug !== other) open();
    });
    return () => {
      live = false;
    };
  }, [navigation, target, ready, slug]);

  // SH-03, SH-14: a shared message, or a chat screenshot, opens New order once the shop's screens are up.
  useEffect(() => {
    if (!shared || !ready) return;
    navigation.navigate('NewOrder', {
      ...(shared.text !== null ? { text: shared.text } : {}),
      ...(shared.shot ? { shot: true } : {}),
      at: shared.at,
    });
    onSharedTaken();
  }, [navigation, shared, ready, onSharedTaken]);

  const prompt = promptsLeft(notices, prompted);
  // SH-15, SH-16: shared photos open a new product with them, once the shop's screens are up (SH-18).
  useEffect(() => {
    if (!photos || !ready) return;
    navigation.navigate('ProductForm', { photos: photos.items, from: 'share', at: photos.at });
    onPhotosTaken();
  }, [navigation, photos, ready, onPhotosTaken]);

  return (
    <HubContext.Provider value={hub}>
      <NavigationContainer
        ref={navigation}
        onReady={() => {
          setReady(true);
        }}
      >
        <Stack.Navigator
          key={suspended ? 'suspended' : 'open'}
          initialRouteName={suspended ? 'Suspended' : 'Tabs'}
          screenOptions={{ headerShown: false, animation: 'slide_from_right' }}
        >
          <Stack.Screen name="Tabs">
            {() => (
              <Tabs
                session={props.session}
                slug={slug}
                badge={home?.orders?.toConfirm ?? 0}
                onSignedOut={props.onSignedOut}
              />
            )}
          </Stack.Screen>
          <Stack.Screen name="Order" component={OrderScreen} />
          <Stack.Screen
            name="NewOrder"
            component={NewOrderScreen}
            options={{ animation: 'slide_from_bottom' }}
          />
          <Stack.Screen name="EditOrder" component={EditOrderScreen} />
          <Stack.Screen name="Bell" component={BellScreen} />
          <Stack.Screen name="Chat" component={ChatScreen} />
          <Stack.Screen name="Incomplete" component={IncompleteScreen} />
          {/* PLAY-RELEASE-PLAN §2: the Play build has the plan's status (PL-02, PL-08) and no way to pay Lytro. */}
          <Stack.Screen name="Plans" component={canBuy() ? PlansScreen : PlanStatusScreen} />
          <Stack.Screen name="Billing" component={BillingScreen} />
          <Stack.Screen name="BillingPayment" component={BillingPaymentScreen} />
          <Stack.Screen name="Usage" component={UsageScreen} />
          <Stack.Screen name="Files" component={FilesScreen} />
          <Stack.Screen name="Addons" component={AddonsScreen} />
          <Stack.Screen name="Invoices" component={InvoicesScreen} />
          {canBuy() ? <Stack.Screen name="Pay" component={PayScreen} /> : null}
          <Stack.Screen name="Suspended">
            {() => (
              <SuspendedScreen
                help={help}
                onCredits={() => {
                  navigation.navigate('Credits');
                }}
                onSignOut={() => {
                  void props.session.signOut().then(props.onSignedOut);
                }}
              />
            )}
          </Stack.Screen>
          <Stack.Screen name="Credits" component={WalletScreen} />
          <Stack.Screen name="Product" component={ProductScreen} />
          <Stack.Screen name="ProductForm" component={ProductFormScreen} />
          <Stack.Screen
            name="Camera"
            component={CameraScreen}
            options={{ animation: 'slide_from_bottom' }}
          />
          <Stack.Screen name="Combo" component={ComboScreen} />
          <Stack.Screen name="StockHistory" component={StockHistoryScreen} />
          <Stack.Screen name="StockCount" component={StockCountScreen} />
          <Stack.Screen name="StockCounts" component={StockCountsScreen} />
          <Stack.Screen name="StockCheck" component={StockCheckScreen} />
          <Stack.Screen name="Offer" component={OfferScreen} />
          <Stack.Screen name="Customers" component={CustomersScreen} />
          <Stack.Screen name="Customer" component={CustomerScreen} />
          <Stack.Screen name="Search" component={SearchScreen} options={{ animation: 'fade' }} />
          {/* E1: the menu's settings (F-02…F-38, O-25…O-27, S-07). */}
          <Stack.Screen name="Settings" component={SettingsScreen} />
          <Stack.Screen name="Team" component={TeamScreen} />
          <Stack.Screen name="TeamRoles" component={TeamRolesScreen} />
          <Stack.Screen name="ShopDetails" component={ShopDetailsScreen} />
          <Stack.Screen name="ShopLink" component={ShopLinkScreen} />
          <Stack.Screen name="Couriers" component={CouriersScreen} />
          <Stack.Screen name="Courier" component={CourierScreen} />
          <Stack.Screen name="PaymentMethods" component={PaymentMethodsScreen} />
          <Stack.Screen name="Sms" component={SmsScreen} />
          <Stack.Screen name="NotificationPrefs" component={NotificationPrefsScreen} />
          <Stack.Screen name="PhoneNotifications" component={PhoneNotificationsScreen} />
          <Stack.Screen name="FraudChecks" component={FraudChecksScreen} />
          <Stack.Screen name="Tax" component={TaxScreen} />
          <Stack.Screen name="Delivery" component={DeliveryScreen} />
          <Stack.Screen name="Categories" component={CategoriesScreen} />
          <Stack.Screen name="Listener" component={ListenerScreen} />
          <Stack.Screen name="ApiKeys" component={ApiKeysScreen} />
          <Stack.Screen name="Export" component={ExportScreen} />
          <Stack.Screen name="Tutorials" component={TutorialsScreen} />
          <Stack.Screen
            name="TutorialPlay"
            component={TutorialPlayScreen}
            options={{ animation: 'fade' }}
          />
          <Stack.Screen name="Account" component={AccountScreen} />
          <Stack.Screen name="AccountDelete" component={AccountDeleteScreen} />
          <Stack.Screen name="SignInWays" component={SignInWaysScreen} />
          {/* PR D: the shoppers' payments, sales, Lytro's notices and the activity log. */}
          <Stack.Screen name="Payments" component={PaymentsScreen} />
          <Stack.Screen name="Payment" component={PaymentScreen} />
          <Stack.Screen name="Receipt" component={ReceiptScreen} />
          <Stack.Screen name="Payouts" component={PayoutsScreen} />
          <Stack.Screen name="Payout" component={PayoutScreen} />
          <Stack.Screen name="Sales" component={SalesScreen} />
          <Stack.Screen name="ProductSales" component={ProductSalesScreen} />
          <Stack.Screen name="Notices" component={NoticesScreen} />
          <Stack.Screen name="Notice" component={NoticeScreen} />
          <Stack.Screen name="Activity" component={ActivityScreen} />
          <Stack.Screen name="Purchase" component={PurchaseScreen} />
          <Stack.Screen name="Suppliers" component={SuppliersScreen} />
          <Stack.Screen name="StockValue" component={StockValueScreen} />
          <Stack.Screen name="Expiring" component={ExpiringScreen} />
          {/* Label printing (SA-12, SA-21): C-23, C-24, C-57; C-54…C-56. */}
          <Stack.Screen name="Print" component={PrintScreen} />
          <Stack.Screen name="PrinterFind" component={PrinterFindScreen} />
          <Stack.Screen name="PrinterPaper" component={PrinterPaperScreen} />
          <Stack.Screen name="PrinterTest" component={PrinterTestScreen} />
          <Stack.Screen name="Storefront" component={StorefrontScreen} />
          <Stack.Screen name="StorefrontDesign" component={DesignScreen} />
          <Stack.Screen name="StorefrontThemes" component={ThemesScreen} />
          <Stack.Screen name="StorefrontDomain" component={DomainScreen} />
          <Stack.Screen name="StorefrontProductOrder" component={ProductOrderScreen} />
          <Stack.Screen name="Brand" component={BrandScreen} />
          <Stack.Screen name="Meta" component={MetaScreen} />
          <Stack.Screen name="Web">
            {() => <WebPage session={props.session} onSignedOut={props.onSignedOut} />}
          </Stack.Screen>
        </Stack.Navigator>
      </NavigationContainer>
      {prompt && ready && !suspended ? (
        <NoticePrompt
          notice={prompt.notice}
          n={prompt.n}
          t={prompt.t}
          onRead={() => {
            setPrompted((was) => new Set([...was, prompt.notice.id]));
            // PR D: the notice opens natively (E-15).
            navigation.navigate('Notice', { id: prompt.notice.id });
          }}
          onLater={() => {
            void account
              .dismissNotice(prompt.notice.id)
              .catch(() => undefined)
              .finally(() => {
                setPrompted((was) => new Set([...was, prompt.notice.id]));
              });
          }}
        />
      ) : null}
      <Toast toast={toast} bottom={104} />
      {/* OQ-S1, OQ-S4: an upload outside a product past the plan's storage asks here, from any screen. */}
      {ready ? <StorageAskHost go={limitGoOf(navigation)} /> : null}
      {ready ? (
        <ChatBanner
          alert={chatAlert}
          onOpen={(alert) => {
            // Opened from the app's banner: the same answer leaves the phone's list too.
            void Notifications.dismissNotificationAsync(alert.id).catch(() => undefined);
            navigation.navigate('Chat');
          }}
        />
      ) : null}
    </HubContext.Provider>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.surface },
  tabLabel: { fontFamily: font.medium, fontSize: 12, marginTop: 4 },
  pill: { width: 64, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  pillOn: { backgroundColor: color.secondaryContainer },
  badge: { backgroundColor: color.error, fontSize: 11, minWidth: 16, height: 16, lineHeight: 16 },
});
