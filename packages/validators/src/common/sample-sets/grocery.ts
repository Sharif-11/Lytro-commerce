import {
  SAMPLE_OPTION_NAME,
  sampleCategory,
  samplePriced,
  type SampleSet,
} from '../sample-products';

// Grocery: Fresh theme. Loose staples and fresh produce from Pexels, never a branded packet (SOURCES.md).
const RICE_DAL = sampleCategory(
  'grocery-rice-dal',
  'চাল ও ডাল',
  'Rice and lentils',
  'grocery/masoor-dal.webp',
);
const SPICES = sampleCategory('grocery-spices', 'মসলা', 'Spices', 'grocery/chilli-powder.webp');
const OIL = sampleCategory('grocery-oil', 'তেল ও ঘি', 'Oil and ghee', 'grocery/mustard-oil.webp');
const VEGETABLES = sampleCategory(
  'grocery-vegetables',
  'শাকসবজি',
  'Vegetables',
  'grocery/green-chilli.webp',
);
const FRUITS = sampleCategory('grocery-fruits', 'ফলমূল', 'Fruit', 'grocery/orange.webp');
const ESSENTIALS = sampleCategory(
  'grocery-essentials',
  'নিত্যপ্রয়োজনীয়',
  'Daily essentials',
  'grocery/eggs.webp',
);

const { weight: WEIGHT, volume: VOLUME } = SAMPLE_OPTION_NAME;

export const GROCERY_SET: SampleSet = {
  key: 'grocery',
  categories: [RICE_DAL, SPICES, OIL, VEGETABLES, FRUITS, ESSENTIALS],
  products: [
    {
      key: 'grocery-miniket-rice',
      name: { bn: 'মিনিকেট চাল', en: 'Miniket rice' },
      description: {
        bn: 'ঝরঝরে মিনিকেট চাল, প্রতিদিনের ভাতের জন্য।',
        en: 'Fluffy miniket rice for everyday meals.',
      },
      price: 420,
      regularPrice: 450,
      category: RICE_DAL.key,
      photo: 'grocery/miniket-rice.webp',
      addedDaysAgo: 10,
      option: samplePriced(WEIGHT, [
        ['৫ কেজি', '5 kg', 420, 450],
        ['১০ কেজি', '10 kg', 820],
        ['২৫ কেজি', '25 kg', 2000],
      ]),
    },
    {
      key: 'grocery-masoor-dal',
      name: { bn: 'দেশি মসুর ডাল', en: 'Local red lentils' },
      description: {
        bn: 'ছোট দানার দেশি মসুর ডাল, তাড়াতাড়ি সেদ্ধ হয়।',
        en: 'Small-grain local red lentils that cook quickly.',
      },
      price: 145,
      regularPrice: null,
      category: RICE_DAL.key,
      photo: 'grocery/masoor-dal.webp',
      addedDaysAgo: 3,
      option: samplePriced(WEIGHT, [
        ['১ কেজি', '1 kg', 145],
        ['২ কেজি', '2 kg', 285],
        ['৫ কেজি', '5 kg', 700],
      ]),
    },
    {
      key: 'grocery-mustard-oil',
      name: { bn: 'খাঁটি সরিষার তেল', en: 'Pure mustard oil' },
      description: {
        bn: 'ঘানিতে ভাঙা সরিষার তেল, ঝাঁঝালো ঘ্রাণ।',
        en: 'Mill-pressed mustard oil with a sharp aroma.',
      },
      price: 280,
      regularPrice: null,
      category: OIL.key,
      photo: 'grocery/mustard-oil.webp',
      addedDaysAgo: 0,
      option: samplePriced(VOLUME, [
        ['১ লিটার', '1 litre', 280],
        ['২ লিটার', '2 litres', 550],
        ['৫ লিটার', '5 litres', 1350, 1400],
      ]),
    },
    {
      key: 'grocery-eggs',
      name: { bn: 'ফার্মের লাল ডিম', en: 'Farm brown eggs' },
      description: {
        bn: 'ফার্মের তাজা লাল ডিম।',
        en: 'Fresh brown eggs from the farm.',
      },
      price: 150,
      regularPrice: null,
      category: ESSENTIALS.key,
      photo: 'grocery/eggs.webp',
      addedDaysAgo: 1,
      option: samplePriced(SAMPLE_OPTION_NAME.pack, [
        ['১ ডজন', '1 dozen', 150],
        ['২ ডজন', '2 dozen', 295],
      ]),
    },
    {
      key: 'grocery-onion',
      name: { bn: 'দেশি পেঁয়াজ', en: 'Local onions' },
      description: {
        bn: 'ঝাঁঝালো দেশি পেঁয়াজ, বাছাই করা।',
        en: 'Sharp local onions, hand-picked.',
      },
      price: 95,
      regularPrice: null,
      category: VEGETABLES.key,
      photo: 'grocery/onion.webp',
      addedDaysAgo: 2,
      option: samplePriced(WEIGHT, [
        ['১ কেজি', '1 kg', 95],
        ['২ কেজি', '2 kg', 185],
      ]),
    },
    {
      key: 'grocery-turmeric-powder',
      name: { bn: 'হলুদ গুঁড়া, ২০০ গ্রাম', en: 'Turmeric powder, 200 g' },
      description: {
        bn: 'নিজেরা শুকিয়ে ভাঙানো হলুদ গুঁড়া, কোনো রং মেশানো নেই।',
        en: 'Turmeric we dry and grind ourselves, with no added colour.',
      },
      price: 95,
      regularPrice: 110,
      category: SPICES.key,
      photo: 'grocery/turmeric-powder.webp',
      addedDaysAgo: 15,
    },
    {
      key: 'grocery-banana',
      name: { bn: 'সাগর কলা, ১ ডজন', en: 'Sagor bananas, 1 dozen' },
      description: {
        bn: 'পাকা সাগর কলা, প্রতিদিন সকালে আনা।',
        en: 'Ripe sagor bananas, brought in every morning.',
      },
      price: 120,
      regularPrice: null,
      category: FRUITS.key,
      photo: 'grocery/banana.webp',
      addedDaysAgo: 0,
    },
    {
      key: 'grocery-ghee',
      name: { bn: 'গাওয়া ঘি', en: 'Cow ghee' },
      description: {
        bn: 'গরুর দুধের ঘি, কাচের বয়ামে।',
        en: "Ghee from cow's milk, in a glass jar.",
      },
      price: 750,
      regularPrice: null,
      category: OIL.key,
      photo: 'grocery/ghee.webp',
      addedDaysAgo: 12,
      option: samplePriced(WEIGHT, [
        ['৪০০ গ্রাম', '400 g', 750],
        ['৯০০ গ্রাম', '900 g', 1600, 1700],
      ]),
    },
    {
      key: 'grocery-chinigura-rice',
      name: { bn: 'চিনিগুঁড়া চাল', en: 'Chinigura aromatic rice' },
      description: {
        bn: 'সুগন্ধি চিনিগুঁড়া চাল, পোলাও আর বিরিয়ানির জন্য।',
        en: 'Fragrant chinigura rice for polao and biryani.',
      },
      price: 150,
      regularPrice: null,
      category: RICE_DAL.key,
      photo: 'grocery/chinigura-rice.webp',
      addedDaysAgo: 20,
      option: samplePriced(WEIGHT, [
        ['১ কেজি', '1 kg', 150],
        ['২ কেজি', '2 kg', 295],
        ['৫ কেজি', '5 kg', 720],
      ]),
    },
    {
      key: 'grocery-chilli-powder',
      name: { bn: 'মরিচ গুঁড়া, ২০০ গ্রাম', en: 'Chilli powder, 200 g' },
      description: {
        bn: 'শুকনা মরিচ ভাঙানো গুঁড়া, ঝাল আর রং দুটোই ভালো।',
        en: 'Ground dried chillies, good heat and colour.',
      },
      price: 120,
      regularPrice: null,
      category: SPICES.key,
      photo: 'grocery/chilli-powder.webp',
      addedDaysAgo: 18,
    },
    {
      key: 'grocery-potato',
      name: { bn: 'আলু', en: 'Potatoes' },
      description: {
        bn: 'নতুন মৌসুমের আলু।',
        en: "This season's potatoes.",
      },
      price: 70,
      regularPrice: null,
      category: VEGETABLES.key,
      photo: 'grocery/potato.webp',
      addedDaysAgo: 5,
      option: samplePriced(WEIGHT, [
        ['২ কেজি', '2 kg', 70],
        ['৫ কেজি', '5 kg', 170],
      ]),
    },
    {
      key: 'grocery-orange',
      name: { bn: 'কমলা, ১ কেজি', en: 'Oranges, 1 kg' },
      description: {
        bn: 'রসালো মিষ্টি কমলা।',
        en: 'Juicy sweet oranges.',
      },
      price: 280,
      regularPrice: null,
      category: FRUITS.key,
      photo: 'grocery/orange.webp',
      addedDaysAgo: 4,
    },
    {
      key: 'grocery-sugar',
      name: { bn: 'চিনি, ১ কেজি', en: 'Sugar, 1 kg' },
      description: {
        bn: 'সাদা দানাদার চিনি।',
        en: 'White granulated sugar.',
      },
      price: 135,
      regularPrice: null,
      category: ESSENTIALS.key,
      photo: 'grocery/sugar.webp',
      addedDaysAgo: 25,
    },
    {
      key: 'grocery-moong-dal',
      name: { bn: 'মুগ ডাল, ১ কেজি', en: 'Moong dal, 1 kg' },
      description: {
        bn: 'ভাজা মুগ ডাল, খিচুড়ির জন্য সেরা।',
        en: 'Roasted moong dal, best for khichuri.',
      },
      price: 175,
      regularPrice: null,
      category: RICE_DAL.key,
      photo: 'grocery/moong-dal.webp',
      addedDaysAgo: 22,
    },
    {
      key: 'grocery-cumin',
      name: { bn: 'জিরা, ১০০ গ্রাম', en: 'Cumin seeds, 100 g' },
      description: {
        bn: 'বাছাই করা আস্ত জিরা।',
        en: 'Hand-sorted whole cumin seeds.',
      },
      price: 130,
      regularPrice: null,
      category: SPICES.key,
      photo: 'grocery/cumin.webp',
      addedDaysAgo: 30,
    },
    {
      key: 'grocery-coconut-oil',
      name: { bn: 'নারকেল তেল, ২০০ মিলি', en: 'Coconut oil, 200 ml' },
      description: {
        bn: 'খাঁটি নারকেল তেল, রান্না আর চুলে দুটোতেই চলে।',
        en: 'Pure coconut oil for cooking and for hair.',
      },
      price: 220,
      regularPrice: null,
      category: OIL.key,
      photo: 'grocery/coconut-oil.webp',
      addedDaysAgo: 28,
      left: 3,
    },
    {
      key: 'grocery-green-chilli',
      name: { bn: 'কাঁচা মরিচ, ২৫০ গ্রাম', en: 'Green chillies, 250 g' },
      description: {
        bn: 'তাজা ঝাল কাঁচা মরিচ।',
        en: 'Fresh hot green chillies.',
      },
      price: 45,
      regularPrice: null,
      category: VEGETABLES.key,
      photo: 'grocery/green-chilli.webp',
      addedDaysAgo: 1,
    },
    {
      key: 'grocery-apple',
      name: { bn: 'লাল আপেল, ১ কেজি', en: 'Red apples, 1 kg' },
      description: {
        bn: 'কচকচে মিষ্টি লাল আপেল।',
        en: 'Crisp, sweet red apples.',
      },
      price: 320,
      regularPrice: 350,
      category: FRUITS.key,
      photo: 'grocery/apple.webp',
      addedDaysAgo: 8,
    },
    {
      key: 'grocery-tea-leaves',
      name: { bn: 'চা পাতা, ৪০০ গ্রাম', en: 'Loose tea, 400 g' },
      description: {
        bn: 'কড়া লিকারের দানাদার চা পাতা।',
        en: 'Granular tea that brews strong.',
      },
      price: 220,
      regularPrice: null,
      category: ESSENTIALS.key,
      photo: 'grocery/tea-leaves.webp',
      addedDaysAgo: 35,
    },
    {
      key: 'grocery-cardamom',
      name: { bn: 'এলাচ, ৫০ গ্রাম', en: 'Green cardamom, 50 g' },
      description: {
        bn: 'বড় দানার সবুজ এলাচ, ঘ্রাণ ভালো।',
        en: 'Large green cardamom pods with a strong aroma.',
      },
      price: 280,
      regularPrice: null,
      category: SPICES.key,
      photo: 'grocery/cardamom.webp',
      addedDaysAgo: 40,
      left: 0,
    },
  ],
};
