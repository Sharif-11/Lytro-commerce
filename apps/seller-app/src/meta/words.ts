import { currentLanguage } from '../i18n';

/**
 * Facebook ও Meta's words (E2: F-18…F-21), Bangla first: the dashboard's own (apps/dashboard/src/i18n/locales/menu,
 * `ad*`, `fd*`, `fc*`), so a seller reads the same thing in both. Digits stay Latin.
 */
const WORDS = {
  adTitle: { bn: 'Facebook ও Meta', en: 'Facebook and Meta' },
  save: { bn: 'সেভ করুন', en: 'Save' },
  saved: { bn: 'সেভ হয়েছে', en: 'Saved' },
  cancel: { bn: 'ক্যানসেল', en: 'Cancel' },
  copy: { bn: 'কপি', en: 'Copy' },
  copied: { bn: 'লিংক কপি হয়েছে', en: 'Link copied' },
  loadFailed: { bn: 'লোড হয়নি', en: "It didn't load" },
  adCapi: { bn: 'Conversions API টোকেন', en: 'Conversions API token' },
  adCapiHelp: {
    bn: 'টোকেন সেভ করার পর আর দেখানো হবে না।',
    en: 'Once saved, the token is never shown again.',
  },
  adCapiSet: { bn: 'টোকেন আছে · লুকানো', en: 'Token set · hidden' },
  adConnected: { bn: 'যুক্ত', en: 'Connected' },
  adNot: { bn: 'যুক্ত নয়', en: 'Not connected' },
  adPixel: { bn: 'Meta Pixel ID', en: 'Meta Pixel ID' },
  adPixelPh: { bn: '16 অঙ্ক', en: '16 digits' },
  adRemove: { bn: 'সরান', en: 'Remove' },
  adRemoved: { bn: 'টোকেন সরানো হয়েছে', en: 'Token removed' },
  adReplace: { bn: 'বদলান', en: 'Replace' },
  fdLead: {
    bn: 'Commerce Manager-এ এই লিংক দিলে প্রোডাক্টগুলো Facebook ও Instagram শপে আপনাআপনি আসে, প্রতি ভ্যারিয়েন্ট আলাদা।',
    en: 'Give this link to Commerce Manager and your products appear in the Facebook and Instagram shop, one row per variant.',
  },
  fdRegen: { bn: 'নতুন লিংক', en: 'New link' },
  fdRegenCons: {
    bn: 'পুরোনো লিংক সাথে সাথে কাজ করা বন্ধ করবে; Commerce Manager-এ নতুনটা বসাতে হবে।',
    en: 'The old link stops working at once; Commerce Manager needs the new one.',
  },
  fdRegenTitle: { bn: 'নতুন লিংক বানাবেন?', en: 'Make a new link?' },
  fdRegenerated: { bn: 'নতুন লিংক তৈরি হয়েছে', en: 'New link made' },
  fdS1: {
    bn: 'Catalog → Data sources → Add items → Data feed',
    en: 'Catalog, Data sources, Add items, Data feed',
  },
  fdS2: {
    bn: '"Use a URL" বেছে লিংকটা দিন, "Hourly" রাখুন',
    en: 'Choose "Use a URL", paste the link, keep "Hourly"',
  },
  fdS3: { bn: 'Currency BDT রাখুন', en: 'Keep the currency BDT' },
  fdS4: {
    bn: 'প্রথম সিঙ্কের পর শপে ভ্যারিয়েন্টগুলো মিলিয়ে দেখুন',
    en: 'After the first sync, check the variants in the shop',
  },
  fdSince: { bn: 'লিংক বানানো {{date}}', en: 'link made {{date}}' },
  fdSteps: { bn: 'Commerce Manager-এ যা করবেন', en: 'In Commerce Manager' },
  fdTitle: { bn: 'Meta ক্যাটালগ ফিড', en: 'Meta catalog feed' },
  fcTitle: { bn: 'Facebook কানেক্ট করুন', en: 'Connect Facebook' },
  fcLead: {
    bn: 'এক চাপে চারটা জিনিস ঠিক হয়ে যাবে — কোনো আইডি বা টোকেন কপি-পেস্ট লাগবে না।',
    en: 'One tap sets up four things — no ID or token to copy and paste.',
  },
  fcWPage: { bn: 'ফেসবুক পেজ', en: 'Facebook page' },
  fcWPageD: {
    bn: 'পেজের পোস্ট থেকে প্রোডাক্ট আনা যাবে',
    en: "Bring products in from your page's posts",
  },
  fcWPixel: { bn: 'পিক্সেল', en: 'Pixel' },
  fcWPixelD: {
    bn: 'কে কোন প্রোডাক্ট দেখল, কার্টে নিল — ফেসবুক জানবে',
    en: 'Facebook learns who viewed or carted which product',
  },
  fcWSrv: { bn: 'সার্ভার ইভেন্ট', en: 'Server events' },
  fcWSrvD: {
    bn: 'পিক্সেল ব্লক থাকলেও অর্ডার, কনফার্ম, ডেলিভারির খবর যাবে',
    en: 'Orders, confirmations and deliveries reach Facebook even when the Pixel is blocked',
  },
  fcWCat: { bn: 'ক্যাটালগ', en: 'Catalogue' },
  fcWCatD: {
    bn: 'সব প্রোডাক্ট বিজ্ঞাপনের জন্য তৈরি; দাম আর স্টক নিজে আপডেট হয়',
    en: 'Every product ready for ads; prices and stock update by themselves',
  },
  fcWPosts: { bn: 'পেজের পোস্ট', en: 'Page posts' },
  fcGo: { bn: 'Facebook দিয়ে কানেক্ট করুন', en: 'Connect with Facebook' },
  fcNever: {
    bn: 'আপনি পেজের অ্যাডমিন হলে কাজ করবে। আমরা আপনার প্রোফাইল, মেসেজ বা অন্য কারো পেজ পড়ি না। যখন খুশি ডিসকানেক্ট করা যায়।',
    en: "Works when you are an admin of the page. We never read your profile, your messages or anyone else's page. Disconnect any time.",
  },
  fcAdvanced: { bn: 'নিজে দিন (অ্যাডভান্সড)', en: 'Set it up yourself (advanced)' },
  fcAdvancedD: {
    bn: 'পিক্সেল আইডি, Conversions API টোকেন আর ক্যাটালগ ফিড লিংক নিজে বসান — যেমন এখন',
    en: 'Type the Pixel ID, the Conversions API token and the catalogue feed link yourself — as today',
  },
  fcReplaceTitle: { bn: 'আগের পিক্সেল বদলাবে', en: 'Your Pixel will change' },
  fcReplaceP: {
    bn: 'আপনি নিজে পিক্সেল {{pixel}} বসিয়েছিলেন। কানেক্ট করলে ফেসবুকের জানালায় যে পিক্সেল সিলেক্ট করবেন সেটা বসবে, আর আগের টোকেনের বদলে বিজনেসের নিজের চাবি দিয়ে সার্ভার ইভেন্ট যাবে।',
    en: "You set Pixel {{pixel}} yourself. Connecting sets the Pixel you choose in Facebook's window, and server events go with the business's own key instead of your token.",
  },
  fcReplaceGo: { bn: 'ঠিক আছে, কানেক্ট করুন', en: 'OK, connect' },
  fcSetting: { bn: 'সব ঠিক করা হচ্ছে…', en: 'Setting it all up…' },
  fcSettingP: {
    bn: '১০ সেকেন্ডের মতো লাগে। পেজ বন্ধ করলেও চলবে।',
    en: 'About 10 seconds. It carries on if you leave.',
  },
  fcNearly: { bn: 'প্রায় শেষ', en: 'Nearly done' },
  fcNearlyP: {
    bn: 'একটা ধাপ বাকি। যা হয়ে গেছে তা থাকবে; বাকিটা নিজে থেকেই আবার চেষ্টা হবে।',
    en: 'One step is left. What is done stays done; the rest is tried again by itself.',
  },
  fcStepPixel: { bn: 'পিক্সেল আর সার্ভার ইভেন্ট', en: 'Pixel and server events' },
  fcStepFeed: {
    bn: 'ক্যাটালগে লিট্রোর ফিড (প্রতি ঘণ্টায়)',
    en: "Lytro's feed in the catalogue (hourly)",
  },
  fcStepLink: { bn: 'পিক্সেলের সাথে ক্যাটালগ জোড়া', en: 'Catalogue linked to the Pixel' },
  fcStepPage: { bn: 'পেজ সেভ', en: 'Page saved' },
  fcRetry: { bn: 'আবার চেষ্টা করুন', en: 'Try again' },
  fcPageFallback: { bn: 'ফেসবুক পেজ', en: 'Facebook page' },
  fcConnectedOn: {
    bn: 'ফেসবুক পেজ · কানেক্ট হয়েছে {{date}}',
    en: 'Facebook page · connected {{date}}',
  },
  fcSeeOnFb: { bn: 'ফেসবুকে দেখুন', en: 'See on Facebook' },
  fcPixelGoing: { bn: 'ব্রাউজার থেকে ইভেন্ট যাচ্ছে', en: 'events going from the browser' },
  fcSrvGoing: { bn: 'বিজনেসের নিজের চাবি দিয়ে যাচ্ছে', en: "going with the business's own key" },
  fcSrvStopped: {
    bn: 'বন্ধ — আবার কানেক্ট করলে চালু হবে',
    en: 'Stopped — back once you reconnect',
  },
  fcCatHourly: {
    bn: 'লিট্রোর ফিড প্রতি ঘণ্টায় পড়ে · পিক্সেলের সাথে জোড়া',
    en: "Lytro's feed read hourly · linked to the Pixel",
  },
  fcCatKeeps: {
    bn: 'ফেসবুক আগের মতো ফিড পড়তে থাকবে',
    en: 'Facebook keeps reading the feed as before',
  },
  fcPostsReady: { bn: 'পেজের পোস্ট পড়ার অনুমতি আছে', en: "Allowed to read the page's posts" },
  fcPostsNotAllowed: { bn: 'পোস্ট পড়ার অনুমতি দেননি', en: 'You did not allow reading posts' },
  fcPostsOff: { bn: 'বন্ধ', en: 'Stopped' },
  fcMissing: { bn: 'পাওয়া যায়নি', en: 'Not found' },
  fcMissingTag: { bn: 'বাকি', en: 'Missing' },
  fcStoppedTag: { bn: 'বন্ধ', en: 'Stopped' },
  fcEndedTag: { bn: 'সংযোগ শেষ', en: 'Ended' },
  fcAllow: { bn: 'অনুমতি দিন', en: 'Allow' },
  fcEndedH: { bn: 'ফেসবুকের সংযোগ শেষ হয়েছে।', en: 'The Facebook connection has ended.' },
  fcEndedP: {
    bn: 'পাসওয়ার্ড বদলালে, বা ফেসবুকে লিট্রো সরিয়ে দিলে এমন হয়। সার্ভার ইভেন্ট বন্ধ; পিক্সেল চলছে।',
    en: 'This happens after a password change, or when Lytro is removed in Facebook. Server events have stopped; the Pixel still works.',
  },
  fcAgain: { bn: 'আবার কানেক্ট করুন', en: 'Connect again' },
  fcLeave: { bn: 'ডিসকানেক্ট', en: 'Disconnect' },
  fcLeaveTitle: { bn: 'ডিসকানেক্ট করবেন?', en: 'Disconnect?' },
  fcLeaveKeep: { bn: 'যা থাকবে', en: 'What stays' },
  fcLeaveKeep1: {
    bn: 'আপনার ফেসবুক পেজ, পিক্সেল আর ক্যাটালগ — আপনার Meta অ্যাকাউন্টে যেমন আছে',
    en: 'Your Facebook page, Pixel and catalogue — in your Meta account, as they are',
  },
  fcLeaveKeep2: {
    bn: 'ব্রাউজারের পিক্সেল আর ক্যাটালগ ফিড — আগের মতোই চলবে',
    en: 'The browser Pixel and the catalogue feed — they keep working',
  },
  fcLeaveStop: { bn: 'যা বন্ধ হবে', en: 'What stops' },
  fcLeaveStop1: {
    bn: 'সার্ভার থেকে ইভেন্ট — লিট্রোর চাবি মুছে যাবে',
    en: "Events from the server — Lytro's key is deleted",
  },
  fcFeedTitle: { bn: 'ক্যাটালগ ফিড লিংক', en: 'Catalogue feed link' },
  fcFeedAdded: { bn: 'ক্যাটালগে যোগ করা', en: 'Added to the catalogue' },
  fcFeedP: {
    bn: 'কানেক্ট করার সময় লিট্রো এটা আপনার ক্যাটালগে প্রতি ঘণ্টায় পড়ার জন্য যোগ করেছে। নিজে কিছু করতে হবে না।',
    en: 'On connecting, Lytro added it to your catalogue to be read every hour. Nothing for you to do.',
  },
} as const;

export type MetaWordKey = keyof typeof WORDS;

/** One of Meta's lines in the app's language, its {{names}} filled in. */
export function mw(key: MetaWordKey, values: Record<string, string | number> = {}): string {
  const text: string = WORDS[key][currentLanguage()];
  return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const value = values[name];
    return value === undefined ? '' : String(value);
  });
}
