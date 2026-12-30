import type {
  AttributeDataType,
  BrandCorners,
  BrandFont,
  BrandSpacing,
  DeliveryChoice,
  ItemCondition,
  OrderQuantityRule,
  OrderStatus,
  PaymentMethod,
  PaymentMethodKind,
  PaymentPolicy,
  PaymentSessionState,
  PaymentWay,
  QuantityRule,
  StockState,
  StockUnit,
  StorefrontSection,
  StorefrontThemeKey,
  UnitKind,
} from '@lytronix/validators';
import {
  SAMPLE_PREVIEW_HEADER,
  STOREFRONT_CATALOGUE_LISTS_MAX,
  sampleSetOf,
  type SampleSet,
  type OrderDraftInput,
  type VisitBeaconInput,
} from '@lytronix/validators';
import { VISITOR_HEADER } from '../account/visitor-cookie';
import {
  sampleListPlan,
  sampleProduct,
  withSampleCategories,
  withSampleFacts,
} from '../samples/sample-catalogue';
import type { StorefrontEnvironment } from '../env';
import type { ServerAnswer, ServerApi } from './server-api';

// What the storefront reads from the server, as the server answers it (API-CONTRACT §8.4, §8.5; Slice 12). The shop a
// host serves comes from the internal context route; everything else is the public API, called with that shop's own
// storefront key, from the shopper's address, so each page is counted and limited as the shop's (SFT-11, RTE-04). The
// shop's details and its category tree, which every page's frame shows, are kept a minute per shop (Slice 12b's read):
// each page still makes its own counted read.

export type Language = 'bn' | 'en';
export interface Bilingual {
  en: string;
  bn: string;
}

/** TEN-08, LIF-07: what a host is. A closed shop is named to nobody, so its page shows nothing of it. */
export interface StorefrontShopContext {
  slug: string;
  storefrontEnabled: boolean;
  key: string;
  /** The website the storefront key is registered for: the shop's Lytro address, which every API call names. */
  origin: string;
  /** Slice 13: the shop's own domain while it serves, its main address then; null on its Lytro address. */
  mainHost: string | null;
  /** Where the shop's links and previews point: its own domain while that serves, else its Lytro address. */
  publicOrigin: string;
  /**
   * SHOP-LINK-CHANGE-DESIGN SLC-3: the host is an old link of the shop's, still working: mainHost then names the shop's
   * current address, which every page leads to. Absent from an older server's answer.
   */
  oldLink?: boolean;
}
export interface StorefrontContext {
  outcome: 'open' | 'closed' | 'not_found';
  shop: StorefrontShopContext | null;
  // D9-14 (Slice 9.9): orders can't be saved for now, as the server knows it; absent from an older server's answer.
  savingPaused?: boolean;
}

export interface ImageView {
  id: string;
  urls: { main: string; thumbnail: string };
}

export interface DeliveryZoneView {
  id: string;
  name: Bilingual;
  charge: string;
  noDelivery: boolean;
  /** STOREFRONT-BUILDER-PLAN BL-10: the home zone, everywhere else, or one of the shop's own; absent from an older server. */
  kind?: 'home' | 'fallback' | 'other';
}

/** BRN-07: a shop's own identity as tokens, while it shows; null for Lytro's default. */
export interface PublicBrand {
  version: string;
  colors: {
    main: string;
    accent: string;
    background: string;
    onMain: string;
    onAccent: string;
    text: string;
    mainText: string;
  };
  fonts: { heading: { id: BrandFont }; body: { id: BrandFont } };
  corners: BrandCorners;
  spacing: BrandSpacing;
  darkLogo: ImageView | null;
  icon: ImageView | null;
}

export interface PublicShop {
  name: string;
  slug: string;
  metaPixelId: string | null;
  logo: ImageView | null;
  contact: {
    phone: string | null;
    email: string | null;
    address: string | null;
    // SFT-21 (UI/UX batch 2): where shoppers chat with the shop; absent from an older server's answer.
    whatsapp?: string | null;
    messenger?: string | null;
    facebookPage?: string | null;
  };
  deliveryZones: DeliveryZoneView[];
  brand: PublicBrand | null;
  // STOREFRONT-BUILDER-PLAN: absent from an older server's answer, when the home is drawn as before.
  /** SB-5: the shop's square icon; null to make it from the logo. */
  icon?: ImageView | null;
  /** SB-11 to SB-16: the home page's theme and sections. */
  design?: PublicStorefrontDesign;
  /** SB-9: what is on sale now, for the announcement that writes itself. */
  sale?: { products: number; bestDiscount: number };
  /** SB-32: how many active products the shop has ("সব প্রোডাক্ট · Nটি"); absent from an older server's answer. */
  productCount?: number;
  /** BL-10, RAT-14: what each kilo past the first adds to a zone's charge ("0.00" for nothing). */
  extraDeliveryChargePerKg?: string;
  /** PYG-23 (PAYG-FAIR-USE-PLAN PF-13): a pay-as-you-go storefront waiting for its first top-up; absent from an older
      server's answer. */
  paused?: boolean;
  /** OPERATOR-CREATED-SHOPS-PLAN CS-10: a shop Lytro created, until its seller first signs in: browse, never order. */
  ordersPaused?: boolean;
  /** CS-9: the same shop kept out of search engines meanwhile. */
  hiddenFromSearch?: boolean;
  /** CS-11: the console counts the shop link's opens meanwhile. */
  countsOpens?: boolean;
}

/** SB-16: a category or product a design's button or row names, that shoppers can reach. */
export interface DesignTarget {
  id: string;
  slug: string;
  name: string;
}

/** SB-14: the design shoppers see (or, through a preview link, the draft), with what it names resolved. */
export interface PublicStorefrontDesign {
  theme: StorefrontThemeKey;
  palette: number;
  /** The visible sections, in order. */
  sections: StorefrontSection[];
  /** Its photos that are still ready, by media ID; a missing one is left out. */
  images: Record<string, ImageView>;
  categories: DesignTarget[];
  products: DesignTarget[];
  preview: boolean;
  /** DC-2: each design of a product its own card in the lists; absent from an older server's answer (off). */
  designCards?: boolean;
  /**
   * OFFERS-PLAN OF-8, OF-22: the running offers its rows and buttons name; a row of any other hides, a button leads to
   * On sale. Absent from an older server's answer (none).
   */
  offers?: DesignTarget[];
}

/** OFFERS-PLAN OF-8, OF-12: an offer as its page shows it -- its name and cut, running or ended. */
export interface PublicOffer {
  name: string;
  slug: string;
  state: 'running' | 'ended';
  cut: { kind: 'percent' | 'taka' | 'free_delivery'; amount: number | null };
  products: number;
  /** QUANTITY-DISCOUNT-DESIGN OD-1, OD-8, OD-9: its end, a free delivery offer's least order and reach. */
  endsAt?: string | null;
  minOrder?: string | null;
  wholeShop?: boolean;
}

export interface OptionValue {
  id: string;
  value: string;
  swatchColor: string | null;
  swatchImage: ImageView | null;
}
export interface ProductOption {
  attributeId: string;
  name: string;
  dataType: AttributeDataType;
  unitKind: UnitKind | null;
  values: OptionValue[];
  /** ATR-19 (PD-4): its values are the product's designs, chosen by tapping a photo; its name is never shown. */
  designs: boolean;
}
export interface ProductAttribute {
  name: string;
  dataType: AttributeDataType;
  unitKind: UnitKind | null;
  values: string[];
  text: string | null;
  number: string | null;
  yes: boolean | null;
}
export interface ProductVariant {
  id: string;
  optionIds: string[];
  price: string;
  /** SB-21: the regular price struck through beside its price while it is on sale; absent from an older server. */
  regularPrice?: string | null;
  stockState: StockState;
  available: boolean;
}
/** PRD-11, ATR-19, PD-28: a product photo, with its pixels (null when not known) and the design it shows (null: plain). */
export interface ProductImage extends ImageView {
  width: number | null;
  height: number | null;
  designId: string | null;
}
/** PRD-17: a size chart is a table of short text, or a ready image in its place. */
export interface SizeChart {
  rows: string[][] | null;
  image: ImageView | null;
}

export interface PublicProduct {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  minPrice: string | null;
  maxPrice: string | null;
  /** SB-21: as the product's card shows them; absent from an older server. */
  minRegularPrice?: string | null;
  bestDiscount?: number;
  stockState: StockState;
  stockUnit: StockUnit;
  /** INV-24, UOM-04: whole packs only. */
  sharedStock: boolean;
  condition: ItemCondition;
  primaryCategoryId: string | null;
  categoryIds: string[];
  images: ProductImage[];
  video: { id: string; urls: { video: string; poster: string } } | null;
  /** STO-09: the one picture shown for it -- its first photo, else its video's poster (the server decides). */
  cover: ImageView | null;
  options: ProductOption[];
  attributes: ProductAttribute[];
  variants: ProductVariant[];
  sizeChart: SizeChart | null;
  paymentPolicy: PaymentPolicy;
  /** QUANTITY-DISCOUNT-DESIGN QD-10: its one rule, said under the price; absent from an older server. */
  quantityRule?: QuantityRule | null;
  advanceAmount: string | null;
  deliveryZoneIds: string[];
  /** MNU-01: what a shopper chooses as they order it; empty for none. */
  modifierGroups: ModifierGroup[];
  /** ATR-08: what the shop asks when it is ordered; each answer is optional. */
  asked: AskedDetail[];
  /** CMB-06, CMB-09: a combo's "What's inside" and its saving; null for an ordinary product. */
  combo: PublicCombo | null;
}

export interface ModifierGroup {
  id: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  options: {
    id: string;
    name: string;
    priceChange: string;
    isDefault: boolean;
    /** PF-08: the add-on's picture; none, or left out by a server before it. */
    image?: ImageView | null;
  }[];
}
export interface AskedDetail {
  attributeId: string;
  name: string;
  dataType: AttributeDataType;
}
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
export interface PublicCombo {
  saving: string | null;
  parts: PublicComboPart[];
}

/** A product as a list shows it (PRD-09): with its card's swatches (ATR-18) and when it was added (Slice 12b). */
export interface ProductCard {
  id: string;
  /**
   * STOREFRONT-BUILDER-PLAN DC-1, DC-3: the design this card shows (its photo, prices and stock the design's own), whose
   * link opens the product with it chosen; null or absent for a product's own card.
   */
  designId?: string | null;
  slug: string;
  name: string;
  minPrice: string | null;
  maxPrice: string | null;
  stockState: StockState;
  image: ImageView | null;
  createdAt: string;
  swatches: OptionValue[];
  /** The owner, 2026-11-25: the product has a video, so its card shows a play mark; absent from an older server. */
  hasVideo?: boolean;
  /** QUANTITY-DISCOUNT-DESIGN QD-40: its rule and stock unit, for the tag under the price; absent from an older server. */
  quantityRule?: QuantityRule | null;
  stockUnit?: string;
  // SB-10, SB-21: absent from an older server's answer.
  /** The regular price struck through beside the lowest price; null when that is not on sale. */
  minRegularPrice?: string | null;
  /** "−X%": the biggest saving, whole percent; 0 when nothing is on sale. */
  bestDiscount?: number;
  /** "Only N left", while under its low-stock level; null otherwise. */
  left?: number | null;
  /** "Ordered N times": the delivered orders that held it. */
  ordered?: number;
  /** "Best seller": among the shop's most sold over the last 30 days. */
  bestSeller?: boolean;
}

export interface ProductPage {
  products: ProductCard[];
  nextCursor: string | null;
}

/** PRD-09, CCH-11, CCH-12: which products a list asks for. The order is the server's default when not given. */
export interface ProductQuery {
  category?: string;
  search?: string;
  sort?: string;
  inStock?: boolean;
  /** SB-9: only products on sale. */
  onSale?: boolean;
  /** SB-9: exactly these products, in this order (a row the seller picked). */
  productIds?: readonly string[];
  /** STOREFRONT-BUILDER-PLAN DC-1: each design of a product with two or more its own card. */
  designs?: boolean;
  /** OFFERS-PLAN OF-8: only one offer's cards (its link name). */
  offer?: string;
  cursor?: string;
  limit?: number;
}

export interface PublicCategory {
  id: string;
  slug: string;
  name: string;
  image: ImageView | null;
  /** SB-9: its picture, else its first product's photo, for the home's tiles; absent from an older server's answer. */
  cover?: ImageView | null;
  /** Its active products, its subcategories' included (Slice 12b). */
  productCount: number;
  children: PublicCategory[];
}

export interface LocationThana {
  id: number;
  nameEn: string;
  nameBn: string;
  cityCode: string | null;
}
export interface Locations {
  cities: { code: string; nameEn: string; nameBn: string }[];
  zillas: { id: number; nameEn: string; nameBn: string; thanas: LocationThana[] }[];
}

/** MNU-02: the options chosen in one of a product's add-on groups. */
export interface ModifierChoice {
  groupId: string;
  optionIds: string[];
}
export interface EstimateItem {
  variantId: string;
  quantity: number;
  modifiers?: ModifierChoice[];
}
/** SFT-20, Slice 12b: one item as it stands now. */
export interface EstimateLine {
  variantId: string;
  onSale: boolean;
  price: string | null;
  stockState: StockState | null;
  available: boolean;
  itemTotal: string | null;
  advance: string | null;
  paymentPolicy: PaymentPolicy | null;
  /** MNU-03: whether the add-ons asked for would be taken; an order for them is refused otherwise. */
  choicesFit: boolean;
  /** QD-10: its share of its product's rule cut; absent from an older server. */
  ruleDiscount?: string | null;
}
/** TAX-03: one class's tax a total includes. */
export interface TaxLine {
  name: string;
  rate: string;
  amount: string;
}
export interface DeliveryEstimate {
  /** PRD-08: the advance an order of these would owe, by the order's own sum; null until known. */
  advance: string | null;
  lines: EstimateLine[];
  subtotal: string;
  zone: DeliveryZoneView | null;
  deliveryCharge: string | null;
  range: { from: string; to: string } | null;
  deliverable: boolean;
  notDeliveredHere: string[];
  taxes: TaxLine[];
  /** QD-10: each product's rule as it applies (met or short, its cut); absent from an older server. */
  quantityRules?: OrderQuantityRule[];
  /** QD-7, OD-7: delivery free for these items wherever they go. */
  freeDelivery?: boolean;
  /** At a known place: the charge made free. */
  deliveryWaived?: string;
}

/** ORD-02: one item of an order, as a shopper's checkout names it. */
export interface OrderItemInput extends EstimateItem {
  captured?: { attributeId: string; value: string }[];
  choices?: { part: number; variantIds: string[] }[];
}
export interface OrderInput {
  customerName: string;
  phone: string;
  /** ONBOARDING-FLOW-DESIGN §7.2: inside or outside; the shopper writes the whole address. */
  deliveryChoice?: DeliveryChoice;
  deliveryAddress: string;
  shopperNote?: string;
  source: 'storefront' | 'landing_page';
  items: OrderItemInput[];
  /** PRD-08, SFT-07: the wallet chosen for an advance. The storefront's own server adds the return address. */
  payment?: { method: PaymentMethod };
}

/** WAL-06, PAY-06: a way a shopper may pay this shop, and how it takes the money. */
export interface ShopperPaymentMethod {
  method: PaymentMethod;
  kind: PaymentMethodKind;
  way: PaymentWay;
}

/** ORD-17, LND-11: an item as the shopper sees it. */
export interface ShopperItem {
  variantId: string | null;
  productName: string;
  /** Never a design's name, which the photo shows (PD-6). */
  attributes: { name: string; value: string; variantDefining: boolean }[];
  /** ATR-20 (PD-6, PD-7): the photo the line was ordered with, a design's cover for a design; null for none. */
  thumbnail: string | null;
  quantity: string;
  stockUnit: StockUnit;
  unitPrice: string;
  itemTotal: string;
  /** QD-17: its share of its product's rule cut, already off `itemTotal`; absent from an older server. */
  ruleDiscount?: string;
  modifiers: { groupName: string; optionName: string; priceChange: string }[];
}
interface ShopperTotals {
  subtotal: string;
  deliveryCharge: string;
  discount: string;
  grandTotal: string;
  codAmount: string;
  taxes: TaxLine[];
  /** QD-17: each cut and the free delivery, as checkout showed them; absent from an older server. */
  quantityRules?: OrderQuantityRule[];
  deliveryWaived?: string;
}
/** ORD-02, LND-11: an order as placed; `purchaseEventId` is what the browser's `Purchase` carries (LND-16). */
export interface PlacedOrder extends ShopperTotals {
  orderNumber: string;
  trackingId: string;
  status: OrderStatus;
  createdAt: string;
  items: ShopperItem[];
  purchaseEventId: string;
  /** LND-10, SFT-07: where an advance is paid; null for cash on delivery. */
  payment: { paymentUrl: string; amount: string; expiresAt: string } | null;
}
/** ORD-17: an item on the tracking page, with its answers and a combo's parts. */
export interface TrackedItem extends ShopperItem {
  captured: { name: string; value: string }[];
  components: {
    productName: string;
    attributes: { name: string; value: string; variantDefining: boolean }[];
    quantity: string;
  }[];
}
export type TrackingStepName = 'placed' | 'confirmed' | 'shipped' | 'delivered' | 'cancelled';
/** ORD-17: an order by its tracking ID -- never its customer's address or phone. */
export interface TrackedOrder extends ShopperTotals {
  orderNumber: string;
  trackingId: string;
  status: OrderStatus;
  timeline: { step: TrackingStepName; at: string }[];
  items: TrackedItem[];
  due: string;
  /** ORD-17 (Slice 5.2): an unverified order's open payment. */
  payment: {
    paymentUrl: string;
    amount: string;
    expiresAt: string;
    state: PaymentSessionState;
  } | null;
  courier: { name: string | null; trackingCode: string | null; trackingLink: string | null } | null;
  /**
   * CRR-12 (Slice 6.2's read): the courier's latest words about the parcel's journey, in either language it sent, and when; never
   * before it ships, and never a refusal or a change made in its panel.
   */
  courierMessage: { en: string | null; bn: string | null; at: string } | null;
  /** Slice 6.7 (STOREFRONT-DESIGN §7e): the courier says the parcel is going back, and the shop hasn't recorded it yet. */
  courierReturning: boolean;
  /**
   * PFQ-5: a pay-as-you-go shop's phone, which its pages hide (PF-40), for this order's tracking page once the seller has
   * seen the shopper's phone; absent from an API released before it.
   */
  shopPhone?: string | null;
}
export type TrackingRead =
  | { kind: 'found'; order: TrackedOrder }
  | { kind: 'missing' }
  | { kind: 'busy'; retryAfter: number };

/** CUS-03, CUS-05: a shopper's account in this shop; the phone is the account and never changes. */
export interface ShopperView {
  id: string;
  name: string;
  phone: string;
  createdAt: string;
}
/** CUS-06: a saved address; `location` is the thana as the canonical list names it, null if it has since gone. */
export interface ShopperAddress {
  id: string;
  label: string;
  location: {
    id: number;
    nameEn: string;
    nameBn: string;
    cityCode: string | null;
    zillaId: number;
  } | null;
  deliveryAddress: string;
  isDefault: boolean;
}
/** ORD-18: an order with the shopper's phone: its number, status and total, never a name or address. */
export interface ShopperOrderRow {
  orderNumber: string;
  trackingId: string;
  status: OrderStatus;
  grandTotal: string;
  createdAt: string;
}
export interface ShopperOrderPage {
  orders: ShopperOrderRow[];
  page: number;
  limit: number;
  total: number;
  pages: number;
}
/** What the server answers on making an account or signing in; the token goes no further than the storefront's server. */
export interface ShopperSignedIn {
  token: string;
  expiresAt: string;
  shopper: ShopperView;
}

/** One shopper's request: the host they asked for, their address and language, carried onto every call. */
export interface ShopperRequest {
  host: string;
  /** The edge's client-address header as it reached the storefront, whole: the server picks the shopper from it by
      its own rule (CLIENT_IP_FORMAT, TRUSTED_PROXY_HOPS), as for a request the edge sent it directly. */
  clientAddress: string | null;
  language: Language;
  /** RTE-06 as amended (load fix 2): the shopper's own mark (`lytro-visitor`), or a new one for a shopper who has none
      yet, which the server counts their requests by when the storefront's secret vouches for it. */
  visitor: string;
  /** Slice 9.10: the page is rendered for Cloudflare's edge, which keeps it for every shopper (lib/edge): the shop's
      frame it takes is at most a few seconds old, so a purge never hands the edge the minute-old frame this storefront
      holds. */
  forEdge?: boolean;
  /** ONBOARDING-FLOW-DESIGN §7.2: the seller's preview of their own shop this browser is, as the server checked it for
      this request -- its token, which goes with every call made for it, and the sample set it shows (none once the
      samples are removed). Absent for every shopper. */
  preview?: ShopperPreview;
}

/** §7.2: a seller's preview, as the server said for this request. */
export interface ShopperPreview {
  token: string;
  samples: SampleSet | null;
}

/** §7.2: the browser's preview token the dashboard's link is traded for, and when it ends. */
export interface PreviewToken {
  token: string;
  expiresAt: string;
}

/** The request without its preview: a read every shopper of the shop shares never carries one (§7.2). */
export function sharedRequest(shopper: ShopperRequest): ShopperRequest {
  if (shopper.preview === undefined) return shopper;
  const shared = { ...shopper };
  delete shared.preview;
  return shared;
}

/**
 * A product read: the product, or the ID its link names it by now (LND-04; the owner, 2026-11-25: a slug, current or
 * old, is led to the ID's link), or nothing.
 */
export type ProductRead =
  { kind: 'found'; product: PublicProduct } | { kind: 'moved'; id: string } | { kind: 'missing' };

// Slice 9.10 (STOREFRONT-DESIGN §7h): "too many requests" (429, RTE-06) and "busy" (503) mean wait, not that something is
// wrong, so a page says so and tries again after the server's wait. Every other refusal stays a fault and shows the error
// page, so a real fault is never dressed up as a wait.
const BUSY_STATUSES: readonly number[] = [429, 503];
/** How long a busy page waits when the server names no wait. */
export const DEFAULT_RETRY_SECONDS = 30;

/** Whether a status says the server was too busy to answer (429 or 503). */
export function isBusyStatus(status: number): boolean {
  return BUSY_STATUSES.includes(status);
}

/** The whole seconds a Retry-After header asks for, 30 when it names none. At least one, so a page never asks again at
    once; the server itself always sends whole seconds. */
export function retryAfterSeconds(header: string | null | undefined): number {
  const text = header?.trim() ?? '';
  return /^\d+$/.test(text) ? Math.max(1, Number(text)) : DEFAULT_RETRY_SECONDS;
}

/** A read the server was too busy to give: its status, passed on as it came, and the seconds it asked to be left. */
export class ShopBusy extends Error {
  constructor(
    readonly status: number,
    readonly retryAfter: number,
    what: string,
  ) {
    super(
      `the server was too busy to give ${what} (status ${String(status)}); try again in ${String(retryAfter)} s`,
    );
    this.name = 'ShopBusy';
  }
}

// The edge's own answer when an API process didn't take or finish the call (502 bad gateway, 504 its time ran out): the
// server was too busy or between processes, not wrong, so it's a wait as a 503 is, after a short one. Staging's live run
// (2026-11-19) saw a reused connection the API had just closed come back 502, and the delivery charge answer 500.
const GATEWAY_STATUSES: readonly number[] = [502, 504];
const GATEWAY_RETRY_SECONDS = 5;

/** Throws ShopBusy when the server was too busy to give what the page needs; any other answer is the caller's to read. */
export function throwIfBusy(answer: ServerAnswer<unknown>, what: string): void {
  if (isBusyStatus(answer.status)) {
    throw new ShopBusy(answer.status, retryAfterSeconds(answer.retryAfter), what);
  }
  if (GATEWAY_STATUSES.includes(answer.status)) {
    throw new ShopBusy(503, GATEWAY_RETRY_SECONDS, what);
  }
}

// TEN-27: which shop a host serves is kept 5 seconds at most, so a removed domain, a suspended or archived shop, and a
// domain gone back to its subdomain all show within the 5 seconds the server's own lookup is held to.
const CONTEXT_TTL_MS = 5_000;
// Slice 12b's read: the frame every page shows -- the shop's details and its categories -- is read at most once a
// minute per shop, as an outside site's server could keep it; a logo or a category change shows within the minute.
const SHELL_TTL_MS = 60_000;
// Slice 9.10 (D9-32): a page for Cloudflare's edge, which keeps it for every shopper, takes a frame read at most this
// long ago: under the 5 seconds the server waits after a change before it purges the shop's pages (PURGE_SETTLE_MS), so
// a purged page is never built again on the frame from before the change. Reading it afresh for every such page cost
// staging's recheck (2026-11-18) a third of its API calls, where no edge stood in front of the storefront.
const EDGE_FRAME_TTL_MS = 4_000;

/** The server's answers the storefront's pages need, for the shop the shopper's host names. */
export class StorefrontApi {
  private readonly contexts = new Map<string, { at: number; read: Promise<StorefrontContext> }>();
  private readonly shells = new Map<string, { at: number; read: Promise<unknown> }>();
  // Slice 9.10: each shop as last read, so a page the server is too busy to give still wears the shop's own mark.
  private readonly lastShops = new Map<string, PublicShop>();

  constructor(
    private readonly server: Pick<ServerApi, 'send'>,
    private readonly env: StorefrontEnvironment,
    private readonly now: () => number = Date.now,
  ) {}

  /** Which shop a host serves. Kept briefly per host, so a shopper's pages do not each ask; a shop that closes or
      turns its storefront off is seen within the half-minute. Pages asking at once share one read (staging's recheck,
      2026-11-18: under load each page asked for itself, 5,051 reads in 13 minutes); a failed read is not kept. */
  context(host: string): Promise<StorefrontContext> {
    const name = host.toLowerCase();
    const held = this.contexts.get(name);
    if (held && this.now() - held.at < CONTEXT_TTL_MS) return held.read;
    const reading = this.readContext(name);
    this.contexts.set(name, { at: this.now(), read: reading });
    reading.catch(() => {
      if (this.contexts.get(name)?.read === reading) this.contexts.delete(name);
    });
    return reading;
  }

  private async readContext(name: string): Promise<StorefrontContext> {
    const answer = await this.server.send<StorefrontContext>({
      method: 'GET',
      path: `/api/v1/internal/storefront/context?host=${encodeURIComponent(name)}`,
      host: this.env.platformDomain,
      headers: this.internalHeaders(),
    });
    if (answer.status !== 200 || !answer.data) {
      throwIfBusy(answer, 'the shop this host serves');
      throw new Error(`the server did not name the shop (status ${String(answer.status)})`);
    }
    return answer.data;
  }

  /**
   * SHOP-LINK-CHANGE-DESIGN SLC-14 (Q6): where the shop with this tracking code now is, when the host it was asked on
   * has no shop or none with that order -- a tracking or payment link sent with an old link that has since stopped. The
   * shop's current main address, or null. Never thrown on: a failed read is no answer.
   */
  async movedOrder(host: string, trackingId: string): Promise<string | null> {
    try {
      const answer = await this.server.send<{ origin: string | null }>({
        method: 'GET',
        path: `/api/v1/internal/storefront/moved-order?host=${encodeURIComponent(host.toLowerCase())}&trackingId=${encodeURIComponent(trackingId)}`,
        host: this.env.platformDomain,
        headers: this.internalHeaders(),
      });
      return answer.status === 200 ? (answer.data?.origin ?? null) : null;
    } catch {
      return null;
    }
  }

  shop(shop: StorefrontShopContext, asking: ShopperRequest): Promise<PublicShop> {
    const shopper = sharedRequest(asking);
    return this.kept(
      `${shop.slug} shop`,
      async () => {
        const info = StorefrontApi.required(
          await this.call<PublicShop>(shop, shopper, 'GET', '/v1/shop'),
          'the shop',
        );
        this.lastShops.set(shop.slug, info);
        return info;
      },
      shopper.forEdge === true ? EDGE_FRAME_TTL_MS : SHELL_TTL_MS,
    );
  }

  /**
   * ONBOARDING-FLOW-DESIGN §7.6: the shop as it is this moment, for a seller's preview -- never the minute-old copy every
   * shopper's page shares, so a logo just uploaded shows at once (the shop-first tour's third step), and never kept.
   */
  async shopNow(shop: StorefrontShopContext, asking: ShopperRequest): Promise<PublicShop> {
    return StorefrontApi.required(
      await this.call<PublicShop>(shop, sharedRequest(asking), 'GET', '/v1/shop'),
      'the shop',
    );
  }

  /**
   * SB-12: the shop with its draft design, through a preview link. Never kept and never remembered as the shop's last
   * read: a draft is for the one who opened the link, not for every shopper. Null when the link has ended or names
   * another shop.
   */
  async shopPreview(
    shop: StorefrontShopContext,
    shopper: ShopperRequest,
    token: string,
  ): Promise<PublicShop | null> {
    const answer = await this.call<PublicShop>(
      shop,
      shopper,
      'GET',
      `/v1/shop?preview=${encodeURIComponent(token)}`,
    );
    if (answer.status === 404) return null;
    const info = StorefrontApi.required(answer, 'the shop');
    // ONBOARDING-FLOW-DESIGN §7.2: the design editor's preview, in a browser that is also the seller's shop preview,
    // shows the draft with the samples, as the preview itself does.
    return shopper.preview ? withSampleFacts(info, shopper.preview.samples) : info;
  }

  /**
   * ONBOARDING-FLOW-DESIGN §7.2: trades the dashboard's short link for this browser's preview token; null for a link
   * that has ended, names another shop or was signed out of. Never kept.
   */
  async openPreview(
    shop: StorefrontShopContext,
    shopper: ShopperRequest,
    link: string,
  ): Promise<PreviewToken | null> {
    const answer = await this.call<PreviewToken>(
      shop,
      sharedRequest(shopper),
      'POST',
      '/v1/shop/preview',
      { link },
    );
    return answer.status === 200 && answer.data ? answer.data : null;
  }

  /**
   * §7.2: what this browser's preview token opens in this shop, asked on each of its requests: the sample set it shows
   * (none once removed), or null when the token is no longer good -- ended, signed out of, another shop's, or its
   * person no longer one of the shop's. A busy server is a wait, as for any read.
   */
  async previewOf(
    shop: StorefrontShopContext,
    shopper: ShopperRequest,
    token: string,
  ): Promise<ShopperPreview | null> {
    const answer = await this.call<{ samples: string | null }>(
      shop,
      sharedRequest(shopper),
      'GET',
      '/v1/shop/preview',
      undefined,
      { [SAMPLE_PREVIEW_HEADER]: token },
    );
    throwIfBusy(answer, 'the preview');
    if (answer.status !== 200 || !answer.data) return null;
    return { token, samples: sampleSetOf(answer.data.samples) };
  }

  /** The shop as it was last read, for a page drawn while the server is too busy to read it again; null before any. */
  lastShop(slug: string): PublicShop | null {
    return this.lastShops.get(slug) ?? null;
  }

  /** The shop's visible categories; in a seller's preview (§7.2), the sample set's after them. */
  async categories(shop: StorefrontShopContext, asking: ShopperRequest): Promise<PublicCategory[]> {
    const own = await this.ownCategories(shop, sharedRequest(asking));
    const samples = asking.preview?.samples;
    return samples ? withSampleCategories(own, samples, asking.language) : own;
  }

  private ownCategories(
    shop: StorefrontShopContext,
    shopper: ShopperRequest,
  ): Promise<PublicCategory[]> {
    return this.kept(
      `${shop.slug} categories`,
      async () =>
        StorefrontApi.required(
          await this.call<{ categories: PublicCategory[] }>(
            shop,
            shopper,
            'GET',
            '/v1/catalogue/categories',
          ),
          'the categories',
        ).categories,
      shopper.forEdge === true ? EDGE_FRAME_TTL_MS : SHELL_TTL_MS,
    );
  }

  /** A page of the shop's products (PRD-09): a category's, a search's, only what is in stock, from a cursor. Null for
      a category the server no longer shows, as one hidden since the tree was read. In a seller's preview (§7.2), the
      sample set's after the shop's own (sample-catalogue.ts, sampleListPlan). */
  async products(
    shop: StorefrontShopContext,
    shopper: ShopperRequest,
    query: ProductQuery,
  ): Promise<ProductPage | null> {
    const samples = shopper.preview?.samples;
    if (!samples) return this.ownProducts(shop, shopper, query);
    const plan = sampleListPlan(samples, query, shopper.language, this.now());
    const answered =
      plan.server === null ? null : await this.ownProducts(shop, shopper, plan.server);
    return plan.page(answered);
  }

  private async ownProducts(
    shop: StorefrontShopContext,
    shopper: ShopperRequest,
    query: ProductQuery,
  ): Promise<ProductPage | null> {
    const suffix = productQueryString(query);
    const answer = await this.call<ProductPage>(
      shop,
      shopper,
      'GET',
      `/v1/catalogue/products${suffix === '' ? '' : `?${suffix}`}`,
    );
    if (answer.status === 404) return null;
    return StorefrontApi.required(answer, 'the products');
  }

  /** Load fix 3: the product lists a page draws, in one call to the storefront's own route rather than one each; in the
      order asked, each the page products() would answer, or null for a category the server no longer shows. Over
      STOREFRONT_CATALOGUE_LISTS_MAX they go in as few calls as that allows, side by side. */
  async productLists(
    shop: StorefrontShopContext,
    shopper: ShopperRequest,
    queries: readonly ProductQuery[],
  ): Promise<(ProductPage | null)[]> {
    const samples = shopper.preview?.samples;
    if (!samples) return this.ownLists(shop, shopper, queries);
    // §7.2: each list as products() draws it in a preview, the ones the server answers still asked in one call.
    const plans = queries.map((query) =>
      sampleListPlan(samples, query, shopper.language, this.now()),
    );
    const asked = plans.flatMap((plan) => (plan.server === null ? [] : [plan.server]));
    const answers = asked.length === 0 ? [] : await this.ownLists(shop, shopper, asked);
    let next = 0;
    return plans.map((plan) => {
      if (plan.server === null) return plan.page(null);
      const answered = answers[next] ?? null;
      next += 1;
      return plan.page(answered);
    });
  }

  private async ownLists(
    shop: StorefrontShopContext,
    shopper: ShopperRequest,
    queries: readonly ProductQuery[],
  ): Promise<(ProductPage | null)[]> {
    const calls: Promise<(ProductPage | null)[]>[] = [];
    for (let start = 0; start < queries.length; start += STOREFRONT_CATALOGUE_LISTS_MAX) {
      const part = queries.slice(start, start + STOREFRONT_CATALOGUE_LISTS_MAX);
      calls.push(
        this.call<{ lists: { page: ProductPage | null }[] }>(
          shop,
          shopper,
          'POST',
          '/v1/catalogue/lists',
          { queries: part.map(productQueryString) },
        ).then((answer) =>
          StorefrontApi.required(answer, 'the products').lists.map((list) => list.page),
        ),
      );
    }
    return (await Promise.all(calls)).flat();
  }

  /** A product by its link. An old link answers with the product under its current one, so the page redirects. */
  /** OFFERS-PLAN OF-8, OF-12: a running or ended offer by its link name; null for none (or one not started). */
  async offer(
    shop: StorefrontShopContext,
    shopper: ShopperRequest,
    slug: string,
  ): Promise<PublicOffer | null> {
    const answer = await this.call<PublicOffer>(
      shop,
      shopper,
      'GET',
      `/v1/catalogue/offers/${encodeURIComponent(slug)}`,
    );
    if (answer.status === 404) return null;
    return StorefrontApi.required(answer, 'the offer');
  }

  /** A product by its link: its ID, or a slug (current or old) from a link made before. In a seller's preview (§7.2) a
      sample's ID is its page; anywhere else it is asked of the server, which knows no such product. */
  async product(
    shop: StorefrontShopContext,
    shopper: ShopperRequest,
    link: string,
  ): Promise<ProductRead> {
    const samples = shopper.preview?.samples;
    const sample = samples ? sampleProduct(samples, link, shopper.language) : null;
    if (sample !== null) {
      return sample.id === link
        ? { kind: 'found', product: sample }
        : { kind: 'moved', id: sample.id };
    }
    const answer = await this.call<PublicProduct>(
      shop,
      shopper,
      'GET',
      `/v1/catalogue/products/${encodeURIComponent(link)}`,
    );
    if (answer.status === 404) return { kind: 'missing' };
    const product = StorefrontApi.required(answer, 'the product');
    return product.id === link ? { kind: 'found', product } : { kind: 'moved', id: product.id };
  }

  async locations(shop: StorefrontShopContext, shopper: ShopperRequest): Promise<Locations> {
    return StorefrontApi.required(
      await this.call<Locations>(shop, shopper, 'GET', '/v1/locations'),
      'the locations',
    );
  }

  /** The items as they stand now, and what delivering the ones that can be ordered would cost, inside or outside (or,
      with neither, across the shop's zones). Null when the server refuses the request itself. */
  async estimate(
    shop: StorefrontShopContext,
    shopper: ShopperRequest,
    body: { deliveryChoice?: DeliveryChoice; items: EstimateItem[] },
  ): Promise<DeliveryEstimate | null> {
    const answer = await this.call<DeliveryEstimate>(
      shop,
      shopper,
      'POST',
      '/v1/delivery-estimate',
      body,
    );
    if (answer.status === 422 || answer.status === 400) return null;
    return StorefrontApi.required(answer, 'the delivery estimate');
  }

  /** OPERATOR-CREATED-SHOPS-PLAN CS-11: one opening of a shop Lytro created, counted until its seller first signs in. */
  async opened(shop: StorefrontShopContext, shopper: ShopperRequest): Promise<void> {
    await this.call<{ ok: true }>(shop, shopper, 'POST', '/v1/shop/opened', {});
  }

  /**
   * VISIT-COUNTER-PLAN VC-1: one page view, or one Facebook preview, told to the server, which counts it in Redis.
   * Whether a link marker said the browser is the shop's own team or seller's (`self`); a refusal is no count.
   */
  async visit(
    shop: StorefrontShopContext,
    shopper: ShopperRequest,
    body: VisitBeaconInput,
  ): Promise<{ counted: boolean; self: boolean }> {
    const answer = await this.call<{ counted: boolean; self: boolean }>(
      shop,
      shopper,
      'POST',
      '/v1/shop/visits',
      body,
    );
    return answer.data ?? { counted: false, self: false };
  }

  /** MORE-ORDERS-PLAN MO-4: the order form as the shopper left it, for the seller's incomplete orders; never in the way. */
  async orderDraft(
    shop: StorefrontShopContext,
    shopper: ShopperRequest,
    body: OrderDraftInput,
  ): Promise<void> {
    await this.call<{ ok: boolean }>(shop, shopper, 'POST', '/v1/shop/order-drafts', body);
  }

  /** WAL-06, PAY-06: how a shopper may pay; none is what a checkout has when this can't be read, and the order says why. */
  async paymentMethods(
    shop: StorefrontShopContext,
    shopper: ShopperRequest,
  ): Promise<ShopperPaymentMethod[]> {
    const answer = await this.call<{ methods: ShopperPaymentMethod[] }>(
      shop,
      shopper,
      'GET',
      '/v1/payment-methods',
    );
    return (answer.data?.methods ?? []).map(({ method, kind, way }) => ({ method, kind, way }));
  }

  /** ORD-02, SFT-06: a shopper's order, once per key. The answer as it came: the page says what a refusal means. */
  placeOrder(
    shop: StorefrontShopContext,
    shopper: ShopperRequest,
    body: unknown,
    idempotencyKey: string,
    adHeaders: Record<string, string> = {},
  ): Promise<ServerAnswer<PlacedOrder>> {
    return this.call<PlacedOrder>(shop, shopper, 'POST', '/v1/orders', body, {
      ...adHeaders,
      'idempotency-key': idempotencyKey,
    });
  }

  /** MO-1: a shopper's AddToCart or InitiateCheckout, for the server to copy to the shop's Meta pixel. */
  async metaEvent(
    shop: StorefrontShopContext,
    shopper: ShopperRequest,
    body: unknown,
    adHeaders: Record<string, string>,
  ): Promise<number> {
    const answer = await this.call<{ ok: true }>(
      shop,
      shopper,
      'POST',
      '/v1/shop/meta-events',
      body,
      adHeaders,
    );
    return answer.status;
  }

  /** ORD-17, SFT-08: the order with this tracking ID, in any case. */
  async track(
    shop: StorefrontShopContext,
    shopper: ShopperRequest,
    trackingId: string,
  ): Promise<TrackingRead> {
    const answer = await this.call<TrackedOrder>(
      shop,
      shopper,
      'GET',
      `/v1/track/${encodeURIComponent(trackingId)}`,
    );
    if (answer.status === 404) return { kind: 'missing' };
    // Too many looks: tracking says so in its own words (`e48BusyP`); a busy server (503) is the busy page's.
    if (answer.status === 429) {
      return { kind: 'busy', retryAfter: retryAfterSeconds(answer.retryAfter) };
    }
    return { kind: 'found', order: StorefrontApi.required(answer, 'the order') };
  }

  /** CUS-03 to CUS-06, ORD-18: one call on the shopper's account, under their sign-in once there is one. The answer as
      it came: the page says what a refusal means. */
  shopperCall<T>(
    shop: StorefrontShopContext,
    shopper: ShopperRequest,
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    path: string,
    token: string | null,
    body?: unknown,
  ): Promise<ServerAnswer<T>> {
    return this.call<T>(
      shop,
      shopper,
      method,
      `/v1/shopper/${path}`,
      body,
      token === null ? {} : { 'x-shopper-token': token },
    );
  }

  /** One shared read per key, held up to `maxAgeMs` (a minute; a page for the edge takes one under EDGE_FRAME_TTL_MS)
      and kept for the pages after it; a failed read is not kept, so the next page asks again. */
  private kept<T>(key: string, read: () => Promise<T>, maxAgeMs = SHELL_TTL_MS): Promise<T> {
    const held = this.shells.get(key);
    if (held && this.now() - held.at < maxAgeMs) return held.read as Promise<T>;
    const reading = read();
    this.shells.set(key, { at: this.now(), read: reading });
    reading.catch(() => {
      if (this.shells.get(key)?.read === reading) this.shells.delete(key);
    });
    return reading;
  }

  private call<T>(
    shop: StorefrontShopContext,
    shopper: ShopperRequest,
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    path: string,
    body?: unknown,
    extra: Record<string, string> = {},
  ): Promise<ServerAnswer<T>> {
    const headers: Record<string, string> = {
      // ONBOARDING-FLOW-DESIGN §7.2: whose preview a call is for, so the server prices and orders its samples.
      ...(shopper.preview ? { [SAMPLE_PREVIEW_HEADER]: shopper.preview.token } : {}),
      ...extra,
      ...this.edgeHeaders(shopper),
      authorization: `Bearer ${shop.key}`,
      origin: shop.origin,
      'accept-language': shopper.language,
    };
    return this.server.send<T>({
      method,
      path,
      host: `api.${this.env.platformDomain}`,
      headers,
      body,
    });
  }

  private internalHeaders(): Record<string, string> {
    const headers: Record<string, string> = {};
    if (this.env.edgeSecret) headers['x-lytronix-edge-secret'] = this.env.edgeSecret;
    if (this.env.storefrontSecret) headers['x-lytro-storefront'] = this.env.storefrontSecret;
    return headers;
  }

  /** The edge secret, and with it the shopper's address: the server trusts a forwarded address only from a caller
      holding the secret (D14), so each shopper is limited as themself, never all as the storefront. With the
      storefront's own secret, which the edge never adds, the shopper's mark too (RTE-06 as amended): the server then
      counts the shopper alone, and their address only against a backstop, so phones behind one mobile network's
      address aren't held together. */
  private edgeHeaders(shopper: ShopperRequest): Record<string, string> {
    const headers: Record<string, string> = {};
    if (this.env.edgeSecret) {
      headers['x-lytronix-edge-secret'] = this.env.edgeSecret;
      if (shopper.clientAddress) headers[this.env.clientIpHeader] = shopper.clientAddress;
    }
    if (this.env.storefrontSecret) {
      headers['x-lytro-storefront'] = this.env.storefrontSecret;
      headers[VISITOR_HEADER] = shopper.visitor;
    }
    return headers;
  }

  private static required<T>(answer: ServerAnswer<T>, what: string): T {
    if (answer.status >= 200 && answer.status < 300 && answer.data !== null) return answer.data;
    throwIfBusy(answer, what);
    throw new Error(
      `the server did not give ${what} (status ${String(answer.status)}${answer.code ? `, ${answer.code}` : ''})`,
    );
  }
}

/** A list request's query string, its parameters in one order, so equal requests read alike (CCH-03). */
export function productQueryString(query: ProductQuery): string {
  const search = new URLSearchParams();
  if (query.category) search.set('category', query.category);
  if (query.search) search.set('search', query.search);
  if (query.sort) search.set('sort', query.sort);
  if (query.inStock) search.set('inStock', 'true');
  if (query.onSale) search.set('onSale', 'true');
  if (query.productIds && query.productIds.length > 0) {
    search.set('productIds', query.productIds.join(','));
  }
  if (query.designs) search.set('designs', 'true');
  if (query.offer) search.set('offer', query.offer);
  if (query.cursor) search.set('cursor', query.cursor);
  if (query.limit) search.set('limit', String(query.limit));
  return search.toString();
}
