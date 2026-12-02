import { AttributeDataType, StockState } from '../db/enums';
import { discountPercent } from './discount';

// ONBOARDING-FLOW-DESIGN §7.2, §7.3 (the owner, 2026-11-30): the স্যাম্পল প্রোডাক্ট a new shop's seller sees in a preview of
// their own storefront. They are a PLATFORM catalogue, one set per shop type, drawn into that seller's preview only:
// never rows in any shop, never in its product list, limits, feeds, search engines, sitemap, Pixel or reports.
//
// Data only. The sets live in ./sample-sets, one file each. To add a photo: put it in
// apps/storefront/public/samples/<set>/ (the storefront serves it), add its row to
// docs/brand/sample-photos/onboarding-samples/SOURCES.md, and name it on a product or category. To add a set: write
// its file, add it to SAMPLE_SETS and name the shop type it serves in SAMPLE_SET_OF_TYPE. A product's, choice's or
// category's ID comes from its key, so a new one needs no ID written by hand; a key, once shipped, never changes (a
// seller's cart holds its ID).

/** Each sample's words in both languages. */
export interface SampleText {
  bn: string;
  en: string;
}

export interface SampleCategory {
  /** Unique across every set; its ID comes from it. */
  key: string;
  name: SampleText;
  /** Its photo, under the storefront's SAMPLE_PHOTO_ROOT. */
  photo: string;
}

/** One choice of a sample that has them: a size, a colour, a storage or a pack, each its own variant. */
export interface SampleChoice {
  /** Unique within its product; its variant's ID comes from the product's key and it. */
  key: string;
  /** As its button names it: "M", "কালো", "৬/১২৮ জিবি", "১ কেজি". */
  name: SampleText;
  /** A colour's swatch; a colour option shows these as dots. */
  color?: string;
  /** Its own price, when it isn't the product's; then its own regular price too (none: not on sale). */
  price?: number;
  regularPrice?: number;
  /** 0: this choice is out of stock (it can still be ordered, as any product's can). */
  left?: number;
}

export interface SampleOption {
  /** As the product page heads its choices: সাইজ, রং, স্টোরেজ, প্যাক. */
  name: SampleText;
  choices: readonly SampleChoice[];
}

export interface SampleProduct {
  /** Unique across every set; its product and variant IDs come from it. */
  key: string;
  name: SampleText;
  description: SampleText;
  /** In taka: its own, or its first choice's when its choices are priced apart. */
  price: number;
  /** The regular price struck through beside `price` while it is on sale; null when it is not. */
  regularPrice: number | null;
  /** The key of its category, one of its set's. */
  category: string;
  /** Its photo, under SAMPLE_PHOTO_ROOT. */
  photo: string;
  /** How long ago it was "added", so the newest come first and the ones under PRODUCT_NEW_DAYS carry "নতুন". */
  addedDaysAgo: number;
  /** Its choices, one variant each; none: one variant, the product itself. */
  option?: SampleOption;
  /** A few left: its card says "মাত্র N টি বাকি". 0: out of stock, listed after the rest. None: plenty. */
  left?: number;
}

export interface SampleSet {
  key: string;
  categories: readonly SampleCategory[];
  /** In the shop's own order (the featured order). */
  products: readonly SampleProduct[];
}

/** Where the storefront serves the sample photos (apps/storefront/public/samples). */
export const SAMPLE_PHOTO_ROOT = '/samples';

/** The storefront's own server tells the API whose preview a request is, with the preview's signed token. */
export const SAMPLE_PREVIEW_HEADER = 'x-lytro-preview';
/** The storefront's address the dashboard's শপটা দেখুন opens, with the signed link as `t`. */
export const SAMPLE_PREVIEW_PATH = '/preview/shop';
/** How long the dashboard's link may be opened: long enough to open it, never a link to keep. */
export const SAMPLE_PREVIEW_LINK_MINUTES = 10;
/** How long a browser stays the shop's preview once the link is opened (§7.2: "for a day"), while its session lasts. */
export const SAMPLE_PREVIEW_HOURS = 24;
/**
 * §7.6: what a page of the preview tells the dashboard's first-visit tour, which frames it, once it has drawn. The tour
 * shows the shop only then: a page that failed, or opened without the preview, never says it, and the tour goes on to
 * the product form instead. It carries nothing else.
 */
export const SAMPLE_PREVIEW_SHOWN = 'lytro:sample-preview-shown';

/** A set's category, for the set files. */
export const sampleCategory = (
  key: string,
  bn: string,
  en: string,
  photo: string,
): SampleCategory => ({ key, name: { bn, en }, photo });

/** What a sample's option is called, as its product page heads the choices. */
export const SAMPLE_OPTION_NAME = {
  size: { bn: 'সাইজ', en: 'Size' },
  colour: { bn: 'রং', en: 'Colour' },
  weight: { bn: 'ওজন', en: 'Weight' },
  volume: { bn: 'পরিমাণ', en: 'Volume' },
  storage: { bn: 'স্টোরেজ', en: 'Storage' },
  pack: { bn: 'প্যাক', en: 'Pack' },
} as const satisfies Record<string, SampleText>;

/** A choice's key, from its English name: "6/128 GB" is "6-128-gb". */
const choiceKey = (en: string): string =>
  en
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, '-')
    .replace(/^-|-$/gu, '');

/** Sizes written the same in both languages ("M", "42"); `left` names the ones with few or none left. */
export function sampleSizes(
  sizes: readonly string[],
  left: Readonly<Record<string, number>> = {},
): SampleOption {
  return {
    name: SAMPLE_OPTION_NAME.size,
    choices: sizes.map((size) => {
      const few = left[size];
      return {
        key: choiceKey(size),
        name: { bn: size, en: size },
        ...(few === undefined ? {} : { left: few }),
      };
    }),
  };
}

/** Choices at the product's own price, each [Bangla, English] ("২-৩ বছর", "2-3 years"). */
export function sampleChoices(
  name: SampleText,
  choices: readonly (readonly [string, string])[],
): SampleOption {
  return { name, choices: choices.map(([bn, en]) => ({ key: choiceKey(en), name: { bn, en } })) };
}

/** Colours, each [Bangla, English, swatch]. */
export function sampleColours(
  colours: readonly (readonly [string, string, string])[],
): SampleOption {
  return {
    name: SAMPLE_OPTION_NAME.colour,
    choices: colours.map(([bn, en, color]) => ({ key: choiceKey(en), name: { bn, en }, color })),
  };
}

/**
 * Choices priced apart -- packs, weights, storage -- each [Bangla, English, price, regular price when on sale]. The
 * product's own `price` and `regularPrice` are its first choice's.
 */
export function samplePriced(
  name: SampleText,
  choices: readonly (readonly [string, string, number, number?])[],
): SampleOption {
  return {
    name,
    choices: choices.map(([bn, en, price, regularPrice]) => ({
      key: choiceKey(en),
      name: { bn, en },
      price,
      ...(regularPrice === undefined ? {} : { regularPrice }),
    })),
  };
}

// Every sample ID starts with this, a block no random ID uses on purpose; the group after it says what it names.
const SAMPLE_ID_PREFIX = '5a3c0000-0000-4000-';

/** FNV-1a over the key, from a seed: the same key always gives the same ID, on every server and browser. */
function fnv(text: string, seed: number): string {
  let hash = (0x811c9dc5 ^ seed) >>> 0;
  for (let at = 0; at < text.length; at += 1) {
    hash ^= text.charCodeAt(at);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

const idOf = (kind: string, key: string): string =>
  `${SAMPLE_ID_PREFIX}${kind}-${fnv(key, 0)}${fnv(key, 1).slice(0, 4)}`;

/** A sample product's ID: its links name it, as a real product's do. */
export function sampleProductId(key: string): string {
  return idOf('8000', key);
}

/**
 * A sample's variant, which a cart and an order name: the product's one variant, or one of its choices' (the choice's
 * key after the product's).
 */
export function sampleVariantId(key: string, choice?: string): string {
  return idOf('9000', choice === undefined ? key : `${key}/${choice}`);
}

/** A sample category's ID, which is its link name too (no shop's category slug looks like it). */
export function sampleCategoryId(key: string): string {
  return idOf('a000', key);
}

/** A sample's option, as its product page names it. */
export function sampleOptionId(key: string): string {
  return idOf('b000', key);
}

/** One choice of a sample's option, as its product page names it. */
export function sampleChoiceId(key: string, choice: string): string {
  return idOf('b100', `${key}/${choice}`);
}

/** Whether an ID is a sample's (product, variant, category, option or choice). Outside a preview it names nothing. */
export function isSampleId(id: string): boolean {
  return id.toLowerCase().startsWith(SAMPLE_ID_PREFIX);
}

/** A sample's variant as a page, a cart and an order price it. */
export interface SampleVariant {
  id: string;
  /** The choice it is; null for a product without choices. */
  choice: SampleChoice | null;
  price: number;
  regularPrice: number | null;
  stockState: StockState;
}

const stockOf = (left: number | undefined): StockState =>
  left === undefined ? StockState.In : left === 0 ? StockState.Out : StockState.Low;

/** A sample's variants, in its choices' order. */
export function sampleVariants(sample: SampleProduct): SampleVariant[] {
  const choices = sample.option?.choices ?? [];
  if (choices.length === 0) {
    return [
      {
        id: sampleVariantId(sample.key),
        choice: null,
        price: sample.price,
        regularPrice: sample.regularPrice,
        stockState: stockOf(sample.left),
      },
    ];
  }
  return choices.map((choice) => ({
    id: sampleVariantId(sample.key, choice.key),
    choice,
    price: choice.price ?? sample.price,
    regularPrice: choice.price === undefined ? sample.regularPrice : (choice.regularPrice ?? null),
    stockState: stockOf(choice.left ?? sample.left),
  }));
}

/** A variant's saving, whole percent rounded down as every card says it; 0 when it is not on sale. */
export function sampleSaving(variant: Pick<SampleVariant, 'price' | 'regularPrice'>): number {
  return discountPercent(
    variant.price.toFixed(2),
    variant.regularPrice === null ? null : variant.regularPrice.toFixed(2),
  );
}

/** What a list says of a sample's stock: out only when every variant is, low when any is, else in stock. */
export function sampleStock(sample: SampleProduct): StockState {
  const states = sampleVariants(sample).map((variant) => variant.stockState);
  if (states.every((state) => state === StockState.Out)) return StockState.Out;
  return states.includes(StockState.Low) ? StockState.Low : StockState.In;
}

/** The set's product and variant this variant ID names; null when it is not one of this set's. */
export function sampleVariantOf(
  set: SampleSet,
  variantId: string,
): { sample: SampleProduct; variant: SampleVariant } | null {
  const id = variantId.toLowerCase();
  if (!isSampleId(id)) return null;
  for (const sample of set.products) {
    const variant = sampleVariants(sample).find((each) => each.id === id);
    if (variant !== undefined) return { sample, variant };
  }
  return null;
}

/** The set's product whose variant this is; null when it is not one of this set's. */
export function sampleOfVariant(set: SampleSet, variantId: string): SampleProduct | null {
  return sampleVariantOf(set, variantId)?.sample ?? null;
}

/** The set's product with this ID; null when it is not one of this set's. */
export function sampleOfProduct(set: SampleSet, productId: string): SampleProduct | null {
  const id = productId.toLowerCase();
  return set.products.find((product) => sampleProductId(product.key) === id) ?? null;
}

/** A sample variant's choice as an order line keeps it ("সাইজ: M"); nothing for a product without choices. */
export function sampleLineAttributes(
  sample: SampleProduct,
  variant: SampleVariant,
  language: keyof SampleText,
) {
  if (variant.choice === null || sample.option === undefined) return [];
  return [
    {
      name: sample.option.name[language],
      value: variant.choice.name[language],
      dataType: AttributeDataType.EnumSingle,
      unitKind: null,
      variantDefining: true,
    },
  ];
}

/** A sample photo's address on the shop's own host. */
export function samplePhotoUrl(photo: string): string {
  return `${SAMPLE_PHOTO_ROOT}/${photo}`;
}
