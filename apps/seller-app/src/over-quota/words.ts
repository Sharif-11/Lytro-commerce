import { currentLanguage } from '../i18n';

/**
 * OVER-QUOTA-ORDERS-DESIGN's words (approved by the owner 2026-12-22), Bangla first: the locked orders, the limits'
 * sheets, a smaller plan's and a renewal's extra, and the rates. They are the web's own (apps/dashboard/src/i18n/locales
 * orders, shop, menu, money and shell `oq.*`) and the sketch's (docs/brand/lytro-seller-app-v2.html, OQ-* screens) where
 * the app draws its own. Final figures and buttons only: no rounding, no formula. Full is "ফুল", never "ভরা"; storage is
 * in MB; the app says "দিতে হবে" where the web says "এখন দিতে হবে". Bangla's "one" covers 0, so a count is always
 * {{count}}.
 */
const WORDS = {
  // A locked order (OQ-02, OQ-05, OQ-06; the web's orders oq.*)
  title: { bn: 'অর্ডারটি লক করা', en: 'This order is locked' },
  body: {
    bn: 'এই মাসের {{count}}টা অর্ডার শেষ, তাই কাস্টমারের নাম, ফোন নম্বর, ঠিকানা লক করা হয়েছে।',
    en: "This month's {{count}} orders are used up, so the customer's name, phone number and address are locked.",
  },
  trialBody: {
    bn: 'ট্রায়ালের {{count}}টা অর্ডার শেষ, তাই কাস্টমারের নাম, ফোন নম্বর, ঠিকানা লক করা হয়েছে।',
    en: "The trial's {{count}} orders are used up, so the customer's name, phone number and address are locked.",
  },
  askOwner: { bn: 'আনলক করতে মালিককে বলুন।', en: 'Ask the owner to unlock it.' },
  needs: { bn: 'লাগবে {{need}}, আছে {{have}}।', en: 'It needs {{need}}; you have {{have}}.' },
  unlock: { bn: '{{credits}} দিয়ে অর্ডার আনলক করুন', en: 'Unlock the order for {{credits}}' },
  unlockAll: {
    bn: '{{credits}} দিয়ে সব অর্ডার আনলক করুন',
    en: 'Unlock all orders for {{credits}}',
  },
  upgrade: { bn: 'আপগ্রেড করুন', en: 'Upgrade' },
  topUp: { bn: 'ক্রেডিট টপ-আপ', en: 'Top up credits' },
  choosePlan: { bn: 'প্ল্যান নিন', en: 'Choose a plan' },
  have: { bn: 'আপনার আছে', en: 'You have' },
  fake: {
    bn: 'ফেক মনে হলে আনলক না করে ক্যানসেল করুন।',
    en: 'If it looks fake, cancel it instead of unlocking.',
  },
  locked: { bn: 'লক করা', en: 'Locked' },
  district: { bn: 'জেলা: {{name}}', en: 'District: {{name}}' },
  hiddenAddress: {
    bn: 'আনলক করলে পুরো ঠিকানা দেখা যাবে।',
    en: 'Unlock it to see the full address.',
  },
  // OQ-03: unlocking
  askOne: { bn: 'অর্ডারটি আনলক করবেন?', en: 'Unlock this order?' },
  askAll: { bn: '{{count}}টা অর্ডার আনলক করবেন?', en: 'Unlock {{count}} orders?' },
  kvUnlock: { bn: 'আনলক', en: 'Unlock' },
  kvLeft: { bn: 'আনলকের পর থাকবে', en: 'Left after unlocking' },
  noRefund: { bn: 'ক্রেডিট ফেরত হবে না।', en: "Credits aren't refunded." },
  // OQ-07: the snackbar
  unlocked: {
    bn: 'অর্ডার আনলক হয়েছে · {{credits}} কাটা হয়েছে',
    en: 'Order unlocked · {{credits}} taken',
  },
  unlockedAll: {
    bn: '{{count}}টা অর্ডার আনলক হয়েছে · {{credits}} কাটা হয়েছে',
    en: '{{count}} orders unlocked · {{credits}} taken',
  },
  // OQ-01, OQ-08: the line over the list
  topLocked: { bn: '{{count}}টা অর্ডার লক করা', en: '{{count}} orders locked' },
  topMonth: {
    bn: 'এই মাসের {{count}}টা অর্ডার শেষ।',
    en: "This month's {{count}} orders are used up.",
  },
  topTrial: {
    bn: 'ট্রায়ালের {{count}}টা অর্ডার শেষ।',
    en: "The trial's {{count}} orders are used up.",
  },
  topAll: { bn: 'সব আনলক ›', en: 'Unlock all ›' },
  topPlan: { bn: 'প্ল্যান নিন ›', en: 'Choose a plan ›' },
  // OQ-04: Home's card
  homeTitle: {
    bn: 'এই মাসের {{count}}টা অর্ডার শেষ · {{locked}}টা অর্ডার লক করা',
    en: "This month's {{count}} orders are used up · {{locked}} orders locked",
  },
  homeTrialTitle: {
    bn: 'ট্রায়ালের {{count}}টা অর্ডার শেষ · {{locked}}টা অর্ডার লক করা',
    en: "The trial's {{count}} orders are used up · {{locked}} orders locked",
  },
  homeBody: {
    bn: 'নতুন অর্ডার আসতেই থাকবে, কাস্টমারের নাম, ফোন নম্বর, ঠিকানা লক থাকবে।',
    en: "New orders keep coming; their customer's name, phone number and address stay locked.",
  },
  staffHome: {
    bn: 'আনলক বা আপগ্রেড শপের মালিক করতে পারবেন। মালিককে বলুন।',
    en: 'The shop owner can unlock or upgrade. Ask the owner.',
  },
  // The products past the plan (OQ-P1…OQ-P4; the web's shop oq.*)
  pFull: {
    bn: 'আপনার প্ল্যানের {{count}}টা প্রোডাক্ট ফুল।',
    en: "Your plan's {{count}} products are full.",
  },
  pFullAny: { bn: 'আপনার প্ল্যানের প্রোডাক্ট ফুল।', en: "Your plan's products are full." },
  sFull: { bn: 'স্টোরেজ ফুল ({{mb}} MB)', en: 'Storage full ({{mb}} MB)' },
  sFullAny: { bn: 'স্টোরেজ ফুল', en: 'Storage full' },
  pAskOwner: {
    bn: 'নতুন প্রোডাক্ট যোগ করতে মালিককে বলুন।',
    en: 'Ask the owner to add new products.',
  },
  sAskOwner: { bn: 'নতুন ছবি রাখতে মালিককে বলুন।', en: 'Ask the owner to keep new pictures.' },
  pProduct: { bn: 'প্রোডাক্ট', en: 'Product' },
  pPhotos: { bn: 'ছবি · {{mb}} MB', en: 'Pictures · {{mb}} MB' },
  pTotal: { bn: 'মোট', en: 'Total' },
  repeat: {
    bn: 'যতদিন বাড়তি থাকবে, প্রতি রিনিউতেও কাটা হবে।',
    en: 'While it stays extra, it is taken at every renewal too.',
  },
  pShort: { bn: 'যোগ করতে আরও {{credits}} লাগবে।', en: 'Adding needs {{credits}} more.' },
  eShort: { bn: 'সেভ করতে আরও {{credits}} লাগবে।', en: 'Saving needs {{credits}} more.' },
  sShort: { bn: 'চালিয়ে যেতে আরও {{credits}} লাগবে।', en: 'Going on needs {{credits}} more.' },
  pAdd: { bn: '{{credits}} দিয়ে প্রোডাক্ট যোগ করুন', en: 'Add the product for {{credits}}' },
  eSave: { bn: '{{credits}} দিয়ে সেভ করুন', en: 'Save for {{credits}}' },
  sGo: { bn: '{{credits}} দিয়ে চালিয়ে যান', en: 'Go on for {{credits}}' },
  pManyAsk: { bn: 'অনেক প্রোডাক্ট?', en: 'Many products?' },
  pManyAddon: {
    bn: '+{{n}} প্রোডাক্ট অ্যাড-অন · {{price}}',
    en: '+{{n}} products add-on · {{price}}',
  },
  sManyAsk: { bn: 'বেশি ছবি?', en: 'More pictures?' },
  sAddon: {
    bn: 'এক্সট্রা স্টোরেজ · +{{mb}} MB · {{price}}',
    en: 'Extra storage · +{{mb}} MB · {{price}}',
  },
  pAdded: {
    bn: 'প্রোডাক্ট যোগ হয়েছে · {{credits}} কাটা হয়েছে',
    en: 'Product added · {{credits}} taken',
  },
  askOnce: {
    bn: 'স্টোরেজ ফুল থাকলে প্রতিবার না জিজ্ঞেস করে ক্রেডিট কাটুন',
    en: 'While storage is full, take the credits without asking each time',
  },
  ok: { bn: 'ঠিক আছে', en: 'OK' },
  // A trial past its products, storage or seats (OQ-P5, OQ-S4, OQ-ST3; the owner, 2026-12-25): a plan, no credits
  tpFull: {
    bn: 'ট্রায়ালের {{count}}টা প্রোডাক্ট ফুল।',
    en: "The trial's {{count}} products are full.",
  },
  tpFullAny: { bn: 'ট্রায়ালের প্রোডাক্ট ফুল।', en: "The trial's products are full." },
  tpKeep: {
    bn: 'আপনার লেখা প্রোডাক্টটা এই ফর্মে থাকবে।',
    en: 'What you typed stays in this form.',
  },
  tsFull: {
    bn: 'ট্রায়ালের স্টোরেজ ফুল ({{mb}} MB)।',
    en: "The trial's storage is full ({{mb}} MB).",
  },
  tsFullAny: { bn: 'ট্রায়ালের স্টোরেজ ফুল।', en: "The trial's storage is full." },
  tstFull: { bn: 'ট্রায়ালের সব সিট ফুল।', en: "All the trial's seats are full." },
  // The staff seats (OQ-ST1, OQ-ST2; the web's menu oq.*)
  stFull: { bn: 'আপনার প্ল্যানের সব সিট ফুল।', en: "All your plan's seats are full." },
  stAskOwner: {
    bn: 'নতুন স্টাফ যোগ করতে শপের মালিককে বলুন।',
    en: 'Ask the shop owner to add new staff.',
  },
  stSeat: { bn: 'স্টাফ সিট', en: 'Staff seat' },
  stAdd: { bn: '{{credits}} দিয়ে স্টাফ যোগ করুন', en: 'Add the staff member for {{credits}}' },
  stAdded: {
    bn: '{{name}} যোগ হয়েছে · {{credits}} কাটা হয়েছে',
    en: '{{name}} added · {{credits}} taken',
  },
  // A smaller plan (OQ-D1…OQ-D3; the web's money oq.d*)
  dMove: { bn: 'মেয়াদ শেষে {{to}} যান', en: 'Move to {{to}} at the period’s end' },
  dWhen: { bn: '{{date}} {{to}} যাবে।', en: 'Moves to {{to}} on {{date}}.' },
  dSeeProducts: { bn: 'প্রোডাক্ট দেখুন', en: 'See products' },
  dSeeFiles: { bn: 'বড় ফাইলগুলো দেখুন', en: 'See the big files' },
  dSeeTeam: { bn: 'টিম দেখুন', en: 'See the team' },
  dProducts: { bn: 'বাড়তি {{count}}টা প্রোডাক্ট:', en: '{{count}} extra products:' },
  dMb: { bn: 'বাড়তি {{mb}} MB:', en: '{{mb}} MB extra:' },
  dSeats: { bn: 'বাড়তি {{count}} জন স্টাফ:', en: '{{count}} extra staff:' },
  dProductsFit: { bn: 'প্রোডাক্ট ঠিক আছে: {{count}}টা', en: 'Products fit: {{count}}' },
  dStorageFit: { bn: 'স্টোরেজ ঠিক আছে: {{mb}} MB', en: 'Storage fits: {{mb}} MB' },
  dStaffFit: { bn: 'স্টাফ ঠিক আছে: {{count}} জন', en: 'Staff fit: {{count}}' },
  dMonthly: { bn: 'যতদিন বাড়তি থাকবে, প্রতি মাসে', en: 'While it stays extra, a month:' },
  // Decision 23 (2026-12-23): a smaller plan's and a renewal's fee are paid from the top-up credits only.
  dCovered: {
    bn: 'আপনার টপ-আপ করা ক্রেডিট থেকে কাটা হবে (আছে {{have}})। {{of}} পেমেন্ট {{price}}।',
    en: 'Taken from your topped-up credits (you have {{have}}). The {{of}} payment is {{price}}.',
  },
  dShort: {
    bn: 'আপনার টপ-আপ করা ক্রেডিট কম (আছে {{have}}), তাই {{of}} পেমেন্ট হবে {{price}}; আপনার ক্রেডিট যেমন আছে থাকবে।',
    en: 'Your topped-up credits are short (you have {{have}}), so the {{of}} payment is {{price}}; your credits stay as they are.',
  },
  headHeld: {
    bn: 'প্রোডাক্ট {{products}} · স্টোরেজ {{mb}} MB · স্টাফ {{staff}}',
    en: 'Products {{products}} · Storage {{mb}} MB · Staff {{staff}}',
  },
  // A renewal or a first plan with the extra (OQ-R1, OQ-R2, OQ-T1; the web's money oq.r*)
  rRenewTitle: { bn: '{{plan}} রিনিউ · {{what}}', en: 'Renew {{plan}} · {{what}}' },
  rTakeTitle: { bn: '{{plan}} নিন · {{what}}', en: 'Choose {{plan}} · {{what}}' },
  rProducts: { bn: 'বাড়তি {{count}}টা প্রোডাক্ট', en: '{{count}} extra products' },
  rMb: { bn: 'বাড়তি {{mb}} MB', en: '{{mb}} MB extra' },
  rSeats: { bn: 'বাড়তি {{count}} জন স্টাফ', en: '{{count}} extra staff' },
  rFromCredits: {
    bn: 'আপনার টপ-আপ করা ক্রেডিট থেকে কাটা হবে',
    en: 'Taken from your topped-up credits',
  },
  rForExtra: { bn: 'বাড়তির জন্য', en: 'For the extra' },
  rDue: { bn: 'দিতে হবে', en: 'To pay' },
  rHave: { bn: 'টপ-আপ করা ক্রেডিট আছে {{credits}}।', en: 'Topped-up credits: {{credits}}.' },
  rShortNote: {
    bn: 'আপনার টপ-আপ করা ক্রেডিট কম (আছে {{have}}), তাই বাড়তিটা এই পেমেন্টে যোগ হলো। আপনার ক্রেডিট যেমন আছে থাকবে।',
    en: 'Your topped-up credits are short (you have {{have}}), so the extra is in this payment. Your credits stay as they are.',
  },
  rNoCredits: {
    bn: 'আপনার টপ-আপ করা ক্রেডিট নেই, তাই বাড়তিটা এই পেমেন্টে যোগ হলো।',
    en: 'You have no topped-up credits, so the extra is in this payment.',
  },
  // The rates (G-12; the web's money oq.rate*)
  rateUnlock: { bn: 'অর্ডার আনলক', en: 'Unlocking an order' },
  rateUnlockAfter: { bn: 'মাসে {{n}}টার পরে', en: 'After {{n}} a month' },
  rateProduct: { bn: 'বাড়তি প্রোডাক্ট', en: 'An extra product' },
  rateProductAfter: { bn: '{{n}}টার পরে', en: 'After {{n}}' },
  rateMb: { bn: 'বাড়তি স্টোরেজ, প্রতি MB', en: 'Extra storage, a MB' },
  rateMbAfter: { bn: '{{n}} MB-র পরে', en: 'After {{n}} MB' },
  rateSeat: { bn: 'বাড়তি স্টাফ সিট', en: 'An extra staff seat' },
  // The credits history (G-01…G-03; the web's money oq.row*)
  rowFromRenewal: { bn: 'রিনিউয়ের পেমেন্ট থেকে', en: "From the renewal's payment" },
  rowProductOver: { bn: 'বাড়তি প্রোডাক্ট', en: 'Extra product' },
  rowStorageMb: { bn: 'বাড়তি স্টোরেজ · {{mb}} MB', en: 'Extra storage · {{mb}} MB' },
  rowRenewProducts: { bn: 'বাড়তি প্রোডাক্ট · রিনিউ', en: 'Extra products · renewal' },
  rowRenewStorage: { bn: 'বাড়তি স্টোরেজ · রিনিউ', en: 'Extra storage · renewal' },
  rowRenewStaff: { bn: 'বাড়তি স্টাফ · রিনিউ', en: 'Extra staff · renewal' },
  // The auto-unlock switch on Usage (OQ-8; OQ-U1, OQ-U2; the web's money oq.auto*)
  autoUnlock: {
    bn: 'কোটা শেষ হলে নিজে থেকে ক্রেডিট দিয়ে অর্ডার আনলক করুন',
    en: 'When the quota is used, unlock new orders with credits by themselves',
  },
  autoOff: { bn: 'বন্ধ', en: 'Off' },
  autoOn: { bn: 'প্রতি অর্ডারে {{credits}}।', en: '{{credits}} an order.' },
  // The biggest files (OQ-D9; OQ-F1, OQ-F2; the web's money oq.f*)
  fTitle: { bn: 'বড় ফাইলগুলো', en: 'The biggest files' },
  fBanner: {
    bn: '{{in}} বাড়তি {{mb}} MB: প্রতি মাসে {{credits}}। ফাইল মুছলে কমবে।',
    en: '{{in}} leaves {{mb}} MB extra: {{credits}} a month. Deleting files lowers it.',
  },
  fUsed: { bn: '{{used}} MB / {{in}} {{limit}} MB', en: '{{used}} MB / {{in}} holds {{limit}} MB' },
  fUsedAlone: { bn: '{{used}} MB', en: '{{used}} MB' },
  fMb: { bn: '{{mb}} MB', en: '{{mb}} MB' },
  fDelete: { bn: 'মুছুন', en: 'Delete' },
  fAsk: { bn: 'ফাইলটি মুছবেন?', en: 'Delete this file?' },
  fAskBody: {
    bn: '{{mb}} MB খালি হবে। যেখানে এটা দেখাচ্ছে, সেখান থেকে সরে যাবে।',
    en: 'It frees {{mb}} MB and leaves wherever it shows.',
  },
  fKeep: { bn: 'না', en: 'No' },
  fLogo: { bn: 'শপের লোগো', en: 'The shop’s logo' },
  fProductVideo: { bn: 'প্রোডাক্টের ভিডিও', en: 'A product’s video' },
  fProductPhoto: { bn: 'প্রোডাক্টের ছবি', en: 'A product’s photo' },
  fCategory: { bn: 'ক্যাটাগরির ছবি', en: 'A category’s picture' },
  fSwatch: { bn: 'রঙের ছবি', en: 'A colour’s picture' },
  fSizeChart: { bn: 'সাইজ চার্ট', en: 'A size chart' },
  fAddOn: { bn: 'অ্যাড-অনের ছবি', en: 'An add-on’s picture' },
  fVideo: { bn: 'ভিডিও', en: 'Video' },
  fPhoto: { bn: 'ছবি', en: 'Photo' },
  fNamedVideo: { bn: '{{name}} · ভিডিও', en: '{{name}} · video' },
  fNamedPhoto: { bn: '{{name}} · ছবি {{n}}', en: '{{name}} · photo {{n}}' },
  fNamed: { bn: '{{name}} · {{what}}', en: '{{name}} · {{what}}' },
} as const;

export type OverQuotaWordKey = keyof typeof WORDS;

/** One of the over-quota lines in the app's language, its {{names}} filled in. */
export function ow(key: OverQuotaWordKey, values: Record<string, string | number> = {}): string {
  const text: string = WORDS[key][currentLanguage()];
  return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const value = values[name];
    return value === undefined ? '' : String(value);
  });
}
