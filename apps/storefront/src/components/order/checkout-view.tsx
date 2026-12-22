'use client';

import { beforeCuts, FreeDeliveryValue, RuleCuts, RuleNote } from '../product/quantity-rule';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  type MetaItem,
  trackAddPaymentInfo,
  trackInitiateCheckout,
  trackPurchase,
} from '@/lib/meta/shop-events';
import { type DeliveryChoice, type PaymentMethod, PaymentPolicy } from '@lytronix/validators/enums';
import {
  deliveryCookieValue,
  deliveryOptions,
  deliveryShown,
  openingChoice,
} from '@/lib/delivery-choice';
import {
  checkCart,
  type CheckedLine,
  isLastOfProduct,
  isOffLine,
  lineGoods,
  paysFirst,
  totalWith,
} from '@/lib/cart/cart-check';
import {
  browserCart,
  type CartLine,
  estimateItemOf,
  lineKey,
  orderItemOf,
} from '@/lib/cart/cart-store';
import type { DeliveryZoneView, ShopperPaymentMethod, ShopperView } from '@/lib/api/storefront-api';
import { type Language, money, plainNumber, Words } from '@/lib/i18n/words';
import { ADDRESS_MAX, lineQuantityText, NAME_MAX, NOTE_MAX } from '@/lib/order/order-form';
import type { CheckoutAddress } from '@/lib/order/saved-address';
import { useCart } from '../cart/use-cart';
import { Icon } from '../icon';
import { OrdersPausedBanner } from '../shell';
import { rangeText } from '../product/buy-parts';
import { DeliveryBanner } from '../product/sheets';
import { useSettledEstimate } from '../product/use-delivery';
import { ChoiceText } from './choice-text';
import { DeliveryWhere } from './delivery-where';
import { LineExtras, NoticeBanner, OffLine, SummaryLine, TaxRows } from './order-parts';
import { AdvanceRows, PayChooser, PayNextHint } from './pay-chooser';
import { useOrderPlacing } from './use-order-placing';
import { useOrderDraft } from '@/lib/order/use-order-draft';
import { sendVisitStep } from '@/lib/visits/visit-steps';

export interface CheckoutViewProps {
  language: Language;
  shopPhone: string | null;
  /** ONBOARDING-FLOW-DESIGN §7.2: the shop's zones, whose inside and outside the shopper chooses between. */
  zones: DeliveryZoneView[];
  /** The inside or outside this device chose last; outside when none. */
  delivery: DeliveryChoice | null;
  /** CUS-03, CUS-06: who is signed in, and what they saved, each as one line; a guest has neither. */
  shopper: ShopperView | null;
  addresses: CheckoutAddress[];
  /** WAL-06, SFT-10: how this shop can be paid first. */
  methods: ShopperPaymentMethod[];
  /** D9-14 (Slice 9.9): the server said orders can't be saved for now when the page was made. */
  savingPaused: boolean;
}

/** How long Place order waits while orders can't be saved: the server's own retry hint (SAVING_RETRY_AFTER_SECONDS). */
const ORDERS_PAUSED_WAIT_MS = 30_000;

/** A line's options, each named in bold (the owner, 2026-11-27), and its quantity with its unit. */
function lineDetail(line: CartLine, words: Words): ReactNode {
  const quantity = `× ${lineQuantityText(line, words)}`;
  if (line.choice === '') return quantity;
  return (
    <>
      <ChoiceText parts={line.choiceParts} text={line.choice} /> {quantity}
    </>
  );
}

/** PRD-08: how an item needing to be paid for first says so on its line. */
function advanceNote(line: CheckedLine, words: Words): string {
  if (line.advance !== null && line.paymentPolicy === PaymentPolicy.PartialAdvance) {
    return words.t('pay_adv', { n: plainNumber(line.advance) });
  }
  return words.t(line.paymentPolicy === PaymentPolicy.FullPrepayment ? 'pay_full' : 'pay_dc');
}

/** SFT-06, SFT-07, DLV-06, ORD-06a (`checkout`, `pay58-checkout`): one page, guest. A line the shop can't take as it stands is
    named and left out of the total, and Place order waits for its Remove. An order owing an advance chooses how to pay it and
    goes straight to the payment page; one owing none is cash on delivery. With no way to pay, a line needing to be paid for
    first is asked about once, then kept out of what is priced (`pay58-checkout-none`). */
export function CheckoutView(props: CheckoutViewProps) {
  const words = useMemo(() => new Words(props.language), [props.language]);
  const lines = useCart();
  // ONBOARDING-FLOW-DESIGN §7.2: inside or outside, the one this device chose last, else outside.
  const options = useMemo(() => deliveryOptions(props.zones), [props.zones]);
  // Signed in, their name and phone, and their default address as one line.
  const opening = props.addresses.find((row) => row.isDefault) ?? props.addresses[0] ?? null;
  const form = useOrderPlacing({
    initialDelivery: openingChoice(options, props.delivery),
    source: 'storefront',
    initial: {
      ...(props.shopper ? { customerName: props.shopper.name, phone: props.shopper.phone } : {}),
      ...(opening ? { deliveryAddress: opening.line } : {}),
    },
  });
  const { fields, problems, notice, placing, setNotice } = form;
  // MORE-ORDERS-PLAN MO-6: the checkout is the order form, opened.
  useEffect(() => {
    sendVisitStep('form');
  }, []);
  // D9-14 (Slice 9.9, `p99-cant-order-checkout`): while orders can't be saved -- the server said so for this page, or
  // refused the order for it -- the page says so and Place order waits. After the server's wait it may be tried again;
  // the same key makes one order whenever it goes through.
  const [waiting, setWaiting] = useState(props.savingPaused);
  const paused = waiting || notice?.kind === 'paused';
  useEffect(() => {
    if (!paused) return;
    const timer = window.setTimeout(() => {
      setWaiting(false);
      setNotice((held) => (held?.kind === 'paused' ? null : held));
    }, ORDERS_PAUSED_WAIT_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [paused, setNotice]);
  // The lines the shop refused as sold out, and those found to need paying first, by their keys.
  const [refused, setRefused] = useState<ReadonlySet<string>>(new Set());
  const [held, setHeld] = useState<ReadonlyMap<string, CheckedLine>>(new Map());
  const canPayFirst = props.methods.length > 0;
  const [method, setMethod] = useState<PaymentMethod | null>(props.methods[0]?.method ?? null);

  const all = lines ?? [];
  const priced = all.filter((line) => !refused.has(lineKey(line)) && !held.has(lineKey(line)));
  const items = priced.length > 0 ? priced.map(estimateItemOf) : null;
  // MORE-ORDERS-PLAN MO-4: the checkout as the shopper leaves it, for the seller's incomplete orders (nothing is shown).
  useOrderDraft({
    fields,
    items: priced,
    pageKind: 'checkout',
    confirmTapped: form.tried,
    done: false,
  });
  const answer = useSettledEstimate(null, items, fields.delivery);
  const estimate = items === null ? null : answer.estimate;
  const cart = checkCart(priced, estimate);
  const refusedLines = checkCart(
    all.filter((line) => refused.has(lineKey(line))),
    null,
    refused,
  ).lines;

  // A line needing to be paid for first is taken out of the sum once the shop says so; the next answer is the rest's.
  useEffect(() => {
    const found = canPayFirst ? [] : cart.lines.filter(paysFirst);
    if (found.length === 0) return;
    setHeld((before) => {
      const next = new Map(before);
      for (const line of found) next.set(line.key, line);
      return next;
    });
  }, [cart.lines, canPayFirst]);

  const heldLines = all.flatMap((line) => held.get(lineKey(line)) ?? []);
  // Small-fixes batch 4 (the owner, 2026-12-02: "no stock info"): what can no longer be ordered -- switched off, no longer
  // sold, or refused as the order was placed -- leaves the cart quietly, and the page says only that the cart changed.
  // A line whose options changed stays, to be put back.
  const [updated, setUpdated] = useState(false);
  const droppedKeys = [
    ...cart.lines.filter((line) => line.state === 'out' || line.state === 'gone'),
    ...refusedLines,
  ]
    .map((line) => line.key)
    .join('|');
  useEffect(() => {
    if (droppedKeys === '') return;
    for (const key of droppedKeys.split('|')) browserCart().remove(key);
    setRefused(new Set());
    setUpdated(true);
  }, [droppedKeys]);
  const offLines = cart.lines.filter(isOffLine).filter((line) => line.state === 'refit');
  const counted = cart.lines.filter(
    (line) => line.total !== null && (canPayFirst || !paysFirst(line)),
  );
  const paying = canPayFirst && counted.some(paysFirst);
  const subtotal = counted.reduce((sum, line) => sum + (line.total ?? 0), 0);
  const delivery = fields.delivery;
  // The owner, 2026-12-19: inside or outside shows its own charge at once; the server's answer for the choice takes over.
  const shown = deliveryShown(options, delivery, estimate, answer.settled);
  const zone = shown.zone;
  const exact = shown.charge;
  const range = delivery === null ? (estimate?.range ?? null) : null;
  const undeliverable = shown.undeliverable;
  const total = totalWith(subtotal, exact, range);
  const advance = paying && estimate?.advance ? Number(estimate.advance) : null;
  const canPlace =
    counted.length > 0 &&
    heldLines.length === 0 &&
    (!paying || method !== null) &&
    offLines.length === 0 &&
    !undeliverable &&
    !placing &&
    !paused &&
    (delivery === null || answer.settled);

  const remove = (key: string) => {
    browserCart().remove(key);
    setRefused((before) => new Set([...before].filter((each) => each !== key)));
    setHeld((before) => new Map([...before].filter(([each]) => each !== key)));
    form.setNotice(null);
  };

  // MO-1: the checkout opened with something in it, told to the shop's pixel once.
  const metaItems: MetaItem[] = counted.map((line) => ({
    id: line.line.variantId,
    quantity: line.line.quantity,
    price: Number(line.line.price),
  }));
  const begun = useRef(false);
  useEffect(() => {
    if (begun.current || metaItems.length === 0) return;
    begun.current = true;
    trackInitiateCheckout(metaItems);
  }, [metaItems]);

  const place = async () => {
    const placed = await form.place(
      counted.map((line) => orderItemOf(line.line)),
      paying && method !== null ? { method } : undefined,
    );
    if (placed) {
      browserCart().clear();
      // MO-1: told to the shop's pixel on the next page -- the order's own, or the shop's after paying.
      if (placed.payment) trackAddPaymentInfo(metaItems, Number(placed.grandTotal));
      else trackPurchase(placed, true);
      // SFT-07: an advance goes straight to the payment page.
      window.location.assign(placed.payment?.paymentUrl ?? `/order/${placed.trackingId}`);
    }
  };

  // The shop refused an item as sold out: it is the line it names, or the banner says only that one is.
  useEffect(() => {
    if (notice?.kind !== 'sold_out' || notice.variantId === null) return;
    const named = all.find((line) => line.variantId === notice.variantId);
    if (named) setRefused((before) => new Set([...before, lineKey(named)]));
    // Only a new refusal changes which line is out, so `all` is read as it stands then.
  }, [notice]);

  const title = (
    <div>
      <h1 className="pt">{words.t('co_title')}</h1>
    </div>
  );
  if (lines === null) return title;
  if (lines.length === 0) {
    return (
      <>
        {title}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            gap: 10,
            padding: '32px 0',
          }}
        >
          <Icon name="bag" style={{ width: 40, height: 40, color: 'var(--n300)' }} />
          <b style={{ fontSize: 17 }}>{words.t('cart_empty')}</b>
          <p className="sub">{words.t('cart_empty_hint')}</p>
          <a className="btn ghost" href="/">
            {words.t('continue_')}
          </a>
        </div>
      </>
    );
  }

  const [firstHeld] = heldLines;
  const [firstOff] = offLines;
  const callShop = props.shopPhone ? (
    <a className="btn ghost sm" href={`tel:${props.shopPhone}`}>
      <Icon name="phone" /> {words.t('e48CallShop')}
    </a>
  ) : null;

  let banner = null;
  if (paused) {
    banner = (
      <OrdersPausedBanner words={words} role={notice?.kind === 'paused' ? 'alert' : 'status'} />
    );
  } else if (firstHeld) {
    banner = (
      <>
        <NoticeBanner
          tone="warn"
          title={words.t('pay58NoneT')}
          text={
            firstHeld.advance !== null && firstHeld.paymentPolicy === PaymentPolicy.PartialAdvance
              ? words.t('pay58NoneP', {
                  p: firstHeld.line.name,
                  n: plainNumber(firstHeld.advance),
                })
              : words.t('pay58NonePAny', { p: firstHeld.line.name })
          }
        />
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className="btn ghost sm"
            onClick={() => {
              remove(firstHeld.key);
            }}
          >
            {words.t('e48Remove')}
          </button>
          {callShop}
        </div>
      </>
    );
  } else if (updated || notice?.kind === 'sold_out') {
    banner = (
      <div className="banner info">
        <span>{words.t('co_updated')}</span>
      </div>
    );
  } else if (firstOff) {
    banner = (
      <NoticeBanner
        tone="bad"
        title={words.t('refit_t', { p: firstOff.line.name })}
        text={words.t('e48OutP')}
      />
    );
  } else if (notice?.kind === 'advance') {
    banner = (
      <NoticeBanner tone="warn" title={words.t('e48FailT')} text={words.t('pay58MethodGone')} />
    );
  } else if (notice?.kind === 'no_method' || notice?.kind === 'cap') {
    banner = (
      <>
        <NoticeBanner
          tone="warn"
          title={words.t(notice.kind === 'cap' ? 'pay58CapT' : 'pay58NoneT')}
          text={words.t(notice.kind === 'cap' ? 'pay58CapP' : 'pay58NoneLate')}
        />
        {callShop ? <div style={{ display: 'flex', gap: 8 }}>{callShop}</div> : null}
      </>
    );
  } else if (notice?.kind === 'busy') {
    banner = <NoticeBanner tone="warn" title={words.t('e48BusyT')} text={words.t('e48BusyP')} />;
  } else if (notice?.kind === 'failed' || notice?.kind === 'recheck') {
    banner = <NoticeBanner tone="bad" title={words.t('e48FailT')} text={words.t('e48FailP')} />;
  } else if (problems.length > 0) {
    banner = (
      <div className="banner bad" role="alert">
        <Icon name="warn" />
        <span>{words.t('err_fix', { n: problems.length })}</span>
      </div>
    );
  }

  return (
    <>
      {title}
      {banner}
      <div className="two">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card2">
            <div className="sechead">
              <h2>{words.t('co_contact')}</h2>
              {props.shopper ? null : (
                <a className="lnk" href="/sign-in?next=/checkout">
                  {words.t('co_signin_lnk')}
                </a>
              )}
            </div>
            <div className="field">
              <label htmlFor="co-name">{words.t('name')}</label>
              <input
                id="co-name"
                className={problems.includes('customerName') ? 'input bad' : 'input'}
                autoComplete="name"
                maxLength={NAME_MAX}
                placeholder={words.t('name_ph')}
                value={fields.customerName}
                onChange={(event) => {
                  form.setField('customerName', event.target.value);
                }}
              />
              {problems.includes('customerName') ? (
                <div className="err">{words.t('err_name')}</div>
              ) : null}
            </div>
            <div className="field">
              <label htmlFor="co-phone">{words.t('phone_')}</label>
              <input
                id="co-phone"
                className={problems.includes('phone') ? 'input bad' : 'input'}
                inputMode="tel"
                autoComplete="tel-national"
                placeholder="01XXXXXXXXX"
                value={fields.phone}
                onChange={(event) => {
                  form.setField('phone', event.target.value);
                }}
              />
              {problems.includes('phone') ? (
                <div className="err">{words.t('err_phone')}</div>
              ) : (
                <div className="help">{words.t('co_phone_help')}</div>
              )}
            </div>
          </div>
          <div className="card2">
            <div className="sechead">
              <h2>{words.t('co_address')}</h2>
            </div>
            {props.addresses.length > 0 ? (
              <div className="chips" style={{ margin: 0 }} role="group">
                {props.addresses.map((saved) => {
                  const on = saved.line === fields.deliveryAddress;
                  return (
                    <button
                      key={saved.id}
                      type="button"
                      className={on ? 'chip on' : 'chip'}
                      aria-pressed={on}
                      onClick={() => {
                        form.setField('deliveryAddress', saved.line);
                      }}
                    >
                      {on ? <Icon name="pin" /> : null}
                      {saved.label}
                    </button>
                  );
                })}
              </div>
            ) : null}
            <DeliveryWhere
              options={options}
              chosen={delivery}
              words={words}
              error={problems.includes('deliveryChoice') ? words.t('dw_err') : null}
              onChoose={(next) => {
                form.setDelivery(next);
                // SFT-20: the choice the cart and every product page price delivery by next.
                document.cookie = deliveryCookieValue(next);
              }}
            />
            {/* What cannot go there is the server's to name, so the banner waits for its answer. */}
            {undeliverable && estimate ? (
              <DeliveryBanner estimate={estimate} words={words} shopPhone={props.shopPhone} />
            ) : null}
            <div className="field">
              <label htmlFor="co-address">{words.t('address')}</label>
              <textarea
                id="co-address"
                className={problems.includes('deliveryAddress') ? 'textarea bad' : 'textarea'}
                autoComplete="street-address"
                maxLength={ADDRESS_MAX}
                placeholder={words.t('dw_address_ph')}
                value={fields.deliveryAddress}
                onChange={(event) => {
                  form.setField('deliveryAddress', event.target.value);
                }}
              />
              {problems.includes('deliveryAddress') ? (
                <div className="err">{words.t('err_addr')}</div>
              ) : null}
            </div>
            <div className="field">
              <label htmlFor="co-note">{words.t('e48Note')}</label>
              <textarea
                id="co-note"
                className="textarea"
                maxLength={NOTE_MAX}
                placeholder={words.t('e48NotePh')}
                value={fields.shopperNote}
                onChange={(event) => {
                  form.setField('shopperNote', event.target.value);
                }}
              />
            </div>
          </div>
          {paying ? (
            <PayChooser
              methods={props.methods}
              chosen={method}
              advance={advance}
              words={words}
              onChoose={setMethod}
            />
          ) : (
            <div className="card2">
              <div className="sechead">
                <h2>{words.t('co_payment')}</h2>
              </div>
              <div className="line" style={{ margin: 0 }}>
                <Icon name="cash" />
                <span>
                  <b>{words.t('pay_cod')}</b> · {words.t('pay_cod_hint')}
                </span>
              </div>
            </div>
          )}
        </div>
        <div className="side">
          <div className="card2">
            <h3>{words.t('co_summary')}</h3>
            {counted.map((checked) => (
              <SummaryLine
                key={checked.key}
                name={checked.line.name}
                image={checked.line.image}
                detail={lineDetail(checked.line, words)}
                total={lineGoods(checked) ?? 0}
              >
                {paysFirst(checked) ? (
                  <div className="vr">{advanceNote(checked, words)}</div>
                ) : null}
                <LineExtras
                  parts={checked.line.partsText}
                  addOns={checked.line.addOns?.map((row) => ({
                    name: row.name,
                    price: row.priceChange,
                  }))}
                  count={checked.line.quantity}
                  answers={checked.line.answers}
                  words={words}
                />
                <RuleNote
                  rules={estimate?.quantityRules}
                  productId={checked.line.productId}
                  last={isLastOfProduct(checked, counted)}
                  words={words}
                />
              </SummaryLine>
            ))}
            {offLines.map((checked) => (
              <OffLine
                key={checked.key}
                name={checked.line.name}
                image={checked.line.image}
                detail={lineDetail(checked.line, words)}
                note={words.t('e48LineRefit')}
                words={words}
                onRemove={() => {
                  remove(checked.key);
                }}
              />
            ))}
            {heldLines.map((checked) => (
              <OffLine
                key={checked.key}
                name={checked.line.name}
                image={checked.line.image}
                detail={lineDetail(checked.line, words)}
                note={advanceNote(checked, words)}
                words={words}
                onRemove={() => {
                  remove(checked.key);
                }}
              />
            ))}
            <div className="sum">
              <div className="r">
                <span className="k">{words.t('subtotal')}</span>
                <span>{money(beforeCuts(subtotal, estimate?.quantityRules))}</span>
              </div>
              {/* QD-10: each met rule's cut as its own line; the lines above say where each stands. */}
              <RuleCuts rules={estimate?.quantityRules} words={words} />
              <div className="r">
                <span className="k">
                  {words.t('delivery')}
                  {zone && exact !== null ? ` · ${words.pick(zone.name)}` : ''}
                </span>
                {estimate?.freeDelivery === true ? (
                  <FreeDeliveryValue waived={estimate.deliveryWaived ?? null} words={words} />
                ) : (
                  <span>
                    {exact !== null ? money(exact) : range ? rangeText(range, words) : '—'}
                  </span>
                )}
              </div>
              <div className="r total">
                <span>{words.t('grand_total')}</span>
                <span className="price">
                  {total.from === total.to
                    ? money(total.from)
                    : `${money(total.from)} – ${money(total.to)}`}
                </span>
              </div>
              {heldLines.length === 0 ? (
                <TaxRows taxes={estimate?.taxes ?? []} words={words} />
              ) : null}
              {paying ? (
                <AdvanceRows
                  advance={advance}
                  total={total.from === total.to ? total.from : null}
                  words={words}
                />
              ) : null}
            </div>
            <button
              type="button"
              className="btn primary lg block"
              disabled={!canPlace}
              aria-busy={placing}
              onClick={() => {
                void place();
              }}
            >
              {paused ? (
                <>
                  <Icon name="clock" /> {words.t('p99OrderPaused')}
                </>
              ) : !paying ? (
                words.t('e48Place')
              ) : advance === null ? (
                words.t('pay58PlaceAny')
              ) : (
                words.t('place_adv', { n: plainNumber(advance) })
              )}
            </button>
            {paying ? <PayNextHint words={words} /> : null}
          </div>
        </div>
      </div>
    </>
  );
}
