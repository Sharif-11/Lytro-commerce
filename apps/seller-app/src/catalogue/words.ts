import { currentLanguage } from '../i18n';

/**
 * The catalogue's words (PR C), Bangla first. They are the dashboard's own (apps/dashboard/src/i18n/locales/shop, home)
 * where the web has the line, and the approved sketch's (docs/brand/lytro-seller-app-v2.html, D and SH screens) where
 * it draws the app's own. Digits stay Latin.
 */
const WORDS = {
  // D-01…D-03: the শপ hub's list
  shopTitle: { bn: 'শপ', en: 'Shop' },
  tabProducts: { bn: 'প্রোডাক্ট', en: 'Products' },
  tabOffers: { bn: 'অফার', en: 'Offers' },
  tabCategories: { bn: 'ক্যাটাগরি', en: 'Categories' },
  tabStock: { bn: 'স্টক', en: 'Stock' },
  tabPurchases: { bn: 'কেনাকাটা', en: 'Purchases' },
  productsN: { bn: '{{n}}টি প্রোডাক্ট', en: '{{n}} products' },
  shownOf: { bn: '{{all}}টির মধ্যে {{n}}টি দেখাচ্ছে', en: 'Showing {{n}} of {{all}}' },
  canSell: { bn: '{{n}} বিক্রি করা যাবে', en: '{{n}} can sell' },
  canSellLow: { bn: '{{n}} বিক্রি করা যাবে · কম', en: '{{n}} can sell · low' },
  untracked: { bn: 'স্টক গোনা হয় না', en: 'Stock not counted' },
  outStock: { bn: 'স্টক শেষ', en: 'Out of stock' },
  inStock: { bn: 'স্টক আছে', en: 'In stock' },
  lowStock: { bn: 'স্টক কম', en: 'Low stock' },
  designsN: { bn: '{{n}}টি ডিজাইন', en: '{{n}} designs' },
  variantsN: { bn: '{{n}}টি ভ্যারিয়েন্ট', en: '{{n}} variants' },
  comboTag: { bn: 'কম্বো', en: 'Combo' },
  inactive: { bn: 'ইনঅ্যাক্টিভ', en: 'Inactive' },
  archivedTag: { bn: 'আর্কাইভড', en: 'Archived' },
  addProduct: { bn: 'প্রোডাক্ট যোগ', en: 'Add product' },
  search: { bn: 'প্রোডাক্ট সার্চ', en: 'Search products' },
  filter: { bn: 'ফিল্টার', en: 'Filter' },
  noMatch: { bn: 'এমন কোনো প্রোডাক্ট নেই।', en: 'No products match.' },
  emptyTitle: { bn: 'এখনো কোনো প্রোডাক্ট নেই', en: 'No products yet' },
  emptyLine: {
    bn: 'ছবি তুলে প্রথম প্রোডাক্ট যোগ করুন। প্রতিটি ছবি একটি ডিজাইন।',
    en: 'Take a photo to add your first product. Each photo is a design.',
  },
  showMore: { bn: 'আরও দেখুন', en: 'Show more' },
  limitFull: {
    bn: 'প্ল্যানের লিমিট: {{n}}টি প্রোডাক্ট। নতুন প্রোডাক্ট যোগ করা যাবে না; যা আছে সব বিক্রি হচ্ছে।',
    en: 'Plan limit: {{n}} products. A new product cannot be added; everything you have keeps selling.',
  },
  copyLink: { bn: 'কপি', en: 'Copy' },
  filterTitle: { bn: 'ক্যাটাগরি দিয়ে ফিল্টার', en: 'Filter by category' },
  allCategories: { bn: 'সব ক্যাটাগরি', en: 'All categories' },
  noCategory: { bn: 'ক্যাটাগরি নেই', en: 'No category' },
  showArchived: { bn: 'আর্কাইভড দেখান', en: 'Show archived' },
  showArchivedSub: { bn: 'বিক্রি বন্ধ করা প্রোডাক্ট', en: 'Products taken off sale' },
  seeAll: { bn: 'সব প্রোডাক্ট দেখুন', en: 'See every product' },
  see: { bn: 'দেখুন', en: 'See' },
  inactiveShare: { bn: 'অ্যাক্টিভ করলে শেয়ার করা যাবে', en: 'Share it once it is active' },

  // D-04, D-05: the product's page and its ⋮
  stockBy: { bn: 'ডিজাইন আর সাইজ অনুযায়ী স্টক', en: 'Stock by design and size' },
  stockOf: { bn: 'স্টক', en: 'Stock' },
  seeAllN: { bn: 'সব দেখুন ({{n}})', en: 'See all ({{n}})' },
  redYellow: { bn: 'লাল: শেষ। হলুদ: কম।', en: 'Red: out. Yellow: low.' },
  waitingOnHand: {
    bn: '{{w}} শিপের অপেক্ষায় · হাতে {{h}}',
    en: '{{w}} waiting to ship · {{h}} on hand',
  },
  last30: { bn: 'গত ৩০ দিনে', en: 'Last 30 days' },
  seeSales: { bn: 'সেলস দেখুন', en: 'See sales' },
  unitsSold: { bn: 'পিস বিক্রি', en: 'Pieces sold' },
  amountSold: { bn: 'বিক্রি হয়েছে', en: 'Sold' },
  ordersWord: { bn: 'অর্ডার', en: 'Orders' },
  addStock: { bn: 'স্টক যোগ', en: 'Add stock' },
  edit: { bn: 'এডিট করুন', en: 'Edit' },
  notFound: {
    bn: 'এই প্রোডাক্ট পাওয়া যায়নি; হয়তো ডিলিট হয়ে গেছে।',
    en: 'This product was not found; it may have been deleted.',
  },
  seeInShop: { bn: 'দোকানে দেখুন', en: 'See in the shop' },
  copy: { bn: 'কপি', en: 'Duplicate' },
  copyNote: {
    bn: 'একই প্রোডাক্টের একটা কপি, এডিট করার জন্য খোলে',
    en: 'A copy of this product, opened to edit',
  },
  copied: {
    bn: 'কপি হয়েছে · চালু না করা পর্যন্ত ইনঅ্যাক্টিভ',
    en: 'Copied · inactive until you turn it on',
  },
  copyFailed: {
    bn: 'কপি বানানো যায়নি। আবার চেষ্টা করুন।',
    en: 'The copy could not be made. Please try again.',
  },
  history: { bn: 'স্টক হিস্ট্রি', en: 'Stock history' },
  historyNote: { bn: 'কবে কত এল, কত গেল', en: 'What came in and went out, when' },
  archive: { bn: 'আর্কাইভ', en: 'Archive' },
  archiveNote: {
    bn: 'বিক্রি বন্ধ, অর্ডার আর হিসাব থাকবে',
    en: 'Off sale; orders and figures stay',
  },
  remove: { bn: 'ডিলিট', en: 'Delete' },
  removeNote: { bn: 'শুধু অর্ডার না হওয়া প্রোডাক্ট', en: 'Only a product with no orders' },
  restore: { bn: 'ফিরিয়ে আনুন', en: 'Bring back' },
  restored: { bn: '{{name}} আবার লিস্টে', en: '{{name}} is back in the list' },
  // D-15, D-16
  archiveTitle: { bn: '{{name}} আর্কাইভ করবেন?', en: 'Archive {{name}}?' },
  archiveBody: {
    bn: 'দোকান থেকে সরে যাবে, নতুন অর্ডার নেওয়া যাবে না। আগের অর্ডার, স্টক আর হিসাব থাকবে; যেকোনো সময় ফিরিয়ে আনা যাবে।',
    en: 'It leaves the shop and takes no new orders. Past orders, stock and figures stay; it can come back any time.',
  },
  archiveDo: { bn: 'আর্কাইভ', en: 'Archive' },
  keep: { bn: 'রাখুন', en: 'Keep' },
  archived: {
    bn: '{{name}} আর্কাইভ হয়েছে · "আর্কাইভড"-এ পাবেন',
    en: '{{name}} archived · find it under Archived',
  },
  cantDelete: { bn: 'ডিলিট করা যাবে না', en: "Can't be deleted" },
  cantDeleteBody: {
    bn: 'এই প্রোডাক্টে {{n}}টি অর্ডার আছে, তাই ডিলিট করলে হিসাব ভেঙে যাবে। বিক্রি বন্ধ করতে আর্কাইভ করুন।',
    en: 'This product has {{n}} orders, so deleting it would break the figures. Archive it to stop selling it.',
  },
  cantDeleteSome: {
    bn: 'এই প্রোডাক্টে অর্ডার আছে, তাই ডিলিট করলে হিসাব ভেঙে যাবে। বিক্রি বন্ধ করতে আর্কাইভ করুন।',
    en: 'This product has orders, so deleting it would break the figures. Archive it to stop selling it.',
  },
  archiveInstead: { bn: 'আর্কাইভ করুন', en: 'Archive' },
  ok: { bn: 'ঠিক আছে', en: 'OK' },
  deleteTitle: { bn: '{{name}} ডিলিট করবেন?', en: 'Delete {{name}}?' },
  deleteBody: {
    bn: 'আর ফেরানো যাবে না। আগের অর্ডারে যেমন আছে তেমনই থাকবে।',
    en: 'Cannot be undone. Past orders keep their own copy.',
  },
  deleteDo: { bn: 'একেবারে ডিলিট', en: 'Delete for good' },
  cancel: { bn: 'ক্যানসেল', en: 'Cancel' },
  deleted: { bn: '{{name}} ডিলিট হয়েছে', en: '{{name}} deleted' },
  inCombosTitle: { bn: '{{name}} ডিলিট করা যাবে না', en: "{{name}} can't be deleted" },
  inCombosBody: {
    bn: 'এটা {{combos}}-এর ভেতরে আছে। আগে সেগুলো থেকে সরান, তারপর ডিলিট করুন। আর্কাইভ করলে কম্বোগুলো স্টক আউট হবে।',
    en: 'It is inside {{combos}}. Take it out of them first, then delete it. Archiving it makes them out of stock.',
  },

  // D-06: the camera
  cameraTip: {
    bn: 'একেক রঙের ছবি একেকটা ডিজাইন · পরে নাম দেবেন',
    en: 'Each colour’s photo is a design · name them later',
  },
  nextStep: { bn: 'পরের ধাপ · {{n}}টি ছবি', en: 'Next · {{n}} photos' },
  nextNoPhoto: { bn: 'ছবি ছাড়া এগোন', en: 'Go on without a photo' },
  cameraAsk: {
    bn: 'ছবি তুলতে ক্যামেরার অনুমতি দিন।',
    en: 'Allow the camera to take photos.',
  },
  cameraAllow: { bn: 'অনুমতি দিন', en: 'Allow' },
  cameraSettings: { bn: 'সেটিংসে চালু করুন', en: 'Turn on in settings' },
  gallery: { bn: 'গ্যালারি', en: 'Gallery' },
  flip: { bn: 'ক্যামেরা ঘোরান', en: 'Flip camera' },
  flash: { bn: 'ফ্ল্যাশ', en: 'Flash' },
  shutter: { bn: 'ছবি তুলুন', en: 'Take photo' },

  // D-07…D-12: the form
  newProduct: { bn: 'নতুন প্রোডাক্ট', en: 'New product' },
  editProduct: { bn: 'প্রোডাক্ট এডিট', en: 'Edit product' },
  photosVideo: { bn: 'ছবি ও ভিডিও', en: 'Photos and video' },
  firstIsCover: { bn: '· প্রথমটাই কভার', en: '· the first is the cover' },
  designsHint: {
    bn: 'প্রতিটি নতুন ছবি একটি ডিজাইন; কাস্টমার ছবি দেখে বাছেন।',
    en: 'Each new photo is a design; the shopper picks by photo.',
  },
  sharedHint: {
    bn: 'প্রতিটি ছবি একটি ডিজাইন। একই ডিজাইনের আরেকটা ছবি হলে ছবিতে চাপুন।',
    en: 'Each photo is a design. Tap a photo if it shows a design already there.',
  },
  plainPhoto: { bn: 'সাধারণ ছবি', en: 'Plain photo' },
  photoOf: { bn: '{{design}}-এর ছবি', en: 'Photo of {{design}}' },
  firstPhoto: { bn: 'প্রথম ছবি', en: 'First photo' },
  video: { bn: 'ভিডিও', en: 'Video' },
  addVideo: { bn: 'ভিডিও দিন', en: 'Add video' },
  addPhoto: { bn: 'ছবি দিন', en: 'Add photo' },
  takePhoto: { bn: 'ছবি তুলুন', en: 'Take a photo' },
  fromGallery: { bn: 'গ্যালারি থেকে', en: 'From the gallery' },
  name: { bn: 'নাম', en: 'Name' },
  namePh: { bn: 'যেমন: সুতি কুর্তি', en: 'e.g. Cotton kurti' },
  price: { bn: 'দাম', en: 'Price' },
  sizes: { bn: 'সাইজ', en: 'Sizes' },
  freeSize: { bn: 'ফ্রি সাইজ', en: 'Free size' },
  otherSize: { bn: '+ অন্য', en: '+ Other' },
  category: { bn: 'ক্যাটাগরি', en: 'Category' },
  uncategorized: { bn: 'ক্যাটাগরি ছাড়া', en: 'Uncategorized' },
  categoryMore: { bn: '{{name}} +{{more}}', en: '{{name}} +{{more}}' },
  zones: { bn: 'ডেলিভারি জোন', en: 'Delivery zones' },
  // Item 10: the web's words (zonesCountry, everywhere): none chosen is the whole country, or wherever the shop goes.
  zonesCountry: { bn: 'সারা বাংলাদেশ', en: 'All of Bangladesh' },
  zonesAllShop: { bn: 'শপ যেখানে ডেলিভারি দেয়', en: 'Wherever the shop delivers' },
  zonesSome: { bn: 'শুধু {{zones}}', en: 'Only {{zones}}' },
  chart: { bn: 'সাইজ চার্ট', en: 'Size chart' },
  chartUses: { bn: 'ক্যাটাগরির চার্ট ব্যবহার করছে', en: "Uses the category's chart" },
  chartOwn: { bn: 'নিজের চার্ট', en: 'Own chart' },
  chartNone: { bn: 'চার্ট নেই', en: 'No chart' },
  description: { bn: 'বর্ণনা', en: 'Description' },
  descriptionSub: { bn: 'যেমন লিখবেন তেমনই দেখাবে।', en: 'Shown just as you write it.' },
  descriptionPh: {
    bn: 'কাপড়, মাপ, যত্ন — কাস্টমার যা জানতে চান',
    en: 'Fabric, fit, care: what the shopper wants to know',
  },
  stock: { bn: 'স্টক', en: 'Stock' },
  stockSub: {
    bn: 'না দিলে গোনা হবে না, যত অর্ডার আসে নেওয়া যায়',
    en: 'Left empty it isn’t counted; every order is taken',
  },
  stockCounted: { bn: 'মোট {{n}}', en: '{{n}} in all' },
  stockPh: { bn: 'খালি রাখলে যত খুশি', en: 'Empty: no limit' },
  stockSplit: { bn: 'ডিজাইন আর সাইজ অনুযায়ী আলাদা দিন', en: 'Give each design and size its own' },
  stockOne: { bn: 'সবগুলোর জন্য একটা সংখ্যা', en: 'One number for all' },
  stockSavedSub: { bn: 'স্টক পেজ থেকে বদলান', en: 'Change it on the stock page' },
  stockBatches: {
    bn: 'ব্যাচ বা সিরিয়াল সহ স্টক, সেভের পর স্টক পেজ থেকে যোগ করুন',
    en: 'Stock with batches or serials: add it on the stock page after saving',
  },
  save: { bn: 'সেভ করুন', en: 'Save' },
  errName: { bn: 'নাম লাগবে', en: 'A name is needed' },
  errPrice: { bn: 'দাম লাগবে', en: 'A price is needed' },
  errNotAPrice: {
    bn: 'দাম সংখ্যায় লিখুন, যেমন 450 বা 99.50',
    en: 'A price is a number, like 450 or 99.50',
  },
  errVariants: {
    bn: 'সর্বোচ্চ 100টি ভ্যারিয়েন্ট। কিছু সাইজ বা ডিজাইন কমান।',
    en: 'At most 100 variants. Take out some sizes or designs.',
  },
  errStockGaps: {
    bn: 'সব ঘরে সংখ্যা দিন, বা সব খালি রাখুন',
    en: 'Fill every box, or leave them all empty',
  },
  errStockNegative: { bn: '0 বা তার বেশি দিন', en: 'Enter 0 or more' },
  errStockWhole: {
    bn: 'পিস ভাঙা যায় না: পূর্ণ সংখ্যা দিন',
    en: "A piece can't be split: enter a whole number",
  },
  saving: { bn: 'সেভ হচ্ছে…', en: 'Saving…' },
  uploadWait: { bn: 'ছবি আপলোড হচ্ছে, একটু অপেক্ষা করুন', en: 'Photos are uploading; a moment' },
  savedToast: { bn: 'সেভ হয়েছে', en: 'Saved' },
  partsRefused: {
    bn: 'কিছু অংশ সেভ হয়নি: {{why}}',
    en: "Some parts didn't save: {{why}}",
  },
  leaveTitle: { bn: 'সেভ না করে বের হবেন?', en: 'Leave without saving?' },
  leaveBody: { bn: 'যা লিখেছেন তা থাকবে না।', en: "What you typed won't be kept." },
  leaveDo: { bn: 'বের হোন', en: 'Leave' },
  stay: { bn: 'থাকুন', en: 'Stay' },
  combo: { bn: 'কম্বো প্যাক বানাতে চান?', en: 'Making a combo pack?' },
  // D-08
  photoTitle: { bn: 'এই ছবিটি', en: 'This photo' },
  photoOwn: { bn: 'আলাদা ডিজাইন', en: 'Its own design' },
  photoOwnSub: {
    bn: 'কাস্টমার এটিকে আলাদা করে বাছতে পারবেন',
    en: 'The shopper can pick it on its own',
  },
  photoSame: { bn: 'একই ডিজাইনের আরেকটি ছবি', en: 'Another photo of a design' },
  photoSameSub: { bn: 'কোন ডিজাইনের?', en: 'Of which design?' },
  photoNot: { bn: 'এটি ডিজাইন নয়', en: 'Not a design' },
  photoNotSub: {
    bn: 'কাস্টমার ছবিটি দেখবেন, বাছবেন না',
    en: 'The shopper sees it but does not pick it',
  },
  photoRemove: { bn: 'ছবিটা সরান', en: 'Remove the photo' },
  // D-09
  designs: { bn: 'ডিজাইন · {{n}}', en: 'Designs · {{n}}' },
  designsSub: {
    bn: 'নাম শুধু আপনি দেখেন: অর্ডার, লেবেল আর SKU-তে। কাস্টমার ছবি দেখে বাছেন।',
    en: 'Only you see the names: on orders, labels and SKUs. Shoppers pick by photo.',
  },
  designName: { bn: 'ডিজাইনের নাম', en: 'Design name' },
  designWord: { bn: 'ডিজাইন', en: 'Design' },
  nameDesigns: { bn: 'ডিজাইনের নাম দিন', en: 'Name the designs' },
  // D-10
  sizesSub: {
    bn: 'সর্বোচ্চ 3টি অ্যাট্রিবিউট দিয়ে ভ্যারিয়েন্ট',
    en: 'Variants from up to 3 attributes',
  },
  otherSizeField: { bn: 'অন্য সাইজ', en: 'Another size' },
  otherSizePh: { bn: 'যেমন 3XL বা 46', en: 'e.g. 3XL or 46' },
  add: { bn: 'যোগ', en: 'Add' },
  matrix: {
    bn: '{{d}} ডিজাইন × {{s}} সাইজ = {{n}}টি ভ্যারিয়েন্ট',
    en: '{{d}} designs × {{s}} sizes = {{n}} variants',
  },
  matrixSizes: { bn: '{{s}} সাইজ = {{n}}টি ভ্যারিয়েন্ট', en: '{{s}} sizes = {{n}} variants' },
  ownPrices: { bn: 'কোনো সাইজের দাম আলাদা', en: 'A size has its own price' },
  ownPricesSub: { bn: 'যেমন XL-এ ৳১০০ বেশি', en: 'e.g. ৳100 more for XL' },
  sizePrice: { bn: '{{size}}-এর দাম', en: 'Price of {{size}}' },
  // D-11
  addCategory: { bn: 'ক্যাটাগরি যোগ', en: 'Add a category' },
  // D-12
  zonesTitle: { bn: 'ডেলিভারি জোন', en: 'Delivery zones' },
  zonesSub: { bn: 'এই প্রোডাক্ট কোথায় যাবে', en: 'Where this product goes' },
  zonesAllT: { bn: 'শপ যেখানে ডেলিভারি দেয় সব জায়গায়', en: 'Wherever the shop delivers' },
  zonesAllS: { bn: 'দোকানের ডেলিভারি নিয়মে', en: "By the shop's delivery rules" },
  zonesSomeT: { bn: 'নির্দিষ্ট কিছু এলাকা', en: 'Only some zones' },
  zonesSomeS: { bn: 'যেমন কাঁচা মাল শুধু ঢাকায়', en: 'e.g. fresh food only in Dhaka' },
  // D-13
  chartCategory: { bn: 'ক্যাটাগরির চার্ট', en: "Category's chart" },
  chartOwnT: { bn: 'নিজের চার্ট', en: 'Own chart' },
  chartTable: { bn: 'টেবিল', en: 'Table' },
  chartPicture: { bn: 'ছবি', en: 'Picture' },
  addRow: { bn: 'সারি যোগ', en: 'Add a row' },
  addColumn: { bn: 'কলাম যোগ', en: 'Add a column' },
  chartHint: {
    bn: 'প্রথম সারিতে মাপের নাম, প্রথম কলামে সাইজ লিখুন। সর্বোচ্চ 15 সারি × 10 কলাম।',
    en: 'Name the measures in the first row, the sizes in the first column. Up to 15 rows × 10 columns.',
  },
  chartPictureAdd: { bn: 'চার্টের ছবি দিন', en: 'Add a picture of the chart' },
  chartNoCategory: {
    bn: 'এই প্রোডাক্টের ক্যাটাগরিতে কোনো চার্ট নেই।',
    en: "This product's category has no chart.",
  },
  // D-14: saved
  saved: { bn: 'প্রোডাক্ট সেভ হয়েছে', en: 'Product saved' },
  linkCopied: { bn: 'লিংক কপি হয়েছে', en: 'Link copied' },
  more: { bn: 'আরও', en: 'More' },
  another: { bn: 'আরেকটা যোগ', en: 'Add another' },
  // D-17: combo
  newCombo: { bn: 'নতুন কম্বো', en: 'New combo' },
  editCombo: { bn: 'কম্বো এডিট', en: 'Edit combo' },
  comboPrice: { bn: 'কম্বোর দাম', en: 'Combo price' },
  comboApart: {
    bn: 'আলাদা কিনলে {{apart}} · কাস্টমার বাঁচান {{saves}}',
    en: 'Bought apart {{apart}} · the shopper saves {{saves}}',
  },
  comboApartOnly: { bn: 'আলাদা কিনলে {{apart}}', en: 'Bought apart {{apart}}' },
  comboInside: { bn: 'ভেতরে যা থাকবে', en: 'What goes inside' },
  comboAdd: { bn: 'প্রোডাক্ট যোগ', en: 'Add a product' },
  comboCanMake: {
    bn: 'স্টক ভেতরের প্রোডাক্ট থেকে: এখন {{n}}টা কম্বো বানানো যাবে।',
    en: 'Stock comes from what is inside: {{n}} combos can be made now.',
  },
  comboAnyMake: {
    bn: 'স্টক ভেতরের প্রোডাক্ট থেকে: ভেতরের সব প্রোডাক্ট থাকলেই কম্বো থাকে।',
    en: 'Stock comes from what is inside: the combo is there while they are.',
  },
  comboChoose: { bn: 'সাইজ কাস্টমার বাছবেন', en: 'The shopper picks the size' },
  comboOne: { bn: 'একটাই ডিজাইন', en: 'One design' },
  comboNeedPart: { bn: 'কম্বোতে অন্তত একটা আইটেম লাগবে।', en: 'A combo needs at least one item.' },
  comboPick: { bn: 'কোন প্রোডাক্ট?', en: 'Which product?' },
  comboNoCombo: {
    bn: 'কম্বোর ভেতরে আরেকটা কম্বো দেওয়া যায় না',
    en: "A combo can't go inside another combo",
  },
  comboSaved: { bn: '{{name}} সেভ হয়েছে', en: '{{name}} saved' },
  comboNamePh: { bn: 'যেমন: ঈদ কম্বো', en: 'e.g. Eid combo' },
  // D-18
  historyAll: { bn: '{{name}} · সব ডিজাইন', en: '{{name}} · every design' },
  historyNone: { bn: 'এখনো কোনো মুভমেন্ট নেই।', en: 'No movements yet.' },
  mvSold: { bn: 'বিক্রি · অর্ডার #{{n}}', en: 'Sold · order #{{n}}' },
  mvSoldCombo: {
    bn: '"{{combo}}"-এ বিক্রি · অর্ডার #{{n}}',
    en: 'Sold in "{{combo}}" · order #{{n}}',
  },
  mvBack: { bn: 'ফেরত · অর্ডার #{{n}}', en: 'Returned · order #{{n}}' },
  mv_sale: { bn: 'বিক্রি', en: 'Sold' },
  mv_return_received: { bn: 'ফেরত', en: 'Returned' },
  mv_initial: { bn: 'ওপেনিং স্টক', en: 'Opening stock' },
  mv_purchase_receipt: { bn: 'স্টক যোগ', en: 'Stock added' },
  mv_recount: { bn: 'আবার গুনেছি', en: 'Counted again' },
  mv_damaged: { bn: 'লস: নষ্ট', en: 'Loss: damaged' },
  mv_lost: { bn: 'লস: হারিয়েছে', en: 'Loss: lost' },
  mv_expired: { bn: 'লস: এক্সপায়ার্ড', en: 'Loss: expired' },
  mv_manual_adjustment: { bn: 'হাতে বদলানো', en: 'Changed by hand' },
  today: { bn: 'আজ', en: 'today' },
  yesterday: { bn: 'গতকাল', en: 'yesterday' },

  // D-38: storage full
  storageFull: { bn: 'স্টোরেজ ফুল', en: 'Storage full' },
  storageLine: {
    bn: 'স্টোরেজ ফুল: {{limit}}-এর {{used}}। আপলোড হয়নি। পুরোনো ছবি ডিলিট করুন, বা স্টোরেজ বাড়ান।',
    en: 'Storage is full: {{used}} of {{limit}}. The upload was refused. Delete old photos, or get more storage.',
  },
  storageOwner: {
    bn: 'স্টোরেজ ফুল: {{limit}}-এর {{used}}। আপলোড হয়নি। পুরোনো ছবি ডিলিট করুন, বা স্টোরেজ বাড়াতে শপের মালিককে বলুন।',
    en: 'Storage is full: {{used}} of {{limit}}. The upload was refused. Delete old photos, or ask the shop owner for more storage.',
  },
  seeAddons: { bn: 'অ্যাড-অন দেখুন', en: 'See add-ons' },
  seePhotos: { bn: 'ছবি দেখুন', en: 'See photos' },
  upNotSupported: { bn: 'ছবি বা ভিডিও নয়', en: 'Not a photo or video' },
  upNotSent: { bn: 'পাঠানো যায়নি', en: 'Could not be sent' },
  upTooBig: { bn: 'ফাইলটা অনেক বড়', en: 'The file is too large' },
  upUnreadable: { bn: 'পড়া যায়নি', en: 'Could not be read' },
  upFailed: { bn: 'তৈরি করা যায়নি', en: 'Could not be prepared' },
  upPreparing: { bn: 'তৈরি হচ্ছে', en: 'Preparing' },
  upSending: { bn: 'আপলোড {{percent}}%', en: 'Uploading {{percent}}%' },

  // SH-15…SH-17: photos shared to "নতুন প্রোডাক্ট"
  sharedPhotos: { bn: 'গ্যালারি থেকে {{n}}টি ছবি এসেছে', en: '{{n}} photos came from the gallery' },
  sharedPhotosVideo: {
    bn: '{{n}}টি ছবি আর {{v}}টি ভিডিও এসেছে',
    en: '{{n}} photos and {{v}} video came',
  },
  sharedCapped: {
    bn: 'একটা প্রোডাক্টে {{max}}টি পর্যন্ত ছবি; প্রথম {{max}}টি নেওয়া হলো। ভিডিওটা ভিডিওর ঘরে।',
    en: 'A product takes up to {{max}} photos; the first {{max}} were kept. The video is in the video slot.',
  },
  sharedCappedNoVideo: {
    bn: 'একটা প্রোডাক্টে {{max}}টি পর্যন্ত ছবি; প্রথম {{max}}টি নেওয়া হলো।',
    en: 'A product takes up to {{max}} photos; the first {{max}} were kept.',
  },
  sharedVideo: { bn: 'ভিডিওটা ভিডিওর ঘরে।', en: 'The video is in the video slot.' },
  waitsOrder: {
    bn: 'সাইন ইন করলেই শেয়ার করা মেসেজটা নতুন অর্ডারে পাবেন।',
    en: 'Sign in and the shared message is waiting on New order.',
  },
  waitsProduct: {
    bn: 'সাইন ইন করলেই শেয়ার করা ছবিগুলো নতুন প্রোডাক্টে পাবেন।',
    en: 'Sign in and the shared photos are waiting on New product.',
  },
  noPermission: { bn: 'প্রোডাক্ট যোগ করার অনুমতি নেই', en: "You can't add products" },
  noPermissionBody: {
    bn: 'প্রোডাক্ট যোগ করতে প্রোডাক্ট সামলানোর অনুমতি লাগবে। মালিককে বলুন।',
    en: 'Adding products needs the permission to manage products. Ask the owner.',
  },
} as const;

export type CatalogueWordKey = keyof typeof WORDS;

/** One of C's lines in the app's language, its {{names}} filled in. */
export function cw(key: CatalogueWordKey, values: Record<string, string | number> = {}): string {
  const text: string = WORDS[key][currentLanguage()];
  return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const value = values[name];
    return value === undefined ? '' : String(value);
  });
}

/** A key built from a server value (a movement's reason), when it names a known line. */
export function cwOf(prefix: string, value: string): string {
  const key = `${prefix}${value}`;
  return key in WORDS ? cw(key as CatalogueWordKey) : value;
}
