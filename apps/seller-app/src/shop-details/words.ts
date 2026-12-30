import { currentLanguage } from '../i18n';

/**
 * Shop details' words (E1: F-07), Bangla first: the dashboard's own (apps/dashboard/src/i18n/locales/menu and shell,
 * Shop details and its WhatsApp ask) where the web has the line, and the approved sketch's (F-07's WhatsApp card) where
 * only the app draws it. Digits stay Latin.
 */
const WORDS = {
  title: { bn: 'শপের তথ্য', en: 'Shop details' },
  loadFailed: { bn: 'শপের তথ্য লোড হয়নি', en: "The shop's details didn't load" },
  shopName: { bn: 'শপের নাম', en: 'Shop name' },
  shopLink: { bn: 'শপের লিংক', en: 'Shop link' },
  // SHOP-LINK-CHANGE-DESIGN §4 (SL-01…SL-19), the web's own words (slc-*). "লিংক একবারই ঠিক হয়; নাম বদলালেও বদলায় না।"
  // is gone: it is no longer true. Dates are written "28 Jan 2027" in both languages (shopLinkDate), digits Latin.
  linkChange: { bn: 'শপের লিংক পরিবর্তন করুন', en: 'Change the shop link' },
  linkOwnerOnly: {
    bn: 'লিংক শুধু শপের মালিক বদলাতে পারবেন।',
    en: 'Only the shop’s owner can change the link.',
  },
  linkOldUntil: {
    bn: 'পুরনো লিংক {{date}} পর্যন্ত কাজ করবে।',
    en: 'The old link works until {{date}}.',
  },
  linkTakeBack: { bn: 'ফিরিয়ে আনুন', en: 'Take it back' },
  // [ ] marks the words that open Lytro's support.
  linkNextOn: {
    bn: 'আবার বদলাতে পারবেন {{date}} থেকে; আগে দরকার হলে [লিট্রো সাপোর্টে] বলুন।',
    en: 'You can change it again from {{date}}; ask [Lytro support] if you need it sooner.',
  },
  linkUseNew: {
    bn: 'ফেসবুক পেজ, পোস্ট এবং অ্যাডে সবসময় নতুন লিংক ব্যবহার করুন।',
    en: 'Always use the new link on your Facebook page, posts and ads.',
  },
  linkNow: { bn: 'এখনকার লিংক', en: 'Current link' },
  linkName: { bn: 'লিংকের নাম', en: 'Link name' },
  linkNameHint: { bn: 'যেমন: Megh Fashion', en: 'e.g. Megh Fashion' },
  linkWill: { bn: 'লিংক হবে:', en: 'The link will be:' },
  linkTaken: { bn: 'এই নাম আরেকটা শপ নিয়ে নিয়েছে।', en: 'Another shop has taken this name.' },
  linkCanTake: { bn: 'এটা নিতে পারেন:', en: 'You can take:' },
  linkReserved: {
    bn: 'এই নামটা নেওয়া যাবে না, অন্য নাম দিন।',
    en: 'This name can’t be used; try another.',
  },
  linkShort: { bn: 'কমপক্ষে {{n}}টা অক্ষর দিন।', en: 'Use at least {{n}} letters.' },
  linkEmail: {
    bn: 'ইমেইল বা ফেসবুক লিংক নয়, শপের নাম দিন।',
    en: 'Not an email or a Facebook link; use the shop’s name.',
  },
  linkNone: { bn: 'অন্য নাম লিখুন।', en: 'Type another name.' },
  linkSame: { bn: 'এটাই এখনকার লিংক।', en: 'This is the current link.' },
  linkWaitNote: {
    bn: 'একবার বদলালে আবার বদলাতে পারবেন {{days}} দিন পর।',
    en: 'After a change, the next one can be made {{days}} days later.',
  },
  linkConfirm: { bn: 'লিংক বদলাবেন?', en: 'Change the link?' },
  linkFrom: { bn: 'এখন', en: 'Now' },
  linkTo: { bn: 'নতুন', en: 'New' },
  linkYes: { bn: 'হ্যাঁ, বদলান', en: 'Yes, change it' },
  linkBackQ: { bn: 'আগের লিংক ফিরিয়ে আনবেন?', en: 'Take the old link back?' },
  linkBackTo: { bn: 'আবার', en: 'Again' },
  linkBackYes: { bn: 'হ্যাঁ, ফিরিয়ে আনুন', en: 'Yes, take it back' },
  no: { bn: 'না', en: 'No' },
  linkChanged: { bn: 'লিংক বদলানো হয়েছে', en: 'Link changed' },
  copy: { bn: 'কপি', en: 'Copy' },
  linkFollows: { bn: 'শপের লিংকও বদলে যাবে:', en: 'The shop link changes too:' },
  linkKeep: { bn: 'পুরনো লিংকই রাখুন', en: 'Keep the current link' },
  linkFollowWait: {
    bn: 'লিংক এখন বদলাবে না, আবার বদলাতে পারবেন {{date}} থেকে।',
    en: 'The link won’t change now; you can change it again from {{date}}.',
  },
  savedLink: {
    bn: 'সেভ হয়েছে · শপের লিংক এখন {{host}}',
    en: 'Saved · the shop link is now {{host}}',
  },
  supportPhone: { bn: 'সাপোর্ট ফোন', en: 'Support phone' },
  phoneInvalid: {
    bn: 'সঠিক মোবাইল নম্বর দিন, যেমন 1711 234 567।',
    en: 'Enter a mobile number, like 1711 234 567.',
  },
  waL: { bn: 'WhatsApp নম্বর', en: 'WhatsApp number' },
  waH: {
    bn: 'স্টোরফ্রন্ট থেকে কাস্টমার এই নম্বরে WhatsApp করতে পারবে।',
    en: 'Customers can message this number on WhatsApp from your storefront.',
  },
  waE: {
    bn: '01 দিয়ে শুরু 11 সংখ্যার মোবাইল নম্বর দিন।',
    en: 'Enter an 11-digit mobile number starting with 01.',
  },
  // F-07's WhatsApp card (the sketch's own title and line around the web's question).
  waAskTitle: { bn: 'WhatsApp যোগ করুন', en: 'Add WhatsApp' },
  waAskLead: {
    bn: 'ক্রেতারা শপ থেকে সরাসরি মেসেজ দিতে পারবেন।',
    en: 'Shoppers can message you straight from the shop.',
  },
  waAskQ: { bn: 'এই নম্বরেই কি WhatsApp?', en: 'Is this number on WhatsApp?' },
  waAskYes: { bn: 'হ্যাঁ, এটাই', en: 'Yes, this one' },
  waAskOther: { bn: 'অন্য নম্বর', en: 'Another number' },
  msL: { bn: 'Messenger লিংক বা ইউজারনেম', en: 'Messenger link or username' },
  msH: {
    bn: 'যেমন: meghfashion বা m.me/meghfashion',
    en: 'For example: meghfashion or m.me/meghfashion',
  },
  msE: {
    bn: 'পেজের ইউজারনেম বা m.me লিংক দিন, যেমন m.me/meghfashion',
    en: "Enter the page's username or its m.me link, such as m.me/meghfashion.",
  },
  fbL: { bn: 'Facebook পেজের লিংক', en: 'Facebook page link' },
  fbH: { bn: 'যেমন: facebook.com/meghfashion', en: 'For example: facebook.com/meghfashion' },
  fbE: {
    bn: 'facebook.com-এর পেজ লিংক দিন, যেমন facebook.com/meghfashion',
    en: 'Enter a facebook.com page link, such as facebook.com/meghfashion.',
  },
  email: { bn: 'ইমেইল', en: 'Email' },
  streetAddress: { bn: 'শপের ঠিকানা', en: 'Shop address' },
  contact: { bn: 'যোগাযোগ', en: 'Contact' },
  contactNote: { bn: 'স্টোরফ্রন্টের ফুটারে দেখাবে।', en: 'Shown in the storefront footer.' },
  logo: { bn: 'লোগো', en: 'Logo' },
  logoNote: {
    bn: 'লোগো না থাকলে প্রথম অক্ষর দেখায়।',
    en: 'Without a logo the first letter shows.',
  },
  logoUpload: { bn: 'আপলোড', en: 'Upload' },
  logoBadType: { bn: 'JPEG, PNG বা WebP ছবি দিন।', en: 'Use a JPEG, PNG or WebP image.' },
  logoFailed: {
    bn: 'ছবিটা নেওয়া যায়নি। অন্য একটা ছবি দিয়ে আবার ট্রাই করুন।',
    en: 'The image could not be used. Try another one.',
  },
  logoSaved: { bn: 'লোগো সেভ হয়েছে', en: 'Logo saved' },
  bizType: { bn: 'কী বিক্রি করেন', en: 'What you mainly sell' },
  bizNote: {
    bn: 'নতুন প্রোডাক্টের ডিফল্ট ঠিক করে। পুরোনো প্রোডাক্ট বদলায় না।',
    en: 'Sets defaults for new products. Existing products do not change.',
  },
  save: { bn: 'সেভ করুন', en: 'Save' },
  saved: { bn: 'সেভ হয়েছে', en: 'Saved' },
  copied: { bn: 'কপি হয়েছে', en: 'Copied' },
} as const;

export type ShopWordKey = keyof typeof WORDS;

/** One of Shop details' lines in the app's language, its {{names}} filled in. */
export function sw(key: ShopWordKey, values: Record<string, string | number> = {}): string {
  const text: string = WORDS[key][currentLanguage()];
  return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const value = values[name];
    return value === undefined ? '' : String(value);
  });
}
