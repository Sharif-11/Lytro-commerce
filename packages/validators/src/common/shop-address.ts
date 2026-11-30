import { SLUG_MAX_LENGTH, SLUG_PATTERN } from './limits';

// AUTH-11 as amended by the onboarding ease (ONBOARDING-FLOW-DESIGN §7.2, the owner 2026-11-30): the shop's link is
// made from its name and never stops the seller. The dashboard shows it before the shop is made and the server makes it
// the same way, so both read this one rule.

/** The word a name too short for a link is finished with ("ab" makes "ab-shop"), and a nameless link starts with. */
export const SHOP_ADDRESS_WORD = 'shop';

/**
 * A link from a wish -- the name's English letters, or a claimed address: kept when it is already a link; one or two
 * letters or digits get "-shop" after them; nothing usable becomes "shop-" and the four digits given.
 */
export function usableShopAddress(wish: string, fourDigits: string): string {
  const kept = wish
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, SLUG_MAX_LENGTH)
    .replace(/-+$/, '');
  if (SLUG_PATTERN.test(kept)) return kept;
  const finished = `${kept}-${SHOP_ADDRESS_WORD}`;
  if (kept !== '' && SLUG_PATTERN.test(finished)) return finished;
  return `${SHOP_ADDRESS_WORD}-${fourDigits}`;
}
