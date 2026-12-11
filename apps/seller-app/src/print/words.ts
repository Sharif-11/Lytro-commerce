import { currentLanguage } from '../i18n';

/**
 * Label printing's words (C-23, C-24, C-53…C-57), Bangla first. The label's own and the print sheet's are the
 * dashboard's (apps/dashboard/src/i18n/locales/orders: label*, size23, size33, printN, selectedN, obs.cantPrint); the
 * printer screens have no web twin, so theirs are the approved sketch's (docs/brand/lytro-seller-app-v2.html, "app
 * words"). Digits stay Latin.
 */
const WORDS = {
  // The label (the web's OrderLabel, TENANT-DASHBOARD-DESIGN §7.47).
  labelOrder: { bn: 'অর্ডার', en: 'Order' },
  labelCourier: { bn: 'কুরিয়ার', en: 'Courier' },
  labelId: { bn: 'আইডি', en: 'ID' },
  labelWeight: { bn: 'ওজন', en: 'Weight' },
  labelName: { bn: 'নাম', en: 'Name' },
  labelPhone: { bn: 'ফোন', en: 'Phone' },
  labelAddress: { bn: 'ঠিকানা', en: 'Address' },
  labelCod: { bn: 'ক্যাশ অন ডেলিভারি', en: 'Cash on delivery' },
  labelPrinted: { bn: 'প্রিন্ট: {{at}}', en: 'Printed: {{at}}' },
  labelItems: { bn: '{{count}}টি আইটেম: {{items}}', en: '{{count}} items: {{items}}' },
  labelItemsOne: { bn: '{{count}}টি আইটেম: {{items}}', en: '{{count}} item: {{items}}' },
  atCounter: { bn: 'কাউন্টারে', en: 'At the counter' },
  erased: { bn: 'কাস্টমারের অনুরোধে ডিলিট করা হয়েছে', en: "Deleted at the customer's request" },

  // C-23, C-24, C-57: the print page.
  printTitle: { bn: 'লেবেল প্রিন্ট', en: 'Print label' },
  connected: { bn: 'ব্লুটুথে কানেক্টেড', en: 'Connected over Bluetooth' },
  rollConnected: { bn: 'রোল {{mm}} mm · কানেক্টেড', en: '{{mm}} mm roll · connected' },
  bluetoothOff: { bn: 'ব্লুটুথ বন্ধ', en: 'Bluetooth is off' },
  turnOn: { bn: 'চালু করুন', en: 'Turn on' },
  change: { bn: 'বদলান', en: 'Change' },
  labelSize: { bn: 'লেবেলের সাইজ', en: 'Label size' },
  size23: { bn: '2 × 3 ইঞ্চি', en: '2 × 3 in' },
  size33: { bn: '3 × 3 ইঞ্চি', en: '3 × 3 in' },
  copies: { bn: 'কয়টা কপি', en: 'Copies' },
  printIt: { bn: 'প্রিন্ট করুন', en: 'Print' },
  printN: { bn: '{{count}}টি লেবেল প্রিন্ট', en: 'Print {{count}} labels' },
  printNOne: { bn: '{{count}}টি লেবেল প্রিন্ট', en: 'Print {{count}} label' },
  printed: { bn: '{{count}}টি লেবেল প্রিন্ট হয়েছে', en: '{{count}} labels printed' },
  printedOne: { bn: '{{count}}টি লেবেল প্রিন্ট হয়েছে', en: '{{count}} label printed' },
  again: { bn: 'আবার', en: 'Again' },
  markShipped: { bn: 'শিপড মার্ক করুন', en: 'Mark shipped' },
  done: { bn: 'ঠিক আছে', en: 'Done' },
  noPrinter: { bn: 'কোনো প্রিন্টার নেই', en: 'No printer yet' },
  noPrinterLine: {
    bn: 'ব্লুটুথ প্রিন্টার যোগ করুন, বা PDF শেয়ার করুন',
    en: 'Add a Bluetooth printer, or share a PDF',
  },
  add: { bn: 'যোগ করুন', en: 'Add' },
  addPrinter: { bn: 'প্রিন্টার যোগ করুন', en: 'Add a printer' },
  sharePdf: { bn: 'PDF শেয়ার করুন', en: 'Share as PDF' },
  sharePdfD: {
    bn: 'প্রিন্টার না থাকলে, বা অন্য প্রিন্টারে প্রিন্ট করতে',
    en: 'With no printer, or to print on another one',
  },
  changePaper: { bn: 'কাগজ বদলান', en: 'Change the paper' },
  shareTitle: { bn: 'লেবেলের PDF', en: "The labels' PDF" },
  loadFailed: { bn: 'লেবেল লোড হয়নি', en: "The labels didn't load" },
  sending: { bn: 'প্রিন্টারে পাঠানো হচ্ছে…', en: 'Sending to the printer…' },
  cantConnect: {
    bn: 'প্রিন্টারে কানেক্ট হয়নি। প্রিন্টার চালু করে ফোনের কাছে রাখুন, তারপর আবার চেষ্টা করুন।',
    en: "The printer didn't answer. Turn it on, keep it near the phone, then try again.",
  },
  sendStopped: {
    bn: 'লেবেল পুরো পাঠানো যায়নি। প্রিন্টার চালু আছে কিনা দেখে আবার চেষ্টা করুন।',
    en: "The label didn't go through. Check the printer is on, then try again.",
  },
  notAllowed: {
    bn: 'প্রিন্টারে পাঠাতে "Nearby devices"-এর অনুমতি লাগে।',
    en: 'Sending to the printer needs "Nearby devices".',
  },
  cantDraw: {
    bn: 'লেবেল তৈরি হয়নি। পেজটা আবার খুলে চেষ্টা করুন।',
    en: "The label couldn't be drawn. Open the page again and retry.",
  },
  cantPrint: {
    bn: 'স্টক কম: লেবেল প্রিন্ট করতে আগে স্টক যোগ করুন',
    en: 'Short of stock: add stock to print its label',
  },

  // C-53: picking orders to print (the web's selectedN, printN; the sketch's "সব").
  selectedN: { bn: '{{count}}টি সিলেক্টেড', en: '{{count}} selected' },
  selectAll: { bn: 'সব', en: 'All' },
  // The Orders header's print mark (the owner, 2026-12-10), the web's "সিলেক্ট".
  select: { bn: 'সিলেক্ট', en: 'Select' },
  notYetPrintable: {
    bn: 'ঠিকানা দেখা যায়নি: আগে অর্ডারটা খুলুন',
    en: "The address isn't shown yet: open the order first",
  },

  // C-54: finding a printer.
  printerTitle: { bn: 'প্রিন্টার', en: 'Printer' },
  searching: { bn: 'প্রিন্টার খুঁজছি…', en: 'Looking for printers…' },
  searchLine: {
    bn: 'প্রিন্টার চালু করে ফোনের কাছে রাখুন',
    en: 'Turn the printer on and keep it near the phone',
  },
  searchDone: { bn: 'প্রিন্টার সিলেক্ট করুন', en: 'Pick your printer' },
  searchAgain: { bn: 'আবার খুঁজুন', en: 'Look again' },
  pairedGroup: { bn: 'ফোনে আগে পেয়ার করা', en: 'Paired with this phone' },
  nearbyGroup: { bn: 'কাছাকাছি', en: 'Nearby' },
  kindSticker: { bn: 'স্টিকার প্রিন্টার', en: 'Sticker printer' },
  kindRoll: { bn: 'রোল প্রিন্টার', en: 'Roll printer' },
  kindUnknown: { bn: 'নাম জানা নেই', en: 'Not known by name' },
  connect: { bn: 'কানেক্ট', en: 'Connect' },
  pairing: { bn: 'পেয়ার হচ্ছে…', en: 'Pairing…' },
  pairFailed: {
    bn: 'পেয়ার হয়নি। প্রিন্টার চালু আছে কিনা দেখুন; পিন চাইলে সাধারণত 0000 বা 1234।',
    en: "It didn't pair. Check the printer is on; if it asks for a PIN, it is usually 0000 or 1234.",
  },
  nothingNear: {
    bn: 'কাছাকাছি কোনো প্রিন্টার পাওয়া যায়নি',
    en: 'No printer found nearby',
  },
  leftOut: {
    bn: 'ফোন, ইয়ারফোন বা ঘড়ি এখানে দেখাবে না। প্রথমবার ফোন "Nearby devices"-এর অনুমতি চাইবে।',
    en: 'Phones, earphones and watches are left out. The first time, the phone asks for "Nearby devices".',
  },
  noBluetooth: { bn: 'এই ফোনে ব্লুটুথ নেই', en: 'This phone has no Bluetooth' },
  noBluetoothLine: {
    bn: 'লেবেল PDF হিসেবে শেয়ার করে অন্য প্রিন্টারে প্রিন্ট করতে পারেন।',
    en: 'You can share the labels as a PDF and print them on another printer.',
  },
  bluetoothOffLine: {
    bn: 'প্রিন্টার খুঁজতে ব্লুটুথ চালু করুন।',
    en: 'Turn Bluetooth on to find the printer.',
  },
  askNearby: { bn: 'অনুমতি দিন', en: 'Allow' },
  nearbyRefused: {
    bn: '"Nearby devices"-এর অনুমতি ছাড়া প্রিন্টার খোঁজা যায় না।',
    en: 'Without "Nearby devices", the phone can\'t find the printer.',
  },
  openSettings: { bn: 'সেটিংসে অনুমতি দিন', en: 'Allow in settings' },
  fakePrinter: { bn: 'টেস্ট প্রিন্টার', en: 'Test printer' },
  fakePrinterLine: {
    bn: 'ফাইলে লেখে · শুধু প্রিভিউ বিল্ডে',
    en: 'Writes to a file · preview builds only',
  },

  // C-55: the paper.
  paperTitle: { bn: 'কোন কাগজে প্রিন্ট করবেন?', en: 'What paper is in it?' },
  paperLead: { bn: '{{name}} · এই ফোন মনে রাখবে', en: '{{name}} · this phone remembers' },
  paper23: { bn: 'স্টিকার 2 × 3 ইঞ্চি', en: 'Stickers 2 × 3 in' },
  paper23D: { bn: 'ছোট পার্সেল', en: 'Small parcels' },
  paper33: { bn: 'স্টিকার 3 × 3 ইঞ্চি', en: 'Stickers 3 × 3 in' },
  paper33D: { bn: 'বেশিরভাগ কুরিয়ারের লেবেল', en: "Most couriers' labels" },
  paperRoll58: { bn: 'রোল 58 mm', en: '58 mm roll' },
  paperRoll58D: { bn: 'রসিদের মতো লম্বা লেবেল', en: 'A long label, like a receipt' },
  paperRoll80: { bn: 'রোল 80 mm', en: '80 mm roll' },
  paperRoll80D: { bn: 'চওড়া রোল', en: 'A wide roll' },
  testPrint: { bn: 'টেস্ট প্রিন্ট করুন', en: 'Print a test' },

  // C-56: the test label.
  testTitle: { bn: 'টেস্ট প্রিন্ট', en: 'Test print' },
  testLabelHead: { bn: 'লিট্রো টেস্ট লেবেল', en: 'Lytro test label' },
  testLabelBox: {
    bn: 'চারপাশের দাগ পুরো দেখা গেলে ঠিক আছে',
    en: 'All good if the whole frame shows',
  },
  testQuestion: { bn: 'লেবেলটা ঠিকমতো এসেছে?', en: 'Did the label come out right?' },
  testLine: {
    bn: 'বাংলা লেখা, চারপাশের দাগ আর বারকোড পুরো দেখা যাচ্ছে কিনা দেখুন।',
    en: 'Check the Bangla words, the frame and the barcode all show.',
  },
  testOk: { bn: 'হ্যাঁ, ঠিক আছে', en: 'Yes, it is right' },
  testBroken: { bn: 'লেখা ভাঙা বা কাটা', en: 'Broken or cut off' },
  testNothing: { bn: 'কিছুই বের হয়নি', en: 'Nothing came out' },
  testAgainSent: {
    bn: 'অন্যভাবে আবার পাঠানো হয়েছে। এবার এসেছে?',
    en: 'Sent again another way. Did it come out this time?',
  },
  checkPrinter: {
    bn: 'প্রিন্টার চালু আছে, কাগজ ঠিকমতো বসানো আর ফোনের কাছে কিনা দেখুন, তারপর আবার টেস্ট করুন।',
    en: 'Check the printer is on, the paper sits right and it is near the phone, then test again.',
  },
  testRetry: { bn: 'আবার টেস্ট প্রিন্ট', en: 'Test again' },
  otherPrinter: { bn: 'অন্য প্রিন্টার সিলেক্ট করুন', en: 'Pick another printer' },
  printerSaved: { bn: '{{name}} সেভ হয়েছে', en: '{{name}} saved' },
} as const;

export type PrintWordKey = keyof typeof WORDS;

/** One of printing's lines in the app's language, its {{names}} filled in. */
export function pw(key: PrintWordKey, values: Record<string, string | number> = {}): string {
  const text: string = WORDS[key][currentLanguage()];
  return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const value = values[name];
    return value === undefined ? '' : String(value);
  });
}

/** A line with a count: English's "one" form for 1; Bangla's one form covers every count. */
export function pwCount(
  many: PrintWordKey,
  one: PrintWordKey,
  count: number,
  values: Record<string, string | number> = {},
): string {
  return pw(count === 1 ? one : many, { ...values, count });
}
