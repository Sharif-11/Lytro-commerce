import { describe, expect, it } from 'vitest';
import {
  barsOf,
  code128,
  CourierKey,
  formatPrintedAt,
  labelCode,
  labelCourier,
  labelId,
  labelItemParts,
  labelWeightKg,
  ParcelState,
  type LabelOrder,
  type LabelParcel,
} from '../src';

// The courier label laid out as Steadfast's (TENANT-DASHBOARD-DESIGN §7.47, 2026-11-18), the rules the dashboard and
// the seller app share (SELLER-APP-PLAN SA-12): the barcode and QR hold the courier's consignment ID once booked through
// Lytro, the order number otherwise. Moved here from the dashboard's label-facts and code128 tests, unchanged.

function parcel(given: Partial<LabelParcel> = {}): LabelParcel {
  return {
    courierKey: CourierKey.Steadfast,
    state: ParcelState.Booked,
    consignmentId: '320306388',
    weightKg: null,
    ...given,
  };
}

function item(weightKg: string | null, quantity: string): LabelOrder['items'][number] {
  return { weightKg, quantity };
}

function order(given: Partial<LabelOrder> = {}): LabelOrder {
  return {
    orderNumber: '261113-0001',
    courierName: null,
    trackingCode: null,
    parcel: null,
    items: [item('0.400', '2.000')],
    ...given,
  };
}

describe('labelCode', () => {
  it('is the consignment ID of a parcel booked through Lytro', () => {
    expect(labelCode(order({ parcel: parcel() }))).toBe('320306388');
    expect(labelCode(order({ parcel: parcel({ state: ParcelState.Unknown }) }))).toBe('320306388');
  });

  it('is the order number before a booking, after one ends, or by hand', () => {
    expect(labelCode(order())).toBe('261113-0001');
    expect(labelCode(order({ parcel: parcel({ state: ParcelState.Cancelled }) }))).toBe(
      '261113-0001',
    );
    expect(labelCode(order({ parcel: parcel({ state: ParcelState.Refused }) }))).toBe(
      '261113-0001',
    );
    expect(
      labelCode(order({ parcel: parcel({ state: ParcelState.Booking, consignmentId: null }) })),
    ).toBe('261113-0001');
    expect(labelCode(order({ courierName: 'Steadfast', trackingCode: 'SF-2610-4471' }))).toBe(
      '261113-0001',
    );
  });

  it("reads the app's plain-text keys and states as the web's enums", () => {
    // The seller app's model holds the server's words as text, not the enums.
    expect(labelCode(order({ parcel: parcel({ state: 'booked', courierKey: 'redx' }) }))).toBe(
      '320306388',
    );
    expect(labelCourier(order({ parcel: parcel({ state: 'booked', courierKey: 'redx' }) }))).toBe(
      'RedX',
    );
  });
});

describe('labelId and labelCourier', () => {
  it("name a booked parcel's consignment ID and courier", () => {
    const booked = order({ parcel: parcel(), courierName: 'Steadfast', trackingCode: '15BAEB8A' });
    expect(labelId(booked)).toBe('320306388');
    expect(labelCourier(booked)).toBe('Steadfast');
    expect(labelCourier(order({ parcel: parcel({ courierKey: CourierKey.Pathao }) }))).toBe(
      'Pathao',
    );
  });

  it('name what was typed for a parcel sent by hand, and nothing before shipping', () => {
    const byHand = order({ courierName: 'Sundarban', trackingCode: 'SB-77' });
    expect(labelId(byHand)).toBe('SB-77');
    expect(labelCourier(byHand)).toBe('Sundarban');
    expect(labelId(order())).toBeNull();
    expect(labelCourier(order())).toBeNull();
  });
});

describe('labelWeightKg', () => {
  it("is the weight sent with the booking, else the items' weights, else nothing", () => {
    expect(labelWeightKg(order({ parcel: parcel({ weightKg: '1.250' }) }))).toBe(1.25);
    expect(labelWeightKg(order({ parcel: parcel() }))).toBe(0.8);
    expect(labelWeightKg(order({ items: [item('0.750', '2.000'), item(null, '1.000')] }))).toBe(
      1.5,
    );
    expect(labelWeightKg(order({ items: [item(null, '1.000')] }))).toBeNull();
  });
});

describe('formatPrintedAt', () => {
  it("writes the label's print time as Steadfast does, in Dhaka", () => {
    // 11:18 UTC is 17:18 in Dhaka (UTC+6).
    expect(formatPrintedAt('2026-11-18T11:18:00Z')).toBe('18/11/26 05:18pm');
    expect(formatPrintedAt('2026-11-18T18:05:00Z')).toBe('19/11/26 12:05am');
    expect(formatPrintedAt('2026-11-19T06:30:00Z')).toBe('19/11/26 12:30pm');
  });

  it("writes the same as the browser's Intl for Dhaka, across a year and a midnight", () => {
    const intl = (iso: string): string => {
      const parts = new Intl.DateTimeFormat('en-GB', {
        day: '2-digit',
        month: '2-digit',
        year: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h12',
        timeZone: 'Asia/Dhaka',
      }).formatToParts(new Date(iso));
      const part = (type: Intl.DateTimeFormatPartTypes): string =>
        parts.find((each) => each.type === type)?.value ?? '';
      return `${part('day')}/${part('month')}/${part('year')} ${part('hour')}:${part('minute')}${part('dayPeriod').toLowerCase()}`;
    };
    for (const iso of [
      '2026-12-31T17:59:00Z',
      '2026-12-31T18:00:00Z',
      '2027-03-01T05:59:00Z',
      '2027-03-01T06:00:00Z',
      '2026-07-04T23:45:00Z',
    ])
      expect(formatPrintedAt(iso), iso).toBe(intl(iso));
  });
});

describe('code128', () => {
  // A label's barcode of the order number (Slice 4.8a, ORD-19 amended): Code 128 in set B.
  it('starts in set B, ends with its checksum and the stop', () => {
    // The standard's worked example: "PJJ123C" in set B has checksum 55.
    const modules = code128('PJJ123C');
    expect(modules).toHaveLength(11 * 9 + 13);
    expect(modules.slice(0, 11)).toBe('11010010000');
    expect(modules.slice(-24, -13)).toBe('11101000110');
    expect(modules.slice(-13)).toBe('1100011101011');
  });

  it('writes each character as three bars and three spaces in eleven modules', () => {
    const modules = code128('261031-0047');
    expect(modules).toHaveLength(11 * 13 + 13);
    for (let at = 0; at < modules.length - 13; at += 11) {
      const symbol = modules.slice(at, at + 11);
      expect(symbol.startsWith('1') && symbol.endsWith('0'), symbol).toBe(true);
      expect(symbol.match(/1+/g)).toHaveLength(3);
    }
  });

  it('refuses a character outside set B', () => {
    expect(() => code128('৳')).toThrow();
  });

  it('draws as bars: each run of modules one bar, the spaces between left out', () => {
    expect(barsOf('1101100')).toEqual([
      { at: 0, width: 2 },
      { at: 3, width: 2 },
    ]);
    const modules = code128('261031-0047');
    const inked = barsOf(modules).reduce((sum, bar) => sum + bar.width, 0);
    expect(inked).toBe(modules.split('').filter((each) => each === '1').length);
  });
});

describe('labelItemParts', () => {
  const attribute = (value: string, variantDefining: boolean, design?: true) => ({
    value,
    variantDefining,
    ...(design ? { design } : {}),
  });

  it('writes an item as its name and quantity', () => {
    expect(
      labelItemParts({
        productName: 'Cotton T-shirt',
        quantity: '2.000',
        sku: 'CT-1',
        attributes: [attribute('M', true)],
      }),
    ).toEqual({ name: 'Cotton T-shirt', details: [], quantity: '×2' });
  });

  it("adds a design's variant, what was asked, and its SKU last (PD-9)", () => {
    expect(
      labelItemParts({
        productName: 'Irani burka',
        quantity: '1.000',
        sku: 'IB-D2-54',
        attributes: [
          attribute('Stripe', true, true),
          attribute('54', true),
          attribute('Silk', false),
        ],
        captured: [{ name: 'Name', value: 'Rumi' }],
      }),
    ).toEqual({
      name: 'Irani burka',
      details: ['Stripe · 54 · Name: Rumi', 'IB-D2-54'],
      quantity: '×1',
    });
    expect(
      labelItemParts({
        productName: 'Photo frame',
        quantity: '3',
        sku: null,
        attributes: [attribute('Beach', true, true)],
      }).details,
    ).toEqual(['Beach']);
  });

  it('adds the add-ons ticked on every line, before a design line’s SKU (PF-08, decision 9)', () => {
    const addOns = [{ optionName: 'নিকাব' }, { optionName: 'পিন সেট' }];
    expect(
      labelItemParts({
        productName: 'হিজাব সেট',
        quantity: '1',
        sku: 'HS-D1-M',
        attributes: [attribute('গোলাপি', true, true), attribute('M', true)],
        modifiers: addOns,
      }).details,
    ).toEqual(['গোলাপি · M', '+ নিকাব', '+ পিন সেট', 'HS-D1-M']);
    expect(
      labelItemParts({
        productName: 'Cotton T-shirt',
        quantity: '1',
        sku: 'CT-1',
        attributes: [attribute('M', true)],
        modifiers: addOns,
      }).details,
    ).toEqual(['+ নিকাব', '+ পিন সেট']);
    expect(
      labelItemParts({
        productName: 'Cotton T-shirt',
        quantity: '1',
        attributes: [],
        modifiers: [],
      }).details,
    ).toEqual([]);
  });
});
