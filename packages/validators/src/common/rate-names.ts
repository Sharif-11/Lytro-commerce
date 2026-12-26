import { RateKey } from '../db/enums';

/** What each rate's number counts. RAT-15, RAT-16: the verification fees are a percent of the payment, not an order. */
export type RateUnit = 'taka' | 'orderPercent' | 'paymentPercent' | 'characters';

/** RAT-01: each rate's unit, written once. */
export const RATE_UNITS: Readonly<Record<RateKey, RateUnit>> = {
  [RateKey.SmsPerUnit]: 'taka',
  [RateKey.AiReply]: 'taka',
  [RateKey.FraudCheck]: 'taka',
  [RateKey.PaygOrderFeeMin]: 'taka',
  [RateKey.PaygOrderFeePct]: 'orderPercent',
  [RateKey.PaygProductFee]: 'taka',
  [RateKey.SmsUnitSizeChars]: 'characters',
  [RateKey.ListenerVerificationPct]: 'paymentPercent',
  [RateKey.GatewayVerificationPct]: 'paymentPercent',
  [RateKey.AiExtraction]: 'taka',
  [RateKey.PaygUnlockPhone]: 'taka',
  [RateKey.PaygUnlockConfirm]: 'taka',
  [RateKey.PaygBookingFee]: 'taka',
  [RateKey.PaygApiPerThousand]: 'taka',
  [RateKey.QuotaUnlock]: 'taka',
  [RateKey.OverLimitProduct]: 'taka',
  [RateKey.StoragePerMb]: 'taka',
  [RateKey.OverLimitSeat]: 'taka',
};

/**
 * RAT-01, NTC-12: each rate's name in both languages, for words the server writes (a rate-change notice's template). The
 * same names as the operator console's own `rateNames`, which can read them from here when its screens are next changed.
 */
export const RATE_NAMES: Readonly<Record<RateKey, { bn: string; en: string }>> = {
  [RateKey.SmsPerUnit]: { bn: 'SMS, প্রতি পার্ট', en: 'SMS, per part' },
  [RateKey.AiReply]: { bn: 'চ্যাট AI উত্তর', en: 'Chat AI reply' },
  [RateKey.FraudCheck]: { bn: 'ফেক অর্ডার চেক', en: 'Fake-order check' },
  [RateKey.AiExtraction]: { bn: 'মেসেজ থেকে ঠিকানা পড়া', en: 'Address read from a message' },
  [RateKey.PaygOrderFeeMin]: {
    bn: 'পে-অ্যাজ-ইউ-গো অর্ডার ফি, ন্যূনতম',
    en: 'Pay-as-you-go order fee, minimum',
  },
  [RateKey.PaygOrderFeePct]: { bn: 'পে-অ্যাজ-ইউ-গো অর্ডার ফি', en: 'Pay-as-you-go order fee' },
  [RateKey.PaygProductFee]: { bn: 'পে-অ্যাজ-ইউ-গো প্রোডাক্ট ফি', en: 'Pay-as-you-go product fee' },
  [RateKey.SmsUnitSizeChars]: { bn: 'SMS পার্টের আকার', en: 'SMS part size' },
  [RateKey.ListenerVerificationPct]: {
    bn: 'লিসেনার ভেরিফিকেশন ফি',
    en: 'Listener verification fee',
  },
  [RateKey.GatewayVerificationPct]: { bn: 'গেটওয়ে ভেরিফিকেশন ফি', en: 'Gateway verification fee' },
  [RateKey.PaygUnlockPhone]: {
    bn: 'অর্ডারের নম্বর দেখা',
    en: "Pay-as-you-go: an order's phone shown",
  },
  [RateKey.PaygUnlockConfirm]: { bn: 'অর্ডার কনফার্ম', en: 'Pay-as-you-go: an order confirmed' },
  [RateKey.PaygBookingFee]: {
    bn: 'হাতে লেখা অর্ডারের কুরিয়ার বুকিং',
    en: 'Pay-as-you-go: courier booking for a manual order',
  },
  [RateKey.PaygApiPerThousand]: {
    bn: 'API, প্রতি ১,০০০ রিকোয়েস্ট',
    en: 'Pay-as-you-go: API, per 1,000 requests',
  },
  // OVER-QUOTA-ORDERS-DESIGN §6 (the credits page's rates): "বাড়তি প্রোডাক্ট (10টার পরে)" is the screen's own line with
  // the shop's figure; these are the rates' names as the console and a rate-change notice say them.
  [RateKey.QuotaUnlock]: { bn: 'কোটার পরে অর্ডার আনলক', en: 'An order unlocked past the quota' },
  [RateKey.OverLimitProduct]: { bn: 'বাড়তি প্রোডাক্ট', en: 'A product past the plan' },
  [RateKey.StoragePerMb]: { bn: 'বাড়তি স্টোরেজ, প্রতি MB', en: 'Storage past the plan, per MB' },
  [RateKey.OverLimitSeat]: { bn: 'বাড়তি স্টাফ সিট', en: 'A staff seat past the plan' },
};

/** A rate's value as words write it: ৳0.55, 1.5%, 160. */
export function rateValueWords(key: RateKey, value: string): string {
  const unit = RATE_UNITS[key];
  const figure = Number(value).toLocaleString('en-US', { maximumFractionDigits: 2 });
  if (unit === 'taka') return `৳${figure}`;
  if (unit === 'characters') return figure;
  return `${figure}%`;
}
