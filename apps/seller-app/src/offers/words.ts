import { currentLanguage } from '../i18n';

/**
 * The offers' words (C2: D-26, D-27), Bangla first. They are the dashboard's own (apps/dashboard/src/i18n/locales/shop,
 * `of.*`) where the web has the line, and the approved sketch's (docs/brand/lytro-seller-app-v2.html, D-26, D-27) where
 * it draws the app's own. Digits stay Latin.
 */
const WORDS = {
  // D-26: the list
  running: { bn: 'চলছে', en: 'Running' },
  waiting: { bn: 'শুরু হয়নি', en: 'Not started' },
  ended: { bn: 'শেষ', en: 'Ended' },
  all: { bn: 'সব', en: 'All' },
  percentOff: { bn: '{{n}}% ছাড়', en: '{{n}}% off' },
  takaOff: { bn: '{{amount}} ছাড়', en: '{{amount}} off' },
  productsN: { bn: '{{n}}টি প্রোডাক্ট', en: '{{n}} products' },
  productsOne: { bn: '{{n}}টি প্রোডাক্ট', en: '{{n}} product' },
  since: { bn: '{{date}} থেকে', en: 'since {{date}}' },
  endedOn: { bn: '{{date}} শেষ', en: 'ended {{date}}' },
  empty: {
    bn: 'এখনো কোনো অফার নেই। একটা অফারে প্রোডাক্ট বা তার কয়েকটা ডিজাইন সিলেক্ট করুন, কত ছাড় দেবেন লিখুন, শুরু করুন। দাম সাথে সাথে বদলায়, আগের দাম কেটে দেখায়।',
    en: 'No offers yet. Pick products, or some of their designs, say how much off, and start. Prices change at once, the old price shown struck through.',
  },
  addOffer: { bn: 'অফার যোগ', en: 'Add offer' },
  search: { bn: 'অফার সার্চ', en: 'Search offers' },
  searchPh: { bn: 'অফারের নাম', en: "Offer's name" },
  noMatch: { bn: 'এমন কোনো অফার নেই।', en: 'No offers match.' },
  filterTitle: { bn: 'ফিল্টার', en: 'Filter' },
  filterShow: { bn: 'অফার দেখুন', en: 'Show offers' },
  loadFailed: { bn: 'অফার লোড হয়নি', en: "The offers didn't load" },

  // D-27: a new offer, or one to change
  newOffer: { bn: 'নতুন অফার', en: 'New offer' },
  name: { bn: 'অফারের নাম', en: "Offer's name" },
  nameHelp: {
    bn: 'ক্রেতারা অফারের পেজে এই নাম দেখবেন।',
    en: "Shoppers see this name on the offer's page.",
  },
  percentChip: { bn: '% ছাড়', en: '% off' },
  takaChip: { bn: '৳ ছাড়', en: '৳ off' },
  percentField: { bn: 'কত শতাংশ ছাড়', en: 'Percent off' },
  takaField: { bn: 'প্রতিটি প্রোডাক্টে কত টাকা ছাড়', en: 'Taka off each product' },
  cutHelp: {
    bn: 'প্রতিটি সাইজ আর ডিজাইনের আজকের দাম থেকে কাটা হয়, পূর্ণ টাকায় নিচের দিকে (৳1,011.50 হয় ৳1,011)।',
    en: "Cut from each size's and design's price today, rounded down to whole taka (৳1,011.50 becomes ৳1,011).",
  },
  percentRange: { bn: '1 থেকে 90 শতাংশ', en: '1 to 90 percent' },
  whichProducts: { bn: 'কোন প্রোডাক্টে', en: 'Which products' },
  noneYet: {
    bn: 'এখনো কোনো প্রোডাক্ট নেই। কোন প্রোডাক্ট বা ডিজাইনে অফার, বেছে নিন।',
    en: 'No products yet. Pick the products, or some of their designs, this offer is for.',
  },
  designsOf: { bn: '{{n}}টি ডিজাইন', en: '{{n}} designs' },
  tooBigBanner: {
    bn: '{{names}}-এর দাম এর চেয়ে কম, তাই এত ছাড় হয় না। ওদের সরান বা ছাড় কমান।',
    en: '{{names}} cost less than that, so they cannot take that much off. Take them out or lower the amount.',
  },
  heldBanner: {
    bn: '{{names}} অন্য অফারে আছে। ওদের সরান।',
    en: '{{names}} are in another offer. Take them out.',
  },
  liveNote: {
    bn: 'যোগ করলে বা সরালে দোকানে সাথে সাথে দাম বদলায়।',
    en: 'Adding or taking one out changes its price in the shop at once.',
  },
  startLater: { bn: 'পরে শুরু করব', en: 'Start later' },
  start: { bn: 'অফার শুরু করুন', en: 'Start offer' },
  save: { bn: 'সেভ করুন', en: 'Save' },
  runAgain: { bn: 'আবার চালু করুন', en: 'Run it again' },
  endedNote: {
    bn: 'ক্রেতারা “এই অফার শেষ হয়ে গেছে” দেখেন, প্রোডাক্টগুলো এখনকার দামে।',
    en: 'Shoppers see “This offer has ended”, with the products at their prices now.',
  },
  started_toast: {
    bn: 'অফার শুরু হয়েছে। এক মিনিটের মধ্যে ক্রেতারা নতুন দাম দেখতে পাবেন।',
    en: 'Offer started. Shoppers see the new prices within a minute.',
  },
  saved_toast: { bn: 'অফার সেভ হয়েছে।', en: 'Offer saved.' },
  ended_toast: {
    bn: 'অফার শেষ হয়েছে। আগের দাম ফিরে এসেছে।',
    en: 'Offer ended. The old prices are back.',
  },
  copied_toast: {
    bn: 'একটা কপি রেডি। যখন চান শুরু করুন।',
    en: 'A copy is ready. Start it when you want.',
  },
  deleted_toast: { bn: 'অফার ডিলিট হয়েছে।', en: 'Offer deleted.' },
  notFound: { bn: 'এই অফার আর নেই।', en: 'This offer is gone.' },
  offerLoadFailed: { bn: 'অফার লোড হয়নি', en: "The offer didn't load" },

  // The picker (OF-25)
  pick: { bn: 'প্রোডাক্ট সিলেক্ট করুন', en: 'Pick products' },
  pickSearch: { bn: 'প্রোডাক্টের নাম', en: 'Product name' },
  heldBy: { bn: '{{name}}-এ আছে', en: 'In {{name}}' },
  designsPicked: { bn: '{{n}}টি ডিজাইন অফারে', en: '{{n}} designs in the offer' },
  addN: { bn: '{{n}}টি প্রোডাক্ট যোগ করুন', en: 'Add {{n}} products' },
  done: { bn: 'ঠিক আছে', en: 'Done' },
  more: { bn: 'আরও দেখুন', en: 'Show more' },
  pickNone: { bn: 'এমন কোনো প্রোডাক্ট নেই।', en: 'No products match.' },

  // ⋮ and its dialogs
  copyLink: { bn: 'অফারের লিংক কপি করুন', en: "Copy the offer's link" },
  linkCopied: { bn: 'লিংক কপি হয়েছে', en: 'Link copied' },
  linkHelp: {
    bn: 'ফেসবুক পোস্ট বা অ্যাডে দিন: অফারের সব প্রোডাক্ট এক পেজে।',
    en: 'Share it in a Facebook post or ad: every product of the offer on one page.',
  },
  end: { bn: 'অফার শেষ করুন', en: 'End offer' },
  endTitle: { bn: '{{name}} শেষ করবেন?', en: 'End {{name}}?' },
  endBody: {
    bn: '{{n}}টি প্রোডাক্ট অফারের আগের দামে ফিরে যাবে, এখনই। অফারের লিংক থাকবে, ক্রেতারা দেখবেন অফার শেষ হয়ে গেছে। যেসব অর্ডার আগেই হয়েছে সেগুলো অফারের দামেই থাকবে।',
    en: "{{n}} products go back to the prices they had before the offer, now. The offer's link stays and tells shoppers the offer has ended. Orders already placed keep the offer price.",
  },
  keepRunning: { bn: 'না, চলুক', en: 'Keep it running' },
  delete: { bn: 'ডিলিট', en: 'Delete' },
  deleteTitle: { bn: '{{name}} ডিলিট করবেন?', en: 'Delete {{name}}?' },
  deleteBody: {
    bn: 'লিস্ট থেকে সরে যাবে, লিংকও আর কাজ করবে না। কোনো দাম বদলাবে না।',
    en: 'It leaves the list and its link stops working. No price changes.',
  },
  cancel: { bn: 'ক্যানসেল', en: 'Cancel' },
  // QUANTITY-DISCOUNT-DESIGN QD-08..QD-11: offers' times, free delivery and the অফার page switch.
  qdFree: { bn: 'ফ্রি ডেলিভারি', en: 'Free delivery' },
  ok: { bn: 'ঠিক আছে', en: 'OK' },
  qdTakaChip: { bn: '৳ ছাড়', en: '৳ off' },
  qdPercentChip: { bn: '% ছাড়', en: '% off' },
  qdEvery: { bn: 'সব প্রোডাক্টে', en: 'Every product' },
  qdUntil: { bn: '{{when}} পর্যন্ত', en: 'Until {{when}}' },
  qdFrom: { bn: '{{when}} থেকে', en: 'From {{when}}' },
  qdNoEnd: { bn: 'শেষের সময় নেই', en: 'No end' },
  qdOffPage: {
    bn: 'শপের অফার পেজে নেই, শুধু নিজের লিংকে',
    en: "not on the shop's Offers page, its own link only",
  },
  qdOver: { bn: '{{amount}} বা বেশির অর্ডারে', en: 'orders of {{amount}} or more' },
  /** QD-09: with a start time set, the offer is only saved. */
  saveOffer: { bn: 'অফার সেভ করুন', en: 'Save offer' },
  qdStart: { bn: 'শুরু', en: 'Starts' },
  qdEnd: { bn: 'শেষ', en: 'Ends' },
  qdNow: { bn: 'এখনই', en: 'Now' },
  /** OD-5: named on the running offer, what its start by itself left out. */
  qdLeftOut: {
    bn: 'শুরু হওয়ার সময় বাদ পড়েছে: {{names}}। এই ছাড় দেওয়া যায়নি বা প্রোডাক্টটা আর নেই।',
    en: 'Left out at the start: {{names}}. This discount could not be given, or the product is gone.',
  },
  qdWhenNote: {
    bn: 'সময় হলে অফার নিজে থেকে শুরু হবে আর শেষ হবে; দুবারই আপনার কাছে নোটিফিকেশন যাবে।',
    en: 'It starts and ends by itself on time; you get a notification each time.',
  },
  qdShopSwitch: { bn: 'শপের অফার পেজে দেখান', en: "Show on the shop's Offers page" },
  qdShopSwitchSub: {
    bn: 'বন্ধ রাখলে অফার চলবে, প্রোডাক্টগুলো শুধু এই অফারের নিজের লিংকে দেখাবে।',
    en: 'Off: the offer runs, its products show only on its own link.',
  },
  qdMinOrder: { bn: 'কমপক্ষে কত টাকার অর্ডারে (ঐচ্ছিক)', en: 'Least order (optional)' },
  qdMinNote: {
    bn: 'অফারের কোনো প্রোডাক্ট অর্ডারে থাকলে কাস্টমারের ডেলিভারি চার্জ ৳0। দাম বদলায় না; কুরিয়ারের খরচ আপনার। খালি রাখলে যেকোনো অর্ডারে।',
    en: 'Any order with its products delivers for ৳0. No price changes; you pay the courier. Empty: any order.',
  },
  qdWhich: { bn: 'কোন প্রোডাক্টে', en: 'Which products' },
  qdAll: { bn: 'সব প্রোডাক্ট', en: 'Every product' },
  qdAllSub: { bn: 'পরে যোগ করা প্রোডাক্টও থাকবে', en: 'Products added later too' },
  qdSome: { bn: 'কিছু প্রোডাক্ট', en: 'Some products' },
  qdSomeSub: { bn: 'ক্যাটাগরি বা প্রোডাক্ট সিলেক্ট করুন', en: 'Pick a category or products' },
  qdEndWhen: { bn: 'শেষ কবে', en: 'When it ends' },
  qdStartWhen: { bn: 'শুরু কবে', en: 'When it starts' },
  qdTime: { bn: 'সময়', en: 'Time' },
  qdClearEnd: { bn: 'শেষের সময় সরান', en: 'Remove the end' },
  qdClearStart: { bn: 'শুরুর সময় সরান', en: 'Remove the start' },
  qdBadEnd: { bn: 'শেষের সময় শুরুর পরে দিন।', en: 'Pick an end after the start.' },
} as const;

export type OfferWordKey = keyof typeof WORDS;

/** One of the offers' lines in the app's language, its {{names}} filled in. */
export function ow(key: OfferWordKey, values: Record<string, string | number> = {}): string {
  const text: string = WORDS[key][currentLanguage()];
  return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const value = values[name];
    return value === undefined ? '' : String(value);
  });
}
