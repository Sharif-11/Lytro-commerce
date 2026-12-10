import { currentLanguage } from '../i18n';

/**
 * The couriers' words (E1: F-08, F-09 and the web's settings/couriers/$courierKey), Bangla first. They are the dashboard's
 * own (apps/dashboard/src/i18n/locales/menu `cr*`, `lp*`; shell `sCourier`, `csLockedTitle`) where the web has the line,
 * and the approved sketch's (docs/brand/lytro-seller-app-v2.html, F-08) where only the app draws it. Digits stay Latin.
 */
const WORDS = {
  title: { bn: 'কুরিয়ার', en: 'Couriers' },
  csLockedTitle: { bn: 'এটা শপের মালিক নিজে দেবেন', en: 'Only the shop’s owner can add this' },
  createRole: { bn: 'নতুন রোল', en: 'Create a role' },
  crLead: {
    bn: 'নিজের কুরিয়ার অ্যাকাউন্ট কানেক্ট করুন: এক ট্যাপে বুকিং, আর ডেলিভারির খবর নিজে থেকেই অর্ডারে আসবে। টাকা কুরিয়ার থেকে সরাসরি আপনার কাছে আসে।',
    en: 'Connect your own courier accounts: book in one tap, and delivery news reaches the order by itself. Money comes from the courier straight to you.',
  },
  crConnected: { bn: 'কানেক্টেড', en: 'Connected' },
  crConnectMore: { bn: 'আরও কুরিয়ার কানেক্ট করুন', en: 'Connect another courier' },
  crConnectFirst: { bn: 'একটি কুরিয়ার কানেক্ট করুন', en: 'Connect a courier' },
  crDefault: { bn: 'ডিফল্ট', en: 'Default' },
  crDefaultD: {
    bn: 'কুরিয়ার না বাছলে বুকিং এখানেই যাবে।',
    en: 'Bookings go here unless staff choose another.',
  },
  crMsgArriving: { bn: 'মেসেজ আসছে · শেষ {{t}} আগে', en: 'Messages arriving · last {{t}} ago' },
  crMsgNone: { bn: 'এখনো কোনো মেসেজ আসেনি', en: 'No messages yet' },
  crMsgNoneD: {
    bn: 'ঠিকানাটি কুরিয়ারের প্যানেলে পেস্ট করলে খবর সাথে সাথে আসবে। তার আগে Lytro রাতে একবার খবর নেয়।',
    en: "Paste the address into the courier's panel and its news arrives at once. Until then Lytro asks once a night.",
  },
  crMsgToken: {
    bn: 'মেসেজ আসছে, কিন্তু টোকেন ছাড়া। টোকেনটিও পেস্ট করুন।',
    en: 'Messages arrive without the token. Paste the token too.',
  },
  crMsgBroken: {
    bn: 'কুরিয়ারের কিছু খবর মেসেজে আসেনি, রাতের চেকে পাওয়া গেছে। প্যানেলে পেস্ট করা ঠিকানাটা দেখে নিন।',
    en: 'The night check found news that no message brought. Check the address you pasted in the panel.',
  },
  crPaste: { bn: 'ঠিকানা পেস্ট করার ধাপ', en: 'Steps to paste the address' },
  crStore: { bn: 'পিকআপ স্টোর', en: 'Pickup store' },
  crStoreNone: { bn: 'কোনো স্টোর বাছা নেই', en: 'No store chosen' },
  crStoreNoneRedx: {
    bn: 'কোনো স্টোর বাছা নেই · RedX নিজের ডিফল্ট স্টোর নেবে',
    en: 'No store chosen · RedX uses its own default',
  },
  crLoginEnded: {
    bn: 'Pathao লগইন নেয়নি, তাই এখন Pathao-তে বুক বা খবর নেওয়া যাচ্ছে না। আবার লগইন করুন।',
    en: 'Pathao refused the login, so nothing books or checks with Pathao now. Log in again.',
  },
  crLogInAgain: { bn: 'আবার লগইন করুন', en: 'Log in again' },
  crStaffNote: {
    bn: 'কুরিয়ার কানেক্ট বা বদলাতে পারেন শপের মালিক বা অনুমতি পাওয়া স্টাফ।',
    en: 'The owner, or staff allowed to, can connect or change couriers.',
  },
  crConnectT: { bn: '{{c}} কানেক্ট করুন', en: 'Connect {{c}}' },
  crSfLead: {
    bn: 'Steadfast-এর মার্চেন্ট প্যানেলের API সেটিংস থেকে এই দুটি দিন।',
    en: "Enter these two from the API settings in Steadfast's merchant panel.",
  },
  crPtLead: {
    bn: 'Pathao-র মার্চেন্ট প্যানেলের Developer API থেকে Client ID আর Client secret দিন, সাথে Pathao-তে লগইনের ইমেইল আর পাসওয়ার্ড।',
    en: "Enter the Client ID and Client secret from Developer API in Pathao's merchant panel, and the email and password you log in to Pathao with.",
  },
  crPtPass: {
    bn: 'পাসওয়ার্ড একবারই লগইনের জন্য ব্যবহার হয়, Lytro কখনো রাখে না।',
    en: 'Your password is used once, to log in. Lytro never keeps it.',
  },
  crRxLead: {
    bn: 'RedX-এর মার্চেন্ট প্যানেলের API সেকশন থেকে API token দিন।',
    en: "Enter the API token from the API section of RedX's merchant panel.",
  },
  crRxArea: {
    bn: 'RedX-এ প্রতিটি বুকিংয়ে তাদের একটি এরিয়া বাছতে হয়।',
    en: 'RedX needs one of its own areas on every booking.',
  },
  crEmail: { bn: 'ইমেইল', en: 'Email' },
  crPassword: { bn: 'পাসওয়ার্ড', en: 'Password' },
  crTestConnect: { bn: 'টেস্ট করে কানেক্ট করুন', en: 'Test and connect' },
  crTesting: {
    bn: 'কী ঠিক আছে কিনা Lytro একবার দেখে নেয়, কোনো পার্সেল তৈরি হয় না।',
    en: 'Lytro checks the keys once. No parcel is made.',
  },
  crRefused: {
    bn: '{{c}} বলেছে: “{{m}}” কিছুই সেভ হয়নি।',
    en: '{{c}} said: “{{m}}” Nothing was saved.',
  },
  crTooMany: {
    bn: 'অনেকবার ভুল কী দেওয়া হয়েছে, {{c}} কী লক করে দিতে পারে। 5 মিনিট পর আবার ট্রাই করুন।',
    en: 'Too many wrong keys; {{c}} may lock the key. Try again in 5 minutes.',
  },
  crConnectedT: { bn: '{{c}} কানেক্ট হয়েছে', en: '{{c}} is connected' },
  crPasteNow: {
    bn: 'শেষ ধাপ: এই ঠিকানাটি {{c}}-এর প্যানেলে পেস্ট করুন, যাতে খবর সাথে সাথে আসে।',
    en: "Last step: paste this address into {{c}}'s panel, so its news arrives at once.",
  },
  crAddress: { bn: 'মেসেজের ঠিকানা', en: 'Message address' },
  crToken: { bn: 'টোকেন', en: 'Token' },
  crSecret: { bn: 'Secret', en: 'Secret' },
  crLater: { bn: 'পরে করব', en: 'Later' },
  crDone: { bn: 'হয়ে গেছে', en: 'Done' },
  crOptional: {
    bn: 'এটা না করলেও চলবে: তখন Lytro রাতে একবার খবর নেবে।',
    en: 'You can skip this: Lytro then asks once a night instead.',
  },
  crAddrPrivate: {
    bn: 'এই ঠিকানা শুধু আপনার শপের। কাউকে দেবেন না, দিলে নতুন একটি নিন।',
    en: "This address is your shop's alone. Don't share it; if you did, get a new one.",
  },
  crNewPair: { bn: 'নতুন ঠিকানা নিন', en: 'Get a new address' },
  crNewPairD: {
    bn: 'পুরোনো ঠিকানা সাথে সাথে বন্ধ হবে, নতুনটা আবার পেস্ট করতে হবে।',
    en: 'The old one stops at once, and the new one must be pasted again.',
  },
  crSf1: {
    bn: 'Steadfast-এর মার্চেন্ট প্যানেলে লগইন করে Webhook সেটিংস খুলুন।',
    en: "Log in to Steadfast's merchant panel and open its Webhook settings.",
  },
  crSf2: { bn: 'Callback URL-এ ঠিকানাটি পেস্ট করুন।', en: 'Paste the address into Callback URL.' },
  crSf3: { bn: 'Auth token-এ টোকেনটি পেস্ট করুন।', en: 'Paste the token into Auth token.' },
  crSf4: {
    bn: 'সেভ করুন। প্রথম মেসেজ এলে এখানে “মেসেজ আসছে” দেখাবে।',
    en: 'Save. Once the first message comes, this shows “Messages arriving”.',
  },
  crPt1: {
    bn: 'Pathao-র মার্চেন্ট প্যানেলে Developer API › Webhook খুলুন।',
    en: "In Pathao's merchant panel, open Developer API › Webhook.",
  },
  crPt2: {
    bn: 'Callback URL-এ ঠিকানাটি পেস্ট করুন, Secret-এ টোকেনটি।',
    en: 'Paste the address into Callback URL, and the token into Secret.',
  },
  crPt3: { bn: 'অর্ডারের সব ইভেন্ট সিলেক্ট করুন।', en: 'Choose all the order events.' },
  crPt4: { bn: 'সেভ করুন। বাকিটা Lytro নিজেই করবে।', en: 'Save. Lytro handles the rest.' },
  crRx1: {
    bn: 'RedX-এর মার্চেন্ট প্যানেলে Webhook সেটিংস খুলুন।',
    en: "Open the Webhook settings in RedX's merchant panel.",
  },
  crRx2: {
    bn: 'ঠিকানাটি পেস্ট করুন। আর কিছু দিতে হবে না।',
    en: 'Paste the address. Nothing else is needed.',
  },
  crRx3: { bn: 'সেভ করুন।', en: 'Save.' },
  crKeys: { bn: 'কী', en: 'Keys' },
  crKeysSaved: {
    bn: 'কী সেভ করা আছে, আর দেখানো হয় না।',
    en: 'Keys are saved and never shown again.',
  },
  crReplace: { bn: 'কী বদলান', en: 'Replace keys' },
  crReplaceD: {
    bn: 'যেটা খালি রাখবেন, সেটা আগের মতোই থাকবে।',
    en: 'Anything left blank keeps what is saved.',
  },
  crShowAddr: { bn: 'ঠিকানা আবার দেখুন', en: 'Show the address again' },
  crDisconnect: { bn: 'ডিসকানেক্ট করুন', en: 'Disconnect' },
  crDiscT: { bn: '{{c}} ডিসকানেক্ট করবেন?', en: 'Disconnect {{c}}?' },
  crDiscD: {
    bn: 'কী আর মেসেজের ঠিকানা মুছে যাবে। আগে বুক করা পার্সেলের রেকর্ড থাকবে, কিন্তু তাদের নতুন খবর আর আসবে না।',
    en: 'Its keys and message address are removed. Parcels already booked keep their record, but no new news of them can arrive.',
  },
  crDiscRetiring: {
    bn: '{{c}} রিটায়ার হচ্ছে, তাই ডিসকানেক্ট করলে আর কানেক্ট করা যাবে না।',
    en: "{{c}} is being retired, so once disconnected it can't be connected again.",
  },
  crKeep: { bn: 'রাখুন', en: 'Keep it' },
  crLoginT: { bn: 'Pathao-তে আবার লগইন করুন', en: 'Log in to Pathao again' },
  crLoginD: {
    bn: 'Pathao লগইন নেয়নি। পাসওয়ার্ড একবারই ব্যবহার হবে, Lytro রাখবে না।',
    en: "Pathao refused the login. Your password is used once, and Lytro doesn't keep it.",
  },
  crLogIn: { bn: 'লগইন করুন', en: 'Log in' },
  crStoreT: { bn: 'পিকআপ স্টোর', en: 'Pickup store' },
  crStoreD: {
    bn: 'এই কুরিয়ারের সব বুকিং এই স্টোর থেকে যাবে। স্টোরের লিস্ট {{c}} থেকে আসে।',
    en: 'Every booking with this courier leaves from this store. The list comes from {{c}}.',
  },
  crStoreOff: { bn: 'বন্ধ', en: 'Inactive' },
  crStoreAdd: { bn: 'নতুন পিকআপ স্টোর যোগ করুন', en: 'Add a pickup store' },
  crStoreAddD: { bn: '{{c}}-তে তৈরি হবে, এখান থেকেই', en: 'Made in {{c}}, from here' },
  crStorePanel: {
    bn: 'স্টোরের নাম-ঠিকানা বদলানো বা মুছে ফেলা {{c}}-র মার্চেন্ট প্যানেলে হয়, {{c}} এগুলো Lytro-কে করতে দেয় না।',
    en: 'Changing or removing a store is done in {{c}}’s merchant panel; {{c}} doesn’t let Lytro do those.',
  },
  crStoreNew: { bn: 'নতুন পিকআপ স্টোর', en: 'New pickup store' },
  crStoreNewD: {
    bn: '{{c}}-র রাইডার এই ঠিকানা থেকে পার্সেল নেবেন।',
    en: '{{c}}’s rider collects parcels from this address.',
  },
  crStoreName: { bn: 'স্টোরের নাম', en: 'Store name' },
  crStoreNameH: {
    bn: '{{c}}-র প্যানেলে আর রাইডারের কাছে এই নাম দেখাবে',
    en: 'Shown in {{c}}’s panel and to the rider',
  },
  crStoreContact: { bn: 'যোগাযোগের নাম', en: 'Contact person' },
  crStorePhone: { bn: 'মোবাইল নম্বর', en: 'Mobile number' },
  crStoreCity: { bn: 'শহর', en: 'City' },
  crStoreZone: { bn: 'জোন', en: 'Zone' },
  crStoreArea: { bn: 'এলাকা', en: 'Area' },
  crStoreAreaH: {
    bn: 'শুধু যেসব এলাকা থেকে {{c}} পিকআপ নেয়',
    en: 'Only areas {{c}} collects from',
  },
  crStorePick: { bn: 'সিলেক্ট করুন', en: 'Select' },
  crStoreAddr: { bn: 'ঠিকানা', en: 'Address' },
  crStoreAddrH: {
    bn: 'বাসা, রোড, এলাকা · 15 থেকে 120 অক্ষর',
    en: 'House, road, area · 15 to 120 letters',
  },
  crStoreUse: { bn: 'এই স্টোর থেকেই বুকিং যাবে', en: 'Bookings leave from this store' },
  crStoreUseNow: { bn: 'এখন: {{s}}', en: 'Now: {{s}}' },
  crStoreSubmit: { bn: '{{c}}-তে যোগ করুন', en: 'Add in {{c}}' },
  crStoreAdded: {
    bn: 'স্টোর যোগ হয়েছে। এখন থেকে বুকিং এখান থেকে যাবে।',
    en: 'Store added. Bookings now leave from it.',
  },
  crStoreAddedKept: { bn: 'স্টোর যোগ হয়েছে।', en: 'Store added.' },
  crStoreWaiting: {
    bn: '{{c}}-তে স্টোর যোগ হয়েছে, কিন্তু {{c}} এখনো চালু করেনি। চালু হলে এখানে সিলেক্ট করতে পারবেন; ততক্ষণ বুকিং {{s}} থেকেই যাবে।',
    en: 'The store is added in {{c}}, but {{c}} hasn’t switched it on yet. Once it does, you can choose it here; until then bookings leave from {{s}}.',
  },
  crStoreWaitingNone: {
    bn: '{{c}}-তে স্টোর যোগ হয়েছে, কিন্তু {{c}} এখনো চালু করেনি। চালু হলে এখানে সিলেক্ট করতে পারবেন।',
    en: 'The store is added in {{c}}, but {{c}} hasn’t switched it on yet. Once it does, you can choose it here.',
  },
  crStoreEmptyT: {
    bn: '{{c}} অ্যাকাউন্টে এখনো কোনো স্টোর নেই',
    en: 'Your {{c}} account has no store yet',
  },
  crStoreEmptyD: {
    bn: '{{c}} পার্সেল নিতে একটি পিকআপ স্টোর লাগে। একটি যোগ করুন, তারপর বুক করা যাবে।',
    en: '{{c}} needs a pickup store to collect parcels. Add one, then you can book.',
  },
  crStoreNameErr: { bn: 'অন্তত 3 অক্ষর', en: 'At least 3 letters' },
  crStorePhoneErr: { bn: '11 অঙ্কের মোবাইল নম্বর দিন', en: 'Enter an 11-digit mobile number' },
  crStoreAddrErr: {
    bn: 'অন্তত 15 অক্ষর: বাসা, রোড, এলাকা',
    en: 'At least 15 letters: house, road, area',
  },
  crStorePlaceErr: { bn: 'সিলেক্ট করুন', en: 'Select one' },
  crRetiring: { bn: 'রিটায়ার হচ্ছে', en: 'Retiring' },
  crRetiringB: {
    bn: '{{c}} Lytro থেকে রিটায়ার হচ্ছে। এখনকার বুকিং আর খবর আগের মতোই চলবে। নতুন বুকিংয়ের জন্য {{s}} কানেক্ট করুন।',
    en: '{{c}} is being retired from Lytro. Bookings and news with it still work for now. Connect {{s}} for new bookings.',
  },
  crRetiringMoved: {
    bn: '{{c}} Lytro থেকে রিটায়ার হচ্ছে। এখনকার বুকিং আর খবর আগের মতোই চলবে। আপনার ডিফল্ট কুরিয়ার এখন {{s}}।',
    en: '{{c}} is being retired from Lytro. Bookings and news with it still work for now. Your default courier is now {{s}}.',
  },
  crBack: {
    bn: '{{c}} আবার Lytro-তে আছে। চাইলে আগের মতো ব্যবহার করতে পারেন।',
    en: '{{c}} is back on Lytro. You can use it as before.',
  },
  crConnectBtn: { bn: 'কানেক্ট করুন', en: 'Connect' },
  crAsksSteadfast: { bn: 'API কী আর Secret কী', en: 'API key and secret key' },
  crAsksPathao: {
    bn: 'Client ID, Secret, আর Pathao লগইন',
    en: 'Client ID, secret and your Pathao login',
  },
  crAsksRedX: {
    bn: 'API token · প্রতি বুকিংয়ে এরিয়া লাগে',
    en: 'API token · an area on every booking',
  },
  save: { bn: 'সেভ করুন', en: 'Save' },
  csLockedCourier: {
    bn: 'কুরিয়ারের কী শুধু মালিক দেন। হস্তান্তরের পর মালিক এখানে কুরিয়ার যুক্ত করবেন।',
    en: 'A courier’s keys are the owner’s alone. After hand-over the owner connects the courier here.',
  },
  lpMinutes: { bn: '{{count}} মিনিট', en: '{{count}} min' },
  lpMinutesOne: { bn: '{{count}} মিনিট', en: '{{count}} min' },
  lpHours: { bn: '{{count}} ঘণ্টা', en: '{{count}} hours' },
  lpHoursOne: { bn: '{{count}} ঘণ্টা', en: '{{count}} hour' },
  lpDays: { bn: '{{count}} দিন', en: '{{count}} days' },
  lpDaysOne: { bn: '{{count}} দিন', en: '{{count}} day' },
  // The sketch's own (F-08): what the app draws beyond the web's list.
  storeLine: { bn: '{{label}}: {{name}}', en: '{{label}}: {{name}}' },
  copy: { bn: 'কপি', en: 'Copy' },
  copied: { bn: 'কপি হয়েছে', en: 'Copied' },
  loadFailed: { bn: 'কুরিয়ার লোড হয়নি', en: "The couriers didn't load" },
  tryAgain: { bn: 'আবার চেষ্টা করুন', en: 'Try again' },
} as const;

export type CourierWordKey = keyof typeof WORDS;

/** One of the couriers' lines in the app's language, its {{names}} filled in. */
export function crw(key: CourierWordKey, values: Record<string, string | number> = {}): string {
  const text: string = WORDS[key][currentLanguage()];
  return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const value = values[name];
    return value === undefined ? '' : String(value);
  });
}
