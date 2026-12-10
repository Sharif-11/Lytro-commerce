import { currentLanguage } from '../i18n';

/**
 * The menu's and the settings' words (E1: F-01, F-02), Bangla first. They are the dashboard's own (menu `m*`, `s*D`,
 * `ux2.m*S`, `p37s*D`; shell `sec*`, `s*`, `p88help.*`; tutorials `title`, `menuSub`) where the web has the line, and the
 * approved sketch's (docs/brand/lytro-seller-app-v2.html, F-01, F-02) for its groups and what only the app draws.
 * Digits stay Latin.
 */
const WORDS = {
  // F-01: the menu
  menu: { bn: 'মেনু', en: 'Menu' },
  search: { bn: 'সার্চ', en: 'Search' },
  change: { bn: 'বদলান', en: 'Change' },
  roleOwner: { bn: 'মালিক', en: 'Owner' },
  staffOf: { bn: 'স্টাফ', en: 'Staff' },
  trial: { bn: 'ট্রায়াল', en: 'Trial' },
  gRun: { bn: 'শপ চালানো', en: 'Running the shop' },
  gSettings: { bn: 'সেটিংস', en: 'Settings' },
  gHelp: { bn: 'সাহায্য', en: 'Help' },
  gYou: { bn: 'আপনি', en: 'You' },
  team: { bn: 'টিম', en: 'Team' },
  teamSeats: { bn: '{{used}}/{{total}} সিট', en: '{{used}} of {{total}} seats' },
  teamSeatsUnlimited: { bn: '{{used}}টা সিট', en: '{{used}} seats' },
  activity: { bn: 'অ্যাক্টিভিটি', en: 'Activity' },
  activitySub: { bn: 'কে কী করেছে', en: 'Who did what' },
  billing: { bn: 'বিলিং', en: 'Billing' },
  planDays: { bn: '{{plan}} · {{n}} দিন বাকি', en: '{{plan}} · {{n}} days left' },
  billingSub: { bn: 'পেমেন্ট আর ইনভয়েস', en: 'Payments and invoices' },
  usage: { bn: 'ইউজেজ ও অ্যাড-অন', en: 'Usage and add-ons' },
  usageSub: { bn: 'লিমিটের কতটা ব্যবহার হয়েছে', en: 'How much of your limits is used' },
  notices: { bn: 'নোটিশ', en: 'Notices' },
  settings: { bn: 'সেটিংস', en: 'Settings' },
  settingsSub: { bn: 'শপ, ডেলিভারি, ব্র্যান্ড, API', en: 'Shop, delivery, brand, API' },
  ads: { bn: 'বিজ্ঞাপন ও ফিড', en: 'Ad tracking and feed' },
  adsSub: { bn: 'Meta pixel, ক্যাটালগ ফিড', en: 'Meta pixel, catalog feed' },
  chat: { bn: 'লিট্রো চ্যাট', en: 'Lytro chat' },
  chatSub: { bn: 'সাধারণত কয়েক মিনিটে উত্তর', en: 'Usually answered in minutes' },
  tutorials: { bn: 'টিউটোরিয়াল', en: 'Tutorials' },
  tutorialsSub: { bn: 'ভিডিও দেখে লিট্রো শিখুন', en: 'Learn Lytro by watching videos' },
  tutorialsNew: { bn: '{{n}}টি নতুন', en: '{{n}} new' },
  support: { bn: 'Lytro সাপোর্ট', en: 'Lytro support' },
  supportOpen: { bn: '{{ways}} · এখন খোলা', en: '{{ways}} · open now' },
  supportOpens: { bn: '{{ways}} · {{at}} খুলবে', en: '{{ways}} · opens at {{at}}' },
  waysBoth: { bn: 'WhatsApp বা কল', en: 'WhatsApp or call' },
  account: { bn: 'অ্যাকাউন্ট', en: 'Account' },
  accountSub: { bn: 'লগইন ও সিকিউরিটি', en: 'Sign-in and security' },
  signOut: { bn: 'লগআউট', en: 'Sign out' },

  // F-02: the settings
  gShop: { bn: 'শপ', en: 'Shop' },
  gOrdersMoney: { bn: 'অর্ডার ও টাকা', en: 'Orders and money' },
  gStoreLinks: { bn: 'দোকান আর সংযোগ', en: 'Storefront and connections' },
  shop: { bn: 'শপের তথ্য', en: 'Shop details' },
  shopSub: { bn: 'নাম, লোগো, ধরন, যোগাযোগ', en: 'Name, logo, type, contact' },
  brand: { bn: 'ব্র্যান্ড আইডেন্টিটি', en: 'Brand identity' },
  brandSub: { bn: 'আপনার রং ও ফন্ট · অ্যাড-অন', en: 'Your colours and fonts · add-on' },
  delivery: { bn: 'ডেলিভারি', en: 'Delivery' },
  deliverySub: { bn: 'এলাকা ও চার্জ', en: 'Areas and charges' },
  categories: {
    bn: 'ক্যাটাগরি, অ্যাট্রিবিউট, অপশন সেট',
    en: 'Categories, attributes, option sets',
  },
  couriers: { bn: 'কুরিয়ার', en: 'Couriers' },
  couriersSub: { bn: 'Steadfast, Pathao, RedX', en: 'Steadfast, Pathao, RedX' },
  methods: { bn: 'পেমেন্ট মেথড', en: 'Payment methods' },
  methodsSub: { bn: 'ওয়ালেট আর ব্যাংক অ্যাকাউন্ট', en: 'Wallets and bank accounts' },
  sms: { bn: 'SMS', en: 'SMS' },
  smsSub: { bn: 'অর্ডারের SMS, নাম, মাসিক লিমিট', en: 'Order SMS, the name, a monthly limit' },
  notifications: { bn: 'নোটিফিকেশন', en: 'Notifications' },
  notificationsSub: { bn: 'বেল, পুশ আর ইমেইল', en: 'The bell, push and email' },
  fraud: { bn: 'ফেক অর্ডার চেক', en: 'Fake order check' },
  fraudSub: { bn: 'অর্ডারের ফোন নম্বর চেক', en: "Check an order's phone number" },
  tax: { bn: 'ট্যাক্স', en: 'Tax' },
  taxNone: { bn: 'কোনো ট্যাক্স ক্লাস নেই', en: 'No tax classes' },
  taxDefault: {
    bn: '{{name}} ডিফল্ট · {{count}}টি ক্লাস',
    en: '{{name}} default · {{count}} classes',
  },
  taxDefaultOne: {
    bn: '{{name}} ডিফল্ট · {{count}}টি ক্লাস',
    en: '{{name}} default · {{count}} class',
  },
  taxCount: { bn: '{{count}}টি ক্লাস', en: '{{count}} classes' },
  taxCountOne: { bn: '{{count}}টি ক্লাস', en: '{{count}} class' },
  storefront: { bn: 'স্টোরফ্রন্ট', en: 'Storefront' },
  storefrontSub: {
    bn: 'শপের লিংক, আর চালু বা বন্ধ',
    en: "Your shop's link, and switching it on or off",
  },
  domain: { bn: 'নিজের ডোমেইন', en: 'Your own domain' },
  listener: { bn: 'লিসেনার ফোন', en: 'Listener phones' },
  listenerSub: { bn: 'পেমেন্ট SMS মেলানো', en: 'Matches payment SMS' },
  apiKeys: { bn: 'API কী', en: 'API keys' },
  apiKeysSub: { bn: 'আপনার ওয়েবসাইট বা অ্যাপের জন্য', en: 'For your own website or app' },
  export: { bn: 'ডেটা এক্সপোর্ট', en: 'Data export' },
  exportSub: { bn: 'CSV ও JSON', en: 'CSV and JSON' },
} as const;

export type MenuWordKey = keyof typeof WORDS;

/** A menu word in the app's language, its `{{name}}` places filled. */
export function mw(key: MenuWordKey, values: Record<string, string | number> = {}): string {
  const text: string = WORDS[key][currentLanguage()];
  return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(values[name] ?? ''));
}
