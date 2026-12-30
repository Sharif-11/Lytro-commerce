import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation, useMatches, useNavigate, useRouter } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Permission, TenantState } from '@lytronix/validators';
import { ApiClientError, errorMessage } from '@lytronix/api-client';
import { ErrorBanner } from '@lytronix/ui';
import { useHome } from '@/api/home';
import { useNoticeSummary } from '@/api/notices';
import { useMe, useSignOut } from '@/api/me';
import { OnboardingFrame } from '@/components/onboarding/frame';
import { Button } from '@/components/ui/button';
import { buttonClass } from '@/components/ui/classes';
import { ToastStack } from '@/components/ui/toast';
import { StorageAskSheet } from '@/components/storage-ask-sheet';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { useRefusedSaving } from '@/hooks/use-saving-paused';
import { useToast } from '@/hooks/use-toast';
import { connectionSignal } from '@/lib/connection';
import { withShopInPath } from '@/session/shop-of-path';
import { tenantSession } from '@/session/tenant-session';
import type { MeResponse, MeTenant } from '@/types/me';
import { AppBar } from './app-bar';
import { DeskHeader } from './desk-header';
import { allows, hasPlusActions, hubOf, SEARCH_NEEDS, sectionOf, type Viewer } from './hubs';
import { PlusMenu } from './plus-menu';
import { useBrandTheme } from './brand-theme';
import { Rail } from './rail';
import type { ScreenMeta } from './route-meta';
import { ShellContext, type ShellState } from './shell-context';
import { LegacyPage } from './shell-page';
import { SideColumn } from './side-column';
import { TabBar } from './tab-bar';
import { LeadTo } from './lead-to';
import { NetBar } from './net-bar';
import { Splash } from './splash';
import { useShopManifest } from './use-shop-manifest';
import { useIphoneAppNotify } from '@/views/welcome/iphone-app-notify';
import { NotificationAlerts } from '@/views/notifications/notification-alerts';
import { ChatLauncher } from '@/views/chat/chat-launcher';
import { ShopLive } from './shop-live';
import { TutorialPlayerProvider } from '@/views/tutorials/player-context';
import { Unavailable } from '@/views/unavailable';
import { ImportantPrompt, NoticeBands } from '@/views/notices/notice-bands';

interface AppShellProps {
  slug: string;
  children: ReactNode;
}

/**
 * The container for every screen under /<slug> (ENGINEERING-STANDARDS §2a), and the one place in this subtree that
 * reads /me. It checks the path's slug against the person's shop (TEN-31: a stranger's slug and an unknown one get
 * the same not-found), renders the lifecycle exits (staff of an offline shop, a suspended owner, LIF-11, LIF-24) and
 * otherwise the shell around the page (TENANT-DASHBOARD-DESIGN §4). A path naming the shop by an old link still working
 * (SHOP-LINK-CHANGE-DESIGN SLC-15) moves to the shop's link, the rest of the path and the query kept.
 */
export function AppShell({ slug: pathSlug, children }: AppShellProps): React.JSX.Element {
  const { t } = useTranslation();
  const location = useLocation();
  const matches = useMatches();
  const router = useRouter();
  const me = useMe();
  const signOut = useSignOut();
  const tenant = me.data?.tenant ?? null;
  // TEN-31, SLC-15: /me, asked about this path's slug, answered with the shop's own -- an old link still working. The
  // page shows under the shop's slug at once (nothing remounts) while the address moves to it.
  const moved =
    tenant !== null && tenant.slug !== pathSlug && tenantSession.shopMeAskedFor() === pathSlug;
  const slug = moved ? tenant.slug : pathSlug;
  const current = tenant?.slug ?? null;
  useEffect(() => {
    if (!moved || current === null) return;
    const here = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    router.history.replace(withShopInPath(here, current));
  }, [moved, current, router]);

  useDocumentTitle(tenant ? `${tenant.shopName} · Lytro` : null);
  // BRN-02: the shop's identity while it shows, on this shop's screens only.
  useBrandTheme(tenant?.slug === slug ? tenant.brand : null);

  // Loading (Fixes · UI/UX batch 2): the splash index.html showed while the code loaded stays until the shop is read.
  if (me.isLoading) return <Splash />;

  // AUTH-22, LIF-11: staff on a locked, archived or suspended shop are refused by /me itself.
  if (me.isError && me.error instanceof ApiClientError && me.error.code === 'tenant_offline') {
    return (
      <OnboardingFrame title={t('shop.offline.title')} lead={t('shop.offline.lead')}>
        <Button
          tone="outline"
          wide
          busy={signOut.isPending}
          onClick={() => {
            signOut.mutate();
          }}
        >
          {t('common.signOut')}
        </Button>
      </OnboardingFrame>
    );
  }

  if (me.isError || !me.data) {
    return (
      <div className="p-6">
        <ErrorBanner message={errorMessage(me.error, t)} />
      </div>
    );
  }

  if (!tenant || tenant.slug !== slug) {
    return (
      <OnboardingFrame title={t('shop.notFound.title')} lead={t('shop.notFound.lead')}>
        <Link to="/shops" className={buttonClass('outline', 'md', true)}>
          {t('shop.notFound.goToMyShop')}
        </Link>
      </OnboardingFrame>
    );
  }

  // LIF-24 (TENANT-DASHBOARD-DESIGN §7.20): a suspended shop's owner sees Unavailable, with no reason, and may still
  // open Balance to settle what is owed; nothing else.
  if (tenant.suspended) {
    return (
      <BareShell slug={slug} me={me.data} tenant={tenant}>
        {location.pathname.endsWith('/balance') ? children : <Unavailable />}
      </BareShell>
    );
  }

  // LIF-11/12: a locked or archived shop has one page, Renew, without the shell; any other path leads there. NTC-07
  // (Part 37's `p37-locked`): its owner still reads Lytro's notices, an archived shop's urgent ones only.
  if (tenant.state === TenantState.Locked || tenant.state === TenantState.Archived) {
    const onBoard = /\/notices(\/[^/]+)?\/?$/.test(location.pathname) && me.data.isOwner;
    if (!location.pathname.endsWith('/renew') && !onBoard) {
      return <LeadTo slug={slug} page="renew" />;
    }
    return (
      <BareShell slug={slug} me={me.data} tenant={tenant}>
        {children}
      </BareShell>
    );
  }

  // ONBOARDING-FLOW-DESIGN §7.6: the shop-first tour fills the screen, with no bars around it.
  if (matches.some((match) => match.staticData.bare === true)) {
    return (
      <BareShell slug={slug} me={me.data} tenant={tenant}>
        {children}
      </BareShell>
    );
  }

  return (
    <ShellFrame slug={slug} me={me.data} tenant={tenant}>
      {children}
    </ShellFrame>
  );
}

/**
 * The shop and the person for a page without the shell (Renew, Unavailable, a suspended owner's Balance): the same
 * context a shell page reads, and its toasts, with no bars around it.
 */
function BareShell({
  slug,
  me,
  tenant,
  children,
}: {
  slug: string;
  me: MeResponse;
  tenant: MeTenant;
  children: ReactNode;
}): React.JSX.Element {
  const toast = useToast();
  const refusedSaving = useRefusedSaving();
  const shell: ShellState = {
    slug,
    tenant,
    viewer: { isOwner: me.isOwner, permissions: me.permissions },
    personName: me.name,
    signIn: me.signIn,
    staffPhone: me.phone,
    emailBounced: me.emailBounced ?? false,
    setup: me.setup ?? null,
    // A page without the shell reads no notices, so only a refused save says changes can't be saved.
    savingPaused: refusedSaving,
    limitedMode: false,
    showsBanners: false,
    roles: me.roles,
    screen: undefined,
    counts: { stock: null, billing: null, orders: null, notices: null },
    showToast: toast.show,
    openPlus: () => undefined,
    recordTitle: null,
    setRecordTitle: () => undefined,
  };
  return (
    <ShellContext.Provider value={shell}>
      {children}
      <ToastStack toasts={toast.toasts} onDismiss={toast.dismiss} />
    </ShellContext.Provider>
  );
}

/** Whether this person may open the screen: its section's rule, its hub's for a hub without sections, its own. */
function mayOpen(screen: ScreenMeta, viewer: Viewer): boolean {
  if (screen.needs && !allows(viewer, screen.needs)) return false;
  if (screen.section) return allows(viewer, sectionOf(screen.section).anyOf);
  const hub = hubOf(screen.hub);
  return hub.sections.length > 0 || allows(viewer, hub.anyOf);
}

interface ShellFrameProps {
  slug: string;
  me: MeResponse;
  tenant: MeTenant;
  children: ReactNode;
}

/**
 * The shell (TENANT-DASHBOARD-DESIGN §4, the prototype's `.shell`): under 1024 px the app bar over the page and the
 * tab bar under it; from 1024 px the rail, the header and, from 1280 px, the side column. The page scrolls inside it.
 */
function ShellFrame({ slug, me, tenant, children }: ShellFrameProps): React.JSX.Element {
  const { t } = useTranslation('shell');
  const navigate = useNavigate();
  const matches = useMatches();
  const screen = [...matches].reverse().find((match) => match.staticData.screen)?.staticData.screen;
  const viewer: Viewer = { isOwner: me.isOwner, permissions: me.permissions };
  const home = useHome();
  // NTC-03, NTC-04, NTC-14: what every page shows of Lytro's notices, for whoever may read them.
  const notices = useNoticeSummary({ enabled: allows(viewer, [Permission.NoticesRead]) });
  // D9-14, DAT-38 (Slice 9.9): the server's word on saving and on limited mode comes with the summary, read every minute;
  // a save refused for it says so at once.
  const refusedSaving = useRefusedSaving();
  const toast = useToast();
  const [plusOpen, setPlusOpen] = useState(false);
  const [recordTitle, setRecordTitle] = useState<string | null>(null);
  useShopManifest(slug);
  // ONBOARDING-FLOW-DESIGN §7.7, K on an iPhone: the home-screen app's first opening asks once for order notifications.
  useIphoneAppNotify(slug);

  // §9: a deep link to a section this person may not open lands on Home, with a word on why.
  const allowed = screen ? mayOpen(screen, viewer) : true;
  const showToast = toast.show;
  // Item 1.1 (the prototype's `ux-offline-tap`): a change tapped while the connection was gone says so.
  useEffect(
    () =>
      connectionSignal.subscribe(() => {
        showToast(t('ux2.tapOff'), { tone: 'error' });
      }),
    [showToast, t],
  );
  // PAYMENT-PAGE-DESIGN §8: back from the payment page. What it says proves nothing; the screens read the truth, and this only says thanks.
  useEffect(() => {
    const address = new URL(window.location.href);
    if (!address.searchParams.has('session_id')) return;
    const status = address.searchParams.get('status');
    if (status === 'verified') showToast(t('paidOnPage'));
    // TRUST-FIRST-PAYMENTS (sketch D1): a plan or add-on turned on at its TrxID, still being checked.
    if (status === 'trusted') showToast(t('trustedOnPage'));
    if (status === 'trusted-addon') showToast(t('trustedAddonOnPage'));
    for (const name of ['session_id', 'status', 'tracking_id']) address.searchParams.delete(name);
    window.history.replaceState(window.history.state, '', address.toString());
  }, [showToast, t]);
  useEffect(() => {
    if (allowed) return;
    showToast(t('noAccess'));
    void navigate({ to: '/$shop', params: { shop: slug }, replace: true });
  }, [allowed, navigate, showToast, slug, t]);

  const stock = home.data?.stock ? home.data.stock.low + home.data.stock.out : null;
  const shell: ShellState = {
    slug,
    tenant,
    viewer,
    personName: me.name,
    signIn: me.signIn,
    staffPhone: me.phone,
    emailBounced: me.emailBounced ?? false,
    setup: me.setup ?? null,
    savingPaused: refusedSaving || notices.data?.savingPaused === true,
    limitedMode: notices.data?.limitedMode === true,
    showsBanners: true,
    roles: me.roles,
    screen,
    counts: {
      stock,
      billing: home.data?.paymentNeedingYou ? 1 : null,
      orders: home.data?.orders?.toConfirm || null,
      notices: notices.data?.unread || null,
    },
    showToast,
    openPlus: () => {
      setPlusOpen(true);
    },
    recordTitle,
    setRecordTitle,
  };
  const canSearch = allows(viewer, SEARCH_NEEDS);
  const canAdd = hasPlusActions(viewer);

  return (
    <ShellContext.Provider value={shell}>
      {/* The live orders (2026-12-13): the tab's live connection, for its orders, bell and chat. */}
      <ShopLive>
        {/* §7.49: Lytro's own tutorial player, over any screen a row, a chip or Menu opens it from. */}
        <TutorialPlayerProvider>
          {/* Item 1.2: the shell is fixed to the screen, so the page scrolls inside `main` and the tab bar never moves with it,
          on a browser without dynamic viewport units too, and whatever the browser's own bars do. */}
          <div className="fixed inset-0 flex flex-col overflow-hidden bg-page font-ui text-[14px] leading-[1.45] text-fg">
            <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
              <Rail />
              <SideColumn />
              <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                <AppBar canSearch={canSearch} canAdd={canAdd} />
                <DeskHeader canSearch={canSearch} canAdd={canAdd} />
                <NoticeBands summary={notices.data} />
                <NetBar />
                <NotificationAlerts />
                <main className="min-h-0 flex-1 overflow-auto [-webkit-overflow-scrolling:touch]">
                  {screen?.legacy ? <LegacyPage>{children}</LegacyPage> : allowed ? children : null}
                </main>
                <TabBar />
              </div>
            </div>
            <PlusMenu
              open={plusOpen}
              onClose={() => {
                setPlusOpen(false);
              }}
            />
            {notices.data && notices.data.prompts.length > 0 ? (
              <ImportantPrompt prompts={notices.data.prompts} />
            ) : null}
            {/* LIVE-CHAT-PLAN §5: the chat with Lytro, for a shop that has it. */}
            <ChatLauncher />
            {/* OVER-QUOTA-ORDERS-DESIGN OQ-S4: an upload past the storage outside a product asks here. */}
            <StorageAskSheet />
            <ToastStack toasts={toast.toasts} onDismiss={toast.dismiss} />
          </div>
        </TutorialPlayerProvider>
      </ShopLive>
    </ShellContext.Provider>
  );
}
