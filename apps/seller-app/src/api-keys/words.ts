import { currentLanguage } from '../i18n';

/**
 * F-32's words, Bangla first: the dashboard's own (apps/dashboard/src/i18n/locales/menu, `ak*`; the developer docs
 * card's from views/settings/developers/words.ts) where the web has the line, and the app's own where only it draws
 * one. Digits stay Latin.
 */
const WORDS = {
  title: { bn: 'API কী', en: 'API keys' },
  lead: {
    bn: 'নিজের ওয়েবসাইট বা অ্যাপ Lytro-র সাথে যুক্ত করার কী (api.lytro.app/v1)। একসাথে সর্বোচ্চ 20টি চালু রাখা যায়।',
    en: 'Keys that connect your own website or app to Lytro (api.lytro.app/v1). Up to 20 at a time.',
  },
  docsTitle: { bn: 'ডেভেলপার ডকস', en: 'Developer docs' },
  docsBody: {
    bn: 'প্রতিটি রুটের রিকোয়েস্ট আর রেসপন্সের নমুনা, curl আর JavaScript-এ।',
    en: 'Every route with a sample request and response, in curl and JavaScript.',
  },
  newKey: { bn: 'নতুন কী', en: 'New key' },
  create: { bn: 'কী তৈরি', en: 'Create key' },
  name: { bn: 'নাম', en: 'Name' },
  namePh: { bn: 'যেমন: ওয়েবসাইট', en: 'e.g. Website' },
  sites: { bn: 'ওয়েবসাইট (অরিজিন)', en: 'Websites (origins)' },
  sitesHelp: {
    bn: 'https:// সহ পুরো ঠিকানা দিন, সর্বোচ্চ 10টি। ব্রাউজারে কী শুধু এই সাইটগুলো থেকেই কাজ করবে।',
    en: 'Full addresses with https://, up to 10. In a browser the key works only on these sites.',
  },
  expiry: { bn: 'মেয়াদ (অপশনাল)', en: 'Expires (optional)' },
  noExpiry: { bn: 'মেয়াদ নেই', en: 'Never expires' },
  // The app's own: the expiry's calendar (the web's is the browser's date field).
  pickDay: { bn: 'এই দিন', en: 'This day' },
  createdTitle: { bn: 'কী তৈরি হয়েছে — এখনই কপি করুন', en: 'Key made: copy it now' },
  createdLead: {
    bn: 'এই একবারই দেখানো হবে। হারালে নতুন কী বানিয়ে পুরোনোটা ক্যানসেল করুন।',
    en: 'Shown this one time only. If it is lost, make a new key and revoke this one.',
  },
  copy: { bn: 'কপি', en: 'Copy' },
  copied: { bn: 'কপি হয়েছে', en: 'Copied' },
  done: { bn: 'ঠিক আছে', en: 'Done' },
  editTitle: { bn: 'কী এডিট', en: 'Edit key' },
  valueNever: {
    bn: 'কী-টা আর দেখানো হবে না; দরকার হলে নতুন কী বানান।',
    en: 'The key value is never shown again; make a new key if you need one.',
  },
  save: { bn: 'সেভ করুন', en: 'Save' },
  saved: { bn: 'সেভ হয়েছে', en: 'Saved' },
  revoke: { bn: 'ক্যানসেল', en: 'Revoke' },
  revokeTitle: { bn: 'এই কী ক্যানসেল করবেন?', en: 'Revoke this key?' },
  revokeCons: {
    bn: 'কী-টা সাথে সাথে বন্ধ হবে, তাই যে সাইট এটা ব্যবহার করে সেটা কাজ করবে না। আগে নতুন কী বসান; দুটো একসাথে চলতে পারে।',
    en: 'It stops working at once; a site using it breaks. Put the new key in first; two can run together.',
  },
  revoked: { bn: 'ক্যানসেলড', en: 'Revoked' },
  revokedToast: { bn: 'কী ক্যানসেল হয়েছে', en: 'Key revoked' },
  storefront: { bn: 'Lytro স্টোরফ্রন্ট', en: 'Lytro storefront' },
  lytros: { bn: 'Lytro-র', en: "Lytro's" },
  storefrontNote: {
    bn: 'প্রথম কী-টা আপনার স্টোরফ্রন্টের, তাই এটা বদলানো বা ক্যানসেল করা যায় না। এটা আপনার 20টার মধ্যে পড়ে না, তবে এর রিকোয়েস্ট ইউজেজে গোনা হয়।',
    en: "The first key runs your storefront, so it can't be changed or revoked. It isn't one of your 20, but its requests count in your usage.",
  },
  empty: {
    bn: 'এখনো কোনো API কী নেই। নিজের ওয়েবসাইট বা অ্যাপের জন্য প্রথম কী তৈরি করুন।',
    en: 'No API keys yet. Make the first for your own website or app.',
  },
  noOwnKey: {
    bn: 'আপনার নিজের ওয়েবসাইট বা অ্যাপের জন্য এখনও কোনো কী নেই।',
    en: 'No key yet for your own website or app.',
  },
  limit: { bn: 'এই সাইকেলে {{requests}} রিকোয়েস্ট', en: '{{requests}} requests this cycle' },
  never: { bn: 'কখনো ব্যবহার হয়নি', en: 'never used' },
  justNow: { bn: 'এইমাত্র', en: 'just now' },
  hours: { bn: '{{count}} ঘণ্টা আগে', en: '{{count}} h' },
  lastUsed: { bn: 'শেষ ব্যবহার {{when}}', en: 'last used {{when}}' },
  expires: { bn: 'মেয়াদ {{date}}', en: 'Expires {{date}}' },
  // The app's own.
  loadFailed: { bn: 'API কী লোড হয়নি', en: "The API keys didn't load" },
} as const;

export type ApiKeyWordKey = keyof typeof WORDS;

/** One of F-32's lines in the app's language, its {{names}} filled in. */
export function kw(key: ApiKeyWordKey, values: Record<string, string | number> = {}): string {
  const text: string = WORDS[key][currentLanguage()];
  return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const value = values[name];
    return value === undefined ? '' : String(value);
  });
}
