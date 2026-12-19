import type { QuantityRule } from '@lytronix/validators';

/**
 * What the catalogue's screens (PR C: D-01…D-18, D-37, D-38, SH-15…SH-18) read from the dashboard's API, the fields
 * they use. Each mirrors the dashboard's own type (apps/dashboard/src/types/product.ts, catalogue.ts, attribute.ts,
 * stock.ts, media.ts, delivery.ts), the server's response being the source.
 */

export type StockTracking = 'tracked' | 'not_tracked';
export type StockState = 'in' | 'low' | 'out';
export type ProductKind = 'standard' | 'combo';

export interface ImageView {
  id: string;
  urls: { main: string; thumbnail: string };
}

/** GET /products's row (PRD-12), with the seller app's own three: designs, counting, available (D-01). */
export interface ProductSummary {
  id: string;
  kind: ProductKind;
  name: string;
  basePrice: string;
  minPrice: string | null;
  maxPrice: string | null;
  active: boolean;
  stockState: StockState;
  primaryCategoryId: string | null;
  variantCount: number;
  /** Absent from a server before PR C: the row then says less. */
  designCount?: number;
  stockTracking?: StockTracking;
  available?: string | null;
  /** UOM-01, the owner's fixes (item 18): what its stock is counted in; absent from a server before them. */
  stockUnit?: string;
  image: ImageView | null;
}

export interface ProductPage {
  products: ProductSummary[];
  page: number;
  pages: number;
  total: number;
  counts: { total: number; active: number; low: number; out: number; archived: number };
  /** PRD-04: the most products the shop may have; null for no limit. */
  productLimit: number | null;
}

export interface CategorySummary {
  id: string;
  parentId: string | null;
  name: string;
  depth: number;
  productCount: number;
  sizeChart: string[][] | null;
  sizeChartImage: ImageView | null;
}

/** ATR-18: a value's swatch, a colour or a small picture; absent where a screen doesn't need it. */
export interface OptionSwatch {
  swatchColor?: string | null;
  swatchImage?: ImageView | null;
}

export interface UsedOption extends OptionSwatch {
  id: string;
  value: string;
}

export interface VariantAttribute {
  attributeId: string;
  name: string;
  dataType: string;
  options: UsedOption[];
}

export interface ProductVariant {
  id: string;
  optionIds: string[];
  sku: string | null;
  barcode: string | null;
  price: string | null;
  effectivePrice: string;
  weightKg: string | null;
  deliveryCharge: string | null;
  deliveryMode: 'default' | 'adjustable' | null;
  packAmount: string | null;
  active: boolean;
  stockState: StockState;
}

export interface ProductImage extends ImageView {
  designId: string | null;
}

export interface ProductDesign {
  id: string;
  name: string;
  number: number;
  photoIds: string[];
}

export interface SizeChartView {
  source: 'product' | 'category';
  categoryId: string | null;
  rows: string[][] | null;
  image: ImageView | null;
}

export interface ComboPartView {
  position: number;
  quantity: string;
  variants: { variantId: string; productId: string; productName: string; label: string }[];
}

/** MNU-01: a modifier group as GET /products/:id gives it; PF-08's add-ons are its plain one. */
export interface ModifierGroupView {
  id: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  options: {
    id: string;
    name: string;
    priceChange: string;
    isDefault: boolean;
    /** PF-08: the add-on's picture (the owner 2026-12-15); absent from a server before it. */
    image?: ImageView | null;
  }[];
}

/** PRD-08: how much of an order is paid before it ships. */
export type PaymentPolicy = 'none' | 'delivery_charge_only' | 'partial_advance' | 'full_prepayment';

/** GET /products/:id: what the product page and the form read (TENANT-DASHBOARD-DESIGN §7.4). */
export interface ProductDetail {
  id: string;
  kind: ProductKind;
  parts: ComboPartView[];
  name: string;
  description: string | null;
  basePrice: string;
  stockUnit: string;
  stockTracking: StockTracking;
  batchTracked: boolean;
  serialTracked: boolean;
  /** INV-14: what a serial is (an IMEI or any code); C2's add stock reads it. */
  serialFormat?: 'imei' | 'any';
  sharedStock: boolean;
  /** The product form v2 (PF-07, PF-08, PF-12): its weight, add-ons and payment policy (null: the shop's). */
  weightKg: string | null;
  modifierGroups: ModifierGroupView[];
  paymentPolicy: PaymentPolicy | null;
  advanceAmount: string | null;
  /** QUANTITY-DISCOUNT-DESIGN QD-1: its one rule, or null (absent from an older server). */
  quantityRule?: QuantityRule | null;
  sizeChart: SizeChartView | null;
  deliveryZoneIds: string[];
  active: boolean;
  archived: boolean;
  categoryIds: string[];
  primaryCategoryId: string | null;
  stockState: StockState;
  variantAttributes: VariantAttribute[];
  variants: ProductVariant[];
  images: ProductImage[];
  designs: ProductDesign[];
  nextDesignNumber: number;
  hasOrders: boolean;
  video: { id: string; urls: { video: string; poster: string } } | null;
}

/** GET /products/:id/stock's variant rows (INV-01, INV-24). */
export interface VariantStock {
  variantId: string;
  optionIds: string[];
  retired: boolean;
  onHand: string | null;
  reserved: string | null;
  available: string;
  state: StockState;
}

export interface ProductStock {
  productId: string;
  stockTracking: StockTracking;
  state: StockState;
  shared: { variantId: string; onHand: string; reserved: string; available: string } | null;
  variants: VariantStock[];
  combo?: { canMake: number | null } | null;
}

export type StockReason =
  | 'initial'
  | 'purchase_receipt'
  | 'sale'
  | 'return_received'
  | 'manual_adjustment'
  | 'recount'
  | 'damaged'
  | 'lost'
  | 'expired';

export interface StockMovement {
  id: number;
  delta: string;
  onHandAfter: string;
  reason: StockReason;
  note: string | null;
  actor: { userId: string; name: string | null } | null;
  createdAt: string;
  order?: { id: string; number: string; combo: string | null } | null;
}

export interface StockHistoryPage {
  movements: StockMovement[];
  page: number;
  pages: number;
}

/** GET /sales?productId= (STA-01): the last 30 days' figures. */
export interface SalesRead {
  totals: { orders: number; units: { unit: string; quantity: string }[]; revenue: string };
}

/** GET /product-defaults (PST-02, PD-13): a new product's starting settings and the Design attribute. */
export interface ProductDefaults {
  presetKey: string | null;
  stockUnit: string;
  stockTracking: StockTracking;
  batchTracked: boolean;
  serialTracked: boolean;
  serialFormat: string;
  lowStockThreshold: string;
  designAttributeId: string;
  /** PRD-08 (PF-12): the shop's default, which a product with no policy of its own follows. */
  shopPaymentPolicy: { defaultPaymentPolicy: PaymentPolicy; defaultAdvanceAmount: string | null };
}

export interface AttributeOption extends OptionSwatch {
  id: string;
  value: string;
  /** The platform's value, or the shop's own (ATR-18: only the shop's own takes a picture). */
  scope?: 'platform' | 'shop';
  retired?: boolean;
}

export interface Attribute {
  id: string;
  name: string;
  dataType: string;
  scope: 'platform' | 'shop';
  retired: boolean;
  options: AttributeOption[];
}

export interface DeliveryZone {
  id: string;
  label: { bn: string; en: string };
  noDelivery: boolean;
  /** DLV-01: the zone for everywhere else (ঢাকার বাইরে); with it and no zone refused, the shop covers the country. */
  isFallback: boolean;
}

export interface DeliverySettings {
  homeArea: { kind: 'city' | 'zilla' | 'thanas' };
  zones: DeliveryZone[];
}

export type MediaKind = 'image' | 'video';
/** E2: a storefront's photo and the brand's pictures are uploaded as the shop's (the web's MediaPurpose.ShopLogo). */
export type MediaPurpose =
  'product_image' | 'product_video' | 'size_chart_image' | 'shop_logo' | 'swatch_image';

export interface MediaView {
  id: string;
  kind: MediaKind;
  status: 'uploading' | 'processing' | 'ready' | 'failed';
  urls: { main: string; thumbnail: string } | null;
  failure: string | null;
}

export interface UploadStarted {
  media: MediaView;
  upload: { url: string; method: 'PUT'; headers: Record<string, string> };
}

/** GET /media/usage (STO-01): storage used against the limit (null: none). */
export interface StorageUsage {
  usedBytes: number;
  limitBytes: number | null;
}

/** POST /products/combo-quote (CMB-02): what the parts come to, and how many can be made. */
export interface ComboQuote {
  partsValue: string;
  saving: string | null;
  canMake: number | null;
}
