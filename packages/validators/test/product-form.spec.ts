import { describe, expect, it } from 'vitest';
import {
  addOnsOf,
  itemStockOf,
  offersReadyOptions,
  ownItemPrice,
  pricesDiffering,
  READY_COLOURS,
  shownDesignName,
  SWATCH_PALETTE,
  swatchBody,
  withFlatAddOns,
  type AddOnGroupShape,
  updateProductSchema,
} from '../src';

// The product form v2 (the owner 2026-12-14, PF-01…PF-13 and `pfw-*`): the rules the seller app's form, the dashboard's
// and the storefront share.

describe('shownDesignName (PF-13: a name shows only when the seller typed it)', () => {
  it('hides every numbered name a form or the server gave', () => {
    for (const name of ['D3', 'd12', 'ডিজাইন 3', 'ডিজাইন ৩', 'Design 3', 'design  14', ' ডিজাইন1 '])
      expect(shownDesignName(name)).toBe('');
  });

  it('shows a typed name as typed, trimmed', () => {
    expect(shownDesignName(' গোলাপি ')).toBe('গোলাপি');
    expect(shownDesignName('Stripe')).toBe('Stripe');
    // A word with a number that isn't the numbered name is the seller's.
    expect(shownDesignName('ডিজাইন 3 নতুন')).toBe('ডিজাইন 3 নতুন');
    expect(shownDesignName('Dhaka 2')).toBe('Dhaka 2');
  });

  it('is empty for no name', () => {
    expect(shownDesignName('')).toBe('');
    expect(shownDesignName(null)).toBe('');
    expect(shownDesignName(undefined)).toBe('');
  });
});

describe('ownItemPrice (PF-06: each item starts at the main price)', () => {
  it('follows the product when empty, the same as the main price, or not a price', () => {
    expect(ownItemPrice('', '850')).toBeNull();
    expect(ownItemPrice('850', '850')).toBeNull();
    expect(ownItemPrice('850.00', '850')).toBeNull();
    expect(ownItemPrice('abc', '850')).toBeNull();
  });

  it('keeps a price of its own', () => {
    expect(ownItemPrice('950', '850')).toBe(950);
    expect(ownItemPrice(' 99.5 ', '850')).toBe(99.5);
    // No main price typed yet: any price is the item's own.
    expect(ownItemPrice('950', '')).toBe(950);
  });

  it('counts the items priced differently', () => {
    expect(pricesDiffering(['850', '', '950', '1000'], '850')).toBe(2);
    expect(pricesDiffering([], '850')).toBe(0);
  });
});

describe('itemStockOf (decision 8: empty is not counted; any number counts them all)', () => {
  it('counts nothing when every box is empty', () => {
    expect(itemStockOf(['', ' ', ''])).toEqual({ tracked: false, counts: [0, 0, 0] });
    expect(itemStockOf([])).toEqual({ tracked: false, counts: [] });
  });

  it('counts every item once one has a number, an empty box as 0', () => {
    expect(itemStockOf(['5', '', '2'])).toEqual({ tracked: true, counts: [5, 0, 2] });
    expect(itemStockOf(['0'])).toEqual({ tracked: true, counts: [0] });
  });

  it('takes a box that is not a count as 0', () => {
    expect(itemStockOf(['3', '-1', 'x'])).toEqual({ tracked: true, counts: [3, 0, 0] });
  });
});

describe('size and colour (decision 5, PF-04, PF-09)', () => {
  it('comes ready-made for clothing shop types only', () => {
    expect(offersReadyOptions('clothing')).toBe(true);
    expect(offersReadyOptions('shoes_bags')).toBe(true);
    for (const other of ['cosmetics', 'food_bakery', 'electronics', null, undefined])
      expect(offersReadyOptions(other)).toBe(false);
  });

  it('has twelve named colours in the drawn order, four of them ready', () => {
    expect(SWATCH_PALETTE).toHaveLength(12);
    expect(SWATCH_PALETTE.slice(0, 3).map((colour) => colour.en)).toEqual([
      'Black',
      'White',
      'Maroon',
    ]);
    expect(READY_COLOURS.map((colour) => colour.bn)).toEqual(['কালো', 'মেরুন', 'সাদা', 'নীল']);
    for (const colour of SWATCH_PALETTE) expect(colour.hex).toMatch(/^#[0-9A-F]{6}$/);
  });

  it('sends one swatch, the other cleared', () => {
    expect(swatchBody({ kind: 'colour', hex: '#7a1f2b' })).toEqual({
      swatchColor: '#7A1F2B',
      swatchImageId: null,
    });
    expect(swatchBody({ kind: 'picture', mediaId: 'm-1' })).toEqual({
      swatchColor: null,
      swatchImageId: 'm-1',
    });
    expect(swatchBody({ kind: 'none' })).toEqual({ swatchColor: null, swatchImageId: null });
    // A shade that isn't #RRGGBB is none.
    expect(swatchBody({ kind: 'colour', hex: 'maroon' })).toEqual({
      swatchColor: null,
      swatchImageId: null,
    });
  });
});

describe('add-ons (PF-08: name and extra price, the shopper ticks any)', () => {
  const spice: AddOnGroupShape = {
    name: 'ঝাল',
    minSelect: 1,
    maxSelect: 1,
    options: [
      { name: 'কম', priceChange: '0.00', isDefault: true },
      { name: 'বেশি', priceChange: '0.00' },
    ],
  };
  const extras: AddOnGroupShape = {
    name: 'অ্যাড-অন',
    minSelect: 0,
    maxSelect: 2,
    options: [
      { name: 'নিকাব', priceChange: '150.00', image: { id: 'm-niqab' } },
      { name: 'পিন সেট', priceChange: '60.00', image: null },
    ],
  };

  it('reads the plain group, not a required choice', () => {
    expect(addOnsOf([spice, extras])).toEqual([
      { name: 'নিকাব', price: '150', imageId: 'm-niqab' },
      { name: 'পিন সেট', price: '60', imageId: null },
    ]);
    expect(addOnsOf([spice])).toEqual([]);
    expect(addOnsOf([])).toEqual([]);
  });

  it('adds the list as one group the shopper ticks any of', () => {
    expect(withFlatAddOns([], [{ name: ' নিকাব ', price: '150' }], 'অ্যাড-অন')).toEqual([
      {
        name: 'অ্যাড-অন',
        minSelect: 0,
        maxSelect: 1,
        options: [{ name: 'নিকাব', priceChange: 150, isDefault: false, imageId: null }],
      },
    ]);
  });

  it('replaces the plain group in place and keeps the others', () => {
    const next = withFlatAddOns(
      [extras, spice],
      [
        { name: 'নিকাব', price: '160', imageId: 'm-niqab' },
        { name: '', price: '10' },
        { name: 'আন্ডারক্যাপ', price: '', imageId: null },
      ],
      'Add-ons',
    );
    expect(next).toHaveLength(2);
    expect(next[0]).toEqual({
      name: 'অ্যাড-অন',
      minSelect: 0,
      maxSelect: 2,
      options: [
        { name: 'নিকাব', priceChange: 160, isDefault: false, imageId: 'm-niqab' },
        { name: 'আন্ডারক্যাপ', priceChange: 0, isDefault: false, imageId: null },
      ],
    });
    expect(next[1]?.name).toBe('ঝাল');
    expect(next[1]?.options[0]).toEqual({
      name: 'কম',
      priceChange: 0,
      isDefault: true,
      imageId: null,
    });
  });

  it('drops the plain group when the list is emptied', () => {
    expect(withFlatAddOns([spice, extras], [], 'অ্যাড-অন').map((group) => group.name)).toEqual([
      'ঝাল',
    ]);
  });
});

describe("an add-on's picture on a product save (PF-08, MNU-01)", () => {
  const save = (imageId?: string | null) =>
    updateProductSchema.safeParse({
      modifierGroups: [
        {
          name: 'অ্যাড-অন',
          minSelect: 0,
          maxSelect: 1,
          options: [
            { name: 'নিকাব', priceChange: 150, ...(imageId === undefined ? {} : { imageId }) },
          ],
        },
      ],
    });

  it('takes an image id, none, or nothing said', () => {
    expect(save('8a0c5b2e-4d1f-4c6a-9b3e-2f7d1a6c9e40').success).toBe(true);
    expect(save(null).success).toBe(true);
    expect(save().success).toBe(true);
  });

  it('refuses what is not an id', () => {
    expect(save('niqab.jpg').success).toBe(false);
  });
});
