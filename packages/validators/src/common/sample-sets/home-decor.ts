import {
  SAMPLE_OPTION_NAME,
  sampleCategory,
  samplePriced,
  type SampleSet,
} from '../sample-products';

// Home and décor: Royal theme. Warm Pexels room shots with no people (SOURCES.md).
const CUSHIONS = sampleCategory(
  'home-cushions',
  'কুশন ও থ্রো',
  'Cushions and throws',
  'home_decor/embroidered-cushion.webp',
);
const BEDDING = sampleCategory(
  'home-bedding',
  'বিছানার চাদর ও কাঁথা',
  'Bedding and quilts',
  'home_decor/cotton-bedsheet.webp',
);
const WALL = sampleCategory(
  'home-wall',
  'দেয়াল সাজানো',
  'Wall decor',
  'home_decor/wall-clock.webp',
);
const LIGHTS = sampleCategory(
  'home-lights',
  'ল্যাম্প ও মোমবাতি',
  'Lamps and candles',
  'home_decor/table-lamp.webp',
);
const VASES = sampleCategory(
  'home-vases',
  'ফুলদানি ও প্ল্যান্ট',
  'Vases and plants',
  'home_decor/ceramic-vase.webp',
);
const DINING = sampleCategory(
  'home-dining',
  'কিচেন ও ডাইনিং',
  'Kitchen and dining',
  'home_decor/tea-cup-set.webp',
);

const BED_SIZES = SAMPLE_OPTION_NAME.size;

export const HOME_DECOR_SET: SampleSet = {
  key: 'home_decor',
  categories: [CUSHIONS, BEDDING, WALL, LIGHTS, VASES, DINING],
  products: [
    {
      key: 'home-embroidered-cushion',
      name: { bn: 'নকশি কুশন কাভার, ২টির সেট', en: 'Embroidered cushion covers, set of 2' },
      description: {
        bn: 'হাতের এমব্রয়ডারি করা কুশন কাভার, ১৬x১৬ ইঞ্চি।',
        en: 'Hand-embroidered cushion covers, 16 by 16 inches.',
      },
      price: 650,
      regularPrice: 800,
      category: CUSHIONS.key,
      photo: 'home_decor/embroidered-cushion.webp',
      addedDaysAgo: 2,
    },
    {
      key: 'home-cotton-bedsheet',
      name: { bn: 'কটন বেডশিট সেট', en: 'Cotton bedsheet set' },
      description: {
        bn: 'নরম সুতির বেডশিট, সাথে দুটি বালিশের কাভার।',
        en: 'A soft cotton bedsheet with two pillow covers.',
      },
      price: 1650,
      regularPrice: 1900,
      category: BEDDING.key,
      photo: 'home_decor/cotton-bedsheet.webp',
      addedDaysAgo: 5,
      option: samplePriced(BED_SIZES, [
        ['ডাবল', 'Double', 1650, 1900],
        ['কিং', 'King', 1950, 2250],
      ]),
    },
    {
      key: 'home-wall-clock',
      name: { bn: 'কাঠের দেয়াল ঘড়ি', en: 'Wooden wall clock' },
      description: {
        bn: 'বড় রোমান সংখ্যার দেয়াল ঘড়ি, শব্দ করে না।',
        en: 'A large wall clock with Roman numerals that ticks silently.',
      },
      price: 1450,
      regularPrice: 1700,
      category: WALL.key,
      photo: 'home_decor/wall-clock.webp',
      addedDaysAgo: 0,
    },
    {
      key: 'home-table-lamp',
      name: { bn: 'সিরামিক টেবিল ল্যাম্প', en: 'Ceramic table lamp' },
      description: {
        bn: 'সিরামিক বেসের টেবিল ল্যাম্প, কাপড়ের শেড।',
        en: 'A table lamp with a ceramic base and a fabric shade.',
      },
      price: 2250,
      regularPrice: 2600,
      category: LIGHTS.key,
      photo: 'home_decor/table-lamp.webp',
      addedDaysAgo: 3,
    },
    {
      key: 'home-ceramic-vase',
      name: { bn: 'সিরামিক ফুলদানি', en: 'Ceramic vase' },
      description: {
        bn: 'হাতে বানানো টেক্সচার সিরামিক ফুলদানি।',
        en: 'A handmade textured ceramic vase.',
      },
      price: 750,
      regularPrice: null,
      category: VASES.key,
      photo: 'home_decor/ceramic-vase.webp',
      addedDaysAgo: 8,
    },
    {
      key: 'home-dinner-set',
      name: { bn: 'সিরামিক ডিনার সেট, ১৮ পিস', en: 'Ceramic dinner set, 18 pieces' },
      description: {
        bn: 'প্লেট, বাটি আর তরকারির ডিশসহ ১৮ পিসের সেট।',
        en: 'Plates, bowls and serving dishes, 18 pieces.',
      },
      price: 3450,
      regularPrice: null,
      category: DINING.key,
      photo: 'home_decor/dinner-set.webp',
      addedDaysAgo: 12,
    },
    {
      key: 'home-throw-blanket',
      name: { bn: 'নিট থ্রো ব্ল্যাঙ্কেট', en: 'Knitted throw blanket' },
      description: {
        bn: 'সোফা আর খাটে রাখার নরম নিট ব্ল্যাঙ্কেট, শীতে আরাম।',
        en: 'A soft knitted throw for the sofa or bed, cosy in winter.',
      },
      price: 1350,
      regularPrice: null,
      category: CUSHIONS.key,
      photo: 'home_decor/throw-blanket.webp',
      addedDaysAgo: 1,
    },
    {
      key: 'home-kantha-quilt',
      name: { bn: 'প্যাচওয়ার্ক কাঁথা', en: 'Patchwork quilt' },
      description: {
        bn: 'রঙিন কাপড় জুড়ে হাতে সেলাই করা কাঁথা।',
        en: 'A hand-stitched quilt pieced from colourful cloth.',
      },
      price: 2850,
      regularPrice: null,
      category: BEDDING.key,
      photo: 'home_decor/kantha-quilt.webp',
      addedDaysAgo: 15,
      left: 2,
    },
    {
      key: 'home-candle-set',
      name: { bn: 'সুগন্ধি মোমবাতি, ৩টির সেট', en: 'Scented candles, set of 3' },
      description: {
        bn: 'কাচের পাত্রে সুগন্ধি মোমবাতি, প্রতিটি ২০ ঘণ্টা জ্বলে।',
        en: 'Scented candles in glass jars, 20 hours each.',
      },
      price: 550,
      regularPrice: 650,
      category: LIGHTS.key,
      photo: 'home_decor/candle-set.webp',
      addedDaysAgo: 10,
    },
    {
      key: 'home-round-mirror',
      name: { bn: 'গোল দেয়াল আয়না', en: 'Round wall mirror' },
      description: {
        bn: '২৪ ইঞ্চি গোল আয়না, মেটাল ফ্রেম।',
        en: 'A 24-inch round mirror in a metal frame.',
      },
      price: 1850,
      regularPrice: null,
      category: WALL.key,
      photo: 'home_decor/round-mirror.webp',
      addedDaysAgo: 18,
    },
    {
      key: 'home-cushion-covers',
      name: { bn: 'কুশন কাভার, ৫টির সেট', en: 'Cushion covers, set of 5' },
      description: {
        bn: 'লিনেন কাপড়ের কুশন কাভার, মাটির রঙে।',
        en: 'Linen cushion covers in earthy colours.',
      },
      price: 950,
      regularPrice: null,
      category: CUSHIONS.key,
      photo: 'home_decor/cushion-covers.webp',
      addedDaysAgo: 20,
    },
    {
      key: 'home-artificial-plant',
      name: { bn: 'আর্টিফিশিয়াল প্ল্যান্ট, টবসহ', en: 'Artificial plant with pot' },
      description: {
        bn: 'দেখতে আসলের মতো, পানি দিতে হয় না।',
        en: 'Looks real and needs no watering.',
      },
      price: 850,
      regularPrice: null,
      category: VASES.key,
      photo: 'home_decor/artificial-plant.webp',
      addedDaysAgo: 22,
    },
    {
      key: 'home-tea-cup-set',
      name: { bn: 'কাপ-পিরিচ সেট, ৬ সেট', en: 'Tea cups and saucers, 6 sets' },
      description: {
        bn: 'ফুলের নকশার সিরামিক কাপ-পিরিচ।',
        en: 'Ceramic cups and saucers with a floral pattern.',
      },
      price: 1250,
      regularPrice: 1450,
      category: DINING.key,
      photo: 'home_decor/tea-cup-set.webp',
      addedDaysAgo: 25,
    },
    {
      key: 'home-wall-frames',
      name: { bn: 'ওয়াল ফ্রেম, ৪টির সেট', en: 'Wall frames, set of 4' },
      description: {
        bn: 'ছবিসহ কাঠের ফ্রেম, দেয়ালে ঝোলানোর হুকসহ।',
        en: 'Wooden frames with prints and hanging hooks.',
      },
      price: 1150,
      regularPrice: null,
      category: WALL.key,
      photo: 'home_decor/wall-frames.webp',
      addedDaysAgo: 28,
    },
    {
      key: 'home-fairy-lights',
      name: { bn: 'স্টার ফেয়ারি লাইট, ১০ মিটার', en: 'Star fairy lights, 10 m' },
      description: {
        bn: 'তারার মতো ছোট ছোট আলো, বারান্দা আর ঘর সাজাতে।',
        en: 'Tiny star lights for a balcony or a room.',
      },
      price: 350,
      regularPrice: null,
      category: LIGHTS.key,
      photo: 'home_decor/fairy-lights.webp',
      addedDaysAgo: 30,
    },
    {
      key: 'home-jute-basket',
      name: { bn: 'হাতে বোনা ঝুড়ি', en: 'Hand-woven basket' },
      description: {
        bn: 'ঢাকনাসহ বোনা ঝুড়ি, রান্নাঘর আর ঘরের জিনিস গুছিয়ে রাখুন।',
        en: 'A woven basket with a lid, for kitchen and home storage.',
      },
      price: 750,
      regularPrice: null,
      category: DINING.key,
      photo: 'home_decor/jute-basket.webp',
      addedDaysAgo: 35,
    },
    {
      key: 'home-terracotta',
      name: { bn: 'মাটির ফুলদানি, ৩টির সেট', en: 'Terracotta vases, set of 3' },
      description: {
        bn: 'দেশি মাটির হাতে বানানো ফুলদানি।',
        en: 'Handmade vases of local clay.',
      },
      price: 950,
      regularPrice: null,
      category: VASES.key,
      photo: 'home_decor/terracotta.webp',
      addedDaysAgo: 45,
    },
    {
      key: 'home-comforter',
      name: { bn: 'কমফোর্টার', en: 'Comforter' },
      description: {
        bn: 'শীতের নরম কমফোর্টার, মেশিনে ধোয়া যায়।',
        en: 'A soft winter comforter that is machine-washable.',
      },
      price: 2850,
      regularPrice: null,
      category: BEDDING.key,
      photo: 'home_decor/comforter.webp',
      addedDaysAgo: 40,
      option: samplePriced(BED_SIZES, [
        ['ডাবল', 'Double', 2850],
        ['কিং', 'King', 3250],
      ]),
      left: 0,
    },
  ],
};
