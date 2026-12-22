import type {
  LineAttributeSnapshot,
  ProductExportRow,
  ProductStateCounts,
  ProductVariantExportRow,
  SelectAttribute,
  SelectAttributeOption,
  SelectBusinessTypePreset,
  SelectCategory,
  SelectOptionSet,
  SelectProduct,
  SelectProductAttribute,
  SelectProductAttributeValue,
  SelectProductVariant,
  SelectSizeChart,
  SelectVariantAttributeValue,
} from '@lytronix/db';
import type {
  AttributeDataType,
  AttributeRole,
  DeliveryMode,
  ItemCondition,
  PaymentPolicy,
  PlanLimits,
  ProductFormField,
  SerialFormat,
  StockState,
  ProductKind,
  StockTracking,
  StockUnit,
  TenantState,
  OfferState,
  QuantityRule,
} from '@lytronix/validators';
import type { ImageView, VideoView } from '../../../common/media-links';

// The stored rows, as aliases of the shared types (ENGINEERING-STANDARDS §4), never copies.
export type CategoryRecord = SelectCategory;
export type AttributeRecord = SelectAttribute;
export type OptionRecord = SelectAttributeOption;
export type ProductRecord = SelectProduct;
export type ProductAttributeRecord = SelectProductAttribute;
export type ProductAttributeValueRecord = SelectProductAttributeValue;
export type VariantRecord = SelectProductVariant;
export type VariantValueRecord = SelectVariantAttributeValue;
export type PresetRecord = SelectBusinessTypePreset;
export type SizeChartRecord = SelectSizeChart;
export type OptionSetRecord = SelectOptionSet;

/** The shop a catalogue call acts for: its plan limits (with overrides merged), its state and its business type. */
export interface CatalogueShop {
  id: string;
  state: TenantState;
  planLimits: PlanLimits | null;
  businessType: string | null;
  /** PREPAID-PLAN PP-15: its plan charges the product fee from credits (Basic); a shop read without it charges none. */
  usageFees?: boolean;
  /**
   * OVER-QUOTA-ORDERS-DESIGN OQ-P6: whether the person acting may spend the shop's credits (the owner, or staff with the
   * balance) -- past a limit, someone who may not is asked to tell the owner. Left out, they may.
   */
  canPay?: boolean;
}

/** Who made a change, for the activity log (AUD-02): the staff member, or null for the owner, and from where. */
export interface CatalogueActor {
  userId: string | null;
  ip: string | null;
}

/** PST-04, ATL-01: the operator curating the platform's library, and from where (AUD-03). */
export interface OperatorActor {
  operatorId: string;
  ip: string | null;
}

/** 'platform' rows come from the shared library (ATL-01); 'shop' rows are the shop's own. */
export type CatalogueScope = 'platform' | 'shop';

export interface OptionView {
  id: string;
  value: string;
  /** ATR-18: #RRGGBB, or null for an option shown by its name alone. */
  swatchColor: string | null;
  /** ATR-18, MED-03: a shop's own option may show an image instead; null for none. */
  swatchImage: ImageView | null;
  scope: CatalogueScope;
  retired: boolean;
}

export interface AttributeView {
  id: string;
  name: string;
  dataType: AttributeDataType;
  unitKind: string | null;
  scope: CatalogueScope;
  retired: boolean;
  options: OptionView[];
}

export interface CategoryView {
  id: string;
  parentId: string | null;
  name: string;
  slug: string;
  depth: number;
  sortOrder: number;
  visible: boolean;
  /** Products not archived that are filed under it. */
  productCount: number;
  /** ATR-02: attributes suggested for products filed under it, in order. */
  suggestedAttributeIds: string[];
  /** PST-06: the shop type its products behave like; null follows its parent, then the shop. */
  behavesLike: string | null;
  /** MED-03: its banner, or null. */
  image: ImageView | null;
  /** PRD-17: its own size chart as a table, or null. */
  sizeChart: string[][] | null;
  /** PRD-17, MED-03: its own size chart as an image, or null. */
  sizeChartImage: ImageView | null;
}

/** PST-02, PST-05: what one shop type gives a new product. */
export interface PresetDefaults {
  stockUnit: StockUnit;
  stockTracking: StockTracking;
  batchTracked: boolean;
  serialTracked: boolean;
  /** INV-23: what a new product's serials look like. */
  serialFormat: SerialFormat;
  lowStockThreshold: string;
  suggestedAttributeIds: string[];
  suggestedCategories: string[];
  /** PST-05: the optional fields the product form shows up front; the rest sit under "More settings". */
  upFrontFields: ProductFormField[];
}

/** PST-02, PST-06: what a new product starts with in this shop, filed under this category or none. */
export interface ProductDefaults extends PresetDefaults {
  /** The shop's own type. */
  businessType: string | null;
  /** The type these defaults come from: a category's "behaves like", else the shop's, else "other". */
  presetKey: string | null;
  /** PST-06: the category whose "behaves like" chose the type, or null when the shop's own type applies. */
  fromCategoryId: string | null;
}

/**
 * The product form's defaults (GET /product-defaults): the type's, with the shop's default payment policy, which a
 * product with no policy of its own follows (PRD-08). Read with `products:read`, where `/shop-settings` needs
 * `settings:manage`.
 */
export interface ProductFormDefaults extends ProductDefaults {
  shopPaymentPolicy: ShopPaymentPolicy;
  /** ATR-19 (PD-13): the attribute a product's designs belong to, so the form can split its variants by them. */
  designAttributeId: string;
}

export interface PresetView {
  key: string;
  labelBn: string;
  labelEn: string;
  /** PST-04: the type's own batch switch, whatever its tracking default (`defaults` leaves it out when untracked). */
  keepsBatches: boolean;
  /** PST-04: the type's own serial-number switch, likewise. */
  keepsSerials: boolean;
  defaults: PresetDefaults;
}

/** ATR-16: a set of values inserted in one tap. */
export interface OptionSetView {
  id: string;
  name: string;
  options: string[];
  scope: CatalogueScope;
  /** A platform set offered first to shops of this type, or null. */
  presetKey: string | null;
}

/** PRD-08: the policy every product with none of its own follows. */
export interface ShopPaymentPolicy {
  defaultPaymentPolicy: PaymentPolicy;
  defaultAdvanceAmount: string | null;
}

/** PRD-17: the chart a product shows, its own or the nearest category's. */
export interface SizeChartView {
  source: 'product' | 'category';
  /** The category it comes from, when it is not the product's own. */
  categoryId: string | null;
  /** A table of short text, or null when the chart is an image (MED-03). */
  rows: string[][] | null;
  image: ImageView | null;
}

export interface VariantAttributeView {
  attributeId: string;
  name: string;
  dataType: AttributeDataType;
  unitKind: string | null;
  /** The options its live variants use, in the attribute's own order, with their swatches (ATR-18). */
  options: {
    id: string;
    value: string;
    swatchColor: string | null;
    swatchImage: ImageView | null;
  }[];
}

export interface ProductAttributeView {
  attributeId: string;
  name: string;
  dataType: AttributeDataType;
  unitKind: string | null;
  role: Exclude<AttributeRole, 'variant_defining'>;
  optionIds: string[];
  /** The chosen values as written, in the order of `optionIds`. */
  optionValues: string[];
  textValue: string | null;
  numberValue: string | null;
  boolValue: boolean | null;
}

export interface VariantView {
  id: string;
  optionIds: string[];
  sku: string | null;
  barcode: string | null;
  price: string | null;
  /** ATR-05: the price it sells at, its own or the product's. */
  effectivePrice: string;
  /** SB-21: its own regular price ("আগের দাম"); null takes the product's. */
  regularPrice: string | null;
  /** SB-21: the regular price it stands beside, its own or the product's; null for none. */
  effectiveRegularPrice: string | null;
  weightKg: string | null;
  deliveryCharge: string | null;
  deliveryMode: DeliveryMode | null;
  /** PRD-16, ATR-13: Default whenever no weight applies, whatever is stored. */
  effectiveDeliveryMode: DeliveryMode;
  /** INV-24: how much of the product's shared stock one unit of it uses; null unless the product shares its stock. */
  packAmount: string | null;
  active: boolean;
  /** CCH-08: in, low or out, as its own stock (or the shared stock) stands. */
  stockState: StockState;
}

export interface ProductDetail {
  id: string;
  name: string;
  slug: string;
  /** LND-04: earlier slugs that still lead here. */
  oldSlugs: string[];
  description: string | null;
  basePrice: string;
  /** SB-21: the regular price it is on sale from; null for none. */
  regularPrice: string | null;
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
  effectiveDeliveryMode: DeliveryMode;
  /** PRD-08: its own policy, or null to follow the shop's default. */
  paymentPolicy: PaymentPolicy | null;
  advanceAmount: string | null;
  /** PRD-08: the policy that applies: its own, else the shop's default, with that policy's advance. */
  effectivePaymentPolicy: PaymentPolicy;
  effectiveAdvanceAmount: string | null;
  /** QUANTITY-DISCOUNT-DESIGN QD-1, §7.4: its one rule, or null. */
  quantityRule: QuantityRule | null;
  active: boolean;
  archived: boolean;
  /** FED-02: new, refurbished or used, for Meta's catalog. */
  condition: ItemCondition;
  categoryIds: string[];
  primaryCategoryId: string | null;
  minPrice: string | null;
  maxPrice: string | null;
  /** SB-10, SB-21: the regular price beside the lowest price (null when that is not on sale), and the best saving. */
  minRegularPrice: string | null;
  bestDiscount: number;
  stockState: StockState;
  variantAttributes: VariantAttributeView[];
  attributes: ProductAttributeView[];
  variants: VariantView[];
  /** PRD-17: its own chart, else its primary category's or the nearest one above it; null for none. */
  sizeChart: SizeChartView | null;
  /** PRD-11: its photos, in the order shown (up to 50). */
  images: ProductImageView[];
  /** ATR-19 (PD-2, PD-14): its live designs in number order, each with its photos; empty for a product without. */
  designs: DesignView[];
  /** PD-14: the number its next new design takes (numbers are never reused, retired ones included). */
  nextDesignNumber: number;
  /** ATR-15 (PD-11): whether any order names it; once one does, what splits its variants is fixed. */
  hasOrders: boolean;
  /** PRD-11: its one video, or null. */
  video: ProductVideoView | null;
  /** DLV-07: the zones it may be delivered to; empty means wherever the shop delivers. */
  deliveryZoneIds: string[];
  /** CMB-01: an ordinary product or a combo pack, chosen when it was made. */
  kind: ProductKind;
  /** CMB-01: a combo's parts in order; empty for an ordinary product. */
  parts: ComboPartView[];
  /** TAX-01 (Slice 4.6a): its tax class -- prices include the tax -- or null for untaxed. */
  taxClass: { id: string; name: string; rate: string } | null;
  /** MNU-01 (Slice 4.6b): its modifier groups in order; empty for none, and always for a combo. */
  modifierGroups: ModifierGroupView[];
  /** OFFERS-PLAN OF-17: the offers not ended that hold it, and the sizes a running one has priced. */
  offers: ProductOfferView[];
  createdAt: Date;
  updatedAt: Date;
}

/**
 * OFFERS-PLAN OF-16, OF-17: an offer not ended that holds a product, whole (`designIds` null) or by some of its designs;
 * the sizes a running one has priced keep their prices until it ends or lets them go.
 */
export interface ProductOfferView {
  offerId: string;
  name: string;
  state: OfferState;
  designIds: string[] | null;
  lockedVariantIds: string[];
}

/** MNU-01: one modifier group of a product, and its options, each with its price change and whether it is a default. */
export interface ModifierGroupView {
  id: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  /** PF-08: an option's picture (an add-on's), or none. */
  options: {
    id: string;
    name: string;
    priceChange: string;
    isDefault: boolean;
    image: ImageView | null;
  }[];
}

/** CMB-01: one part of a combo -- its quantity in one combo and the variants it may be (one: a fixed part). */
/** LIF-16: a product and its variants, as the shop's export lists them. */
export interface ExportedProduct extends ProductExportRow {
  variants: (ProductVariantExportRow & { label: string })[];
}

export interface ComboPartView {
  position: number;
  quantity: string;
  variants: {
    variantId: string;
    productId: string;
    productName: string;
    /** Its options ("M / Red"); empty for a product's one variant. */
    label: string;
    /** Not retired and its product not deleted. */
    available: boolean;
    /** UOM-03 (Slice 4.8c): a measured unit takes part of one; others count whole. */
    stockUnit: StockUnit;
  }[];
}

/**
 * ORD-46, D4-9: what an order needs of one live variant, read inside the order's own transaction: what it sells and
 * delivers at, the names and values a line keeps, what may be asked when ordering it, and where it may go.
 */
export interface OrderableVariant {
  productId: string;
  productName: string;
  variantId: string;
  sku: string | null;
  /** PRD-06: the product and the variant are on sale; staff may still order one that is not. */
  active: boolean;
  /** PRD-13: the product is archived, so nothing more is ordered of it. */
  archived: boolean;
  /** CCH-08: in stock, few left or sold out, as the storefront shows it (Slice 12b's cart check). */
  stockState: StockState;
  stockUnit: StockUnit;
  stockTracking: StockTracking;
  /** CMB-03: a combo's line reserves, ships and returns its components, not itself. */
  kind: ProductKind;
  /** TAX-02 (Slice 4.6a): the class and rate a line copies, or null for untaxed; a combo's is its own. */
  taxClass: { name: string; rate: string } | null;
  /** MNU-01, MNU-02 (Slice 4.6b): the modifier groups a line chooses from. */
  modifierGroups: ModifierGroupView[];
  /** INV-24: how much of the shared stock one unit uses; null unless the product shares its stock. */
  packAmount: string | null;
  price: string;
  weightKg: string | null;
  /** DLV-03: its own delivery charge, or null to be charged the order's zone. */
  deliveryCharge: string | null;
  deliveryMode: DeliveryMode;
  /** PRD-08: the policy that applies to it, with that policy's advance. */
  paymentPolicy: PaymentPolicy;
  advanceAmount: string | null;
  /** QD-3: its product's rule, which prices the order's lines of that product. */
  quantityRule: QuantityRule | null;
  /** ATR-09: its splitting values, then the product's describing ones, as the line keeps them. */
  attributes: LineAttributeSnapshot[];
  /** ATR-08: the attributes asked when ordering it. */
  captured: { attributeId: string; name: string; dataType: AttributeDataType }[];
  /** DLV-07: the zones it may be delivered to; empty is anywhere the shop delivers. */
  deliveryZoneIds: string[];
  /** ORD-46: its first photo, best effort. */
  thumbnail: { mediaId: string; url: string } | null;
}

export interface ProductListItem {
  id: string;
  name: string;
  slug: string;
  basePrice: string;
  minPrice: string | null;
  maxPrice: string | null;
  /** SB-10, SB-21: the regular price beside the lowest price (null when that is not on sale), and the best saving. */
  minRegularPrice: string | null;
  bestDiscount: number;
  active: boolean;
  stockState: StockState;
  primaryCategoryId: string | null;
  variantCount: number;
  /** ATR-19: its live designs (the seller app's "3টি ডিজাইন"). */
  designCount: number;
  /** INV-02: whether it counts its stock ("স্টক গোনা হয় না" when not). */
  stockTracking: StockTracking;
  /** INV-01: what it can sell now (the seller app's "12 পিস বিক্রি করা যাবে"); null when it counts none, or a combo. */
  available: string | null;
  /** UOM-01: what its stock is counted in, for the seller app's row to name ("পিস", "কেজি"; the owner, 2026-12-11). */
  stockUnit: StockUnit;
  /** CMB-01 (Slice 4.8a): an ordinary product or a combo, for New order's picker. */
  kind: ProductKind;
  /** PRD-11: its first photo, for the list, or null. */
  image: ImageView | null;
  /** OF-23: the offer holding it (a running one before one not started), for the list's tag. */
  offer: { id: string; name: string; state: OfferState } | null;
  createdAt: Date;
}

/**
 * PRD-11, STO-01: a product's photo as its editor shows it, with the bytes it takes from the shop's storage, every file
 * of it (the media sheet's "this product 3.2 MB").
 */
export interface ProductImageView extends ImageView {
  bytes: number;
  /** PD-28: its pixels, so a gallery can take the first photo's shape; null when not recorded. */
  width: number | null;
  height: number | null;
  /** ATR-19 (PD-2): the design it shows, or null for a plain photo. */
  designId: string | null;
}

/** ATR-19 (PD-2, PD-14): one live design of a product: its name and number, and its photos, the first its cover. */
export interface DesignView {
  id: string;
  name: string;
  number: number;
  photoIds: string[];
}

/** PRD-11, STO-01, STO-09: a product's video as its editor shows it, with its bytes and its length. */
export interface ProductVideoView extends VideoView {
  bytes: number;
  durationMs: number | null;
}

/** API-17: one page of a list, with how many there are in all. */
export interface ProductPage {
  products: ProductListItem[];
  page: number;
  limit: number;
  total: number;
  pages: number;
  /**
   * PRD-12, INV-08, PRD-13: the Products page's segments -- every product the search and category pick, the active
   * ones, the active ones low or out of stock, and the archived ones -- whatever the page was narrowed to.
   */
  counts: ProductStateCounts;
  /** PRD-04: the most products the shop may have, its add-ons and overrides counted; null for no limit (PLN-19). */
  productLimit: number | null;
}
