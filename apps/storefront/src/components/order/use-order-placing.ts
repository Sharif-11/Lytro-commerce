'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { DeliveryChoice } from '@lytronix/validators/enums';
import type { OrderInput, OrderItemInput, PlacedOrder } from '@/lib/api/storefront-api';
import {
  NO_FIELDS,
  ORDERED_KEY,
  orderBody,
  orderFieldProblems,
  type OrderAnswer,
  type OrderFieldName,
  type OrderFields,
  type OrderOutcome,
  placedPhoneKey,
  readOrderAnswer,
} from '@/lib/order/order-form';
import { sendVisitStep } from '@/lib/visits/visit-steps';

/** What the shopper is told after trying: nothing yet, or what became of it. */
export type OrderNotice = Exclude<OrderOutcome, { kind: 'placed' } | { kind: 'fields' }> | null;

async function send(body: unknown, key: string): Promise<OrderOutcome> {
  try {
    const response = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'idempotency-key': key },
      body: JSON.stringify(body),
    });
    const answer = (await response.json().catch(() => null)) as OrderAnswer | null;
    return readOrderAnswer(response.status, answer);
  } catch {
    return { kind: 'failed' };
  }
}

function remember(order: PlacedOrder, phone: string): void {
  try {
    window.sessionStorage.setItem(placedPhoneKey(order.trackingId), phone);
    window.localStorage.setItem(ORDERED_KEY, '1');
  } catch {
    // Blocked storage only costs the phone number on the confirmation and the install card later.
  }
}

/** SFT-06, LND-07, LND-09: the order form's fields and the sending of it. One key from when the form first renders, kept
    through every retry, so tapping twice or trying again after a timeout makes one order; a reload starts a new one.
    Only one try runs at a time. */
export function useOrderPlacing(options: {
  /** ONBOARDING-FLOW-DESIGN §7.2: inside or outside, as the form opens; outside unless it is off. */
  initialDelivery: DeliveryChoice | null;
  source: 'storefront' | 'landing_page';
  /** What a signed-in shopper's account fills in at the start. */
  initial?: Partial<OrderFields>;
}) {
  const [fields, setFields] = useState<OrderFields>({
    ...NO_FIELDS,
    delivery: options.initialDelivery,
    ...options.initial,
  });
  const [problems, setProblems] = useState<OrderFieldName[]>([]);
  const [notice, setNotice] = useState<OrderNotice>(null);
  const [placing, setPlacing] = useState(false);
  // MORE-ORDERS-PLAN MO-4, MO-6: confirm was tapped at least once, whatever came of it.
  const [tried, setTried] = useState(false);
  // What a refusal says is at the top of the page, and on a phone the shopper is down by the button.
  useEffect(() => {
    if (notice)
      document.querySelector('.banner[role="alert"]')?.scrollIntoView({ block: 'center' });
  }, [notice]);
  const key = useRef('');
  if (key.current === '' && typeof window !== 'undefined') key.current = crypto.randomUUID();
  const running = useRef(false);

  const setField = useCallback(
    <Name extends keyof OrderFields>(name: Name, value: OrderFields[Name]) => {
      setFields((held) => ({ ...held, [name]: value }));
      setProblems((held) => held.filter((field) => field !== name));
    },
    [],
  );
  const setDelivery = useCallback((delivery: DeliveryChoice | null) => {
    setFields((held) => ({ ...held, delivery }));
    setProblems((held) => held.filter((field) => field !== 'deliveryChoice'));
  }, []);

  /** Sends the order when its fields are right; the placed order, or null with the problem shown. */
  const place = useCallback(
    async (
      items: OrderItemInput[],
      payment?: OrderInput['payment'],
    ): Promise<PlacedOrder | null> => {
      if (running.current) return null;
      setTried(true);
      sendVisitStep('confirm');
      const wrong = orderFieldProblems(fields);
      setProblems(wrong);
      if (wrong.length > 0) {
        setNotice(null);
        return null;
      }
      running.current = true;
      setPlacing(true);
      setNotice(null);
      const outcome = await send(orderBody(fields, items, options.source, payment), key.current);
      running.current = false;
      setPlacing(false);
      if (outcome.kind === 'placed') {
        remember(outcome.order, fields.phone.trim());
        return outcome.order;
      }
      if (outcome.kind === 'fields') {
        setProblems(outcome.fields);
        return null;
      }
      if (outcome.kind === 'key_spent') {
        // The key already made an order from a different form, so this one needs its own; a further tap sends it.
        key.current = crypto.randomUUID();
        setNotice({ kind: 'failed' });
        return null;
      }
      setNotice(outcome);
      return null;
    },
    [fields, options.source],
  );

  /**
   * STOREFRONT-ORDER-FLOW-FIXES §3: the product page stays after an order on a phone, so the next one starts clean --
   * the typed fields emptied (inside or outside kept, SFT-20) and a key of its own, else it would come back as the first.
   */
  const startAnother = useCallback(() => {
    setFields((held) => ({ ...NO_FIELDS, delivery: held.delivery }));
    setProblems([]);
    setNotice(null);
    setTried(false);
    key.current = crypto.randomUUID();
  }, []);

  return {
    fields,
    setField,
    setDelivery,
    problems,
    notice,
    setNotice,
    placing,
    place,
    tried,
    startAnother,
  };
}
