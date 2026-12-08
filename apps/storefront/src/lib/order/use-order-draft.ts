'use client';

import { useEffect, useRef } from 'react';
import { bdMobileNumber, type DraftPageKind } from '@lytronix/validators';
import { keptSignals, quietBrowser, sendVisitStep } from '@/lib/visits/visit-steps';
import { DRAFT_KEY, DRAFT_PATH, type DraftBody } from './order-draft-body';
import type { OrderFields } from './order-form';

/** How long the form rests before its draft is told: typing goes on, nothing is sent per key. */
const DRAFT_REST_MS = 2500;

function visitKey(): string {
  try {
    const kept = window.sessionStorage.getItem(DRAFT_KEY);
    if (kept) return kept;
    const made = crypto.randomUUID();
    window.sessionStorage.setItem(DRAFT_KEY, made);
    return made;
  } catch {
    return crypto.randomUUID();
  }
}

function send(body: DraftBody): void {
  void fetch(DRAFT_PATH, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    keepalive: true,
  }).catch(() => undefined);
}

/**
 * MORE-ORDERS-PLAN MO-4 (the owner, 2026-12-07): once the shopper has typed a valid phone, the order form as it stands is
 * told to the shop's own host after a short rest, and again when it changes, so the seller sees it as an incomplete
 * order if no order follows; a phone cleared takes it back. The shopper is told nothing (PR 2 decision 2) and the form
 * never waits on it. MO-6: the first valid phone is also the funnel's "phone given" step.
 */
export function useOrderDraft(options: {
  fields: OrderFields;
  items: readonly { variantId: string; quantity: number }[];
  pageKind: DraftPageKind;
  confirmTapped: boolean;
  /** The order went in: nothing more is told (the server settles the drafts by the phone). */
  done: boolean;
}): void {
  const { fields, items, pageKind, confirmTapped, done } = options;
  const told = useRef<string | null>(null);
  const phone = bdMobileNumber(fields.phone);
  const lines = items.map(({ variantId, quantity }) => ({ variantId, quantity }));
  const form = JSON.stringify([
    phone,
    fields.customerName.trim(),
    fields.delivery,
    fields.deliveryAddress.trim(),
    lines,
    confirmTapped,
  ]);

  useEffect(() => {
    if (done || typeof window === 'undefined' || quietBrowser()) return undefined;
    if (phone === null && told.current === null) return undefined;
    // A phone typed means the form was opened, seen half on screen or not: the funnel never shows more phones than forms.
    if (phone !== null && told.current === null) {
      sendVisitStep('form');
      sendVisitStep('phone');
    }
    const wait = window.setTimeout(() => {
      const base = { visitKey: visitKey(), pageKind, items: lines, signals: keptSignals() };
      if (phone === null) {
        told.current = null;
        send({ ...base, phone: null });
        return;
      }
      told.current = phone;
      const name = fields.customerName.trim();
      const address = fields.deliveryAddress.trim();
      send({
        ...base,
        phone,
        ...(name === '' ? {} : { name }),
        ...(fields.delivery === null ? {} : { delivery: fields.delivery }),
        ...(address === '' ? {} : { address }),
        ...(confirmTapped ? { confirmTapped: true } : {}),
      });
    }, DRAFT_REST_MS);
    return () => {
      window.clearTimeout(wait);
    };
    // The form's own snapshot decides when it is told again.
  }, [form, done]);
}
