import { currentLanguage } from '../i18n';

/**
 * Sales' words (PR D: E-01…E-03), Bangla first: the dashboard's own (apps/dashboard/src/i18n/locales/orders, sa*),
 * and the approved sketch's where it draws the app's own. Digits stay Latin.
 */
const WORDS = {
  title: { bn: 'সেলস', en: 'Sales' },
  week: { bn: 'সপ্তাহ', en: 'Week' },
  month: { bn: 'মাস', en: 'Month' },
  quarter: { bn: 'কোয়ার্টার', en: 'Quarter' },
  year: { bn: 'বছর', en: 'Year' },
  how: {
    bn: 'শুধু ডেলিভারড অর্ডার, অর্ডার আসার দিন ধরে',
    en: 'Delivered orders only, by the day each was placed',
  },
  orders: { bn: 'অর্ডার', en: 'Orders' },
  revenue: { bn: 'বিক্রি', en: 'Revenue' },
  taxIn: { bn: 'এর মধ্যে ট্যাক্স {{amount}}', en: 'Includes tax {{amount}}' },
  profit: { bn: 'লাভ', en: 'Profit' },
  profitHidden: {
    bn: 'লাভ শুধু তারা দেখেন, যারা খরচ দেখতে পারেন।',
    en: 'Profit shows only to staff who may see costs.',
  },
  byWeek: { bn: 'সপ্তাহে বিক্রি', en: 'Revenue by week' },
  byMonth: { bn: 'মাসে বিক্রি', en: 'Revenue by month' },
  byQuarter: { bn: 'কোয়ার্টারে বিক্রি', en: 'Revenue by quarter' },
  byYear: { bn: 'বছরে বিক্রি', en: 'Revenue by year' },
  best: { bn: 'বেস্ট সেলার', en: 'Best sellers' },
  byUnits: { bn: 'ইউনিটে', en: 'By units' },
  byRevenue: { bn: 'বিক্রিতে', en: 'By revenue' },
  seeAll: { bn: 'সব দেখুন', en: 'See all' },
  empty: {
    bn: 'এখনো কোনো অর্ডার ডেলিভারড হয়নি। প্রথম ডেলিভারির পর বিক্রি এখানে দেখাবে।',
    en: 'No order delivered yet. Sales appear here after the first delivery.',
  },
  none: { bn: 'এই সময়ে কোনো ডেলিভারড অর্ডার নেই।', en: 'No delivered orders in this period.' },
  didntLoad: { bn: 'সেলস লোড হয়নি', en: "Sales didn't load" },
  // E-02: the period.
  periodT: { bn: 'সময়', en: 'Period' },
  thisMonth: { bn: 'এই মাস', en: 'This month' },
  lastMonth: { bn: 'গত মাস', en: 'Last month' },
  last3: { bn: 'গত 3 মাস', en: 'Last 3 months' },
  thisYear: { bn: 'এই বছর', en: 'This year' },
  custom: { bn: 'তারিখ সিলেক্ট করুন', en: 'Pick dates' },
  max: { bn: 'সর্বোচ্চ 5 বছর', en: 'Up to 5 years' },
  datesOrder: { bn: 'শেষের তারিখ শুরুর আগে', en: 'The end date is before the start' },
  datesLong: { bn: 'সর্বোচ্চ 5 বছর', en: 'Up to 5 years' },
  done: { bn: 'ঠিক আছে', en: 'Done' },
  // E-03: one product, month by month.
  trend: { bn: '{{name}} · মাসে মাসে', en: '{{name}} · month by month' },
  trendPlain: { bn: 'মাসে মাসে', en: 'Month by month' },
  trendNone: { bn: 'গত 12 মাসে বিক্রি হয়নি।', en: 'Not sold in the last 12 months.' },
  thisMonthIn: { bn: 'এই মাসে', en: 'This month' },
  avgCost: { bn: 'গড় খরচ', en: 'Average cost' },
  unitsPcs: { bn: '{{n}} পিস', en: '{{n}} pcs' },
  ordersN: { bn: '{{count}}টি অর্ডার', en: '{{count}} orders' },
  back: { bn: 'পেছনে', en: 'Back' },
} as const;

export type SalesWordKey = keyof typeof WORDS;

/** One of Sales' lines in the app's language, its {{names}} filled in. */
export function saw(key: SalesWordKey, values: Record<string, string | number> = {}): string {
  const text: string = WORDS[key][currentLanguage()];
  return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const value = values[name];
    return value === undefined ? '' : String(value);
  });
}
