import { DeliveryChoice } from '@lytronix/validators/enums';
import { describe, expect, it } from 'vitest';
import type { DeliveryEstimate, DeliveryZoneView } from '../src/lib/api/storefront-api';
import { deliveryOptions, deliveryShown } from '../src/lib/delivery-choice';
import { Words } from '../src/lib/i18n/words';
import { addOnCountText, addOnText } from '../src/lib/order/add-on-text';

// ADDON-QUANTITY-DESIGN (the owner, 2026-12-19): a ticked add-on is on every piece of its line, so past one piece it says
// how many and what they come to; and inside or outside shows its own delivery charge at once.

describe('an add-on with its count', () => {
  const bn = new Words('bn');
  const en = new Words('en');
  const wrap = { name: 'গিফট র‍্যাপ', price: '50' };

  it('at one piece keeps its price of one', () => {
    expect(addOnText(wrap, 1, bn)).toBe('+ গিফট র‍্যাপ ৳50');
  });

  it('past one piece says how many and what they come to (aq-cart)', () => {
    expect(addOnText(wrap, 2, bn)).toBe('+ গিফট র‍্যাপ × 2 · ৳100');
    expect(addOnText(wrap, 5, bn)).toBe('+ গিফট র‍্যাপ × 5 · ৳250');
  });

  it('beside a line total, the count alone (aq-pp-all, aq-sheet)', () => {
    expect(addOnText(wrap, 2, bn, false)).toBe('+ গিফট র‍্যাপ × 2');
  });

  it('a free one says so, and a weight counts as it is ordered', () => {
    expect(addOnText({ name: 'Note', price: '0' }, 2, en)).toBe('+ Note × 2 · Free');
    expect(addOnText({ name: 'Note', price: '0' }, 1, en)).toBe('+ Note Free');
    expect(addOnCountText('50', 1.5, bn)).toBe('× 1.5 · ৳75');
  });
});

describe('the delivery a page shows', () => {
  const zone = (id: string, kind: 'home' | 'fallback', charge: string): DeliveryZoneView => ({
    id,
    kind,
    charge,
    noDelivery: false,
    name: { bn: kind === 'home' ? 'ঢাকা শহর' : 'ঢাকার বাইরে', en: kind },
  });
  const options = deliveryOptions([zone('in', 'home', '70'), zone('out', 'fallback', '130')]);
  const estimateFor = (zoneId: string, charge: string): DeliveryEstimate => ({
    advance: null,
    lines: [],
    subtotal: '0',
    zone: options.find((each) => each.zone.id === zoneId)?.zone ?? null,
    deliveryCharge: charge,
    range: null,
    deliverable: true,
    notDeliveredHere: [],
    taxes: [],
  });

  it("switching before a design is picked shows the new zone's charge at once", () => {
    // The page's first answer was for outside; the shopper taps inside, with nothing to ask the server for yet.
    const shown = deliveryShown(options, DeliveryChoice.Inside, estimateFor('out', '130'), true);
    expect(shown.charge).toBe(70);
    expect(shown.zone?.id).toBe('in');
  });

  it("while the new answer is on its way, the zone's charge stands in", () => {
    expect(
      deliveryShown(options, DeliveryChoice.Outside, estimateFor('in', '70'), false).charge,
    ).toBe(130);
  });

  it("the server's answer for the choice wins, weight and all", () => {
    expect(
      deliveryShown(options, DeliveryChoice.Outside, estimateFor('out', '160'), true).charge,
    ).toBe(160);
  });

  it('no choice yet shows no charge', () => {
    expect(deliveryShown(options, null, null, true)).toEqual({
      charge: null,
      zone: null,
      undeliverable: false,
    });
  });
});
