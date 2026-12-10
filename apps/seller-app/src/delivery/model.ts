/**
 * Delivery's shapes (E1: F-28), as the dashboard reads them (apps/dashboard/src/types/delivery.ts; the server's
 * `ZoneView`, DLV-01…DLV-07, RAT-14).
 */

/** A name the server gives in both languages (the home area, a zone's label). */
export interface Bilingual {
  en: string;
  bn: string;
}

/** A thana of the canonical list (CUS-08), with the city area it sits in, if any. */
export interface Thana {
  id: number;
  nameEn: string;
  nameBn: string;
  cityCode: string | null;
}

export interface City {
  code: string;
  nameEn: string;
  nameBn: string;
}

export interface Zilla {
  id: number;
  nameEn: string;
  nameBn: string;
  thanas: Thana[];
}

/** GET /locations (CUS-08): the 11 city areas and the 64 zillas, each with its thanas; the same for every shop. */
export interface Locations {
  cities: City[];
  zillas: Zilla[];
}

/** A zone's areas as sent (DLV-01): zillas, city areas and thanas by their ids. */
export interface AreasInput {
  cityCodes: string[];
  zillaIds: number[];
  locationIds: number[];
}

/** A zone's areas as read, each named in both languages. */
export interface ZoneAreasView {
  zillas: { id: number; nameEn: string; nameBn: string }[];
  cities: City[];
  thanas: (Thana & { zillaId: number })[];
}

export type HomeAreaKind = 'city' | 'zilla' | 'thanas';

/** One zone (DLV-01, DLV-05, DLV-06). */
export interface DeliveryZone {
  id: string;
  /** The shop's own name; null while a fixed zone follows the home area. */
  name: string | null;
  /** What to show: the shop's name, or "ঢাকা সিটির ভেতরে" built from the home area. */
  label: Bilingual;
  charge: string;
  isHome: boolean;
  isFallback: boolean;
  /** DLV-06: a zone the shop does not deliver to. */
  noDelivery: boolean;
  areas: ZoneAreasView;
}

/** GET /delivery-zones (DLV-05): the home area, every zone, the most there may be, and the extra charge per kg. */
export interface DeliverySettings {
  homeArea: { kind: HomeAreaKind; label: Bilingual };
  zones: DeliveryZone[];
  maxZones: number;
  /** RAT-14: over each zone's charge, for weight-adjusted products. */
  extraDeliveryChargePerKg: string;
}

/** GET /delivery-zones/resolve (DLV-02): the zone a thana falls in, and which of its areas put it there. */
export interface ResolvedZone {
  location: Thana & { zillaId: number };
  matchedBy: 'thana' | 'city' | 'zilla' | 'fallback';
  zone: DeliveryZone;
}

/** DLV-07: a product whose delivery limit still names a zone being deleted; an archived one still holds it. */
export interface ZoneHolder {
  id: string;
  name: string;
  archived: boolean;
}

/** One area of a zone (DLV-01): a city area by its code, a zilla or a thana by its id. */
export type AreaRef =
  { kind: 'city'; code: string } | { kind: 'zilla'; id: number } | { kind: 'thana'; id: number };

/** A home area of one city or one zilla (the shop's own thanas are AreaRefs). */
export type HomeArea = { kind: 'city'; code: string } | { kind: 'zilla'; id: number };

/** A zone's details as sent; a null name puts a fixed zone back on its automatic name. */
export interface ZoneChange {
  name?: string | null;
  charge?: number;
  noDelivery?: boolean;
}

/** POST /delivery-zones's body. */
export interface NewZone {
  name: string;
  charge: number;
  noDelivery: boolean;
  areas: AreasInput;
}
