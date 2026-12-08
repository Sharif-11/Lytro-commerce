import { formatTakaExact } from '@lytronix/ui';
import { creditsText } from '@lytronix/validators';
import i18n from '@/i18n';

/** An amount in a line of text, its sign first, as the prototype writes it: "−৳85.85", "৳412.50". */
export function signedTaka(amount: string | number): string {
  const value = Number(amount);
  return `${value < 0 ? '−' : ''}${formatTakaExact(Math.abs(value))}`;
}

/**
 * PREPAID-PLAN CR-1 to CR-6 (the owner, 2026-12-03): what the shop holds and spends is shown in credits, 1 taka = 100
 * credits, as one number with its word -- "41,250 ক্রেডিট", "41,250 credits". Money paid from outside stays taka.
 */
export function credits(amount: string | number, language: string): string {
  return creditsText(amount, language === 'en' ? 'en' : 'bn');
}

/**
 * The same with its sign first, for a ledger line: "−2,000 ক্রেডিট", "+5,000 credits". Without `plus`, only a
 * minus shows -- what was left after a line: "41,250 credits", "−8,585 credits".
 */
export function signedCredits(amount: string | number, language: string, plus = true): string {
  const value = Number(amount);
  const sign = value < 0 ? '−' : value > 0 && plus ? '+' : '';
  return `${sign}${credits(Math.abs(value), language)}`;
}

/**
 * PREPAID-PLAN A2, §12 question 2 (sketch `pp99-upgrade`): the credits that can pay for a plan -- the top-up ones; the
 * credits a plan gave pay for everything else. `null` while the balance loads, or frozen.
 */
export function planPayable(
  balance: { amount: string; prepaid?: string; frozen: boolean } | undefined,
): number | null {
  if (!balance || balance.frozen) return null;
  return Number(balance.amount) - Number(balance.prepaid ?? 0);
}

/** `credits` in the language the dashboard is showing now, for words built outside a component. */
export function creditsNow(amount: string | number): string {
  return credits(amount, i18n.language);
}
