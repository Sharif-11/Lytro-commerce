import type { VisitSignals, VisitStep } from '@lytronix/validators';
import { PREVIEW_PATH } from '@/lib/request-path';
import { DIRECT, LANDING_KEY, SELF_KEY, VISIT_PATH, type VisitBeaconBody } from './visit-beacon';

// MORE-ORDERS-PLAN MO-6 (the owner, 2026-12-07): the steps after a visit -- the order form opened, a valid phone given,
// confirm tapped -- told to the shop's own host as the visit beacon is, each once a tab per page. Never from the seller's
// preview, a frame, or a browser the console or dashboard opened the shop in.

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
    // Storage refused: the step may be told twice, which the server counts once a person a day anyway.
  }
}

/** The visit's landing signals the beacon kept for this tab, or none. */
export function keptSignals(): VisitSignals {
  const kept = read(() => sessionStorage, LANDING_KEY);
  if (kept === null) return DIRECT;
  try {
    return { ...DIRECT, ...(JSON.parse(kept) as Partial<VisitSignals>) };
  } catch {
    return DIRECT;
  }
}

/** The seller's own preview, a frame, or a browser the shop's own people opened it in: nothing is told from it. */
export function quietBrowser(): boolean {
  return (
    window.location.pathname === PREVIEW_PATH ||
    window.top !== window.self ||
    read(() => localStorage, SELF_KEY) === '1'
  );
}

/** MO-6: one step, told once a tab per page. */
export function sendVisitStep(step: VisitStep): void {
  if (typeof window === 'undefined' || quietBrowser()) return;
  const path = window.location.pathname;
  const once = `lytro-step:${step}:${path}`;
  if (read(() => sessionStorage, once) === '1') return;
  keep(() => sessionStorage, once, '1');
  const body: VisitBeaconBody = { path, signals: keptSignals(), step };
  const sent = JSON.stringify(body);
  const blob = new Blob([sent], { type: 'application/json' });
  if (typeof navigator.sendBeacon === 'function' && navigator.sendBeacon(VISIT_PATH, blob)) return;
  void fetch(VISIT_PATH, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: sent,
    keepalive: true,
  }).catch(() => undefined);
}
