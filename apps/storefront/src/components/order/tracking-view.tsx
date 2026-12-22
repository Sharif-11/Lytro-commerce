import { beforeCuts, FreeDeliveryValue, RuleCuts } from '../product/quantity-rule';
import { goodsBeforeRule } from '@lytronix/validators';
import { OrderStatus, PaymentSessionState } from '@lytronix/validators/enums';
import type { TrackedItem, TrackedOrder, TrackingStepName } from '@/lib/api/storefront-api';
import { dayMonthTime } from '@/lib/i18n/dates';
import { money, plainNumber, type Words } from '@/lib/i18n/words';
import { minutesLeft } from '@/lib/order/payment-return';
import { Icon } from '../icon';
import { itemDetail, LineExtras, SummaryLine, TaxRows } from './order-parts';

// ORD-17, SFT-08 (the prototype's `tracking`, Slice 4.8e): the ID search, the order's steps with their times, its courier
// once shipped, and its items and totals beside them. Never the customer's address or phone.

const STEPS = ['placed', 'confirmed', 'shipped', 'delivered'] as const;
type Step = (typeof STEPS)[number];

export function SearchBox({ value, words }: { value: string; words: Words }) {
  return (
    <form className="sbox" action="/track" method="get" role="search">
      <Icon name="search" />
      <input
        name="id"
        aria-label={words.t('tr_id')}
        placeholder={words.t('tr_id')}
        defaultValue={value}
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
        style={{ fontFamily: 'ui-monospace,Menlo,monospace', letterSpacing: '.08em' }}
      />
      <button type="submit" className="btn sm dark">
        {words.t('tr_find')}
      </button>
    </form>
  );
}

/** `/track` with nothing to look for yet. */
export function TrackingStart({ words }: { words: Words }) {
  return (
    <>
      <div>
        <h1 className="pt">{words.t('tr_title')}</h1>
        <div className="sub">{words.t('e48TrackHint')}</div>
      </div>
      <SearchBox value="" words={words} />
    </>
  );
}

/** An ID that finds nothing, or too many looks in a minute (RTE-06). */
export function TrackingRefused({
  trackingId,
  busy,
  words,
}: {
  trackingId: string;
  busy: boolean;
  words: Words;
}) {
  return (
    <>
      <div>
        <h1 className="pt">{words.t('tr_title')}</h1>
      </div>
      <SearchBox value={trackingId} words={words} />
      <div className="banner bad" role="alert">
        <Icon name="warn" />
        <span>{busy ? words.t('e48BusyP') : words.t('e48TrackNone')}</span>
      </div>
    </>
  );
}

/** The furthest step the order has taken. */
function stageOf(order: TrackedOrder): Step {
  const taken = new Set<TrackingStepName>(order.timeline.map((row) => row.step));
  return [...STEPS].reverse().find((step) => taken.has(step)) ?? 'placed';
}

function isCancelled(order: TrackedOrder): boolean {
  return order.status === OrderStatus.Cancelled || order.status === OrderStatus.Rejected;
}

function isReturned(order: TrackedOrder): boolean {
  return order.status === OrderStatus.Returned || order.status === OrderStatus.Refunded;
}

function courierLine(courier: NonNullable<TrackedOrder['courier']>, words: Words): string {
  const named = words.t('tr_courier', {
    c: courier.name ?? '',
    code: courier.trackingCode ?? '',
  });
  // Staff may have typed either alone: no empty half, and no dangling dot.
  return courier.trackingCode ? named : named.replace(/ · $/, '');
}

/** CRR-12 (STOREFRONT-DESIGN §7e): the courier's words in the shopper's language where it sent both, else the one it sent. */
function courierWords(
  message: NonNullable<TrackedOrder['courierMessage']>,
  words: Words,
): string | null {
  return words.language === 'bn' ? (message.bn ?? message.en) : (message.en ?? message.bn);
}

/** Slice 6.7 (`t67-tracking`): once shipped, the courier's own latest words, when it said them, then the way to its page. */
function CourierNews({
  courier,
  said,
  at,
  words,
}: {
  courier: NonNullable<TrackedOrder['courier']>;
  said: string;
  at: string;
  words: Words;
}) {
  const name = courier.name ?? '';
  return (
    <div className="line" style={{ alignItems: 'flex-start' }}>
      <Icon name="truck" />
      <span>
        <b>{words.t('t67Latest', { c: name })}</b> · <span className="sub">{dayMonthTime(at)}</span>
        <br />
        {said}
        {(courier.trackingLink ?? courier.trackingCode) ? <br /> : null}
        {courier.trackingLink ? (
          <a
            className="lnk"
            style={{ color: 'var(--accent-text)', textDecoration: 'none' }}
            href={courier.trackingLink}
            target="_blank"
            rel="noopener noreferrer"
          >
            {words.t('t67Track', { c: name })}
          </a>
        ) : null}
        {courier.trackingLink && courier.trackingCode ? ' · ' : null}
        {courier.trackingCode ? (
          <span className="sub" style={{ fontFamily: 'ui-monospace,Menlo,monospace' }}>
            {courier.trackingCode}
          </span>
        ) : null}
      </span>
    </div>
  );
}

function partsOf(item: TrackedItem): string | null {
  if (item.components.length === 0) return null;
  return item.components
    .map((part) => {
      const name = [part.productName, ...part.attributes.map((row) => row.value)].join(' ');
      const units = Number(part.quantity);
      return units === 1 ? name : `${name} × ${String(units)}`;
    })
    .join(', ');
}

/** ORD-17, PAY-03 (`pay58-tracking`): someone who closed the payment page finds it here, or that it is being checked. */
function OpenPayment({ payment, words }: { payment: TrackedOrder['payment']; words: Words }) {
  if (payment?.state === PaymentSessionState.AwaitingPayment) {
    return (
      <>
        <div className="banner warn">
          <Icon name="clock" />
          <span>
            <b>{words.t('pay58TrackDueT', { n: plainNumber(payment.amount) })}</b>
            <br />
            {words.t('pay58TrackDueP', { m: minutesLeft(payment.expiresAt, Date.now()) })}
          </span>
        </div>
        <a className="btn primary lg block" href={payment.paymentUrl}>
          {words.t('pay58PayNow')}
        </a>
      </>
    );
  }
  if (
    payment?.state === PaymentSessionState.Checking ||
    payment?.state === PaymentSessionState.NeedsReview
  ) {
    return (
      <div className="banner info">
        <Icon name="clock" />
        <span>
          <b>{words.t('pay58CheckT')}</b>
          <br />
          {words.t('pay58TrackCheckP')}
        </span>
      </div>
    );
  }
  return null;
}

export function TrackingView({
  order,
  words,
  showAccount,
}: {
  order: TrackedOrder;
  words: Words;
  /** ORD-18: the way to every order with the phone; a landing page's frame has none. */
  showAccount: boolean;
}) {
  const at = new Map(order.timeline.map((row) => [row.step, row.at]));
  const when = (step: TrackingStepName) => {
    const time = at.get(step);
    return time === undefined ? '' : dayMonthTime(time);
  };
  const cancelled = isCancelled(order);
  const stage = stageOf(order);
  const index = STEPS.indexOf(stage);
  // Only a shipped order has one, and a shipped order is returned, never cancelled (ORD-52).
  const { courier } = order;
  const said = order.courierMessage ? courierWords(order.courierMessage, words) : null;
  const stageWord = `tr_${stage}` as const;

  return (
    <>
      {cancelled ? null : <OpenPayment payment={order.payment} words={words} />}
      {order.status === OrderStatus.PartialDelivered ? (
        <div className="banner warn">
          <Icon name="info" />
          <span>{words.t('t67Partly')}</span>
        </div>
      ) : null}
      {order.courierReturning ? (
        <div className="banner warn">
          <Icon name="info" />
          <span>{words.t('t67Back')}</span>
        </div>
      ) : null}
      <div>
        <h1 className="pt">{words.t('tr_title')}</h1>
      </div>
      <SearchBox value={order.trackingId} words={words} />
      {cancelled ? (
        <div className="banner bad">
          <Icon name="warn" />
          <span>{words.t('e48CancelledP')}</span>
        </div>
      ) : null}
      <div className="two">
        <div className="card2">
          <div className="sechead">
            <h3>#{order.orderNumber}</h3>
            {cancelled ? (
              <span className="st out">{words.t('e48Cancelled')}</span>
            ) : isReturned(order) ? (
              <span className="st out">{words.t('e48Returned')}</span>
            ) : (
              <span className="st ok plain">{words.t(stageWord)}</span>
            )}
          </div>
          <div className="tl">
            {cancelled ? (
              <>
                <div className="s done">
                  <div className="t">{words.t('tr_placed')}</div>
                  <div className="d">{when('placed')}</div>
                </div>
                <div className="s now">
                  <div className="t" style={{ color: 'var(--danger)' }}>
                    {words.t('e48Cancelled')}
                  </div>
                  <div className="d">{when('cancelled')}</div>
                </div>
              </>
            ) : (
              STEPS.map((step, position) => {
                const state =
                  position < index
                    ? 'done'
                    : position === index
                      ? stage === 'placed'
                        ? 'now'
                        : 'done'
                      : 'todo';
                return (
                  <div className={`s ${state}`} key={step}>
                    <div className="t">{words.t(`tr_${step}`)}</div>
                    {state === 'todo' ? null : (
                      <div className="d">
                        {stage === 'placed' ? words.t('e48WaitCall') : when(step)}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
          {courier && order.courierMessage && said ? (
            <CourierNews courier={courier} said={said} at={order.courierMessage.at} words={words} />
          ) : courier ? (
            <div className="line">
              <Icon name="truck" />
              <span>
                {courierLine(courier, words)}
                {courier.trackingLink ? (
                  <>
                    {' · '}
                    <a
                      className="lnk"
                      style={{ color: 'var(--accent-text)' }}
                      href={courier.trackingLink}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {words.t('e48OpenLink')}
                    </a>
                  </>
                ) : null}
              </span>
            </div>
          ) : null}
        </div>
        <div className="side card2">
          <h3>{words.t('tr_items')}</h3>
          {order.items.map((item, position) => (
            <SummaryLine
              key={position}
              name={item.productName}
              image={item.thumbnail}
              detail={itemDetail(item, words)}
              total={goodsBeforeRule(item)}
            >
              <LineExtras
                parts={partsOf(item)}
                addOns={item.modifiers.map((row) => ({
                  name: row.optionName,
                  price: row.priceChange,
                }))}
                count={Number(item.quantity)}
                answers={item.captured}
                words={words}
              />
            </SummaryLine>
          ))}
          <div className="sum">
            <div className="r">
              <span className="k">{words.t('subtotal')}</span>
              <span>{money(beforeCuts(Number(order.subtotal), order.quantityRules))}</span>
            </div>
            {/* QD-17: each cut as its own line, and the free delivery struck. */}
            <RuleCuts rules={order.quantityRules} words={words} />
            <div className="r">
              <span className="k">{words.t('delivery')}</span>
              {Number(order.deliveryWaived ?? 0) > 0 ? (
                <FreeDeliveryValue waived={order.deliveryWaived ?? null} words={words} />
              ) : (
                <span>{money(order.deliveryCharge)}</span>
              )}
            </div>
            {Number(order.discount) > 0 ? (
              <div className="r">
                <span className="k">{words.t('discount')}</span>
                <span>−{money(order.discount)}</span>
              </div>
            ) : null}
            <div className="r total">
              <span>{words.t('grand_total')}</span>
              <span className="price">{money(order.grandTotal)}</span>
            </div>
            <TaxRows taxes={order.taxes} words={words} />
          </div>
          {showAccount ? (
            <a className="btn ghost block" href="/account">
              <Icon name="user" />
              {words.t('tr_phone')}
            </a>
          ) : null}
        </div>
      </div>
    </>
  );
}
