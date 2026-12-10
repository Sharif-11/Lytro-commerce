import { currentLanguage } from '../i18n';

/**
 * The customers' and the one search's words (C2: D-28…D-31), Bangla first. They are the dashboard's own
 * (apps/dashboard/src/i18n/locales/orders for the customers, shell for the search) where the web has the line, and the
 * approved sketch's (docs/brand/lytro-seller-app-v2.html, D-28…D-31) where it draws the app's own. Digits stay Latin.
 */
const WORDS = {
  // D-28: the customers
  title: { bn: 'কাস্টমার', en: 'Customers' },
  custSearch: { bn: 'নাম বা ফোনের শেষ 4 ডিজিট', en: 'Name or last 4 digits of the phone' },
  custEmpty: {
    bn: 'প্রথম অর্ডার এলেই কাস্টমার এখানে দেখাবে।',
    en: 'Customers appear here with their first order.',
  },
  custNoMatch: { bn: '"{{q}}"-এ কোনো কাস্টমার নেই', en: 'No customer matches "{{q}}"' },
  ordersN: { bn: '{{n}}টি অর্ডার', en: '{{n}} orders' },
  ordersOne: { bn: '1টি অর্ডার', en: '1 order' },
  spentTotal: { bn: 'মোট {{amount}}', en: '{{amount}} total' },
  hasAccount: { bn: 'অ্যাকাউন্ট আছে', en: 'Has an account' },
  today: { bn: 'আজ', en: 'Today' },
  yesterday: { bn: 'গতকাল', en: 'Yesterday' },
  // App words: the sketch's "2 দিন" for an order a few days ago.
  daysAgo: { bn: '{{n}} দিন', en: '{{n}} days' },
  customersDidntLoad: { bn: 'কাস্টমার লোড হয়নি', en: "Customers didn't load" },
  showMore: { bn: 'আরও দেখুন', en: 'Show more' },

  // D-29: one customer
  customerDidntLoad: { bn: 'কাস্টমার লোড হয়নি', en: "The customer didn't load" },
  custGone: { bn: 'এই কাস্টমারের তথ্য আর নেই।', en: "This customer's details are no longer here." },
  call: { bn: 'কল', en: 'Call' },
  whatsapp: { bn: 'WhatsApp', en: 'WhatsApp' },
  statOrders: { bn: 'অর্ডার', en: 'Orders' },
  statSpent: { bn: 'খরচ', en: 'Spent' },
  // The web's "শেষ অর্ডার {{day}}", as a box's label.
  statLast: { bn: 'শেষ অর্ডার', en: 'Last order' },
  phone: { bn: 'ফোন নম্বর', en: 'Phone number' },
  lastAddress: { bn: 'শেষ ঠিকানা', en: 'Last address' },
  firstOrder: { bn: 'প্রথম অর্ডার', en: 'First order' },
  storeAccount: { bn: 'স্টোরফ্রন্ট অ্যাকাউন্ট', en: 'Storefront account' },
  // The web's storeSince and noStoreAccount, short enough for a row's value (the sketch's).
  storeYes: { bn: 'আছে · ফোন আর পাসওয়ার্ড', en: 'Yes · phone and password' },
  storeNo: { bn: 'নেই · গেস্ট হিসেবে অর্ডার করেন', en: 'None · orders as a guest' },
  customerOrders: { bn: 'অর্ডার', en: 'Orders' },
  more: { bn: 'আরও', en: 'More' },
  copyPhone: { bn: 'নম্বর কপি করুন', en: 'Copy the number' },
  phoneCopied: { bn: 'নম্বর কপি হয়েছে', en: 'Number copied' },
  setPassword: { bn: 'নতুন পাসওয়ার্ড দিন', en: 'Set new password' },
  passwordFor: { bn: '{{name}}-এর নতুন পাসওয়ার্ড', en: 'A new password for {{name}}' },
  passwordHelp: {
    bn: 'কাস্টমার পাসওয়ার্ড ভুলে গেলে এটা দিন। কপি করে WhatsApp বা SMS-এ পাঠান; আগের সব লগইন বন্ধ হবে।',
    en: 'For a customer who forgot theirs. Copy it and send it by WhatsApp or SMS; all their sign-ins end.',
  },
  passwordLabel: { bn: 'পাসওয়ার্ড', en: 'Password' },
  passwordRule: {
    bn: '{{min}} থেকে {{max}} অক্ষর। নিজেও লিখতে পারেন।',
    en: '{{min}} to {{max}} characters. You can type your own.',
  },
  saveCopy: { bn: 'সেভ করে কপি করুন', en: 'Save and copy' },
  passwordSet: {
    bn: 'নতুন পাসওয়ার্ড সেভ ও কপি হয়েছে; {{name}}-কে পাঠিয়ে দিন',
    en: 'New password saved and copied; send it to {{name}}',
  },
  // The web's passwordNotCopied, without its browser.
  passwordNotCopied: {
    bn: 'সেভ হয়েছে, কিন্তু কপি হয়নি। বক্স থেকে কপি করে {{name}}-কে পাঠিয়ে দিন।',
    en: "Saved, but it wasn't copied. Copy it from the box and send it to {{name}}.",
  },

  // D-30: erasing a customer's details
  privacyDelete: { bn: 'প্রাইভেসি রিকোয়েস্টে ডিলিট', en: 'Delete at a privacy request' },
  privacyNote: {
    bn: 'নাম, ফোন আর ঠিকানা ডিলিট হয়ে যাবে; অর্ডারের টাকার হিসাব থাকবে।',
    en: 'Name, phone and address are removed; the orders keep their totals.',
  },
  deleteDetailsT: { bn: '{{name}}-এর তথ্য ডিলিট করবেন?', en: "Delete {{name}}'s details?" },
  deleteDetailsP: {
    bn: 'নাম, ফোন, ঠিকানা, সেভ করা ঠিকানা আর স্টোরফ্রন্ট অ্যাকাউন্ট মুছে যাবে, আর ফেরত আনা যাবে না। অর্ডারগুলো থাকবে তাদের আইটেম আর টাকার হিসাব নিয়ে, কাস্টমারের তথ্য ছাড়া।',
    en: 'Their name, phone, addresses, saved addresses and storefront account are removed, and this cannot be undone. Their orders stay, with items and totals, without their details.',
  },
  deleteDetails: { bn: 'ডিলিট', en: 'Delete' },
  cancel: { bn: 'ক্যানসেল', en: 'Cancel' },
  cantDeleteT: { bn: 'এখনো ডিলিট করা যাবে না', en: "Can't delete yet" },
  cantDeleteP: {
    bn: '{{name}}-এর {{count}}টি অর্ডার এখনো চলছে: {{orders}}। ডেলিভারড, রিটার্নড বা ক্যানসেলড হলে ডিলিট করতে পারবেন।',
    en: '{{name}} has {{count}} open orders: {{orders}}. You can delete once they are delivered, returned or cancelled.',
  },
  ok: { bn: 'ঠিক আছে', en: 'OK' },
  customerDeleted: {
    bn: 'কাস্টমারের তথ্য ডিলিট হয়েছে',
    en: "The customer's details were deleted",
  },

  // D-31: the one search
  searchPagePh: {
    bn: 'অর্ডার নম্বর, ফোন, নাম বা প্রোডাক্ট',
    en: 'Order no., phone, name or product',
  },
  srchOrders: { bn: 'অর্ডার', en: 'Orders' },
  srchCustomers: { bn: 'কাস্টমার', en: 'Customers' },
  srchProducts: { bn: 'প্রোডাক্ট', en: 'Products' },
  srchSeeAll: { bn: 'সব দেখুন ({{count}})', en: 'See all ({{count}})' },
  srchNoneT: { bn: '"{{q}}"-এর সাথে কিছু মেলেনি', en: 'Nothing matches "{{q}}"' },
  srchNoneH: {
    bn: 'অর্ডার নম্বর, ফোনের শেষ 4 ডিজিট বা প্রোডাক্টের নাম লিখে দেখুন।',
    en: 'Try an order number, the last 4 digits of a phone, or a product name.',
  },
  srchType: {
    bn: 'অর্ডার নম্বর, ফোন, নাম বা প্রোডাক্ট লিখুন।',
    en: 'Type an order number, a phone, a name or a product.',
  },
  back: { bn: 'পেছনে', en: 'Back' },
  clear: { bn: 'মুছুন', en: 'Clear' },
} as const;

export type PeopleWordKey = keyof typeof WORDS;

/** One of the customers' or the search's lines in the app's language, its {{names}} filled in. */
export function pw(key: PeopleWordKey, values: Record<string, string | number> = {}): string {
  const text: string = WORDS[key][currentLanguage()];
  return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const value = values[name];
    return value === undefined ? '' : String(value);
  });
}
