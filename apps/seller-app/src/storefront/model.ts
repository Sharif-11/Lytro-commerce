import type { BrandContrast, BrandDesign } from '@lytronix/validators/common';
import type { StockState } from '@lytronix/validators/enums';
import type {
  StorefrontCardMode,
  StorefrontDesign,
  StorefrontThemeKey,
} from '@lytronix/validators/storefront';

// E2 (SELLER-APP-DESIGN §7d, §7f: F-22…F-27, F-30, G-37): what the storefront's screens read, as the server answers the
// dashboard (apps/dashboard/src/types/storefront-design.ts, domain.ts, brand.ts). Structural copies of server-only
// answers, as the dashboard's own are.

/** A picture the server keeps, with its two sizes. */
export interface ImageView {
  id: string;
  urls: { main: string; thumbnail: string };
}

/** A category or product the design names, as it is now; `shown` is whether shoppers can reach it. */
export interface DesignTarget {
  id: string;
  slug: string;
  name: string;
  shown: boolean;
}

/** GET /storefront/design (SB-12): the design to edit, what shoppers see now, and what it names. */
export interface StorefrontEditor {
  /** The draft, else the live design, else the shop type's starting design (SB-11). */
  design: StorefrontDesign;
  /** What shoppers see now, so Publish can say what changes. */
  live: StorefrontDesign;
  startingTheme: StorefrontThemeKey;
  hasDraft: boolean;
  isPublished: boolean;
  canGoBack: boolean;
  draftSavedAt: string | null;
  publishedAt: string | null;
  /** The design's photos that are still ready, by media ID. */
  images: Record<string, ImageView>;
  categories: DesignTarget[];
  products: DesignTarget[];
  /** The sections naming a photo, category or product that is gone or hidden. */
  broken: string[];
}

/** POST /storefront/design/preview (SB-12): a short-lived link to the draft. */
export interface PreviewLink {
  token: string;
  expiresAt: string;
}

/** DC-6, DC-8: one card of the shop as the product order shows it (GET /storefront/design/cards). */
export interface StorefrontCard {
  productId: string;
  /** The design it shows; null for a product's own card. */
  designId: string | null;
  name: string;
  designName: string | null;
  designNumber: number | null;
  price: string | null;
  stockState: StockState;
  /** False for a hidden product: not in the shop, but kept in its place. */
  active: boolean;
  image: ImageView | null;
  placed: boolean;
  /** Whether it shows in the shop under its product's way. */
  shown: boolean;
  /** Its product's way, for a product with designs to spread; null otherwise. */
  mode: StorefrontCardMode | null;
}

/** DC-2, DC-6: the switch, and every card that could show, in the shop's default order. */
export interface StorefrontCards {
  designCards: boolean;
  cards: StorefrontCard[];
}

/** One record the seller adds where they bought the domain (TEN-09). */
export interface DomainRecord {
  type: 'A' | 'TXT';
  name: string;
  value: string;
}

/** Waiting for its records, active (the main address), not verified in 3 days, or off with a plan without it. */
export type DomainState = 'pending' | 'active' | 'failed' | 'off';

export interface ShopDomain {
  hostname: string;
  twin: string;
  state: DomainState;
  /** Back to waiting because its record went missing on two checks running. */
  lost: boolean;
  /** The twin's record points here, so the twin leads to the domain too. */
  twinActive: boolean;
  records: DomainRecord[];
  twinRecords: DomainRecord[];
  addedAt: string;
  checkedAt: string | null;
  verifiedAt: string | null;
}

/** GET /domain (TEN-09…TEN-14). */
export interface DomainView {
  /** The shop's plan (or an add-on) includes its own domain (TEN-10, PYG-07). */
  allowed: boolean;
  domain: ShopDomain | null;
}

/** BRN-02: the saved identity (Lytro's default before the first save), with its two images. */
export interface BrandIdentity extends BrandDesign {
  darkLogo: ImageView | null;
  icon: ImageView | null;
}

/** GET /brand (BRN-02, BRN-03, BRN-05): the identity, its switch, whether it may show, and its contrast check. */
export interface BrandEditor {
  /** The owner's switch, kept through a lapse. */
  useBrand: boolean;
  /** The add-on or the plan lets the identity show. */
  allowed: boolean;
  /** What everyone sees now: switched on and allowed. */
  live: boolean;
  identity: BrandIdentity;
  contrast: BrandContrast;
  savedAt: string | null;
}

/** GET /shop-settings: the part the storefront's page reads (SFT-16). */
export interface StorefrontSettings {
  shopName: string;
  storefrontEnabled: boolean;
}
