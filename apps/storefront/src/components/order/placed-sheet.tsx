'use client';

import { useEffect } from 'react';
import type { Words } from '@/lib/i18n/words';
import type { PlacedSummary } from '@/lib/order/placed-line';
import { Icon } from '../icon';
import {
  placedCallLine,
  PlacedItems,
  PlacedNext,
  TrackingCard,
  usePlacedPhone,
} from './placed-view';

/**
 * STOREFRONT-ORDER-FLOW-FIXES §3 (`of-sheet`, the owner 2026-12-16: "a bottom sheet in mobile screen"): on a phone the
 * product page stays after an order and the order rises over it -- the thanks and the shop's call, the tracking ID with
 * its Copy first in view, Track, then the items and what happens next, PlacedView's own parts. ✕, a tap on the dimmed
 * page, Escape or the phone's Back (the page's history entry) closes it.
 */
export function PlacedSheet({
  order,
  words,
  onClose,
}: {
  order: PlacedSummary;
  words: Words;
  onClose: () => void;
}) {
  const phone = usePlacedPhone(order.trackingId);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);
  const thanks = words.t('e48LandingThanks');
  return (
    <div
      className="scrim ps-scrim"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {/* `placed` as the placed page: the bar and the footer behind it step aside while it is open. */}
      <div className="ps placed" role="dialog" aria-modal="true" aria-label={thanks}>
        <div className="grab" />
        <button type="button" className="x" aria-label={words.t('close')} onClick={onClose}>
          <Icon name="x" />
        </button>
        <div className="ps-body">
          <div className="ps-head">
            <span className="ok">
              <Icon name="check" />
            </span>
            <div>
              <h2>{thanks}</h2>
              <p>{placedCallLine(words, order.orderNumber, phone)}</p>
            </div>
          </div>
          <TrackingCard trackingId={order.trackingId} words={words} look="sheet" />
          <a className="btn primary lg block ps-trk" href={`/track/${order.trackingId}`}>
            {words.t('cf_track')}
          </a>
          <PlacedItems items={order.items} words={words} />
          <PlacedNext codAmount={order.codAmount} words={words} />
        </div>
      </div>
    </div>
  );
}

/**
 * `of-sheet-closed`: once the sheet is closed, a slim green line above the bar keeps the order -- placed, its tracking
 * ID, and Track. A tap on the line opens the sheet again; it stays until the shopper leaves the page.
 */
export function PlacedLine({
  trackingId,
  words,
  onOpen,
}: {
  trackingId: string;
  words: Words;
  onOpen: () => void;
}) {
  return (
    <div className="pp-placed">
      <button type="button" className="pp-placed-open" onClick={onOpen}>
        <Icon name="check" />
        <span>
          {words.t('tr_placed')} · <b>{trackingId}</b>
        </span>
      </button>
      <a href={`/track/${trackingId}`}>{words.t('pp_track_short')} ›</a>
    </div>
  );
}
