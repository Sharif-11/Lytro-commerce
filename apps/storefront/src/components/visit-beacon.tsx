'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { OPEN_MARKER_PARAM, type VisitSignals } from '@lytronix/validators';
import { PREVIEW_PATH } from '@/lib/request-path';
import {
  DIRECT,
  LANDING_KEY,
  landingSignalsOf,
  SELF_KEY,
  VISIT_PATH,
  type VisitBeaconBody,
  withoutOwnWords,
} from '@/lib/visits/visit-beacon';

// Whether this document has told its landing yet: the pages after it, in the same tab, are the visit's next ones.
let landed = false;

function read(storage: () => Storage, key: string): string | null {
  try {
    return storage().getItem(key);
  } catch {
    return null;
  }
}

function keep(storage: () => Storage, key: string, value: string): void {
  try {
    storage().setItem(key, value);
  } catch {
    // Storage refused: the next page counts as direct, never as nothing.
  }
}

/** The visit's landing signals: this page's when it is a landing, else the tab's kept ones, else none. */
function signalsOf(url: URL): VisitSignals {
  const fresh = landed ? null : landingSignalsOf(url, document.referrer);
  landed = true;
  if (fresh !== null) {
    keep(() => sessionStorage, LANDING_KEY, JSON.stringify(fresh));
    return fresh;
  }
  const kept = read(() => sessionStorage, LANDING_KEY);
  if (kept === null) return DIRECT;
  try {
    return { ...DIRECT, ...(JSON.parse(kept) as Partial<VisitSignals>) };
  } catch {
    return DIRECT;
  }
}

/**
 * VISIT-COUNTER-PLAN VC-1: tells the shop's own host of each page the shopper's browser shows -- cached pages too, as
 * this runs in the browser -- with where the visit came from (§5). Never in the dashboard's preview or a frame, and never
 * from a browser the console or dashboard opened the shop in (§4). Lytro's own words (`s`, `lt`) leave the address bar.
 */
export function VisitBeacon() {
  const pathname = usePathname();
  useEffect(() => {
    if (pathname === PREVIEW_PATH || window.top !== window.self) return;
    if (read(() => localStorage, SELF_KEY) === '1') return;
    const url = new URL(window.location.href);
    const marker = url.searchParams.get(OPEN_MARKER_PARAM);
    const body: VisitBeaconBody = {
      path: pathname,
      signals: signalsOf(url),
      ...(marker ? { marker } : {}),
    };
    const clean = withoutOwnWords(url);
    if (clean !== null) window.history.replaceState(window.history.state, '', clean);
    const sent = JSON.stringify(body);
    if (marker) {
      // The first page from the console or dashboard: its answer says whether this browser stops counting.
      void fetch(VISIT_PATH, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: sent,
        keepalive: true,
      })
        .then((answer) => (answer.ok ? (answer.json() as Promise<{ self?: boolean }>) : null))
        .then((answer) => {
          if (answer?.self === true) keep(() => localStorage, SELF_KEY, '1');
        })
        .catch(() => undefined);
      return;
    }
    const blob = new Blob([sent], { type: 'application/json' });
    if (typeof navigator.sendBeacon === 'function' && navigator.sendBeacon(VISIT_PATH, blob))
      return;
    void fetch(VISIT_PATH, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: sent,
      keepalive: true,
    }).catch(() => undefined);
  }, [pathname]);
  return null;
}
