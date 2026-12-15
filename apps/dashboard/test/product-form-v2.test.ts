import { describe, expect, it } from 'vitest';
import { AttributeDataType, StockTracking } from '@lytronix/validators';
import { groupsOf } from '../src/lib/add-ons';
import {
  changedParts,
  createBody as created,
  NEW_PRODUCT,
  type ProductForm,
} from '../src/lib/product-form';
import {
  addOnsList,
  colourAttributeOf,
  colourChoices,
  differingPrices,
  groupedStrip,
  itemFactors,
  itemRows,
  newStockSummary,
  optionRoom,
  skuSummary,
  stripTiles,
  typedItemPrice,
  v2Body,
  withAddOnsList,
  withSplit,
  withTypedNames,
} from '../src/lib/product-form-v2';
import { reconcile, type SplitAttribute } from '../src/lib/variant-matrix';

// The product form v2 on the web (the owner 2026-12-14; the sketch's `pfw-*`): the strip's tiles, each item's price and
// stock, the options on the card, the add-ons and the rows of আরও সেটিংস.

const DESIGN = 'a-design';

/** POST /products' body, read as a record (a combo's body has none of a product's stock fields). */
const createBody = (form: ProductForm): Record<string, unknown> => created(form);
const SIZE = 'a-size';
const COLOUR = 'a-colour';

const split = (
  attributeId: string,
  values: string[],
  swatch: (value: string) => string | null = () => null,
): SplitAttribute => ({
  attributeId,
  name: attributeId,
  dataType: AttributeDataType.EnumSingle,
  unitKind: null,
  options: values.map((value) => ({
    id: `${attributeId}:${value}`,
    value,
    swatchColor: swatch(value),
    swatchImage: null,
  })),
});

/** Three photos, each its own design (PD-3): `d1`, `d2`, `d3`, named as the server stores an untyped one. */
function threeDesigns(patch: Partial<ProductForm> = {}): ProductForm {
  return {
    ...NEW_PRODUCT,
    imageIds: ['p1', 'p2', 'p3'],
    photoDesigns: { p1: 'd1', p2: 'd2', p3: 'd3' },
    designs: [
      { key: 'd1', id: 'd1', number: 1, name: 'ডিজাইন 1' },
      { key: 'd2', id: 'd2', number: 2, name: 'D2' },
      { key: 'd3', id: null, number: null, name: '' },
    ],
    ...patch,
  };
}

function withSplits(form: ProductForm, splits: SplitAttribute[]): ProductForm {
  return { ...form, splits, variants: reconcile(splits, [], []) };
}

const designSplit = split(DESIGN, ['d1', 'd2', 'd3']);
// The design split's options are the designs, by key.
designSplit.options = designSplit.options.map((option) => ({ ...option, id: option.value }));

describe('the photos strip (`pfw-short`, `pfw-nodesign`, `pfw-full`)', () => {
  it('shows every photo its own tile, the first the cover, until the seller groups or names one', () => {
    const form = threeDesigns();
    expect(groupedStrip(form)).toBe(false);
    expect(stripTiles(form, false)).toEqual([
      { kind: 'photo', photoId: 'p1', plain: false, cover: true },
      { kind: 'photo', photoId: 'p2', plain: false, cover: false },
      { kind: 'photo', photoId: 'p3', plain: false, cover: false },
    ]);
  });

  it('groups once a design has two photos, a tile per design where its cover is', () => {
    const form = threeDesigns({ photoDesigns: { p1: 'd1', p2: 'd1', p3: 'd3' } });
    expect(groupedStrip(form)).toBe(true);
    expect(stripTiles(form, true)).toEqual([
      { kind: 'design', key: 'd1', photoIds: ['p1', 'p2'], name: '' },
      { kind: 'design', key: 'd3', photoIds: ['p3'], name: '' },
    ]);
  });

  it('groups once a design is named, the typed name only on its tile', () => {
    const form = threeDesigns({
      designs: [
        { key: 'd1', id: 'd1', number: 1, name: 'গোলাপি' },
        { key: 'd2', id: 'd2', number: 2, name: 'ডিজাইন 2' },
        { key: 'd3', id: null, number: null, name: '' },
      ],
    });
    expect(groupedStrip(form)).toBe(true);
    expect(stripTiles(form, true).map((tile) => (tile.kind === 'design' ? tile.name : ''))).toEqual(
      ['গোলাপি', '', ''],
    );
  });

  it('keeps a plain photo a photo of its own, said plain', () => {
    const form = threeDesigns({ photoDesigns: { p1: 'd1', p2: null, p3: 'd1' } });
    expect(stripTiles(form, true)).toEqual([
      { kind: 'design', key: 'd1', photoIds: ['p1', 'p3'], name: '' },
      { kind: 'photo', photoId: 'p2', plain: true, cover: false },
    ]);
  });
});

describe('the designs names sheet (`pfw-designs`, PF-13)', () => {
  it('keeps a typed name, keeps a numbered one when left empty, takes a typed one off when cleared', () => {
    const designs = [
      { key: 'd1', id: 'd1', number: 1, name: 'ডিজাইন 1' },
      { key: 'd2', id: 'd2', number: 2, name: 'নীল' },
      { key: 'd3', id: null, number: null, name: '' },
    ];
    expect(withTypedNames(designs, { d1: '', d2: '', d3: ' সবুজ ' })).toEqual([
      { key: 'd1', id: 'd1', number: 1, name: 'ডিজাইন 1' },
      { key: 'd2', id: 'd2', number: 2, name: '' },
      { key: 'd3', id: null, number: null, name: 'সবুজ' },
    ]);
  });
});

describe('each item (`pfw-items`, PF-06)', () => {
  const sizes = split(SIZE, ['M', 'XL']);
  const colours = split(COLOUR, ['কালো', 'মেরুন'], (value) =>
    value === 'কালো' ? '#1D1D1D' : '#7A1F2B',
  );

  it('makes designs × sizes × colours, each named by its typed design name and its values', () => {
    const form = withSplits(
      threeDesigns({
        designs: [
          { key: 'd1', id: 'd1', number: 1, name: 'গোলাপি' },
          { key: 'd2', id: 'd2', number: 2, name: 'D2' },
          { key: 'd3', id: null, number: null, name: '' },
        ],
      }),
      [designSplit, sizes, colours],
    );
    const rows = itemRows(form, DESIGN);
    expect(rows).toHaveLength(12);
    expect(rows[0]?.label).toBe('গোলাপি · M · কালো');
    expect(rows[0]?.designKey).toBe('d1');
    // A design never named says nothing of itself: "ডিজাইন 2" shows nowhere.
    expect(rows[4]?.label).toBe('M · কালো');
    expect(rows[1]?.swatch).toEqual({ swatchColor: '#7A1F2B', swatchImage: null });
  });

  it('sums the factors: designs once grouped, photos before', () => {
    const form = withSplits(threeDesigns(), [designSplit, sizes, colours]);
    const ids = { design: DESIGN, size: SIZE, colour: COLOUR };
    expect(itemFactors(form, ids, true)).toEqual({
      factors: [
        { kind: 'designs', count: 3, name: DESIGN },
        { kind: 'sizes', count: 2, name: SIZE },
        { kind: 'colours', count: 2, name: COLOUR },
      ],
      items: 12,
    });
    expect(itemFactors(form, ids, false).factors[0]?.kind).toBe('photos');
    expect(
      itemFactors(withSplits(NEW_PRODUCT, [split('a-fabric', ['জর্জেট'])]), ids, false),
    ).toEqual({ factors: [{ kind: 'other', count: 1, name: 'a-fabric' }], items: 1 });
  });

  it('keeps the main price as none, so the item follows it; any other price as typed', () => {
    expect(typedItemPrice('850', '850')).toBe('');
    expect(typedItemPrice('850.00', '850')).toBe('');
    expect(typedItemPrice('950', '850')).toBe('950');
    // Partly typed is kept as typed.
    expect(typedItemPrice('85', '850')).toBe('85');
    expect(typedItemPrice('99.', '850')).toBe('99.');
    // No main price yet: every price is the item's own.
    expect(typedItemPrice('850', '')).toBe('850');
  });

  it('counts the items priced apart', () => {
    const form = withSplits({ ...NEW_PRODUCT, price: '850' }, [sizes]);
    form.variants = form.variants.map((row, at) => ({ ...row, price: at === 1 ? '950' : '' }));
    expect(differingPrices(form)).toBe(1);
  });
});

describe('a new product as v2 saves it (decision 8)', () => {
  const sizes = split(SIZE, ['M', 'L', 'XL']);

  it('counts no stock while every box is empty', () => {
    const form = withSplits({ ...NEW_PRODUCT, name: 'Polo', price: '650' }, [sizes]);
    const body = createBody(v2Body(form));
    expect(body.stockTracking).toBe(StockTracking.NotTracked);
    expect(body.sharedStock).toBeUndefined();
    for (const variant of body.variants as Record<string, unknown>[])
      expect(variant).not.toHaveProperty('openingStock');
  });

  it('counts every item once one has a number, an empty box 0 (none on the shelf)', () => {
    const form = withSplits({ ...NEW_PRODUCT, name: 'Polo', price: '650' }, [sizes]);
    form.variants = form.variants.map((row, at) => ({
      ...row,
      openingStock: at === 0 ? '5' : at === 2 ? '2' : '',
    }));
    const body = createBody(v2Body(form));
    expect(body.stockTracking).toBe(StockTracking.Tracked);
    const variants = body.variants as Record<string, unknown>[];
    expect(variants.map((variant) => variant.openingStock)).toEqual([5, undefined, 2]);
    expect(body).not.toHaveProperty('sharedOpeningStock');
  });

  it('sends an item at the main price as none, one priced apart as its own', () => {
    const form = withSplits({ ...NEW_PRODUCT, name: 'Polo', price: '850' }, [sizes]);
    form.variants = form.variants.map((row, at) => ({ ...row, price: at === 2 ? '950' : '850' }));
    const variants = createBody(v2Body(form)).variants as Record<string, unknown>[];
    expect(variants.map((variant) => variant.price)).toEqual([null, null, 950]);
  });

  it('counts a product of one item from its one box, and keeps what each unit cost', () => {
    const one = { ...NEW_PRODUCT, name: 'Mug', price: '300', openingStock: '12', unitCost: '180' };
    const body = createBody(v2Body(one));
    expect(body.stockTracking).toBe(StockTracking.Tracked);
    expect((body.variants as Record<string, unknown>[])[0]).toMatchObject({
      openingStock: 12,
      openingUnitCost: 180,
    });
    expect(createBody(v2Body({ ...one, openingStock: '' })).stockTracking).toBe(
      StockTracking.NotTracked,
    );
  });

  it('always counts a shop type that keeps batches or serials', () => {
    const form = {
      ...NEW_PRODUCT,
      settings: { ...NEW_PRODUCT.settings, batchTracked: true },
    };
    expect(v2Body(form).settings.stockTracking).toBe(StockTracking.Tracked);
  });

  it('sends the add-ons as one group the shopper ticks any of, beside the other groups', () => {
    const spice = {
      name: 'ঝাল',
      minSelect: 1,
      maxSelect: 1,
      options: [
        { name: 'কম', priceChange: '0', isDefault: true },
        { name: 'বেশি', priceChange: '0', isDefault: false },
      ],
    };
    const groups = withAddOnsList(
      [spice],
      [
        { name: 'নিকাব', price: '150' },
        { name: 'পিন সেট', price: '60' },
      ],
      'অ্যাড-অন',
    );
    expect(addOnsList(groups)).toEqual([
      { name: 'নিকাব', price: '150', imageId: null, thumbnail: null },
      { name: 'পিন সেট', price: '60', imageId: null, thumbnail: null },
    ]);
    const body = createBody({ ...NEW_PRODUCT, name: 'Hijab', price: '850', addOns: groups });
    expect(body.modifierGroups).toEqual([
      {
        name: 'ঝাল',
        minSelect: 1,
        maxSelect: 1,
        options: [
          { name: 'কম', priceChange: 0, isDefault: true, imageId: null },
          { name: 'বেশি', priceChange: 0, isDefault: false, imageId: null },
        ],
      },
      {
        name: 'অ্যাড-অন',
        minSelect: 0,
        maxSelect: 2,
        options: [
          { name: 'নিকাব', priceChange: 150, isDefault: false, imageId: null },
          { name: 'পিন সেট', priceChange: 60, isDefault: false, imageId: null },
        ],
      },
    ]);
  });
});

describe('the options on the card (decisions 5, 6)', () => {
  it('leaves room for three, the designs one of them', () => {
    expect(optionRoom(NEW_PRODUCT)).toBe(3);
    expect(optionRoom({ splits: [designSplit, split(SIZE, ['M'])] })).toBe(1);
    expect(optionRoom({ splits: [designSplit, split(SIZE, ['M']), split(COLOUR, ['কালো'])] })).toBe(
      0,
    );
  });

  it('puts a size before a colour, replaces one in place, and takes one out with its last value', () => {
    const colours = split(COLOUR, ['কালো']);
    const sizes = split(SIZE, ['M']);
    expect(
      withSplit([designSplit, colours], sizes, COLOUR).map((each) => each.attributeId),
    ).toEqual([DESIGN, SIZE, COLOUR]);
    const more = split(SIZE, ['M', 'L']);
    expect(withSplit([designSplit, sizes, colours], more, COLOUR)[1]).toBe(more);
    expect(
      withSplit([designSplit, sizes], split(SIZE, [])).map((each) => each.attributeId),
    ).toEqual([DESIGN]);
    expect(
      withSplit([designSplit], split('a-fabric', ['জর্জেট'])).map((each) => each.attributeId),
    ).toEqual([DESIGN, 'a-fabric']);
  });

  it('finds the platform colour attribute by either spelling', () => {
    const library = [
      { name: 'Size', scope: 'platform', retired: false },
      { name: 'Color', scope: 'platform', retired: false },
    ];
    expect(colourAttributeOf(library)?.name).toBe('Color');
    expect(colourAttributeOf([{ name: 'Colour', scope: 'platform', retired: false }])?.name).toBe(
      'Colour',
    );
    expect(colourAttributeOf([{ name: 'Colour', scope: 'shop', retired: false }])).toBeUndefined();
  });

  it('offers the product colours, the palette ready ones in the shop language, then the shop own swatched ones', () => {
    const choices = colourChoices(
      'bn',
      [
        {
          id: 'o-1',
          value: 'কালো',
          scope: 'shop',
          retired: false,
          swatchColor: '#000000',
          swatchImage: null,
        },
        {
          id: 'o-2',
          value: 'ছাপা',
          scope: 'shop',
          retired: false,
          swatchColor: null,
          swatchImage: { id: 'm', urls: { main: 'x', thumbnail: 'x' } },
        },
        {
          id: 'o-3',
          value: 'Grey',
          scope: 'platform',
          retired: false,
          swatchColor: '#9E9E9E',
          swatchImage: null,
        },
        {
          id: 'o-4',
          value: 'পুরনো',
          scope: 'shop',
          retired: true,
          swatchColor: '#111111',
          swatchImage: null,
        },
      ],
      [{ id: 'o-5', value: 'সোনালি', swatchColor: '#D4AF37', swatchImage: null }],
    );
    expect(choices.map((each) => each.value)).toEqual([
      'সোনালি',
      'কালো',
      'মেরুন',
      'সাদা',
      'নীল',
      'ছাপা',
    ]);
    expect(colourChoices('en', [], [])[0]?.value).toBe('Black');
  });
});

describe('the rows of আরও সেটিংস (PF-07)', () => {
  it('says the stock: nothing set, the one item, or per item', () => {
    expect(newStockSummary(NEW_PRODUCT)).toEqual({ kind: 'none' });
    expect(newStockSummary({ ...NEW_PRODUCT, openingStock: '7' })).toEqual({
      kind: 'one',
      count: '7',
    });
    const form = withSplits(NEW_PRODUCT, [split(SIZE, ['M', 'L'])]);
    expect(newStockSummary(form)).toEqual({ kind: 'none' });
    form.variants = form.variants.map((row, at) => ({ ...row, openingStock: at === 0 ? '4' : '' }));
    expect(newStockSummary(form)).toEqual({ kind: 'items', total: 4 });
  });

  it('says the SKU: made for you, the one item, or how many items have their own', () => {
    expect(skuSummary(NEW_PRODUCT)).toEqual({ kind: 'auto' });
    expect(skuSummary({ ...NEW_PRODUCT, single: { sku: 'MUG-1', barcode: '' } })).toEqual({
      kind: 'one',
      sku: 'MUG-1',
    });
    const form = withSplits(NEW_PRODUCT, [split(SIZE, ['M', 'L'])]);
    form.variants = form.variants.map((row, at) => ({ ...row, sku: at === 0 ? 'P-M' : '' }));
    expect(skuSummary(form)).toEqual({ kind: 'items', count: 1 });
  });
});

describe('add-on pictures (PF-08; the owner approved their column 2026-12-15)', () => {
  const image = (id: string) => ({ id, urls: { main: `/m/${id}`, thumbnail: `/t/${id}` } });
  const saved = groupsOf({
    modifierGroups: [
      {
        id: 'g-1',
        name: 'ঝাল',
        minSelect: 1,
        maxSelect: 1,
        options: [
          { id: 'o-1', name: 'কম', priceChange: '0.00', isDefault: true, image: image('m-mild') },
          { id: 'o-2', name: 'বেশি', priceChange: '0.00', isDefault: false, image: null },
        ],
      },
      {
        id: 'g-2',
        name: 'অ্যাড-অন',
        minSelect: 0,
        maxSelect: 2,
        options: [
          {
            id: 'o-3',
            name: 'নিকাব',
            priceChange: '150.00',
            isDefault: false,
            image: image('m-niqab'),
          },
          // An older server gives no picture at all.
          { id: 'o-4', name: 'পিন সেট', priceChange: '60.00', isDefault: false },
        ],
      },
    ],
  });
  const form = (addOns: typeof saved): ProductForm => ({
    ...NEW_PRODUCT,
    name: 'Hijab',
    price: '850',
    addOns,
  });

  it('reads each picture with its thumbnail, and lists the plain group with them', () => {
    expect(saved[0]?.options[0]).toMatchObject({ imageId: 'm-mild', thumbnail: '/t/m-mild' });
    expect(saved[1]?.options[1]).toMatchObject({ imageId: null, thumbnail: null });
    expect(addOnsList(saved)).toEqual([
      { name: 'নিকাব', price: '150', imageId: 'm-niqab', thumbnail: '/t/m-niqab' },
      { name: 'পিন সেট', price: '60', imageId: null, thumbnail: null },
    ]);
  });

  it('sends every picture by its id in a new product, none as null, another group keeping its own', () => {
    const groups = withAddOnsList(
      saved,
      [
        { name: 'নিকাব', price: '150', imageId: 'm-niqab', thumbnail: '/t/m-niqab' },
        { name: 'আন্ডারক্যাপ', price: '80', imageId: 'm-new', thumbnail: '/t/m-new' },
      ],
      'অ্যাড-অন',
    );
    expect(groups[1]?.options[1]).toMatchObject({ imageId: 'm-new', thumbnail: '/t/m-new' });
    const body = createBody(form(groups));
    const sent = body.modifierGroups as { options: { name: string; imageId: string | null }[] }[];
    expect(sent.map((group) => group.options.map((option) => option.imageId))).toEqual([
      ['m-mild', null],
      ['m-niqab', 'm-new'],
    ]);
  });

  it('an edit sends the add-ons when a picture is changed, taken off or given; never when kept', () => {
    const before = form(saved);
    const list = addOnsList(saved);
    const after = (next: typeof list) => form(withAddOnsList(saved, next, 'অ্যাড-অন'));
    const fields = (next: ProductForm) =>
      changedParts(before, next).find((part) => part.part === 'fields');
    expect(fields(after(list))).toBeUndefined();
    const changed = fields(
      after(
        list.map((each, at) =>
          at === 0 ? { ...each, imageId: 'm-other', thumbnail: '/t/o' } : each,
        ),
      ),
    );
    expect(changed?.body.modifierGroups?.[1]?.options[0]).toMatchObject({ imageId: 'm-other' });
    // The other group's picture rides along, kept.
    expect(changed?.body.modifierGroups?.[0]?.options[0]).toMatchObject({ imageId: 'm-mild' });
    const removed = fields(
      after(
        list.map((each, at) => (at === 0 ? { ...each, imageId: null, thumbnail: null } : each)),
      ),
    );
    expect(removed?.body.modifierGroups?.[1]?.options[0]).toMatchObject({ imageId: null });
    const given = fields(
      after(
        list.map((each, at) =>
          at === 1 ? { ...each, imageId: 'm-pins', thumbnail: '/t/p' } : each,
        ),
      ),
    );
    expect(given?.body.modifierGroups?.[1]?.options[1]).toMatchObject({ imageId: 'm-pins' });
  });
});
