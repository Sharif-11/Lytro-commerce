import { describe, expect, it, vi } from 'vitest';

// The words read the app's language from i18n.ts, which reaches Expo's storage; the tests read Bangla.
vi.mock('../src/i18n', () => ({ currentLanguage: () => 'bn' }));

const rules = await import('../src/catalogue/rules');
const { routeOf } = await import('../src/hub/links');
const { sharedItems } = await import('../src/lib/share-route');
type ProductForm = import('../src/catalogue/rules').ProductForm;
type ProductDetail = import('../src/catalogue/model').ProductDetail;
type ProductStock = import('../src/catalogue/model').ProductStock;
type ProductSummary = import('../src/catalogue/model').ProductSummary;

const DESIGN = 'aaaaaaaa-0000-4000-8000-00000000d0d0';
const SIZE = { id: 'bbbbbbbb-0000-4000-8000-0000000051e0', name: 'Size' };
const S = { id: 'size-s', value: 'S' };
const M = { id: 'size-m', value: 'M' };

/** Keys made up in turn, so a test can name each new design. */
function keys(): () => string {
  let n = 0;
  return () => `key-${String((n += 1))}`;
}

/** The form after photos join it, each a design, with the design split following (D-06, SH-15). */
function withShots(form: ProductForm, ids: string[], key = keys()): ProductForm {
  return rules.withDesignSplit(rules.withPhotos(form, ids, true, key), DESIGN, 'ডিজাইন');
}

describe('photos as designs (PD-2, PD-3, PD-14)', () => {
  it('makes each new photo a design, numbered from the product’s next', () => {
    const form = withShots(rules.NEW_PRODUCT, ['p1', 'p2', 'p3']);
    expect(form.designs.map((design) => design.key)).toEqual(['key-1', 'key-2', 'key-3']);
    expect(form.photoDesigns).toEqual({ p1: 'key-1', p2: 'key-2', p3: 'key-3' });
    const labels = rules.designLabels(form.designs, 1, 'ডিজাইন');
    expect([...labels.values()]).toEqual(['ডিজাইন 1', 'ডিজাইন 2', 'ডিজাইন 3']);
    // A saved product's next number carries on; a typed name wins, and still takes its number.
    const named = rules.withName(form, 'key-2', 'মেরুন');
    expect([...rules.designLabels(named.designs, 4, 'ডিজাইন').values()]).toEqual([
      'ডিজাইন 4',
      'মেরুন',
      'ডিজাইন 6',
    ]);
  });

  it('groups another photo of a design under it, and drops a design left with no photo (D-08)', () => {
    const form = withShots(rules.NEW_PRODUCT, ['p1', 'p2']);
    const same = rules.withChoice(form, 'p2', { kind: 'same', key: 'key-1' });
    expect(same.designs.map((design) => design.key)).toEqual(['key-1']);
    expect(rules.photosOf(same, 'key-1')).toEqual(['p1', 'p2']);
    const plain = rules.withChoice(same, 'p2', { kind: 'not' });
    expect(plain.photoDesigns.p2).toBeNull();
    const own = rules.withChoice(plain, 'p2', { kind: 'own' }, () => 'key-9');
    expect(own.designs.map((design) => design.key)).toEqual(['key-1', 'key-9']);
    expect(rules.withoutPhoto(own, 'p2').designs.map((design) => design.key)).toEqual(['key-1']);
  });

  it('sends each photo with its design and each new design keyed, a saved one by its id', () => {
    const form = withShots(rules.NEW_PRODUCT, ['p1', 'p2']);
    const body = rules.imagesBody(form, rules.designLabels(form.designs, 1, 'ডিজাইন'));
    expect(body).toEqual({
      photos: [
        { mediaId: 'p1', design: 'key-1' },
        { mediaId: 'p2', design: 'key-2' },
      ],
      designs: [
        { key: 'key-1', name: 'ডিজাইন 1' },
        { key: 'key-2', name: 'ডিজাইন 2' },
      ],
    });
  });

  it('keeps photos plain where designs may not be: a combo, or a product with orders and none yet (PD-11)', () => {
    const base = { splits: [], designAttributeId: DESIGN };
    expect(rules.mayHaveDesigns({ ...base, combo: true, hasOrders: false, designs: 0 })).toBe(
      false,
    );
    expect(rules.mayHaveDesigns({ ...base, combo: false, hasOrders: true, designs: 0 })).toBe(
      false,
    );
    expect(rules.mayHaveDesigns({ ...base, combo: false, hasOrders: true, designs: 2 })).toBe(true);
    expect(rules.mayHaveDesigns({ ...base, combo: false, hasOrders: false, designs: 0 })).toBe(
      true,
    );
  });
});

describe('designs × sizes (ATR-04, ATR-11, D-10)', () => {
  it('splits by design first, then size: 3 designs × 2 sizes are 6 variants', () => {
    const form = rules.withSizes(withShots(rules.NEW_PRODUCT, ['p1', 'p2', 'p3']), SIZE, [S, M]);
    expect(form.splits.map((split) => split.attributeId)).toEqual([DESIGN, SIZE.id]);
    expect(form.variants.map((row) => row.optionIds)).toEqual([
      ['key-1', 'size-s'],
      ['key-1', 'size-m'],
      ['key-2', 'size-s'],
      ['key-2', 'size-m'],
      ['key-3', 'size-s'],
      ['key-3', 'size-m'],
    ]);
  });

  it('keeps what was typed in a row when a size or a design comes or goes', () => {
    let form = rules.withSizes(withShots(rules.NEW_PRODUCT, ['p1', 'p2'], keys()), SIZE, [S, M]);
    form = { ...form, variants: rules.withSizePrice(form.variants, 'size-m', '1350') };
    expect(rules.sizePrices(form.variants, [S, M])).toEqual({ 'size-s': '', 'size-m': '1350' });
    // A third design joins: its rows start blank, the others keep M's price.
    form = rules.withDesignSplit(
      rules.withPhotos(form, ['p3'], true, () => 'key-3'),
      DESIGN,
      'ডিজাইন',
    );
    expect(form.variants).toHaveLength(6);
    expect(
      form.variants.filter((row) => row.price === '1350').map((row) => row.optionIds[0]),
    ).toEqual(['key-1', 'key-2']);
    // Sizes gone: one variant per design; the design split stays.
    const free = rules.withSizes(form, SIZE, []);
    expect(free.splits.map((split) => split.attributeId)).toEqual([DESIGN]);
    expect(free.variants.map((row) => row.optionIds)).toEqual([['key-1'], ['key-2'], ['key-3']]);
  });

  it('refuses past 100 variants (ATR-14)', () => {
    const many = Array.from({ length: 11 }, (_, n) => ({ id: `s${String(n)}`, value: String(n) }));
    const form = rules.withSizes(
      withShots(
        rules.NEW_PRODUCT,
        Array.from({ length: 10 }, (_, n) => `p${String(n)}`),
      ),
      SIZE,
      many,
    );
    expect(rules.overLimit(form.splits)).toBe(true);
    expect(rules.problemsOf({ ...form, name: 'x', price: '1' }).variants).toBe('tooManyVariants');
  });
});

describe('a new product in one request (PRD-01, PD-16, §7.50)', () => {
  const typed = (form: ProductForm): ProductForm => ({
    ...form,
    name: ' সুতি শাড়ি ',
    price: '2450',
  });

  it('counts no stock when none is typed', () => {
    const body = rules.createBody(typed(rules.NEW_PRODUCT), new Map());
    expect(body).toMatchObject({
      name: 'সুতি শাড়ি',
      basePrice: 2450,
      stockTracking: 'not_tracked',
    });
    expect(body).not.toHaveProperty('variants');
    expect(body).not.toHaveProperty('sharedStock');
  });

  it('keeps one variant’s count as its own stock on the shelf', () => {
    const body = rules.createBody(
      { ...typed(rules.NEW_PRODUCT), stock: { box: '12', split: false } },
      new Map(),
    );
    expect(body).toMatchObject({
      stockTracking: 'tracked',
      variants: [{ optionIds: [], openingStock: 12 }],
    });
  });

  it('shares one count across designs and sizes, a pack of one each (INV-24)', () => {
    const form = rules.withSizes(withShots(typed(rules.NEW_PRODUCT), ['p1', 'p2']), SIZE, [S, M]);
    const body = rules.createBody({ ...form, stock: { box: '20', split: false } }, new Map());
    expect(body).toMatchObject({
      stockTracking: 'tracked',
      sharedStock: true,
      sharedOpeningStock: 20,
    });
    const variants = (body as { variants: { packAmount?: number; openingStock?: number }[] })
      .variants;
    expect(variants).toHaveLength(4);
    expect(variants.every((row) => row.packAmount === 1 && row.openingStock === undefined)).toBe(
      true,
    );
  });

  it('gives each design × size its own count when split, and names new designs by key', () => {
    const form = rules.withSizes(withShots(typed(rules.NEW_PRODUCT), ['p1', 'p2']), SIZE, [S, M]);
    const counts = ['3', '0', '5', '2'];
    const split = {
      ...form,
      stock: { box: '', split: true },
      variants: form.variants.map((row, at) => ({ ...row, openingStock: counts[at] ?? '' })),
    };
    const body = rules.createBody(split, rules.designLabels(split.designs, 1, 'ডিজাইন')) as Record<
      string,
      unknown
    >;
    expect(body.stockTracking).toBe('tracked');
    expect(body.sharedStock).toBeUndefined();
    expect(body.variantAttributes).toEqual([
      { attributeId: DESIGN, optionIds: ['key-1', 'key-2'] },
      { attributeId: SIZE.id, optionIds: ['size-s', 'size-m'] },
    ]);
    expect((body.variants as { openingStock: number }[]).map((row) => row.openingStock)).toEqual([
      3, 0, 5, 2,
    ]);
    expect(body.photos).toEqual([
      { mediaId: 'p1', design: 'key-1' },
      { mediaId: 'p2', design: 'key-2' },
    ]);
  });

  it('asks for every box or none when split (§7.50), and a whole number of pieces', () => {
    const form = rules.withSizes(withShots(typed(rules.NEW_PRODUCT), ['p1']), SIZE, [S, M]);
    const gap = {
      ...form,
      stock: { box: '', split: true },
      variants: form.variants.map((row, at) => ({ ...row, openingStock: at === 0 ? '4' : '' })),
    };
    expect(rules.problemsOf(gap).stock).toBe('stockGaps');
    expect(rules.countProblem('2.5', 'piece')).toBe('whole');
    expect(rules.countProblem('-1', 'piece')).toBe('negative');
    expect(rules.countProblem('2.5', 'kg')).toBeNull();
  });

  it('starts batch-kept products counted, with no stock until the stock page adds it', () => {
    const form = {
      ...typed(rules.NEW_PRODUCT),
      settings: { ...rules.NEW_PRODUCT.settings, batchTracked: true },
      stock: { box: '9', split: false },
    };
    const body = rules.createBody(form, new Map());
    expect(body).toMatchObject({ stockTracking: 'tracked', batchTracked: true });
    expect(body).not.toHaveProperty('variants');
  });

  it('refuses no name and a price that is not one', () => {
    expect(rules.problemsOf(rules.NEW_PRODUCT)).toMatchObject({
      name: 'required',
      price: 'required',
    });
    expect(rules.problemsOf({ ...rules.NEW_PRODUCT, name: 'a', price: '৳৫০' }).price).toBe(
      'notAPrice',
    );
    expect(rules.problemsOf({ ...rules.NEW_PRODUCT, name: 'a', price: '99.50' })).toEqual({});
  });
});

/** A saved product with two designs and sizes S, M. */
function saved(): ProductDetail {
  return {
    id: 'prod-1',
    kind: 'standard',
    parts: [],
    name: 'চিকনকারি কুর্তি',
    description: null,
    basePrice: '1250.00',
    stockUnit: 'piece',
    stockTracking: 'tracked',
    batchTracked: false,
    serialTracked: false,
    sharedStock: false,
    sizeChart: null,
    deliveryZoneIds: [],
    active: true,
    archived: false,
    categoryIds: [],
    primaryCategoryId: null,
    stockState: 'in',
    variantAttributes: [
      {
        attributeId: DESIGN,
        name: 'Design',
        dataType: 'enum_single',
        options: [
          { id: 'd-white', value: 'সাদা' },
          { id: 'd-pink', value: 'গোলাপি' },
        ],
      },
      { attributeId: SIZE.id, name: 'Size', dataType: 'enum_single', options: [S, M] },
    ],
    variants: [
      ['v1', 'd-white', 'size-s'],
      ['v2', 'd-white', 'size-m'],
      ['v3', 'd-pink', 'size-s'],
      ['v4', 'd-pink', 'size-m'],
    ].map(([id = '', design = '', size = '']) => ({
      id,
      optionIds: [design, size],
      sku: `K-${id}`,
      barcode: null,
      price: null,
      effectivePrice: '1250.00',
      weightKg: null,
      deliveryCharge: null,
      deliveryMode: null,
      packAmount: null,
      active: true,
      stockState: 'in' as const,
    })),
    images: [
      { id: 'img-1', urls: { main: 'm1', thumbnail: 't1' }, designId: 'd-white' },
      { id: 'img-2', urls: { main: 'm2', thumbnail: 't2' }, designId: 'd-pink' },
    ],
    designs: [
      { id: 'd-white', name: 'সাদা', number: 1, photoIds: ['img-1'] },
      { id: 'd-pink', name: 'গোলাপি', number: 2, photoIds: ['img-2'] },
    ],
    nextDesignNumber: 3,
    hasOrders: true,
    video: null,
  };
}

describe('an edit sends only what changed, part by part (PD-16)', () => {
  it('sends nothing for an untouched product, and the fields alone for a new name', () => {
    const form = rules.formOf(saved());
    const labels = rules.designLabels(form.designs, form.nextDesignNumber, 'ডিজাইন');
    expect(rules.changedParts(form, form, labels, false)).toEqual([]);
    expect(rules.changedParts(form, { ...form, name: 'লিনেন কুর্তি' }, labels, false)).toEqual([
      { part: 'fields', body: { name: 'লিনেন কুর্তি' } },
    ]);
  });

  it('sends the photos before the variants a new design makes, its SKU kept on the old rows', () => {
    const before = rules.formOf(saved());
    const after = rules.withDesignSplit(
      rules.withPhotos(before, ['img-3'], true, () => 'key-new'),
      DESIGN,
      'ডিজাইন',
    );
    const labels = rules.designLabels(after.designs, after.nextDesignNumber, 'ডিজাইন');
    const parts = rules.changedParts(before, after, labels, false);
    expect(parts.map((part) => part.part)).toEqual(['images', 'variants']);
    const variants = parts[1]?.body as { variants: { optionIds: string[]; sku: string | null }[] };
    expect(variants.variants).toHaveLength(6);
    expect(variants.variants[0]).toMatchObject({ optionIds: ['d-white', 'size-s'], sku: 'K-v1' });
    expect(variants.variants[4]).toMatchObject({ optionIds: ['key-new', 'size-s'], sku: null });
    expect(labels.get('key-new')).toBe('ডিজাইন 3');
  });

  it('takes a size chart off with null, and sends the zones as a list', () => {
    const before = rules.formOf(saved());
    const own = {
      ...before.chart,
      own: true,
      rows: [
        ['', 'বুক'],
        ['M', '38'],
      ],
    };
    const parts = rules.changedParts(
      before,
      { ...before, chart: own, deliveryZoneIds: ['z-1'] },
      new Map(),
      false,
    );
    expect(parts).toEqual([
      { part: 'zones', body: { zoneIds: ['z-1'] } },
      {
        part: 'chart',
        body: {
          rows: [
            ['', 'বুক'],
            ['M', '38'],
          ],
        },
      },
    ]);
    expect(rules.chartBody({ ...own, own: false })).toBeNull();
  });
});

describe('the list and the product page (D-01, D-04)', () => {
  const row = (change: Partial<ProductSummary>): ProductSummary => ({
    id: 'p',
    kind: 'standard',
    name: 'x',
    basePrice: '1250.00',
    minPrice: null,
    maxPrice: null,
    active: true,
    stockState: 'in',
    primaryCategoryId: null,
    variantCount: 1,
    designCount: 3,
    stockTracking: 'tracked',
    available: '12.000',
    image: null,
    ...change,
  });

  it('says what a row can sell, low, out, or that stock is not counted', () => {
    expect(rules.stockLineOf(row({}))).toEqual({ kind: 'sell', n: 12, low: false });
    expect(rules.stockLineOf(row({ stockState: 'low', available: '4.000' }))).toEqual({
      kind: 'sell',
      n: 4,
      low: true,
    });
    expect(rules.stockLineOf(row({ stockState: 'out', available: '0.000' }))).toEqual({
      kind: 'out',
    });
    expect(rules.stockLineOf(row({ stockTracking: 'not_tracked', available: null }))).toEqual({
      kind: 'untracked',
    });
    // A server before PR C: the state alone.
    expect(rules.stockLineOf(row({ stockTracking: undefined }))).toEqual({
      kind: 'state',
      state: 'in',
    });
  });

  it('draws the grid by design × size, red when out, yellow when low', () => {
    const stock: ProductStock = {
      productId: 'prod-1',
      stockTracking: 'tracked',
      state: 'in',
      shared: null,
      variants: [
        {
          variantId: 'v4',
          optionIds: ['d-pink', 'size-m'],
          retired: false,
          onHand: '2',
          reserved: '0',
          available: '2',
          state: 'in',
        },
        {
          variantId: 'v1',
          optionIds: ['d-white', 'size-s'],
          retired: false,
          onHand: '6',
          reserved: '1',
          available: '5',
          state: 'in',
        },
        {
          variantId: 'v2',
          optionIds: ['d-white', 'size-m'],
          retired: false,
          onHand: '1',
          reserved: '0',
          available: '1',
          state: 'low',
        },
        {
          variantId: 'v3',
          optionIds: ['d-pink', 'size-s'],
          retired: false,
          onHand: '0',
          reserved: '0',
          available: '0',
          state: 'out',
        },
        {
          variantId: 'gone',
          optionIds: [],
          retired: true,
          onHand: '3',
          reserved: '0',
          available: '3',
          state: 'in',
        },
      ],
    };
    expect(rules.stockCells(saved(), stock)).toEqual([
      { variantId: 'v1', label: 'সাদা · S', available: 5, waiting: 1, onHand: 6, tone: 'ok' },
      { variantId: 'v2', label: 'সাদা · M', available: 1, waiting: 0, onHand: 1, tone: 'low' },
      { variantId: 'v3', label: 'গোলাপি · S', available: 0, waiting: 0, onHand: 0, tone: 'out' },
      { variantId: 'v4', label: 'গোলাপি · M', available: 2, waiting: 0, onHand: 2, tone: 'ok' },
    ]);
    expect(rules.stockTotals(stock)).toEqual({ canSell: 11, waiting: 1, onHand: 12 });
  });

  it('asks the list for a search, a category and the archived ones', () => {
    expect(rules.listQuery(rules.NO_FILTER, 1)).toBe('page=1');
    expect(
      rules.listQuery({ search: ' কুর্তি ', categoryId: 'uncategorized', archived: true }, 2),
    ).toBe(
      'search=%E0%A6%95%E0%A7%81%E0%A6%B0%E0%A7%8D%E0%A6%A4%E0%A6%BF&categoryId=uncategorized&archived=true&page=2',
    );
  });

  it('links a product on the shop’s own address, by its id', () => {
    expect(rules.shopHost('megh-fashion', null, 'https://lytro.app')).toBe(
      'megh-fashion.lytro.app',
    );
    expect(rules.shopHost('megh', 'megh.shop', 'https://lytro.app')).toBe('megh.shop');
    expect(rules.productLink('megh-fashion.lytro.app', 'prod-1')).toBe(
      'https://megh-fashion.lytro.app/l/prod-1',
    );
  });

  it('reads the last 30 days to today in Dhaka', () => {
    expect(rules.lastThirtyDays(new Date('2026-12-07T19:30:00.000Z'))).toEqual({
      from: '2026-11-09',
      to: '2026-12-08',
    });
  });
});

describe('stock history (D-18)', () => {
  it('merges every variant’s movements, newest first, and signs them', () => {
    const at = (iso: string, id: number) => ({
      id,
      delta: '-1',
      onHandAfter: '0',
      reason: 'sale' as const,
      note: null,
      actor: null,
      createdAt: iso,
    });
    const merged = rules.mergedMovements([
      {
        variantId: 'v1',
        movements: [at('2026-12-03T04:52:00Z', 7), at('2026-12-01T04:00:00Z', 2)],
      },
      { variantId: 'v2', movements: [at('2026-12-02T04:00:00Z', 5)] },
    ]);
    expect(merged.map((each) => [each.variantId, each.id])).toEqual([
      ['v1', 7],
      ['v2', 5],
      ['v1', 2],
    ]);
    expect(rules.signed('-1.000')).toBe('−1');
    expect(rules.signed('20')).toBe('+20');
    expect(rules.movementKind({ reason: 'recount' })).toBe('recount');
    expect(rules.movementKind({ reason: 'damaged' })).toBe('lost');
    expect(rules.movementKind({ reason: 'purchase_receipt' })).toBe('added');
  });
});

describe('photos shared to "নতুন প্রোডাক্ট" (SH-15, SH-16)', () => {
  it('keeps the first 50 photos, sends one video to the video slot, and says so', () => {
    const photos = Array.from({ length: 52 }, (_, n) => ({
      uri: `content://p/${String(n)}`,
      mime: 'image/jpeg',
    }));
    const shared = rules.sharedForProduct([...photos, { uri: 'content://v/1', mime: 'video/mp4' }]);
    expect(shared.photos).toHaveLength(50);
    expect(shared.photos[49]?.uri).toBe('content://p/49');
    expect(shared.video?.uri).toBe('content://v/1');
    expect(shared).toMatchObject({ photoCount: 52, videoCount: 1, capped: true });
    expect(rules.sharedForProduct(photos.slice(0, 3))).toMatchObject({
      capped: false,
      video: null,
    });
  });

  it("reads each file's own type, the share's where it gave none", () => {
    expect(
      sharedItems({
        kind: 'images',
        uris: ['content://a', 'content://b', 'content://c'],
        mime: '*/*',
        mimes: ['image/png', 'video/mp4', ''],
      }),
    ).toEqual([
      { uri: 'content://a', mime: 'image/png' },
      { uri: 'content://b', mime: 'video/mp4' },
      { uri: 'content://c', mime: 'image/*' },
    ]);
    expect(sharedItems({ kind: 'images', uris: ['content://a'], mime: 'image/jpeg' })).toEqual([
      { uri: 'content://a', mime: 'image/jpeg' },
    ]);
  });
});

describe('links into the catalogue (PR C)', () => {
  const id = '7d1c2b8a-1111-4222-8333-944455556666';
  it('opens the list, a product, its edit and a new one natively', () => {
    expect(routeOf('megh', '/megh/products')).toEqual({ screen: 'Products' });
    expect(routeOf('megh', `/products/${id}`)).toEqual({ screen: 'Product', id });
    expect(routeOf('megh', `/megh/products/${id}/edit`)).toEqual({ screen: 'ProductForm', id });
    expect(routeOf('megh', '/megh/products/new')).toEqual({ screen: 'ProductForm', id: null });
  });

  it("leaves the Facebook import and the long editor to the dashboard's page", () => {
    expect(routeOf('megh', '/megh/products/facebook/prices')).toEqual({
      screen: 'Web',
      path: '/megh/products/facebook/prices',
    });
    expect(routeOf('megh', `/megh/products/${id}/edit?full=1`)).toEqual({
      screen: 'Web',
      path: `/megh/products/${id}/edit?full=1`,
    });
  });
});
