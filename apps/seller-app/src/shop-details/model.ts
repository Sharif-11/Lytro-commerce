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

/** PATCH /shop-settings (updateShopSettingsSchema): null clears a field; an omitted one stays. */
export interface ShopSettingsChange {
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
