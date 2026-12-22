'use client';

import { type Ref, useEffect, useMemo, useRef, useState } from 'react';
import type { ShopperItem } from '@/lib/api/storefront-api';
import { type Language, plainNumber, Words } from '@/lib/i18n/words';
import { placedPhoneKey } from '@/lib/order/order-form';
import { Icon } from '../icon';
import { itemDetail, LineExtras, SummaryLine } from './order-parts';

/** ORD-17: the shopper's number comes from the phone that placed the order, the server never giving one back. */
export function usePlacedPhone(trackingId: string): string | null {
  const [phone, setPhone] = useState<string | null>(null);
  useEffect(() => {
    try {
      setPhone(window.sessionStorage.getItem(placedPhoneKey(trackingId)));
    } catch {
      setPhone(null);
    }
  }, [trackingId]);
  return phone;
}

/** The line under the thanks: the order's number and who calls whom (`e48-placed-later` when the number isn't known). */
export function placedCallLine(words: Words, orderNumber: string, phone: string | null): string {
  const number = `#${orderNumber}`;
  return phone ? words.t('cf_p', { o: number, ph: phone }) : words.t('e48CallLater', { o: number });
}

/** The tracking ID with its Copy: on the placed page (`look` page) or first in the phone's sheet (`of-sheet`). */
export function TrackingCard({
  trackingId,
  words,
  look,
  glow,
  cardRef,
}: {
  trackingId: string;
  words: Words;
  look: 'page' | 'sheet';
  glow?: boolean;
  cardRef?: Ref<HTMLDivElement>;
}) {
  const [copied, setCopied] = useState(false);
  const sheet = look === 'sheet';
  const id = (
    <span>
      <span className={sheet ? 'k' : 'sub'}>{words.t('e48TrackId')}</span>
      {sheet ? null : <br />}
      <b
        style={
          sheet ? undefined : { fontFamily: 'ui-monospace,Menlo,monospace', letterSpacing: '.08em' }
        }
      >
        {trackingId}
      </b>
    </span>
  );
  const copy = (
    <button
      type="button"
      className={sheet ? 'cp' : 'btn ghost sm'}
      aria-label={words.t(copied ? 'copied' : 'copy_link')}
      onClick={() => {
        void navigator.clipboard.writeText(trackingId).then(() => {
          setCopied(true);
        });
      }}
    >
      <Icon name={copied ? 'check' : 'copy'} />
    </button>
  );
  return sheet ? (
    <div className={glow ? 'ps-tid glow' : 'ps-tid'} ref={cardRef}>
      {id}
      {copy}
    </div>
  ) : (
    <div
      className={glow ? 'card2 pv-tid glow' : 'card2 pv-tid'}
      ref={cardRef}
      style={{
        width: '100%',
        textAlign: 'left',
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
      }}
    >
      {id}
      {copy}
    </div>
  );
}

/** Its items, as tracking lists them, each with the photo it was ordered with (ORD-17, PD-6). */
export function PlacedItems({ items, words }: { items: ShopperItem[]; words: Words }) {
  if (items.length === 0) return null;
  return (
    <div className="card2" style={{ width: '100%', textAlign: 'left' }}>
      <h3>{words.t('tr_items')}</h3>
      {items.map((item, position) => (
        <SummaryLine
          key={position}
          name={item.productName}
          image={item.thumbnail}
          detail={itemDetail(item, words)}
          total={item.itemTotal}
        >
          {/* ADDON-QUANTITY-DESIGN (`aq-sheet`): each add-on with how many, the line's total beside it. */}
          <LineExtras
            addOns={item.modifiers.map((row) => ({ name: row.optionName, price: row.priceChange }))}
            count={Number(item.quantity)}
            withMoney={false}
            words={words}
          />
        </SummaryLine>
      ))}
    </div>
  );
}

/** What happens next: placed, the call, the courier, the cash. No SMS is promised (Phase 7). */
export function PlacedNext({ codAmount, words }: { codAmount: string; words: Words }) {
  return (
    <div className="card2" style={{ width: '100%', textAlign: 'left' }}>
      <h3>{words.t('cf_next')}</h3>
      <div className="tl">
        <div className="s done">
          <div className="t">{words.t('tr_placed')}</div>
        </div>
        <div className="s todo">
          <div className="t">{words.t('cf_n1')}</div>
        </div>
        <div className="s todo">
          <div className="t">{words.t('cf_n2')}</div>
        </div>
        <div className="s todo">
          <div className="t">{words.t('cf_n3', { t: plainNumber(codAmount) })}</div>
        </div>
      </div>
    </div>
  );
}

/** ORD-02, LND-11 (`confirm-cod`, `e48-landing-placed`): the order placed -- its number, the shop's call, the tracking ID
    and what happens next. Opened anywhere but the phone that placed it, it says the shop will call them
    (`e48-placed-later`). `bringToTracking` (`of-desk`, the owner 2026-12-16): placed from lower down a computer's product
    page, the page comes to the tracking ID by itself, and it glows for two seconds. */
export function PlacedView({
  language,
  orderNumber,
  trackingId,
  codAmount,
  items,
  landing,
  offerAccount,
  bringToTracking,
}: {
  language: Language;
  orderNumber: string;
  trackingId: string;
  codAmount: string;
  items: ShopperItem[];
  landing?: boolean;
  /** CUS-07: the way to an account, for someone not signed in; never at the order itself. */
  offerAccount?: boolean;
  bringToTracking?: boolean;
}) {
  const words = useMemo(() => new Words(language), [language]);
  const phone = usePlacedPhone(trackingId);
  const card = useRef<HTMLDivElement>(null);
  const [glow, setGlow] = useState(false);
  useEffect(() => {
    if (!bringToTracking) return undefined;
    card.current?.scrollIntoView({ block: 'center' });
    setGlow(true);
    const off = window.setTimeout(() => {
      setGlow(false);
    }, 2000);
    return () => {
      window.clearTimeout(off);
    };
  }, [bringToTracking]);
  return (
    <div
      className="bare placed"
      style={{ position: 'static', padding: '32px 16px', minHeight: '100%' }}
    >
      <div className="box">
        <span
          className="logo"
          style={{ background: 'var(--success-soft)', color: 'var(--success)' }}
        >
          <Icon name="check" />
        </span>
        <h1>{words.t(landing ? 'e48LandingThanks' : 'cf_h')}</h1>
        <p>{placedCallLine(words, orderNumber, phone)}</p>
        <TrackingCard
          trackingId={trackingId}
          words={words}
          look="page"
          glow={glow}
          cardRef={card}
        />
        <a className="btn primary lg block" href={`/track/${trackingId}`}>
          {words.t('cf_track')}
        </a>
        <PlacedItems items={items} words={words} />
        <PlacedNext codAmount={codAmount} words={words} />
        {offerAccount ? (
          <a
            className="btn ghost block"
            style={{
              whiteSpace: 'normal',
              height: 'auto',
              minHeight: 44,
              padding: '8px 14px',
            }}
            href="/sign-up"
          >
            <Icon name="user" /> {words.t('e48MakeAcct')}
          </a>
        ) : null}
      </div>
    </div>
  );
}
