// PREPAID-PLAN (the owner, 2026-12-03 and 2026-12-07): any plan can split its price into Lytro's platform fee and the
// seller's prepaid credits. The one rule, used by the server's quote, the console's editor, the dashboard and lytro.app:
// - the monthly credit is the plan's 1-month price less its platform fee (none when the plan has no fee set);
// - a term gives the monthly credit x its months, all at once when its payment is checked;
// - a term's discount comes off the fee, never the credit -- so a term's credit is never more than its own price.
// Money stays taka; credits are a display unit, 1 taka = 100 credits (CR-1).

/** CR-1: credits per taka. */
export const CREDITS_PER_TAKA = 100;

function toPaisa(amount: string | number): number {
  return Math.round(Number(amount) * 100);
}

function fromPaisa(paisa: number): string {
  return (paisa / 100).toFixed(2);
}

/** The plan's credit for one month, in taka: its 1-month price less its fee, never below 0; '0.00' with no fee or price. */
export function monthlyCreditOf(
  platformFee: string | number | null,
  monthlyPrice: string | number | null,
): string {
  if (platformFee === null || monthlyPrice === null) return '0.00';
  const credit = toPaisa(monthlyPrice) - toPaisa(platformFee);
  return fromPaisa(credit > 0 ? credit : 0);
}

/**
 * The prepaid credits a payment for this term gives, in taka: the monthly credit x the term's months, never more than the
 * term's own price (its discount comes off the fee, and a fee never goes below 0).
 */
export function termCreditOf(input: {
  platformFee: string | number | null;
  monthlyPrice: string | number | null;
  months: number;
  termPrice: string | number;
}): string {
  const perMonth = toPaisa(monthlyCreditOf(input.platformFee, input.monthlyPrice));
  const credit = perMonth * input.months;
  const price = toPaisa(input.termPrice);
  return fromPaisa(credit < price ? credit : price);
}

/** A taka amount as whole credits (CR-1, CR-2): every amount is kept to the paisa, so it is always whole. */
export function creditsOf(amount: string | number): number {
  return Math.round(Number(amount) * CREDITS_PER_TAKA);
}

/**
 * CR-3: credits as every text shows them -- Latin digits with thousands commas, then the word: "4,900 ক্রেডিট",
 * "4,900 credits" ("1 credit"). lytro.app writes its own Bangla digits.
 */
export function creditsText(amount: string | number, lang: 'bn' | 'en'): string {
  const credits = creditsOf(amount);
  const figure = credits.toLocaleString('en-US');
  if (lang === 'bn') return `${figure} ক্রেডিট`;
  return `${figure} ${credits === 1 ? 'credit' : 'credits'}`;
}
