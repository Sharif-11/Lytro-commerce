import { getLocales } from 'expo-localization';

/**
 * Bangla first, English on the switch (SELLER-APP-PLAN SA-11): the web's own words where the dashboard has them, so a
 * seller reads the same thing in both. Digits stay Latin, as the sketch draws them.
 */
const WORDS = {
  welcome: { bn: 'লিট্রোতে স্বাগতম', en: 'Welcome to Lytro' },
  welcomeLead: {
    bn: 'চালিয়ে যেতে আপনার ফোন নম্বর দিন।',
    en: 'Enter your phone number to continue.',
  },
  phone: { bn: 'ফোন নম্বর', en: 'Phone number' },
  goOn: { bn: 'এগিয়ে যান', en: 'Continue' },
  withPassword: { bn: 'পাসওয়ার্ড দিয়ে লগইন করুন', en: 'Sign in with a password' },
  withCode: { bn: 'কোড দিয়ে লগইন করুন', en: 'Sign in with a code' },
  terms: {
    bn: 'এগিয়ে গেলে আপনি লিট্রোর টার্মস আর প্রাইভেসি পলিসি মেনে নিচ্ছেন।',
    en: "By continuing you accept Lytro's terms and privacy policy.",
  },
  badPhone: {
    bn: 'সঠিক ফোন নম্বর দিন, যেমন 01711234567',
    en: 'Enter a valid number, like 01711234567',
  },
  codeTitle: { bn: 'কোড দিন', en: 'Enter the code' },
  codeLead: { bn: 'এই নম্বরে একটা কোড পাঠানো হয়েছে:', en: 'We texted a code to' },
  code: { bn: 'কোড', en: 'Code' },
  resendIn: { bn: 'আবার পাঠানো যাবে {{s}} সেকেন্ড পর', en: 'Resend in {{s}} s' },
  resend: { bn: 'কোড আবার পাঠান', en: 'Resend the code' },
  password: { bn: 'পাসওয়ার্ড', en: 'Password' },
  signIn: { bn: 'লগইন করুন', en: 'Sign in' },
  humanCheck: { bn: 'একটু অপেক্ষা করুন…', en: 'One moment…' },
  offline: {
    bn: 'ইন্টারনেট নেই। সংযোগ এলে আবার চেষ্টা করুন।',
    en: 'No internet. Try again once you are back online.',
  },
  wrong: {
    bn: 'কিছু একটা ঠিকমতো হয়নি। আবার চেষ্টা করুন।',
    en: 'Something went wrong. Please try again.',
  },
  notifyTitle: { bn: 'অর্ডার এলেই ফোনে জানুন', en: 'Hear about every order' },
  notifyLead: {
    bn: 'নতুন অর্ডার এলে ফোনে নোটিফিকেশন আসবে, অ্যাপ বন্ধ থাকলেও।',
    en: 'A new order comes to your phone as a notification, even with the app closed.',
  },
  turnOn: { bn: 'চালু করুন', en: 'Turn on' },
  later: { bn: 'পরে করব', en: 'Later' },
  updateTitle: { bn: 'অ্যাপটা আপডেট করুন', en: 'Update the app' },
  updateLead: {
    bn: 'লিট্রোর এই সংস্করণ আর চলে না। নতুন সংস্করণ নিয়ে আবার খুলুন।',
    en: 'This version of Lytro no longer works. Get the new one and open it again.',
  },
  update: { bn: 'আপডেট করুন', en: 'Update' },
  pickShop: { bn: 'কোন শপ খুলবেন?', en: 'Which shop?' },
  owner: { bn: 'মালিক', en: 'Owner' },
  staff: { bn: 'স্টাফ', en: 'Staff' },
} as const;

export type WordKey = keyof typeof WORDS;
export type Language = 'bn' | 'en';

let language: Language = getLocales()[0].languageCode === 'en' ? 'en' : 'bn';

export function currentLanguage(): Language {
  return language;
}

export function setLanguage(next: Language): void {
  language = next;
}

export function t(key: WordKey, values: Record<string, string | number> = {}): string {
  return Object.entries(values).reduce<string>(
    (text, [name, value]) => text.replace(`{{${name}}}`, String(value)),
    WORDS[key][language],
  );
}
