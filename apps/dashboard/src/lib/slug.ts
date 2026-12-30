import { SLUG_MAX_LENGTH, SLUG_PATTERN, shopLinkFromName } from '@lytronix/validators';

// AUTH-11 on the client: the address suggested from the shop name, and what typing turns into. Whether an address is
// free -- taken, reserved, or open -- is the server's alone (GET /shops/address-check, TEN-26), asked as the owner
// types; this only keeps the field to the address's own letters and spares the server a malformed question.
export class ShopSlug {
  /** The address suggested from a shop name: its Bangla written in English letters (the owner, 2026-11-28), then
      Latin letters and digits, lowercased, other runs as one hyphen, cut at a word boundary (AUTH-11). The rule is
      @lytronix/validators' own, so a link change and the seller app make links the same way (SHOP-LINK-CHANGE-DESIGN). */
  suggest(shopName: string): string {
    return shopLinkFromName(shopName);
  }

  /** What a typed value becomes while typing: lowercase, nothing but a–z, 0–9 and hyphens. */
  normaliseTyping(value: string): string {
    return value
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/-{2,}/g, '-')
      .slice(0, SLUG_MAX_LENGTH);
  }

  /** Whether the address has the server's own shape (AUTH-11), so it is worth asking whether it is free. */
  isWellFormed(slug: string): boolean {
    return SLUG_PATTERN.test(slug);
  }
}

export const shopSlug = new ShopSlug();
