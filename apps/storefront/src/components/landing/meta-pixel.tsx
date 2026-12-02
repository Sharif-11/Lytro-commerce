'use client';

import { useEffect } from 'react';
import { browserOpening } from '../product/use-browser-opening';
import { pixelEvent } from './pixel-events';

/** LND-15, MO-1: a product's page -- its landing link or its page in the shop -- told to the shop's Meta Pixel as
    `ViewContent`, with the variant IDs the catalog feed lists (FED-02). The frame loads the Pixel and tells it of each
    page (shop-pixel.tsx). On a page Cloudflare's edge keeps (Slice 9.10), the server can't know the `?v=` link, so it
    passes the variants (`linkable`) and the linked one's ID and price are picked here. */
export function ViewContentEvent({
  contentIds,
  value,
  linkable,
}: {
  contentIds: string[];
  value: number | null;
  linkable?: readonly { id: string; price: string }[];
}) {
  const ids = contentIds.join(',');
  useEffect(() => {
    try {
      const linkedId = browserOpening(window.location.search, '').linkedVariantId;
      const linked = linkable?.find((variant) => variant.id === linkedId);
      const shownValue = linked ? Number(linked.price) : value;
      pixelEvent('track', 'ViewContent', {
        content_ids: linked ? [linked.id] : ids.split(','),
        content_type: 'product',
        currency: 'BDT',
        ...(shownValue === null ? {} : { value: shownValue }),
      });
    } catch {
      // LND-18: tracking never breaks the page.
    }
  }, [ids, value, linkable]);
  return null;
}
