// PLAY-RELEASE-PLAN §1: the deletion screens' words that are worked out (DL-03 to DL-08), kept apart from the screens.
import { creditsOf } from '@lytronix/validators/common';
import { daysUntil, genitive } from '../billing/rules';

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

/** What the explainer says the shop loses (DL-03's "ফেরত হবে না" line): its credits and the paid plan's days left. */
export interface DeletionMoney {
  /** "1,240", or null while the balance is unknown (a staff login's Home has none). */
  credits: string | null;
  /** "বেসিকের 19 দিন বাকি", or null without a paid plan running (a trial, a lapsed plan, a plan with no end). */
  planLine: string | null;
}

/**
 * DL-03: "এখন আছে 1,240 ক্রেডিট, বেসিকের 19 দিন বাকি।" from Home's balance (taka, 1 taka = 100 credits) and the shop's
 * plan as /me tells it.
 */
export function deletionMoneyOf(
  input: {
    balance: string | null;
    tenant: { state: string; planName?: string | null; periodEnd: string | null } | null;
  },
  now: Date,
): DeletionMoney {
  const credits = input.balance === null ? null : creditsOf(input.balance).toLocaleString('en-US');
  const tenant = input.tenant;
  const name = (tenant?.planName ?? '').trim();
  const days = tenant?.periodEnd ? daysUntil(tenant.periodEnd, now) : 0;
  const planLine =
    tenant?.state === 'active' && name !== '' && days > 0
      ? `${genitive(name)} ${String(days)} দিন বাকি`
      : null;
  return { credits, planLine };
}

/** The shops' names as one line: "মেঘ ফ্যাশন আর রুমানা কালেকশন". */
export function shopsLine(shops: readonly { name: string }[]): string {
  return shops.map((shop) => shop.name).join(' আর ');
}
