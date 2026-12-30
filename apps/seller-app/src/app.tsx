import { MaterialIcons } from '@expo/vector-icons';
import NetInfo from '@react-native-community/netinfo';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { Text } from './ui/text';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  onShare,
  publishShareTargets,
  takeLaunchShare,
  type SharePayload,
} from '../modules/lytro-share/src';
import { APP_VERSION, PREVIEW } from './config';
import { hubOfPath } from './lib/hubs';
import { NetProvider } from './lib/net';
import { previewIdOf } from './lib/preview-link';
import { shareRoute, sharedItems } from './lib/share-route';
import { shopPathOf } from './lib/shop-path';
import { isOlderThan } from './lib/version';
import { cw } from './catalogue/words';
import { t } from './i18n';
import {
  askForPush,
  makeChannels,
  pathOfResponse,
  pushPermission,
  refreshBadge,
  registerPhone,
} from './push/push';
import { PreviewScreen } from './screens/preview';
import { NotifyScreen, UpdateScreen } from './screens/simple-screens';
import { SignInScreen } from './screens/sign-in';
import { ForgotFlow } from './screens/sign-in/forgot';
import { Handover, type HandoverWelcome } from './screens/sign-in/handover';
import { NewPassword, type NewPasswordFor } from './screens/sign-in/new-password';
import { ShopPickerScreen } from './screens/sign-in/shops';
import { StaffSignIn } from './screens/sign-in/staff';
import { SplashScreen } from './screens/splash';
import { moveDraft } from './stock/draft';
import { session, type Me, type SignedIn } from './session/app-session';
import { ShopTabs, type SharedForOrder, type SharedForProduct, type Target } from './shop-tabs';
import { loadLanguage } from './ui/brand-bar';
import { color, typeStyle, ui } from './ui/theme';
import { WebScreen } from './web/web-screen';

const NOTIFY_ASKED_KEY = 'lytro.notify-asked';

type Phase =
  | { kind: 'boot' }
  | { kind: 'signed-out' }
  | { kind: 'update' }
  /** A dashboard page inside the app until a shop opens: sign-up's steps (create shop, password, the shop type, the tour). */
  | { kind: 'web'; path: string }
  // E2: the staff sign-in (G-34), the password reset (C-06), a new password (G-35, G-36) and a shop Lytro set up (C-09, C-10).
  | { kind: 'staff' }
  | { kind: 'forgot' }
  | { kind: 'password'; for: NewPasswordFor }
  | { kind: 'handover'; welcome: HandoverWelcome }
  /** C-08; `from` is the shop the menu's বদলান opened it in, to go back to. */
  | { kind: 'pick'; shops: Me['shops']; from?: string }
  | { kind: 'notify'; slug: string }
  | { kind: 'shop'; slug: string };

/**
 * SELLER-APP-PLAN §5 SA.3, the app frame: sign-in, the shop and its five tabs, push, the lowest version (SA-16) and the
 * offline bar (SA-17). Each tab is the dashboard's own page until its native screens land.
 */
export function App(): React.JSX.Element {
  const [phase, setPhase] = useState<Phase>({ kind: 'boot' });
  const [online, setOnline] = useState(true);
  const [target, setTarget] = useState<Target | null>(null);
  // SH-18: a share waits through sign-in and opens once the shop does.
  const [shared, setShared] = useState<SharePayload | null>(() => takeLaunchShare());

  const openShop = useCallback(async (slug: string): Promise<void> => {
    await session.chooseShop(slug);
    void registerPhone(session);
    void refreshBadge(session);
    const asked = await SecureStore.getItemAsync(NOTIFY_ASKED_KEY);
    if (asked === null && (await pushPermission()) === 'undetermined') {
      setPhase({ kind: 'notify', slug });
    } else {
      setPhase({ kind: 'shop', slug });
    }
  }, []);

  const boot = useCallback(async (): Promise<void> => {
    await loadLanguage();
    await session.load();
    await makeChannels();
    if (session.csrfToken === null) {
      setPhase({ kind: 'signed-out' });
      return;
    }
    let me: Me | null;
    try {
      me = await session.me();
    } catch {
      // Offline: the last shop opens, and its pages say they are offline.
      if (session.shopSlug !== null) setPhase({ kind: 'shop', slug: session.shopSlug });
      else setPhase({ kind: 'signed-out' });
      return;
    }
    if (me === null) {
      await session.forget();
      setPhase({ kind: 'signed-out' });
      return;
    }
    if (isOlderThan(APP_VERSION, me.sellerApp?.minVersion)) {
      setPhase({ kind: 'update' });
      return;
    }
    // SHOP-LINK-CHANGE-DESIGN: a shop whose link changed elsewhere is still found by the link kept here (the server
    // answers `tenant` with its link now), and its running count follows it.
    const keptSlug = session.shopSlug;
    const kept =
      me.shops.find((shop) => shop.slug === keptSlug) ??
      me.shops.find((shop) => shop.slug === me.tenant?.slug);
    if (kept && keptSlug !== null && kept.slug !== keptSlug)
      await moveDraft(keptSlug, kept.slug).catch(() => undefined);
    if (kept) await openShop(kept.slug);
    else if (me.shops.length === 1 && me.shops[0]) await openShop(me.shops[0].slug);
    else if (me.shops.length === 0) setPhase({ kind: 'web', path: '/create-shop' });
    else setPhase({ kind: 'pick', shops: me.shops });
  }, [openShop]);

  /**
   * SHOP-LINK-CHANGE-DESIGN (SLC-15): the shop's link changed -- here, on the web or by Lytro -- and `me` says so: the
   * session's shop (the SHOP header every call sends) and every path built from it follow, the screens staying where they
   * are; a running count moves with it.
   */
  const moved = useCallback((slug: string): void => {
    const from = session.shopSlug;
    if (from !== null && from !== slug) void moveDraft(from, slug).catch(() => undefined);
    void session.chooseShop(slug).then(() => {
      setPhase((now) => (now.kind === 'shop' ? { kind: 'shop', slug } : now));
    });
  }, []);

  const signedOut = useCallback(() => {
    void session.forget().then(() => {
      setPhase({ kind: 'signed-out' });
    });
  }, []);

  useEffect(() => {
    void boot();
  }, [boot]);

  useEffect(() => {
    const off = NetInfo.addEventListener((state) => {
      setOnline(state.isConnected !== false);
    });
    const foreground = AppState.addEventListener('change', (state) => {
      if (state === 'active' && session.csrfToken !== null) void refreshBadge(session);
    });
    return () => {
      off();
      foreground.remove();
    };
  }, []);

  // SELLER-APP-DESIGN §7e: Direct Share's two targets, and a share that arrives while the app is open.
  useEffect(() => {
    publishShareTargets('নতুন অর্ডার', 'নতুন প্রোডাক্ট');
    return onShare(setShared);
  }, []);

  const shopSlug = phase.kind === 'shop' ? phase.slug : null;
  // PR B: a message (SH-03) or a chat screenshot shared to "নতুন অর্ডার" (SH-14) goes to the native New order, which
  // takes it once its screens are up; links and photos go where shareRoute says.
  const [forOrder, setForOrder] = useState<SharedForOrder | null>(null);
  const [forProduct, setForProduct] = useState<SharedForProduct | null>(null);
  useEffect(() => {
    if (shared === null || shopSlug === null) return;
    if (shared.kind === 'text') {
      setForOrder({ text: shared.text, shot: false, at: Date.now() });
    } else if (shared.kind === 'images' && shared.target === 'share_new_order') {
      setForOrder({ text: null, shot: true, at: Date.now() });
    } else if (shared.kind === 'images') {
      // PR C (SH-15, SH-16): photos, and a video among them, start a new product.
      setForProduct({ items: sharedItems(shared), at: Date.now() });
    } else {
      const route = shareRoute(shopSlug, shared);
      if (route) setTarget({ ...route, at: Date.now() });
    }
    setShared(null);
  }, [shared, shopSlug]);
  const takenForOrder = useCallback(() => {
    setForOrder(null);
  }, []);
  const takenForProduct = useCallback(() => {
    setForProduct(null);
  }, []);

  // SA-8: a tapped alert opens where it leads, in the tab it belongs to.
  useEffect(() => {
    const listener = Notifications.addNotificationResponseReceivedListener((response) => {
      const path = pathOfResponse(response);
      const slug = session.shopSlug;
      if (path === null || slug === null) return;
      setTarget({ hub: hubOfPath(slug, path) ?? 'home', path, at: Date.now() });
    });
    return () => {
      listener.remove();
    };
  }, []);

  /**
   * E2: a session that must set a password (a reset, an owner's reset of a staff member, a shop Lytro set up): a shop
   * Lytro set up welcomes its seller and takes the terms (C-09, C-10, CS-8; GET /setup/welcome answers 404 for any
   * other), else the new password (G-36).
   */
  const mustSetPassword = useCallback(async (): Promise<void> => {
    const welcome = await session.api.get<HandoverWelcome>('/setup/welcome').catch(() => null);
    if (welcome?.termsOwed === true) setPhase({ kind: 'handover', welcome });
    else setPhase({ kind: 'password', for: 'reset' });
  }, []);

  const reboot = useCallback(() => {
    setPhase({ kind: 'boot' });
    void boot();
  }, [boot]);

  const onSignedIn = (answer: SignedIn): void => {
    if (answer.next === 'create-shop' || answer.next === 'verify-phone') {
      setPhase({ kind: 'web', path: '/create-shop' });
    } else if (answer.next === 'set-password') {
      void mustSetPassword();
    } else {
      reboot();
    }
  };

  const toSignIn = useCallback(() => {
    setPhase({ kind: 'signed-out' });
  }, []);

  let screen: React.JSX.Element;
  switch (phase.kind) {
    case 'boot':
      screen = <SplashScreen />;
      break;
    case 'signed-out':
      screen = (
        <SignInScreen
          session={session}
          onSignedIn={onSignedIn}
          onWebPage={(path) => {
            // E2: the staff sign-in and the password reset are native now.
            if (path === '/staff-sign-in') setPhase({ kind: 'staff' });
            else if (path === '/forgot-password') setPhase({ kind: 'forgot' });
            else setPhase({ kind: 'web', path });
          }}
        />
      );
      break;
    case 'update':
      screen = <UpdateScreen />;
      break;
    case 'staff':
      screen = (
        <StaffSignIn
          session={session}
          onBack={toSignIn}
          onSignedIn={(answer) => {
            if (answer.next === 'set-password') setPhase({ kind: 'password', for: 'staff' });
            else reboot();
          }}
        />
      );
      break;
    case 'forgot':
      screen = (
        <ForgotFlow
          session={session}
          onBack={toSignIn}
          onVerified={() => {
            void mustSetPassword();
          }}
        />
      );
      break;
    case 'password':
      screen = (
        <NewPassword
          session={session}
          for={phase.for}
          onDone={reboot}
          // G-35 has no way back: the shop opens only with the member's own password.
          {...(phase.for === 'reset' ? { onBack: signedOut } : {})}
        />
      );
      break;
    case 'handover':
      screen = (
        <Handover session={session} welcome={phase.welcome} onDone={reboot} onBack={signedOut} />
      );
      break;
    case 'web':
      screen = (
        <SafeAreaView style={ui.screen} edges={['top']}>
          <WebScreen
            session={session}
            path={phase.path}
            onSignedOut={signedOut}
            onPath={(path) => {
              const slug = shopPathOf(path);
              if (slug !== null) void openShop(slug);
            }}
          />
        </SafeAreaView>
      );
      break;
    case 'pick':
      screen = (
        <ShopPickerScreen
          shops={phase.shops}
          onPick={(slug) => {
            void openShop(slug);
          }}
          {...(phase.from === undefined
            ? {}
            : {
                onBack: () => {
                  if (phase.from !== undefined) setPhase({ kind: 'shop', slug: phase.from });
                },
              })}
        />
      );
      break;
    case 'notify': {
      const { slug } = phase;
      const done = (): void => {
        void SecureStore.setItemAsync(NOTIFY_ASKED_KEY, '1');
        setPhase({ kind: 'shop', slug });
      };
      screen = (
        <NotifyScreen
          onTurnOn={() => {
            void askForPush(session).finally(done);
          }}
          onLater={done}
        />
      );
      break;
    }
    case 'shop':
      screen = (
        <View style={ui.screen}>
          <ShopTabs
            session={session}
            slug={phase.slug}
            target={target}
            shared={forOrder}
            onSharedTaken={takenForOrder}
            photos={forProduct}
            onPhotosTaken={takenForProduct}
            onSignedOut={signedOut}
            onPickShop={(shops) => {
              setPhase({ kind: 'pick', shops, from: phase.slug });
            }}
            onMoved={moved}
          />
        </View>
      );
      break;
  }

  // LYTRO_PREVIEW builds only: lytro://preview/<screen> shows one screen with the sketch's values (compare/).
  const previewId = PREVIEW && shared?.kind === 'link' ? previewIdOf(shared.link) : null;
  // Keyed by the screen, so each opens fresh rather than reusing the last one's views.
  if (previewId !== null) screen = <PreviewScreen key={previewId} id={previewId} />;

  // C-94…C-97: a shop's pages draw no internet's bar under their own header; elsewhere (sign-in, the steps before a
  // shop) the app's one bar at the top says it.
  const inShop = phase.kind === 'shop' && previewId === null;
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      {online || previewId !== null || inShop ? null : (
        <SafeAreaView edges={['top']} style={styles.offline}>
          <Text style={styles.offlineText}>{t('offline')}</Text>
        </SafeAreaView>
      )}
      <NetProvider online={online} pageBars={inShop}>
        {screen}
      </NetProvider>
      {phase.kind === 'signed-out' && shared !== null && shared.kind !== 'link' ? (
        // SH-18: signed out, the share waits; a line says where it will be once signed in.
        <SafeAreaView edges={['top']} style={styles.waits} pointerEvents="none">
          <View style={styles.waitsBox}>
            <MaterialIcons name="info-outline" size={20} color={color.onNotice} />
            <Text style={styles.waitsText}>
              {shared.kind === 'text' || shared.target === 'share_new_order'
                ? cw('waitsOrder')
                : cw('waitsProduct')}
            </Text>
          </View>
        </SafeAreaView>
      ) : null}
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  offline: { backgroundColor: color.notice, paddingHorizontal: 16, paddingBottom: 8 },
  offlineText: { ...typeStyle(14), color: color.onNotice },
  waits: { position: 'absolute', top: 0, left: 12, right: 12 },
  waitsBox: {
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: '#fff4d6',
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
    elevation: 2,
  },
  waitsText: { ...typeStyle(13), color: color.onNotice, flex: 1 },
});
