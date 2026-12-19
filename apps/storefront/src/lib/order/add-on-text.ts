import { money, type Words } from '@/lib/i18n/words';

/** A count as an order writes it: 2, 1.5, never 2.000. */
const countText = (count: number): string => String(Number(count.toFixed(3)));

/**
 * One add-on of a line (the owner, 2026-12-19, ADDON-QUANTITY-DESIGN): a ticked add-on is on every piece, so past one piece
 * it says how many and what they come to ("+ গিফট র‍্যাপ × 2 · ৳100"); a free one says so. `withMoney` false: the count
 * alone, where the line's own total sits beside it (the product page's summary, the placed sheet).
 */
export function addOnText(
  addOn: { name: string; price: string },
  count: number,
  words: Words,
  withMoney = true,
): string {
  const head = words.t('e48AddOn', { a: addOn.name });
  if (count === 1) return `${head} ${addOnMoney(Number(addOn.price), words)}`;
  return withMoney
    ? `${head} ${addOnCountText(addOn.price, count, words)}`
    : `${head} × ${countText(count)}`;
}

/** An add-on's money: free when nothing, a minus for one that takes off. */
function addOnMoney(amount: number, words: Words): string {
  if (amount === 0) return words.t('ao_free');
  return amount < 0 ? `−${money(-amount)}` : money(amount);
}

/** A ticked add-on past one piece: how many and what they come to, "× 2 · ৳100" (`aq-pp-all`). */
export function addOnCountText(price: string, count: number, words: Words): string {
  return `× ${countText(count)} · ${addOnMoney(Number(price) * count, words)}`;
}
