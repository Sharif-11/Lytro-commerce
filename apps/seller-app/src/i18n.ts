import { useSyncExternalStore } from 'react';

/**
 * Bangla first, English on the switch (SELLER-APP-PLAN SA-11). The app opens in Bangla whatever the phone's language,
 * and the EN chip on the sign-in screens (sketch O-01) turns English on; the choice is kept. The words are the web's
 * own where the dashboard has them (apps/dashboard/src/i18n/locales/onboarding) and the sketch's where it draws
 * different ones, so a seller reads the same thing in both. Digits stay Latin, as the sketch draws them.
 */
const WORDS = {
  brand: { bn: 'লিট্রো', en: 'Lytro' },
  brandLine: { bn: 'আপনার শপ, আপনার হাতে', en: 'Your shop, in your hand' },
  languageChip: { bn: 'EN', en: 'বাং' },
  languageChipLabel: { bn: 'Switch to English', en: 'বাংলায় দেখুন' },
  back: { bn: 'পেছনে', en: 'Back' },
  // O-01b (SELLER-APP-DESIGN §3.6): the words over the phone box, and the sample order on the photos.
  welcomeHead: {
    bn: 'ফেসবুকের অর্ডার,\nএক জায়গায়, ঝামেলা ছাড়া',
    en: 'Facebook orders,\nin one place, no hassle.',
  },
  welcomeLine: {
    bn: 'অর্ডার, কুরিয়ার, পেমেন্ট আর শপের লিংক, সব এই অ্যাপে।',
    en: 'Orders, couriers, payments and your shop link, all in this app.',
  },
  sampleOrder: { bn: 'নতুন অর্ডার · এইমাত্র', en: 'New order · just now' },
  sampleCustomer: { bn: 'রুমানা', en: 'Rumana' },
  // O-01d: the web's own words (onboarding google, facebook, or) and the sketch's line over the phone.
  google: { bn: 'গুগল দিয়ে চালিয়ে যান', en: 'Continue with Google' },
  facebook: { bn: 'ফেসবুক দিয়ে চালিয়ে যান', en: 'Continue with Facebook' },
  or: { bn: 'অথবা', en: 'or' },
  orPhone: { bn: 'অথবা ফোন নম্বর দিয়ে', en: 'or with your phone number' },
  // The server's GoogleSignInNotConfirmed, for Google's sheet failing before the server is asked.
  googleNotConfirmed: {
    bn: 'গুগল আপনার লগইন কনফার্ম করেনি।',
    en: 'Google did not confirm your sign-in.',
  },
  phone: { bn: 'ফোন নম্বর', en: 'Phone number' },
  goOn: { bn: 'এগিয়ে যান', en: 'Continue' },
  usePassword: { bn: 'পাসওয়ার্ড দিয়ে লগইন করুন', en: 'Use a password instead' },
  terms: {
    bn: 'আমি <terms>টার্মস</terms> আর <privacy>প্রাইভেসি পলিসি</privacy> মেনে নিচ্ছি।',
    en: 'I accept the <terms>Terms</terms> and the <privacy>Privacy policy</privacy>.',
  },
  termsNeeded: {
    bn: 'চালিয়ে যেতে টার্মস আর প্রাইভেসি পলিসিতে টিক দিন।',
    en: 'Tick the terms and the privacy policy to continue.',
  },
  staffLink: { bn: 'স্টাফ? এখানে লগইন করুন', en: 'Staff? Sign in here' },
  badPhone: {
    bn: 'সঠিক বাংলাদেশী মোবাইল নম্বর দিন',
    en: 'Enter a valid Bangladeshi mobile number',
  },
  codeTitle: { bn: 'আপনার নম্বর ভেরিফাই করুন', en: 'Verify your number' },
  codeLead: {
    bn: '{{phone}} নম্বরে 6 সংখ্যার একটি কোড পাঠানো হয়েছে',
    en: 'A 6-digit code was sent to {{phone}}',
  },
  codeValid: {
    bn: 'কোডটি {{minutes}} মিনিট পর্যন্ত কাজ করবে।',
    en: 'The code works for {{minutes}} minutes.',
  },
  codeExpired: {
    bn: 'কোডের মেয়াদ শেষ হয়ে গেছে। নতুন কোড নিন।',
    en: 'This code has expired. Request a new one.',
  },
  resendIn: { bn: '{{s}} সেকেন্ড পর আবার পাঠানো যাবে', en: 'Resend in {{s}} seconds' },
  resend: { bn: 'আবার কোড পাঠান', en: 'Send the code again' },
  otherNumber: { bn: 'অন্য নম্বর দিন', en: 'Use a different number' },
  signIn: { bn: 'লগইন করুন', en: 'Sign in' },
  passwordTitle: { bn: 'পাসওয়ার্ড দিয়ে লগইন', en: 'Sign in with a password' },
  passwordLead: { bn: 'ফোন নম্বর আর পাসওয়ার্ড দিন', en: 'Enter your phone number and password' },
  password: { bn: 'পাসওয়ার্ড', en: 'Password' },
  forgotPassword: { bn: 'পাসওয়ার্ড ভুলে গেছেন?', en: 'Forgot your password?' },
  useCode: { bn: 'কোড দিয়ে লগইন', en: 'Use a code instead' },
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
  // PL-16 (PLAY-RELEASE-PLAN §2): the Play copy updates from its own listing.
  updateLeadPlay: {
    bn: 'লিট্রোর এই সংস্করণ আর চলে না। Play Store থেকে নতুন সংস্করণ নিয়ে আবার খুলুন।',
    en: 'This version of Lytro no longer works. Get the new one from the Play Store and open it again.',
  },
  update: { bn: 'আপডেট করুন', en: 'Update' },
  pickShop: { bn: 'কোন শপে যাবেন?', en: 'Which shop?' },
  owner: { bn: 'মালিক', en: 'Owner' },
  staff: { bn: 'স্টাফ', en: 'Staff' },
  // E2: the rest of sign-in (G-34, G-35, C-06, G-36, C-08, C-09, C-10), the web's onboarding words.
  staffTitle: { bn: 'স্টাফ লগইন', en: 'Staff sign-in' },
  staffLead: {
    bn: 'শপের মালিক যে ফোন নম্বর আর পাসওয়ার্ড দিয়েছেন, সেটা দিয়ে লগইন করুন।',
    en: "Sign in with the phone number and password the shop's owner gave you.",
  },
  staffForgot: {
    bn: 'পাসওয়ার্ড ভুলে গেলে মালিককে বলুন, তিনি নতুন করে দিতে পারবেন।',
    en: 'If you forget the password, ask the owner; they can set a new one.',
  },
  newPasswordTitle: { bn: 'নতুন পাসওয়ার্ড দিন', en: 'Choose a new password' },
  staffPasswordLead: {
    bn: 'শপের মালিক আপনাকে একটা অস্থায়ী পাসওয়ার্ড দিয়েছেন। চালিয়ে যেতে নিজের পাসওয়ার্ড সেট করুন।',
    en: 'Your shop’s owner gave you a temporary password. Choose your own to continue.',
  },
  newPasswordLead: {
    bn: 'এগিয়ে যেতে একটা নতুন পাসওয়ার্ড লাগবে।',
    en: 'A new password is needed to continue.',
  },
  newPassword: { bn: 'নতুন পাসওয়ার্ড', en: 'New password' },
  savePassword: { bn: 'পাসওয়ার্ড সেভ করুন', en: 'Save password' },
  rulesNotMet: {
    bn: 'পাসওয়ার্ডটা নিয়ম অনুযায়ী হয়নি।',
    en: 'The password does not meet the rules.',
  },
  ruleLength: { bn: '{{min}} থেকে {{max}} অক্ষর', en: '{{min}} to {{max}} characters' },
  ruleDigit: { bn: 'অন্তত একটা সংখ্যা', en: 'At least one digit' },
  ruleNotPhone: { bn: 'আপনার ফোন নম্বর নয়', en: 'Not your phone number' },
  resetBar: { bn: 'পাসওয়ার্ড রিসেট', en: 'Password reset' },
  resetTitle: { bn: 'পাসওয়ার্ড রিসেট করুন', en: 'Reset your password' },
  resetLead: {
    bn: 'আপনার ফোন নম্বর দিন, একটা রিসেট কোড পাঠানো হবে।',
    en: 'Enter your phone number and we send a reset code.',
  },
  resetSend: { bn: 'রিসেট কোড পাঠান', en: 'Send the reset code' },
  resetSame: {
    bn: 'এই নম্বরে অ্যাকাউন্ট থাকলে কোড চলে যাবে। কোড না এলে নম্বরটা আবার দেখুন।',
    en: 'If the number has an account, a code is on its way. If none arrives, check the number.',
  },
  resetCode: { bn: 'রিসেট কোড দিন', en: 'Enter the reset code' },
  takeTitle: { bn: 'Lytro আপনার জন্য এই শপ সাজিয়েছে', en: 'Lytro set this shop up for you' },
  takeLead: {
    bn: 'আপনার ফেসবুক পেজের প্রোডাক্ট দিয়ে। দেখে নিন, তারপর শপটা আপনার।',
    en: 'With the products from your Facebook page. Have a look, then it is yours.',
  },
  takeReady: { bn: 'তৈরি আছে', en: 'Ready' },
  takeProducts: {
    bn: '{{count}}টি প্রোডাক্ট, ছবি, দাম, সাইজ আর স্টকসহ',
    en: '{{count}} products with photos, prices, sizes and stock',
  },
  takeProductsOne: {
    bn: '{{count}}টি প্রোডাক্ট, ছবি, দাম, সাইজ আর স্টকসহ',
    en: '{{count}} product with photos, prices, sizes and stock',
  },
  takeCategories: { bn: '{{count}}টি ক্যাটাগরি', en: '{{count}} categories' },
  takeCategoriesOne: { bn: '{{count}}টি ক্যাটাগরি', en: '{{count}} category' },
  takeDesign: { bn: 'শপের ডিজাইন আর লোগো', en: 'The shop’s design and logo' },
  takeDelivery: { bn: 'ডেলিভারি চার্জ', en: 'Delivery charges' },
  takeYours: { bn: 'যা শুধু আপনি দেবেন', en: 'Only you add' },
  takeWallet: {
    bn: 'বিকাশ/নগদ নম্বর, যেখানে টাকা আসবে',
    en: 'Your bKash/Nagad number, where money arrives',
  },
  takeCourier: { bn: 'কুরিয়ার সংযোগ', en: 'Your courier' },
  takeStart: { bn: 'শুরু করুন', en: 'Get started' },
  takeTermsTitle: { bn: 'শপটা আপনার করে নিন', en: 'Make the shop yours' },
  takeTermsLead: {
    bn: 'নিজের পাসওয়ার্ড দিন; Lytro-র দেওয়া অস্থায়ী পাসওয়ার্ড আর কাজ করবে না।',
    en: 'Set your own password; the temporary one Lytro gave you stops working.',
  },
  takeTerms: {
    bn: 'আমি Lytro-র <terms>শর্তাবলি</terms> আর <privacy>প্রাইভেসি পলিসি</privacy> মেনে নিচ্ছি',
    en: 'I accept Lytro’s <terms>terms</terms> and <privacy>privacy policy</privacy>',
  },
  takeTermsNote: {
    bn: 'অ্যাকাউন্ট খোলার সময় যেভাবে নেওয়া হয়, এখানেও তাই রেকর্ড হবে।',
    en: 'Recorded exactly as at sign-up.',
  },
  takeShop: { bn: 'শপ নিন, অর্ডার নেওয়া শুরু করুন', en: 'Take the shop and start taking orders' },
  opening: { bn: 'আপনার শপ খোলা হচ্ছে…', en: 'Opening your shop…' },
} as const;

export type WordKey = keyof typeof WORDS;
export type Language = 'bn' | 'en';

export const LANGUAGES: readonly Language[] = ['bn', 'en'];

/** The app's words in one language, with the language kept and its changes heard by the screens that show words. */
export class Words {
  private language: Language = 'bn';
  private readonly listeners = new Set<() => void>();

  current(): Language {
    return this.language;
  }

  set(next: Language): void {
    if (next === this.language) return;
    this.language = next;
    this.listeners.forEach((listener) => {
      listener();
    });
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  t(key: WordKey, values: Record<string, string | number> = {}): string {
    return Object.entries(values).reduce<string>(
      (text, [name, value]) => text.replace(`{{${name}}}`, String(value)),
      WORDS[key][this.language],
    );
  }
}

export const words = new Words();

/** The language shown now (for words the app passes on: the API's language, the tabs' names). */
export function currentLanguage(): Language {
  return words.current();
}

export function t(key: WordKey, values: Record<string, string | number> = {}): string {
  return words.t(key, values);
}

/** The language shown, re-rendering the caller when the EN chip changes it. */
export function useLanguage(): Language {
  return useSyncExternalStore(
    (listener) => words.subscribe(listener),
    () => words.current(),
  );
}

/** A piece of a sentence that has links in it, e.g. the terms line: plain text, or the text of a named link. */
export interface RichPart {
  text: string;
  link: string | null;
}

/** The parts of words marked like the web's (`<terms>টার্মস</terms>`), in order. */
export function richParts(text: string): RichPart[] {
  const parts: RichPart[] = [];
  const tag = /<([a-z]+)>(.*?)<\/\1>/g;
  let at = 0;
  for (let match = tag.exec(text); match !== null; match = tag.exec(text)) {
    if (match.index > at) parts.push({ text: text.slice(at, match.index), link: null });
    parts.push({ text: match[2] ?? '', link: match[1] ?? null });
    at = match.index + match[0].length;
  }
  if (at < text.length) parts.push({ text: text.slice(at), link: null });
  return parts;
}
