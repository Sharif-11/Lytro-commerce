// PLAY-RELEASE-PLAN §1: the deletion screens' words that are worked out (DL-03 to DL-08), kept apart from the screens.

const MONTHS = [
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

/** "22 ডিসেম্বর", in Dhaka (UTC+6), as the app writes a day. */
export function deletionDay(iso: string): string {
  const dhaka = new Date(new Date(iso).getTime() + 6 * 3_600_000);
  return `${String(dhaka.getUTCDate())} ${MONTHS[dhaka.getUTCMonth()] ?? ''}`;
}

/** The shops' names as one line: "মেঘ ফ্যাশন আর রুমানা কালেকশন". */
export function shopsLine(shops: readonly { name: string }[]): string {
  return shops.map((shop) => shop.name).join(' আর ');
}
