import { currentLanguage } from '../i18n';

/**
 * F-33's words, Bangla first: the dashboard's own (apps/dashboard/src/i18n/locales/menu, `ex*`, shell `sExport`) where
 * the web has the line, and the app's own for what only the app does (Android's downloader). Digits stay Latin.
 */
const WORDS = {
  title: { bn: 'ডেটা এক্সপোর্ট', en: 'Data export' },
  lead: {
    bn: 'অর্ডার, কাস্টমার, ইনভয়েস, অ্যাক্টিভিটি, প্রোডাক্ট আর স্টক CSV ও JSON হিসেবে। তৈরি হতে কয়েক মিনিট লাগে; লিংক 24 ঘণ্টা থাকে।',
    en: 'Orders, customers, invoices, activity, products and stock as CSV and JSON. Takes a few minutes; the link lasts 24 hours.',
  },
  empty: { bn: 'এখনো কোনো এক্সপোর্ট নেই।', en: 'No exports yet.' },
  failed: { bn: 'হয়নি, আবার ট্রাই করুন', en: 'Failed, try again' },
  kind: { bn: 'CSV + JSON', en: 'CSV + JSON' },
  lasts: { bn: '24 ঘণ্টা থাকবে', en: 'lasts 24 hours' },
  ownerOnly: { bn: 'শুধু মালিক ডাউনলোড করতে পারেন।', en: 'Only the owner can download.' },
  pending: { bn: 'তৈরি হচ্ছে', en: 'Preparing' },
  ready: { bn: 'ডাউনলোড', en: 'Download' },
  request: { bn: 'নতুন এক্সপোর্ট', en: 'Request an export' },
  // The app's own: Android's downloader saves the file to Downloads and says so in its notification.
  downloading: {
    bn: 'ডাউনলোড হচ্ছে। শেষ হলে নোটিফিকেশনে দেখাবে।',
    en: 'Downloading. The notification shows when it is done.',
  },
  noPermission: {
    bn: 'ফাইল সেভ করার অনুমতি দেওয়া নেই।',
    en: 'The app is not allowed to save the file.',
  },
  loadFailed: { bn: 'এক্সপোর্ট লোড হয়নি', en: "The exports didn't load" },
} as const;

export type ExportWordKey = keyof typeof WORDS;

/** One of F-33's lines in the app's language, its {{names}} filled in. */
export function xw(key: ExportWordKey, values: Record<string, string | number> = {}): string {
  const text: string = WORDS[key][currentLanguage()];
  return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const value = values[name];
    return value === undefined ? '' : String(value);
  });
}
