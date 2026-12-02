// ONBOARDING-FLOW-DESIGN §7.2, §7.3 (the owner, 2026-11-30): the স্যাম্পল প্রোডাক্ট a new shop's seller sees in a preview of
// their own storefront. They are a PLATFORM catalogue, one set per shop type, drawn into that seller's preview only:
// never rows in any shop, never in its product list, limits, feeds, search engines, sitemap, Pixel or reports.
//
// Data only. To add a photo: put it in apps/storefront/public/samples/<set>/ (the storefront serves it), add its row to
// docs/brand/sample-photos/onboarding-samples/SOURCES.md, and name it on a product or category below. To add a set: add
// it to SAMPLE_SETS and name the shop type it serves in SAMPLE_SET_OF_TYPE. A product's or category's ID comes from its
// key, so a new one needs no ID written by hand; a key, once shipped, never changes (a seller's cart holds its ID).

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

export interface SampleProduct {
  /** Unique across every set; its product and variant IDs come from it. */
  key: string;
  name: SampleText;
  description: SampleText;
  /** In taka. */
  price: number;
  /** The regular price struck through beside `price` while it is on sale; null when it is not. */
  regularPrice: number | null;
  /** The key of its category, one of its set's. */
  category: string;
  /** Its photo, under SAMPLE_PHOTO_ROOT. */
  photo: string;
  /** How long ago it was "added", so the newest come first and the ones under PRODUCT_NEW_DAYS carry "নতুন". */
  addedDaysAgo: number;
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

const category = (key: string, bn: string, en: string, photo: string): SampleCategory => ({
  key,
  name: { bn, en },
  photo,
});

// Clothing: Studio theme (STARTING_THEME). The sketch `oe-clothing`; photos from bonikai.shop (SOURCES.md).
const PANJABI = category('clothing-panjabi', 'পাঞ্জাবি', 'Panjabi', 'clothing/02.jpg');
const ABAYA = category('clothing-abaya', 'আবায়া ও বোরকা', 'Abaya and borka', 'clothing/01.jpg');
const HIJAB = category('clothing-hijab', 'হিজাব', 'Hijab', 'clothing/04.jpg');
const THREE_PIECE = category('clothing-three-piece', 'থ্রি-পিস', 'Three-piece', 'clothing/05.jpg');
const KIDS = category('clothing-kids', 'বাচ্চাদের', 'Kids', 'clothing/06.jpg');

const EMBROIDERED_PANJABI: SampleProduct = {
  key: 'clothing-embroidered-panjabi',
  name: { bn: 'এমব্রয়ডারি পাঞ্জাবি', en: 'Embroidered panjabi' },
  description: {
    bn: 'নরম কাপড়ে এমব্রয়ডারি করা পাঞ্জাবি। ঈদ আর দাওয়াতে পরার মতো।',
    en: 'A soft panjabi with embroidery, for Eid and invitations.',
  },
  price: 1650,
  regularPrice: 1950,
  category: PANJABI.key,
  photo: 'clothing/02.jpg',
  addedDaysAgo: 20,
};
const GEORGETTE_ABAYA: SampleProduct = {
  key: 'clothing-georgette-abaya',
  name: { bn: 'জর্জেট আবায়া', en: 'Georgette abaya' },
  description: {
    bn: 'হালকা জর্জেট কাপড়ের আবায়া, সারাদিন আরামে পরা যায়।',
    en: 'A light georgette abaya, comfortable all day.',
  },
  price: 1850,
  regularPrice: null,
  category: ABAYA.key,
  photo: 'clothing/01.jpg',
  addedDaysAgo: 0,
};
const WHITE_PANJABI: SampleProduct = {
  key: 'clothing-white-cotton-panjabi',
  name: { bn: 'সাদা কটন পাঞ্জাবি', en: 'White cotton panjabi' },
  description: {
    bn: 'সাদা কটনের পাঞ্জাবি, গরমে আরামদায়ক।',
    en: 'A white cotton panjabi, cool in the heat.',
  },
  price: 1450,
  regularPrice: null,
  category: PANJABI.key,
  photo: 'clothing/03.jpg',
  addedDaysAgo: 25,
};
const GEORGETTE_KHIMAR: SampleProduct = {
  key: 'clothing-georgette-khimar',
  name: { bn: 'জর্জেট খিমার', en: 'Georgette khimar' },
  description: {
    bn: 'নরম জর্জেটের খিমার, মাথা আর কাঁধ ঢেকে রাখে।',
    en: 'A soft georgette khimar that covers the head and shoulders.',
  },
  price: 650,
  regularPrice: null,
  category: HIJAB.key,
  photo: 'clothing/04.jpg',
  addedDaysAgo: 0,
};
const THREE_PIECE_SET: SampleProduct = {
  key: 'clothing-unstitched-three-piece',
  name: { bn: 'আনস্টিচড থ্রি-পিস', en: 'Unstitched three-piece' },
  description: {
    bn: 'কামিজ, সালোয়ার আর ওড়নার আনস্টিচড সেট। নিজের মাপে বানিয়ে নিন।',
    en: 'An unstitched kameez, salwar and orna, to be tailored to your size.',
  },
  price: 1350,
  regularPrice: 1600,
  category: THREE_PIECE.key,
  photo: 'clothing/05.jpg',
  addedDaysAgo: 30,
};
const KIDS_HOODIE: SampleProduct = {
  key: 'clothing-kids-hoodie',
  name: { bn: 'বাচ্চাদের হুডি', en: 'Kids hoodie' },
  description: {
    bn: 'বাচ্চাদের জন্য নরম আর গরম হুডি।',
    en: 'A soft, warm hoodie for children.',
  },
  price: 890,
  regularPrice: null,
  category: KIDS.key,
  photo: 'clothing/06.jpg',
  addedDaysAgo: 1,
};

// Cosmetics: Soft theme. The sketch `oe-cosmetics`; only six clean photos so far, so the set leans on accessories
// (§7.2: the owner collects more for the thin types later).
const SKIN_CARE = category('cosmetics-skin-care', 'স্কিন কেয়ার', 'Skin care', 'cosmetics/01.jpg');
const BODY_CARE = category('cosmetics-body-care', 'বডি কেয়ার', 'Body care', 'cosmetics/02.jpg');
const FACE_MIST = category('cosmetics-face-mist', 'ফেস মিস্ট', 'Face mist', 'cosmetics/03.jpg');
const PERFUME = category('cosmetics-perfume', 'পারফিউম', 'Perfume', 'cosmetics/04.jpg');
const JEWELLERY = category('cosmetics-jewellery', 'জুয়েলারি', 'Jewellery', 'cosmetics/05.jpg');

const NIGHT_CREAM: SampleProduct = {
  key: 'cosmetics-night-cream',
  name: { bn: 'নাইট ক্রিম', en: 'Night cream' },
  description: {
    bn: 'রাতে লাগানোর ক্রিম, ত্বক নরম রাখে।',
    en: 'A cream for the night that keeps skin soft.',
  },
  price: 450,
  regularPrice: 550,
  category: SKIN_CARE.key,
  photo: 'cosmetics/01.jpg',
  addedDaysAgo: 20,
};
const PERFUME_30: SampleProduct = {
  key: 'cosmetics-perfume-30ml',
  name: { bn: 'পারফিউম, ৩০ মিলি', en: 'Perfume, 30 ml' },
  description: {
    bn: '৩০ মিলির পারফিউম, ঘ্রাণ অনেকক্ষণ থাকে।',
    en: 'A 30 ml perfume whose scent lasts.',
  },
  price: 1200,
  regularPrice: 1500,
  category: PERFUME.key,
  photo: 'cosmetics/04.jpg',
  addedDaysAgo: 22,
};
const TURMERIC_OIL: SampleProduct = {
  key: 'cosmetics-turmeric-body-oil',
  name: { bn: 'টারমারিক বডি অয়েল', en: 'Turmeric body oil' },
  description: {
    bn: 'হলুদ মেশানো বডি অয়েল, গোসলের পরে লাগান।',
    en: 'A body oil with turmeric, for after a bath.',
  },
  price: 380,
  regularPrice: null,
  category: BODY_CARE.key,
  photo: 'cosmetics/02.jpg',
  addedDaysAgo: 0,
};
const FACE_MIST_SPRAY: SampleProduct = {
  key: 'cosmetics-sleeping-face-mist',
  name: { bn: 'স্লিপিং ফেস মিস্ট', en: 'Sleeping face mist' },
  description: {
    bn: 'ঘুমানোর আগে মুখে স্প্রে করার মিস্ট।',
    en: 'A mist to spray on the face before sleep.',
  },
  price: 550,
  regularPrice: null,
  category: FACE_MIST.key,
  photo: 'cosmetics/03.jpg',
  addedDaysAgo: 25,
};
const GOLDEN_BRACELET: SampleProduct = {
  key: 'cosmetics-golden-bracelet',
  name: { bn: 'গোল্ডেন ব্রেসলেট', en: 'Golden bracelet' },
  description: {
    bn: 'সোনালি রঙের ব্রেসলেট, প্রতিদিন পরার মতো।',
    en: 'A golden bracelet for every day.',
  },
  price: 350,
  regularPrice: null,
  category: JEWELLERY.key,
  photo: 'cosmetics/05.jpg',
  addedDaysAgo: 1,
};
const STONE_BRACELET: SampleProduct = {
  key: 'cosmetics-stone-bracelet',
  name: { bn: 'স্টোন ব্রেসলেট', en: 'Stone bracelet' },
  description: {
    bn: 'পাথর বসানো ব্রেসলেট।',
    en: 'A bracelet set with stones.',
  },
  price: 420,
  regularPrice: null,
  category: JEWELLERY.key,
  photo: 'cosmetics/06.jpg',
  addedDaysAgo: 28,
};

/** A skipped shop type, "other", and every type without a set of its own yet get this one (§7.2). */
export const MIXED_SAMPLE_SET = 'mixed';

/** Every set, by its key. */
export const SAMPLE_SETS: Readonly<Record<string, SampleSet>> = {
  clothing: {
    key: 'clothing',
    categories: [PANJABI, ABAYA, HIJAB, THREE_PIECE, KIDS],
    products: [
      EMBROIDERED_PANJABI,
      GEORGETTE_ABAYA,
      WHITE_PANJABI,
      GEORGETTE_KHIMAR,
      THREE_PIECE_SET,
      KIDS_HOODIE,
    ],
  },
  cosmetics: {
    key: 'cosmetics',
    categories: [SKIN_CARE, BODY_CARE, FACE_MIST, PERFUME, JEWELLERY],
    products: [
      NIGHT_CREAM,
      PERFUME_30,
      TURMERIC_OIL,
      FACE_MIST_SPRAY,
      GOLDEN_BRACELET,
      STONE_BRACELET,
    ],
  },
  // The general set: some of each, in the Bold theme a skipped type starts on.
  [MIXED_SAMPLE_SET]: {
    key: MIXED_SAMPLE_SET,
    categories: [PANJABI, ABAYA, KIDS, SKIN_CARE, PERFUME, JEWELLERY],
    products: [
      EMBROIDERED_PANJABI,
      GEORGETTE_ABAYA,
      NIGHT_CREAM,
      PERFUME_30,
      KIDS_HOODIE,
      GOLDEN_BRACELET,
    ],
  },
};

/**
 * Which set each shop type (a `control.business_type_presets` key) shows. A type not named here -- a skipped one,
 * "other", and the types still waiting for photos (shoes and bags, electronics, mobiles, grocery, food, books,
 * pharmacy, home décor) -- shows the mixed set until the owner adds theirs.
 */
export const SAMPLE_SET_OF_TYPE: Readonly<Record<string, string>> = {
  clothing: 'clothing',
  cosmetics: 'cosmetics',
};

/** The set a shop of this type shows. */
export function sampleSetKeyFor(businessType: string | null): string {
  return (businessType ? SAMPLE_SET_OF_TYPE[businessType] : undefined) ?? MIXED_SAMPLE_SET;
}

/** A set by its key; null for none, or one no longer here. */
export function sampleSetOf(key: string | null | undefined): SampleSet | null {
  return key ? (SAMPLE_SETS[key] ?? null) : null;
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

/** A sample product's one variant, which a cart and an order name. */
export function sampleVariantId(key: string): string {
  return idOf('9000', key);
}

/** A sample category's ID, which is its link name too (no shop's category slug looks like it). */
export function sampleCategoryId(key: string): string {
  return idOf('a000', key);
}

/** Whether an ID is a sample's (product, variant or category). Outside a preview it names nothing. */
export function isSampleId(id: string): boolean {
  return id.toLowerCase().startsWith(SAMPLE_ID_PREFIX);
}

/** The set's product whose variant this is; null when it is not one of this set's. */
export function sampleOfVariant(set: SampleSet, variantId: string): SampleProduct | null {
  const id = variantId.toLowerCase();
  return set.products.find((product) => sampleVariantId(product.key) === id) ?? null;
}

/** The set's product with this ID; null when it is not one of this set's. */
export function sampleOfProduct(set: SampleSet, productId: string): SampleProduct | null {
  const id = productId.toLowerCase();
  return set.products.find((product) => sampleProductId(product.key) === id) ?? null;
}

/** A sample photo's address on the shop's own host. */
export function samplePhotoUrl(photo: string): string {
  return `${SAMPLE_PHOTO_ROOT}/${photo}`;
}
