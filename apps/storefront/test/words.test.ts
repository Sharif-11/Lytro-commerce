import { describe, expect, it } from 'vitest';
import { DeliveryChoice } from '@lytronix/validators/enums';
import type { DeliveryZoneView } from '../src/lib/api/storefront-api';
import {
  deliveryCookieValue,
  deliveryOptions,
  openingChoice,
  parseDeliveryChoice,
} from '../src/lib/delivery-choice';
import { APP_COPY } from '../src/lib/i18n/app-copy';
import { COPY } from '../src/lib/i18n/copy';
import { money, parseLanguage, Words } from '../src/lib/i18n/words';

describe('Words (I18N-01)', () => {
  it('is Bangla unless the shopper chose English', () => {
    expect(parseLanguage(undefined)).toBe('bn');
    expect(parseLanguage('fr')).toBe('bn');
    expect(parseLanguage('en')).toBe('en');
    expect(new Words('bn').t('add')).toBe('কার্টে রাখুন');
    expect(new Words('en').t('add')).toBe('Add to cart');
  });

  it("fills in values, and uses the app's line where the prototype's names an example shop", () => {
    const english = new Words('en');
    expect(english.t('from', { p: money('1850') })).toBe('from ৳1,850');
    expect(english.t('deliv_range', { from: money(60), to: money(150) })).toBe('৳60 – ৳150');
    expect(english.t('adv_t_n', { p: 'Lawn three-piece', n: 200 })).toBe(
      'Lawn three-piece needs a ৳200 advance',
    );
    expect(new Words('bn').t('off_p')).not.toMatch(/\{s\}/);
  });

  it("replaces the prototype's words only where it means to, so a new word never overwrites one", () => {
    expect(Object.keys(APP_COPY).filter((key) => key in COPY)).toEqual([
      'deliv_range',
      'off_p',
      'unavailable_hint',
      'no_delivery_hint',
      'delivers_only',
      'search_ph',
    ]);
    expect(new Words('en').t('save', { n: 170 })).toBe('Save ৳170');
  });

  it("writes a busy page's wait in the shopper's own digits, as the prototype does (Part 910)", () => {
    expect(new Words('bn').digits(30)).toBe('৩০');
    expect(new Words('bn').t('p910BusyAuto', { n: new Words('bn').digits(7) })).toBe(
      '৭ সেকেন্ড পরে পেজটি নিজেই আবার খুলবে',
    );
    expect(new Words('en').digits(30)).toBe('30');
  });

  it('writes money as the prototype does, in both languages', () => {
    expect(money('1850.00')).toBe('৳1,850');
    expect(money(12_500.5)).toBe('৳12,500.50');
  });
});

describe('inside or outside (SFT-20, ONBOARDING-FLOW-DESIGN §7.2)', () => {
  const zone = (
    id: string,
    kind: 'home' | 'fallback' | 'other',
    charge: string,
    noDelivery = false,
  ): DeliveryZoneView => ({
    id,
    name: { en: id, bn: id },
    charge,
    noDelivery,
    kind,
  });
  const zones = [
    zone('far', 'other', '200.00'),
    zone('out', 'fallback', '130.00'),
    zone('in', 'home', '70.00'),
  ];

  it('takes only inside or outside from the cookie', () => {
    expect(parseDeliveryChoice('inside')).toBe(DeliveryChoice.Inside);
    expect(parseDeliveryChoice('outside')).toBe(DeliveryChoice.Outside);
    expect(parseDeliveryChoice('42')).toBeNull();
    expect(parseDeliveryChoice(undefined)).toBeNull();
    expect(deliveryCookieValue(DeliveryChoice.Inside)).toMatch(/^lytro-delivery=inside; Path=\/;/);
  });

  it('offers the home and fallback zones only, inside first, whatever other zones the shop has', () => {
    const rows = deliveryOptions(zones);
    expect(rows.map((row) => [row.choice, row.zone.id, row.off])).toEqual([
      ['inside', 'in', false],
      ['outside', 'out', false],
    ]);
  });

  it('opens outside by default, on the remembered one while it is open', () => {
    const rows = deliveryOptions(zones);
    expect(openingChoice(rows, null)).toBe(DeliveryChoice.Outside);
    expect(openingChoice(rows, DeliveryChoice.Inside)).toBe(DeliveryChoice.Inside);
  });

  it('shows a zone a product does not go to off, and opens on the other (DLV-07)', () => {
    const rows = deliveryOptions(zones, [['in']]);
    expect(rows.find((row) => row.choice === DeliveryChoice.Outside)).toEqual(
      expect.objectContaining({ off: true, limited: true }),
    );
    expect(openingChoice(rows, null)).toBe(DeliveryChoice.Inside);
    expect(openingChoice(rows, DeliveryChoice.Outside)).toBe(DeliveryChoice.Inside);
  });

  it('shows a zone the shop does not deliver to off, not as limited (DLV-06)', () => {
    const rows = deliveryOptions([
      zone('in', 'home', '70.00'),
      zone('out', 'fallback', '130.00', true),
    ]);
    expect(rows[1]).toEqual(expect.objectContaining({ off: true, limited: false }));
    expect(openingChoice(rows, null)).toBe(DeliveryChoice.Inside);
    expect(
      openingChoice(deliveryOptions([zone('out', 'fallback', '1.00', true)]), null),
    ).toBeNull();
  });
});
