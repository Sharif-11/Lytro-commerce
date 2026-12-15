'use client';

import type { ReactNode } from 'react';
import { PaymentMethod } from '@lytronix/validators/enums';
import type { ShopperPaymentMethod } from '@/lib/api/storefront-api';
import { money, type Words } from '@/lib/i18n/words';
import { WALLET_NAMES as NAMES } from '@/lib/order/wallet-names';
import { Icon } from '../icon';

// STOREFRONT-DESIGN §8a: the wallets with an official mark (Rocket's and Upay's since small-fixes batch 5).
const MARKED: readonly PaymentMethod[] = [
  PaymentMethod.Bkash,
  PaymentMethod.Nagad,
  PaymentMethod.Rocket,
  PaymentMethod.Upay,
];

/** STOREFRONT-DESIGN §8a: a wallet's official mark, never recoloured, with its name. */
function markOf(method: PaymentMethod, words: Words): { mark: ReactNode; name: string | null } {
  if (MARKED.includes(method)) {
    return {
      mark: (
        <span className="wlogo">
          <img src={`/marks/${method}.png`} alt="" height={20} />
        </span>
      ),
      name: NAMES[method] ?? null,
    };
  }
  return {
    mark: (
      <span
        className="wlogo"
        style={{ background: 'var(--sunken)', color: 'var(--text)', height: 24 }}
      >
        <Icon name="box" />
      </span>
    ),
    name: words.t('pm_bank'),
  };
}

/**
 * SFT-10, WAL-05, WAL-10 (`pay58-checkout`, `pay58-landing`): the ways the shop takes an advance, each its radio, mark and
 * name only (small-fixes batch 5, the owner: how each pays is the payment page's to say, not the choice's).
 */
export function PayChooser({
  methods,
  chosen,
  advance,
  words,
  onChoose,
}: {
  methods: readonly ShopperPaymentMethod[];
  chosen: PaymentMethod | null;
  /** The advance owed, once the server knows it. */
  advance: number | null;
  words: Words;
  onChoose: (method: PaymentMethod) => void;
}) {
  return (
    <div className="card2">
      <div className="sechead">
        <h2>
          {words.t('co_payment')} · {words.t('adv_now')}
          {advance === null ? '' : ` ${money(advance)}`}
        </h2>
      </div>
      {methods.map((row) => {
        const { mark, name } = markOf(row.method, words);
        const on = row.method === chosen;
        return (
          <label key={row.method} className={on ? 'radio pay on' : 'radio pay'}>
            <input
              type="radio"
              name="pay-method"
              value={row.method}
              checked={on}
              style={{ position: 'absolute', opacity: 0, width: 0, height: 0 }}
              onChange={() => {
                onChoose(row.method);
              }}
            />
            <span className="dot" />
            <span className="b">
              <span className="l1">
                {mark}
                {name ? <span>{name}</span> : null}
              </span>
            </span>
          </label>
        );
      })}
    </div>
  );
}

/** PRD-08, ORD-16: what is paid now, and what is left for delivery. */
export function AdvanceRows({
  advance,
  total,
  words,
}: {
  advance: number | null;
  total: number | null;
  words: Words;
}) {
  return (
    <>
      <div className="r total">
        <span>{words.t('adv_now')}</span>
        <span className="price">{advance === null ? '—' : money(advance)}</span>
      </div>
      <div className="r">
        <span className="k">{words.t('cod_rem')}</span>
        <span>{advance === null || total === null ? '—' : money(total - advance)}</span>
      </div>
    </>
  );
}

/** SFT-07: nothing is collected here; the shopper is told where it happens. */
export function PayNextHint({ words }: { words: Words }) {
  return (
    <div className="line" style={{ justifyContent: 'center', margin: 0 }}>
      <Icon name="lock" />
      <span>{words.t('pay58Next')}</span>
    </div>
  );
}
