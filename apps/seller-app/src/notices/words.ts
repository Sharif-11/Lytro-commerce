import { currentLanguage } from '../i18n';

/**
 * Lytro's notices' and the activity log's words (PR D: E-14…E-16), Bangla first: the dashboard's own
 * (apps/dashboard/src/i18n/locales/menu p37* and act*, shell p37*), the category and severity words F already holds
 * (billing/words.ts, C-91), and the approved sketch's where it draws the app's own. Digits stay Latin.
 */
const WORDS = {
  title: { bn: 'Lytro-র নোটিশ', en: 'Notices from Lytro' },
  lead: {
    bn: 'Lytro-র ঘোষণা: রেট, মেইনটেন্যান্স, নতুন ফিচার আর নীতি। 24 মাস থাকে।',
    en: "Lytro's announcements: rates, maintenance, new features and policy. Kept for 24 months.",
  },
  unread: { bn: '{{count}}টি না পড়া', en: '{{count}} unread' },
  search: { bn: 'নোটিশে সার্চ', en: 'Search notices' },
  empty: {
    bn: 'Lytro এখনো কোনো নোটিশ দেয়নি। দিলে এখানে আর বেলে দেখাবে।',
    en: 'No notices from Lytro yet. They show here and in the bell.',
  },
  none: { bn: '"{{q}}"-এর সাথে কোনো নোটিশ মেলেনি।', en: 'No notice matches "{{q}}".' },
  readOnly: {
    bn: 'প্ল্যান শেষ হলেও মালিক নোটিশ পড়তে আর "বুঝেছি" চাপতে পারেন।',
    en: 'With the plan ended, the owner can still read notices and press "I understand".',
  },
  all: { bn: 'সব', en: 'All' },
  pinned: { bn: 'পিন করা', en: 'Pinned' },
  updated: { bn: 'আপডেট {{d}}', en: 'Updated {{d}}' },
  needsAck: { bn: '"বুঝেছি" চাপুন', en: 'Press "I understand"' },
  acked: { bn: 'বুঝেছি {{d}}', en: 'Understood {{d}}' },
  published: { bn: '{{d}}-এ প্রকাশ', en: 'Published {{d}}' },
  updatedLong: { bn: '{{d}}-এ আপডেট হয়েছে', en: 'Updated {{d}}' },
  window: { bn: '{{d}}, {{a}}–{{b}}', en: '{{d}}, {{a}}–{{b}}' },
  onlyEn: { bn: 'এই নোটিশ শুধু ইংরেজিতে আছে।', en: 'This notice is only in English.' },
  onlyBn: { bn: 'এই নোটিশ শুধু বাংলায় আছে।', en: 'This notice is only in Bangla.' },
  notice: { bn: 'নোটিশ', en: 'Notice' },
  understand: { bn: 'বুঝেছি', en: 'I understand' },
  ackToast: { bn: '"বুঝেছি" জানানো হয়েছে', en: '"I understand" recorded' },
  ackDone: { bn: 'আপনি {{d}}-এ "বুঝেছি" চেপেছেন।', en: 'You pressed "I understand" on {{d}}.' },
  ackStaffDone: {
    bn: 'মালিক {{d}}-এ "বুঝেছি" চেপেছেন।',
    en: 'The owner pressed "I understand" on {{d}}.',
  },
  ackStaff: { bn: 'মালিককে "বুঝেছি" চাপতে হবে।', en: 'The owner needs to press "I understand".' },
  ackAsk: { bn: 'পড়া হলে "বুঝেছি" চাপুন।', en: 'Once read, press "I understand".' },
  cdLead: { bn: 'শুরু হতে বাকি', en: 'Starts in' },
  cdDays: { bn: 'দিন', en: 'days' },
  cdHours: { bn: 'ঘণ্টা', en: 'hours' },
  cdMins: { bn: 'মিনিট', en: 'minutes' },
  maintIn: { bn: 'মেইনটেন্যান্স', en: 'Maintenance' },
  maintNow: {
    bn: 'মেইনটেন্যান্স চলছে, {{e}} পর্যন্ত। কিছু কাজ হয়তো হবে না; সেভ করা কিছু হারাবে না।',
    en: 'Maintenance under way until {{e}}. Some actions may fail; nothing saved is lost.',
  },
  didntLoad: { bn: 'নোটিশ লোড হয়নি', en: "Notices didn't load" },
  showEarlier: { bn: 'আগেরগুলো দেখুন', en: 'Show earlier' },
  // E-16: the activity log.
  activity: { bn: 'অ্যাক্টিভিটি', en: 'Activity' },
  fSignins: { bn: 'লগইন', en: 'Sign-ins' },
  fStaff: { bn: 'স্টাফ ও রোল', en: 'Staff and roles' },
  fMoney: { bn: 'টাকা', en: 'Money' },
  fStock: { bn: 'প্রোডাক্ট ও স্টক', en: 'Products and stock' },
  fFailed: { bn: 'শুধু ফেইলড', en: 'Failed only' },
  actorSupport: { bn: 'Lytro সাপোর্ট', en: 'Lytro support' },
  actorSystem: { bn: 'সিস্টেম', en: 'System' },
  actorKey: { bn: 'API কী', en: 'An API key' },
  actorSomeone: { bn: 'কেউ', en: 'Someone' },
  actEmpty: {
    bn: 'এখনো কোনো অ্যাক্টিভিটি নেই। লগইন, পরিবর্তন আর পেমেন্ট এখানে দেখাবে।',
    en: 'No activity yet. Sign-ins, changes and payments will show here.',
  },
  actFailedEmpty: { bn: 'এই সময়ে কিছু ফেইল করেনি।', en: 'Nothing failed in this period.' },
  actFilterEmpty: { bn: 'এই সময়ে এমন কিছু হয়নি।', en: 'Nothing of this kind in this period.' },
  actShowAll: { bn: 'সব দেখুন', en: 'Show all' },
  retention: {
    bn: '{{plan}} প্ল্যানে {{days}} দিনের অ্যাক্টিভিটি থাকে।',
    en: '{{plan}} keeps {{days}} days of activity.',
  },
  activityDidntLoad: { bn: 'অ্যাক্টিভিটি লোড হয়নি', en: "Activity didn't load" },
  today: { bn: 'আজ', en: 'Today' },
  yesterday: { bn: 'গতকাল', en: 'Yesterday' },
  daysAgo: { bn: '{{n}} দিন আগে', en: '{{n}} days ago' },
} as const;

export type NoticeWordKey = keyof typeof WORDS;

/** One of the notices' or the activity's lines in the app's language, its {{names}} filled in. */
export function nw(key: NoticeWordKey, values: Record<string, string | number> = {}): string {
  const text: string = WORDS[key][currentLanguage()];
  return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const value = values[name];
    return value === undefined ? '' : String(value);
  });
}
