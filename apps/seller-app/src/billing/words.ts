import { currentLanguage } from '../i18n';

/**
 * PR F's words, Bangla first: credits, plans, billing, usage, add-ons, invoices and paying Lytro. They are the web's own
 * (apps/dashboard/src/i18n/locales/money, shell, home; the payment page's apps/server/src/modules/payment-page/page/
 * words.ts with Lytro the payee) where the web has the line, and the approved sketch's (docs/brand/lytro-seller-app-v2.html,
 * G and E screens; SELLER-APP-DESIGN §7f's app-only words) where it draws the app's own. Digits stay Latin. Never a
 * "1 টাকা = 100 ক্রেডিট" line, never pay-as-you-go.
 */
const WORDS = {
  // The wallet tab (G-01…G-04)
  walletT: { bn: 'ওয়ালেট', en: 'Wallet' },
  yourCredits: { bn: 'আপনার ক্রেডিট', en: 'Your credits' },
  creditTopUp: { bn: 'ক্রেডিট টপ-আপ', en: 'Top up credits' },
  seePlans: { bn: 'প্ল্যান দেখুন', en: 'See plans' },
  topUpChecking: {
    bn: '{{amount}} টপ-আপ ({{credits}}) চেক হচ্ছে',
    en: '{{amount}} top-up ({{credits}}) being checked',
  },
  topUpRejected: {
    bn: '{{amount}} টপ-আপ রিজেক্ট হয়েছে: "{{note}}" ক্রেডিটে কিছু যোগ হয়নি।',
    en: '{{amount}} top-up was rejected: "{{note}}" Nothing was added to your credits.',
  },
  history: { bn: 'হিসাব', en: 'History' },
  nothingYet: { bn: 'এখনো কোনো ট্রানজ্যাকশন নেই।', en: 'Nothing yet.' },
  showEarlier: { bn: 'আগেরগুলো দেখুন', en: 'Show earlier' },
  prepaidCancelled: {
    bn: '{{plan}} রিনিউ হয়নি, তাই শপ রিড-অনলি আর {{n}} প্রিপেইড ক্রেডিট বাতিল হয়েছে।',
    en: "{{plan}} wasn't renewed, so the shop is read-only and {{n}} prepaid credits were cancelled.",
  },
  prepaidCancelledRow: { bn: 'প্রিপেইড ক্রেডিট বাতিল', en: 'Prepaid credits cancelled' },
  notRenewed: { bn: 'রিনিউ হয়নি', en: 'Not renewed' },
  takePlan: { bn: 'প্ল্যান নিন', en: 'Take a plan' },
  frozenNote: {
    bn: 'শপ বন্ধ থাকায় ক্রেডিট আটকে আছে। প্ল্যান নিলে আবার চলবে।',
    en: 'Your credits are frozen while the shop is closed. It opens with a plan.',
  },
  readOnlyBar: {
    bn: 'রিনিউ না করা পর্যন্ত শুধু দেখা যাবে। শপ অফলাইন।',
    en: 'View only until you renew. The shop is offline.',
  },
  renew: { bn: 'রিনিউ করুন', en: 'Renew' },
  today: { bn: 'আজ', en: 'Today' },
  yesterday: { bn: 'গতকাল', en: 'Yesterday' },
  paymentOf: { bn: '{{amount}} পেমেন্ট', en: '{{amount}} payment' },
  // The ledger's rows (money:row.*)
  'row.addon': { bn: 'অ্যাড-অন', en: 'Add-on' },
  'row.adjustment': { bn: 'সাপোর্ট টিমের অ্যাডজাস্টমেন্ট', en: 'Support adjustment' },
  'row.ai': { bn: 'চ্যাট AI উত্তর', en: 'Chat AI reply' },
  'row.carry_over': { bn: 'আগের শপ থেকে ট্রান্সফার', en: 'Carried over from your earlier shop' },
  'row.extraction': { bn: 'মেসেজ থেকে ঠিকানা পড়া', en: 'Address read from a message' },
  'row.fraud_check': { bn: 'ফেক অর্ডার চেক', en: 'Fake order check' },
  'row.order_fee': { bn: 'অর্ডার ফি', en: 'Order fee' },
  'row.order_unlock': { bn: 'অর্ডার ফি', en: 'Order fee' },
  'row.api_requests': { bn: 'API রিকোয়েস্ট', en: 'API requests' },
  'row.verification_fee': { bn: 'পেমেন্ট ভেরিফিকেশন ফি', en: 'Payment verification fee' },
  'row.plan_payment': { bn: 'প্ল্যান পেমেন্ট', en: 'Plan' },
  'row.product_fee': { bn: 'প্রোডাক্ট ফি', en: 'Product fee' },
  'row.reversal': { bn: 'চার্জ রিভার্সাল', en: 'Reversal' },
  'row.sms': { bn: 'SMS চার্জ', en: 'SMS' },
  'row.top_up': { bn: 'ক্রেডিট টপ-আপ', en: 'Top-up' },
  unitsAtRate: { bn: '{{units}} × {{rate}}', en: '{{units}} × {{rate}}' },
  // G-04 the top-up sheet
  topUpSub: {
    bn: 'কত টাকার টপ-আপ · কমপক্ষে {{min}} ({{minCredits}}), সর্বোচ্চ {{max}} ({{maxCredits}})',
    en: 'How much · at least {{min}} ({{minCredits}}), at most {{max}} ({{maxCredits}})',
  },
  becomes: { bn: '{{amount}} → {{credits}}', en: '{{amount}} → {{credits}}' },
  howToSend: { bn: 'যেভাবে পাঠাবেন', en: 'How to send' },
  topUpNote: {
    bn: 'পেমেন্ট ভেরিফাই হলে ক্রেডিট যোগ হবে। টপ-আপ করা ক্রেডিটের মেয়াদ নেই।',
    en: 'Credits are added once the payment is verified. Topped-up credits never expire.',
  },
  send: { bn: '{{amount}} পাঠান', en: 'Send {{amount}}' },
  topErr: {
    bn: '{{min}} টাকা থেকে {{max}} টাকার মধ্যে সিলেক্ট করুন।',
    en: 'Select an amount between {{min}} and {{max}} taka.',
  },
  // Plans (G-05…G-08, G-21)
  planT: { bn: 'প্ল্যান', en: 'Plan' },
  trialDaysLeft: { bn: 'ট্রায়ালের দিন বাকি', en: 'Trial days left' },
  thenAPlan: { bn: 'তারপর একটা প্ল্যান লাগবে', en: 'Then a plan is needed' },
  currentPlan: { bn: 'এখনকার প্ল্যান', en: 'Current plan' },
  badgeNew: { bn: 'নতুন', en: 'New' },
  badgeCurrent: { bn: 'এখনকার', en: 'Current' },
  perMonth: { bn: '/মাস', en: '/month' },
  creditMonthly: { bn: 'প্রতি মাসে {{credits}} পাবেন', en: 'Includes {{credits}} every month' },
  creditTerm: { bn: '{{months}} মাসে {{credits}} পাবেন', en: '{{credits}} over {{months}} months' },
  takeIt: { bn: '{{plan}} নিন', en: 'Choose {{plan}}' },
  goTo: { bn: 'আপগ্রেড করুন', en: 'Upgrade' },
  moveDown: { bn: 'প্ল্যান নিন', en: 'Choose plan' },
  together: {
    bn: '{{total}} একসাথে · ছাড় শুধু লিট্রো-র ফি থেকে, ক্রেডিট পুরোটাই',
    en: '{{total}} at once · the discount is off Lytro’s fee only, the credits are whole',
  },
  linePctFee: {
    bn: 'শিপ করা অর্ডারে {{pct}}% (কমপক্ষে {{min}})',
    en: '{{pct}}% of a shipped order (at least {{min}})',
  },
  lineProductFee: { bn: 'নতুন প্রোডাক্টে {{fee}}', en: '{{fee}} a new product' },
  lineOrders: { bn: 'মাসে {{n}} অর্ডার', en: '{{n}} orders a month' },
  lineOrdersAll: { bn: 'আনলিমিটেড অর্ডার', en: 'Unlimited orders' },
  lineProducts: { bn: '{{n}} প্রোডাক্ট', en: '{{n}} products' },
  lineProductsAll: { bn: 'আনলিমিটেড প্রোডাক্ট', en: 'Unlimited products' },
  lineSeats: { bn: '{{n}} সিট', en: '{{n}} seats' },
  lineDomain: { bn: 'নিজের ডোমেইন', en: 'Custom domain' },
  // G-06 / G-07 the plan sheet
  sheetTake: { bn: '{{plan}} নিন · {{amount}}', en: 'Take {{plan}} · {{amount}}' },
  sheetTakeTerm: { bn: '{{plan}} নিন · {{term}}', en: 'Take {{plan}} · {{term}}' },
  lytroFee: { bn: 'লিট্রো-র ফি', en: 'Lytro’s fee' },
  youGet: { bn: 'আপনি পাবেন', en: 'You get' },
  fromCredits: { bn: 'ক্রেডিট থেকে', en: 'From your credits' },
  creditsHas: { bn: 'আছে {{amount}}', en: 'You have {{amount}}' },
  planPayable: {
    bn: 'প্ল্যানে দেওয়া যাবে {{amount}} পর্যন্ত',
    en: 'Up to {{amount}} can pay for a plan',
  },
  creditsLow: {
    bn: 'আপনার ক্রেডিট পর্যাপ্ত নেই। ক্রেডিট টপ-আপ করুন অথবা {{wallets}} দিয়ে পেমেন্ট করুন।',
    en: 'Not enough; top up or pay by {{wallets}}',
  },
  creditsPlanNo: {
    bn: '{{plan}} দাম ক্রেডিট দিয়ে দেওয়া যায় না। ক্রেডিট আসবে পেমেন্ট চেক হওয়ার পরে।',
    en: '{{plan}} can’t be paid with credits. Its credits come once the payment is checked.',
  },
  prepaidNoPlan: {
    bn: 'প্ল্যানের সাথে পাওয়া ক্রেডিট দিয়ে প্ল্যানের দাম দেওয়া যায় না।',
    en: "Credits that came with a plan can't pay for a plan.",
  },
  sendMoneyLine: { bn: 'Send Money করে TrxID দিন', en: 'Send Money and enter the TrxID' },
  payAmount: { bn: '{{amount}} পেমেন্ট করুন', en: 'Pay {{amount}}' },
  payWith: { bn: '{{amount}} দিয়ে দিন', en: 'Pay with {{amount}}' },
  amountChanged: {
    bn: 'অ্যামাউন্ট এখন {{amount}}। দেখে নিয়ে আবার পেমেন্ট করুন।',
    en: 'The amount is now {{amount}}. Check it and pay again.',
  },
  planOn: {
    bn: '{{plan}} প্ল্যান অ্যাক্টিভ হয়েছে · মেয়াদ {{date}} পর্যন্ত',
    en: '{{plan}} is on · runs until {{date}}',
  },
  plPaid: { bn: 'রিনিউ হয়েছে · মেয়াদ {{date}} পর্যন্ত', en: 'Renewed · runs until {{date}}' },
  // G-08 upgrade
  unusedFee: { bn: '{{plan}}-এর বাকি {{n}} দিনের ফি', en: 'Fee for {{n}} unused {{plan}} days' },
  dueNow: { bn: 'দিতে হবে', en: 'Due now' },
  byCredits: { bn: 'ক্রেডিট দিয়ে · {{credits}}', en: 'With credits · {{credits}}' },
  startsNow: { bn: 'এখনই চালু হবে।', en: 'It starts at once.' },
  plUpgraded: {
    bn: '{{plan}} প্ল্যান অ্যাক্টিভ হয়েছে · নতুন মেয়াদ {{date}} পর্যন্ত',
    en: '{{plan}} is on · new period runs until {{date}}',
  },
  // Move down (E-07)
  dgTitle: { bn: '{{plan}}-এ ডাউনগ্রেড করুন', en: 'Move down to {{plan}}' },
  dgWhen: {
    bn: '{{date}} তারিখে, মেয়াদ শেষে। তার আগে কিছু বদলায় না, কিছু কাটা হয় না।',
    en: 'On {{date}}, at period end. Nothing changes or is charged before that.',
  },
  dgConfirm: { bn: '{{date}} থেকে প্ল্যান নিন', en: 'Choose it from {{date}}' },
  dgDone: {
    bn: '{{date}}-এ {{from}} থেকে {{to}} প্ল্যানে ডাউনগ্রেড হবে',
    en: 'Moving from {{from}} to {{to}} on {{date}}',
  },
  // G-21 read-only
  shop: { bn: 'শপ', en: 'Shop' },
  readOnly: { bn: 'রিড-অনলি', en: 'Read-only' },
  storefrontOffline: { bn: 'স্টোরফ্রন্ট অফলাইন', en: 'Storefront offline' },
  readOnlyLine: {
    bn: 'শপ রিড-অনলি, স্টোরফ্রন্ট বন্ধ। একটা প্ল্যান নিলেই আবার চালু হবে, সব ডেটা আছে।',
    en: 'The shop is read-only and the storefront is off. A plan turns it back on; all your data is kept.',
  },
  takeAPlan: { bn: 'একটা প্ল্যান নিন', en: 'Take a plan' },
  // Billing (E-04, E-05, G-09, G-10)
  billingT: { bn: 'বিলিং', en: 'Billing' },
  trialName: { bn: 'ট্রায়াল', en: 'Trial' },
  untilLeft: { bn: '{{date}} পর্যন্ত · {{n}} দিন বাকি', en: 'Until {{date}} · {{n}} days left' },
  changePlan: { bn: 'প্ল্যান বদলান', en: 'Change plan' },
  trustedLead: {
    bn: 'প্ল্যান চালু হয়ে গেছে। লিট্রো সাপোর্ট পেমেন্টটা মিলিয়ে দেখছে; মিলে গেলে আপনাকে আর কিছু করতে হবে না। টাকা না পাওয়া গেলে প্ল্যান আগের মতো হয়ে যাবে।',
    en: 'The plan is already on. Lytro support is matching the payment; once it matches there is nothing more to do. If no money is found, the plan goes back to how it was.',
  },
  trustedAddonLead: {
    bn: 'অ্যাড-অন চালু হয়ে গেছে। লিট্রো সাপোর্ট পেমেন্টটা মিলিয়ে দেখছে; মিলে গেলে আপনাকে আর কিছু করতে হবে না। টাকা না পাওয়া গেলে বন্ধ হয়ে যাবে।',
    en: 'The add-on is already on. Lytro support is matching the payment; once it matches there is nothing more to do. If no money is found, it turns off.',
  },
  creditsAfterCheck: {
    bn: '{{plan}} {{credits}} আসবে পেমেন্ট চেক হওয়ার পরে।',
    en: '{{plan}}’s {{credits}} come once the payment is checked.',
  },
  pendingNow: {
    bn: '{{amount}} পেমেন্ট ভেরিফাই করা হচ্ছে। কনফার্ম হওয়ার আগে আপনার প্ল্যানে কোনো চেঞ্জ হবে না।',
    en: '{{amount}} payment is being checked. Nothing changes until it is confirmed.',
  },
  trustedBackBar: {
    bn: '{{amount}} পেমেন্ট পাওয়া যায়নি · প্ল্যান আগের মতো হয়েছে',
    en: '{{amount}} payment not found · the plan is back as it was',
  },
  rejectedBar: {
    bn: '{{amount}} পেমেন্ট রিজেক্ট হয়েছে: "{{note}}" প্ল্যান বদলায়নি।',
    en: '{{amount}} payment was rejected: "{{note}}" The plan has not changed.',
  },
  seeNote: { bn: 'নোট দেখুন', en: 'See the note' },
  trustedBackLead: {
    bn: 'এই পেমেন্টে যা চালু হয়েছিল তা বন্ধ হয়েছে; প্ল্যান আগের মতো। সাপোর্টের নোট দেখে আবার পেমেন্ট করুন, বা সাপোর্টে লিখুন।',
    en: 'What this payment turned on is off again; the plan is back to how it was. Read the note from support and pay again, or write to support.',
  },
  rejectedLead: {
    bn: 'এই পেমেন্টে কিছু চালু হয়নি; প্ল্যান আর ক্রেডিট আগের মতোই। সাপোর্টের নোট দেখে আবার পেমেন্ট করুন, বা সাপোর্টে লিখুন।',
    en: 'Nothing was activated by this payment; the plan and your credits are as they were. Read the note from support and pay again, or write to support.',
  },
  noCreditGiven: {
    bn: 'ক্রেডিট দেওয়া হয়নি, তাই কাটারও কিছু নেই।',
    en: 'No credits were given, so there are none to take back.',
  },
  payAgain: { bn: 'আবার পেমেন্ট করুন', en: 'Pay again' },
  'st.awaiting': { bn: 'পেমেন্ট পেন্ডিং', en: 'Awaiting payment' },
  'st.checking': { bn: 'চেক হচ্ছে', en: 'Being checked' },
  'st.trusted': { bn: 'চালু · চেক হচ্ছে', en: 'On · being checked' },
  'st.paid': { bn: 'পেইড', en: 'Paid' },
  'st.rejected': { bn: 'রিজেক্টেড', en: 'Rejected' },
  'st.trustedBack': { bn: 'রিজেক্টেড · আগের মতো', en: 'Rejected · back as it was' },
  'st.expired': { bn: 'এক্সপায়ার্ড', en: 'Expired' },
  'st.cancelled': { bn: 'ক্যানসেলড', en: 'Cancelled' },
  'st.reversed': { bn: 'রিভার্সড', en: 'Reversed' },
  nameRenewal: { bn: '{{plan}} · {{term}} · রিনিউ', en: '{{plan}} · {{term}} · renewal' },
  nameFirst: { bn: '{{plan}} · {{term}}', en: '{{plan}} · {{term}}' },
  nameUpgrade: { bn: '{{plan}}-এ আপগ্রেড', en: 'Upgrade to {{plan}}' },
  nameTopUp: { bn: 'ক্রেডিট টপ-আপ', en: 'Credits top-up' },
  nameAddon: { bn: 'অ্যাড-অন · {{name}}', en: 'Add-on · {{name}}' },
  fromCreditsShort: { bn: 'ক্রেডিট থেকে', en: 'From your credits' },
  trx: { bn: 'TrxID {{trx}}', en: 'TrxID {{trx}}' },
  invoiceLine: { bn: 'ইনভয়েস {{no}}', en: 'Invoice {{no}}' },
  noTrx: { bn: 'পেমেন্ট জমা হয়নি', en: 'No payment submitted' },
  bank: { bn: 'ব্যাংক', en: 'Bank' },
  blEmpty: {
    bn: 'লিট্রোকে করা পেমেন্ট আর তার ইনভয়েস এখানে থাকবে। প্ল্যান নিলে বা টপ-আপ করলে প্রথমটা আসবে।',
    en: 'Your payments to Lytro and their invoices appear here. The first comes with a plan or a top-up.',
  },
  invoicesRow: { bn: 'ইনভয়েস', en: 'Invoices' },
  usageRow: { bn: 'ইউজেজ', en: 'Usage' },
  addonsRow: { bn: 'অ্যাড-অন', en: 'Add-ons' },
  closeShopRow: { bn: 'শপ বন্ধ করা', en: 'Closing the shop' },
  // The payment (E-05)
  paymentT: { bn: 'পেমেন্ট', en: 'Payment' },
  what: { bn: 'কী', en: 'For' },
  how: { bn: 'কীভাবে', en: 'How' },
  submittedAt: { bn: 'জমা দিয়েছেন', en: 'Submitted' },
  requestedAt: { bn: 'অনুরোধ', en: 'Requested' },
  taxInvoice: { bn: 'ট্যাক্স ইনভয়েস', en: 'Tax invoice' },
  afterPaid: { bn: 'পেইড হলে আসবে', en: 'Comes once paid' },
  awaitingLead: {
    bn: 'এই রিকোয়েস্টের জন্য এখনো পেমেন্ট সাবমিট করা হয়নি। {{hours}} ঘণ্টার মধ্যে পেমেন্ট করুন, না হলে রিকোয়েস্টটি এক্সপায়ার হবে। কোনো টাকা চার্জ হবে না।',
    en: 'No payment was submitted for this request. Pay within {{hours}} hours or it lapses; nothing is charged.',
  },
  checkingLead: {
    bn: 'লিট্রো সাপোর্ট পেমেন্টটা মিলিয়ে দেখছে, সাধারণত এক ঘণ্টার মধ্যে। কনফার্ম হওয়ার আগে কিছু বদলায় না; হলে আমরা জানাবো।',
    en: 'Lytro support is matching the payment, usually within an hour. Nothing changes before it is confirmed; we will tell you when it is.',
  },
  expiredLead: {
    bn: '24 ঘণ্টার মধ্যে পেমেন্ট না আসায় রিকোয়েস্টটি এক্সপায়ার হয়েছে। কিছু কাটা হয়নি। চাইলে আবার শুরু করুন।',
    en: 'No payment arrived within 24 hours, so the request lapsed. Nothing was charged. Start again when you like.',
  },
  cancelledLead: {
    bn: 'আপনি এই পেমেন্টটা ক্যানসেল করেছেন, বা এর জায়গায় নতুন একটা শুরু করেছেন। কিছু কাটা হয়নি।',
    en: 'You cancelled this payment, or started a new one in its place. Nothing was charged.',
  },
  supportNote: { bn: 'সাপোর্টের নোট: {{note}}', en: 'Note from support: {{note}}' },
  finishPaying: { bn: 'পেমেন্ট শেষ করুন', en: 'Finish paying' },
  cancelThis: { bn: 'এই পেমেন্ট ক্যানসেল করুন', en: 'Cancel this payment' },
  cancelledToast: {
    bn: 'পেমেন্ট ক্যানসেল হয়েছে। কিছু কাটা হয়নি।',
    en: 'Payment cancelled. Nothing was charged.',
  },
  // E-09 stopping at the period's end (the server closes no shop on a plan: LIF-01)
  stopTitle: { bn: 'সাবস্ক্রিপশন বন্ধ করতে চান?', en: 'Stop the subscription?' },
  stopNote: {
    bn: 'প্ল্যানের মেয়াদ শেষ হলে শপটি গ্রেস পিরিয়ডে থাকবে। {{viewOnly}} দিন পর শুধু দেখা যাবে, কোনো পরিবর্তন করা যাবে না। {{deleted}} দিন পর শপের ডেটা ডিলিট হবে। এর আগে যেকোনো সময় প্ল্যান রিনিউ করে আবার চালু করতে পারবেন।',
    en: 'At period end the shop enters grace, is view-only after {{viewOnly}} days and its data is deleted at day {{deleted}}. Undo any time before.',
  },
  stopBtn: { bn: '{{date}}-এ বন্ধ করুন', en: 'Stop on {{date}}' },
  keep: { bn: 'রাখুন', en: 'Keep it' },
  stopBanner: {
    bn: 'সাবস্ক্রিপশন {{date}}-এ শেষ হবে। এরপর গ্রেস পিরিয়ড, তারপর শপ বন্ধ হবে।',
    en: 'The subscription ends on {{date}}. Then grace, then the shop closes.',
  },
  undo: { bn: 'ফিরিয়ে নিন', en: 'Undo' },
  undone: {
    bn: 'চেঞ্জ ক্যানসেল করা হয়েছে · আগের প্ল্যান অ্যাক্টিভ থাকবে',
    en: 'Undone · the plan runs on as before',
  },
  // Usage (G-12)
  usageT: { bn: 'ইউজেজ', en: 'Usage' },
  usageLead: {
    bn: '{{plan}} · এই মাস · সব ফি ক্রেডিটে',
    en: '{{plan}} · this month · every fee in credits',
  },
  usageCycle: { bn: '{{plan}} · {{from}} – {{to}}', en: '{{plan}} · {{from}} to {{to}}' },
  'u.products': { bn: 'প্রোডাক্ট', en: 'Products' },
  'u.seats': { bn: 'সিট', en: 'Seats' },
  'u.storage': { bn: 'স্টোরেজ', en: 'Storage' },
  'u.requests': { bn: 'API রিকোয়েস্ট', en: 'API requests' },
  'u.orders': { bn: 'অর্ডার', en: 'Orders' },
  'u.orders_daily': { bn: 'আজকের অর্ডার', en: 'Orders today' },
  'u.essential_sms': { bn: 'ফ্রি SMS', en: 'Free SMS' },
  noLimit: { bn: 'আনলিমিটেড', en: 'unlimited' },
  feesT: { bn: 'কোন কাজে কত ক্রেডিট', en: 'What each job costs' },
  feeOrder: { bn: 'অর্ডার ফি (শিপ বা বুক হলে)', en: 'Order fee (when shipped or booked)' },
  feeOrderV: { bn: '{{pct}}%, কমপক্ষে {{min}}', en: '{{pct}}%, at least {{min}}' },
  feeProduct: { bn: 'নতুন প্রোডাক্ট', en: 'A new product' },
  feeSms: { bn: 'SMS, প্রতি পার্ট', en: 'SMS, per part' },
  feeRead: { bn: 'AI মেসেজ পড়া', en: 'AI message read' },
  feeReadSub: { bn: 'কিছু পেলে তবেই', en: 'Only when it finds something' },
  feeFraud: { bn: 'ফেক অর্ডার চেক', en: 'Fake order check' },
  feeListener: { bn: 'পেমেন্ট ভেরিফাই (লিসেনার)', en: 'Payment check (listener)' },
  feeWhole: {
    bn: 'শতাংশের ফি পয়সা পর্যন্ত গোনা হয়, তাই সবসময় পুরো ক্রেডিট।',
    en: 'A percentage fee is worked out to the paisa, so it is always whole credits.',
  },
  seeAddons: { bn: 'অ্যাড-অন দেখুন', en: 'See add-ons' },
  // Add-ons (G-13)
  addonsT: { bn: 'অ্যাড-অন', en: 'Add-ons' },
  addonsLead: {
    bn: 'প্ল্যান না বদলে একটা লিমিট বাড়ান। টপ-আপ করা ক্রেডিট, বিকাশ বা নগদে দেওয়া যায়।',
    en: 'Raise one limit without changing plans. Pay with topped-up credits, bKash or Nagad.',
  },
  inTaka: { bn: 'টাকায় দিলে', en: 'Paying in taka' },
  addonPrice: { bn: '{{price}}/মাস · {{credits}}', en: '{{price}}/month · {{credits}}' },
  buy: { bn: 'কিনুন', en: 'Buy' },
  needsPlan: { bn: 'প্ল্যান লাগবে', en: 'Needs a plan' },
  renewFirst: { bn: 'আগে রিনিউ', en: 'Renew first' },
  active: { bn: 'চালু', en: 'Active' },
  trialAddons: {
    bn: 'ট্রায়ালে অ্যাড-অন কেনা যায় না। আগে একটা প্ল্যান নিন।',
    en: 'Add-ons cannot be bought on the trial. Pick a plan first.',
  },
  addonTrusted: {
    bn: '{{amount}}-এর "{{name}}" চালু হয়েছে, পেমেন্ট চেক হচ্ছে। টাকা না পাওয়া গেলে বন্ধ হয়ে যাবে।',
    en: '"{{name}}" ({{amount}}) is on and its payment is being checked. If no money is found, it turns off.',
  },
  addonChecking: {
    bn: '{{amount}}-এর "{{name}}" পেমেন্ট ভেরিফাই করা হচ্ছে। কনফার্ম হলে চালু হবে; আমরা জানাবো।',
    en: 'Your {{amount}} payment for "{{name}}" is being checked. It turns on once confirmed; we’ll let you know.',
  },
  addonBack: {
    bn: '{{amount}}-এর "{{name}}" পেমেন্ট রিজেক্ট হয়েছে: "{{note}}" অ্যাড-অনটি বন্ধ হয়েছে।',
    en: '"{{name}}" ({{amount}}) was rejected: "{{note}}" The add-on is off.',
  },
  addonRejected: {
    bn: '{{amount}}-এর "{{name}}" পেমেন্ট রিজেক্ট হয়েছে: "{{note}}" কিছু যোগ হয়নি।',
    en: '{{amount}} payment for "{{name}}" was rejected: "{{note}}" Nothing was added.',
  },
  'ao.products': { bn: 'আরও {{n}} প্রোডাক্ট', en: 'Extra {{n}} products' },
  'ao.staff': { bn: 'আরও {{n}} স্টাফ', en: '{{n}} more staff' },
  'ao.storage_mb': { bn: '{{n}} স্টোরেজ', en: '{{n}} storage' },
  buyTitle: { bn: '{{name}} কিনুন', en: 'Buy {{name}}' },
  dueNowAddon: { bn: 'এখন ডিউ', en: 'Due now' },
  addonNowNote: {
    bn: '{{date}} পর্যন্ত বাকি {{count}} দিনের জন্য; এরপর প্ল্যানের সাথে {{amount}}।',
    en: 'For the {{count}} days left to {{date}}; then {{amount}} with the plan.',
  },
  fromCreditsNow: { bn: 'ক্রেডিট থেকে · এখনই চালু', en: 'From your credits · active at once' },
  walletsActive: { bn: '{{wallets}} দিয়ে পেমেন্ট করুন', en: 'Pay by {{wallets}}' },
  activeWhenConfirmed: { bn: 'কনফার্ম হলে চালু', en: 'Active when confirmed' },
  notEnough: { bn: 'যথেষ্ট নেই', en: 'not enough' },
  buyFor: { bn: 'কিনুন · {{amount}}', en: 'Buy · {{amount}}' },
  addonBought: { bn: '{{name}} চালু', en: '{{name}} active' },
  // Invoices (G-38)
  invoicesT: { bn: 'ইনভয়েস', en: 'Invoices' },
  invoicesLead: {
    bn: 'পেমেন্ট চেক হওয়ার পরে ইনভয়েস আসে।',
    en: 'An invoice comes once its payment is checked.',
  },
  invTopUp: { bn: 'টপ-আপ', en: 'Top-up' },
  invAddon: { bn: 'অ্যাড-অন', en: 'Add-on' },
  // Paying Lytro (G-40…G-56)
  payT: { bn: 'পেমেন্ট', en: 'Payment' },
  payingFor: { bn: 'যেটার জন্য পেমেন্ট', en: 'Paying for' },
  payNow: { bn: 'এখন পেমেন্ট', en: 'To pay now' },
  mobileBanking: { bn: 'মোবাইল ব্যাংকিং', en: 'Mobile Banking' },
  bankTransfer: { bn: 'ব্যাংক ট্রান্সফার', en: 'Bank Transfer' },
  noPin: { bn: 'লিট্রো কখনো PIN বা OTP চায় না', en: 'Lytro never asks for your PIN or OTP' },
  'way.automated': {
    bn: '{{wallet}} অ্যাপে পে করবেন, ফিরে এলে নিজে থেকে যোগ হবে',
    en: 'Pay in the {{wallet}} app; it is added by itself when you come back',
  },
  'way.listener': {
    bn: 'Send Money করে ট্রান্সজেকশন আইডি দিন · SMS মিলিয়ে নিজে থেকে ভেরিফাই হয়',
    en: 'Send Money and enter the transaction ID · the SMS verifies it by itself',
  },
  'way.manual': {
    bn: 'Send Money করে ট্রান্সজেকশন আইডি দিন · Lytro চেক করে কনফার্ম করবে',
    en: 'Send Money and enter the transaction ID · Lytro checks and confirms',
  },
  'way.bank': {
    bn: 'টাকা পাঠিয়ে রেফারেন্স দিন · Lytro চেক করে কনফার্ম করবে',
    en: 'Send the money and enter the reference · Lytro checks and confirms',
  },
  handT: { bn: '{{wallet}}-এ নিয়ে যাওয়া হচ্ছে…', en: 'Taking you to {{wallet}}…' },
  handP: { bn: 'পেমেন্ট শেষ হলে এখানেই ফিরবেন।', en: 'You come back here when it is done.' },
  goOn: { bn: 'এগিয়ে যান', en: 'Continue' },
  sendYourself: { bn: 'নিজে টাকা পাঠান', en: 'Send it yourself' },
  gwCancelT: { bn: '{{wallet}}-এ পেমেন্ট শেষ হয়নি', en: 'You did not finish on {{wallet}}' },
  gwFailT: { bn: '{{wallet}} পেমেন্টটি নিতে পারেনি', en: '{{wallet}} could not take the payment' },
  gwP: {
    bn: 'আবার চেষ্টা করুন, অথবা নিজে টাকা পাঠিয়ে TrxID দিন।',
    en: 'Try again, or send the money yourself and enter the TrxID.',
  },
  gwRetry: { bn: 'আবার {{wallet}}-এ যান', en: 'Try {{wallet}} again' },
  checkingT: { bn: 'SMS মেলানো হচ্ছে…', en: 'Matching the SMS…' },
  checkingP: {
    bn: 'সাধারণত 10 সেকেন্ড লাগে। এই পেজে থাকুন।',
    en: 'Usually about 10 seconds. Stay on this page.',
  },
  trxId: { bn: 'ট্রান্সজেকশন আইডি', en: 'Transaction ID' },
  sentFrom: { bn: 'যে নম্বর থেকে', en: 'Sent from' },
  paidT: { bn: 'পেমেন্ট হয়েছে', en: 'Paid' },
  paidPlanP: {
    bn: '{{plan}} চালু থাকছে · {{date}} পর্যন্ত। আপনার আর কিছু করতে হবে না।',
    en: '{{plan}} runs on · until {{date}}. There is nothing more to do.',
  },
  paidTopUpP: {
    bn: '{{credits}} যোগ হয়েছে। আপনার আর কিছু করতে হবে না।',
    en: '{{credits}} added. There is nothing more to do.',
  },
  paidOtherP: { bn: 'আপনার আর কিছু করতে হবে না।', en: 'There is nothing more to do.' },
  forWhat: { bn: 'যেটার জন্য', en: 'For' },
  money: { bn: 'টাকা', en: 'Amount' },
  methodK: { bn: 'মেথড', en: 'Method' },
  timeK: { bn: 'সময়', en: 'Time' },
  stateK: { bn: 'অবস্থা', en: 'State' },
  toBilling: { bn: 'বিলিংয়ে যান', en: 'Go to billing' },
  toWallet: { bn: 'ওয়ালেটে যান', en: 'Go to the wallet' },
  toHome: { bn: 'হোমে যান', en: 'Go home' },
  tfPlanT: { bn: 'প্ল্যান চালু হয়েছে', en: 'Your plan is on' },
  tfAddonT: { bn: 'অ্যাড-অন চালু হয়েছে', en: 'Your add-on is on' },
  tfPlanP: {
    bn: 'পেমেন্ট চেক হচ্ছে। মিলে গেলে আপনাকে আর কিছু করতে হবে না। টাকা না পাওয়া গেলে প্ল্যান আগের মতো হয়ে যাবে।',
    en: 'The payment is being checked. Once it matches there is nothing more to do. If no money is found, the plan goes back to how it was.',
  },
  tfAddonP: {
    bn: 'পেমেন্ট চেক হচ্ছে। মিলে গেলে আপনাকে আর কিছু করতে হবে না। টাকা না পাওয়া গেলে অ্যাড-অন বন্ধ হয়ে যাবে।',
    en: 'The payment is being checked. Once it matches there is nothing more to do. If no money is found, the add-on turns off.',
  },
  tfUntil: { bn: '{{what}} · {{date}} পর্যন্ত', en: '{{what}} · until {{date}}' },
  creditsWhenTaken: {
    bn: '{{plan}} নিলে: {{credits}} আসবে পেমেন্ট চেক হওয়ার পরে।',
    en: 'With {{plan}}: {{credits}} come once the payment is checked.',
  },
  lytroConfirms: { bn: 'Lytro চেক করে কনফার্ম করবে', en: 'Lytro will check and confirm' },
  topUpWaitP: {
    bn: 'যাচাই হলে ক্রেডিট যোগ হবে। এই পেজ বন্ধ করলেও হবে।',
    en: 'Credits are added once it is checked. You can close this page.',
  },
  topUpFor: { bn: 'ক্রেডিট টপ-আপ · {{credits}}', en: 'Credits top-up · {{credits}}' },
  waitOpen: {
    bn: 'আপনার আরেকটা পেমেন্ট এখনো চেক হচ্ছে, তাই এটা চেক হওয়ার পরে চালু হবে।',
    en: 'Another payment of yours is still being checked, so this one turns on after its check.',
  },
  waitRejected: {
    bn: 'আগের একটা পেমেন্ট রিজেক্ট হয়েছিল, তাই এবার চেক হওয়ার পরে চালু হবে।',
    en: 'An earlier payment was rejected, so this one turns on after its check.',
  },
  manualP: {
    bn: 'সাধারণত কিছুক্ষণের মধ্যে। এই পেজ বন্ধ করলেও হবে।',
    en: 'Usually within a short while. You can close this page.',
  },
  lateT: { bn: 'আমরা শিগগিরই কনফার্ম করব', en: 'We will confirm shortly' },
  lateP: { bn: 'এই পেজ বন্ধ করলেও হবে।', en: 'You can close this page.' },
  notified: { bn: 'কনফার্ম হলে নোটিফিকেশন পাবেন।', en: 'You get a notification once confirmed.' },
  reviewT: { bn: 'টাকা মিলছে না', en: 'The amount did not match' },
  reviewP: {
    bn: 'যে টাকা এসেছে তা এই পেমেন্টের সাথে মিলছে না। Lytro দেখে জানাবে; আপনার এখন কিছু করতে হবে না।',
    en: 'The money that arrived does not match this payment. Lytro will check and let you know; nothing to do now.',
  },
  reviewSenderT: { bn: 'নম্বর মিলছে না', en: 'The number did not match' },
  reviewSenderP: {
    bn: 'আপনার লেখা নম্বর থেকে এই টাকা আসেনি। Lytro দেখে জানাবে; আপনার এখন কিছু করতে হবে না।',
    en: 'This money did not come from the number you entered. Lytro will check and let you know; nothing to do now.',
  },
  reviewOtherT: { bn: 'Lytro চেক করে জানাবে', en: 'Lytro will check and let you know' },
  reviewOtherP: { bn: 'আপনার এখন কিছু করতে হবে না।', en: 'Nothing to do now.' },
  rejectedT: { bn: 'পেমেন্ট কনফার্ম হয়নি', en: 'Payment not confirmed' },
  tfPlanBack: {
    bn: 'এই TrxID-র টাকা আসেনি, তাই প্ল্যান আগের মতো হয়ে গেছে।',
    en: 'No money arrived for this TrxID, so the plan went back to how it was.',
  },
  tfAddonBack: {
    bn: 'এই TrxID-র টাকা আসেনি, তাই অ্যাড-অন বন্ধ হয়ে গেছে।',
    en: 'No money arrived for this TrxID, so the add-on is off.',
  },
  lytroSaid: { bn: 'Lytro বলেছে: "{{note}}"', en: 'Lytro said: "{{note}}"' },
  payAgainFromBilling: {
    bn: 'বিলিং থেকে আবার পে করতে পারবেন।',
    en: 'You can pay again from Billing.',
  },
  expiredT: { bn: 'সময় শেষ হয়ে গেছে', en: 'This payment has expired' },
  expiredP: {
    bn: 'টাকা পাঠিয়ে থাকলে Lytro সাপোর্টকে ট্রান্সজেকশন আইডি জানান। না পাঠিয়ে থাকলে আবার শুরু করুন।',
    en: 'If you already sent the money, give Lytro support the transaction ID. If not, start again.',
  },
  cancelledT: { bn: 'এই পেমেন্ট ক্যানসেল করা হয়েছে', en: 'This payment was cancelled' },
  cancelledP: { bn: 'নতুন করে পে করতে আবার শুরু করুন।', en: 'Start again to pay.' },
  noMethodsT: {
    bn: 'Lytro এখন অনলাইনে পেমেন্ট নিচ্ছে না',
    en: 'Lytro is not taking online payments right now',
  },
  // The Send Money and bank screens (G-46, G-46b, G-47, G-56): the web payment page's own words
  ppNoteLead: { bn: 'নোট:', en: 'Note:' },
  ppNote: {
    bn: 'টাকা পাঠানোর 5-10 সেকেন্ড পর ভেরিফাই করবেন।',
    en: 'verify 5 to 10 seconds after sending the money.',
  },
  ppEnterTrx: { bn: 'ট্রান্সজেকশন আইডি দিন', en: 'Enter the transaction ID' },
  ppSender: { bn: 'যে নম্বর থেকে পাঠালেন', en: 'The number you sent from' },
  ppInstructions: { bn: 'নির্দেশনা', en: 'INSTRUCTIONS' },
  ppCopy: { bn: 'কপি', en: 'Copy' },
  ppCopied: { bn: 'নম্বর কপি হয়েছে: {{n}}', en: 'Number copied: {{n}}' },
  ppVerify: { bn: 'ভেরিফাই করুন', en: 'VERIFY TRANSACTION' },
  ppUsed: {
    bn: 'এই ট্রান্সেকশন আইডি ইতিমধ্যে ব্যবহৃত হয়েছে',
    en: 'This transaction ID has already been used',
  },
  ppBadShape: { bn: '6 থেকে 20টি অক্ষর বা সংখ্যা দিন', en: 'Use 6 to 20 letters and digits' },
  ppBadRef: { bn: 'ব্যাংকের রেফারেন্সটি ঠিক করে দিন', en: 'Check the bank reference' },
  ppBadSender: { bn: 'মোবাইল নম্বরটি ঠিক করে দিন', en: 'Check the mobile number' },
  ppSecured: {
    bn: '🔒 Secured by Lytro · এই পেজ কখনো PIN বা OTP চায় না',
    en: '🔒 Secured by Lytro · This page never asks for your PIN or OTP',
  },
  ppEnterRef: { bn: 'ব্যাংকের রেফারেন্স দিন', en: 'Enter the bank reference' },
  ppBankStep1: { bn: 'এই অ্যাকাউন্টে {{a}} টাকা পাঠান:', en: 'Send {{a}} taka to this account:' },
  ppBankStep2: {
    bn: 'পাঠানোর পর উপরের বক্সে রেফারেন্স দিয়ে ভেরিফাই করুন।',
    en: 'Then enter the reference in the box above and verify.',
  },
  ppBankName: { bn: 'ব্যাংক', en: 'Bank' },
  ppAcctName: { bn: 'অ্যাকাউন্টের নাম', en: 'Account name' },
  ppAcctNo: { bn: 'অ্যাকাউন্ট নম্বর', en: 'Account number' },
  ppBranch: { bn: 'শাখা', en: 'Branch' },
  ppRouting: { bn: 'রাউটিং', en: 'Routing' },
  ppSwift: { bn: 'SWIFT', en: 'SWIFT' },
  // Home's plan cards (G-16…G-21)
  homeTrial: {
    bn: 'ট্রায়াল {{n}} দিন পর শেষ হবে ({{date}})।',
    en: 'The trial ends in {{n}} days ({{date}}).',
  },
  homeTrialTomorrow: { bn: 'ট্রায়াল আগামীকাল শেষ হবে।', en: 'The trial ends tomorrow.' },
  homeKeepOn: {
    bn: 'শপ চালু রাখতে একটা প্ল্যান নিন।',
    en: 'Take a plan to keep the shop running.',
  },
  homeKeepOnToday: {
    bn: 'শপ চালু রাখতে আজই একটা প্ল্যান নিন।',
    en: 'Take a plan today to keep the shop running.',
  },
  homeCheapest: { bn: '{{plan}} মাসে {{price}}।', en: '{{plan}} is {{price}} a month.' },
  homeTrialOver: { bn: 'ট্রায়াল শেষ।', en: 'The trial has ended.' },
  homeTrialGrace: {
    bn: '{{n}} দিনের মধ্যে একটা প্ল্যান নিন, নইলে শপ রিড-অনলি হবে আর স্টোরফ্রন্ট অফলাইন হবে। সব ডেটা থাকবে।',
    en: 'Take a plan within {{n}} days, or the shop becomes read-only and the storefront goes offline. All your data is kept.',
  },
  homePlanEnds: {
    bn: '{{plan}} {{n}} দিন পর শেষ হবে ({{date}})।',
    en: '{{plan}} ends in {{n}} days ({{date}}).',
  },
  homeCreditsGo: {
    bn: 'রিনিউ না করলে {{credits}} বাতিল হবে।',
    en: "If you don't renew, {{credits}} will be cancelled.",
  },
  homeRenewSoon: {
    bn: 'কোনো বাধা এড়াতে এখনই রিনিউ করুন।',
    en: 'Renew now to avoid any interruption.',
  },
  homePlanOver: { bn: '{{plan}} মেয়াদ শেষ।', en: '{{plan}} has ended.' },
  homePlanGraceCredits: {
    bn: '{{date}} মধ্যে রিনিউ করুন, নইলে শপ রিড-অনলি হবে আর {{credits}} বাতিল হবে।',
    en: 'Renew by {{date}}, or the shop becomes read-only and {{credits}} are cancelled.',
  },
  homePlanGrace: {
    bn: '{{date}} মধ্যে রিনিউ করুন, নইলে শপ রিড-অনলি হবে।',
    en: 'Renew by {{date}}, or the shop becomes read-only.',
  },
  renewAt: { bn: '{{price}}-এ রিনিউ', en: 'Renew for {{price}}' },
  close: { bn: 'বন্ধ করুন', en: 'Close' },
  back: { bn: 'পেছনে', en: 'Back' },
  // C-88 the banners (shell:*, money:p99.*, notices:p37*), in the order they win
  urgent: { bn: 'জরুরি', en: 'Urgent' },
  savePaused: { bn: 'সেভ এখন বন্ধ।', en: 'Saving paused.' },
  cantSave: {
    bn: 'একটা সমস্যার কারণে কয়েক মিনিট কোনো পরিবর্তন সেভ হবে না। সবকিছু দেখতে পারবেন, একটু পরে আবার চেষ্টা করুন।',
    en: "Because of a problem, changes won't be saved for a few minutes. You can still see everything; please try again shortly.",
  },
  limited: {
    bn: 'কিছুক্ষণ এক্সপোর্ট, রিপোর্ট আর মেসেজ থেকে অর্ডার পড়া বন্ধ থাকবে। অর্ডার আর পেমেন্ট ঠিকমতো চলছে।',
    en: 'Exports, reports and reading orders from messages are paused for a while. Orders and payments work as usual.',
  },
  maintIn: {
    bn: 'মেইনটেন্যান্স {{t}} পরে: {{w}}। তখন Lytro কিছুক্ষণ বন্ধ থাকতে পারে।',
    en: 'Maintenance in {{t}}: {{w}}. Lytro may be unavailable for a while.',
  },
  maintNow: {
    bn: 'মেইনটেন্যান্স চলছে, {{e}} পর্যন্ত। কিছু কাজ হয়তো হবে না; সেভ করা কিছু হারাবে না।',
    en: 'Maintenance under way until {{e}}. Some actions may fail; nothing saved is lost.',
  },
  durDays: { bn: '{{count}} দিন', en: '{{count}} d' },
  durHours: { bn: '{{count}} ঘণ্টা', en: '{{count}} h' },
  durMins: { bn: '{{count}} মিনিট', en: '{{count}} min' },
  details: { bn: 'বিস্তারিত', en: 'Details' },
  bounce: {
    bn: 'আপনার ইমেইলে মেইল পৌঁছাচ্ছে না, তাই Lytro এখন আর ইমেইল পাঠাচ্ছে না।',
    en: "Email to you isn't arriving, so Lytro has stopped emailing you.",
  },
  bounceFix: { bn: 'ইমেইল ঠিক করুন', en: 'Fix email' },
  bTrial: {
    bn: 'ট্রায়ালের {{n}} দিন বাকি। শেষ হওয়ার আগে একটা প্ল্যান নিন, কিছু হারাবে না।',
    en: '{{n}} days left in the trial. Pick a plan before it ends; nothing is lost.',
  },
  bTrialSoon: { bn: 'ট্রায়াল {{n}} দিনে শেষ।', en: 'The trial ends in {{n}} days.' },
  bGrace: {
    bn: 'প্ল্যান {{n}} দিন আগে শেষ হয়েছে। বিক্রি চালু রাখতে রিনিউ করুন।',
    en: 'The plan ended {{n}} days ago. Renew to keep selling.',
  },
  // PLAY-RELEASE-PLAN §2: the Play build's grace banner, the state only.
  bGracePlay: {
    bn: 'প্ল্যান {{n}} দিন আগে শেষ হয়েছে। কিছু দিন পর শপ রিড-অনলি হবে।',
    en: 'The plan ended {{n}} days ago. In a few days the shop becomes read-only.',
  },
  // C-84 the set-up checklist (home:ck*)
  setupTitle: { bn: 'শপ প্রস্তুত করুন', en: 'Get your shop ready' },
  setupDone: { bn: '{{done}}/{{total}} হয়েছে', en: '{{done}} of {{total}} done' },
  setupLater: { bn: 'পরে, দরকার হলে', en: 'Later, when you need them' },
  ckShop: { bn: 'শপ তৈরি', en: 'Shop created' },
  ckDelivery: { bn: 'ডেলিভারি চার্জ', en: 'Delivery charges' },
  ckDeliveryD: {
    bn: '{{area}}র ভেতরে {{inside}} · বাইরে {{outside}}',
    en: 'Inside {{area}} {{inside}} · outside {{outside}}',
  },
  ckProduct: { bn: 'প্রথম প্রোডাক্ট যোগ করুন', en: 'Add your first product' },
  ckShare: { bn: 'শপের লিংক শেয়ার করুন', en: 'Share your shop link' },
  ckLogo: { bn: 'লোগো আপলোড করুন', en: 'Upload your logo' },
  ckWallet: { bn: 'পেমেন্টের জন্য ওয়ালেট নম্বর দিন', en: 'Add a wallet number for payments' },
  ckPhone: { bn: 'ফোন নম্বর দিন — অর্ডারের SMS পেতে', en: 'Add your phone number — for order SMS' },
  ckPhoneD: {
    bn: 'কাস্টমারও তখন বিকাশ-নগদে পে করতে পারবে',
    en: 'Customers can then pay by bKash and Nagad too',
  },
  ckCourier: { bn: 'কুরিয়ার কানেক্ট করুন', en: 'Connect a courier' },
  ckCourierD: { bn: 'Steadfast, Pathao বা RedX', en: 'Steadfast, Pathao or RedX' },
  ckSms: { bn: 'SMS ইভেন্ট সিলেক্ট করুন', en: 'Choose SMS events' },
  ckListener: { bn: 'লিসেনার ফোন পেয়ার করুন', en: 'Pair a listener phone' },
  ckApi: { bn: 'API কী তৈরি করুন', en: 'Create an API key' },
  // C-90 a suspended shop (money:unav*): never why
  unavTitle: { bn: 'শপ এখন খোলা যাচ্ছে না', en: 'Your shop is not available right now' },
  unavNote: { bn: 'সাহায্যের জন্য সাপোর্টে যোগাযোগ করুন।', en: 'Contact support for help.' },
  lytroSupport: { bn: 'Lytro সাপোর্ট', en: 'Lytro support' },
  seeCredits: { bn: 'ক্রেডিট দেখুন', en: 'See credits' },
  signOut: { bn: 'লগআউট', en: 'Sign out' },
  // C-91 an important notice's prompt (notices:p37*)
  fromLytro: { bn: 'Lytro থেকে', en: 'From Lytro' },
  sevImportant: { bn: 'গুরুত্বপূর্ণ', en: 'Important' },
  'cat.rate_change': { bn: 'রেট বদল', en: 'Rate change' },
  'cat.maintenance': { bn: 'মেইনটেন্যান্স', en: 'Maintenance' },
  'cat.new_feature': { bn: 'নতুন ফিচার', en: 'New feature' },
  'cat.policy': { bn: 'নীতি', en: 'Policy' },
  'cat.security': { bn: 'সিকিউরিটি', en: 'Security' },
  'cat.general': { bn: 'সাধারণ', en: 'General' },
  promptOf: { bn: '{{n}}/{{t}}', en: '{{n}} of {{t}}' },
  promptRead: { bn: 'পড়ুন', en: 'Read it' },
  promptLater: { bn: 'পরে', en: 'Later' },
  jobAck: {
    bn: '{{count}}টি নোটিশে "বুঝেছি" চাপুন',
    en: '{{count}} notices need your "I understand"',
  },
} as const;

export type BillingWordKey = keyof typeof WORDS;

/** One of PR F's lines in the app's language, its {{names}} filled in. */
export function bw(key: BillingWordKey, values: Record<string, string | number> = {}): string {
  const text: string = WORDS[key][currentLanguage()];
  return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const value = values[name];
    return value === undefined ? '' : String(value);
  });
}

/** A key built from a server value (a ledger row's type, a state), when it names a known line. */
export function bwOf(prefix: string, value: string): string | null {
  const key = `${prefix}${value}`;
  return key in WORDS ? bw(key as BillingWordKey) : null;
}
