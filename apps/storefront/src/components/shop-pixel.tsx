'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { visitorFromCookies } from '@/lib/account/visitor-cookie';
import { trackContact } from '@/lib/meta/shop-events';
import { flushPixelEvents, installPixel, pixelEvent, shopPixelId } from './landing/pixel-events';

// MO-1: a tap that reaches the shop by phone, WhatsApp or Messenger.
const CONTACT_LINK =
  /^(tel:|https?:\/\/(wa\.me|api\.whatsapp\.com|m\.me|(www\.)?messenger\.com)\/)/i;

/** MO-1: the shopper's own mark (`lytro-visitor`) as Meta takes an external ID, SHA-256 in hex, as the server sends it. */
async function hashedVisitor(): Promise<string | null> {
  const visitor = visitorFromCookies(document.cookie);
  if (visitor === null || !('subtle' in window.crypto)) return null;
  const digest = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(visitor));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** LND-15, LND-18, MO-1 (the owner, 2026-12-01): the shop's Meta Pixel on every page of the shop, the design preview
    aside: loaded only after the page is up and idle, so it never holds back a page or an order form; told of the
    first page and each one after (`PageView`), and of a tap on the shop's phone, WhatsApp or Messenger (`Contact`). The
    shopper's hashed mark goes with it, as the server's own events send it, so Meta matches the two. A blocked or
    failing script changes nothing on the page. */
export function ShopPixel() {
  const pathname = usePathname();
  const started = useRef(false);

  useEffect(() => {
    const pixelId = shopPixelId();
    if (pixelId === null) return;
    const start = () => {
      void (async () => {
        try {
          const fbq = installPixel();
          const external = await hashedVisitor().catch(() => null);
          fbq('init', pixelId, external !== null ? { external_id: external } : {});
          fbq('track', 'PageView');
          started.current = true;
          flushPixelEvents();
        } catch {
          // LND-18: tracking never breaks the page.
        }
      })();
    };
    const tapped = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (link && CONTACT_LINK.test(link.getAttribute('href') ?? '')) trackContact();
    };
    document.addEventListener('click', tapped, true);
    let cancel: () => void;
    if ('requestIdleCallback' in window) {
      const handle = window.requestIdleCallback(start, { timeout: 3000 });
      cancel = () => {
        window.cancelIdleCallback(handle);
      };
    } else {
      const timer = setTimeout(start, 1);
      cancel = () => {
        clearTimeout(timer);
      };
    }
    return () => {
      cancel();
      document.removeEventListener('click', tapped, true);
    };
  }, []);

  // A page opened within the shop (the app's own navigation) is a page of its own to Meta.
  useEffect(() => {
    if (started.current) pixelEvent('track', 'PageView');
  }, [pathname]);
  return null;
}
