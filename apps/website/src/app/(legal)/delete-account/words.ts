import type { Language } from '@/lib/i18n/language';

// The page's words in both languages, as the sketch writes them (lytro-site-pages.html #delete). `{date}`, `{shops}`,
// `{count}`, `{shop}` and `{phone}` are filled in by the steps.
export const DELETE_WORDS = {
  title: ['অ্যাকাউন্ট ডিলিট', 'Delete your account'],
  lead: [
    'লিট্রো অ্যাকাউন্ট আর তার শপ মুছে ফেলতে অ্যাকাউন্টের ফোন নম্বর দিন। সেই নম্বরে একটা কোড যাবে।',
    "To delete a Lytro account and its shops, enter the account's phone number. A code goes to that number.",
  ],
  phone: ['ফোন নম্বর', 'Phone number'],
  sendCode: ['কোড পাঠান', 'Send code'],
  inApp: [
    'অ্যাপে লগইন থাকলে সেখানেও করা যায়: মেনু › অ্যাকাউন্ট › অ্যাকাউন্ট ডিলিট করুন।',
    'Signed in to the app? You can also do it there: Menu › Account › Delete account.',
  ],
  phoneWrong: [
    '১১ সংখ্যার মোবাইল নম্বর দিন, ০১ দিয়ে শুরু।',
    'Enter an 11-digit mobile number starting with 01.',
  ],
  changeNumber: ['নম্বর বদলান', 'Change number'],
  codeTitle: ['কোডটা দিন', 'Enter the code'],
  codeSent: [
    'এই নম্বরে লিট্রো অ্যাকাউন্ট থাকলে ৬ সংখ্যার একটা কোড গেছে:',
    'If this number has a Lytro account, a 6-digit code was sent to',
  ],
  code: ['কোড', 'Code'],
  noCode: ['কোড না এলে নম্বরটা আবার দেখুন।', 'No code? Check the number.'],
  verify: ['ভেরিফাই করুন', 'Verify'],
  ownerTitle: ['যা মুছে যাবে', 'What will be deleted'],
  ownerLead: ['আপনার অ্যাকাউন্ট, তার শপগুলোসহ:', 'Your account, with its shops:'],
  offlineTitle: ['শপ এখনই অফলাইন হবে', 'The shops go offline now'],
  offline: [
    'কাস্টমার অর্ডার দিতে পারবেন না; আপনার {count} জন স্টাফও লগইন করতে পারবেন না।',
    "Customers can't order; your {count} staff can't sign in.",
  ],
  offlineNoStaff: ['কাস্টমার অর্ডার দিতে পারবেন না।', "Customers can't order."],
  goneTitle: ['{date} সব মুছে যাবে', 'Everything is deleted on {date}'],
  gone: [
    'প্রোডাক্ট, ছবি, অর্ডার, কাস্টমার, সেটিংস। তারপর আর ফেরত আনা যাবে না।',
    'Products, photos, orders, customers, settings. After that, nothing can be brought back.',
  ],
  undoTitle: ['মত বদলালে এর আগে বাতিল করুন', 'Changed your mind? Cancel before then'],
  undo: [
    'অ্যাপে বা app.lytro.app-এ এই নম্বরে লগইন করে “ডিলিট বাতিল করুন” চাপুন।',
    'Sign in with this number in the app or on app.lytro.app and tap Cancel deletion.',
  ],
  refundTitle: [
    'বাকি ক্রেডিট আর প্ল্যানের দিন ফেরত হবে না',
    'Credits and plan days are not refunded',
  ],
  refund: ['যা বাকি আছে তা আর ব্যবহার করা যাবে না।', 'Whatever is left can no longer be used.'],
  keptTitle: [
    'লিট্রোকে করা পেমেন্টের ইনভয়েস থেকে যাবে',
    'Invoices for payments to Lytro are kept',
  ],
  kept: ['আইন মেনে এগুলো রাখতে হয়।', 'The law requires keeping them.'],
  exportTip: [
    'আগে অ্যাপে বা ড্যাশবোর্ডে মেনু › সেটিংস › ডেটা এক্সপোর্ট থেকে অর্ডার আর কাস্টমারের তালিকা নামিয়ে নিন।',
    'First, in the app or the dashboard, download the list of orders and customers from Menu › Settings › Data export.',
  ],
  agreeOwner: ['বুঝেছি, ৭ দিন পর সব মুছে যাবে।', 'I understand: in 7 days everything is deleted.'],
  deleteAccount: ['অ্যাকাউন্ট ডিলিট করুন', 'Delete account'],
  keep: ['থাক, ডিলিট করব না', 'Keep my account'],
  staffTitle: ['আপনার স্টাফ লগইন', 'Your staff login'],
  staffLead: ['{shop}-এর স্টাফ।', 'Staff of {shop}.'],
  staffOnlyTitle: ['শুধু আপনার লগইন মুছবে', 'Only your login is deleted'],
  staffOnly: [
    '{shop} যেমন আছে থাকবে; আপনার করা অর্ডার আর কাজের হিসাব শপেই থাকবে।',
    '{shop} stays as it is; the orders and work you did stay with the shop.',
  ],
  staffNowTitle: ['এখনই, সব ডিভাইস থেকে', 'At once, on every device'],
  staffNow: [
    'আবার কাজ করতে হলে মালিককে নতুন করে যোগ করতে বলুন।',
    'To work there again, ask the owner to add you again.',
  ],
  agreeStaff: ['বুঝেছি, আমার লগইন এখনই মুছে যাবে।', 'I understand: my login is deleted now.'],
  deleteLogin: ['লগইন ডিলিট করুন', 'Delete my login'],
  keepLogin: ['থাক, ডিলিট করব না', 'Keep it'],
  noneTitle: ['আপনার অ্যাকাউন্ট', 'Your account'],
  none: [
    'এই অ্যাকাউন্টে কোনো শপ নেই। ডিলিট করলে এখনই মুছে যাবে, সব ডিভাইস থেকে।',
    'This account has no shop. Deleting it removes it at once, on every device.',
  ],
  agreeNone: ['বুঝেছি, অ্যাকাউন্ট এখনই মুছে যাবে।', 'I understand: the account is deleted now.'],
  doneTitle: ['ডিলিট শুরু হয়েছে', 'Deletion has started'],
  done: [
    '{shops} এখন অফলাইন। {date} সব মুছে যাবে। মত বদলালে এর আগে অ্যাপে বা app.lytro.app-এ এই নম্বরে লগইন করে “ডিলিট বাতিল করুন” চাপুন। এই নম্বরে একটা SMS-ও গেছে।',
    '{shops} are offline now. Everything is deleted on {date}. Changed your mind? Before then, sign in with this number in the app or on app.lytro.app and tap Cancel deletion. An SMS went to this number too.',
  ],
  staffDoneTitle: ['আপনার লগইন মুছে গেছে', 'Your login is deleted'],
  staffDone: [
    'এই লগইন দিয়ে আর {shop}-এ ঢোকা যাবে না। শপ যেমন ছিল তেমন আছে।',
    'You can no longer sign in to {shop} with it. The shop is as it was.',
  ],
  noneDoneTitle: ['অ্যাকাউন্ট মুছে গেছে', 'The account is deleted'],
  noneDone: [
    'এই নম্বরে আর কোনো লিট্রো অ্যাকাউন্ট নেই।',
    'There is no Lytro account on this number any more.',
  ],
  back: ['lytro.app-এ ফিরুন', 'Back to lytro.app'],
  failed: ['কাজটা হয়নি। একটু পরে আবার চেষ্টা করুন।', "That didn't work. Try again in a moment."],
  and: [' আর ', ' and '],
  infoTitle: ['কী হয়', 'What happens'],
  infoOwnerTitle: ['আপনি শপের মালিক হলে', 'If you own shops'],
  infoOwner: [
    'শপ সঙ্গে সঙ্গে অফলাইন হয়, স্টাফরা আর লগইন করতে পারেন না। ৭ দিন পর অ্যাকাউন্ট আর শপের সব মুছে যায়: প্রোডাক্ট, ছবি, অর্ডার, কাস্টমার। এই ৭ দিনে আবার লগইন করলে বাতিল করা যায়। বাকি ক্রেডিট আর প্ল্যানের দিন ফেরত হয় না। লিট্রোকে করা পেমেন্টের ইনভয়েস আইন মেনে রাখা হয়।',
    'Your shops go offline at once and your staff can no longer sign in. After 7 days the account and everything in its shops is deleted: products, photos, orders, customers. Within those 7 days, signing in again cancels it. Credits left and plan days are not refunded. Invoices for payments to Lytro are kept, as the law requires.',
  ],
  infoStaffTitle: ['শপের দেওয়া স্টাফ লগইন হলে', 'If a shop gave you a staff login'],
  infoStaff: [
    'শুধু আপনার লগইন মুছে যায়, সঙ্গে সঙ্গে। শপ আর আপনার করা কাজের হিসাব শপেই থাকে।',
    'Only your login is deleted, at once. The shop, and the work you did in it, stay with the shop.',
  ],
  infoNoPhoneTitle: ['ফোন নম্বর ছাড়া অ্যাকাউন্ট', 'An account without a phone number'],
  infoNoPhone: [
    'শুধু Google বা Facebook দিয়ে খোলা? অ্যাপে বা ড্যাশবোর্ডে লগইন করে মেনু › অ্যাকাউন্ট থেকে ডিলিট করুন। আটকে গেলে',
    'Opened with Google or Facebook only? Sign in to the app or the dashboard and delete it from Menu › Account. Stuck?',
  ],
  contactUs: ['যোগাযোগ করুন।', 'Contact us.'],
} as const;

export type DeleteWordKey = keyof typeof DELETE_WORDS;
export type DeleteWords = Record<DeleteWordKey, string>;

/** The words in one language. */
export function pickWords(words: typeof DELETE_WORDS, language: Language): DeleteWords {
  const index = language === 'bn' ? 0 : 1;
  return Object.fromEntries(
    Object.entries(words).map(([key, pair]) => [key, pair[index]]),
  ) as DeleteWords;
}

/** A word with its `{name}` places filled. */
export function fill(text: string, values: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => values[name] ?? whole);
}
