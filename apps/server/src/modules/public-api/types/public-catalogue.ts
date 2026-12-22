import type { ModifierGroupView } from '../../catalogue/types/catalogue';
import type {
  AttributeDataType,
  ItemCondition,
  PaymentPolicy,
  StockState,
  StockUnit,
  QuantityRule,
} from '@lytronix/validators';
import type { ImageView, VideoView } from '../../../common/media-links';

/** CCH-04: what the public catalogue shows now, as one value: the shop's version and the platform library's. */
export interface CatalogueVersionView {
  version: string;
}

/** ATR-18: a value a shopper picks, such as a size or a colour, with its swatch when it has one. */
export interface PublicOptionValue {
  id: string;
  value: string;
  swatchColor: string | null;
  swatchImage: ImageView | null;
}

/** CCH-11: a product as a public list shows it, from its own row and, for the swatches, one read for the whole page. */
export interface PublicProductCard {
  id: string;
  slug: string;
  name: string;
  minPrice: string | null;
  maxPrice: string | null;
  stockState: StockState;
  /** Its first photo. */
  image: ImageView | null;
  /** When it was added (ISO); a storefront marks one added in the last PRODUCT_NEW_DAYS "New" (Slice 12b). */
  createdAt: string;
  /** ATR-18, Slice 12b: its first swatched choice's values on sale, such as its colours; empty for none. */
  swatches: PublicOptionValue[];
  /** SB-21: the regular price struck through beside the lowest price; null when that is not on sale. */
  minRegularPrice: string | null;
  /** SB-10: "−X%", the biggest saving of any variant; 0 when nothing is on sale. */
  bestDiscount: number;
  /** SB-10: "Only N left", while under its low-stock level (whole units of its own stock); null otherwise. */
  left: number | null;
  /** SB-10: "Ordered N times", the delivered orders that held it. */
  ordered: number;
  /** SB-10: "Best seller", among the shop's most sold over the last STOREFRONT_BEST_SELLER_DAYS. */
  bestSeller: boolean;
  /**
   * STOREFRONT-BUILDER-PLAN DC-1, DC-3, DC-5: the design this card shows, when the list spreads a product's designs;
   * null for a product's own card. Its photo, prices, saving, stock and "Only N left" are then the design's own, and a
   * link to it opens the product with this design chosen.
   */
  designId: string | null;
  /** The owner, 2026-11-25: the product has a video, so a storefront marks its card with a play mark. */
  hasVideo: boolean;
  /** QUANTITY-DISCOUNT-DESIGN QD-40, §7.4: the product's rule, for the tag under the price; null for none. */
  quantityRule: QuantityRule | null;
  /** QD-26: the product's stock unit, for the tag's words. */
  stockUnit: string;
}

/**
 * OFFERS-PLAN OF-8, OF-12: an offer as its page in the shop shows it -- its name and cut, running or ended (the ended
 * page says so), and how many products it holds.
 */
export interface PublicOffer {
  name: string;
  slug: string;
  state: 'running' | 'ended';
  /** OD-7: a free delivery offer's cut has no amount. */
  cut: { kind: 'percent' | 'taka' | 'free_delivery'; amount: number | null };
  /** QUANTITY-DISCOUNT-DESIGN OD-1: when it ends by itself (its page says until when); null for none. */
  endsAt: string | null;
  /** OD-8: a free delivery offer's least order; null for any. */
  minOrder: string | null;
  /** OD-9: a free delivery offer on every product. */
  wholeShop: boolean;
  products: number;
}

export interface PublicProductPage {
  products: PublicProductCard[];
  /** Where the next page starts; null on the last page. */
  nextCursor: string | null;
}

/** ATR-04, ATR-18: one choice a shopper makes, such as size, with the values its variants on sale use. */
export interface PublicProductOption {
  attributeId: string;
  name: string;
  dataType: AttributeDataType;
  unitKind: string | null;
  values: PublicOptionValue[];
  /** ATR-19 (PD-4): its values are the product's designs, chosen by tapping a photo; its name is never shown. */
  designs: boolean;
}

/** ATR-02: a fact about the product, such as its material, written out. */
export interface PublicProductAttribute {
  name: string;
  dataType: AttributeDataType;
  unitKind: string | null;
  values: string[];
  text: string | null;
  number: string | null;
  yes: boolean | null;
}

/**
 * ATR-07, CCH-08: a variant on sale. One that has sold out is still listed, so a picker can show it, and can't be
 * ordered (`available` false).
 */
export interface PublicVariant {
  id: string;
  optionIds: string[];
  price: string;
  /** SB-21: the regular price struck through beside its price, while it is on sale; null otherwise. */
  regularPrice: string | null;
  stockState: StockState;
  available: boolean;
}

/** PRD-09: a product's public page: never its costs, its exact stock or anything only the shop sees. */
export interface PublicProductDetail {
  id: string;
  /** LND-04: its current link; a request by an old one is answered with this, so the caller can redirect. */
  slug: string;
  name: string;
  description: string | null;
  minPrice: string | null;
  maxPrice: string | null;
  /** SB-10, SB-21: as its card shows them. */
  minRegularPrice: string | null;
  bestDiscount: number;
  stockState: StockState;
  stockUnit: StockUnit;
  /** INV-24, UOM-04: its variants draw from one stock in whole packs, so a part of one can't be ordered. */
  sharedStock: boolean;
  /** FED-02: new, refurbished or used. */
  condition: ItemCondition;
  primaryCategoryId: string | null;
  categoryIds: string[];
  /** PRD-11, ATR-19, PD-28: its photos in order, each with its pixels and the design it shows (null: plain). */
  images: (ImageView & { width: number | null; height: number | null; designId: string | null })[];
  video: VideoView | null;
  /**
   * STO-09 (the owner, 2026-11-25): the one picture shown for it -- its first photo, else its video's poster -- for a
   * link preview or a cart line; null with neither.
   */
  cover: ImageView | null;
  options: PublicProductOption[];
  attributes: PublicProductAttribute[];
  variants: PublicVariant[];
  sizeChart: { rows: string[][] | null; image: ImageView | null } | null;
  /** PRD-08: what an order for it must pay first; the order works it out again at the time (CCH-07). */
  paymentPolicy: PaymentPolicy;
  advanceAmount: string | null;
  /** QUANTITY-DISCOUNT-DESIGN QD-10, QD-35: its one rule, shown under the price; null for none. */
  quantityRule: QuantityRule | null;
  /** DLV-07: the zones it may be delivered to (the shop's zone list names them); empty is anywhere. */
  deliveryZoneIds: string[];
  /** CMB-06, CMB-09: a combo's "What's inside" and its saving; null for an ordinary product. */
  combo: PublicCombo | null;
  /** MNU-01 (Slice 4.6b): what a shopper chooses as they order it; empty for none. */
  modifierGroups: ModifierGroupView[];
  /** ATR-08 (Slice 4.8e): what the shop asks when it is ordered ("Name on the cake"); each answer is optional. */
  asked: { attributeId: string; name: string; dataType: AttributeDataType }[];
}

/** CMB-06, CMB-09: what a combo holds, and what it saves against its parts bought apart. */
export interface PublicCombo {
  /** "You save ৳X": the parts' prices less the combo's, null unless positive. */
  saving: string | null;
  parts: PublicComboPart[];
}

/**
 * CMB-09: one part -- its quantity in one combo, its product's name and photo, and its variants on sale: one for a
 * fixed part; for a choice, those the shopper picks from, one per unit, each marked whether it can be had now.
 */
export interface PublicComboPart {
  position: number;
  quantity: string;
  productName: string;
  image: ImageView | null;
  choice: boolean;
  /** ATR-20 (PD-4): `label` never names a design; `image` is a design's cover, so a shopper picks it by its photo. */
  variants: {
    variantId: string;
    productName: string;
    label: string;
    image: ImageView | null;
    available: boolean;
  }[];
}

/** PRD-03: a visible category, with its visible subcategories in the shop's order. */
export interface PublicCategory {
  id: string;
  slug: string;
  name: string;
  image: ImageView | null;
  /** SB-9: its picture, else the first photo of its first product, for a storefront's category tiles; null for none. */
  cover: ImageView | null;
  /** Slice 12b: its active products, its subcategories' included (hidden ones too), as its list shows them. */
  productCount: number;
  children: PublicCategory[];
}

/** A public catalogue answer with the headers it goes out with (CCH-03). */
export interface CatalogueAnswer<T> {
  data: T;
  etag: string;
  cacheControl: string;
}
