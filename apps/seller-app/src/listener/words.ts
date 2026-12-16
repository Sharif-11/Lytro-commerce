import { currentLanguage } from '../i18n';

/**
 * F-31's words, Bangla first. They are the dashboard's own (apps/dashboard/src/i18n/locales/menu, `lp*`) where the web
 * has the line, and the approved sketch's (docs/brand/lytro-seller-app-v2.html, F-31) where it draws the app's own.
 * Digits stay Latin. A word with a count has its English `…One` beside it (Bangla's "one" covers every count).
 */
const WORDS = {
  title: { bn: 'লিসেনার ফোন', en: 'Listener phone' },
  lead: {
    bn: 'শপের bKash নম্বরের SIM যে ফোনে আছে, সেই ফোনে Lytro Listener অ্যাপ চালালে SMS মিলিয়ে পেমেন্ট নিজে থেকেই ভেরিফাই হয়।',
    en: "Run the Lytro Listener app on the phone with the shop's bKash SIM, and payments verify themselves from the SMS.",
  },
  count: {
    bn: '{{limit}}টির মধ্যে {{paired}}টি ফোন পেয়ার করা আছে',
    en: '{{paired}} of {{limit}} phones paired',
  },
  // The lead's sentence ends after the count (the sketch's "…পেয়ার করা আছে।").
  stop: { bn: '।', en: '.' },
  paired: { bn: '{{count}}টি ফোন পেয়ার করা আছে।', en: '{{count}} phones paired.' },
  pairedOne: { bn: '{{count}}টি ফোন পেয়ার করা আছে।', en: '{{count}} phone paired.' },
  online: { bn: 'অনলাইন', en: 'Online' },
  offline: { bn: 'অফলাইন', en: 'Offline' },
  seen: { bn: '{{span}} আগে দেখা গেছে', en: 'Seen {{span}} ago' },
  notSeen: { bn: 'এখনো দেখা যায়নি', en: 'Not seen yet' },
  ago: { bn: '{{span}} আগে', en: '{{span}} ago' },
  today: { bn: 'আজ {{count}}টি রিসিট', en: '{{count}} receipts today' },
  todayOne: { bn: 'আজ {{count}}টি রিসিট', en: '{{count}} receipt today' },
  minutes: { bn: '{{count}} মিনিট', en: '{{count}} min' },
  minutesOne: { bn: '{{count}} মিনিট', en: '{{count}} min' },
  hours: { bn: '{{count}} ঘণ্টা', en: '{{count}} hours' },
  hoursOne: { bn: '{{count}} ঘণ্টা', en: '{{count}} hour' },
  days: { bn: '{{count}} দিন', en: '{{count}} days' },
  daysOne: { bn: '{{count}} দিন', en: '{{count}} day' },
  flags: {
    bn: 'অন্য একটি ফোন এই ফোনের অ্যাকসেস ব্যবহারের চেষ্টা করেছে। 3 বার হলে এটি নিজে থেকে ক্যানসেল হবে।',
    en: "Another phone tried to use this phone's access. After 3 tries, it's cancelled by itself.",
  },
  gone: { bn: 'ক্যানসেল করা ফোন', en: 'Cancelled phones' },
  goneOwner: { bn: 'শপ থেকে ক্যানসেল করা হয়েছে', en: 'Cancelled from the shop' },
  goneDevice: { bn: 'ফোন থেকে আনপেয়ার করা হয়েছে', en: 'Unpaired from the phone' },
  goneOperator: { bn: 'Lytro বন্ধ করেছে', en: 'Stopped by Lytro' },
  goneFlags: {
    bn: 'অন্য ফোন থেকে ব্যবহারের চেষ্টায় নিজে থেকে ক্যানসেল হয়েছে',
    en: 'Cancelled by itself after another phone tried to use it',
  },
  goneBlocked: {
    bn: 'এই ফোনে অ্যাপটি Lytro বন্ধ করেছে',
    en: 'Lytro blocked the app on this phone',
  },
  noApp: { bn: 'অ্যাপ এখনও নেই? ডাউনলোড করুন', en: 'No app yet? Download it' },
  appTitle: { bn: 'Lytro Listener অ্যাপ', en: 'The Lytro Listener app' },
  appLead: {
    bn: 'Play Store-এ নেই, Lytro থেকে সরাসরি নিন। শুধু Android ফোনে চলে।',
    en: "It isn't on the Play Store: get it straight from Lytro. Android phones only.",
  },
  appDownload: { bn: 'Android-এর জন্য ডাউনলোড', en: 'Download for Android' },
  appMeta: { bn: 'ভার্সন {{version}} · {{size}}', en: 'Version {{version}} · {{size}}' },
  appStepsTitle: { bn: 'যেভাবে ইনস্টল করবেন', en: 'How to install it' },
  appS1: {
    bn: 'যে ফোনে শপের bKash SIM আছে, সেই ফোনে ডাউনলোড চাপুন; শেষ হলে ফাইলটি খুলুন',
    en: "On the phone with the shop's bKash SIM, tap Download; when it's done, open the file",
  },
  appS2: {
    bn: 'ফোন অনুমতি চাইলে সেটিংসে “এই সোর্স থেকে অনুমতি দিন” চালু করে ফিরে আসুন',
    en: 'If the phone asks, turn on “Allow from this source” in its settings, then come back',
  },
  appS3: {
    bn: 'Play Protect সতর্ক করলে “আরও দেখুন”, তারপর “তবুও ইনস্টল করুন” চাপুন',
    en: 'If Play Protect warns you, tap “More details”, then “Install anyway”',
  },
  appS4: {
    bn: 'অ্যাপ খুলে SMS পড়ার অনুমতি দিন, তারপর এখান থেকে ফোনটি পেয়ার করুন',
    en: 'Open the app, let it read SMS, then pair the phone from here',
  },
  appHow: { bn: 'কীভাবে ইনস্টল করবেন', en: 'How to install' },
  appNoInfo: {
    bn: 'অ্যাপটি এখন ডাউনলোড করা যাচ্ছে না। একটু পরে আবার দেখুন।',
    en: "The app can't be downloaded right now. Please try again shortly.",
  },
  full: {
    bn: 'এই প্ল্যানের সব ফোন পেয়ার করা আছে। একটি ক্যানসেল করুন, অথবা প্ল্যান আপগ্রেড করুন।',
    en: "All your plan's phones are paired. Cancel one, or upgrade.",
  },
  seePlan: { bn: 'প্ল্যান দেখুন', en: 'See plans' },
  // PL-12: the Play build's words, with no upgrade.
  fullPlay: {
    bn: 'এই প্ল্যানের সব ফোন পেয়ার করা আছে। নতুন ফোন পেয়ার করতে আগে একটি ক্যানসেল করুন।',
    en: "All your plan's phones are paired. To pair a new one, cancel one first.",
  },
  readOnly: {
    bn: 'ফোন পেয়ার বা ক্যানসেল করতে পারেন শপের মালিক বা অনুমতি পাওয়া স্টাফ।',
    en: 'The owner, or staff allowed to, can pair or cancel phones.',
  },
  pair: { bn: 'ফোন পেয়ার করুন', en: 'Pair a phone' },
  pairS1: {
    bn: 'যে ফোনে শপের bKash SIM আছে, সেখানে Lytro Listener খুলুন',
    en: "Open Lytro Listener on the phone with the shop's bKash SIM",
  },
  // The app's own: the web's step 2 offers a QR, which the app doesn't draw (no QR maker in the app).
  pairS2: { bn: 'কোডটি অ্যাপে টাইপ করুন', en: 'Type the code in the app' },
  openFor: { bn: 'কোডটি আর {{left}} খোলা থাকবে', en: 'This code is open for {{left}} more' },
  inApp: {
    bn: 'এই ফোনেই পেয়ার করবেন? অ্যাপে খুলুন',
    en: 'Pairing this phone? Open in the app',
  },
  waiting: { bn: 'ফোনের অপেক্ষায়…', en: 'Waiting for the phone…' },
  expired: {
    bn: 'কোডটির সময় শেষ। নতুন একটি কোড নিন।',
    en: 'This code has expired. Get a new one.',
  },
  newCode: { bn: 'নতুন কোড', en: 'New code' },
  pairedTitle: { bn: 'ফোন পেয়ার হয়েছে', en: 'Phone paired' },
  pairedText: {
    bn: '{{name}} এখন এই শপের পেমেন্ট SMS পড়বে। ফোনে বাকি ধাপগুলো শেষ করুন।',
    en: "{{name}} now reads this shop's payment SMS. Finish the steps on the phone.",
  },
  done: { bn: 'ঠিক আছে', en: 'Done' },
  phoneTitle: { bn: 'ফোনের তথ্য', en: 'Phone details' },
  phoneName: { bn: 'ফোনের নাম', en: 'Phone name' },
  model: { bn: 'মডেল', en: 'Model' },
  version: { bn: 'অ্যাপের ভার্সন', en: 'App version' },
  pairedOn: { bn: 'পেয়ার হয়েছে', en: 'Paired' },
  lastSeen: { bn: 'শেষ দেখা গেছে', en: 'Last seen' },
  receiptsToday: { bn: 'আজকের রিসিট', en: 'Receipts today' },
  cancel: { bn: 'ফোন ক্যানসেল করুন', en: 'Cancel this phone' },
  // The sketch's card button (F-31).
  cancelShort: { bn: 'ক্যানসেল', en: 'Cancel' },
  cancelTitle: { bn: 'এই ফোন ক্যানসেল করবেন?', en: 'Cancel this phone?' },
  cancelText: {
    bn: '{{name}} সাথে সাথে SMS পাঠানো বন্ধ করবে। আবার চালাতে নতুন করে পেয়ার করতে হবে।',
    en: '{{name}} stops sending SMS straight away. Using it again means pairing it again.',
  },
  cancelled: { bn: '{{name}} ক্যানসেল করা হয়েছে।', en: '{{name}} cancelled.' },
  keep: { bn: 'রাখুন', en: 'Keep it' },
  save: { bn: 'সেভ করুন', en: 'Save' },
  // The app's own.
  loadFailed: { bn: 'লিসেনার ফোন লোড হয়নি', en: "The listener phones didn't load" },
} as const;

export type ListenerWordKey = keyof typeof WORDS;

/** One of F-31's lines in the app's language, its {{names}} filled in. */
export function lw(key: ListenerWordKey, values: Record<string, string | number> = {}): string {
  const text: string = WORDS[key][currentLanguage()];
  return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const value = values[name];
    return value === undefined ? '' : String(value);
  });
}

/** A counted line: English says "1 receipt", "2 receipts"; Bangla has one form for every count. */
export function lwCount(
  key: 'paired' | 'today' | 'minutes' | 'hours' | 'days',
  count: number,
): string {
  return lw(count === 1 ? `${key}One` : key, { count });
}
