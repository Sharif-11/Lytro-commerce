import { useEffect } from 'react';
import type { TourChoice, TourStep } from '@lytronix/validators';
import { tenantSession } from '@/session/tenant-session';

/** The marks this page has sent, by shop: each step's choice goes once per page load (the server keeps the first too). */
const sent = new Set<string>();

/**
 * POST /tour/steps (ONBOARDING-FLOW-DESIGN §7.11): tells Lytro the shop's owner reached a step of the tour, or chose at
 * it. Never in the tour's way: nothing waits for it, and a failure is dropped -- the step goes on as if it went.
 */
export function markTourStep<S extends TourStep>(step: S, choice: TourChoice<S>): void {
  const shop = window.location.pathname.split('/')[1] ?? '';
  const key = `${shop}:${step}:${choice}`;
  if (sent.has(key)) return;
  sent.add(key);
  void tenantSession.client
    .post<{ ok: true }>('/tour/steps', { step, choice })
    .catch(() => undefined);
}

/** Marks a step once its screen shows it (and `when` holds). */
export function useTourMark<S extends TourStep>(step: S, choice: TourChoice<S>, when = true): void {
  useEffect(() => {
    if (when) markTourStep(step, choice);
  }, [step, choice, when]);
}
