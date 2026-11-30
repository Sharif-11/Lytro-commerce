'use client';

import { useEffect } from 'react';

const OPENED_KEY = 'lytro-opened';

/** OPERATOR-CREATED-SHOPS-PLAN CS-11: a visit to a shop Lytro created counts once in the console's list, while its seller
    has not signed in yet; a page kept for every shopper carries this, so the browser asks, once a visit. */
export function OpenedBeacon() {
  useEffect(() => {
    try {
      if (sessionStorage.getItem(OPENED_KEY) !== null) return;
      sessionStorage.setItem(OPENED_KEY, '1');
    } catch {
      // Storage refused: count this page anyway.
    }
    void fetch('/api/opened', { method: 'POST', keepalive: true }).catch(() => undefined);
  }, []);
  return null;
}
