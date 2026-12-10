import { currentLanguage } from '../i18n';

/**
 * Purchasing's and the stock figures' words (PR D: E-17…E-22), Bangla first: the dashboard's own
 * (apps/dashboard/src/i18n/locales/shop po*, rcv*, sup*, sv*, exp*, wo*), and the approved sketch's where it draws the
 * app's own. Digits stay Latin.
 */
const WORDS = {
  purchases: { bn: 'কেনাকাটা', en: 'Purchases' },
  open: { bn: 'খোলা', en: 'Open' },
  drafts: { bn: 'ড্রাফট', en: 'Drafts' },
  all: { bn: 'সব', en: 'All' },
  suppliers: { bn: 'সাপ্লায়ার', en: 'Suppliers' },
  newPurchase: { bn: 'সাপ্লায়ারকে অর্ডার', en: 'Order from supplier' },
  draft: { bn: 'ড্রাফট', en: 'Draft' },
  ordered: { bn: 'অর্ডার দেওয়া', en: 'Ordered' },
  partial: { bn: 'আংশিক এসেছে', en: 'Partly received' },
  received: { bn: 'মাল এসেছে', en: 'Received' },
  closedShort: { bn: 'কম মালে বন্ধ', en: 'Closed short' },
  cancelled: { bn: 'ক্যানসেলড', en: 'Cancelled' },
  itemsN: { bn: '{{count}}টি আইটেম', en: '{{count}} items' },
  expectedOn: { bn: 'কবে আসবে {{date}}', en: 'Expected on {{date}}' },
  outstandingN: { bn: 'বাকি {{units}}', en: '{{units}} outstanding' },
  noSupplier: { bn: 'সাপ্লায়ার নেই', en: 'No supplier' },
  empty: {
    bn: 'এখনো কোনো কেনাকাটা নেই। সাপ্লায়ারকে অর্ডার দিন; স্টক যোগ করলেও এখানে লেখা থাকবে।',
    en: 'No purchases yet. Order from a supplier; stock you add is written here too.',
  },
  noDrafts: { bn: 'কোনো ড্রাফট নেই।', en: 'No drafts.' },
  noneOpen: { bn: 'এখন কিছু অর্ডারে নেই।', en: 'Nothing is on order now.' },
  didntLoad: { bn: 'কেনাকাটা লোড হয়নি', en: "Purchases didn't load" },
  more: { bn: 'আরও দেখুন', en: 'Show more' },
  // E-18: a purchase order.
  supplier: { bn: 'সাপ্লায়ার', en: 'Supplier' },
  supplierPick: { bn: 'নাম লিখুন', en: 'Type a name' },
  supplierHelp: {
    bn: 'নাম লিখুন: আগের সাপ্লায়ার থাকলে দেখাবে, না থাকলে নতুন তৈরি হবে।',
    en: 'Type a name: an existing one is found, a new one is made.',
  },
  newAs: { bn: '"{{name}}" নতুন সাপ্লায়ার হিসেবে', en: '"{{name}}" as a new supplier' },
  unitCostIs: { bn: 'প্রতি ইউনিটের দাম {{amount}}', en: 'Unit cost {{amount}}' },
  unitCost: { bn: 'প্রতি ইউনিটের দাম', en: 'Unit cost' },
  costFor: { bn: '{{name}}: প্রতি ইউনিটের দাম', en: 'Unit cost of {{name}}' },
  noCost: { bn: 'দাম জানা নেই', en: 'Cost unknown' },
  addItem: { bn: 'আইটেম যোগ', en: 'Add item' },
  whichProduct: { bn: 'কোন প্রোডাক্ট অর্ডার করবেন?', en: 'Which product are you ordering?' },
  whichVariants: { bn: 'কোন ভ্যারিয়েন্টগুলো?', en: 'Which variants?' },
  addN: { bn: '{{count}}টি আইটেম যোগ করুন', en: 'Add {{count}} items' },
  expected: { bn: 'কবে আসবে (অপশনাল)', en: 'Expected on (optional)' },
  notes: { bn: 'নোট', en: 'Notes' },
  notesPh: { bn: 'শুধু আপনি দেখবেন', en: 'Only you see this' },
  saveDraft: { bn: 'ড্রাফট সেভ', en: 'Save draft' },
  saveChanges: { bn: 'বদল সেভ করুন', en: 'Save changes' },
  place: { bn: 'অর্ডার দিন · {{amount}}', en: 'Place order · {{amount}}' },
  placeNoTotal: { bn: 'অর্ডার দিন', en: 'Place order' },
  placeHelp: {
    bn: 'অর্ডার দিলে একটা নম্বর পাবে আর "আসছে"-তে দেখাবে; মাল আসার আগ পর্যন্ত আইটেম বদলানো যায়।',
    en: 'Placing gives it a number and counts it as coming; items can change until something arrives.',
  },
  deleteDraft: { bn: 'ড্রাফট ডিলিট করুন', en: 'Delete draft' },
  cancelPurchase: { bn: 'অর্ডার ক্যানসেল', en: 'Cancel purchase' },
  closeShort: { bn: 'কম মালে বন্ধ করুন', en: 'Close short' },
  closeShortBtn: { bn: 'কম মালে বন্ধ', en: 'Close short' },
  closeReason: { bn: 'কারণ', en: 'Reason' },
  arrived: { bn: 'মাল এসেছে', en: 'It arrived' },
  outstanding: { bn: 'বাকি', en: 'Outstanding' },
  inOrder: { bn: 'অর্ডারে {{n}} · এসেছে', en: '{{n}} ordered · arrived' },
  stillLeft: {
    bn: '{{n}}টি বাকি থাকবে। পরে এলে আবার "মাল এসেছে", না এলে "কম মালে বন্ধ করুন"।',
    en: '{{n}} will stay outstanding. If it comes later, "It arrived" again; if not, "Close short".',
  },
  takeN: { bn: '{{n}}টি স্টকে নিন', en: 'Take {{n}} into stock' },
  // The polish (the web's receive sheet: rcvRejected, rcvReason, rcvReasonPh, rcvBtn): units sent back, and why.
  rejectAdd: { bn: 'ফেরত দিলে লিখুন', en: 'Sent some back?' },
  rejected: { bn: 'ফেরত', en: 'Rejected' },
  rejectedStays: { bn: 'বাকি হিসেবে থাকবে', en: 'Stays outstanding' },
  rejectReason: { bn: 'ফেরতের কারণ', en: 'Reject reason' },
  rejectReasonPh: { bn: 'যেমন: সেলাই ছেঁড়া', en: 'e.g. torn seams' },
  recordDelivery: { bn: 'ডেলিভারি লিখুন', en: 'Record the delivery' },
  batchCode: { bn: 'ব্যাচ কোড', en: 'Batch code' },
  expiry: { bn: 'মেয়াদ', en: 'Expiry' },
  imeis: { bn: 'IMEI, প্রতি লাইনে একটা', en: 'IMEIs, one a line' },
  imeiLater: {
    bn: 'বাকিগুলো পরে স্টক পেজ থেকে যোগ করা যাবে।',
    en: 'The rest can be added later from the Stock page.',
  },
  today: { bn: 'আজ', en: 'Today' },
  productGone: { bn: 'ডিলিট করা প্রোডাক্ট', en: 'A deleted product' },
  didntSave: { bn: 'সেভ হয়নি', en: "Didn't save" },
  // E-20: suppliers.
  supNone: {
    bn: 'এখনো কোনো সাপ্লায়ার নেই। অর্ডারে নাম লিখলে বা এখানে যোগ করলে থাকবে।',
    en: 'No suppliers yet. Type a name on a purchase, or add one here.',
  },
  supAdd: { bn: 'সাপ্লায়ার যোগ', en: 'Add supplier' },
  supNew: { bn: 'নতুন সাপ্লায়ার', en: 'New supplier' },
  supName: { bn: 'নাম', en: 'Name' },
  supPhone: { bn: 'ফোন', en: 'Phone' },
  supNoPhone: { bn: 'ফোন নেই', en: 'no phone' },
  supLast: { bn: 'শেষ অর্ডার {{date}}', en: 'last purchase {{date}}' },
  supAdded: { bn: 'সাপ্লায়ার যোগ হয়েছে', en: 'Supplier added' },
  call: { bn: 'কল', en: 'Call' },
  // E-21: stock value and losses.
  valueTitle: { bn: 'স্টকের দাম ও লোকসান', en: 'Stock value and losses' },
  svTotal: { bn: 'হাতে থাকা মালের দাম', en: 'Stock on hand' },
  svAtAvg: { bn: 'গড় খরচে', en: 'at average cost' },
  units: { bn: 'ইউনিট', en: 'Units' },
  svLosses: { bn: 'এ মাসের লোকসান', en: 'Losses this month' },
  lossesNone: { bn: 'এই মাসে কিছু নেই', en: 'None this month' },
  unknownCost: {
    bn: 'কস্ট না দেওয়া প্রোডাক্ট দামে ধরা হয়নি।',
    en: 'Products without a cost are left out of the value.',
  },
  svByCat: { bn: 'ক্যাটাগরি অনুযায়ী', en: 'By category' },
  uncategorized: { bn: 'ক্যাটাগরি ছাড়া', en: 'Uncategorized' },
  svGate: { bn: 'শুধু যারা খরচ দেখতে পারেন, তাদের জন্য।', en: 'Only for those who may see costs.' },
  valueDidntLoad: { bn: 'স্টকের দাম লোড হয়নি', en: "The stock's value didn't load" },
  loss_damaged: { bn: 'নষ্ট', en: 'Damaged' },
  loss_lost: { bn: 'হারানো', en: 'Lost' },
  loss_recount: { bn: 'গণনায় কম', en: 'Missing at a count' },
  loss_expired: { bn: 'এক্সপায়ার্ড', en: 'Expired' },
  loss_manual_adjustment: { bn: 'হাতে কমানো', en: 'Changed by hand' },
  // E-22: expiring batches.
  expiring: { bn: 'এক্সপায়ার হচ্ছে', en: 'Expiring' },
  expLead: {
    bn: '30 দিনের মধ্যে · মেয়াদ শেষ হলে ওই ব্যাচ বিক্রির হিসাব থেকে বাদ যায়।',
    en: 'Within 30 days · an expired batch leaves the sellable count.',
  },
  batchN: { bn: 'ব্যাচ {{code}} · {{units}}', en: 'Batch {{code}} · {{units}}' },
  batchExpired: { bn: 'এক্সপায়ার্ড', en: 'Expired' },
  daysLeft: { bn: '{{n}} দিন বাকি', en: '{{n}} days left' },
  expiringNone: {
    bn: '30 দিনের মধ্যে কোনো ব্যাচের মেয়াদ শেষ হচ্ছে না।',
    en: 'No batch expires within 30 days.',
  },
  writeOffExpired: {
    bn: 'মেয়াদ শেষগুলো লস হিসেবে বাদ দিন',
    en: 'Write off the expired as a loss',
  },
  woTitle: { bn: 'ব্যাচ রাইট-অফ', en: 'Write off a batch' },
  woBtn: { bn: '{{n}}টা রাইট-অফ', en: 'Write off {{n}}' },
  woLoss: { bn: 'গড় খরচে লোকসান {{amount}}', en: 'A loss of {{amount}} at average cost' },
  woDone: { bn: 'রাইট-অফ হয়েছে', en: 'Written off' },
  expiringDidntLoad: { bn: 'ব্যাচ লোড হয়নি', en: "Batches didn't load" },
  back: { bn: 'পেছনে', en: 'Back' },
} as const;

export type PurchasingWordKey = keyof typeof WORDS;

/** One of purchasing's lines in the app's language, its {{names}} filled in. */
export function uw(key: PurchasingWordKey, values: Record<string, string | number> = {}): string {
  const text: string = WORDS[key][currentLanguage()];
  return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const value = values[name];
    return value === undefined ? '' : String(value);
  });
}

/** A key built from a server value (a loss's reason), when it names a known line. */
export function uwOf(prefix: string, value: string): string {
  const key = `${prefix}${value}`;
  return key in WORDS ? uw(key as PurchasingWordKey) : value;
}
