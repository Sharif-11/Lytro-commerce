import { currentLanguage } from '../i18n';
import type { Viewer } from '../hub/model';
import type {
  AreaRef,
  AreasInput,
  Bilingual,
  DeliverySettings,
  DeliveryZone,
  HomeArea,
  HomeAreaKind,
  Locations,
  NewZone,
  ResolvedZone,
  Thana,
  ZoneAreasView,
  ZoneChange,
  ZoneHolder,
  Zilla,
} from './model';
import { dw } from './words';

/**
 * Delivery's rules (E1: F-28), the dashboard's own (apps/dashboard/src/views/delivery: index, areas.ts, zone-sheet,
 * home-area-sheet, delivery-words; set-up/home-areas.ts), kept free of React Native so they are tested alone.
 */

/** A typed charge: a whole or two-decimal amount of taka. */
const CHARGE = /^\d+(\.\d{1,2})?$/;

export function chargeValid(typed: string): boolean {
  return CHARGE.test(typed.trim());
}

/** A saved charge as its field starts ("70.00" → "70"). */
export function chargeField(charge: string): string {
  return String(Number(charge));
}

/**
 * STF-11 as the web's Delivery: changing it is settings:manage's (the owner holds every permission); anyone who may read
 * the products sees the values, and Check an address works for them too.
 */
export function canManage(viewer: Viewer): boolean {
  return viewer.isOwner || viewer.permissions.includes('settings:manage');
}

const bn = (): boolean => currentLanguage() === 'bn';

/** A place by its name in the app's language. */
export function named(each: { nameEn: string; nameBn: string }): string {
  return bn() ? each.nameBn : each.nameEn;
}

/** A name the server gives in both languages. */
export function label(each: Bilingual): string {
  return bn() ? each.bn : each.en;
}

/** A zone's name: the shop's own, or the one the server built from the home area. */
export function zoneName(zone: DeliveryZone): string {
  return label(zone.label);
}

// ---------------------------------------------------------------- areas (the web's areas.ts)

/** An area's key, the same for the same area. */
export function areaKey(ref: AreaRef): string {
  return ref.kind === 'city'
    ? `c:${ref.code}`
    : `${ref.kind === 'zilla' ? 'z' : 't'}:${String(ref.id)}`;
}

/** A zone's areas as refs: cities, then districts, then thanas. */
export function refsOf(areas: ZoneAreasView): AreaRef[] {
  return [
    ...areas.cities.map((city): AreaRef => ({ kind: 'city', code: city.code })),
    ...areas.zillas.map((zilla): AreaRef => ({ kind: 'zilla', id: zilla.id })),
    ...areas.thanas.map((thana): AreaRef => ({ kind: 'thana', id: thana.id })),
  ];
}

/** The areas as a write sends them. */
export function inputOf(refs: readonly AreaRef[]): AreasInput {
  return {
    cityCodes: refs.flatMap((ref) => (ref.kind === 'city' ? [ref.code] : [])),
    zillaIds: refs.flatMap((ref) => (ref.kind === 'zilla' ? [ref.id] : [])),
    locationIds: refs.flatMap((ref) => (ref.kind === 'thana' ? [ref.id] : [])),
  };
}

/** The same areas, in any order. */
export function sameRefs(a: readonly AreaRef[], b: readonly AreaRef[]): boolean {
  return (
    a.length === b.length && a.every((ref) => b.some((other) => areaKey(other) === areaKey(ref)))
  );
}

export function hasRef(list: readonly AreaRef[], ref: AreaRef): boolean {
  return list.some((each) => areaKey(each) === areaKey(ref));
}

/** A thana of the canonical list with the zilla it is in. */
export function thanaOf(locations: Locations, id: number): { thana: Thana; zilla: Zilla } | null {
  for (const zilla of locations.zillas) {
    const thana = zilla.thanas.find((each) => each.id === id);
    if (thana) return { thana, zilla };
  }
  return null;
}

/** DLV-02: the zone that holds exactly this area, other than the one being edited; an area sits in one zone only. */
export function holderOf(
  settings: DeliverySettings,
  ref: AreaRef,
  exceptZoneId: string | null,
): DeliveryZone | null {
  return (
    settings.zones.find(
      (zone) =>
        zone.id !== exceptZoneId && refsOf(zone.areas).some((own) => areaKey(own) === areaKey(ref)),
    ) ?? null
  );
}

/**
 * DLV-02: the zone a thana falls in today by its city or its district, when no zone names the thana itself; picked
 * into another zone, it moves from there (a thana beats its city, a city its district).
 */
export function coverOf(
  settings: DeliverySettings,
  locations: Locations,
  thanaId: number,
  exceptZoneId: string | null,
): { zone: DeliveryZone; by: 'city' | 'zilla' } | null {
  const found = thanaOf(locations, thanaId);
  if (!found) return null;
  const cityCode = found.thana.cityCode;
  if (cityCode !== null) {
    const byCity = holderOf(settings, { kind: 'city', code: cityCode }, exceptZoneId);
    if (byCity) return { zone: byCity, by: 'city' };
  }
  const byZilla = holderOf(settings, { kind: 'zilla', id: found.zilla.id }, exceptZoneId);
  return byZilla ? { zone: byZilla, by: 'zilla' } : null;
}

/** Words that match a typed search, in either language, ignoring case. */
export function matches(typed: string, ...names: string[]): boolean {
  const query = typed.trim().toLowerCase();
  return query === '' || names.some((name) => name.toLowerCase().includes(query));
}

/** An area as a chip names it: "ঢাকা সিটি", "গাজীপুর জেলা", "বনানী". */
export function areaName(locations: Locations, ref: AreaRef): string {
  if (ref.kind === 'city') {
    const city = locations.cities.find((each) => each.code === ref.code);
    return city ? named(city) : ref.code;
  }
  if (ref.kind === 'zilla') {
    const zilla = locations.zillas.find((each) => each.id === ref.id);
    return zilla ? dw('districtName', { name: named(zilla) }) : '';
  }
  const found = thanaOf(locations, ref.id);
  return found ? named(found.thana) : '';
}

/** A thana as Check an address writes it: "ঢাকা · মিরপুর". */
export function districtAndThana(locations: Locations, id: number): string {
  const found = thanaOf(locations, id);
  return found ? `${named(found.zilla)} · ${named(found.thana)}` : '';
}

/** Why an address fell in its zone (Check an address). */
export function matchedText(by: ResolvedZone['matchedBy']): string {
  return dw(
    by === 'thana'
      ? 'matchedThana'
      : by === 'city'
        ? 'matchedCity'
        : by === 'zilla'
          ? 'matchedDistrict'
          : 'matchedElse',
  );
}

/** Check an address's answer in one line: "ঢাকার ভেতরে · ৳70 · সিটি ধরে মিলেছে"; a zone with no delivery says so. */
export function resolvedLine(resolved: ResolvedZone, taka: (amount: string) => string): string {
  return resolved.zone.noDelivery
    ? [zoneName(resolved.zone), dw('noDelivery'), matchedText(resolved.matchedBy)].join(' · ')
    : [zoneName(resolved.zone), taka(resolved.zone.charge), matchedText(resolved.matchedBy)].join(
        ' · ',
      );
}

/**
 * A fixed zone's automatic name for a home area named `area`, built the way the server builds it (zone-labels.ts):
 * "ঢাকা সিটির ভেতরে", "মিরপুর ও পল্লবী এলাকার বাইরে", "Inside Dhaka city".
 */
export function automaticName(
  kind: HomeAreaKind,
  area: string,
  place: 'inside' | 'outside',
): string {
  if (!bn()) return `${place === 'inside' ? 'Inside' : 'Outside'} ${area}`;
  const of = kind === 'thanas' ? `${area} এলাকার` : `${area}র`;
  return `${of} ${place === 'inside' ? 'ভেতরে' : 'বাইরে'}`;
}

/** The shop's own thanas as one name, as the server lists them: "মিরপুর, পল্লবী ও আরও 1টি". */
export function listed(names: readonly string[]): string {
  const and = bn() ? 'ও' : 'and';
  if (names.length <= 2) return names.join(` ${and} `);
  const more = names.length - 2;
  return `${names.slice(0, 2).join(', ')} ${and} ${bn() ? `আরও ${String(more)}টি` : `${String(more)} more`}`;
}

// ---------------------------------------------------------------- the page's rows

/** The zones as the page lists them: the home zone, the one outside it, then the shop's own in the server's order. */
export function zonesInOrder(settings: DeliverySettings): DeliveryZone[] {
  const home = settings.zones.filter((zone) => zone.isHome);
  const fallback = settings.zones.filter((zone) => zone.isFallback);
  const own = settings.zones.filter((zone) => !zone.isHome && !zone.isFallback);
  return [...home, ...fallback, ...own];
}

/** The shop's own zones (not the two fixed ones). */
export function ownZones(settings: DeliverySettings): DeliveryZone[] {
  return settings.zones.filter((zone) => !zone.isHome && !zone.isFallback);
}

/** A zone's areas in one line, as the web's row shows them: "চট্টগ্রাম সিটি · সিলেট সিটি". */
export function areasLine(areas: ZoneAreasView): string {
  return [...areas.cities.map(named), ...areas.zillas.map(named), ...areas.thanas.map(named)].join(
    ' · ',
  );
}

/**
 * A zone's areas under its name on a phone: up to two by name, as the web's line; more are counted by kind (the
 * sketch's "6টি থানা"), so the line never runs off the row.
 */
export function areasSummary(areas: ZoneAreasView): string {
  const total = areas.cities.length + areas.zillas.length + areas.thanas.length;
  if (total <= 2) return areasLine(areas);
  const part = (
    n: number,
    one: 'citiesOne' | 'zillasOne' | 'thanasOne',
    many: 'citiesN' | 'zillasN' | 'thanasN',
  ) => (n === 0 ? [] : [dw(n === 1 ? one : many, { n })]);
  return [
    ...part(areas.cities.length, 'citiesOne', 'citiesN'),
    ...part(areas.zillas.length, 'zillasOne', 'zillasN'),
    ...part(areas.thanas.length, 'thanasOne', 'thanasN'),
  ].join(' · ');
}

/** The home area as one phrase from the home zone's areas: "ঢাকা সিটি", "গাজীপুর জেলা", "মিরপুর ও পল্লবী". */
export function homePhrase(kind: HomeAreaKind, areas: ZoneAreasView): string {
  if (kind === 'city') {
    const city = areas.cities[0];
    return city ? named(city) : '';
  }
  if (kind === 'zilla') {
    const zilla = areas.zillas[0];
    return zilla ? dw('districtName', { name: named(zilla) }) : '';
  }
  return listed(areas.thanas.map(named));
}

/**
 * The line under a zone's name (F-28): the home zone's whole area ("ঢাকা সিটির সব থানা", or its thanas by name), the
 * outside zone's "বাকি সব জেলা", and a zone of the shop's own its areas.
 */
export function zoneLine(zone: DeliveryZone, settings: DeliverySettings): string {
  if (zone.isHome) {
    const phrase = homePhrase(settings.homeArea.kind, zone.areas);
    if (phrase === '') return '';
    return settings.homeArea.kind === 'thanas' ? phrase : dw('homeLine', { area: phrase });
  }
  if (zone.isFallback) return dw('fallbackLine');
  return areasSummary(zone.areas);
}

/** Whether another zone may be added (DLV-01: up to maxZones, the two fixed ones counted). */
export function canAddZone(settings: DeliverySettings): boolean {
  return settings.zones.length < settings.maxZones;
}

// ---------------------------------------------------------------- a zone's sheet

/** What a zone's sheet holds while it is typed in. */
export interface ZoneTyped {
  name: string;
  charge: string;
  noDelivery: boolean;
}

/** The areas being picked that another zone holds exactly: named and red, to be removed here before Save (DLV-02). */
export function takenAreas(
  settings: DeliverySettings,
  refs: readonly AreaRef[],
  zoneId: string | null,
): { ref: AreaRef; holder: DeliveryZone }[] {
  return refs.flatMap((ref) => {
    const holder = holderOf(settings, ref, zoneId);
    return holder ? [{ ref, holder }] : [];
  });
}

/** A thana added here that another zone covers by its city or district moves to this zone (said under the chips). */
export function movingAreas(
  settings: DeliverySettings,
  locations: Locations,
  refs: readonly AreaRef[],
  saved: readonly AreaRef[],
  zoneId: string | null,
): { ref: AreaRef; zone: DeliveryZone }[] {
  return refs.flatMap((ref) => {
    if (ref.kind !== 'thana' || hasRef(saved, ref)) return [];
    const cover = coverOf(settings, locations, ref.id, zoneId);
    return cover ? [{ ref, zone: cover.zone }] : [];
  });
}

/** Save is on once the zone has a name, a charge, an area, and no area another zone holds. */
export function zoneReady(
  typed: ZoneTyped,
  refs: readonly AreaRef[],
  taken: readonly unknown[],
): boolean {
  return (
    typed.name.trim() !== '' && chargeValid(typed.charge) && refs.length > 0 && taken.length === 0
  );
}

/** POST /delivery-zones's body for a new zone. */
export function newZoneBody(typed: ZoneTyped, refs: readonly AreaRef[]): NewZone {
  return {
    name: typed.name.trim(),
    charge: Number(typed.charge),
    noDelivery: typed.noDelivery,
    areas: inputOf(refs),
  };
}

/** PATCH /delivery-zones/:id's body for a saved zone of the shop's own: only what changed. */
export function zoneChange(zone: DeliveryZone, typed: ZoneTyped): ZoneChange {
  return {
    ...(typed.name.trim() === zone.name ? {} : { name: typed.name.trim() }),
    ...(Number(typed.charge) === Number(zone.charge) ? {} : { charge: Number(typed.charge) }),
    ...(typed.noDelivery === zone.noDelivery ? {} : { noDelivery: typed.noDelivery }),
  };
}

/**
 * A fixed zone's change (the web's homeChange and fallbackChange): its name (null back to the automatic one), its
 * charge, and for the zone outside, no delivery. Only what changed.
 */
export function fixedChange(
  zone: DeliveryZone,
  typed: { name: string | null; charge: string; noDelivery: boolean },
): ZoneChange {
  const name = typed.name === null || typed.name.trim() === '' ? null : typed.name.trim();
  return {
    ...(Number(typed.charge) === Number(zone.charge) ? {} : { charge: Number(typed.charge) }),
    ...(zone.isFallback && typed.noDelivery !== zone.noDelivery
      ? { noDelivery: typed.noDelivery }
      : {}),
    ...(name === zone.name ? {} : { name }),
  };
}

/** DLV-07: the products a refused delete names, when the refusal is that the zone is still in use. */
export function holdersOf(
  code: string | null,
  details: Record<string, unknown>,
): ZoneHolder[] | null {
  if (code !== 'conflict') return null;
  const products = details.products;
  return Array.isArray(products) && products.length > 0 ? (products as ZoneHolder[]) : null;
}

/** RAT-14: the per-kg charge to send, or null when it is what the shop has (or not a charge). */
export function perKgChange(typed: string, settings: DeliverySettings): number | null {
  if (!chargeValid(typed)) return null;
  return Number(typed) === Number(settings.extraDeliveryChargePerKg) ? null : Number(typed);
}

// ---------------------------------------------------------------- the home area (the web's set-up/home-areas.ts)

/** The area every shop starts with (the server's default zones, DLV-01). */
export const DEFAULT_HOME_AREA: HomeArea = { kind: 'city', code: 'dhaka' };

// The prototype's eight chips: the five largest city areas, then three busy districts near them.
const FEATURED_CITIES = ['dhaka', 'chattogram', 'sylhet', 'khulna', 'rajshahi'];
const FEATURED_ZILLAS = ['gazipur', 'narayanganj', 'cumilla'];

export function sameArea(a: HomeArea, b: HomeArea): boolean {
  return a.kind === 'city'
    ? b.kind === 'city' && a.code === b.code
    : b.kind === 'zilla' && a.id === b.id;
}

/** The chips before any search, in the prototype's order. */
export function featuredAreas(locations: Locations): HomeArea[] {
  const cities = FEATURED_CITIES.filter((code) =>
    locations.cities.some((city) => city.code === code),
  ).map((code): HomeArea => ({ kind: 'city', code }));
  const zillas = FEATURED_ZILLAS.flatMap((name): HomeArea[] => {
    const zilla = locations.zillas.find((each) => each.nameEn.toLowerCase() === name);
    return zilla ? [{ kind: 'zilla', id: zilla.id }] : [];
  });
  return [...cities, ...zillas];
}

/** A chip's area as a ref, for its name. */
export function homeRef(area: HomeArea): AreaRef {
  return area.kind === 'city' ? area : { kind: 'zilla', id: area.id };
}

/** The city or district the home zone holds today (Dhaka city when it holds neither). */
export function savedHomeArea(settings: DeliverySettings): HomeArea {
  const home = settings.zones.find((zone) => zone.isHome);
  const city = home?.areas.cities[0];
  const zilla = home?.areas.zillas[0];
  return city
    ? { kind: 'city', code: city.code }
    : zilla
      ? { kind: 'zilla', id: zilla.id }
      : DEFAULT_HOME_AREA;
}

/** The thanas the home zone holds today (a home area of the shop's own thanas). */
export function savedThanas(settings: DeliverySettings): AreaRef[] {
  const home = settings.zones.find((zone) => zone.isHome);
  return home ? refsOf(home.areas).filter((ref) => ref.kind === 'thana') : [];
}

/** The chip kind a home-area kind picks from: a city for 'city' and 'thanas', a zilla for 'zilla'. */
function chipKind(kind: HomeAreaKind): HomeArea['kind'] {
  return kind === 'zilla' ? 'zilla' : 'city';
}

/** The chips shown for a kind: the featured ones, and the area chosen by a search when it isn't among them. */
export function homeChips(locations: Locations, kind: HomeAreaKind, area: HomeArea): HomeArea[] {
  const featured = featuredAreas(locations).filter((each) => each.kind === chipKind(kind));
  return featured.some((each) => sameArea(each, area)) || area.kind !== chipKind(kind)
    ? featured
    : [...featured, area];
}

/** Save is on once the home area changed and is whole (a city, a district, or at least one thana). */
export function homeAreaReady(
  settings: DeliverySettings,
  kind: HomeAreaKind,
  area: HomeArea,
  thanas: readonly AreaRef[],
): boolean {
  const changed =
    kind !== settings.homeArea.kind ||
    (kind === 'thanas'
      ? !sameRefs(thanas, savedThanas(settings))
      : !sameArea(area, savedHomeArea(settings)));
  return changed && (kind === 'thanas' ? thanas.length > 0 : area.kind === chipKind(kind));
}

/** PUT /delivery-zones/home-area's areas: one city, one zilla, or the shop's own thanas. */
export function homeAreaBody(
  kind: HomeAreaKind,
  area: HomeArea,
  thanas: readonly AreaRef[],
): AreasInput {
  if (kind === 'thanas') return inputOf(thanas);
  return area.kind === 'city'
    ? { cityCodes: [area.code], zillaIds: [], locationIds: [] }
    : { cityCodes: [], zillaIds: [area.id], locationIds: [] };
}

/** The home area's name as the sheet's preview reads it, for the kind picked. */
export function chosenHomeName(
  locations: Locations,
  kind: HomeAreaKind,
  area: HomeArea,
  thanas: readonly AreaRef[],
): string {
  if (kind === 'thanas') return listed(thanas.map((ref) => areaName(locations, ref)));
  return area.kind === chipKind(kind) ? areaName(locations, homeRef(area)) : '';
}
