import { describe, expect, it, vi } from 'vitest';

// The words read the app's language from i18n.ts, which reaches Expo's storage; the tests read Bangla.
vi.mock('../src/i18n', () => ({ currentLanguage: () => 'bn' }));

const rules = await import('../src/catalogue/rules');
type ProductForm = import('../src/catalogue/rules').ProductForm;
type ProductDetail = import('../src/catalogue/model').ProductDetail;
type AttributeOption = import('../src/catalogue/model').AttributeOption;

// The product form v2 (the owner 2026-12-14; the sketch's PF-01…PF-13): the app's own rules beside the shared ones in
// packages/validators (product-form.ts).

const DESIGN = 'aaaaaaaa-0000-4000-8000-00000000d0d0';
const SIZE = { id: 'size-attr', name: 'Size' };
const COLOUR = { id: 'colour-attr', name: 'Color' };
const FABRIC = { id: 'fabric-attr', name: 'কাপড়' };
const M = { id: 'size-m', value: 'M' };
const L = { id: 'size-l', value: 'L' };
const XL = { id: 'size-xl', value: 'XL' };
const BLACK = { id: 'c-black', value: 'কালো', swatchColor: '#1D1D1D', swatchImage: null };
const MAROON = { id: 'c-maroon', value: 'মেরুন', swatchColor: '#7A1F2B', swatchImage: null };

function keys(): () => string {
  let n = 0;
  return () => `key-${String((n += 1))}`;
}

/** A new product typed: its photos each a design (the design split following). */
function typed(photos: string[], key = keys()): ProductForm {
  return rules.withDesignSplit(
    rules.withPhotos({ ...rules.NEW_PRODUCT, name: 'হিজাব সেট', price: '850' }, photos, true, key),
    DESIGN,
    'ডিজাইন',
  );
}

const IDS = { design: DESIGN, size: SIZE.id, colour: COLOUR.id };

describe('the items: designs × sizes × colours (+ the seller’s own) (decision 7, PF-02, PF-04)', () => {
  it('makes one item of each design, size and colour, designs first', () => {
    let form = typed(['p1', 'p2', 'p3']);
    form = rules.withOptions(form, SIZE, [M, L, XL]);
    form = rules.withOptions(form, COLOUR, [BLACK, MAROON]);
    const matrix = rules.itemMatrix(form, IDS);
    expect(matrix.parts.map((part) => [part.kind, part.count])).toEqual([
      ['design', 3],
      ['size', 3],
      ['colour', 2],
    ]);
    expect(matrix.items).toBe(18);
    expect(form.variants).toHaveLength(18);
    expect(form.variants[0]?.optionIds).toEqual(['key-1', 'size-m', 'c-black']);
    expect(rules.manyItems(form)).toBe(true);
  });

  it('takes the seller’s own option as one more factor, named by it', () => {
    const form = rules.withOptions(typed(['p1']), FABRIC, [
      { id: 'f-1', value: 'জর্জেট' },
      { id: 'f-2', value: 'শিফন' },
    ]);
    const matrix = rules.itemMatrix(form, IDS);
    expect(matrix.parts.map((part) => [part.kind, part.name, part.count])).toEqual([
      ['design', 'ডিজাইন', 1],
      ['other', 'কাপড়', 2],
    ]);
    expect(matrix.items).toBe(2);
  });

  it('is one item with no option at all', () => {
    expect(rules.itemMatrix(rules.NEW_PRODUCT, IDS)).toEqual({ parts: [], items: 1 });
    expect(rules.manyItems(rules.NEW_PRODUCT)).toBe(false);
  });

  it('keeps the limit: 3 options with the designs, 100 items (decision 6)', () => {
    let form = typed(['p1', 'p2']);
    form = rules.withOptions(form, SIZE, [M, L]);
    expect(rules.mayAddOption(form)).toBe(true);
    expect(rules.optionsFit(form.splits, [{ attributeId: COLOUR.id, count: 2 }])).toBe(true);
    form = rules.withOptions(form, COLOUR, [BLACK]);
    expect(rules.mayAddOption(form)).toBe(false);
    expect(rules.optionsFit(form.splits, [{ attributeId: FABRIC.id, count: 2 }])).toBe(false);
    // Taking one out makes room again; changing one already there always fits.
    expect(
      rules.optionsFit(form.splits, [
        { attributeId: COLOUR.id, count: 0 },
        { attributeId: FABRIC.id, count: 2 },
      ]),
    ).toBe(true);
    expect(rules.optionsFit(form.splits, [{ attributeId: SIZE.id, count: 3 }])).toBe(true);
    // 2 designs × 51 sizes is past 100 items.
    expect(rules.optionsFit(form.splits, [{ attributeId: SIZE.id, count: 51 }])).toBe(false);
  });
});

describe('each item’s price and stock (PF-06)', () => {
  const sized = (): ProductForm => rules.withOptions(typed(['p1', 'p2']), SIZE, [M, XL]);

  it('groups the items by design, labelled by their other values, at the main price', () => {
    const form = sized();
    const groups = rules.itemGroups(form, DESIGN);
    expect(groups.map((group) => group.design)).toEqual(['key-1', 'key-2']);
    expect(groups[0]?.rows.map((row) => [row.label, row.price, row.differs])).toEqual([
      ['M', '850', false],
      ['XL', '850', false],
    ]);
  });

  it('sends an item’s own price only where it differs from the product’s', () => {
    let form = sized();
    form = {
      ...form,
      variants: rules.withItem(form.variants, ['key-1', 'size-xl'], { price: '950' }),
    };
    form = {
      ...form,
      variants: rules.withItem(form.variants, ['key-2', 'size-m'], { price: '850' }),
    };
    const groups = rules.itemGroups(form, DESIGN);
    expect(groups[0]?.rows[1]).toMatchObject({ price: '950', differs: true });
    expect(groups[1]?.rows[0]).toMatchObject({ price: '850', differs: false });
    const body = rules.createBody(form, new Map()) as { variants: { price: number | null }[] };
    expect(body.variants.map((row) => row.price)).toEqual([null, 950, null, null]);
    // "সবগুলোর দাম একসাথে": every item at one price.
    const every = rules.withEveryItem(form.variants, { price: '900' });
    expect(every.every((row) => row.price === '900')).toBe(true);
  });

  it('counts nothing when every box is empty, and every item once one is typed', () => {
    const form = sized();
    expect(rules.countsStock(form)).toBe(false);
    expect((rules.createBody(form, new Map()) as { stockTracking: string }).stockTracking).toBe(
      'not_tracked',
    );
    const one = {
      ...form,
      variants: rules.withItem(form.variants, ['key-2', 'size-xl'], { openingStock: '4' }),
    };
    expect(rules.countsStock(one)).toBe(true);
    const body = rules.createBody(one, new Map()) as {
      stockTracking: string;
      variants: { openingStock?: number }[];
    };
    expect(body.stockTracking).toBe('tracked');
    expect(body.variants.map((row) => row.openingStock)).toEqual([0, 0, 0, 4]);
  });

  it('keeps the buying price with the items that start with stock (PF-07’s কেনা দাম)', () => {
    let form = sized();
    form = {
      ...form,
      cost: '500',
      variants: rules.withItem(form.variants, ['key-1', 'size-m'], { openingStock: '3' }),
    };
    const body = rules.createBody(form, new Map()) as {
      variants: { openingStock?: number; openingUnitCost?: number }[];
    };
    expect(body.variants[0]).toMatchObject({ openingStock: 3, openingUnitCost: 500 });
    expect(body.variants[1]).not.toHaveProperty('openingUnitCost');
  });

  it('says an item price that isn’t one', () => {
    const form = sized();
    const bad = {
      ...form,
      variants: rules.withItem(form.variants, ['key-1', 'size-m'], { price: '৯৫০' }),
    };
    expect(rules.problemsOf(bad).items).toBe('notAPrice');
  });
});

describe('the swatches (decision 5, PF-04, PF-09, PF-10)', () => {
  it('offers the product’s colours first, then the ready four, then the shop’s own with a swatch', () => {
    const shop = {
      options: [
        { id: 'p-black', value: 'Black', scope: 'platform' as const, swatchColor: '#000000' },
        { id: 's-olive', value: 'জলপাই', scope: 'shop' as const, swatchColor: '#6B7A2A' },
        { id: 's-plain', value: 'নকশা', scope: 'shop' as const },
        { id: 's-maroon', value: 'মেরুন', scope: 'shop' as const, swatchColor: '#7A1F2B' },
      ],
    };
    const choices = rules.colourChoices('bn', shop, [MAROON]);
    expect(choices.map((choice) => choice.value)).toEqual([
      'মেরুন',
      'কালো',
      'সাদা',
      'নীল',
      'জলপাই',
    ]);
    expect(choices[1]?.pick).toEqual({ kind: 'colour', hex: '#1D1D1D' });
    expect(rules.colourChoices('en', undefined, []).map((choice) => choice.value)).toEqual([
      'Black',
      'Maroon',
      'White',
      'Blue',
    ]);
  });

  it('reads a value’s swatch, and paints only a shop’s own value that differs', () => {
    const picture = { id: 'm-1', urls: { main: 'a', thumbnail: 'b' } };
    expect(rules.pickOf({ swatchImage: picture })).toEqual({ kind: 'picture', mediaId: 'm-1' });
    expect(rules.pickOf({ swatchColor: '#7A1F2B' })).toEqual({ kind: 'colour', hex: '#7A1F2B' });
    expect(rules.pickOf({})).toEqual({ kind: 'none' });
    const own: AttributeOption = { id: 'o', value: 'মেরুন', scope: 'shop', swatchColor: '#7A1F2B' };
    expect(rules.needsPaint(own, { kind: 'colour', hex: '#7a1f2b' })).toBe(false);
    expect(rules.needsPaint(own, { kind: 'colour', hex: '#C62828' })).toBe(true);
    expect(rules.needsPaint(own, { kind: 'picture', mediaId: 'm-1' })).toBe(true);
    expect(
      rules.needsPaint({ ...own, scope: 'platform' }, { kind: 'colour', hex: '#C62828' }),
    ).toBe(false);
    expect(rules.needsPaint(own, { kind: 'none' })).toBe(false);
  });

  it('keeps the values in the order asked, as the server answered them', () => {
    const answered: AttributeOption[] = [
      { id: 'b', value: 'শিফন', scope: 'shop' },
      {
        id: 'a',
        value: 'জর্জেট',
        scope: 'shop',
        swatchImage: { id: 'm', urls: { main: 'x', thumbnail: 'y' } },
      },
    ];
    expect(rules.usedOptionsOf(['জর্জেট', 'শিফন', 'কটন'], answered)).toEqual([
      { id: 'a', value: 'জর্জেট', swatchColor: null, swatchImage: answered[1]?.swatchImage },
      { id: 'b', value: 'শিফন', swatchColor: null, swatchImage: null },
    ]);
  });

  it('finds the seller’s own option by its name, never the designs', () => {
    const attributes = [
      {
        id: DESIGN,
        name: 'কাপড়',
        dataType: 'enum_single',
        scope: 'platform' as const,
        retired: false,
        options: [],
      },
      {
        id: 'f',
        name: 'কাপড়',
        dataType: 'enum_single',
        scope: 'shop' as const,
        retired: false,
        options: [],
      },
    ];
    expect(rules.attributeNamed(attributes, ' কাপড় ', DESIGN)?.id).toBe('f');
    expect(rules.attributeNamed(attributes, 'ওজন', DESIGN)).toBeUndefined();
  });
});

describe('design names (PF-13: a name shows only when typed)', () => {
  it('shows no numbered name, and groups the strip once a design is named or holds two photos', () => {
    const form = typed(['p1', 'p2', 'p3']);
    expect(form.designs.map((design) => rules.shownName(design))).toEqual(['', '', '']);
    expect(rules.stripGrouped(form)).toBe(false);
    const named = rules.withTypedName(form, 'key-2', 'নীল');
    expect(rules.shownName(named.designs[1] ?? { name: '' })).toBe('নীল');
    expect(rules.stripGrouped(named)).toBe(true);
    const two = rules.withChoice(form, 'p2', { kind: 'same', key: 'key-1' });
    expect(rules.stripGrouped(two)).toBe(true);
  });

  it('keeps a saved design’s numbered name when left blank, and takes a typed one off', () => {
    const saved = {
      ...rules.NEW_PRODUCT,
      imageIds: ['p1', 'p2'],
      photoDesigns: { p1: 'd1', p2: 'd2' },
      designs: [
        { key: 'd1', id: 'd1', number: 1, name: 'ডিজাইন 1' },
        { key: 'd2', id: 'd2', number: 2, name: 'গোলাপি' },
      ],
    };
    expect(rules.shownName(saved.designs[0] ?? { name: '' })).toBe('');
    // Blank on a numbered name: nothing renamed.
    expect(rules.withTypedName(saved, 'd1', ' ')).toBe(saved);
    // A typed name cleared goes back to its number when sent.
    const cleared = rules.withTypedName(saved, 'd2', '');
    expect(cleared.designs[1]?.name).toBe('');
    const labels = rules.designLabels(cleared.designs, 3, 'ডিজাইন');
    expect(rules.imagesBody(cleared, labels).designs).toEqual([
      { key: 'd1', id: 'd1', name: 'ডিজাইন 1' },
      { key: 'd2', id: 'd2', name: 'ডিজাইন 2' },
    ]);
  });
});

/** A saved one-item product with an add-on group, a restaurant's choice, a policy and a weight. */
function savedProduct(): ProductDetail {
  return {
    id: 'prod-1',
    kind: 'standard',
    parts: [],
    name: 'হিজাব সেট',
    description: null,
    basePrice: '850.00',
    stockUnit: 'piece',
    stockTracking: 'not_tracked',
    batchTracked: false,
    serialTracked: false,
    sharedStock: false,
    weightKg: '0.300',
    modifierGroups: [
      {
        id: 'g-1',
        name: 'অ্যাড-অন',
        minSelect: 0,
        maxSelect: 2,
        options: [
          {
            id: 'o-1',
            name: 'নিকাব',
            priceChange: '150.00',
            isDefault: false,
            image: { id: 'img-niqab', urls: { main: 'nm', thumbnail: 'nt' } },
          },
          { id: 'o-2', name: 'পিন সেট', priceChange: '60.00', isDefault: false, image: null },
        ],
      },
      {
        id: 'g-2',
        name: 'প্যাকিং',
        minSelect: 1,
        maxSelect: 1,
        options: [
          { id: 'o-3', name: 'সাধারণ', priceChange: '0.00', isDefault: true },
          {
            id: 'o-4',
            name: 'গিফট',
            priceChange: '50.00',
            isDefault: false,
            image: { id: 'img-gift', urls: { main: 'gm', thumbnail: 'gt' } },
          },
        ],
      },
    ],
    paymentPolicy: 'partial_advance',
    advanceAmount: '200.00',
    sizeChart: null,
    deliveryZoneIds: [],
    active: true,
    archived: false,
    categoryIds: [],
    primaryCategoryId: null,
    stockState: 'in',
    variantAttributes: [],
    variants: [
      {
        id: 'v-1',
        optionIds: [],
        sku: 'HS',
        barcode: null,
        price: null,
        effectivePrice: '850.00',
        weightKg: null,
        deliveryCharge: null,
        deliveryMode: null,
        packAmount: null,
        active: true,
        stockState: 'in',
      },
    ],
    images: [{ id: 'img-1', urls: { main: 'm', thumbnail: 't' }, designId: null }],
    designs: [],
    nextDesignNumber: 1,
    hasOrders: false,
    video: null,
  };
}

describe('add-ons, payment policy and আরও সেটিংস on a new product (PF-07, PF-08, PF-12)', () => {
  it('sends the add-ons as one group the shopper ticks any of', () => {
    // The niqab's picture is one of the product's photos (PF-08, the owner 2026-12-15); the pin set has none.
    const form = {
      ...typed(['p1']),
      addOns: [
        { name: 'নিকাব', price: '150', imageId: 'p1' },
        { name: 'পিন সেট', price: '60' },
      ],
    };
    const body = rules.createBody(form, new Map(), 'অ্যাড-অন') as Record<string, unknown>;
    expect(body.modifierGroups).toEqual([
      {
        name: 'অ্যাড-অন',
        minSelect: 0,
        maxSelect: 2,
        options: [
          { name: 'নিকাব', priceChange: 150, isDefault: false, imageId: 'p1' },
          { name: 'পিন সেট', priceChange: 60, isDefault: false, imageId: null },
        ],
      },
    ]);
    expect(rules.createBody(typed(['p1']), new Map())).not.toHaveProperty('modifierGroups');
  });

  it('sends its own policy only, a partial advance with its amount', () => {
    const base = typed(['p1']);
    expect(rules.createBody(base, new Map())).not.toHaveProperty('paymentPolicy');
    expect(
      rules.createBody(
        { ...base, paymentPolicy: 'partial_advance', advanceAmount: '200' },
        new Map(),
      ),
    ).toMatchObject({ paymentPolicy: 'partial_advance', advanceAmount: 200 });
    expect(
      rules.createBody({ ...base, paymentPolicy: 'none', advanceAmount: '200' }, new Map()),
    ).toMatchObject({ paymentPolicy: 'none', advanceAmount: null });
    expect(rules.problemsOf({ ...base, paymentPolicy: 'partial_advance' }).advance).toBe(
      'required',
    );
  });

  it('sends the weight, whether it shows, and a one-item product’s SKU and barcode', () => {
    const body = rules.createBody(
      {
        ...rules.NEW_PRODUCT,
        name: 'মধু',
        price: '450',
        weightKg: '0.5',
        active: false,
        sku: ' HONEY-1 ',
        barcode: '8901',
      },
      new Map(),
    );
    expect(body).toMatchObject({
      weightKg: 0.5,
      active: false,
      stockTracking: 'not_tracked',
      variants: [{ optionIds: [], sku: 'HONEY-1', barcode: '8901' }],
    });
  });
});

describe('an edit is the same form, filled (decision 12)', () => {
  it('reads the add-ons, the policy, the weight and the one item’s SKU', () => {
    const form = rules.formOf(savedProduct());
    expect(form.addOns).toEqual([
      { name: 'নিকাব', price: '150', imageId: 'img-niqab' },
      { name: 'পিন সেট', price: '60', imageId: null },
    ]);
    expect(form.paymentPolicy).toBe('partial_advance');
    expect(form.advanceAmount).toBe('200');
    expect(form.weightKg).toBe('0.3');
    expect(form.sku).toBe('HS');
    expect(rules.changedParts(form, form, new Map(), false)).toEqual([]);
  });

  it('sends the add-ons with the other groups kept, the policy, the weight and showing as fields', () => {
    const before = rules.formOf(savedProduct());
    const after: ProductForm = {
      ...before,
      addOns: [{ name: 'নিকাব', price: '160', imageId: 'img-niqab' }],
      paymentPolicy: 'none',
      weightKg: '',
      active: false,
      settings: { ...before.settings, stockUnit: 'pack' },
    };
    const parts = rules.changedParts(before, after, new Map(), false, 'অ্যাড-অন');
    expect(parts).toHaveLength(1);
    const fields = parts[0]?.body as Record<string, unknown>;
    expect(fields).toMatchObject({
      paymentPolicy: 'none',
      advanceAmount: null,
      weightKg: null,
      active: false,
      stockUnit: 'pack',
    });
    expect(fields.modifierGroups).toEqual([
      {
        name: 'অ্যাড-অন',
        minSelect: 0,
        maxSelect: 1,
        options: [{ name: 'নিকাব', priceChange: 160, isDefault: false, imageId: 'img-niqab' }],
      },
      {
        name: 'প্যাকিং',
        minSelect: 1,
        maxSelect: 1,
        options: [
          { name: 'সাধারণ', priceChange: 0, isDefault: true, imageId: null },
          { name: 'গিফট', priceChange: 50, isDefault: false, imageId: 'img-gift' },
        ],
      },
    ]);
  });

  it('sends nothing for the add-ons while their pictures stay as they were', () => {
    const before = rules.formOf(savedProduct());
    const same = { ...before, addOns: before.addOns.map((addOn) => ({ ...addOn })) };
    expect(rules.changedParts(before, same, new Map(), false)).toEqual([]);
  });

  it('sends the add-ons when only a picture changes, is added or is taken off', () => {
    const before = rules.formOf(savedProduct());
    const optionsOf = (after: ProductForm) => {
      const parts = rules.changedParts(before, after, new Map(), false, 'অ্যাড-অন');
      const groups = (
        parts[0]?.body as { modifierGroups: { options: { imageId: string | null }[] }[] }
      ).modifierGroups;
      expect(parts.map((part) => part.part)).toEqual(['fields']);
      // The packing group's gift keeps its own picture every time.
      expect(groups[1]?.options[1]?.imageId).toBe('img-gift');
      return groups[0]?.options.map((option) => option.imageId);
    };
    const withPictures = (niqab: string | null, pins: string | null): ProductForm => ({
      ...before,
      addOns: [
        { name: 'নিকাব', price: '150', imageId: niqab },
        { name: 'পিন সেট', price: '60', imageId: pins },
      ],
    });
    // Changed: the niqab's picture is now a product photo.
    expect(optionsOf(withPictures('img-1', null))).toEqual(['img-1', null]);
    // Added: the pin set gets one, the niqab keeps its own.
    expect(optionsOf(withPictures('img-niqab', 'img-new'))).toEqual(['img-niqab', 'img-new']);
    // Taken off: the niqab's picture removed.
    expect(optionsOf(withPictures(null, null))).toEqual([null, null]);
  });

  it('sends a one-item product’s new SKU as its variants', () => {
    const before = rules.formOf(savedProduct());
    const parts = rules.changedParts(before, { ...before, sku: 'HS-2' }, new Map(), false);
    expect(parts).toEqual([
      {
        part: 'variants',
        body: { variantAttributes: [], variants: [{ optionIds: [], sku: 'HS-2', barcode: null }] },
      },
    ]);
  });
});
