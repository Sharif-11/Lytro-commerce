import { currentLanguage } from '../i18n';

/**
 * The account's words (E1: F-36, O-26, O-27), Bangla first. They are the dashboard's own (apps/dashboard/src/i18n/
 * locales/menu `id*`, `pw*`, `p37Lang*`, `acStaff*`; onboarding `r1`…`r3`; home `ckPhoneAdded`; orders `ok`) where
 * the web has the line, and the approved sketch's (O-26's lead and password row) where only the app draws it. Digits
 * stay Latin.
 */
const WORDS = {
  title: { bn: 'অ্যাকাউন্ট', en: 'Account' },
  // F-36's rows
  password: { bn: 'পাসওয়ার্ড', en: 'Password' },
  passwordSet: { bn: 'দেওয়া আছে · বদলান', en: 'Set · change it' },
  passwordNone: {
    bn: 'দেওয়া নেই · ফোন যোগ করলে পাসওয়ার্ড দিয়েও লগইন হবে',
    en: 'Not set · add a phone to sign in with a password too',
  },
  identities: { bn: 'লগইনের উপায়', en: 'Ways to sign in' },
  language: { bn: 'ভাষা', en: 'Language' },
  bangla: { bn: 'বাংলা', en: 'বাংলা' },
  english: { bn: 'English', en: 'English' },
  langHint: { bn: 'ইমেইল আর পুশ এই ভাষায় আসবে।', en: 'Email and push come in this language.' },
  langSavedBn: {
    bn: 'সেভ হয়েছে: ইমেইল আর পুশ এখন থেকে বাংলায়',
    en: 'Saved: email and push now come in Bangla',
  },
  langSavedEn: {
    bn: 'সেভ হয়েছে: ইমেইল আর পুশ এখন থেকে ইংরেজিতে',
    en: 'Saved: email and push now come in English',
  },
  signOut: { bn: 'লগআউট', en: 'Sign out' },
  // The polish (F-36): the person's own name, and signing every other device out.
  name: { bn: 'নাম', en: 'Name' },
  nameTitle: { bn: 'নাম বদলান', en: 'Change your name' },
  yourName: { bn: 'আপনার নাম', en: 'Your name' },
  save: { bn: 'সেভ করুন', en: 'Save' },
  nameSaved: { bn: 'নাম সেভ হয়েছে', en: 'Name saved' },
  outEverywhere: { bn: 'সব ডিভাইস থেকে লগআউট', en: 'Sign out on every device' },
  outTitle: { bn: 'সব ডিভাইস থেকে লগআউট করবেন?', en: 'Sign out on every device?' },
  outCons: {
    bn: 'এই ফোন ছাড়া আর যেসব ফোন বা ব্রাউজারে আপনার অ্যাকাউন্ট খোলা আছে, সবখান থেকে লগআউট হবে। সেগুলোতে আর অর্ডারের নোটিফিকেশনও যাবে না।',
    en: 'Every other phone or browser your account is open on signs out, and stops getting order alerts. This phone stays signed in.',
  },
  outBtn: { bn: 'লগআউট করুন', en: 'Sign out' },
  cancel: { bn: 'ক্যানসেল', en: 'Cancel' },
  outDone: { bn: 'অন্য সব ডিভাইস থেকে লগআউট হয়েছে', en: 'Signed out on every other device' },
  staffTitle: { bn: '{{shop}}-এ স্টাফ হিসেবে লগইন', en: 'Signed in as staff of {{shop}}' },
  staffNote: {
    bn: 'শপের দেওয়া পাসওয়ার্ড দিয়ে লগইন করেছেন। ইমেইল বা Google যোগ করতে, বা নিজের শপ খুলতে, নিজের ফোন দিয়ে লগইন করুন।',
    en: 'You signed in with the password the shop gave you. To add an email or Google, or to open a shop of your own, sign in with your own phone.',
  },
  loadFailed: { bn: 'অ্যাকাউন্ট লোড হয়নি', en: "The account didn't load" },

  // O-26: the ways to sign in
  waysLead: {
    bn: 'এর যেকোনোটা দিয়ে লগইন করা যায়। অন্তত একটা থাকতেই হবে।',
    en: 'You can sign in with any of these. At least one must stay.',
  },
  phone: { bn: 'ফোন', en: 'Phone' },
  phoneNumber: { bn: 'ফোন নম্বর', en: 'Phone number' },
  phoneTitle: { bn: 'ফোন নম্বর দিন', en: 'Add a phone number' },
  email: { bn: 'ইমেইল', en: 'Email' },
  google: { bn: 'Google', en: 'Google' },
  facebook: { bn: 'Facebook', en: 'Facebook' },
  none: { bn: 'নেই', en: 'None' },
  notConnected: { bn: 'কানেক্ট করা নেই', en: 'Not connected' },
  add: { bn: 'যোগ করুন', en: 'Add' },
  addEmail: { bn: 'ইমেইল যোগ', en: 'Add email' },
  connect: { bn: 'কানেক্ট', en: 'Connect' },
  connected: { bn: '{{provider}} কানেক্ট হয়েছে', en: '{{provider}} connected' },
  remove: { bn: 'সরান', en: 'Remove' },
  keep: { bn: 'রাখুন', en: 'Keep it' },
  recoveryNote: {
    bn: 'পাসওয়ার্ড ভুলে গেলে এই ফোনে কোড যাবে।',
    en: 'If you forget the password, a code goes to this phone.',
  },
  removeTitle: { bn: '{{provider}} সরাবেন?', en: 'Remove {{provider}}?' },
  removeCons: {
    bn: 'এরপর {{provider}} দিয়ে লগইন করা যাবে না। ফোন আর অন্য উপায়গুলো থাকছে; শপের কিছুই বদলাবে না।',
    en: 'You will no longer sign in with {{provider}}. The phone and the other ways stay; nothing in the shop changes.',
  },
  removed: { bn: '{{provider}} সরানো হয়েছে', en: '{{provider}} removed' },
  // O-27
  lastTitle: { bn: 'এটাই লগইনের একমাত্র উপায়', en: 'This is the only way to sign in' },
  lastCons: {
    bn: 'আগে একটা ফোন, ইমেইল বা Google যোগ করুন, তারপর এটা সরাতে পারবেন।',
    en: 'Add a phone, an email or Google first, then you can remove this one.',
  },
  addFirst: { bn: 'আগে আরেকটা যোগ করুন', en: 'Add another first' },
  ok: { bn: 'ঠিক আছে', en: 'OK' },
  phoneAdded: {
    bn: 'ফোন নম্বর যোগ হয়েছে। নতুন অর্ডারের SMS এই নম্বরে যাবে।',
    en: 'Phone number added. New-order SMS goes to it.',
  },
  phoneAddedStaff: { bn: 'ফোন নম্বর যোগ হয়েছে', en: 'Phone number added' },
  bounceRow: {
    bn: 'পৌঁছাচ্ছে না · Lytro এই ঠিকানায় ইমেইল বন্ধ রেখেছে',
    en: 'Not arriving · Lytro has stopped emailing it',
  },
  bounceFixed: {
    bn: 'ইমেইল বদলেছে। Lytro আবার ইমেইল পাঠাবে।',
    en: 'Email changed. Lytro emails it again.',
  },

  // The password sheet (AUTH-20)
  chpwTitle: { bn: 'পাসওয়ার্ড বদলান', en: 'Change password' },
  pwCurrent: { bn: 'বর্তমান পাসওয়ার্ড', en: 'Current password' },
  pwNew: { bn: 'নতুন পাসওয়ার্ড', en: 'New password' },
  pwAgain: { bn: 'আবার লিখুন', en: 'Type it again' },
  pwPh: { bn: '8+ অক্ষর', en: '8+ characters' },
  pwMismatch: { bn: 'দুটো পাসওয়ার্ড মিলছে না।', en: 'The two passwords do not match.' },
  pwOthersOut: {
    bn: 'বদলালে অন্য সব ডিভাইস থেকে লগআউট হয়ে যাবে; এটা থাকবে।',
    en: 'Changing it signs out every other device; this one stays.',
  },
  pwSave: { bn: 'পাসওয়ার্ড বদলান', en: 'Change password' },
  pwChanged: { bn: 'পাসওয়ার্ড বদলানো হয়েছে', en: 'Password changed' },
  staffForgot: {
    bn: 'ভুলে গেলে শপের মালিককে রিসেট করতে বলুন।',
    en: 'Forgot it? Ask the shop owner to reset it.',
  },
  r1: { bn: '{{min}} থেকে {{max}} অক্ষর', en: '{{min}} to {{max}} characters' },
  r2: { bn: 'অন্তত একটা সংখ্যা', en: 'At least one digit' },
  r3: { bn: 'আপনার ফোন নম্বর নয়', en: 'Not your phone number' },

  // The email sheet (AUTH-26)
  emailTitle: { bn: 'ইমেইল যোগ করুন', en: 'Add an email' },
  emailLead: {
    bn: 'এই ইমেইল দিয়েও লগইন করা যাবে, আর পাসওয়ার্ড ভুলে গেলে কোড এখানেও আসবে।',
    en: 'You can sign in with this email too, and a reset code can go here if you forget the password.',
  },
  sendCode: { bn: 'কোড পাঠান', en: 'Send a code' },
  codeTitle: { bn: 'ইমেইলের কোড', en: 'The email code' },
  codeLead: {
    bn: '{{email}}-এ 6 অঙ্কের কোড পাঠানো হয়েছে।',
    en: 'A 6-digit code was sent to {{email}}.',
  },
  codeValid: { bn: 'কোডটা 10 মিনিট চলবে।', en: 'The code works for 10 minutes.' },
  verify: { bn: 'ভেরিফাই করুন', en: 'Verify' },
  resend: { bn: 'আবার পাঠান', en: 'Resend' },
  resendIn: { bn: 'আবার পাঠান · {{seconds}} সেকেন্ড পর', en: 'Resend in {{seconds}} seconds' },
  emailAdded: { bn: 'ইমেইল যোগ হয়েছে · {{email}}', en: 'Email added · {{email}}' },
} as const;

export type ProfileWord = keyof typeof WORDS;

export function pw(key: ProfileWord, values: Record<string, string | number> = {}): string {
  return Object.entries(values).reduce<string>(
    (text, [name, value]) => text.replace(`{{${name}}}`, String(value)),
    WORDS[key][currentLanguage()],
  );
}

/** The same word in a given language (the language sheet's toast is in the language just chosen). */
export function pwIn(key: ProfileWord, language: 'bn' | 'en'): string {
  return WORDS[key][language];
}
