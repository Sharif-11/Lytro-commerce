// How the prototype writes a date, the same in both languages and on Dhaka's clock: `31 Oct 2026`, `31 Oct, 11:42`. Built
// from parts because a locale's own order and month names differ (en-GB's September is `Sept`).
const PARTS = new Intl.DateTimeFormat('en-US', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'Asia/Dhaka',
});

function partsOf(when: string): Record<string, string> {
  return Object.fromEntries(
    PARTS.formatToParts(new Date(when)).map((part) => [part.type, part.value]),
  );
}

/** `31 Oct 2026` */
export function dayMonthYear(when: string): string {
  const parts = partsOf(when);
  return `${parts['day'] ?? ''} ${parts['month'] ?? ''} ${parts['year'] ?? ''}`;
}

/** `31 Oct, 11:42` */
export function dayMonthTime(when: string): string {
  const parts = partsOf(when);
  return `${parts['day'] ?? ''} ${parts['month'] ?? ''}, ${parts['hour'] ?? ''}:${parts['minute'] ?? ''}`;
}

const BN_MONTHS = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

/** The part of a Bangla day an hour falls in, as a time is said: রাত, সকাল, দুপুর, বিকেল, সন্ধ্যা. */
function bnPeriod(hour: number): string {
  if (hour < 5 || hour >= 20) return 'রাত';
  if (hour < 12) return 'সকাল';
  if (hour < 15) return 'দুপুর';
  if (hour < 18) return 'বিকেল';
  return 'সন্ধ্যা';
}

/**
 * QUANTITY-DISCOUNT-DESIGN OD-1, OD-13: an offer's end in Dhaka's time, as its page says it -- "31 ডিসেম্বর, রাত 11:59" or
 * "31 Dec, 11:59 PM".
 */
export function offerTimeText(when: string, language: 'bn' | 'en'): string {
  const dhaka = new Date(new Date(when).getTime() + 6 * 60 * 60 * 1000);
  const day = dhaka.getUTCDate();
  const hour = dhaka.getUTCHours();
  const minute = String(dhaka.getUTCMinutes()).padStart(2, '0');
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  if (language === 'bn') {
    return `${String(day)} ${BN_MONTHS[dhaka.getUTCMonth()] ?? ''}, ${bnPeriod(hour)} ${String(twelve)}:${minute}`;
  }
  const month = dhaka.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
  return `${String(day)} ${month}, ${String(twelve)}:${minute} ${hour < 12 ? 'AM' : 'PM'}`;
}
