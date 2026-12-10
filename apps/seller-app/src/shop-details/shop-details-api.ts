import type { ApiClient } from '@lytronix/api-client';
import type { ShopSettings, ShopSettingsChange, ShopTypePreset } from './model';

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

  /** TEN-19, TEN-30: the name (the link never changes) and the contacts. */
  save(change: ShopSettingsChange): Promise<ShopSettings> {
    return this.api.patch<ShopSettings>('/shop-settings', change);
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
