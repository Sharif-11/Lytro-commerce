import type { QuantityRule } from '@lytronix/validators';
import type {
  AttributeDataType,
  AttributeRole,
  DeliveryMode,
  ItemCondition,
  PaymentPolicy,
  SerialFormat,
  StockState,
  StockTracking,
  StockUnit,
  UnitKind,
  ProductKind,
  OfferState,
} from '@lytronix/validators';
import type { ComboIssue } from './attribute';
import type { ImageView } from './me';

/** PRD-11, STO-01: a product's photo in its editor, with the bytes it stores (every file of it). */
export interface ProductImage extends ImageView {
  bytes: number;
  /** PD-28: its pixels; null when not recorded. */
  width: number | null;
  height: number | null;
  /** ATR-19 (PD-2): the design it shows, or null for a plain photo. */
  designId: string | null;
}

/** ATR-19 (PD-2, PD-14): one live design: its name and number, its photos in order, the first its cover. */
export interface ProductDesign {
  id: string;
  name: string;
  number: number;
  photoIds: string[];
}

/** PRD-11, STO-01, STO-09: its one video, with its bytes and its length. */
export interface ProductVideo {
  id: string;
  urls: { video: string; poster: string };
  bytes: number;
  durationMs: number | null;
}

/** ATR-18: what an option shows beside its name, a colour or a small picture of the shop's; neither for its name alone. */
export interface OptionSwatch {
  swatchColor: string | null;
  swatchImage: ImageView | null;
}

/** An option as a product uses it: its value (a number in its unit kind's base unit for a number, UOM-02). */
export interface UsedOption extends OptionSwatch {
  id: string;
  value: string;
}

/** ATR-11: a variant-defining attribute with the options its live variants use. */
export interface VariantAttribute {
  attributeId: string;
  name: string;
  dataType: AttributeDataType;
  unitKind: UnitKind | null;
  options: UsedOption[];
}

/** ATL-02, ATR-08: an attribute that describes the product, with its value, or is asked when ordering. */
export interface ProductAttribute {
  attributeId: string;
  name: string;
  dataType: AttributeDataType;
  unitKind: UnitKind | null;
  role: AttributeRole.Informational | AttributeRole.CapturedAtOrder;
  optionIds: string[];
  /** The chosen values as written, in the order of `optionIds`. */
  optionValues: string[];
  textValue: string | null;
  numberValue: string | null;
  boolValue: boolean | null;
}

/** One variant, by the options that name it, with what it overrides of the product (ATR-05, ATR-13, INV-24). */
export interface ProductVariant {
  id: string;
  optionIds: string[];
  sku: string | null;
  barcode: string | null;
  /** Its own price, or null to sell at the product's. */
  price: string | null;
  effectivePrice: string;
  /** SB-21: its own regular price, and the one it shows (its own, else the product's); an offer sets both (OF-6). */
  regularPrice?: string | null;
  effectiveRegularPrice?: string | null;
  weightKg: string | null;
  deliveryCharge: string | null;
  deliveryMode: DeliveryMode | null;
  /** INV-24: how much of the shared stock one of it uses; null unless the product shares its stock. */
  packAmount: string | null;
  active: boolean;
  stockState: StockState;
}

/** PRD-17: the chart a product shows, its own or the nearest category's, a table or a picture. */
export interface SizeChartView {
  source: 'product' | 'category';
  categoryId: string | null;
  rows: string[][] | null;
  image: ImageView | null;
}

/**
 * Mirrors `ProductDetail` in apps/server/src/modules/catalogue/types/catalogue.ts, the fields the editor reads through
 * Slice 11.7c (TENANT-DASHBOARD-DESIGN §7.4).
 */
export interface ComboPartView {
  position: number;
  quantity: string;
  variants: {
    variantId: string;
    productId: string;
    productName: string;
    label: string;
    available: boolean;
    stockUnit: StockUnit;
  }[];
}

/** POST /products/combo-quote (Slice 4.8c): what a combo's parts come to as the editor has them, saved or not. */
export interface ComboQuote {
  partsValue: string;
  saving: string | null;
  canMake: number | null;
  limitedBy: { position: number; productName: string; available: string } | null;
  issues: ComboIssue[];
  weightKg: string | null;
  parts: { position: number; price: string; image: ImageView | null }[];
}

export interface ProductDetail {
  id: string;
  /** CMB-01: an ordinary product or a combo, and a combo's parts in order. */
  kind: ProductKind;
  parts: ComboPartView[];
  /** TAX-01: what's inside its price; null for no tax. */
  taxClass: { id: string; name: string; rate: string } | null;
  /** MNU-01: what's chosen when ordering it. */
  modifierGroups: {
    id: string;
    name: string;
    minSelect: number;
    maxSelect: number;
    options: {
      id: string;
      name: string;
      priceChange: string;
      isDefault: boolean;
      /** The product form v2's add-on picture (PF-08; the owner approved its column 2026-12-15); absent from an older server. */
      image?: ImageView | null;
    }[];
  }[];
  name: string;
  slug: string;
  /** LND-04: earlier slugs that still lead here. */
  oldSlugs: string[];
  description: string | null;
  basePrice: string;
  stockUnit: StockUnit;
  stockTracking: StockTracking;
  batchTracked: boolean;
  serialTracked: boolean;
  /** INV-23: what its serials look like. */
  serialFormat: SerialFormat;
  /** INV-24: whether its variants draw on one shared stock. */
  sharedStock: boolean;
  lowStockThreshold: string;
  deliveryCharge: string | null;
  weightKg: string | null;
  deliveryMode: DeliveryMode;
  /** PRD-08: its own policy, or null to follow the shop's default. */
  paymentPolicy: PaymentPolicy | null;
  advanceAmount: string | null;
  effectivePaymentPolicy: PaymentPolicy;
  effectiveAdvanceAmount: string | null;
  /** QUANTITY-DISCOUNT-DESIGN QD-1: its one rule, or null. */
  quantityRule?: QuantityRule | null;
  /** FED-02: new, refurbished or used. */
  condition: ItemCondition;
  sizeChart: SizeChartView | null;
  /** DLV-07: the zones it may be delivered to; none for wherever the shop delivers. */
  deliveryZoneIds: string[];
  active: boolean;
  archived: boolean;
  categoryIds: string[];
  primaryCategoryId: string | null;
  minPrice: string | null;
  maxPrice: string | null;
  stockState: StockState;
  variantAttributes: VariantAttribute[];
  attributes: ProductAttribute[];
  variants: ProductVariant[];
  images: ProductImage[];
  /** ATR-19: its live designs in number order; empty for a product without. */
  designs: ProductDesign[];
  /** PD-14: the number its next new design takes. */
  nextDesignNumber: number;
  /** ATR-15 (PD-11): whether any order names it, so what splits its variants is fixed. */
  hasOrders: boolean;
  video: ProductVideo | null;
  /**
   * OFFERS-PLAN OF-17: the offers not ended that hold it, and the sizes a running one has priced (locked); absent from
   * an older server's answer (none).
   */
  offers?: ProductOffer[];
  createdAt: string;
  updatedAt: string;
}

/** OF-16, OF-17: an offer not ended holding the product, whole (`designIds` null) or by some of its designs. */
export interface ProductOffer {
  offerId: string;
  name: string;
  state: OfferState;
  designIds: string[] | null;
  lockedVariantIds: string[];
}
