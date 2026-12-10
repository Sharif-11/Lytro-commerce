import { currentLanguage } from '../i18n';

/**
 * Settings › Tax's words (F-17), Bangla first: the dashboard's own (apps/dashboard/src/i18n/locales/menu, `tax*`,
 * `sTax`), and the sketch's group heading. Digits stay Latin.
 */
const WORDS = {
  title: { bn: 'ট্যাক্স', en: 'Tax' },
  classes: { bn: 'ট্যাক্স ক্লাস', en: 'Tax classes' },
  add: { bn: 'ক্লাস যোগ করুন', en: 'Add a class' },
  lead: {
    bn: 'ট্যাক্স ক্লাস ঠিক করে দামের মধ্যে কতটা ট্যাক্স। মোট দাম বদলায় না।',
    en: 'A class sets how much of a price is tax. Totals never change.',
  },
  empty: {
    bn: 'কোনো ট্যাক্স ক্লাস নেই, তাই দামে ট্যাক্স ধরা হয় না। VAT নিলে একটা ক্লাস যোগ করুন।',
    en: 'No tax classes, so prices carry no tax. Add a class if you charge VAT.',
  },
  defaultTag: { bn: 'ডিফল্ট', en: 'Default' },
  defaultT: { bn: 'নতুন প্রোডাক্ট যে ক্লাস নিয়ে শুরু হবে', en: 'New products start with' },
  none: { bn: 'ট্যাক্স নেই', en: 'No tax' },
  newT: { bn: 'নতুন ট্যাক্স ক্লাস', en: 'New tax class' },
  name: { bn: 'নাম', en: 'Name' },
  namePh: { bn: 'যেমন: VAT 15%', en: 'Like: VAT 15%' },
  rate: { bn: 'রেট', en: 'Rate' },
  rateHelp: { bn: '0 থেকে 100, দুই দশমিক পর্যন্ত', en: '0 to 100, up to two decimals' },
  rateChange: {
    bn: 'রেট বদলালে নতুন অর্ডারে লাগবে; আগের অর্ডার যেমন আছে থাকবে।',
    en: 'A new rate applies to new orders; past orders keep theirs.',
  },
  makeDefault: { bn: 'নতুন প্রোডাক্টের ডিফল্ট করুন', en: 'Make it the default for new products' },
  saved: { bn: '{{name}} সেভ হয়েছে', en: '{{name}} saved' },
  deleted: { bn: '{{name}} ডিলিট হয়েছে', en: '{{name}} deleted' },
  inUseT: { bn: '{{name}} ডিলিট করা যাবে না', en: "{{name}} can't be deleted" },
  inUseP: {
    bn: 'কিছু প্রোডাক্ট এই ক্লাসে আছে। আগে সেগুলো অন্য ক্লাসে নিন। আগের অর্ডারে রেট যেমন ছিল থাকবে।',
    en: 'Some products use this class. Move them to another class first. Past orders keep their rate.',
  },
  ok: { bn: 'ঠিক আছে', en: 'OK' },
  delete: { bn: 'ডিলিট', en: 'Delete' },
  // The polish: deleting a class asks first.
  deleteT: { bn: '{{name}} ডিলিট করবেন?', en: 'Delete {{name}}?' },
  deleteP: {
    bn: 'এটা আর ফেরত আনা যাবে না। আগের অর্ডারে রেট যেমন ছিল থাকবে।',
    en: "It can't be brought back. Past orders keep their rate.",
  },
  deleteBtn: { bn: 'ডিলিট করুন', en: 'Delete' },
  cancel: { bn: 'ক্যানসেল', en: 'Cancel' },
  save: { bn: 'সেভ করুন', en: 'Save' },
  loadFailed: { bn: 'ট্যাক্স ক্লাস লোড হয়নি', en: "The tax classes didn't load" },
} as const;

export type TaxWordKey = keyof typeof WORDS;

/** One of the tax page's lines in the app's language, its {{names}} filled in. */
export function tw(key: TaxWordKey, values: Record<string, string | number> = {}): string {
  const text: string = WORDS[key][currentLanguage()];
  return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const value = values[name];
    return value === undefined ? '' : String(value);
  });
}
