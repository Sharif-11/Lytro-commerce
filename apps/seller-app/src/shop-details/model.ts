/**
 * SHOP-LINK-CHANGE-DESIGN: GET /shop/link's card (the link now, whether the viewer is the owner, the next change's first
 * day, the old links still working and the console's two settings) and GET /shop/link/check's answer to a typed name,
 * defined once in @lytronix/validators/common for the web, the app, the console and the server.
 */
export type { ShopLinkCheck, ShopLinkOld, ShopLinkView } from '@lytronix/validators/common';

/** GET /shop-settings (shopSettingsSchema, TEN-30): the shop's name and contacts, the parts F-07 reads and sends. */
export interface ShopSettings {
  shopName: string;
  contactPhone: string | null;
  contactEmail: string | null;
  businessAddress: string | null;
  /** WhatsApp as 01XXXXXXXXX, Messenger as the username, the page as https://www.facebook.com/<page>; null unset. */
  whatsapp: string | null;
  messenger: string | null;
  facebookPage: string | null;
  /** Small-fixes batch 4: the owner's phone offered for WhatsApp while there is none, digits together. */
  whatsappOffer: string | null;
}

/**
 * PATCH /shop-settings (updateShopSettingsSchema): null clears a field; an omitted one stays. `address` (SLC-19, the
 * owner only): a new shop name takes its link along -- what was typed, a name the seller's way, the link made from it on
 * the server by the same rule; left out, the link stays ("পুরনো লিংকই রাখুন", inside the wait, staff).
 */
export interface ShopSettingsChange {
  address?: string;
  shopName?: string;
  contactPhone?: string | null;
  contactEmail?: string | null;
  businessAddress?: string | null;
  whatsapp?: string | null;
  messenger?: string | null;
  facebookPage?: string | null;
}

/** GET /presets: what a shop may mainly sell (PST-01). */
export interface ShopTypePreset {
  key: string;
  labelBn: string;
  labelEn: string;
}
