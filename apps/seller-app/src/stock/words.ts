import { currentLanguage } from '../i18n';

/**
 * The stock's words (C2: D-19…D-25, G-39), Bangla first. They are the dashboard's own (apps/dashboard/src/i18n/locales/
 * shop and shell) where the web has the line, and the approved sketch's (docs/brand/lytro-seller-app-v2.html, D-19…D-25
 * and G-39) where it draws the app's own. Digits stay Latin.
 */
const WORDS = {
  // D-19: the stock list
  lead: {
    bn: 'শুধু যেসব প্রোডাক্টে স্টক গোনা হয়।',
    en: 'Only the products whose stock is counted.',
  },
  totalUnits: { bn: 'মোট {{n}}', en: '{{n}} in all' },
  totalValue: { bn: 'দাম {{amount}}', en: 'worth {{amount}}' },
  variantsN: { bn: '{{n}}টি ভ্যারিয়েন্ট', en: '{{n}} variants' },
  sharedStock: { bn: 'শেয়ার করা স্টক', en: 'Shared stock' },
  checkStock: { bn: 'স্টক গুনুন', en: 'Count stock' },
  expiring: { bn: 'এক্সপায়ার হচ্ছে', en: 'Expiring' },
  valueLoss: { bn: 'দাম ও লোকসান', en: 'Value and losses' },
  addStock: { bn: 'স্টক যোগ', en: 'Add stock' },
  searchPh: { bn: 'প্রোডাক্টের নাম', en: 'Product name' },
  segAll: { bn: 'সব', en: 'All' },
  segLow: { bn: 'স্টক কম', en: 'Low stock' },
  segOut: { bn: 'স্টক শেষ', en: 'Out of stock' },
  filterTitle: { bn: 'ফিল্টার', en: 'Filter' },
  noneTracked: {
    bn: 'এখনো কোনো প্রোডাক্টে স্টক গোনা হয় না। স্টক যোগ করলে সেই প্রোডাক্টের গোনা শুরু হবে।',
    en: 'No product counts its stock yet. Add stock to one and its count starts.',
  },
  noneLow: { bn: 'কোনো প্রোডাক্টের স্টক কম নেই।', en: 'No product is low on stock.' },
  noneOut: { bn: 'কোনো প্রোডাক্টের স্টক শেষ হয়নি।', en: 'No product is out of stock.' },
  noMatch: { bn: 'এমন কোনো প্রোডাক্ট নেই।', en: 'No products match.' },
  shortBanner: {
    bn: '{{n}}টি প্রোডাক্টের স্টক অর্ডারের চেয়ে কম',
    en: '{{n}} products have less stock than their orders hold',
  },
  shortRow: {
    bn: 'অর্ডারে রাখা {{held}} · হাতে {{onHand}} · {{short}}টি কম',
    en: '{{held}} held for orders · {{onHand}} on hand · {{short}} short',
  },
  onHandCanSell: {
    bn: 'হাতে {{onHand}} · বিক্রি করা যাবে {{canSell}}',
    en: '{{onHand}} on hand · {{canSell}} can sell',
  },
  waitingN: { bn: 'শিপের অপেক্ষায় {{n}}', en: '{{n}} waiting to ship' },
  avgCostOf: { bn: 'গড় খরচ {{amount}}', en: 'Average cost {{amount}}' },
  history: { bn: 'স্টক হিস্ট্রি', en: 'Stock history' },
  seeProduct: { bn: 'প্রোডাক্ট দেখুন', en: 'Open the product' },
  serialsHeld: {
    bn: 'IMEI / সিরিয়াল: {{held}}টি আছে, {{missing}}টি বাকি',
    en: 'Serials: {{held}} held, {{missing}} missing',
  },
  addMissing: { bn: 'বাকিগুলো দিন', en: 'Add the rest' },

  // D-20…D-22: add stock
  addStockFor: { bn: 'স্টক যোগ: {{name}}', en: 'Add stock: {{name}}' },
  startsCounting: {
    bn: 'এই প্রোডাক্টে স্টক গোনা হয় না। স্টক দিলে আজ থেকে গোনা শুরু হবে, স্টক শেষে অর্ডার বন্ধ হবে না, “কম” দেখাবে।',
    en: "This product doesn't count its stock. Give it stock and its count starts today; orders don't stop when it runs out, it shows “short”.",
  },
  unitCost: { bn: 'প্রতি ইউনিটের দাম (অপশনাল)', en: 'Cost per unit (optional)' },
  costHint: {
    bn: 'কাস্টমার এটা দেখে না। গড় খরচ নিজে থেকে হিসাব হয়।',
    en: "Customers don't see this. The average cost works itself out.",
  },
  addN: { bn: '{{n}}টি যোগ করুন', en: 'Add {{n}}' },
  costBad: { bn: 'টাকার অঙ্ক দিন, যেমন 720', en: 'Enter an amount, e.g. 720' },
  remove: { bn: 'সরান', en: 'Remove' },
  untracked: { bn: 'স্টক গোনা হয় না', en: 'Stock not counted' },
  batchHint: {
    bn: 'মাল এলে ব্যাচ কোড ও মেয়াদ (দুটোই অপশনাল)',
    en: 'The batch code and expiry as the stock arrives (both optional)',
  },
  arrived: { bn: 'কতগুলো এসেছে', en: 'How many arrived' },
  batchCode: { bn: 'ব্যাচ কোড (অপশনাল)', en: 'Batch code (optional)' },
  expiry: { bn: 'মেয়াদ', en: 'Expiry' },
  noExpiry: { bn: 'মেয়াদ নেই', en: 'No expiry' },
  expiryPast: {
    bn: 'এই তারিখ পার হয়ে গেছে; আজ বা পরের কোনো তারিখ দিন।',
    en: 'That day has passed; pick today or a later day.',
  },
  batchNote: {
    bn: 'বিক্রি সবসময় আগে মেয়াদ শেষ হওয়া ব্যাচ থেকে যায়।',
    en: 'Sales always take from the batch that expires first.',
  },
  expiryTitle: { bn: 'মেয়াদ কবে শেষ', en: 'When it expires' },
  expiryClear: { bn: 'মেয়াদ নেই', en: 'No expiry' },
  expiryPick: { bn: 'ঠিক আছে', en: 'OK' },
  serialsTo: {
    bn: 'স্টক {{from}} → {{to}} হবে, IMEI-গুলো সাথে যোগ হবে',
    en: 'Stock goes {{from}} → {{to}}, the IMEIs with it',
  },
  serialsHelp: {
    bn: 'একটা একটা করে লিখুন, বা প্রতি লাইনে একটা করে পেস্ট করুন।',
    en: 'Type them one at a time, or paste one a line.',
  },
  serialPh: { bn: 'IMEI বা সিরিয়াল', en: 'IMEI or serial' },
  scan: { bn: 'স্ক্যান', en: 'Scan' },
  scanHint: {
    bn: 'বারকোড ক্যামেরার সামনে ধরুন · প্রতি ইউনিটে এক স্ক্যান',
    en: 'Hold the barcode up to the camera · one scan a unit',
  },
  scanDone: { bn: 'হয়ে গেছে', en: 'Done' },
  scanBlocked: {
    bn: 'ক্যামেরার অনুমতি নেই। IMEI টাইপ বা পেস্ট করুন।',
    en: 'No camera permission. Type or paste the IMEIs.',
  },
  serialTwice: { bn: '{{serial}} আগেই লেখা হয়েছে', en: '{{serial}} is already there' },
  serialImei: { bn: 'IMEI 15 অঙ্কের: {{serial}}', en: 'An IMEI has 15 digits: {{serial}}' },
  stockAdded: { bn: 'স্টক যোগ হয়েছে', en: 'Stock added' },
  pickTitle: { bn: 'কোন প্রোডাক্টের মাল এসেছে?', en: 'Which product arrived?' },
  pickNote: {
    bn: 'স্টক গোনা হয় না এমন প্রোডাক্টে স্টক দিলে তার স্টক গোনা শুরু হবে।',
    en: "Stock given to a product that doesn't count it starts its count.",
  },
  serialsTitle: { bn: 'IMEI / সিরিয়াল', en: 'IMEI / serials' },
  serialsSaved: { bn: 'IMEI সেভ হয়েছে', en: 'Serials saved' },

  // D-24: average cost
  costTitle: { bn: 'গড় খরচ', en: 'Average cost' },
  costSub: {
    bn: 'কাস্টমার এটা দেখে না। মাল এলে নিজে থেকে আপডেট হয়।',
    en: "Customers don't see this. It updates itself as stock arrives.",
  },
  perUnit: { bn: 'প্রতি ইউনিট', en: 'Per unit' },
  priceProfit: {
    bn: 'দাম {{price}} · লাভ প্রতি পিস {{profit}}',
    en: 'Price {{price}} · profit a piece {{profit}}',
  },
  save: { bn: 'সেভ করুন', en: 'Save' },
  costSaved: { bn: 'গড় খরচ সেভ হয়েছে', en: 'Average cost saved' },

  // D-25: write off
  writeOffTitle: { bn: 'লস হিসেবে বাদ দিন', en: 'Write off as a loss' },
  onHandN: { bn: 'হাতে {{n}}', en: '{{n}} on hand' },
  wDamaged: { bn: 'নষ্ট', en: 'Damaged' },
  wLost: { bn: 'হারানো', en: 'Lost' },
  wExpired: { bn: 'মেয়াদ শেষ', en: 'Expired' },
  wOther: { bn: 'অন্য কারণ', en: 'Other reason' },
  howMany: { bn: 'কতগুলো', en: 'How many' },
  note: { bn: 'নোট', en: 'Note' },
  notePh: { bn: 'যেমন: বৃষ্টিতে ভিজে গেছে', en: 'E.g. soaked in the rain' },
  noteNeeded: { bn: 'অন্য কারণ হলে নোটে লিখুন।', en: 'For another reason, write it in the note.' },
  writeOffN: { bn: '{{n}}টি বাদ দিন', en: 'Write off {{n}}' },
  writeOffLoss: { bn: '{{n}}টি বাদ দিন · {{amount}} লস', en: 'Write off {{n}} · {{amount}} loss' },
  fromBatch: { bn: 'কোন ব্যাচ থেকে কমবে', en: 'Which batch it leaves' },
  fromBatchHint: {
    bn: 'না বাছলে যে ব্যাচের মেয়াদ আগে শেষ, সেটা থেকে কমবে।',
    en: 'Left unpicked, it leaves the batch that expires first.',
  },
  leavingPick: {
    bn: 'যে IMEI-গুলো বাদ যাচ্ছে · {{n}}টি সিলেক্ট করুন',
    en: 'The IMEIs leaving · pick {{n}}',
  },
  leavingSome: {
    bn: '{{missing}}টি ইউনিটের IMEI নেই, সেগুলো না বলেই বাদ যেতে পারে; বাকিগুলো সিলেক্ট করুন।',
    en: '{{missing}} units have no IMEI and can leave unnamed; pick the rest.',
  },
  writtenOff: { bn: 'লস হিসেবে বাদ দেওয়া হয়েছে', en: 'Written off' },
  whichVariant: { bn: 'কোনটা', en: 'Which one' },

  // D-23: count stock
  countTitle: { bn: 'স্টক গুনুন', en: 'Count stock' },
  countLead: {
    bn: 'কী গুনবেন বেছে নিন: কয়েকটি প্রোডাক্ট, বা সব।',
    en: 'Pick what to count: a few products, or all of them.',
  },
  pickToCount: { bn: 'প্রোডাক্ট বা ক্যাটাগরি সিলেক্ট করুন', en: 'Pick products or a category' },
  expected: { bn: 'হিসাবে {{n}}', en: '{{n}} on record' },
  countNote: { bn: 'যেমন: মাস শেষের গণনা', en: 'E.g. month-end count' },
  countHint: {
    bn: 'পার্থক্য হিস্ট্রিতে "আবার গুনেছি" হিসেবে লেখা থাকবে।',
    en: 'Differences go in the history as "counted again".',
  },
  saveCount: { bn: 'গণনা সেভ করুন', en: 'Save the count' },
  countSaved: { bn: 'গণনা সেভ হয়েছে', en: 'Count saved' },
  pickCountTitle: { bn: 'কী গুনবেন', en: 'What to count' },
  pickProducts: { bn: 'প্রোডাক্ট', en: 'Products' },
  pickCategory: { bn: 'ক্যাটাগরি', en: 'Category' },
  pickAll: { bn: 'পুরো শপ', en: 'The whole shop' },
  pickAllSub: {
    bn: 'যেসব প্রোডাক্টে স্টক গোনা হয়, সব',
    en: 'Every product that counts its stock',
  },
  pickCountBtn: { bn: '{{n}}টি প্রোডাক্ট গুনুন', en: 'Count {{n}} products' },
  pickHint: {
    bn: 'ব্যাচ রাখা প্রোডাক্ট ব্যাচ ধরে গোনা হয়; প্রতিটি ব্যাচ আলাদা লাইন।',
    en: 'Products kept in batches are counted batch by batch, each batch a line.',
  },
  matched: { bn: 'মিলেছে', en: 'Matches' },
  nameMissing: {
    bn: 'যেটা পাওয়া যায়নি, তার IMEI সিলেক্ট করুন',
    en: 'Pick the IMEI of what was not found',
  },
  missingNamed: { bn: 'পাওয়া যায়নি: {{serials}}', en: 'Not found: {{serials}}' },
  missingTitle: { bn: 'যে IMEI পাওয়া যায়নি', en: 'The IMEIs not found' },
  done: { bn: 'ঠিক আছে', en: 'Done' },
  discardCount: { bn: 'গোনা বাদ দিন', en: 'Drop this count' },
  discardTitle: { bn: 'এই গোনা বাদ দেবেন?', en: 'Drop this count?' },
  discardBody: {
    bn: 'যা গুনেছেন তা মুছে যাবে; স্টকে কিছু বদলাবে না।',
    en: "What you counted goes; the stock doesn't change.",
  },
  discard: { bn: 'বাদ দিন', en: 'Drop' },
  keep: { bn: 'রাখুন', en: 'Keep' },
  invalidCount: { bn: 'পুরো সংখ্যা দিন', en: 'Enter a whole number' },
  someProducts: { bn: '{{n}}টি প্রোডাক্ট', en: '{{n}} products' },

  // G-39: the counts
  countsTitle: { bn: 'স্টক গোনা', en: 'Stock counts' },
  running: { bn: 'চলছে', en: 'Running' },
  ended: { bn: 'শেষ', en: 'Done' },
  countedOf: { bn: '{{all}}টার মধ্যে {{n}}টা গোনা', en: '{{n}} of {{all}} counted' },
  countNo: { bn: 'গণনা #{{n}}', en: 'Count #{{n}}' },
  checkBy: { bn: 'গুনেছেন {{name}}', en: 'Counted by {{name}}' },
  linesN: { bn: '{{n}}টি লাইন', en: '{{n}} lines' },
  changedN: { bn: '{{n}}টি বদলেছে', en: '{{n}} changed' },
  newCount: { bn: 'নতুন গোনা শুরু', en: 'Start a new count' },
  goOnCount: { bn: 'গোনা চালিয়ে যান', en: 'Carry on counting' },
  checksNone: {
    bn: 'এখনো কোনো স্টক চেক হয়নি। গুনে দেখলে এখানে থাকবে।',
    en: 'No stock count yet. Counts you make stay here.',
  },
  showMore: { bn: 'আরও দেখুন', en: 'Show more' },
  inSystem: { bn: 'সিস্টেমে {{n}}', en: '{{n}} on record' },
  countedN: { bn: 'গুনে পেলাম {{n}}', en: '{{n}} counted' },
  moreMatched: { bn: '+{{n}} আরও লাইন, সব মিলেছে', en: '+{{n}} more lines, all matched' },
  lostAmount: { bn: 'হারানো {{amount}}', en: 'Lost {{amount}}' },
  gainedAmount: { bn: 'পাওয়া {{amount}}', en: 'Found {{amount}}' },
  productGone: { bn: 'ডিলিট করা প্রোডাক্ট', en: 'Deleted product' },
  loadFailed: { bn: 'স্টক লোড হয়নি', en: "The stock didn't load" },
  countFailed: { bn: 'গণনা লোড হয়নি', en: "The count didn't load" },
} as const;

export type StockWordKey = keyof typeof WORDS;

/** One of the stock's lines in the app's language, its {{names}} filled in. */
export function sw(key: StockWordKey, values: Record<string, string | number> = {}): string {
  const text: string = WORDS[key][currentLanguage()];
  return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const value = values[name];
    return value === undefined ? '' : String(value);
  });
}

/** UOM-01: a unit's short word, as the web's `su_*` (পিস, কেজি…). */
const UNITS: Record<string, { bn: string; en: string }> = {
  piece: { bn: 'পিস', en: 'pcs' },
  kg: { bn: 'কেজি', en: 'kg' },
  g: { bn: 'গ্রাম', en: 'g' },
  liter: { bn: 'লিটার', en: 'L' },
  ml: { bn: 'মি.লি.', en: 'ml' },
  dozen: { bn: 'ডজন', en: 'dozen' },
  pack: { bn: 'প্যাক', en: 'packs' },
  box: { bn: 'বক্স', en: 'boxes' },
};

export function unitWord(unit: string): string {
  return UNITS[unit]?.[currentLanguage()] ?? unit;
}

/**
 * The owner's fixes (2026-12-11, item 18): a count with its unit's word -- "10 পিস", "2.5 কেজি" -- as the web's
 * `useCountedText` writes it (a word, not a plural: Bangla's "one" covers 0 too). A product's unit is never empty (the
 * column's default is পিস); a server older than this list's unit sends none, and the count stands alone.
 */
export function withUnit(n: number | string, unit: string | null | undefined): string {
  return unit ? `${String(n)} ${unitWord(unit)}` : String(n);
}
