import type { ImageView } from '../catalogue/model';

/**
 * What the offers' screens (C2: D-26, D-27) read from the dashboard's API, the fields they use. Each mirrors the
 * dashboard's own type (apps/dashboard/src/types/offers.ts), the server's response being the source.
 */

/** OF-14: made ready (not started), running, or ended. */
export type OfferState = 'waiting' | 'running' | 'ended';

/** OF-2: a percent of each size's price today, or the same taka off each. */
export type OfferCutKind = 'percent' | 'taka' | 'free_delivery';

/** QUANTITY-DISCOUNT-DESIGN OD-7: a free delivery offer's cut has no amount (0 here). */
export interface OfferCut {
  kind: OfferCutKind;
  amount: number;
}

/** A low and high price across the sizes something covers. */
export interface PriceSpan {
  low: string;
  high: string;
}

/** OF-7, OF-16: the other offer that already holds a product or design. */
export interface OfferHolder {
  offerId: string;
  name: string;
}

/** An offer as the Offers list shows it (GET /offers). */
export interface OfferSummary {
  id: string;
  name: string;
  slug: string;
  state: OfferState;
  cut: OfferCut;
  products: number;
  designs: number;
  startedAt: string | null;
  endedAt: string | null;
  createdAt: string;
  /** QUANTITY-DISCOUNT-DESIGN OD-1, OD-6, OD-8, OD-9 (absent from an older server). */
  startsAt?: string | null;
  endsAt?: string | null;
  inSaleList?: boolean;
  minOrder?: string | null;
  wholeShop?: boolean;
  /** OD-5: the products left out when it started by itself, by name. */
  leftOut?: string[];
}

/** OF-2, OF-9, OF-10: a product or one of its designs in an offer, with its prices. */
export interface OfferItem {
  productId: string;
  designId: string | null;
  name: string;
  designName: string | null;
  designNumber: number | null;
  designCount: number;
  image: ImageView | null;
  active: boolean;
  stockState: string;
  price: PriceSpan | null;
  was: PriceSpan | null;
  offer: PriceSpan | null;
  belowOne: boolean;
  heldBy: OfferHolder | null;
}

/** GET /offers/:id: an offer and its products, with their prices. */
export interface Offer extends OfferSummary {
  items: OfferItem[];
}

/** OF-25: a design in the picker. */
export interface OfferPickDesign {
  designId: string;
  name: string;
  number: number;
  image: ImageView | null;
  price: string | null;
  heldBy: OfferHolder | null;
}

/** OF-25: a product in the picker. */
export interface OfferPickProduct {
  productId: string;
  name: string;
  image: ImageView | null;
  price: PriceSpan | null;
  regularPrice: string | null;
  active: boolean;
  stockState: string;
  isCombo: boolean;
  heldBy: OfferHolder | null;
  designs: OfferPickDesign[];
}

/** GET /offers/pickable: a page of the picker's products. */
export interface OfferPickPage {
  products: OfferPickProduct[];
  more: boolean;
}

/** What an offer holds as the requests send it: a product whole (`designId` null) or one of its designs. */
export interface OfferPick {
  productId: string;
  designId: string | null;
}
