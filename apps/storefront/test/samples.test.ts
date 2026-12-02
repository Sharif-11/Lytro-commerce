import { StockState } from '@lytronix/validators/enums';
import { describe, expect, it } from 'vitest';
import {
  SAMPLE_SETS,
  sampleCategoryId,
  sampleChoiceId,
  sampleOptionId,
  sampleProductId,
  sampleSaving,
  sampleVariantId,
  sampleVariants,
  type SampleSet,
} from '@lytronix/validators';
import type { ServerAnswer, ServerCall } from '../src/lib/api/server-api';
import {
  type ProductCard,
  type PublicCategory,
  type PublicShop,
  sharedRequest,
  StorefrontApi,
  type StorefrontShopContext,
} from '../src/lib/api/storefront-api';
import { isNew } from '../src/lib/catalogue/browse';
import { StorefrontEnvironment } from '../src/lib/env';
import {
  PREVIEW_ANSWER_HEADERS,
  PREVIEW_COOKIE,
  previewCookieOptions,
  sampleOrderCookieOptions,
} from '../src/lib/samples/preview-cookie';
import {
  isSampleCategory,
  sampleCard,
  sampleCursorOf,
  sampleList,
  sampleListPlan,
  sampleProduct,
  withSampleCategories,
  withSampleFacts,
} from '../src/lib/samples/sample-catalogue';
import {
  decodeSampleOrder,
  encodeSampleOrder,
  ordersOnlySamples,
  sampleOrderOf,
  trackedOfSample,
} from '../src/lib/samples/sample-order';

// ONBOARDING-FLOW-DESIGN §7.2, STOREFRONT-DESIGN §12: the sample products drawn into a seller's preview of their own shop
// -- the shop's own answers first, the samples after them -- and the guarantees that keep them out of every other view.

const clothing = SAMPLE_SETS['clothing'] as SampleSet;
const cosmetics = SAMPLE_SETS['cosmetics'] as SampleSet;
const NOW = Date.parse('2026-12-01T12:00:00.000Z');

function own(id: string, name: string): PublicCategory {
  return { id, slug: id, name, image: null, cover: null, productCount: 3, children: [] };
}

function realCard(id: string): ProductCard {
  return {
    id,
    slug: id,
    name: id,
    minPrice: '100.00',
    maxPrice: '100.00',
    stockState: StockState.In,
    image: null,
    createdAt: '2026-11-30T00:00:00.000Z',
    swatches: [],
  };
}

/** A set's sample by its key. */
function sampleOf(set: SampleSet, key: string) {
  const found = set.products.find((each) => each.key === key);
  if (!found) throw new Error(key);
  return found;
}

describe('the sample cards and pages', () => {
  it('draws a card as a list draws a product: its photo on the shop host, its prices, no counts sold or badges', () => {
    const panjabi = sampleOf(clothing, 'clothing-embroidered-panjabi');
    const card = sampleCard(clothing, panjabi, 'bn', NOW);
    expect(card).toMatchObject({
      id: sampleProductId(panjabi.key),
      slug: sampleProductId(panjabi.key),
      name: 'এমব্রয়ডারি পাঞ্জাবি',
      minPrice: '1650.00',
      maxPrice: '1650.00',
      minRegularPrice: '1950.00',
      bestDiscount: 15,
      // One of its sizes is low.
      stockState: 'low',
      ordered: 0,
      bestSeller: false,
      left: null,
      hasVideo: false,
      swatches: [],
    });
    expect(card.image?.urls.main).toBe('/samples/clothing/embroidered-panjabi.webp');
    expect(sampleCard(clothing, panjabi, 'en', NOW).name).toBe('Embroidered panjabi');
  });

  it('shows a few left, what is out, colour swatches and a price range as a real card does', () => {
    expect(
      sampleCard(clothing, sampleOf(clothing, 'clothing-velvet-saree'), 'bn', NOW),
    ).toMatchObject({ stockState: 'low', left: 3 });
    expect(
      sampleCard(clothing, sampleOf(clothing, 'clothing-top-and-pant'), 'bn', NOW),
    ).toMatchObject({ stockState: 'out', left: null });
    const saree = sampleCard(clothing, sampleOf(clothing, 'clothing-embroidered-saree'), 'en', NOW);
    expect(saree.swatches.map((swatch) => [swatch.value, swatch.swatchColor])).toEqual([
      ['Teal', '#0f6467'],
      ['Rani pink', '#c2185b'],
      ['Plum', '#5b2a5e'],
    ]);
    const grocery = SAMPLE_SETS['grocery'] as SampleSet;
    expect(sampleCard(grocery, sampleOf(grocery, 'grocery-miniket-rice'), 'bn', NOW)).toMatchObject(
      {
        minPrice: '420.00',
        maxPrice: '2000.00',
        minRegularPrice: '450.00',
        bestDiscount: 6,
        swatches: [],
      },
    );
  });

  it('dates each sample by its days ago, so the newest come first and the fresh ones carry নতুন', () => {
    const abaya = clothing.products.find((each) => each.key === 'clothing-georgette-abaya');
    const kurta = clothing.products.find((each) => each.key === 'clothing-white-cotton-panjabi');
    if (!abaya || !kurta) throw new Error('the samples');
    expect(isNew(sampleCard(clothing, abaya, 'bn', NOW).createdAt, NOW)).toBe(true);
    expect(isNew(sampleCard(clothing, kurta, 'bn', NOW).createdAt, NOW)).toBe(false);
  });

  it("answers a sample's own page with a variant for each choice, cash on delivery, and nothing of another set", () => {
    const key = 'clothing-kids-hoodie';
    const id = sampleProductId(key);
    const product = sampleProduct(clothing, id, 'en');
    expect(product).toMatchObject({
      id,
      name: 'Kids hoodie',
      description: 'A soft, warm hoodie for children.',
      paymentPolicy: 'none',
      primaryCategoryId: sampleCategoryId('clothing-kids'),
      deliveryZoneIds: [],
      combo: null,
    });
    expect(product?.options).toEqual([
      {
        attributeId: sampleOptionId(key),
        name: 'Size',
        dataType: 'enum_single',
        unitKind: null,
        designs: false,
        values: [
          { id: sampleChoiceId(key, '2-3-years'), value: '2-3 years' },
          { id: sampleChoiceId(key, '4-5-years'), value: '4-5 years' },
          { id: sampleChoiceId(key, '6-7-years'), value: '6-7 years' },
        ].map((value) => ({ ...value, swatchColor: null, swatchImage: null })),
      },
    ]);
    expect(product?.variants[0]).toEqual({
      id: sampleVariantId(key, '2-3-years'),
      optionIds: [sampleChoiceId(key, '2-3-years')],
      price: '890.00',
      regularPrice: null,
      stockState: 'in',
      available: true,
    });
    expect(sampleProduct(clothing, id, 'bn')?.options[0]?.values[0]?.value).toBe('২-৩ বছর');
    expect(sampleProduct(cosmetics, id, 'en')).toBeNull();
    expect(sampleProduct(clothing, sampleVariantId(key, '2-3-years'), 'en')).toBeNull();
  });

  it('gives a sample without choices its one variant, and one out of stock a variant that can still be ordered', () => {
    const khimar = sampleProduct(clothing, sampleProductId('clothing-georgette-khimar'), 'en');
    expect(khimar?.options).toEqual([]);
    expect(khimar?.variants).toEqual([
      {
        id: sampleVariantId('clothing-georgette-khimar'),
        optionIds: [],
        price: '650.00',
        regularPrice: null,
        stockState: 'in',
        available: true,
      },
    ]);
    // ORDERS-BEYOND-STOCK: what is out of stock is ordered as anything else; the seller adds stock or says no.
    const out = sampleProduct(clothing, sampleProductId('clothing-top-and-pant'), 'en');
    expect(out?.stockState).toBe('out');
    expect(
      out?.variants.every((variant) => variant.available && variant.stockState === StockState.Out),
    ).toBe(true);
    // A choice priced apart keeps its own price and regular price.
    const grocery = SAMPLE_SETS['grocery'] as SampleSet;
    const rice = sampleProduct(grocery, sampleProductId('grocery-miniket-rice'), 'bn');
    expect(rice?.variants.map((variant) => [variant.price, variant.regularPrice])).toEqual([
      ['420.00', '450.00'],
      ['820.00', null],
      ['2000.00', null],
    ]);
    expect(rice?.options[0]?.name).toBe('ওজন');
  });
});

describe('the shop and its categories in a preview', () => {
  it("adds the set's categories after the shop's own, each with its photo and count", () => {
    const merged = withSampleCategories([own('a', 'Shirts')], clothing, 'en');
    expect(merged.map((each) => each.name)).toEqual([
      'Shirts',
      'Panjabi',
      'Abaya and hijab',
      'Three-piece',
      'Kurtis and tops',
      'Saree',
      'Kids',
    ]);
    const panjabi = merged[1];
    expect(panjabi).toMatchObject({
      id: sampleCategoryId('clothing-panjabi'),
      slug: sampleCategoryId('clothing-panjabi'),
      productCount: 3,
      image: null,
      children: [],
    });
    expect(panjabi?.cover?.urls.main).toBe('/samples/clothing/embroidered-panjabi.webp');
  });

  it('leaves out a sample category the shop has one of its own by the same name, at any depth', () => {
    const tree = [
      { ...own('a', 'Clothes'), children: [own('b', '  পাঞ্জাবি ')] },
      own('c', 'শাড়ি'),
    ];
    const ids = withSampleCategories(tree, clothing, 'bn').map((each) => each.id);
    expect(ids).not.toContain(sampleCategoryId('clothing-panjabi'));
    expect(ids).not.toContain(sampleCategoryId('clothing-saree'));
    expect(ids).toContain(sampleCategoryId('clothing-three-piece'));
    // In English the names differ, so nothing is hidden.
    expect(withSampleCategories(tree, clothing, 'en')).toHaveLength(8);
  });

  it("counts the samples into the shop's products and sale, and takes the Pixel and the opening count away", () => {
    const info = {
      name: 'Megh',
      metaPixelId: '123',
      countsOpens: true,
      productCount: 2,
      sale: { products: 1, bestDiscount: 40 },
    } as unknown as PublicShop;
    // Clothing: 18 samples, 6 of them on sale (the best saving 15%, under the shop's own 40%).
    expect(withSampleFacts(info, clothing)).toMatchObject({
      metaPixelId: null,
      countsOpens: false,
      productCount: 20,
      sale: { products: 7, bestDiscount: 40 },
    });
    const onSale = cosmetics.products.filter((sample) =>
      sampleVariants(sample).some((variant) => sampleSaving(variant) > 0),
    );
    expect(onSale).toHaveLength(6);
    expect(withSampleFacts({ ...info, sale: undefined }, cosmetics).sale).toEqual({
      products: 6,
      bestDiscount: 20,
    });
    // The samples removed: still the seller's own view, with nothing told to Meta.
    expect(withSampleFacts(info, null)).toMatchObject({
      metaPixelId: null,
      countsOpens: false,
      productCount: 2,
    });
    // The shop's own answer is never changed in place: a cache may hold it.
    expect(info.metaPixelId).toBe('123');
  });
});

describe('a list in a preview', () => {
  it('filters by a sample category, a search in either language and what is on sale; sorts as asked', () => {
    const keys = (query: Parameters<typeof sampleList>[1], language: 'bn' | 'en' = 'en') =>
      sampleList(clothing, query, language).map((each) => each.key);
    expect(keys({ category: sampleCategoryId('clothing-panjabi') })).toEqual([
      'clothing-embroidered-panjabi',
      'clothing-white-cotton-panjabi',
      'clothing-premium-panjabi',
    ]);
    expect(keys({ search: 'PANJABI' })).toEqual(keys({ search: 'পাঞ্জাবি' }, 'bn'));
    expect(keys({ search: 'hoodie' })).toEqual(['clothing-kids-hoodie']);
    expect(keys({ onSale: true })).toEqual([
      'clothing-embroidered-panjabi',
      'clothing-embroidered-saree',
      'clothing-unstitched-three-piece',
      'clothing-embroidered-three-piece',
      'clothing-jacket-borka',
      'clothing-bridal-saree',
    ]);
    // The baby romper costs as little as the khimar, but it is out of stock: it comes last.
    expect(keys({ sort: 'price_low' })[0]).toBe('clothing-georgette-khimar');
    expect(keys({ sort: 'price_high' })[0]).toBe('clothing-bridal-saree');
    expect(keys({ sort: 'newest' }).slice(0, 2)).toEqual([
      'clothing-georgette-abaya',
      'clothing-kids-hoodie',
    ]);
    // Three save 15% by the server's own rule (whole percent, rounded down): the set's order breaks the tie.
    expect(keys({ sort: 'discount', onSale: true })).toEqual([
      'clothing-embroidered-panjabi',
      'clothing-unstitched-three-piece',
      'clothing-embroidered-three-piece',
      'clothing-jacket-borka',
      'clothing-embroidered-saree',
      'clothing-bridal-saree',
    ]);
  });

  // The owner, 2026-11-25: a list never hides what is out of stock; it shows it after the rest, in any order.
  it('lists what is out of stock after the rest, whatever the sort', () => {
    const outs = ['clothing-top-and-pant', 'clothing-baby-romper'];
    for (const sort of [undefined, 'newest', 'price_low', 'price_high'] as const) {
      const listed = sampleList(clothing, sort ? { sort } : {}, 'en').map((each) => each.key);
      expect(listed.slice(-2).sort(), sort).toEqual([...outs].sort());
    }
    const kurtis = sampleList(clothing, { category: sampleCategoryId('clothing-kurti') }, 'en');
    expect(kurtis.map((each) => each.key).at(-1)).toBe('clothing-top-and-pant');
  });

  it("knows the set's own categories and its own cursors, never the server's", () => {
    expect(isSampleCategory(clothing, sampleCategoryId('clothing-saree').toUpperCase())).toBe(true);
    expect(isSampleCategory(cosmetics, sampleCategoryId('clothing-saree'))).toBe(false);
    expect(isSampleCategory(clothing, 'panjabi')).toBe(false);
    expect(sampleCursorOf('samples:4')).toBe(4);
    expect(sampleCursorOf('WyJuZXdlc3QiXQ')).toBeNull();
    expect(sampleCursorOf(undefined)).toBeNull();
  });

  it('asks the server nothing for a sample category or once into the samples', () => {
    const category = sampleListPlan(
      clothing,
      { category: sampleCategoryId('clothing-panjabi'), limit: 1 },
      'en',
      NOW,
    );
    expect(category.server).toBeNull();
    const first = category.page(null);
    expect(first?.products.map((each) => each.name)).toEqual(['Embroidered panjabi']);
    expect(first?.nextCursor).toBe('samples:1');
    const next = sampleListPlan(
      clothing,
      { category: sampleCategoryId('clothing-panjabi'), cursor: 'samples:1', limit: 1 },
      'en',
      NOW,
    ).page(null);
    expect(next?.products.map((each) => each.name)).toEqual(['White cotton panjabi']);
    expect(next?.nextCursor).toBe('samples:2');
    const last = sampleListPlan(
      clothing,
      { category: sampleCategoryId('clothing-panjabi'), cursor: 'samples:2', limit: 1 },
      'en',
      NOW,
    ).page(null);
    expect(last?.products.map((each) => each.name)).toEqual(['Premium cotton panjabi']);
    expect(last?.nextCursor).toBeNull();
  });

  it("leaves a picked row, an offer's and one of the shop's own categories to the server alone", () => {
    for (const query of [{ productIds: ['x'] }, { offer: 'eid' }, { category: 'shirts' }]) {
      const plan = sampleListPlan(clothing, query, 'en', NOW);
      expect(plan.server).toEqual(query);
      const page = { products: [realCard('x')], nextCursor: null };
      expect(plan.page(page)).toBe(page);
      expect(plan.page(null)).toBeNull();
    }
  });

  it("puts the shop's own products first, then fills the page with samples and goes on into them", () => {
    const plan = sampleListPlan(clothing, { sort: 'newest', limit: 4 }, 'en', NOW);
    expect(plan.server).toEqual({ sort: 'newest', limit: 4 });
    const page = plan.page({ products: [realCard('mine')], nextCursor: null });
    expect(page?.products.map((each) => each.id)).toEqual([
      'mine',
      sampleProductId('clothing-georgette-abaya'),
      sampleProductId('clothing-kids-hoodie'),
      sampleProductId('clothing-kids-sweater-set'),
    ]);
    expect(page?.nextCursor).toBe('samples:3');
    // While the shop's own list goes on, it is the server's page alone.
    const more = { products: [realCard('mine')], nextCursor: 'WyJuZXdlc3QiXQ' };
    expect(plan.page(more)).toBe(more);
    // A full last page of the shop's own: the samples start on the next.
    const full = plan.page({
      products: ['a', 'b', 'c', 'd'].map(realCard),
      nextCursor: null,
    });
    expect(full?.products).toHaveLength(4);
    expect(full?.nextCursor).toBe('samples:0');
    // A category the server no longer shows stays not found.
    expect(plan.page(null)).toBeNull();
  });

  it('ends with no cursor when a search finds no sample', () => {
    const plan = sampleListPlan(clothing, { search: 'laptop' }, 'en', NOW);
    expect(plan.page({ products: [], nextCursor: null })).toEqual({
      products: [],
      nextCursor: null,
    });
  });
});

const env = new StorefrontEnvironment({
  SERVER_URL: 'http://server:3000/',
  PLATFORM_DOMAIN: 'lytro.app',
  STOREFRONT_SECRET: 'storefront-secret',
});
const shop: StorefrontShopContext = {
  slug: 'megh',
  storefrontEnabled: true,
  key: 'lytro_pk_abc',
  origin: 'https://megh.lytro.app',
  mainHost: null,
  publicOrigin: 'https://megh.lytro.app',
};
const shopper = {
  host: 'megh.lytro.app',
  clientAddress: null,
  language: 'en' as const,
  visitor: 'Vb3sQ0mX5n_kP7rT2yW9aA',
};
const seller = { ...shopper, preview: { token: 'browser-token', samples: clothing } };

function server(answer: (call: ServerCall) => ServerAnswer<unknown>) {
  const calls: ServerCall[] = [];
  return {
    calls,
    send: <T>(call: ServerCall): Promise<ServerAnswer<T>> => {
      calls.push(call);
      return Promise.resolve(answer(call) as ServerAnswer<T>);
    },
  };
}
const ok = (data: unknown): ServerAnswer<unknown> => ({
  status: 200,
  data,
  code: null,
  details: {},
});
const missing: ServerAnswer<unknown> = { status: 404, data: null, code: 'not_found', details: {} };

describe('StorefrontApi in a preview', () => {
  it('sends the preview token on its own calls, and never on a read every shopper shares', async () => {
    const fake = server((call) =>
      call.path === '/v1/catalogue/categories'
        ? ok({ categories: [own('a', 'Shirts')] })
        : ok({ products: [], nextCursor: null }),
    );
    const api = new StorefrontApi(fake, env, () => NOW);
    const categories = await api.categories(shop, seller);
    expect(categories.length).toBe(7);
    expect(fake.calls[0]?.headers['x-lytro-preview']).toBeUndefined();
    // The categories every shopper reads afterwards are the shop's own: the minute's copy never held a sample.
    expect(await api.categories(shop, shopper)).toEqual([own('a', 'Shirts')]);
    expect(fake.calls).toHaveLength(1);
    await api.products(shop, seller, { sort: 'newest' });
    expect(fake.calls[1]?.headers['x-lytro-preview']).toBe('browser-token');
    await api.products(shop, shopper, { sort: 'newest' });
    expect(fake.calls[2]?.headers['x-lytro-preview']).toBeUndefined();
  });

  it("answers a sample's page in the preview, and asks the server for it anywhere else (not found)", async () => {
    const fake = server(() => missing);
    const api = new StorefrontApi(fake, env, () => NOW);
    const id = sampleProductId('clothing-kids-hoodie');
    expect((await api.product(shop, seller, id)).kind).toBe('found');
    expect(fake.calls).toHaveLength(0);
    expect(await api.product(shop, shopper, id)).toEqual({ kind: 'missing' });
    expect(fake.calls).toHaveLength(1);
    // Another set's sample is no product of this preview either.
    const other = sampleProductId('cosmetics-night-cream');
    expect(await api.product(shop, seller, other)).toEqual({ kind: 'missing' });
  });

  it('asks the lists the server answers in one call, and draws the samples-only ones itself', async () => {
    const fake = server(() =>
      ok({
        lists: [
          { page: { products: [realCard('mine')], nextCursor: null } },
          { page: { products: [realCard('picked')], nextCursor: null } },
        ],
      }),
    );
    const api = new StorefrontApi(fake, env, () => NOW);
    const pages = await api.productLists(shop, seller, [
      { sort: 'newest', limit: 2 },
      { category: sampleCategoryId('clothing-saree') },
      { productIds: ['picked'] },
    ]);
    expect(fake.calls).toHaveLength(1);
    expect(fake.calls[0]?.body).toEqual({ queries: ['sort=newest&limit=2', 'productIds=picked'] });
    expect(pages[0]?.products.map((each) => each.id)).toEqual([
      'mine',
      sampleProductId('clothing-georgette-abaya'),
    ]);
    expect(pages[1]?.products.map((each) => each.name)).toEqual([
      'Embroidered georgette saree',
      'Embroidered velvet saree',
      'Maroon party saree',
    ]);
    expect(pages[2]?.products.map((each) => each.id)).toEqual(['picked']);
  });

  it('reads what a preview token opens, and says nothing for one the server no longer takes', async () => {
    const fake = server((call) =>
      call.headers['x-lytro-preview'] === 'good' ? ok({ samples: 'cosmetics' }) : missing,
    );
    const api = new StorefrontApi(fake, env, () => NOW);
    expect(await api.previewOf(shop, shopper, 'good')).toEqual({
      token: 'good',
      samples: cosmetics,
    });
    expect(fake.calls[0]?.path).toBe('/v1/shop/preview');
    expect(await api.previewOf(shop, shopper, 'ended')).toBeNull();
  });

  it('keeps a request without its preview for the reads every shopper shares', () => {
    expect(sharedRequest(seller)).toEqual(shopper);
    expect(sharedRequest(shopper)).toBe(shopper);
    expect(seller.preview.token).toBe('browser-token');
  });
});

describe('an order of samples in a preview', () => {
  const placed = {
    orderNumber: '261201-4821',
    trackingId: 'K7F2M9QX',
    status: 'pending',
    createdAt: '2026-12-01T12:00:00.000Z',
    items: [
      {
        variantId: sampleVariantId('clothing-kids-hoodie', '4-5-years'),
        productName: 'Kids hoodie',
        attributes: [
          {
            name: 'Size',
            value: '4-5 years',
            dataType: 'enum_single',
            unitKind: null,
            variantDefining: true,
          },
        ],
        thumbnail: '/samples/clothing/kids-hoodie.webp',
        quantity: '2.000',
        stockUnit: 'piece',
        unitPrice: '890.00',
        itemTotal: '1780.00',
        modifiers: [],
      },
    ],
    subtotal: '1780.00',
    deliveryCharge: '130.00',
    discount: '0.00',
    grandTotal: '1910.00',
    codAmount: '1910.00',
    taxes: [],
    purchaseEventId: 'purchase.K7F2M9QX',
    payment: null,
  } as unknown as Parameters<typeof sampleOrderOf>[0];

  it("knows an order of the preview's samples alone from one holding the shop's own", () => {
    const sample = { variantId: sampleVariantId('clothing-kids-hoodie', '4-5-years'), quantity: 1 };
    const plain = { variantId: sampleVariantId('clothing-georgette-khimar'), quantity: 2 };
    expect(ordersOnlySamples(clothing, { items: [sample, plain] })).toBe(true);
    expect(ordersOnlySamples(clothing, { items: [sample, { variantId: 'x', quantity: 1 }] })).toBe(
      false,
    );
    // A product with choices has no variant of its own: only its choices' are its samples.
    const bare = { variantId: sampleVariantId('clothing-kids-hoodie'), quantity: 1 };
    expect(ordersOnlySamples(clothing, { items: [bare] })).toBe(false);
    expect(ordersOnlySamples(cosmetics, { items: [sample] })).toBe(false);
    expect(ordersOnlySamples(clothing, { items: [] })).toBe(false);
    expect(ordersOnlySamples(clothing, null)).toBe(false);
  });

  it('keeps the order in the cookie, choices and all, and reads it back; anything else reads as nothing', () => {
    const kept = sampleOrderOf(placed);
    expect(kept.items[0]?.attributes).toEqual([
      { name: 'Size', value: '4-5 years', variantDefining: true },
    ]);
    expect(decodeSampleOrder(encodeSampleOrder(kept))).toEqual(kept);
    // A cookie kept before lines carried their choices reads as lines with none.
    const older = JSON.stringify(kept, (name, value: unknown) =>
      name === 'attributes' ? undefined : value,
    );
    const read = decodeSampleOrder(Buffer.from(older).toString('base64url'));
    expect(read?.items[0]?.attributes).toEqual([]);
    expect(decodeSampleOrder(undefined)).toBeNull();
    expect(decodeSampleOrder('not-json')).toBeNull();
    expect(decodeSampleOrder(Buffer.from('{"trackingId":1}').toString('base64url'))).toBeNull();
  });

  it('tracks it as a real order placed and waiting for the call', () => {
    const tracked = trackedOfSample(sampleOrderOf(placed));
    expect(tracked).toMatchObject({
      orderNumber: '261201-4821',
      trackingId: 'K7F2M9QX',
      status: 'pending',
      timeline: [{ step: 'placed', at: '2026-12-01T12:00:00.000Z' }],
      due: '1910.00',
      courier: null,
      payment: null,
    });
    expect(tracked.items[0]).toMatchObject({
      productName: 'Kids hoodie',
      quantity: '2.000',
      attributes: [{ name: 'Size', value: '4-5 years', variantDefining: true }],
    });
  });
});

describe('the preview cookie', () => {
  // Cloudflare's cache rule (DEPLOYMENT §9f) skips a request whose Cookie header holds `lytro-shopper=`.
  it("is named so the edge's existing rule passes every preview request to the storefront", () => {
    expect(`${PREVIEW_COOKIE}=token`).toContain('lytro-shopper=');
  });

  it('is http-only and secure on a real host, ending with its token', () => {
    expect(previewCookieOptions('megh.lytro.app', '2026-12-02T12:00:00.000Z')).toEqual({
      httpOnly: true,
      sameSite: 'lax',
      secure: true,
      path: '/',
      expires: new Date('2026-12-02T12:00:00.000Z'),
    });
    expect(previewCookieOptions('megh.localhost', '2026-12-02T12:00:00.000Z').secure).toBe(false);
    expect(sampleOrderCookieOptions('megh.lytro.app')).toMatchObject({
      httpOnly: true,
      maxAge: 3600,
    });
  });

  it('marks every preview answer kept by no one and never indexed', () => {
    expect(PREVIEW_ANSWER_HEADERS).toEqual({
      'cache-control': 'private, no-store',
      'x-robots-tag': 'noindex',
      'x-lytro-preview': '1',
    });
  });
});
