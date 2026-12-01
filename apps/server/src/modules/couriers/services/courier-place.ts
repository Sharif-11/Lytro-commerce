import type { CourierPlace } from '../ports/courier-adapter';

// ONBOARDING-FLOW-DESIGN §7.2: a courier with its own cities and zones (Pathao) names a parcel's destination by three of its
// ids. A parcel keeps the courier's area in its one area column (D6-5), so these three are kept there as "city/zone/area";
// RedX's area is its one id, which never holds a slash.
const SEPARATOR = '/';
const PLACE_CODE = /^(\d+)\/(\d+)\/(\d+)$/;

/** The place as a parcel keeps it. */
export function placeCodeOf(place: CourierPlace): string {
  return [place.cityId, place.zoneId, place.areaId].join(SEPARATOR);
}

/** A kept place read back; null for an area that is one id. */
export function placeOfCode(code: string): CourierPlace | null {
  const found = PLACE_CODE.exec(code);
  if (!found) return null;
  const [, cityId = '', zoneId = '', areaId = ''] = found;
  return { cityId, zoneId, areaId };
}
