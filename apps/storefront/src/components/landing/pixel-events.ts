'use client';

// LND-15, LND-18, MO-1: the shop's own events, told to its Meta Pixel, on every page of the shop (the owner,
// 2026-12-01), never in the design preview. The Pixel loads only after the page is idle, so an event raised before then
// waits for it; with no Pixel connected, no code loads and the events are dropped. An event raised as the shopper leaves
// the page (an order placed, the way to the payment page) is kept for this visit and told once the shop's next page has
// its Pixel. A tracking failure never touches the page or the order.

interface PixelQueue {
  (...args: unknown[]): void;
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[][];
  push: PixelQueue;
  loaded: boolean;
  version: string;
}

declare global {
  interface Window {
    fbq?: PixelQueue;
    _fbq?: PixelQueue;
  }
}

const waiting: unknown[][] = [];
const LATER_KEY = 'lytro-pixel-later';
const LATER_MOST = 10;

/** MO-1: the shop's Pixel ID, which the frame puts on the page (`data-meta-pixel`); none in the design preview. */
export function shopPixelId(): string | null {
  try {
    if (window.location.pathname.startsWith('/preview')) return null;
    const id = document.body.dataset.metaPixel;
    return id && id.length > 0 ? id : null;
  } catch {
    return null;
  }
}

export function pixelEvent(...call: unknown[]): void {
  try {
    if (shopPixelId() === null) return;
    if (window.fbq) window.fbq(...call);
    else waiting.push(call);
  } catch {
    // LND-18.
  }
}

/** MO-1: an event raised as the shopper leaves the page, told on the shop's next page. */
export function pixelEventLater(...call: unknown[]): void {
  try {
    if (shopPixelId() === null) return;
    const kept = JSON.parse(sessionStorage.getItem(LATER_KEY) ?? '[]') as unknown[][];
    kept.push(call);
    sessionStorage.setItem(LATER_KEY, JSON.stringify(kept.slice(-LATER_MOST)));
  } catch {
    // Storage refused: the server's own copy, where there is one, still goes.
  }
}

/** Once the Pixel is up: tells it whatever was raised before, here or on the page the shopper came from. */
export function flushPixelEvents(): void {
  try {
    for (const call of waiting.splice(0)) window.fbq?.(...call);
    const kept = sessionStorage.getItem(LATER_KEY);
    if (kept !== null) {
      sessionStorage.removeItem(LATER_KEY);
      for (const call of JSON.parse(kept) as unknown[][]) window.fbq?.(...call);
    }
  } catch {
    // LND-18.
  }
}

/** Meta's own loader, written out: a queue the calls wait in until fbevents.js arrives and replays them. */
export function installPixel(): PixelQueue {
  if (window.fbq) return window.fbq;
  const fbq = function (this: unknown, ...args: unknown[]) {
    if (fbq.callMethod) fbq.callMethod(...args);
    else fbq.queue.push(args);
  } as PixelQueue;
  fbq.push = fbq;
  fbq.loaded = true;
  fbq.version = '2.0';
  fbq.queue = [];
  window.fbq = fbq;
  window._fbq ??= fbq;
  const script = document.createElement('script');
  script.async = true;
  script.src = 'https://connect.facebook.net/en_US/fbevents.js';
  document.head.appendChild(script);
  return fbq;
}
