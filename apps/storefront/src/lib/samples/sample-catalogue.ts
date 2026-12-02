import {
  ItemCondition,
  PaymentPolicy,
  PUBLIC_PAGE_SIZE,
  PublicProductSort,
  StockState,
  StockUnit,
  discountPercent,
  sampleCategoryId,
  sampleOfProduct,
  samplePhotoUrl,
  sampleProductId,
  sampleVariantId,
  type SampleProduct,
  type SampleSet,
} from '@lytronix/validators';
import type {
  ImageView,
  Language,
  ProductCard,
  ProductPage,
  ProductQuery,
  PublicCategory,
  PublicProduct,
  PublicShop,
} from '../api/storefront-api';

// ONBOARDING-FLOW-DESIGN §7.2, STOREFRONT-DESIGN §12 (the owner, 2026-11-30): the sample products drawn into a seller's
// preview of their own shop -- one platform set per shop type (packages/validators, SAMPLE_SETS), never rows in the shop.
// Pure functions of the shop's real answers: the storefront reads the shop, its categories and its lists as every shopper
// does, and the preview's view is drawn from those per request, so nothing a cache keeps ever holds a sample. The seller's
// own products come first, the samples after them; no tag, no banner, no reviews, no counts sold.

const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;
/** The cursor a list goes on into the samples with, once the shop's own products have ended; never sent to the server. */
const SAMPLE_CURSOR = /^samples:(\d{1,4})$/;

const moneyOf = (taka: number): string => taka.toFixed(2);

/** A sample photo as every image the storefront draws: its address on the shop's own host. */
function photoView(photo: string): ImageView {
  const url = samplePhotoUrl(photo);
  return { id: `sample:${photo}`, urls: { main: url, thumbnail: url } };
}

const regularOf = (sample: SampleProduct): string | null =>
  sample.regularPrice === null ? null : moneyOf(sample.regularPrice);

const discountOf = (sample: SampleProduct): number =>
  discountPercent(moneyOf(sample.price), regularOf(sample));

/** When a sample counts as added: its days ago, a minute apart in the set's order, so "newest" keeps that order. */
function addedAt(set: SampleSet, sample: SampleProduct, now: number): string {
  const position = set.products.indexOf(sample);
  return new Date(now - sample.addedDaysAgo * DAY_MS - position * MINUTE_MS).toISOString();
}

/** A sample's card, as a list shows a product's. */
export function sampleCard(
  set: SampleSet,
  sample: SampleProduct,
  language: Language,
  now: number,
): ProductCard {
  const price = moneyOf(sample.price);
  return {
    id: sampleProductId(sample.key),
    designId: null,
    slug: sampleProductId(sample.key),
    name: sample.name[language],
    minPrice: price,
    maxPrice: price,
    stockState: StockState.In,
    image: photoView(sample.photo),
    createdAt: addedAt(set, sample, now),
    swatches: [],
    hasVideo: false,
    minRegularPrice: regularOf(sample),
    bestDiscount: discountOf(sample),
    left: null,
    ordered: 0,
    bestSeller: false,
  };
}

/** A sample's own page, one variant, cash on delivery, going wherever the shop delivers. */
export function sampleProduct(
  set: SampleSet,
  productId: string,
  language: Language,
): PublicProduct | null {
  const sample = sampleOfProduct(set, productId);
  if (sample === null) return null;
  const price = moneyOf(sample.price);
  const regular = regularOf(sample);
  const photo = photoView(sample.photo);
  const category = sampleCategoryId(sample.category);
  return {
    id: sampleProductId(sample.key),
    slug: sampleProductId(sample.key),
    name: sample.name[language],
    description: sample.description[language],
    minPrice: price,
    maxPrice: price,
    minRegularPrice: regular,
    bestDiscount: discountOf(sample),
    stockState: StockState.In,
    stockUnit: StockUnit.Piece,
    sharedStock: false,
    condition: ItemCondition.New,
    primaryCategoryId: category,
    categoryIds: [category],
    images: [{ ...photo, width: null, height: null, designId: null }],
    video: null,
    cover: photo,
    options: [],
    attributes: [],
    variants: [
      {
        id: sampleVariantId(sample.key),
        optionIds: [],
        price,
        regularPrice: regular,
        stockState: StockState.In,
        available: true,
      },
    ],
    sizeChart: null,
    paymentPolicy: PaymentPolicy.None,
    advanceAmount: null,
    deliveryZoneIds: [],
    modifierGroups: [],
    asked: [],
    combo: null,
  };
}

const nameKey = (name: string): string => name.trim().toLocaleLowerCase();

/** Every name in the shop's own tree, any depth. */
function ownNames(tree: readonly PublicCategory[], into = new Set<string>()): Set<string> {
  for (const category of tree) {
    into.add(nameKey(category.name));
    ownNames(category.children, into);
  }
  return into;
}

/**
 * The shop's categories, then the set's -- each with its photo and its samples' count -- leaving out a sample category
 * the shop has one of its own by the same name (§7.2: "a category of theirs with the same name hides the sample one").
 */
export function withSampleCategories(
  own: readonly PublicCategory[],
  set: SampleSet,
  language: Language,
): PublicCategory[] {
  const taken = ownNames(own);
  const samples = set.categories.flatMap((category): PublicCategory[] => {
    const name = category.name[language];
    const count = set.products.filter((product) => product.category === category.key).length;
    if (count === 0 || taken.has(nameKey(name))) return [];
    const id = sampleCategoryId(category.key);
    return [
      {
        id,
        slug: id,
        name,
        image: null,
        cover: photoView(category.photo),
        productCount: count,
        children: [],
      },
    ];
  });
  return [...own, ...samples];
}

/**
 * The shop as the preview shows it: its products and what is on sale counted with the samples, so the home is drawn
 * full; no Meta Pixel (no event ever leaves a preview) and no opening counted -- the same once the samples are removed.
 */
export function withSampleFacts(info: PublicShop, set: SampleSet | null): PublicShop {
  if (set === null) return { ...info, metaPixelId: null, countsOpens: false };
  const onSale = set.products.filter((sample) => discountOf(sample) > 0);
  const best = Math.max(0, ...onSale.map(discountOf));
  const sale = info.sale ?? { products: 0, bestDiscount: 0 };
  return {
    ...info,
    metaPixelId: null,
    countsOpens: false,
    productCount: (info.productCount ?? 0) + set.products.length,
    sale: {
      products: sale.products + onSale.length,
      bestDiscount: Math.max(sale.bestDiscount, best),
    },
  };
}

/** The set's samples a list asks for, in its order: by category, search, on sale; always in stock. */
export function sampleList(
  set: SampleSet,
  query: ProductQuery,
  language: Language,
): SampleProduct[] {
  const category = query.category?.toLowerCase();
  const search = query.search?.replace(/\s+/gu, ' ').trim().toLocaleLowerCase();
  const found = set.products.filter(
    (sample) =>
      (category === undefined || sampleCategoryId(sample.category) === category) &&
      (search === undefined ||
        search === '' ||
        sample.name.bn.toLocaleLowerCase().includes(search) ||
        sample.name.en.toLocaleLowerCase().includes(search) ||
        sample.name[language].toLocaleLowerCase().includes(search)) &&
      (query.onSale !== true || discountOf(sample) > 0),
  );
  const order = (sample: SampleProduct) => set.products.indexOf(sample);
  const sorted = [...found];
  switch (query.sort) {
    case PublicProductSort.Newest:
      sorted.sort((a, b) => a.addedDaysAgo - b.addedDaysAgo || order(a) - order(b));
      break;
    case PublicProductSort.PriceLow:
      sorted.sort((a, b) => a.price - b.price || order(a) - order(b));
      break;
    case PublicProductSort.PriceHigh:
      sorted.sort((a, b) => b.price - a.price || order(a) - order(b));
      break;
    case PublicProductSort.Discount:
      sorted.sort((a, b) => discountOf(b) - discountOf(a) || order(a) - order(b));
      break;
    default:
      // Featured, relevance and best sellers: the set's own order (nothing of a sample is ever sold).
      break;
  }
  return sorted;
}

/** Whether a list query names one of the set's categories: its list is the samples alone, never the server's. */
export function isSampleCategory(set: SampleSet, category: string | undefined): boolean {
  const id = category?.toLowerCase();
  return id !== undefined && set.categories.some((each) => sampleCategoryId(each.key) === id);
}

/** Where in the samples a list's own cursor goes on; null for the server's cursors. */
export function sampleCursorOf(cursor: string | undefined): number | null {
  const match = cursor === undefined ? null : SAMPLE_CURSOR.exec(cursor);
  return match?.[1] === undefined ? null : Number(match[1]);
}

/**
 * How a list is drawn in a preview: what to ask the server (null: nothing), and how its answer becomes the page. A
 * sample category's list and a list already into the samples are the samples alone; a list of picked products, of an
 * offer or of one of the shop's own categories is the server's alone; any other is the shop's own products, then, once
 * they have ended, the samples after them, a page at a time.
 */
export interface SampleListPlan {
  server: ProductQuery | null;
  page: (answered: ProductPage | null) => ProductPage | null;
}

export function sampleListPlan(
  set: SampleSet,
  query: ProductQuery,
  language: Language,
  now: number,
): SampleListPlan {
  const limit = query.limit ?? PUBLIC_PAGE_SIZE;
  const samples = (from: number, room: number): ProductPage => {
    const listed = sampleList(set, query, language);
    const shown = listed.slice(from, from + Math.max(0, room));
    const next = from + shown.length;
    return {
      products: shown.map((sample) => sampleCard(set, sample, language, now)),
      nextCursor: next < listed.length ? `samples:${String(next)}` : null,
    };
  };
  const into = sampleCursorOf(query.cursor);
  if (into !== null || isSampleCategory(set, query.category)) {
    return { server: null, page: () => samples(into ?? 0, limit) };
  }
  const ownOnly =
    (query.productIds !== undefined && query.productIds.length > 0) ||
    query.offer !== undefined ||
    query.category !== undefined;
  if (ownOnly) return { server: query, page: (answered) => answered };
  return {
    server: query,
    page: (answered) => {
      if (answered === null || answered.nextCursor !== null) return answered;
      const room = limit - answered.products.length;
      if (room <= 0) {
        // The shop's own last page is full: the samples start on the next.
        const more = sampleList(set, query, language).length > 0;
        return { ...answered, nextCursor: more ? 'samples:0' : null };
      }
      const after = samples(0, room);
      return {
        products: [...answered.products, ...after.products],
        nextCursor: after.nextCursor,
      };
    },
  };
}
