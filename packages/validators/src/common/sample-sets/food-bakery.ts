import {
  SAMPLE_OPTION_NAME,
  sampleCategory,
  samplePriced,
  type SampleSet,
} from '../sample-products';

// Food and bakery: Fresh theme. Homemade cakes, pickles, honey and sweets from Pexels (SOURCES.md).
const CAKES = sampleCategory('food-cakes', 'কেক', 'Cakes', 'food_bakery/chocolate-cake.webp');
const COOKIES = sampleCategory(
  'food-cookies',
  'কুকিজ ও বিস্কুট',
  'Cookies and biscuits',
  'food_bakery/butter-cookies.webp',
);
const PICKLES = sampleCategory('food-pickles', 'আচার', 'Pickles', 'food_bakery/mango-pickle.webp');
const HONEY = sampleCategory(
  'food-honey',
  'মধু ও গুড়',
  'Honey and jaggery',
  'food_bakery/mustard-honey.webp',
);
const SNACKS = sampleCategory('food-snacks', 'নাস্তা', 'Snacks', 'food_bakery/singara.webp');
const SWEETS = sampleCategory('food-sweets', 'মিষ্টি', 'Sweets', 'food_bakery/kalojam.webp');

const { weight: WEIGHT } = SAMPLE_OPTION_NAME;

export const FOOD_BAKERY_SET: SampleSet = {
  key: 'food_bakery',
  categories: [CAKES, COOKIES, PICKLES, HONEY, SNACKS, SWEETS],
  products: [
    {
      key: 'food-chocolate-cake',
      name: { bn: 'চকলেট কেক', en: 'Chocolate cake' },
      description: {
        bn: 'ঘরে বানানো চকলেট কেক, উপরে চকলেট গানাশ। একদিন আগে অর্ডার করুন।',
        en: 'A homemade chocolate cake with ganache on top. Order a day ahead.',
      },
      price: 650,
      regularPrice: 750,
      category: CAKES.key,
      photo: 'food_bakery/chocolate-cake.webp',
      addedDaysAgo: 2,
      option: samplePriced(WEIGHT, [
        ['১ পাউন্ড', '1 pound', 650, 750],
        ['২ পাউন্ড', '2 pounds', 1250],
        ['৩ পাউন্ড', '3 pounds', 1800],
      ]),
    },
    {
      key: 'food-mango-pickle',
      name: { bn: 'আমের আচার', en: 'Mango pickle' },
      description: {
        bn: 'সরিষার তেলে মায়ের রেসিপির টক-ঝাল আমের আচার, ৪০০ গ্রাম।',
        en: "A sour and spicy mango pickle in mustard oil, mum's recipe, 400 g.",
      },
      price: 280,
      regularPrice: 320,
      category: PICKLES.key,
      photo: 'food_bakery/mango-pickle.webp',
      addedDaysAgo: 10,
    },
    {
      key: 'food-sundarban-honey',
      name: { bn: 'সুন্দরবনের খলিশা ফুলের মধু', en: 'Sundarbans wildflower honey' },
      description: {
        bn: 'সুন্দরবন থেকে সংগ্রহ করা খাঁটি মধু, কাচের বয়ামে।',
        en: 'Pure honey gathered in the Sundarbans, in a glass jar.',
      },
      price: 380,
      regularPrice: null,
      category: HONEY.key,
      photo: 'food_bakery/sundarban-honey.webp',
      addedDaysAgo: 5,
      option: samplePriced(WEIGHT, [
        ['২৫০ গ্রাম', '250 g', 380],
        ['৫০০ গ্রাম', '500 g', 700, 780],
        ['১ কেজি', '1 kg', 1350],
      ]),
    },
    {
      key: 'food-rasgulla',
      name: { bn: 'রসগোল্লা', en: 'Rasgulla' },
      description: {
        bn: 'নরম স্পঞ্জ রসগোল্লা, হালকা মিষ্টি রসে।',
        en: 'Soft, spongy rasgulla in a light syrup.',
      },
      price: 220,
      regularPrice: 250,
      category: SWEETS.key,
      photo: 'food_bakery/rasgulla.webp',
      addedDaysAgo: 0,
      option: samplePriced(WEIGHT, [
        ['৫০০ গ্রাম', '500 g', 220, 250],
        ['১ কেজি', '1 kg', 420],
      ]),
    },
    {
      key: 'food-choc-chip-cookies',
      name: { bn: 'চকলেট চিপ কুকিজ', en: 'Chocolate chip cookies' },
      description: {
        bn: 'মচমচে চকলেট চিপ কুকিজ, ২৫০ গ্রামের বক্স।',
        en: 'Crunchy chocolate chip cookies in a 250 g box.',
      },
      price: 320,
      regularPrice: 380,
      category: COOKIES.key,
      photo: 'food_bakery/choc-chip-cookies.webp',
      addedDaysAgo: 3,
    },
    {
      key: 'food-jhalmuri',
      name: { bn: 'ঝালমুড়ি মিক্স', en: 'Jhalmuri mix' },
      description: {
        bn: 'মুড়ি, চানাচুর আর মসলার মিক্স, বিকেলের নাস্তায়।',
        en: 'Puffed rice, chanachur and spices, for an afternoon snack.',
      },
      price: 120,
      regularPrice: null,
      category: SNACKS.key,
      photo: 'food_bakery/jhalmuri.webp',
      addedDaysAgo: 1,
    },
    {
      key: 'food-red-velvet-cake',
      name: { bn: 'রেড ভেলভেট কেক, ১ পাউন্ড', en: 'Red velvet cake, 1 pound' },
      description: {
        bn: 'ক্রিম চিজ ফ্রস্টিংয়ের রেড ভেলভেট কেক, জন্মদিনের জন্য।',
        en: 'Red velvet with cream cheese frosting, for birthdays.',
      },
      price: 850,
      regularPrice: 950,
      category: CAKES.key,
      photo: 'food_bakery/red-velvet-cake.webp',
      addedDaysAgo: 8,
    },
    {
      key: 'food-cane-jaggery',
      name: { bn: 'আখের গুড়, ৫০০ গ্রাম', en: 'Sugarcane jaggery, 500 g' },
      description: {
        bn: 'দানাদার আখের গুড়, পিঠা আর পায়েসের জন্য।',
        en: 'Granulated cane jaggery for pitha and payesh.',
      },
      price: 180,
      regularPrice: null,
      category: HONEY.key,
      photo: 'food_bakery/cane-jaggery.webp',
      addedDaysAgo: 20,
    },
    {
      key: 'food-singara',
      name: { bn: 'সিঙ্গারা, ১০টি', en: 'Singara, 10 pieces' },
      description: {
        bn: 'আলুর পুর দেওয়া মচমচে সিঙ্গারা, সাথে চাটনি।',
        en: 'Crisp singara with a potato filling, with chutney.',
      },
      price: 150,
      regularPrice: null,
      category: SNACKS.key,
      photo: 'food_bakery/singara.webp',
      addedDaysAgo: 4,
    },
    {
      key: 'food-butter-cookies',
      name: { bn: 'বাটার কুকিজ', en: 'Butter cookies' },
      description: {
        bn: 'মাখনে বানানো নানা ডিজাইনের কুকিজ, ৫০০ গ্রাম।',
        en: 'Butter cookies in mixed shapes, 500 g.',
      },
      price: 450,
      regularPrice: null,
      category: COOKIES.key,
      photo: 'food_bakery/butter-cookies.webp',
      addedDaysAgo: 15,
    },
    {
      key: 'food-chilli-pickle',
      name: { bn: 'মরিচের আচার', en: 'Chilli pickle' },
      description: {
        bn: 'টক-ঝাল মরিচের আচার, ৩০০ গ্রাম।',
        en: 'A hot and sour chilli pickle, 300 g.',
      },
      price: 250,
      regularPrice: null,
      category: PICKLES.key,
      photo: 'food_bakery/chilli-pickle.webp',
      addedDaysAgo: 12,
    },
    {
      key: 'food-sandesh',
      name: { bn: 'সন্দেশ', en: 'Sandesh' },
      description: {
        bn: 'ছানার নরম সন্দেশ, ৫০০ গ্রাম।',
        en: 'Soft sandesh made from fresh chhana, 500 g.',
      },
      price: 350,
      regularPrice: null,
      category: SWEETS.key,
      photo: 'food_bakery/sandesh.webp',
      addedDaysAgo: 18,
    },
    {
      key: 'food-vanilla-cake',
      name: { bn: 'ভ্যানিলা ক্রিম কেক, ১ পাউন্ড', en: 'Vanilla cream cake, 1 pound' },
      description: {
        bn: 'হালকা ভ্যানিলা স্পঞ্জে তাজা ক্রিম।',
        en: 'A light vanilla sponge with fresh cream.',
      },
      price: 600,
      regularPrice: null,
      category: CAKES.key,
      photo: 'food_bakery/vanilla-cake.webp',
      addedDaysAgo: 22,
    },
    {
      key: 'food-mustard-honey',
      name: { bn: 'সরিষা ফুলের মধু, ৫০০ গ্রাম', en: 'Mustard flower honey, 500 g' },
      description: {
        bn: 'শীতের সরিষা ফুলের মধু, হালকা রং।',
        en: 'Winter mustard-flower honey, light in colour.',
      },
      price: 550,
      regularPrice: null,
      category: HONEY.key,
      photo: 'food_bakery/mustard-honey.webp',
      addedDaysAgo: 25,
    },
    {
      key: 'food-potato-chips',
      name: { bn: 'ঘরে বানানো আলুর চিপস', en: 'Homemade potato chips' },
      description: {
        bn: 'পাতলা করে কাটা মচমচে আলুর চিপস, ২০০ গ্রাম।',
        en: 'Thin, crunchy potato chips, 200 g.',
      },
      price: 150,
      regularPrice: null,
      category: SNACKS.key,
      photo: 'food_bakery/potato-chips.webp',
      addedDaysAgo: 28,
    },
    {
      key: 'food-nankhatai',
      name: { bn: 'নানখাটাই', en: 'Nankhatai biscuits' },
      description: {
        bn: 'ঘিয়ে বানানো নানখাটাই বিস্কুট, ৪০০ গ্রাম।',
        en: 'Nankhatai biscuits made with ghee, 400 g.',
      },
      price: 300,
      regularPrice: null,
      category: COOKIES.key,
      photo: 'food_bakery/nankhatai.webp',
      addedDaysAgo: 30,
    },
    {
      key: 'food-olive-pickle',
      name: { bn: 'জলপাইয়ের আচার', en: 'Olive pickle' },
      description: {
        bn: 'তেলে ডোবানো টক-মিষ্টি জলপাইয়ের আচার, ৪০০ গ্রাম।',
        en: 'A sweet and sour olive pickle in oil, 400 g.',
      },
      price: 260,
      regularPrice: null,
      category: PICKLES.key,
      photo: 'food_bakery/olive-pickle.webp',
      addedDaysAgo: 35,
      left: 4,
    },
    {
      key: 'food-kalojam',
      name: { bn: 'কালোজাম, ১ কেজি', en: 'Kalojam, 1 kg' },
      description: {
        bn: 'রসে ডোবানো নরম কালোজাম।',
        en: 'Soft kalojam soaked in syrup.',
      },
      price: 450,
      regularPrice: null,
      category: SWEETS.key,
      photo: 'food_bakery/kalojam.webp',
      addedDaysAgo: 40,
    },
    {
      key: 'food-cupcakes',
      name: { bn: 'কাপকেক, ১২টির বক্স', en: 'Cupcakes, box of 12' },
      description: {
        bn: 'ক্রিম আর বেরি দেওয়া কাপকেক, উপহারের বক্সে।',
        en: 'Cupcakes with cream and berries, in a gift box.',
      },
      price: 900,
      regularPrice: null,
      category: CAKES.key,
      photo: 'food_bakery/cupcakes.webp',
      addedDaysAgo: 45,
      left: 0,
    },
  ],
};
