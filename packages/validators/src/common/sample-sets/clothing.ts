import {
  SAMPLE_OPTION_NAME,
  sampleCategory,
  sampleChoices,
  sampleColours,
  sampleSizes,
  type SampleSet,
} from '../sample-products';

// Clothing: Studio theme (STARTING_THEME), portrait photos. Photos from bonikai.shop's clothing shops, two kids' ones
// from Pexels (SOURCES.md).
const PANJABI = sampleCategory(
  'clothing-panjabi',
  'পাঞ্জাবি',
  'Panjabi',
  'clothing/embroidered-panjabi.webp',
);
const ABAYA = sampleCategory(
  'clothing-abaya',
  'আবায়া ও হিজাব',
  'Abaya and hijab',
  'clothing/georgette-abaya.webp',
);
const THREE_PIECE = sampleCategory(
  'clothing-three-piece',
  'থ্রি-পিস',
  'Three-piece',
  'clothing/unstitched-three-piece.webp',
);
const KURTI = sampleCategory(
  'clothing-kurti',
  'কুর্তি ও টপস',
  'Kurtis and tops',
  'clothing/cotton-kurti.webp',
);
const SAREE = sampleCategory('clothing-saree', 'শাড়ি', 'Saree', 'clothing/embroidered-saree.webp');
const KIDS = sampleCategory('clothing-kids', 'বাচ্চাদের', 'Kids', 'clothing/kids-hoodie.webp');

const PANJABI_SIZES = ['M', 'L', 'XL', 'XXL'];
const KIDS_SIZES = sampleChoices(SAMPLE_OPTION_NAME.size, [
  ['২-৩ বছর', '2-3 years'],
  ['৪-৫ বছর', '4-5 years'],
  ['৬-৭ বছর', '6-7 years'],
]);

export const CLOTHING_SET: SampleSet = {
  key: 'clothing',
  categories: [PANJABI, ABAYA, THREE_PIECE, KURTI, SAREE, KIDS],
  products: [
    {
      key: 'clothing-embroidered-panjabi',
      name: { bn: 'এমব্রয়ডারি পাঞ্জাবি', en: 'Embroidered panjabi' },
      description: {
        bn: 'নরম কাপড়ে এমব্রয়ডারি করা পাঞ্জাবি। ঈদ আর দাওয়াতে পরার মতো।',
        en: 'A soft panjabi with embroidery, for Eid and invitations.',
      },
      price: 1650,
      regularPrice: 1950,
      category: PANJABI.key,
      photo: 'clothing/embroidered-panjabi.webp',
      addedDaysAgo: 20,
      option: sampleSizes(PANJABI_SIZES, { XXL: 2 }),
    },
    {
      key: 'clothing-georgette-abaya',
      name: { bn: 'জর্জেট আবায়া', en: 'Georgette abaya' },
      description: {
        bn: 'হালকা জর্জেট কাপড়ের আবায়া, সারাদিন আরামে পরা যায়।',
        en: 'A light georgette abaya, comfortable all day.',
      },
      price: 1850,
      regularPrice: null,
      category: ABAYA.key,
      photo: 'clothing/georgette-abaya.webp',
      addedDaysAgo: 0,
      option: sampleSizes(['50', '52', '54', '56']),
    },
    {
      key: 'clothing-embroidered-saree',
      name: { bn: 'এমব্রয়ডারি জর্জেট শাড়ি', en: 'Embroidered georgette saree' },
      description: {
        bn: 'জর্জেট শাড়িতে ভারী এমব্রয়ডারি, সাথে ব্লাউজ পিস। বিয়ে আর দাওয়াতে পরার মতো।',
        en: 'A georgette saree with rich embroidery and a blouse piece, for weddings and invitations.',
      },
      price: 3199,
      regularPrice: 3650,
      category: SAREE.key,
      photo: 'clothing/embroidered-saree.webp',
      addedDaysAgo: 3,
      option: sampleColours([
        ['টিল', 'Teal', '#0f6467'],
        ['রানি পিংক', 'Rani pink', '#c2185b'],
        ['জাম', 'Plum', '#5b2a5e'],
      ]),
    },
    {
      key: 'clothing-unstitched-three-piece',
      name: { bn: 'আনস্টিচড থ্রি-পিস', en: 'Unstitched three-piece' },
      description: {
        bn: 'কামিজ, সালোয়ার আর ওড়নার আনস্টিচড সেট। নিজের মাপে বানিয়ে নিন।',
        en: 'An unstitched kameez, salwar and orna, to be tailored to your size.',
      },
      price: 1350,
      regularPrice: 1600,
      category: THREE_PIECE.key,
      photo: 'clothing/unstitched-three-piece.webp',
      addedDaysAgo: 30,
    },
    {
      key: 'clothing-cotton-kurti',
      name: { bn: 'সুতি কুর্তি', en: 'Cotton kurti' },
      description: {
        bn: 'পেইসলি প্রিন্টের সুতি কুর্তি, গরমে আরাম।',
        en: 'A paisley-print cotton kurti, cool in the heat.',
      },
      price: 850,
      regularPrice: null,
      category: KURTI.key,
      photo: 'clothing/cotton-kurti.webp',
      addedDaysAgo: 5,
      option: sampleSizes(['M', 'L', 'XL']),
    },
    {
      key: 'clothing-kids-hoodie',
      name: { bn: 'বাচ্চাদের হুডি', en: 'Kids hoodie' },
      description: {
        bn: 'বাচ্চাদের জন্য নরম আর গরম হুডি।',
        en: 'A soft, warm hoodie for children.',
      },
      price: 890,
      regularPrice: null,
      category: KIDS.key,
      photo: 'clothing/kids-hoodie.webp',
      addedDaysAgo: 1,
      option: KIDS_SIZES,
    },
    {
      key: 'clothing-white-cotton-panjabi',
      name: { bn: 'সাদা কটন পাঞ্জাবি', en: 'White cotton panjabi' },
      description: {
        bn: 'সাদা কটনের পাঞ্জাবি, গরমে আরামদায়ক।',
        en: 'A white cotton panjabi, cool in the heat.',
      },
      price: 1450,
      regularPrice: null,
      category: PANJABI.key,
      photo: 'clothing/white-cotton-panjabi.webp',
      addedDaysAgo: 25,
      option: sampleSizes(PANJABI_SIZES),
    },
    {
      key: 'clothing-georgette-khimar',
      name: { bn: 'জর্জেট খিমার', en: 'Georgette khimar' },
      description: {
        bn: 'নরম জর্জেটের খিমার, মাথা আর কাঁধ ঢেকে রাখে।',
        en: 'A soft georgette khimar that covers the head and shoulders.',
      },
      price: 650,
      regularPrice: null,
      category: ABAYA.key,
      photo: 'clothing/georgette-khimar.webp',
      addedDaysAgo: 7,
    },
    {
      key: 'clothing-embroidered-three-piece',
      name: { bn: 'এমব্রয়ডারি কটন থ্রি-পিস', en: 'Embroidered cotton three-piece' },
      description: {
        bn: 'কটন কাপড়ে গলা আর হাতায় এমব্রয়ডারি, সাথে ম্যাচিং ওড়না।',
        en: 'Cotton with embroidery on the neck and sleeves, with a matching orna.',
      },
      price: 1850,
      regularPrice: 2200,
      category: THREE_PIECE.key,
      photo: 'clothing/embroidered-three-piece.webp',
      addedDaysAgo: 8,
    },
    {
      key: 'clothing-velvet-saree',
      name: { bn: 'ভেলভেট এমব্রয়ডারি শাড়ি', en: 'Embroidered velvet saree' },
      description: {
        bn: 'ভেলভেট পাড়ে সুতার কাজ, শীতের দাওয়াতে পরার মতো।',
        en: 'Thread work on a velvet border, for winter invitations.',
      },
      price: 2450,
      regularPrice: null,
      category: SAREE.key,
      photo: 'clothing/velvet-saree.webp',
      addedDaysAgo: 12,
      left: 3,
    },
    {
      key: 'clothing-premium-panjabi',
      name: { bn: 'প্রিমিয়াম কটন পাঞ্জাবি', en: 'Premium cotton panjabi' },
      description: {
        bn: 'টেক্সচার কাপড়ের চকলেট রঙের পাঞ্জাবি, মেটাল বাটন।',
        en: 'A chocolate panjabi in textured cotton, with metal buttons.',
      },
      price: 1550,
      regularPrice: null,
      category: PANJABI.key,
      photo: 'clothing/premium-panjabi.webp',
      addedDaysAgo: 15,
      option: sampleSizes(PANJABI_SIZES),
    },
    {
      key: 'clothing-jacket-borka',
      name: { bn: 'জ্যাকেট বোরকা', en: 'Jacket borka' },
      description: {
        bn: 'সামনে জ্যাকেট ডিজাইনের বোরকা, হাতায় পিন করা কাজ।',
        en: 'A borka with a jacket front and pin-tuck sleeves.',
      },
      price: 1650,
      regularPrice: 1900,
      category: ABAYA.key,
      photo: 'clothing/jacket-borka.webp',
      addedDaysAgo: 18,
      option: sampleSizes(['52', '54', '56']),
    },
    {
      key: 'clothing-printed-one-piece',
      name: { bn: 'প্রিন্টেড ওয়ান-পিস', en: 'Printed one-piece' },
      description: {
        bn: 'সুতি কাপড়ের ঘের দেওয়া ওয়ান-পিস, ঘরে-বাইরে পরার মতো।',
        en: 'A flared cotton one-piece for home and out.',
      },
      price: 950,
      regularPrice: null,
      category: KURTI.key,
      photo: 'clothing/printed-one-piece.webp',
      addedDaysAgo: 22,
      option: sampleSizes(['M', 'L', 'XL']),
    },
    {
      key: 'clothing-printed-three-piece',
      name: { bn: 'প্রিন্টেড লন থ্রি-পিস', en: 'Printed lawn three-piece' },
      description: {
        bn: 'ফুলের প্রিন্টের লন থ্রি-পিস, আনস্টিচড।',
        en: 'A floral lawn three-piece, unstitched.',
      },
      price: 1250,
      regularPrice: null,
      category: THREE_PIECE.key,
      photo: 'clothing/printed-three-piece.webp',
      addedDaysAgo: 35,
      left: 4,
    },
    {
      key: 'clothing-bridal-saree',
      name: { bn: 'মেরুন পার্টি শাড়ি', en: 'Maroon party saree' },
      description: {
        bn: 'মেরুন শাড়িতে জরির কাজ, সাথে এমব্রয়ডারি ব্লাউজ পিস।',
        en: 'A maroon saree with zari work and an embroidered blouse piece.',
      },
      price: 4250,
      regularPrice: 4800,
      category: SAREE.key,
      photo: 'clothing/bridal-saree.webp',
      addedDaysAgo: 40,
      left: 2,
    },
    {
      key: 'clothing-kids-sweater-set',
      name: { bn: 'বাচ্চাদের সোয়েটার সেট', en: 'Kids sweater set' },
      description: {
        bn: 'উলের সোয়েটার আর প্যান্টের সেট, শীতের জন্য।',
        en: 'A knitted sweater and trousers set for winter.',
      },
      price: 1150,
      regularPrice: null,
      category: KIDS.key,
      photo: 'clothing/kids-sweater-set.webp',
      addedDaysAgo: 2,
      option: KIDS_SIZES,
    },
    {
      key: 'clothing-top-and-pant',
      name: { bn: 'টপস ও প্যান্ট সেট', en: 'Top and trouser set' },
      description: {
        bn: 'হালকা নীল টপস আর চকলেট রঙের প্যান্ট, অফিসে পরার মতো।',
        en: 'A light blue top with chocolate trousers, for the office.',
      },
      price: 1450,
      regularPrice: null,
      category: KURTI.key,
      photo: 'clothing/top-and-pant.webp',
      addedDaysAgo: 9,
      option: sampleSizes(['S', 'M', 'L']),
      left: 0,
    },
    {
      key: 'clothing-baby-romper',
      name: { bn: 'বেবি রম্পার', en: 'Baby romper' },
      description: {
        bn: 'নরম সুতির রম্পার, সামনে বাটন।',
        en: 'A soft cotton romper with buttons down the front.',
      },
      price: 650,
      regularPrice: null,
      category: KIDS.key,
      photo: 'clothing/baby-romper.webp',
      addedDaysAgo: 28,
      option: sampleChoices(SAMPLE_OPTION_NAME.size, [
        ['০-৬ মাস', '0-6 months'],
        ['৬-১২ মাস', '6-12 months'],
      ]),
      left: 0,
    },
  ],
};
