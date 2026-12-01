'use client';

import { useEffect, useRef } from 'react';
import type { DeliveryChoice } from '@lytronix/validators/enums';
import { DELIVERY_COOKIE, parseDeliveryChoice } from '../../lib/delivery-choice';

/** What a page the edge keeps leaves to the browser: the variant a `?v=` link names (LND-06) and the remembered inside or
    outside (ONBOARDING-FLOW-DESIGN §7.2). */
export interface BrowserOpening {
  linkedVariantId: string | null;
  /** STOREFRONT-BUILDER-PLAN DC-3: the design a design card's link names (`?d=`). */
  linkedDesignId: string | null;
  delivery: DeliveryChoice | null;
}

/** The link and the remembered choice as this browser holds them. */
export function browserOpening(search: string, cookie: string): BrowserOpening {
  const query = new URLSearchParams(search);
  const linked = query.get('v');
  const design = query.get('d');
  const prefix = `${DELIVERY_COOKIE}=`;
  const chosen = cookie
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix))
    ?.slice(prefix.length);
  return {
    linkedVariantId: linked !== null && linked.length > 0 ? linked : null,
    linkedDesignId: design !== null && design.length > 0 ? design : null,
    delivery: parseDeliveryChoice(chosen),
  };
}

/** Slice 9.10, D9-32: a product or landing page Cloudflare's edge keeps opens the same for every shopper; this applies
    the shopper's own link and choice once, after its first paint. Later choices are the shopper's. */
export function useBrowserOpening(
  enabled: boolean,
  apply: (opening: BrowserOpening) => void,
): void {
  const applied = useRef(false);
  useEffect(() => {
    if (!enabled || applied.current) return;
    applied.current = true;
    apply(browserOpening(window.location.search, document.cookie));
  }, [enabled, apply]);
}
