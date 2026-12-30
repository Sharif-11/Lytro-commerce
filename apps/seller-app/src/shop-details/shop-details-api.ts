import type { ApiClient } from '@lytronix/api-client';
import type {
  ShopLinkCheck,
  ShopLinkView,
  ShopSettings,
  ShopSettingsChange,
  ShopTypePreset,
} from './model';

/**
 * E1 (F-07): the shop's details, each call the one the dashboard's Shop details makes (apps/dashboard/src/api/
 * shop-settings.ts, shop-setup.ts): the settings and their save, the logo (an uploaded image made the logo), and what
 * the shop mainly sells.
 */
export class ShopDetailsApi {
  constructor(private readonly api: ApiClient) {}

  settings(): Promise<ShopSettings> {
    return this.api.get<ShopSettings>('/shop-settings');
  }

  /** TEN-30: the name and the contacts; with `address`, the new name's link too (SLC-19, the owner only). */
  save(change: ShopSettingsChange): Promise<ShopSettings> {
    return this.api.patch<ShopSettings>('/shop-settings', change);
  }

  /** SLC-2, SLC-10: the shop link's card (staff read it too). */
  link(): Promise<ShopLinkView> {
    return this.api.get<ShopLinkView>('/shop/link');
  }

  /** SLC-7: what a typed link name is for this shop, with ONE free suggestion when it is taken (the owner only). */
  checkLink(address: string): Promise<ShopLinkCheck> {
    return this.api.get<ShopLinkCheck>(`/shop/link/check?address=${encodeURIComponent(address)}`);
  }

  /** SLC-9, SLC-11: the link changed to the one made from what was typed, or an old one taken back (the owner only). */
  changeLink(address: string): Promise<ShopLinkView> {
    return this.api.put<ShopLinkView>('/shop/link', { address });
  }

  /** TEN-16: an uploaded image (MediaPurpose.ShopLogo) made the shop's logo. */
  setLogo(mediaId: string): Promise<ShopSettings> {
    return this.api.put<ShopSettings>('/shop-settings/logo', { mediaId });
  }

  presets(): Promise<ShopTypePreset[]> {
    return this.api.get<ShopTypePreset[]>('/presets');
  }

  /** PST-02: the shop's own business type. */
  businessType(): Promise<string | null> {
    return this.api
      .get<{ businessType: string | null }>('/product-defaults')
      .then((answer) => answer.businessType);
  }

  /** PST-01: new products take its defaults; existing ones don't change. */
  setBusinessType(businessType: string): Promise<unknown> {
    return this.api.put('/business-type', { businessType });
  }
}
