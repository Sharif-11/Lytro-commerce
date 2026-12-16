import { createFileRoute, Outlet, redirect } from '@tanstack/react-router';
import { isBuyingPath, runsInPlayApp } from '@/lib/install-prompt';
import { tenantSession } from '@/session/tenant-session';
import { AppShell } from '@/shell/app-shell';

// TEN-31: every dashboard screen lives under /<shop slug>. This one layout route does the session guard for
// all of them (ENGINEERING-STANDARDS §4); the shell checks that the slug is the signed-in person's shop and
// shows the same not-found for a stranger's slug as for an unknown one.
export const Route = createFileRoute('/$shop')({
  beforeLoad: async ({ params, location }) => {
    // PLAY-RELEASE-PLAN §2: the seller app's Play build never shows a page that sells.
    if (runsInPlayApp() && isBuyingPath(location.pathname)) {
      throw redirect({ to: '/$shop', params: { shop: params.shop } });
    }
    await tenantSession.whenReady();
    // Item 1.5: a link into a shop's dashboard opened signed out asks for the password first.
    if (!tenantSession.isSignedIn()) {
      throw redirect({ to: '/sign-in', search: { shop: params.shop, mode: 'password' } });
    }
  },
  component: ShopLayout,
});

function ShopLayout(): React.JSX.Element {
  const { shop } = Route.useParams();
  return (
    <AppShell slug={shop}>
      <Outlet />
    </AppShell>
  );
}
