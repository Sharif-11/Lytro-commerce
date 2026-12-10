import type { ApiClient } from '@lytronix/api-client';
import type { BrandDesign } from '@lytronix/validators/common';
import type { StorefrontCardMode, StorefrontDesign } from '@lytronix/validators/storefront';
import type {
  BrandEditor,
  DomainView,
  PreviewLink,
  StorefrontCards,
  StorefrontEditor,
  StorefrontSettings,
} from './model';

/** PUT /brand's body (BRN-02, BRN-03): the identity whole; `useBrand: true` is the web's Apply. */
export interface SaveBrandBody extends BrandDesign {
  darkLogoId: string | null;
  iconId: string | null;
  useBrand?: boolean;
}

/** PUT /storefront/design/cards/order (DC-6, DC-8): the shown cards, first to last, and every product's way. */
export interface CardOrderBody {
  cards: { productId: string; designId: string | null }[];
  modes: { productId: string; mode: StorefrontCardMode }[];
}

/**
 * The dashboard API calls the storefront's screens make (E2: F-22…F-27, F-30, G-37), through the app's session. Each is
 * the one the dashboard makes for the same screen (apps/dashboard/src/api/shop-settings.ts, storefront-design.ts,
 * domain.ts, brand.ts); no route is new.
 */
export class StorefrontApi {
  constructor(private readonly api: ApiClient) {}

  /** GET /shop-settings: the storefront's switch (SFT-16). */
  settings(): Promise<StorefrontSettings> {
    return this.api.get<StorefrontSettings>('/shop-settings');
  }

  /** PATCH /shop-settings (SFT-16): the storefront turned on or off. */
  turn(storefrontEnabled: boolean): Promise<StorefrontSettings> {
    return this.api.patch<StorefrontSettings>('/shop-settings', { storefrontEnabled });
  }

  /** GET /me/open-marker (VISIT-COUNTER-PLAN §4): the seller's own visit, not counted. */
  openMarker(): Promise<string> {
    return this.api.get<{ marker: string }>('/me/open-marker').then((answer) => answer.marker);
  }

  /** GET /storefront/design (SB-12): the draft, else the live design, else the starting one. */
  editor(): Promise<StorefrontEditor> {
    return this.api.get<StorefrontEditor>('/storefront/design');
  }

  /** PUT /storefront/design (SB-12): the draft saved whole. */
  saveDraft(design: StorefrontDesign): Promise<StorefrontEditor> {
    return this.api.put<StorefrontEditor>('/storefront/design', { design });
  }

  /** DELETE /storefront/design/draft (SB-12): the draft dropped, back to the live design. */
  discardDraft(): Promise<StorefrontEditor> {
    return this.api.delete<StorefrontEditor>('/storefront/design/draft');
  }

  /** POST /storefront/design/publish (SB-12, SB-13): the draft made live; shoppers see it within a minute. */
  publish(): Promise<StorefrontEditor> {
    return this.api.post<StorefrontEditor>('/storefront/design/publish', {});
  }

  /** POST /storefront/design/back (SB-25): the design before the live one, live again. */
  back(): Promise<StorefrontEditor> {
    return this.api.post<StorefrontEditor>('/storefront/design/back', {});
  }

  /** POST /storefront/design/preview (SB-12): a short-lived signed link to the draft. */
  previewLink(): Promise<PreviewLink> {
    return this.api.post<PreviewLink>('/storefront/design/preview', {});
  }

  /** GET /storefront/design/cards (DC-2, DC-6): the switch, and every card in the shop's default order. */
  cards(): Promise<StorefrontCards> {
    return this.api.get<StorefrontCards>('/storefront/design/cards');
  }

  /** PUT /storefront/design/cards/order (DC-6, DC-8): the order and each product's way, live at once. */
  saveCardOrder(body: CardOrderBody): Promise<StorefrontCards> {
    return this.api.put<StorefrontCards>('/storefront/design/cards/order', body);
  }

  /** PUT /storefront/design/cards/designs (DC-2): each design its own card, or one card per product. */
  designCards(on: boolean): Promise<StorefrontCards> {
    return this.api.put<StorefrontCards>('/storefront/design/cards/designs', { on });
  }

  /** GET /domain (TEN-09…TEN-14). */
  domain(): Promise<DomainView> {
    return this.api.get<DomainView>('/domain');
  }

  /** POST /domain (TEN-09): the domain the seller bought; the server checks it once straight away. */
  addDomain(hostname: string): Promise<DomainView> {
    return this.api.post<DomainView>('/domain', { hostname });
  }

  /** POST /domain/check (TEN-11): a waiting domain's records looked for at once. */
  checkDomain(): Promise<DomainView> {
    return this.api.post<DomainView>('/domain/check', {});
  }

  /** DELETE /domain (TEN-14): the shop stops answering on its domain at once. */
  removeDomain(): Promise<DomainView> {
    return this.api.delete<DomainView>('/domain');
  }

  /** GET /brand (BRN-02, BRN-03, BRN-05). */
  brand(): Promise<BrandEditor> {
    return this.api.get<BrandEditor>('/brand');
  }

  /** PUT /brand (BRN-02, BRN-03): the identity saved whole. */
  saveBrand(body: SaveBrandBody): Promise<BrandEditor> {
    return this.api.put<BrandEditor>('/brand', body);
  }

  /** GET /addons/mine (BRN-05): the shop's add-ons, for the brand add-on and when it ends. */
  myAddons(): Promise<{ addons: { key: string; expiresAt: string }[] }> {
    return this.api.get<{ addons: { key: string; expiresAt: string }[] }>('/addons/mine');
  }

  /** PUT /brand/switch (BRN-02): "Use my brand" turned off or on, keeping the identity. */
  switchBrand(useBrand: boolean): Promise<BrandEditor> {
    return this.api.put<BrandEditor>('/brand/switch', { useBrand });
  }
}
