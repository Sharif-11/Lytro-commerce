import { currentLanguage } from '../i18n';

/**
 * Settings › SMS's words (F-12…F-14, O-25), Bangla first. They are the dashboard's own (apps/dashboard/src/i18n/locales/
 * menu, `p37*`, `sSms`, `npPhone*`, `smsShort`, `smsOffNote`) where the web has the line. Digits stay Latin.
 */
const WORDS = {
  title: { bn: 'SMS', en: 'SMS' },
  tabSettings: { bn: 'সেটিংস', en: 'Settings' },
  tabLog: { bn: 'লগ', en: 'Log' },
  tabReport: { bn: 'রিপোর্ট', en: 'Report' },
  lead: {
    bn: 'অর্ডারের খবর কাস্টমারকে SMS-এ যায়, আপনার শপের নামে। প্রতিটি SMS ক্রেডিট থেকে কাটে: প্রতি 67 অক্ষরে এক পার্ট, পার্ট 55 ক্রেডিট।',
    en: "Order news goes to your customers by SMS, in your shop's name. Each SMS is paid from your credits: one part for every 67 characters, 55 credits a part.",
  },
  loadFailed: { bn: 'SMS সেটিংস লোড হয়নি', en: "The SMS settings didn't load" },

  // The groups
  toCustomer: { bn: 'কাস্টমারকে', en: 'To your customers' },
  toCustomerD: {
    bn: 'শুধু ডেলিভারি অর্ডারে যায়; টেকঅ্যাওয়ে আর ডাইন-ইনে যায় না।',
    en: 'Delivery orders only; not takeaway or dine-in.',
  },
  toYou: { bn: 'আপনাকে', en: 'To you' },
  toYouD: {
    bn: 'মালিকের ফোনে, {{p}}। স্টাফ এগুলো বেলে পান।',
    en: "To the owner's phone, {{p}}. Staff get these in the bell.",
  },
  toYouDNone: {
    bn: 'মালিকের ফোনে, অ্যাকাউন্টে ফোন থাকলে। স্টাফ এগুলো বেলে পান।',
    en: "To the owner's phone, once the account has one. Staff get these in the bell.",
  },
  toYouDNoPhone: {
    bn: 'মালিকের ফোনে যায়। আপনার এখনো কোনো ফোন নম্বর নেই, তাই এগুলো বন্ধ আছে।',
    en: "These go to the owner's phone. You have no phone number yet, so they're off.",
  },
  addPhone: { bn: 'ফোন নম্বর দিন', en: 'Add phone number' },
  phoneAdded: {
    bn: 'ফোন নম্বর যোগ হয়েছে। "নতুন অর্ডার" SMS চালু হলো।',
    en: 'Phone number added. "New order" SMS is on.',
  },
  phoneTitle: { bn: 'ফোন নম্বর দিন', en: 'Add your phone number' },
  phoneLead: {
    bn: 'নতুন অর্ডার এলে এই নম্বরে SMS যাবে। নম্বরটি আপনার অ্যাকাউন্টে যোগ হবে, এটা দিয়ে লগইনও করতে পারবেন। কোডের জন্য আপনার কোনো চার্জ নেই।',
    en: 'New-order SMS goes to this number. It joins your account, and you can sign in with it too. The code costs you nothing.',
  },
  always: { bn: 'সবসময় যায়', en: 'Always sent' },
  alwaysD: {
    bn: 'Lytro-র নিজের লেখা; বন্ধ করা বা বদলানো যায় না।',
    en: "Lytro's own words; these can't be switched off or changed.",
  },
  esSignin: {
    bn: 'লগইন কোডও আগে ফ্রি SMS থেকে, পরে ক্রেডিট থেকে যায়। ক্রেডিট না থাকলে কোড যাবে না, তখন পাসওয়ার্ড দিয়ে লগইন করতে হবে।',
    en: 'Sign-in codes also use the free SMS, then your credits. With nothing on your credits no code goes, so sign-in takes the password.',
  },
  'es.shopper_code': { bn: 'কাস্টমারের সাইন আপ কোড', en: "A customer's sign-up code" },
  'esD.shopper_code': { bn: 'প্রতিটি ক্রেডিট থেকে কাটে', en: 'Each one paid from your credits' },
  'es.staff_reset_code': { bn: 'স্টাফের পাসওয়ার্ড রিসেট কোড', en: 'A staff password reset code' },
  'esD.staff_reset_code': {
    bn: 'ফ্রি SMS থেকে; শেষ হলে ক্রেডিট থেকে',
    en: 'From the free SMS, then your credits',
  },
  'es.shop_ready': { bn: 'শপ রেডি', en: 'Shop ready' },
  'esD.shop_ready': {
    bn: 'শপ খোলার সময় Lytro পাঠায়, ফ্রি',
    en: 'Sent by Lytro when the shop opens, free',
  },
  locked: { bn: 'সবসময় চালু', en: 'Always on' },

  // The events (P37_EV)
  'ev.order_placed': { bn: 'অর্ডার পেয়েছি', en: 'Order placed' },
  'evW.order_placed': { bn: 'অর্ডার তৈরি হলেই', en: 'When the order is made' },
  'ev.payment_verified': { bn: 'পেমেন্ট পেয়েছি', en: 'Payment received' },
  'evW.payment_verified': { bn: 'পেমেন্ট ভেরিফাই হলে', en: 'When a payment is verified' },
  'ev.order_shipped': { bn: 'অর্ডার পাঠানো হয়েছে', en: 'Order shipped' },
  'evW.order_shipped': {
    bn: 'শিপ করলে, বা কুরিয়ার পার্সেল নিলে',
    en: 'When it ships, or the courier picks it up',
  },
  'ev.order_delivered': { bn: 'ডেলিভারি হয়েছে', en: 'Delivered' },
  'evW.order_delivered': { bn: 'ডেলিভারি হলে', en: "When it's delivered" },
  'ev.order_cancelled': { bn: 'অর্ডার ক্যানসেল', en: 'Order cancelled' },
  'evW.order_cancelled': { bn: 'ক্যানসেল হলে', en: "When it's cancelled" },
  'ev.new_order_alert': { bn: 'নতুন অর্ডার এসেছে', en: 'New order' },
  'evW.new_order_alert': {
    bn: 'স্টোরফ্রন্ট, ল্যান্ডিং পেজ বা API থেকে অর্ডার এলে',
    en: 'When an order comes from the storefront, a landing page or the API',
  },
  'ev.payment_to_verify': { bn: 'পেমেন্ট ভেরিফাই করুন', en: 'Payment to verify' },
  'evW.payment_to_verify': {
    bn: 'হাতে চেক করার মতো পেমেন্ট এলে',
    en: 'When a payment needs checking by hand',
  },
  edited: { bn: 'নিজের লেখা', en: 'Your words' },
  partsOne: { bn: '{{n}} পার্ট', en: '{{n}} part' },
  partsN: { bn: '{{n}} পার্ট', en: '{{n}} parts' },
  estOrder: { bn: 'প্রতি অর্ডারে {{c}}', en: '{{c}} an order' },
  estOff: { bn: 'চালু করলে মাসে প্রায় {{c}}', en: 'About {{c}} a month if on' },
  est30: {
    bn: 'মাসে প্রায় {{c}} · গত 30 দিনে {{n}}টি',
    en: 'About {{c}} a month · {{n}} in 30 days',
  },
  on: { bn: 'চালু', en: 'Active' },
  off: { bn: 'বন্ধ', en: 'Off' },

  // The banners
  smsRo: {
    bn: 'SMS সেটিংস বদলাতে পারেন মালিক বা অনুমতি পাওয়া স্টাফ।',
    en: 'The owner, or staff allowed to, can change SMS settings.',
  },
  cap80: {
    bn: 'SMS-এর খরচ লিমিটের {{p}}%: {{s}} / {{c}}। লিমিটে পৌঁছালে {{d}} পর্যন্ত অর্ডারের SMS বন্ধ থাকবে। একটা ইমেইলও গেছে।',
    en: 'SMS spend is at {{p}}% of the limit: {{s}} of {{c}}. At the limit, order SMS stop until {{d}}. An email went too.',
  },
  raiseCap: { bn: 'লিমিট বাড়ান', en: 'Raise the limit' },
  capped: {
    bn: 'এই মাসের {{c}} লিমিট শেষ, তাই অর্ডারের SMS বন্ধ। {{d}}-এ আবার চালু হবে, বা লিমিট বাড়ান।',
    en: "This month's {{c}} limit is reached, so order SMS have stopped. They start again on {{d}}, or raise the limit.",
  },
  smsShort: {
    bn: 'ক্রেডিট পর্যাপ্ত নেই, তাই চালু করা SMS যাচ্ছে না। একটা SMS-এ {{need}} লাগে, আছে {{have}}।',
    en: "There aren't enough credits, so the SMS switched on aren't going. One SMS needs {{need}}; you have {{have}}.",
  },
  smsOffNote: {
    bn: 'কাস্টমারকে SMS শুরুতে বন্ধ থাকে, যাতে আপনার ক্রেডিট না কাটে। যেটা দরকার সেটা চালু করুন; প্রতিটি SMS-এ ক্রেডিট থেকে কাটা হবে।',
    en: "SMS to customers start off, so your credits aren't spent. Switch on the ones you want; each SMS is paid from your credits.",
  },
  topUp: { bn: 'টপ-আপ', en: 'Top up' },

  // The name, the cap, how it is counted
  smsName: { bn: 'SMS-এর নাম', en: 'SMS name' },
  smsNameD: { bn: 'প্রতিটি SMS শুরু হয় "{{n}}:" দিয়ে।', en: 'Every SMS starts with "{{n}}:".' },
  smsNameShop: { bn: 'শপের নাম', en: "The shop's name" },
  smsNameHelp: {
    bn: 'ছোট নামে বেশি SMS এক পার্টে আঁটে, তাই খরচ কম। খালি রাখলে শপের নাম থাকবে।',
    en: "A shorter name fits more SMS into one part, so they cost less. Leave it empty for the shop's name.",
  },
  smsNameBack: { bn: 'শপের নাম ব্যবহার করুন', en: "Use the shop's name" },
  monthlyCap: { bn: 'মাসিক SMS লিমিট', en: 'Monthly SMS limit' },
  spend: { bn: 'এই মাসের খরচ', en: 'Spent this month' },
  noCap: { bn: 'কোনো মাসিক লিমিট নেই', en: 'No monthly limit' },
  spendD: {
    bn: '{{a}} থেকে অর্ডারের SMS-এ যা খরচ হয়েছে। কোড এর মধ্যে নেই।',
    en: 'What order SMS have cost since {{a}}. Codes are not counted.',
  },
  capRule: {
    bn: '80%-এ মালিককে ইমেইল যায়। লিমিটে পৌঁছালে {{d}} পর্যন্ত অর্ডারের SMS বন্ধ থাকে; লগইন আর রিসেট কোড তবুও যায়।',
    en: 'At 80% the owner gets an email. At the limit, order SMS stop until {{d}}; sign-in and reset codes still go.',
  },
  capHelp: {
    bn: 'কমপক্ষে 100 ক্রেডিট। লিমিট না দিলে যত ক্রেডিট আছে, তত পর্যন্ত খরচ হতে পারে।',
    en: 'At least 100 credits. With no limit, the spend can go as high as your credits.',
  },
  capRemove: { bn: 'লিমিট তুলে দিন', en: 'Remove the limit' },
  capMin: { bn: 'কমপক্ষে 100 ক্রেডিট দিন।', en: 'Enter at least 100 credits.' },
  capUnit: { bn: 'ক্রেডিট', en: 'credits' },
  howCounted: { bn: 'কীভাবে গোনা হয়', en: 'How it is counted' },
  howCountedD: {
    bn: 'বাংলা বা ইংরেজি, প্রতি {{n}} অক্ষরে এক পার্ট, পার্ট {{r}}। নাম আর লিংকও অক্ষরে গোনা হয়।',
    en: 'Bangla or English, one part for every {{n}} characters, {{r}} a part. The name and any link count as characters too.',
  },
  seeRates: { bn: 'ক্রেডিট পেজে রেট দেখুন', en: 'See the rates on Credits' },
  saved: { bn: 'SMS সেটিংস সেভ হয়েছে', en: 'SMS settings saved' },
  save: { bn: 'সেভ করুন', en: 'Save' },

  // An SMS's words (the template sheet)
  tplT: { bn: 'SMS: {{e}}', en: 'SMS: {{e}}' },
  tplSwitch: { bn: 'এই SMS পাঠান', en: 'Send this SMS' },
  tplWords: { bn: 'লেখা', en: 'Words' },
  tplMax: { bn: 'সর্বোচ্চ 300 অক্ষর', en: 'Up to 300 characters' },
  tplInsert: { bn: 'যোগ করুন', en: 'Insert' },
  tplPreviewYou: { bn: 'আপনি যা পাবেন', en: 'What you get' },
  tplPreview: { bn: 'কাস্টমার যা পাবেন', en: 'What the customer gets' },
  tplSample: { bn: 'একটা নমুনা অর্ডার দিয়ে দেখানো', en: 'Shown with a sample order' },
  tplCost: {
    bn: '{{c}} অক্ষর · {{p}} · প্রতিটি {{m}}',
    en: '{{c}} characters · {{p}} · {{m}} each',
  },
  tplLink: {
    bn: 'লিংক থাকায় এই SMS সবসময় 2 পার্ট।',
    en: 'The link makes this SMS 2 parts whatever the words.',
  },
  tplTwo: {
    bn: '{{n}} অক্ষরের বেশি, তাই প্রতিটি SMS 2 পার্ট, খরচও দ্বিগুণ। ছোট করলে এক পার্টে আঁটবে।',
    en: 'Over {{n}} characters, so each SMS is 2 parts and costs double. Shorten it to fit one part.',
  },
  tplKeep: {
    bn: 'অর্ডার নম্বর রাখতে হবে, যাতে প্রতিটি SMS-এ অর্ডারটা বোঝা যায়।',
    en: 'Keep the order number, so each SMS says which order it is about.',
  },
  tplUnknown: {
    bn: 'এই SMS-এ "{{x}}" বসানো যায় না।',
    en: 'The "{{x}}" cannot be filled in on this SMS.',
  },
  tplReset: { bn: 'Lytro-র লেখায় ফেরত নিন', en: "Back to Lytro's words" },
  tplResetDone: { bn: 'Lytro-র লেখায় ফেরত গেছে', en: "Back to Lytro's words" },
  'var.order_number': { bn: 'অর্ডার নম্বর', en: 'Order number' },
  'var.amount': { bn: 'টাকা', en: 'Amount' },
  'var.customer_name': { bn: 'কাস্টমারের নাম', en: "Customer's name" },
  'var.tracking_link': { bn: 'ট্র্যাকিং লিংক', en: 'Tracking link' },

  // The log
  logSentMeans: {
    bn: '"গেছে" মানে পাঠানো হয়েছে; ফোনে পৌঁছেছে কিনা জানা যায় না।',
    en: '"Sent" means it went out; delivery to the phone isn\'t confirmed.',
  },
  logCode: { bn: 'কোড দেখানো হয় না', en: 'The code is never shown' },
  failedD: {
    bn: 'SMS সার্ভিস নেয়নি; টাকা কাটা হয়নি।',
    en: 'The SMS service refused it; nothing was charged.',
  },
  logFree: { bn: 'ফ্রি SMS', en: 'Free SMS' },
  loadMore: { bn: 'আরও দেখুন', en: 'Show more' },
  logEmpty: {
    bn: 'এখনো কোনো SMS যায়নি। অর্ডারের SMS বা কোড গেলে এখানে দেখাবে।',
    en: 'No SMS yet. Order SMS and codes show here once they go.',
  },
  logFailed: { bn: 'SMS লগ লোড হয়নি', en: "The SMS log didn't load" },
  'st.sent': { bn: 'গেছে', en: 'Sent' },
  'st.failed': { bn: 'ফেইলড', en: 'Failed' },
  'st.blocked': { bn: 'ব্লকড', en: 'Blocked' },
  'bl.insufficient_balance': { bn: 'ক্রেডিট ছিল না', en: "Your credits couldn't pay" },
  'bl.balance_frozen': {
    bn: 'প্ল্যান শেষ, ক্রেডিট ফ্রিজ',
    en: 'Plan ended, your credits are frozen',
  },
  'bl.spend_cap': { bn: 'মাসিক লিমিটে পৌঁছেছে', en: 'The monthly limit was reached' },
  'k.signin_code': { bn: 'লগইন কোড', en: 'Sign-in code' },
  'k.staff_reset_code': { bn: 'রিসেট কোড', en: 'Reset code' },
  'k.shopper_code': { bn: 'কাস্টমারের সাইন আপ কোড', en: "Customer's sign-up code" },

  // The report
  repPeriod: { bn: 'গত 30 দিন', en: 'Last 30 days' },
  repPick: { bn: 'তারিখ সিলেক্ট করুন', en: 'Pick dates' },
  repLead: { bn: 'গত 30 দিনের SMS, ধরন অনুযায়ী।', en: 'The last 30 days of SMS, by kind.' },
  repMax: { bn: 'একবারে সর্বোচ্চ 92 দিন।', en: 'Up to 92 days at a time.' },
  repParts: { bn: 'পার্ট', en: 'Parts' },
  repCost: { bn: 'খরচ', en: 'Cost' },
  repTotal: { bn: 'মোট', en: 'Total' },
  repDays: { bn: 'প্রতিদিনের খরচ', en: "Each day's cost" },
  repEmpty: { bn: 'এই দিনগুলোতে কোনো SMS যায়নি।', en: 'No SMS in these days.' },
  repFailed: { bn: 'রিপোর্ট লোড হয়নি', en: "The report didn't load" },
} as const;

export type SmsWordKey = keyof typeof WORDS;

/** One of SMS's lines in the app's language, its {{names}} filled in. */
export function sw(key: SmsWordKey, values: Record<string, string | number> = {}): string {
  const text: string = WORDS[key][currentLanguage()];
  return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const value = values[name];
    return value === undefined ? '' : String(value);
  });
}

/** A word by a server value's own key ("ev.order_placed"), or the value itself when the app has none. */
export function swOf(prefix: string, value: string): string {
  const key = `${prefix}.${value}`;
  return key in WORDS ? sw(key as SmsWordKey) : value;
}
