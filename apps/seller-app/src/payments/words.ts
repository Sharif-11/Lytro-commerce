import { currentLanguage } from '../i18n';

/**
 * The shoppers' payments' words (PR D: C-28, C-29, C-69…C-79), Bangla first. They are the dashboard's own
 * (apps/dashboard/src/i18n/locales/money for the payments, receipts and payouts, menu for the listener phones' lines)
 * where the web has the line, and the approved sketch's (docs/brand/lytro-seller-app-v2.html) where it draws the app's
 * own. Digits stay Latin.
 */
const WORDS = {
  title: { bn: 'পেমেন্ট', en: 'Payments' },
  search: { bn: 'TrxID, নম্বর বা অর্ডার', en: 'TrxID, number or order' },
  searchReceipts: { bn: 'TrxID, নম্বর বা টাকা', en: 'TrxID, number or amount' },
  filterTitle: { bn: 'ফিল্টার', en: 'Filter' },
  clear: { bn: 'মুছুন', en: 'Clear' },
  back: { bn: 'পেছনে', en: 'Back' },
  // The tabs (the web's TAB_WORD): what waits first, the statuses, the phone's receipts, the couriers' payouts.
  toVerify: { bn: 'ভেরিফাই বাকি', en: 'To verify' },
  verified: { bn: 'ভেরিফাইড', en: 'Verified' },
  rejected: { bn: 'রিজেক্টেড', en: 'Rejected' },
  refunded: { bn: 'রিফান্ডেড', en: 'Refunded' },
  voided: { bn: 'ভয়েড', en: 'Voided' },
  receipts: { bn: 'ফোনের রিসিট', en: 'Phone receipts' },
  payouts: { bn: 'কুরিয়ার পেআউট', en: 'Courier payouts' },
  all: { bn: 'সব', en: 'All' },
  test: { bn: 'টেস্ট', en: 'Test' },
  needsReview: { bn: 'রিভিউ দরকার', en: 'Needs review' },
  totalN: {
    bn: '{{count}}টি পেমেন্ট · মোট {{amount}}',
    en: '{{count}} payments · {{amount}} in all',
  },
  countN: { bn: '{{count}}টি পেমেন্ট', en: '{{count}} payments' },
  empty: { bn: 'এখন কোনো পেমেন্ট ভেরিফাই বাকি নেই।', en: 'Nothing to verify right now.' },
  emptyList: { bn: 'এখানে কোনো পেমেন্ট নেই।', en: 'No payments here.' },
  more: { bn: 'আরও দেখুন', en: 'Show more' },
  today: { bn: 'আজ', en: 'Today' },
  yesterday: { bn: 'গতকাল', en: 'Yesterday' },
  didntLoad: { bn: 'পেমেন্ট লোড হয়নি', en: "Payments didn't load" },
  // C-77: a new shop's first look (the sketch's heading, the web's line and button).
  newTitle: { bn: 'এখনো কোনো পেমেন্ট নেই', en: 'No payments yet' },
  newLine: {
    bn: 'পেমেন্ট এলে এখানে দেখাবে। আগে একটা ওয়ালেট নম্বর দিন।',
    en: 'Payments will appear here. Add a wallet number first.',
  },
  addAccount: { bn: 'অ্যাকাউন্ট যোগ', en: 'Add account' },
  // C-28: one waiting payment's card.
  sender: { bn: 'যে নম্বর থেকে', en: 'Sent from' },
  orderNo: { bn: 'অর্ডার {{order}}', en: 'Order {{order}}' },
  approve: { bn: 'অ্যাপ্রুভ', en: 'Approve' },
  reject: { bn: 'রিজেক্ট', en: 'Reject' },
  // The listener phones' line (menu: lpPhoneSeen, lpPhoneOff, lpNoPhone; C-78, C-79).
  phoneSeen: {
    bn: 'লিসেনার ফোন {{count}} মিনিট আগে দেখা গেছে',
    en: 'Listener phone seen {{count}} min ago',
  },
  phoneOff: {
    bn: 'লিসেনার ফোন {{span}} দেখা যায়নি। ফোন ফিরে না আসা পর্যন্ত পেমেন্ট হাতে চেক করতে হবে।',
    en: "The listener phone hasn't been seen for {{span}}. Until it's back, payments need checking by hand.",
  },
  noPhone: {
    bn: 'কোনো লিসেনার ফোন পেয়ার করা নেই, তাই প্রতিটি পেমেন্ট হাতে চেক করতে হবে।',
    en: 'No listener phone is paired, so each payment needs checking by hand.',
  },
  seePhones: { bn: 'ফোন দেখুন', en: 'See phones' },
  pair: { bn: 'ফোন পেয়ার করুন', en: 'Pair a phone' },
  minutes: { bn: '{{count}} মিনিট', en: '{{count}} min' },
  hours: { bn: '{{count}} ঘণ্টা', en: '{{count}} hours' },
  days: { bn: '{{count}} দিন', en: '{{count}} days' },
  // Why a payment waits (the web's reviewLineOf, VER-02…VER-05, WAL-21).
  misAmount: {
    bn: 'টাকার অমিল: চাওয়া হয়েছিল {{asked}}, SMS-এ {{sms}}',
    en: 'Amount mismatch: {{asked}} was asked, the SMS says {{sms}}',
  },
  misSender: {
    bn: 'নম্বরের অমিল: কাস্টমার লিখেছে {{typed}}, SMS এসেছে {{sms}} থেকে',
    en: 'Sender mismatch: the shopper typed {{typed}}, the SMS came from {{sms}}',
  },
  misSenderSms: {
    bn: 'নম্বরের অমিল: SMS এসেছে {{sms}} থেকে',
    en: 'Sender mismatch: the SMS came from {{sms}}',
  },
  misWallet: {
    bn: 'কাস্টমার যে ওয়ালেট বেছে নিয়েছিল, SMS এসেছে অন্য ওয়ালেট থেকে।',
    en: 'The SMS came from a different wallet than the shopper chose.',
  },
  misOld: {
    bn: 'SMS-টি এই পেমেন্ট শুরুর আগের, তাই নিজে থেকে মেলানো হয়নি।',
    en: "This SMS is older than the payment, so it wasn't matched by itself.",
  },
  misBalance: {
    bn: 'ক্রেডিট কম ছিল, তাই নিজে থেকে ভেরিফাই হয়নি। এটার জন্য কোনো ফি কাটবে না।',
    en: "Your credits were short, so this wasn't verified by itself. There's no fee on it.",
  },
  misClosed: {
    bn: 'SMS আসার সময় অর্ডারটি আর খোলা ছিল না।',
    en: 'The order was no longer open when the SMS came.',
  },
  misUsed: {
    bn: 'এই TrxID আগেই অন্য পেমেন্টে ব্যবহার হয়েছে।',
    en: 'This TrxID was already used on another payment.',
  },
  byHand: {
    bn: 'এই ওয়ালেট আপনারা হাতে চেক করেন। SMS বলছে {{sms}} এসেছে।',
    en: 'You check this wallet by hand. The SMS says {{sms}} arrived.',
  },
  noSms: {
    bn: 'এই TrxID-এর কোনো SMS এখনো আসেনি। আপনার ওয়ালেটে দেখে নিন।',
    en: 'No SMS has come for this TrxID yet. Check your wallet.',
  },
  // C-29: approving (the web's ApproveSheet; the sketch's rows and its note, app words).
  approveTitle: { bn: 'পেমেন্ট অ্যাপ্রুভ করুন', en: 'Approve this payment' },
  sentFrom: { bn: 'যে নম্বর থেকে পাঠিয়েছেন', en: 'Sent from' },
  when: { bn: 'কখন', en: 'When' },
  orderDue: { bn: 'অর্ডারের ডিউ', en: 'Due on the order' },
  checkInApp: {
    bn: 'আপনার {{wallet}} অ্যাপে এই TrxID আর টাকা মিলিয়ে দেখুন, তারপর অ্যাপ্রুভ করুন।',
    en: 'Match this TrxID and amount in your {{wallet}} app, then approve.',
  },
  arrived: { bn: 'কত টাকা এসেছে', en: 'How much arrived' },
  askedHelp: {
    bn: 'চাওয়া হয়েছিল {{asked}}। যতটা এসেছে ততটাই লিখুন।',
    en: '{{asked}} was asked. Enter what really arrived.',
  },
  smsHelp: {
    bn: 'SMS বলছে {{sms}}, চাওয়া হয়েছিল {{asked}}।',
    en: 'The SMS says {{sms}}; {{asked}} was asked.',
  },
  leftDue: {
    bn: 'বাকি {{amount}} অর্ডারে ডিউ থাকবে।',
    en: 'The other {{amount}} stays due on the order.',
  },
  tooMuch: {
    bn: 'অর্ডারে যত ডিউ আছে তার বেশি দেওয়া যাবে না।',
    en: "It can't be more than the order has due.",
  },
  approveAmount: { bn: '{{amount}} অ্যাপ্রুভ', en: 'Approve {{amount}}' },
  approved: {
    bn: 'অ্যাপ্রুভ হয়েছে। {{amount}} অর্ডার {{order}}-তে যোগ হয়েছে।',
    en: 'Approved. {{amount}} added to order {{order}}.',
  },
  // C-72: rejecting.
  rejectTitle: { bn: 'পেমেন্ট রিজেক্ট করবেন?', en: 'Reject this payment?' },
  whyNone: { bn: 'এই TrxID-তে কোনো টাকা আসেনি', en: 'No money arrived with this TrxID' },
  whyUsed: { bn: 'এই TrxID আগে ব্যবহার হয়েছে', en: 'This TrxID was already used' },
  whyOther: { bn: 'অন্য কারণ', en: 'Something else' },
  note: { bn: 'নোট', en: 'Note' },
  noteNeed: {
    bn: 'কারণটি লিখুন, কাস্টমার এটি দেখতে পাবে।',
    en: 'Write the reason. The shopper sees it.',
  },
  rejectCheckout: {
    bn: 'অর্ডার {{order}} ক্যানসেল হবে, স্টক ফিরে যাবে। কাস্টমার এই কারণটি দেখতে পাবে।',
    en: 'Order {{order}} will be cancelled and its stock released. The shopper sees this reason.',
  },
  rejectLink: {
    bn: 'অর্ডারটি যেমন আছে তেমনই থাকবে। কাস্টমার এই কারণটি দেখতে পাবে।',
    en: 'The order stays as it is. The shopper sees this reason.',
  },
  keep: { bn: 'রাখুন', en: 'Keep it' },
  gotRejected: { bn: 'রিজেক্ট করা হয়েছে।', en: 'Rejected.' },
  // C-70: the filter.
  method: { bn: 'কীভাবে এসেছে', en: 'How it came' },
  from: { bn: 'থেকে', en: 'From' },
  to: { bn: 'পর্যন্ত', en: 'To' },
  any: { bn: 'যেকোনো দিন', en: 'Any day' },
  clearFilter: { bn: 'মুছে দিন', en: 'Clear' },
  apply: { bn: 'দেখুন', en: 'Show' },
  // C-71: a payment's details.
  detailTitle: { bn: 'পেমেন্টের বিস্তারিত', en: 'Payment details' },
  amount: { bn: 'টাকা', en: 'Amount' },
  wallet: { bn: 'ওয়ালেট', en: 'Wallet' },
  order: { bn: 'অর্ডার', en: 'Order' },
  fromWhere: { bn: 'কোথা থেকে', en: 'Came from' },
  fromCheckout: { bn: 'চেকআউট', en: 'Checkout' },
  fromLink: { bn: 'পেমেন্ট লিংক', en: 'Payment link' },
  fromStaff: { bn: 'স্টাফ রেকর্ড করেছে', en: 'Recorded by staff' },
  how: { bn: 'কীভাবে ভেরিফাই হয়েছে', en: 'How it was verified' },
  howHand: { bn: 'হাতে', en: 'By hand' },
  howPhone: { bn: 'লিসেনার ফোন', en: 'Listener phone' },
  howGateway: { bn: 'অটোমেটিক চেকআউট', en: 'Automated checkout' },
  who: { bn: 'কে করেছে', en: 'Who' },
  system: { bn: 'Lytro নিজে থেকে', en: 'Lytro, by itself' },
  whyRejected: { bn: 'রিজেক্টের কারণ', en: 'Why it was rejected' },
  testNote: {
    bn: 'টেস্ট পেমেন্ট, মোট হিসাবে ধরা হয় না।',
    en: 'A test payment, left out of the totals.',
  },
  openOrder: { bn: 'অর্ডার খুলুন', en: 'Open the order' },
  // C-73, C-74: the phone's receipts.
  rLead: {
    bn: 'লিসেনার ফোনে আসা সব পেমেন্ট SMS, অর্ডারে না মেলাগুলোও।',
    en: 'Every payment SMS your phone read, matched or not.',
  },
  rMatched: { bn: 'মিলেছে', en: 'Matched' },
  rUnmatched: { bn: 'অর্ডার মেলেনি', en: 'No order' },
  rTitle: { bn: 'ফোনের রিসিট', en: 'Phone receipt' },
  rGot: { bn: 'কখন এসেছে', en: 'Received' },
  rPhone: { bn: 'কোন ফোন', en: 'Which phone' },
  rGone: {
    bn: '90 দিন পর SMS-এর লেখা মুছে ফেলা হয়, TrxID আর টাকা থেকে যায়।',
    en: 'The SMS text is removed after 90 days. The TrxID and amount stay.',
  },
  rWaits: {
    bn: 'কোনো অর্ডারে এই TrxID নেই। কাস্টমার পেমেন্ট পেজে এই TrxID দিলে নিজে থেকে মিলে যাবে।',
    en: 'No order has this TrxID. If the shopper gives it on the payment page, it matches by itself.',
  },
  rEmpty: { bn: 'এখনো কোনো রিসিট আসেনি।', en: 'No receipts yet.' },
  rNoPhone: {
    bn: 'ফোন পেয়ার করলে রিসিট এখানে দেখা যাবে।',
    en: 'Receipts show here once a phone is paired.',
  },
  listenerSuffix: { bn: 'লিসেনার', en: 'listener' },
  // C-75, C-76: the couriers' payouts.
  payoutsLead: {
    bn: 'কুরিয়ার আপনাকে যে টাকা পাঠিয়েছে, তাদের নিজের হিসাবে। Lytro এগুলো অর্ডারের সাথে মেলায় না।',
    en: "What couriers paid you, in their own figures. Lytro doesn't match them against orders.",
  },
  payoutLine: {
    bn: '{{d}} · {{m}} · {{p}}টি পার্সেল, {{o}}টি Lytro-র অর্ডার',
    en: '{{d}} · {{m}} · {{p}} parcels, {{o}} Lytro orders',
  },
  payoutT: { bn: 'পেআউট {{p}}', en: 'Payout {{p}}' },
  pAmount: { bn: 'টাকা', en: 'Amount' },
  pCharges: { bn: 'চার্জ', en: 'Charges' },
  pTotal: { bn: 'মোট', en: 'Total' },
  pMethod: { bn: 'কীভাবে', en: 'Method' },
  pPaid: { bn: 'পেইড', en: 'Paid' },
  pMade: { bn: 'তৈরি', en: 'Made' },
  pOrders: { bn: 'এই পেআউটে আপনার অর্ডার', en: 'Your orders in this payout' },
  pOthers: {
    bn: 'আরও {{n}}টি পার্সেল Lytro থেকে বুক করা নয়।',
    en: "{{n}} more parcels weren't booked through Lytro.",
  },
  pNote: {
    bn: '{{c}} যেভাবে পাঠিয়েছে সেভাবেই। পার্সেল প্রতি টাকা {{c}} জানায় না।',
    en: 'As {{c}} sent them. {{c}} gives no amount per parcel.',
  },
  pEmpty: {
    bn: 'এখনো কোনো পেআউট নেই। কুরিয়ার টাকা পাঠালে রাতের চেকে এখানে আসবে।',
    en: 'No payouts yet. When a courier pays you, the night check brings it here.',
  },
  pNoCourier: {
    bn: 'কুরিয়ার কানেক্ট করলে তাদের পেআউট এখানে দেখাবে।',
    en: 'Connect a courier and its payouts show here.',
  },
  connectFirst: { bn: 'একটি কুরিয়ার কানেক্ট করুন', en: 'Connect a courier' },
} as const;

export type PaymentWordKey = keyof typeof WORDS;

/** One of the payments' lines in the app's language, its {{names}} filled in. */
export function yw(key: PaymentWordKey, values: Record<string, string | number> = {}): string {
  const text: string = WORDS[key][currentLanguage()];
  return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const value = values[name];
    return value === undefined ? '' : String(value);
  });
}
