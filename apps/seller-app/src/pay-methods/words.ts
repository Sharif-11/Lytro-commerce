import { currentLanguage } from '../i18n';

/**
 * Payment methods' words (E1: F-10, F-11, F-37, F-38), Bangla first. They are the dashboard's own (apps/dashboard/src/
 * i18n/locales/menu `pm*`, onboarding's phone and code lines) where the web has the line, and the approved sketch's
 * (docs/brand/lytro-seller-app-v2.html, F-10, F-37, F-38) where only the app draws it. Digits stay Latin.
 */
const WORDS = {
  // The page (the web's pm33)
  title: { bn: 'পেমেন্ট মেথড', en: 'Payment methods' },
  lead: {
    bn: 'কাস্টমার যেসব ওয়ালেট বা ব্যাংকে টাকা পাঠাবে। টাকা সরাসরি আপনার অ্যাকাউন্টে আসে, Lytro-র মাধ্যমে আসে না।',
    en: 'Where your customers send money. It comes straight to your account, never through Lytro.',
  },
  cod: {
    bn: 'ক্যাশ অন ডেলিভারির জন্য এখানে কিছু সেট করতে হয় না। কোন প্রোডাক্টে অ্যাডভান্স লাগবে, সেটা প্রোডাক্টেই ঠিক করবেন।',
    en: 'Cash on delivery needs nothing here. Whether a product needs an advance is set on the product.',
  },
  codName: { bn: 'ক্যাশ অন ডেলিভারি', en: 'Cash on delivery' },
  first: {
    bn: 'অনলাইনে টাকা নিতে একটি ওয়ালেট বা ব্যাংক অ্যাকাউন্ট যোগ করুন। এর আগে কাস্টমার অনলাইনে পে করতে পারবে না।',
    en: "Add a wallet or bank account to take money online. Until then customers can't pay online.",
  },
  noPhone: {
    bn: 'আপনার ফোন নম্বর ভেরিফাই করা নেই, তাই কাস্টমার অনলাইনে পে করতে পারবে না।',
    en: "Your phone number isn't verified, so customers can't pay online.",
  },
  verifyNow: { bn: 'ভেরিফাই করুন', en: 'Verify' },
  /** F-10: a method that waits for the phone (the sketch's own line). */
  locked: {
    bn: 'ফোন নম্বর ভেরিফাই হলে চালু করা যাবে',
    en: 'You can turn it on once your phone is verified',
  },
  staff: { bn: 'এগুলো শুধু শপের মালিক বদলাতে পারেন।', en: 'Only the shop owner can change these.' },
  loadFailed: { bn: 'পেমেন্ট মেথড লোড হয়নি', en: "The payment methods didn't load" },
  on: { bn: 'চালু', en: 'On' },
  off: { bn: 'বন্ধ', en: 'Off' },
  offSaved: {
    bn: 'বন্ধ · {{count}}টি অ্যাকাউন্ট সেভ করা আছে',
    en: 'Off · {{count}} accounts saved',
  },
  offSavedOne: {
    bn: 'বন্ধ · {{count}}টি অ্যাকাউন্ট সেভ করা আছে',
    en: 'Off · {{count}} account saved',
  },
  activeIs: { bn: 'অ্যাক্টিভ: {{number}}', en: 'Active: {{number}}' },
  noAccount: { bn: 'কোনো অ্যাকাউন্ট নেই', en: 'No account yet' },
  needAccount: {
    bn: 'অ্যাকাউন্ট যোগ না করা পর্যন্ত এখানে কাস্টমার পে করতে পারবে না।',
    en: "Customers can't pay this way until you add an account.",
  },
  noneActive: {
    bn: 'কোনো অ্যাকাউন্ট অ্যাক্টিভ নেই, তাই কাস্টমার নম্বর দেখতে পাবে না। একটি বেছে নিন।',
    en: 'No account is active, so customers see no number. Pick one.',
  },
  noneActiveShort: { bn: 'কোনো অ্যাকাউন্ট অ্যাক্টিভ নেই', en: 'No account is active' },
  add: { bn: 'অ্যাকাউন্ট যোগ করুন', en: 'Add account' },
  /** F-37's FAB and F-38's title (the sketch's). */
  addShort: { bn: 'অ্যাকাউন্ট যোগ', en: 'Add account' },
  /** F-37's bank row and F-38's button (the sketch's). */
  addRow: { bn: 'যোগ', en: 'Add' },
  addDo: { bn: 'যোগ করুন', en: 'Add' },
  added: {
    bn: 'অ্যাকাউন্ট যোগ হয়েছে। অ্যাক্টিভ করলে কাস্টমার এই নম্বরে টাকা পাঠাবে।',
    en: 'Account added. Make it active and customers will send money to this number.',
  },
  active: { bn: 'অ্যাক্টিভ', en: 'Active' },
  automated: { bn: 'অটোমেটিক', en: 'Automated' },
  test: { bn: 'টেস্ট', en: 'Test' },
  edit: { bn: 'এডিট', en: 'Edit' },
  save: { bn: 'সেভ করুন', en: 'Save' },
  switchOf: { bn: '{{wallet}} চালু বা বন্ধ করুন', en: 'Turn {{wallet}} on or off' },
  makeActive: { bn: '{{number}} অ্যাক্টিভ করুন', en: 'Make {{number}} active' },
  retiring: { bn: 'রিটায়ার হচ্ছে', en: 'Being retired' },
  retiringOn: {
    bn: 'Lytro {{name}} রিটায়ার করছে। আপাতত আগের মতোই চলবে, চেকআউটেও। পরে এটি রিমুভ হলে এর অ্যাকাউন্টগুলোও চলে যাবে, তাই কাস্টমারদের জন্য অন্য একটি পেমেন্ট মেথড চালু রাখুন।',
    en: 'Lytro is retiring {{name}}. It keeps working for now, checkout included. When it is removed, its accounts go with it, so keep another payment method on for your customers.',
  },
  retiringOff: {
    bn: 'Lytro {{name}} রিটায়ার করছে। আপনি এটা সেট আপ করেছিলেন, তাই রিমুভ হওয়ার আগ পর্যন্ত আবার চালু করতে পারবেন; সেভ করা নম্বরও ততদিন থাকবে।',
    en: 'Lytro is retiring {{name}}. You set it up, so you can switch it back on until it is removed, and your saved number stays until then.',
  },

  // How the money is taken (the web's pm33Card)
  wayTitle: { bn: 'টাকা কীভাবে নেবেন', en: 'How you take money' },
  wayAuto: { bn: 'অটোমেটিক চেকআউট', en: 'Automated checkout' },
  wayAutoD: {
    bn: 'কাস্টমার bKash-এর নিজের পেজে পে করবে, সাথে সাথে কনফার্ম হবে। ফি {{fee}}%, ট্রায়ালে ফ্রি।',
    en: "Customers pay on bKash's own page and it confirms at once. Fee {{fee}}%, free on a trial.",
  },
  wayListener: { bn: 'লিসেনার', en: 'Listener' },
  wayListenerD: {
    bn: 'আপনার ফোনে আসা SMS মিলিয়ে পেমেন্ট নিজে থেকেই কনফার্ম হবে। ফি {{fee}}%, ট্রায়ালে ফ্রি।',
    en: 'The SMS on your phone confirms the payment by itself. Fee {{fee}}%, free on a trial.',
  },
  wayManual: { bn: 'ম্যানুয়াল', en: 'By hand' },
  wayManualD: {
    bn: 'কাস্টমার TrxID দেবে, স্টাফ চেক করে কনফার্ম করবে। কোনো ফি নেই।',
    en: 'Customers enter the TrxID and your staff check it. No fee.',
  },
  wayIs: { bn: 'টাকা নেওয়া হচ্ছে: {{way}}', en: 'Money is taken by: {{way}}' },
  /** F-37's row: how a wallet's payments are checked (the sketch's). */
  checkListener: { bn: 'লিসেনার ফোনে চেক', en: 'Checked by the listener phone' },
  checkManual: { bn: 'হাতে চেক', en: 'Checked by hand' },
  noPaired: {
    bn: 'এখনো কোনো ফোন পেয়ার করা নেই, তাই আপাতত স্টাফ হাতে চেক করবে।',
    en: 'No phone is paired yet, so your staff check by hand for now.',
  },
  paired: { bn: '{{count}}টি ফোন পেয়ার করা আছে।', en: '{{count}} phones paired.' },
  pairedOne: { bn: '{{count}}টি ফোন পেয়ার করা আছে।', en: '{{count}} phone paired.' },
  /** F-37's note after the web's count (the sketch's). */
  pairedHow: {
    bn: 'bKash-এর SMS মিলিয়ে নিজে থেকে ভেরিফাই হয়।',
    en: "bKash's SMS are matched and verified by themselves.",
  },
  pair: { bn: 'ফোন পেয়ার করুন', en: 'Pair a phone' },
  connect: { bn: 'কানেক্ট করুন', en: 'Connect' },
  manageKeys: { bn: 'কী ম্যানেজ করুন', en: 'Manage keys' },
  autoNote: {
    bn: 'চেকআউট খোলা থাকলে তার ফি ক্রেডিট থেকে হোল্ড থাকে। ফি-র ক্রেডিট না থাকলে কাস্টমার পেমেন্ট পেজে পে করবে, পেমেন্ট আটকাবে না।',
    en: "While a checkout is open, its fee is on hold in your credits. If your credits can't cover it, customers pay on the payment page instead, so no payment is blocked.",
  },
  manualOnly: {
    bn: 'স্টাফ চেক করে কনফার্ম করবে। কোনো ফি নেই।',
    en: 'Your staff check each payment. No fee.',
  },
  unreadable: {
    bn: 'সেভ করা bKash কী আর কাজ করছে না, তাই এখন কাস্টমার পেমেন্ট পেজে পে করছে। কী-গুলো আবার দিন।',
    en: 'The saved bKash keys no longer work, so customers pay on the payment page for now. Enter them again.',
  },
  reEnter: { bn: 'আবার দিন', en: 'Enter again' },

  // An account (the web's sh-pm33-account, sh-pm33-bank; F-38)
  accAdd: { bn: '{{wallet}} অ্যাকাউন্ট যোগ করুন', en: 'Add a {{wallet}} account' },
  accEdit: { bn: '{{wallet}} অ্যাকাউন্ট এডিট', en: 'Edit {{wallet}} account' },
  number: { bn: '{{wallet}} নম্বর', en: '{{wallet}} number' },
  /** F-38's field, before a wallet is named (the sketch's). */
  numberPlain: { bn: 'নম্বর', en: 'Number' },
  accountName: { bn: 'অ্যাকাউন্টের নাম', en: 'Account name' },
  type: { bn: 'অ্যাকাউন্টের ধরন', en: 'Account type' },
  personal: { bn: 'পার্সোনাল', en: 'Personal' },
  agent: { bn: 'এজেন্ট', en: 'Agent' },
  merchant: { bn: 'মার্চেন্ট', en: 'Merchant' },
  typeP: { bn: 'কাস্টমার Send Money করবে।', en: 'Customers use Send Money.' },
  typeA: { bn: 'কাস্টমার Cash Out করবে।', en: 'Customers use Cash Out.' },
  typeM: { bn: 'কাস্টমার Payment করবে।', en: 'Customers use Payment.' },
  note: { bn: 'কাস্টমারের জন্য নোট (অপশনাল)', en: 'Note for customers (optional)' },
  badNo: {
    bn: 'নম্বরটি ঠিক নেই। 01 দিয়ে শুরু করে {{digits}} সংখ্যা দিন।',
    en: "That number isn't right. Enter {{digits}} digits starting with 01.",
  },
  or: { bn: 'বা', en: 'or' },
  dupNo: { bn: 'এই নম্বরটি আগেই যোগ করা আছে।', en: 'This number is already saved.' },
  delTitle: { bn: 'অ্যাকাউন্ট ডিলিট করবেন?', en: 'Delete this account?' },
  delActive: {
    bn: 'এটাই {{wallet}}-এর অ্যাক্টিভ অ্যাকাউন্ট। ডিলিট করলে অন্য একটি অ্যাক্টিভ না করা পর্যন্ত কাস্টমার {{wallet}}-এ পে করতে পারবে না।',
    en: "This is {{wallet}}'s active account. Delete it and customers can't pay by {{wallet}} until you make another one active.",
  },
  delPlain: { bn: 'অ্যাকাউন্টটি এই তালিকা থেকে চলে যাবে।', en: 'It comes off this list.' },
  keep: { bn: 'রাখুন', en: 'Keep it' },
  del: { bn: 'ডিলিট করুন', en: 'Delete' },
  bankAdd: { bn: 'ব্যাংক অ্যাকাউন্ট যোগ করুন', en: 'Add a bank account' },
  bankEdit: { bn: 'ব্যাংক অ্যাকাউন্ট এডিট', en: 'Edit bank account' },
  bankName: { bn: 'ব্যাংকের নাম', en: 'Bank name' },
  bankNo: { bn: 'অ্যাকাউন্ট নম্বর', en: 'Account number' },
  branch: { bn: 'ব্রাঞ্চ (অপশনাল)', en: 'Branch (optional)' },
  routing: { bn: 'রাউটিং নম্বর (অপশনাল)', en: 'Routing number (optional)' },
  swift: { bn: 'SWIFT কোড (অপশনাল)', en: 'SWIFT code (optional)' },
  instr: { bn: 'কাস্টমারের জন্য নির্দেশনা (অপশনাল)', en: 'Instructions for customers (optional)' },
  bank: { bn: 'ব্যাংক ট্রান্সফার', en: 'Bank transfer' },
  /** The coloured tile's word for a bank (the sketch's `wl('ব্যাংক')`). */
  bankTile: { bn: 'ব্যাংক', en: 'Bank' },
  lockedMoney: {
    bn: 'টাকা কোন নম্বরে যাবে তা শুধু মালিক ঠিক করেন। হস্তান্তরের পর মালিক এখানে নম্বর দেবেন।',
    en: 'Where the money goes is the owner’s choice alone. After hand-over the owner adds the number here.',
  },

  // bKash's keys (the web's sh-pm33-gw)
  gwTitle: { bn: 'bKash চেকআউট কানেক্ট করুন', en: 'Connect bKash checkout' },
  gwLead: {
    bn: 'bKash মার্চেন্ট প্যানেল থেকে এই চারটি দিন। সেভ করার পর এগুলো আর দেখানো হবে না।',
    en: "Enter these four from your bKash merchant panel. Once saved, they're never shown again.",
  },
  gwAccount: { bn: 'কোন অ্যাকাউন্টে টাকা আসবে', en: 'The account that receives the money' },
  gwNoAccount: {
    bn: 'আগে একটি অ্যাকাউন্ট যোগ করুন, যেখানে টাকা আসবে।',
    en: 'First add the account the money comes to.',
  },
  gwKey: { bn: 'App key', en: 'App key' },
  gwSecret: { bn: 'App secret', en: 'App secret' },
  gwUser: { bn: 'Username', en: 'Username' },
  gwPass: { bn: 'Password', en: 'Password' },
  gwTest: { bn: 'টেস্ট অ্যাকাউন্ট', en: 'Test account' },
  gwTestD: { bn: 'টেস্ট মোড: আসল টাকা আসবে না।', en: 'Test mode: no real money comes in.' },
  gwSave: { bn: 'সেভ করে টেস্ট করুন', en: 'Save and test' },
  gwTestBtn: { bn: 'কানেকশন টেস্ট করুন', en: 'Test connection' },
  gwBad: {
    bn: 'bKash কানেক্ট করতে দেয়নি (কোড {{code}})। কীগুলো আবার দেখে নিন। অটোমেটিক চেকআউট বন্ধই আছে।',
    en: 'bKash refused the connection (code {{code}}). Check the keys. Automated checkout stays off.',
  },
  gwLimit: {
    bn: 'এখন টেস্ট করা গেল না। bKash ঘণ্টায় দুইবারের বেশি চেষ্টা নেয় না, একটু পরে আবার করুন।',
    en: "Couldn't test just now. bKash takes only two tries an hour, so try again later.",
  },
  gwUnreachable: {
    bn: 'এখন bKash-এর সাথে যোগাযোগ করা গেল না। একটু পরে আবার করুন।',
    en: "Couldn't reach bKash just now. Try again later.",
  },
  gwOk: { bn: 'bKash কানেক্ট হয়েছে।', en: 'bKash is connected.' },
  gwOn: { bn: 'চালু করুন', en: 'Turn it on' },
  gwLater: { bn: 'পরে করব', en: 'Not now' },
  gwSaved: {
    bn: 'কী সেভ করা আছে। বদলাতে হলে চারটিই আবার দিন।',
    en: 'Keys are saved. To change them, enter all four again.',
  },
  gwChange: { bn: 'সেভ করুন', en: 'Save' },
  gwRemove: { bn: 'কী রিমুভ করুন', en: 'Remove keys' },
  gwRmTitle: { bn: 'কী রিমুভ করবেন?', en: 'Remove the keys?' },
  gwRmText: {
    bn: 'অটোমেটিক চেকআউট বন্ধ হবে, আর bKash-এর পেমেন্ট লিসেনারে ফিরে যাবে।',
    en: "Automated checkout stops, and bKash's payments go back to the listener.",
  },

  // The owner's phone (the web's sh-pm33-phone, sh-pm33-code, sh-pm33-taken)
  phoneTitle: { bn: 'ফোন নম্বর ভেরিফাই করুন', en: 'Verify your phone number' },
  phoneLead: {
    bn: 'এই নম্বরটি আপনার অ্যাকাউন্টে যোগ হবে, এটা দিয়ে লগইনও করতে পারবেন। কোডের জন্য আপনার কোনো চার্জ নেই।',
    en: 'This number joins your account, and you can sign in with it too. The code costs you nothing.',
  },
  phoneSend: { bn: 'কোড পাঠান', en: 'Send code' },
  phoneLabel: { bn: 'ফোন নম্বর', en: 'Phone number' },
  phoneOther: { bn: 'অন্য নম্বর দিন', en: 'Use another number' },
  phoneTaken: {
    bn: 'এই নম্বরে অন্য একটি Lytro অ্যাকাউন্ট আছে।',
    en: 'This number already has a Lytro account.',
  },
  codeTitle: { bn: 'আপনার নম্বর ভেরিফাই করুন', en: 'Verify your number' },
  codeSubmit: { bn: 'ভেরিফাই করুন', en: 'Verify' },
  resendIn: { bn: '{{s}} সেকেন্ড পর আবার পাঠানো যাবে', en: 'Resend in {{s}} seconds' },
  resend: { bn: 'আবার কোড পাঠান', en: 'Send the code again' },
  codeLead: {
    bn: '{{phone}} নম্বরে 6 সংখ্যার একটি কোড পাঠানো হয়েছে',
    en: 'A 6-digit code was sent to {{phone}}',
  },
  codeValid: {
    bn: 'কোডটি {{minutes}} মিনিট পর্যন্ত কাজ করবে।',
    en: 'The code works for {{minutes}} minutes.',
  },
  invalidPhone: {
    bn: 'সঠিক বাংলাদেশী মোবাইল নম্বর দিন',
    en: 'Enter a valid Bangladeshi mobile number',
  },
} as const;

export type PayWordKey = keyof typeof WORDS;

/** One of the payment methods' lines in the app's language, its {{names}} filled in. */
export function pw(key: PayWordKey, values: Record<string, string | number> = {}): string {
  const text: string = WORDS[key][currentLanguage()];
  return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const value = values[name];
    return value === undefined ? '' : String(value);
  });
}
