import { currentLanguage } from '../i18n';

/**
 * The fake-order check's words (E1: F-16, the web's settings/fraud-checks), Bangla first: the dashboard's own
 * (apps/dashboard/src/i18n/locales/menu `p37Fr*`, shell `sFraud`). Digits stay Latin.
 */
const WORDS = {
  title: { bn: 'ফেক অর্ডার চেক', en: 'Fake order check' },
  p37FrRuleLead: {
    bn: 'অর্ডারের ফোন নম্বর চেক হয় Steadfast-এর রেকর্ড আর আপনার শপের আগের অর্ডার দেখে: অর্ডারের পেজে “এই নম্বর চেক করুন” চাপলে। চাইলে নতুন COD অর্ডার নিজে থেকেও চেক করাতে পারেন। অর্ডার কখনো আটকায় না।',
    en: "An order's phone is checked against Steadfast's record and your shop's own orders when you tap “Check this number” on the order. You can also have every new COD order checked by itself. The order is never held up.",
  },
  p37FrRuleRo: {
    bn: 'এই নিয়ম বদলাতে পারেন মালিক বা অনুমতি পাওয়া স্টাফ।',
    en: 'The owner, or staff allowed to, can change this rule.',
  },
  p37FrRuleOn: { bn: 'প্রতিটি নতুন COD অর্ডার চেক করুন', en: 'Check every new COD order' },
  p37FrRuleOnD: {
    bn: 'সব ডেলিভারি অর্ডার চেক হয়; টেকঅ্যাওয়ে আর ডাইন-ইন হয় না।',
    en: "Every delivery order; takeaway and dine-in aren't checked.",
  },
  p37FrRuleMin: { bn: 'যত টাকা থেকে চেক হবে (অপশনাল)', en: 'Only from this amount (optional)' },
  p37FrRuleMinD: { bn: 'খালি রাখলে সব অর্ডার চেক হবে।', en: 'Leave it empty to check every one.' },
  p37FrRuleOffD: {
    bn: 'বন্ধ থাকলে অর্ডারের পেজ থেকে হাতে চেক করা যায়।',
    en: "While it's off, check by hand from the order's page.",
  },
  p37FrSources: { bn: 'সংখ্যা কোথা থেকে আসে', en: 'Where the figures come from' },
  p37FrSrcSf: { bn: 'Steadfast', en: 'Steadfast' },
  p37FrSrcSfNo: { bn: 'কানেক্ট করা নেই', en: 'Not connected' },
  p37FrSrcSfD: { bn: 'আপনার নিজের Steadfast কী দিয়ে', en: 'With your own Steadfast keys' },
  p37FrSrcOwn: { bn: 'আপনার শপের আগের অর্ডার', en: "Your shop's past orders" },
  p37FrSrcOwnD: { bn: 'সবসময়, কোনো খরচ ছাড়া', en: 'Always, at no cost' },
  p37FrCostD: { bn: 'এখন প্রতিটি চেক ফ্রি।', en: 'Each check is free for now.' },
  p37FrCostRate: {
    bn: 'প্রতিটি চেকে ক্রেডিট থেকে {{c}} কাটে, শুধু Steadfast উত্তর দিলে।',
    en: 'Each check costs {{c}} from your credits, only when Steadfast answers.',
  },
  p37FrRuleSaved: {
    bn: 'অটোমেটিক চেকের সেটিংস সেভ হয়েছে।',
    en: 'Automatic check settings saved.',
  },
  p37FrRuleMinBad: {
    bn: '৳0-এর বেশি একটা অ্যামাউন্ট লিখুন, অথবা খালি রাখুন।',
    en: 'Type an amount above ৳0, or leave it empty.',
  },
  p37On: { bn: 'চালু', en: 'Active' },
  p37Off: { bn: 'বন্ধ', en: 'Off' },
  p37RepCost: { bn: 'খরচ', en: 'Cost' },
  p37Connect: { bn: 'কানেক্ট করুন', en: 'Connect' },
  p37Connected: { bn: 'কানেক্টেড', en: 'Connected' },
  p37EveryOrder: { bn: 'সব অর্ডার', en: 'Every order' },
  save: { bn: 'সেভ করুন', en: 'Save' },
  loadFailed: { bn: 'সেটিংস লোড হয়নি', en: "The settings didn't load" },
} as const;

export type FraudRuleWordKey = keyof typeof WORDS;

/** One of the rule's lines in the app's language, its {{names}} filled in. */
export function frw(key: FraudRuleWordKey, values: Record<string, string | number> = {}): string {
  const text: string = WORDS[key][currentLanguage()];
  return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const value = values[name];
    return value === undefined ? '' : String(value);
  });
}
