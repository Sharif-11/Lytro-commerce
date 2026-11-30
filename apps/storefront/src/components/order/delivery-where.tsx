'use client';

import { useId } from 'react';
import type { DeliveryChoice } from '@lytronix/validators/enums';
import type { DeliveryOption } from '@/lib/delivery-choice';
import { money, type Words } from '@/lib/i18n/words';

/**
 * ডেলিভারি কোথায় (ONBOARDING-FLOW-DESIGN §7.2; the builder sketch's `#oe-pp`, the storefront sketch's `oe-checkout`): the
 * shop's inside and outside zones as two rows, each by its own name and charge, one chosen. A zone an item doesn't go to
 * is shown off, and a line under the rows names where the product does go. The product page's form, the checkout and
 * the cart's sheet all ask it here.
 */
export function DeliveryWhere({
  options,
  chosen,
  words,
  error,
  bare = false,
  onChoose,
}: {
  options: readonly DeliveryOption[];
  chosen: DeliveryChoice | null;
  words: Words;
  error?: string | null;
  /** Under a title that already says ডেলিভারি কোথায় (the cart's sheet): no label of its own. */
  bare?: boolean;
  onChoose: (choice: DeliveryChoice) => void;
}) {
  const id = useId();
  const open = options.filter((option) => !option.off);
  // DLV-07: one row off for an item and the other open -- the product goes to the open one only.
  const only = open.length === 1 && options.some((option) => option.limited) ? open[0] : undefined;
  return (
    <div className="field">
      {bare ? null : (
        <span className="dw-lbl" id={`${id}-l`}>
          {words.t('dw_where')}
        </span>
      )}
      <div
        className="dw-zones"
        role="radiogroup"
        aria-labelledby={bare ? undefined : `${id}-l`}
        aria-label={bare ? words.t('dw_where') : undefined}
      >
        {options.map((option) => {
          const on = option.choice === chosen;
          return (
            <label
              key={option.choice}
              className={['dw-zone', on ? 'on' : '', option.off ? 'off' : '']
                .filter(Boolean)
                .join(' ')}
            >
              <input
                type="radio"
                name={`${id}-z`}
                value={option.choice}
                checked={on}
                disabled={option.off}
                onChange={() => {
                  onChoose(option.choice);
                }}
              />
              <i aria-hidden="true" />
              <span>{words.pick(option.zone.name)}</span>
              <b>{money(option.zone.charge)}</b>
            </label>
          );
        })}
      </div>
      {only ? (
        <div className="help">{words.t('dw_only', { z: words.pick(only.zone.name) })}</div>
      ) : null}
      {error ? <div className="err">{error}</div> : null}
    </div>
  );
}
