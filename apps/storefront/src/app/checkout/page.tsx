import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { withBusyMetadata, withBusyPage } from '@/components/busy-page';
import { CheckoutView } from '@/components/order/checkout-view';
import { OrdersSoon } from '@/components/product/orders-soon';
import { OfflinePage } from '@/components/pages';
import { ShopShell } from '@/components/shop-shell';
import { checkoutAddresses } from '@/lib/order/saved-address';
import {
  loadAddresses,
  loadFrame,
  loadShopper,
  loadShopPage,
  storefrontApi,
} from '@/lib/storefront';

// SFT-06, SFT-07 (`checkout`, `pay58-checkout`): one page, guest. The cart lives in the browser, so the page is the
// browser's; never kept by any cache (CCH-07).
export const dynamic = 'force-dynamic';

export const generateMetadata = withBusyMetadata(async (): Promise<Metadata> => {
  const page = await loadShopPage();
  if (page.state !== 'open' || !page.shop.storefrontEnabled) return {};
  return {
    metadataBase: new URL(page.shop.publicOrigin),
    title: `${page.words.t('co_title')} · ${page.info.name}`,
    robots: { index: false, follow: false },
  };
});

export default withBusyPage(async function CheckoutPage() {
  const page = await loadShopPage();
  if (page.state === 'closed') return <OfflinePage words={page.words} />;
  // SFT-16: a switched-off storefront answers its paths with not-found.
  if (page.state === 'missing' || !page.shop.storefrontEnabled) notFound();
  const [frame, signedIn, methods] = await Promise.all([
    loadFrame(page),
    loadShopper(),
    storefrontApi.paymentMethods(page.shop, page.shopper),
  ]);
  const saved = signedIn === null ? [] : await loadAddresses(page);
  const language = page.words.language;
  // ONBOARDING-FLOW-DESIGN §7.2: a saved address with a thana names it, and its district, in its one line.
  const locations = saved.some((row) => row.location !== null)
    ? await storefrontApi.locations(page.shop, page.shopper).catch(() => null)
    : null;
  const addresses = checkoutAddresses(saved, locations, language);
  // SB-17: the theme's header, footer and tokens, as every other page of the shop wears them.
  return (
    <ShopShell
      page={page}
      frame={frame}
      back="/cart"
      title={page.words.t('co_title')}
      tight
      pausedInPage
    >
      {/* OPERATOR-CREATED-SHOPS-PLAN CS-10: no checkout before the seller of a shop Lytro created first signs in. */}
      {page.info.ordersPaused === true ? (
        <OrdersSoon language={language} shareUrl={page.shop.publicOrigin} />
      ) : (
        <CheckoutView
          language={language}
          shopPhone={page.info.contact.phone}
          zones={page.info.deliveryZones}
          delivery={frame.delivery}
          shopper={signedIn}
          addresses={addresses}
          methods={methods}
          savingPaused={page.savingPaused}
        />
      )}
    </ShopShell>
  );
});
