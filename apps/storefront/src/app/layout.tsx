import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { cookies } from 'next/headers';
import { FloatingChat } from '@/components/floating-chat';
import { OpenedBeacon } from '@/components/opened-beacon';
import { PreviewShown } from '@/components/preview-shown';
import { ServiceWorker } from '@/components/service-worker';
import { ShopPixel } from '@/components/shop-pixel';
import { VisitorCookie } from '@/components/visitor-cookie';
import { VisitBeacon } from '@/components/visit-beacon';
import { iconPath, themeColor } from '@/lib/app/app-manifest';
import { LANGUAGE_COOKIE, parseLanguage, Words } from '@/lib/i18n/words';
import { shopChatOf } from '@/lib/shop/shop-chat';
import { leadToMainAddress, loadShopPageUnlessBusy } from '@/lib/storefront';
import './fonts.css';
import './storefront.css';
import './storefront-live.css';
import './storefront-design.css';

// SFT-01: one app for every shop; the host names the shop, so each page reads it and sets its own title and tags. For
// an open shop, the frame adds the tab's icon and the iPhone's (BRN-02, Slice 12c) and, while its storefront is on, the
// app manifest (SFT-14); a closed shop's page names no shop (LIF-07), so it has neither. A shop whose own domain serves
// is answered there only (Slice 13). A shop the server was too busy to give (Slice 9.10) gets none of the frame's own:
// the page shows the busy page, which says noindex itself.
export async function generateMetadata(): Promise<Metadata> {
  const base: Metadata = { title: 'Lytro', robots: { index: true, follow: true } };
  const page = await loadShopPageUnlessBusy();
  if (page === null) return { ...base, robots: null };
  if (page.state !== 'open') return base;
  return {
    ...base,
    // PYG-23: a paused storefront's page says noindex itself, with no index tag of the frame's beside it.
    ...(page.info.paused === true ? { robots: null } : {}),
    // OPERATOR-CREATED-SHOPS-PLAN CS-9: a shop Lytro created stays out of search until its seller first signs in; and
    // ONBOARDING-FLOW-DESIGN §7.2: a seller's preview of their shop, with its samples, is never indexed.
    ...(page.info.paused !== true &&
    (page.info.hiddenFromSearch === true || page.shopper.preview !== undefined)
      ? { robots: { index: false, follow: false } }
      : {}),
    icons: {
      icon: [{ url: iconPath(page.info, 'store-192.png'), sizes: '192x192', type: 'image/png' }],
      apple: [{ url: iconPath(page.info, 'store-apple-180.png'), sizes: '180x180' }],
    },
    manifest: page.shop.storefrontEnabled ? '/manifest.webmanifest' : undefined,
  };
}

/** The phone's bar in the shop's main colour while its identity shows, else Lytro's (BRN-02). */
export async function generateViewport(): Promise<Viewport> {
  const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' };
  const page = await loadShopPageUnlessBusy();
  return page?.state === 'open' ? { ...viewport, themeColor: themeColor(page.info) } : viewport;
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const language = parseLanguage((await cookies()).get(LANGUAGE_COOKIE)?.value);
  const page = await loadShopPageUnlessBusy();
  if (page !== null) await leadToMainAddress(page);
  const pixelId = page?.state === 'open' ? page.info.metaPixelId : null;
  return (
    <html lang={language}>
      {/* MO-1: the shop's Meta Pixel, which its pages' events are told to (components/shop-pixel.tsx). */}
      <body data-meta-pixel={pixelId ?? undefined}>
        {children}
        {/* Small-fixes batch 4: the shop's WhatsApp and Messenger, floating on every page of an open shop. */}
        {page?.state === 'open' && page.info.paused !== true ? (
          <FloatingChat chat={shopChatOf(page.info.contact)} words={new Words(language)} />
        ) : null}
        {page?.state === 'open' && page.shop.storefrontEnabled ? <ServiceWorker /> : null}
        {page?.state === 'open' ? <VisitorCookie /> : null}
        {pixelId ? <ShopPixel /> : null}
        {/* VISIT-COUNTER-PLAN VC-1: after the visitor's mark, so the first page is counted as theirs. */}
        {/* ONBOARDING-FLOW-DESIGN §7.2: the seller's own preview, samples and all, is never a visit. */}
        {page?.state === 'open' && page.shopper.preview === undefined ? <VisitBeacon /> : null}
        {/* §7.6: the dashboard's tour shows the seller's preview once it has drawn. */}
        {page?.state === 'open' && page.shopper.preview !== undefined ? <PreviewShown /> : null}
        {page?.state === 'open' && page.info.countsOpens === true ? <OpenedBeacon /> : null}
      </body>
    </html>
  );
}
