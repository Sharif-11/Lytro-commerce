import { currentLanguage } from '../i18n';

/**
 * F-15's and S-07's words, Bangla first. F-15's are the dashboard's own (apps/dashboard/src/i18n/locales/menu, `p37Nk*`,
 * `p37Gr*`, `p37Prefs*`, `p37Mail*`, `p37Lang*`, `sNotif`); S-07's and the sound row's are the approved sketch's
 * (docs/brand/lytro-seller-app-v2.html, S-07, F-15), the app's own screen. Digits stay Latin.
 */
const WORDS = {
  title: { bn: 'নোটিফিকেশন', en: 'Notifications' },
  // F-15
  soundRow: { bn: 'সাউন্ড আর এই ফোন', en: 'Sound and this phone' },
  soundOn: {
    bn: 'নতুন অর্ডার: লিট্রোর অর্ডার টোন · চালু',
    en: "New orders: Lytro's order tone · on",
  },
  soundOff: {
    bn: 'নতুন অর্ডার: লিট্রোর অর্ডার টোন · বন্ধ',
    en: "New orders: Lytro's order tone · off",
  },
  lead: {
    bn: 'কোন খবর নোটিফিকেশনে পাবেন, বেছে নিন। টাকা আর অ্যাকাউন্টের খবর সবসময় আসবে।',
    en: 'Choose the news you get as notifications. Money and account news always comes.',
  },
  staffD: {
    bn: 'আপনার রোলে যা দেখা যায়, শুধু সেগুলোর খবর আসে।',
    en: 'Only news of what your role can see reaches you.',
  },
  saved: { bn: 'সেভ হয়েছে', en: 'Saved' },
  locked: { bn: 'সবসময় চালু', en: 'Always on' },
  loadFailed: { bn: 'নোটিফিকেশন সেটিংস লোড হয়নি', en: "The notification settings didn't load" },
  mailT: { bn: 'ইমেইল', en: 'Email' },
  mailD: {
    bn: '{{e}}-এ যায়: লিমিট আর ক্রেডিটের সতর্কতা, প্ল্যান ও রিনিউ, আর Lytro-র গুরুত্বপূর্ণ ও জরুরি নোটিশ। এগুলো বন্ধ করা যায় না।',
    en: "Goes to {{e}}: limit and credits warnings, plan and renewal news, and Lytro's important and urgent notices. These can't be switched off.",
  },
  mailNone: {
    bn: 'লিমিট আর ক্রেডিটের সতর্কতা, প্ল্যানের খবর আর Lytro-র গুরুত্বপূর্ণ নোটিশ ইমেইলে পেতে অ্যাকাউন্টে একটা ইমেইল দিন।',
    en: "Add an email in your account to get limit and credits warnings, plan news and Lytro's important notices by email.",
  },
  language: { bn: 'ভাষা', en: 'Language' },
  langLine: {
    bn: 'ইমেইল আর পুশ আসে আপনার বাছাই করা ভাষায়: {{l}}। ভাষা বদলাতে অ্যাকাউন্টে যান।',
    en: 'Email and push come in the language you chose: {{l}}. Change it in your account.',
  },
  langBn: { bn: 'বাংলা', en: 'Bangla' },
  langEn: { bn: 'ইংরেজি', en: 'English' },
  account: { bn: 'অ্যাকাউন্ট', en: 'Account' },
  'gr.orders': { bn: 'অর্ডার', en: 'Orders' },
  'gr.payments': { bn: 'পেমেন্ট', en: 'Payments' },
  'gr.couriers': { bn: 'কুরিয়ার', en: 'Couriers' },
  'gr.stock': { bn: 'স্টক', en: 'Stock' },
  'gr.media': { bn: 'ছবি ও ভিডিও', en: 'Photos and video' },
  'gr.account': { bn: 'অ্যাকাউন্ট', en: 'Account' },
  'nk.order_placed': { bn: 'নতুন অর্ডার', en: 'New orders' },
  'nkD.order_placed': {
    bn: 'স্টোরফ্রন্ট, ল্যান্ডিং পেজ বা API থেকে',
    en: 'From the storefront, a landing page or the API',
  },
  'nk.payment_to_verify': { bn: 'ভেরিফাই করার পেমেন্ট', en: 'Payments to verify' },
  'nk.payment_verified': {
    bn: 'নিজে থেকে ভেরিফাই হওয়া পেমেন্ট',
    en: 'Payments verified by themselves',
  },
  'nkD.payment_verified': {
    bn: 'লিসেনার ফোন বা গেটওয়ে যেগুলো মিলিয়েছে',
    en: 'Matched by a listener phone or the gateway',
  },
  'nk.money_for_closed_order': { bn: 'বন্ধ অর্ডারে টাকা এসেছে', en: 'Money for a closed order' },
  'nk.gateway_attention': { bn: 'গেটওয়েতে সমস্যা', en: 'A gateway needs attention' },
  'nk.payment_method_retiring': {
    bn: 'পেমেন্ট মেথড রিটায়ার হচ্ছে',
    en: 'A payment method being retired',
  },
  'nk.payment_method_back': { bn: 'পেমেন্ট মেথড আবার চালু', en: 'A payment method back' },
  'nk.listener_phone': { bn: 'লিসেনার ফোন', en: 'Listener phones' },
  'nk.parcel_attention': { bn: 'যে পার্সেল দেখতে হবে', en: 'Parcels that need a look' },
  'nk.parcel_moved': { bn: 'পার্সেলের খবর', en: 'Parcel news' },
  'nkD.parcel_moved': {
    bn: 'কুরিয়ারের কাছে, ডেলিভারি, ফেরত আসছে',
    en: 'With the courier, delivered, coming back',
  },
  'nk.courier_connection': { bn: 'কুরিয়ার কানেকশনে সমস্যা', en: 'Courier connections' },
  'nk.courier_retiring': { bn: 'কুরিয়ার রিটায়ার হচ্ছে', en: 'A courier being retired' },
  'nk.courier_back': { bn: 'কুরিয়ার আবার চালু', en: 'A courier back' },
  'nk.offer_started': { bn: 'অফার নিজে থেকে শুরু', en: 'An offer started on time' },
  'nk.offer_ended': { bn: 'অফার নিজে থেকে শেষ', en: 'An offer ended on time' },
  'nk.low_stock': { bn: 'স্টক কম', en: 'Low stock' },
  'nk.batch_expiring': { bn: 'ব্যাচের মেয়াদ শেষ হচ্ছে', en: 'Batches expiring' },
  'nk.held_stock_expired': { bn: 'অর্ডারে রাখা স্টকের মেয়াদ শেষ', en: 'Held stock expired' },
  'nk.media_failed': { bn: 'আপলোড নেওয়া যায়নি', en: 'Uploads refused' },
  'nk.low_balance': { bn: 'ক্রেডিট কম', en: 'Low credits' },
  'nk.usage_warning': { bn: 'লিমিটের সতর্কতা', en: 'Limit warnings' },
  'nk.renewal_reminder': { bn: 'প্ল্যান রিনিউ', en: 'Plan renewal' },
  'nk.account_notice': { bn: 'প্ল্যান ও অ্যাকাউন্টের খবর', en: 'Plan and account news' },
  'nk.email_bounced': { bn: 'ইমেইল পৌঁছাচ্ছে না', en: 'Email not arriving' },
  'nk.lytro_notice': { bn: 'Lytro-র নোটিশ', en: "Lytro's notices" },

  // S-07 (the sketch's own)
  phoneOn: { bn: 'এই ফোনে নোটিফিকেশন চালু', en: 'Notifications are on for this phone' },
  phoneOnD: {
    bn: 'অ্যাপ বন্ধ থাকলেও অর্ডারের খবর আসবে',
    en: 'Order news arrives even with the app closed',
  },
  phoneOff: { bn: 'এই ফোনে নোটিফিকেশন বন্ধ', en: 'Notifications are off for this phone' },
  phoneOffD: {
    bn: 'নতুন অর্ডার এলে ফোনে নোটিফিকেশন আসবে, অ্যাপ বন্ধ থাকলেও।',
    en: 'A new order comes to your phone as a notification, even with the app closed.',
  },
  turnOn: { bn: 'চালু করুন', en: 'Turn on' },
  turnOnInSettings: { bn: 'সেটিংসে চালু করুন', en: 'Turn on in Settings' },
  badgeT: { bn: 'অ্যাপ আইকনে সংখ্যা', en: 'The number on the app icon' },
  badgeD: {
    bn: 'এখন {{n}}টি না পড়া · ঘণ্টার সংখ্যাই',
    en: 'Now {{n}} unread · the bell’s number',
  },
  soundT: { bn: 'সাউন্ড আর কাঁপা', en: 'Sound and vibration' },
  soundHint: { bn: '▶ চাপলে সাউন্ড টেস্ট', en: '▶ plays a test' },
  'ch.new_order_v1': {
    bn: 'লিট্রোর অর্ডার টোন · কাঁপবে · স্ক্রিনের উপরে আসবে',
    en: "Lytro's order tone · vibrates · shows over the screen",
  },
  'ch.payment_v1': { bn: 'নরম টোন · একবার কাঁপবে', en: 'A soft tone · vibrates once' },
  'ch.lytro_chat_v1': { bn: 'ফোনের মেসেজের সাউন্ড', en: "The phone's message sound" },
  'ch.other_v1': {
    bn: 'ফোনের সাধারণ সাউন্ড · কুরিয়ার, স্টক, অ্যাকাউন্টের খবর',
    en: "The phone's usual sound · courier, stock and account news",
  },
  change: { bn: 'ফোনের সেটিংসে বদলান ↗', en: "Change in the phone's settings ↗" },
  testBody: { bn: 'এমন সাউন্ড বাজবে', en: 'This is how it sounds' },
  testOff: {
    bn: 'এই ফোনে নোটিফিকেশন বন্ধ, তাই সাউন্ড বাজবে না। আগে চালু করুন।',
    en: 'Notifications are off for this phone, so no sound plays. Turn them on first.',
  },
  dnd: {
    bn: 'ফোন সাইলেন্ট বা Do Not Disturb-এ থাকলে সাউন্ড বাজবে না, নোটিফিকেশন ঠিকই আসবে।',
    en: 'On silent or Do Not Disturb no sound plays; the notification still arrives.',
  },
  whichT: { bn: 'কোন খবর আসবে', en: 'Which news comes' },
  whichD: { bn: 'বেল, পুশ আর ইমেইল', en: 'The bell, push and email' },
} as const;

export type NoticeWordKey = keyof typeof WORDS;

/** One of the notifications' lines in the app's language, its {{names}} filled in. */
export function nw(key: NoticeWordKey, values: Record<string, string | number> = {}): string {
  const text: string = WORDS[key][currentLanguage()];
  return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const value = values[name];
    return value === undefined ? '' : String(value);
  });
}

/** A word by a server value's own key ("nk.order_placed"), or null when the app has none. */
export function nwOf(prefix: string, value: string): string | null {
  const key = `${prefix}.${value}`;
  return key in WORDS ? nw(key as NoticeWordKey) : null;
}
