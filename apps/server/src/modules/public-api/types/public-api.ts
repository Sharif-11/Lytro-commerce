import type {
  ApiShopRow,
  ApiUsageCounts,
  ApiUsageDayRow,
  ApiUsageRow,
  NewApiKey,
  SelectApiKey,
} from '@lytronix/db';
import type { ApiKeyPurpose, ApiKeyType, PlanLimits } from '@lytronix/validators';
import type { ImageView } from '../../../common/media-links';
import type { LiveBrand } from '../../brand/types/brand';
import type {
  PublicStorefrontDesign,
  StorefrontSale,
} from '../../storefront-design/types/storefront-design';
import type { Bilingual } from '../../delivery/types/delivery';

// The stored rows, as aliases of the shared types (ENGINEERING-STANDARDS §4), never copies.
export type ApiKeyRecord = SelectApiKey;
export type { ApiShopRow, ApiUsageCounts, ApiUsageRow, NewApiKey };
/** A shop's requests on one Asia/Dhaka day of a cycle (YYYY-MM-DD). */
export type ApiUsageDay = ApiUsageDayRow;

/** API-01: a key as the shop sees it: never its value, which was shown once. */
export interface ApiKeyView {
  id: string;
  name: string;
  type: ApiKeyType;
  /** The key's first characters, to recognise it by. */
  prefix: string;
  websites: string[];
  expiresAt: Date | null;
  createdAt: Date;
  lastUsedAt: Date | null;
  revokedAt: Date | null;
  /** Slice 12: a key Lytro keeps for the shop's storefront, shown but never changed or revoked; null for the shop's. */
  purpose: ApiKeyPurpose | null;
}

/** API-01: a key just made, with its value -- the one time it is shown. */
export interface CreatedApiKeyView extends ApiKeyView {
  key: string;
}

/** A key the public API accepted, with the shop it acts for. */
export interface AuthenticatedKey {
  id: string;
  tenantId: string;
  /** API-21: what a write made with it is audited by. */
  name: string;
  /** The key Lytro keeps for the shop's storefront, or null for one the shop made. */
  purpose: ApiKeyPurpose | null;
  websites: string[];
  expiresAt: Date | null;
  revokedAt: Date | null;
}

/** The shop a key acts for, as the public API needs it: whether it is open, its limits and its billing cycle. */
export interface ApiShop {
  row: ApiShopRow;
  /** PLN-11, PLN-13: the snapshot with the shop's overrides over it and its limit add-ons on top. */
  limits: PlanLimits | null;
}

/** GET /v1/shop: the shop a key belongs to, as anyone holding the key may see it. */
export interface PublicShopView {
  name: string;
  /** PYG-25 (PF-13, PF-35): a pay-as-you-go shop's storefront, paused until it activates. */
  paused: boolean;
  /** OPERATOR-CREATED-SHOPS-PLAN CS-10, CS-9, CS-11: a shop Lytro created, before its seller first signs in. */
  ordersPaused: boolean;
  hiddenFromSearch: boolean;
  countsOpens: boolean;
  slug: string;
  /** LND-15: the Meta Pixel its pages load; null when none is connected. */
  metaPixelId: string | null;
  /** BRN-07: the shop's own identity as tokens; null for Lytro's default. */
  brand: LiveBrand | null;
  /** TEN-16: its logo, or null for its monogram. */
  logo: ImageView | null;
  /** SB-5: its square icon, for the browser tab and the installed app; null to make it from the logo. */
  icon: ImageView | null;
  /** SB-11 to SB-16: its storefront design -- the live one, the starting one, or through a preview link the draft. */
  design: PublicStorefrontDesign;
  /** SB-9: what is on sale now, for the announcement that writes itself. */
  sale: StorefrontSale;
  /** SB-32: how many active products it has. */
  productCount: number;
  /** TEN-30, SFT-21: the contact details it set; each null when unset, and then not shown. */
  contact: {
    phone: string | null;
    email: string | null;
    address: string | null;
    /** SFT-21 (UI/UX batch 2): a WhatsApp number (01XXXXXXXXX), a Messenger username, a Facebook page's link. */
    whatsapp: string | null;
    messenger: string | null;
    facebookPage: string | null;
  };
  /** DLV-01, DLV-06: its delivery zones -- the charges before an area is chosen, and the names a limit shows. */
  deliveryZones: {
    id: string;
    name: Bilingual;
    charge: string;
    noDelivery: boolean;
    /** STOREFRONT-BUILDER-PLAN BL-10: the home zone, everywhere else, or one of the shop's own. */
    kind: 'home' | 'fallback' | 'other';
  }[];
  /** BL-10: what each kilo past the first adds to a zone's charge ("0.00" for nothing). */
  extraDeliveryChargePerKg: string;
}

/** LND-15 to LND-17: the shop's ad tracking as the dashboard sees it: never the Conversions API token. */
export interface AdTrackingView {
  metaPixelId: string | null;
  conversionsApiConnected: boolean;
  updatedAt: Date | null;
}

/** FED-01, FED-06: the shop's Meta catalog feed link, and when it was last replaced. */
export interface CatalogFeedView {
  url: string;
  regeneratedAt: Date;
}
