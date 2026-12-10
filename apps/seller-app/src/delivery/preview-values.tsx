import { HubContext } from '../hub/hub-context';
import { PREVIEW_HUB } from '../hub/preview-hub';
import type { DeliverySettings, DeliveryZone, Locations, ZoneAreasView } from './model';
import { DeliveryBody } from './screens/delivery';

const nothing = (): void => undefined;

const NO_AREAS: ZoneAreasView = { cities: [], zillas: [], thanas: [] };

const DHAKA_CITY = { code: 'dhaka', nameEn: 'Dhaka city', nameBn: 'ঢাকা সিটি' };

/** Savar's and Gazipur's six thanas, the sketch's third zone ("6টি থানা"). */
const SIX_THANAS: ZoneAreasView['thanas'] = (
  [
    [301, 'Savar', 'সাভার', 26],
    [302, 'Ashulia', 'আশুলিয়া', 26],
    [303, 'Dhamrai', 'ধামরাই', 26],
    [304, 'Gazipur Sadar', 'গাজীপুর সদর', 33],
    [305, 'Tongi', 'টঙ্গী', 33],
    [306, 'Kaliakair', 'কালিয়াকৈর', 33],
  ] as const
).map(([id, nameEn, nameBn, zillaId]) => ({ id, nameEn, nameBn, cityCode: null, zillaId }));

function zone(
  id: string,
  name: string,
  charge: string,
  areas: ZoneAreasView,
  extra: Partial<DeliveryZone> = {},
): DeliveryZone {
  return {
    id,
    name,
    label: { bn: name, en: name },
    charge,
    isHome: false,
    isFallback: false,
    noDelivery: false,
    areas,
    ...extra,
  };
}

/** F-28's shop: Dhaka city at home, the sketch's three zones by the names the shop gave them, ৳20 a kg. */
const SETTINGS: DeliverySettings = {
  homeArea: { kind: 'city', label: { bn: 'ঢাকা সিটি', en: 'Dhaka city' } },
  zones: [
    zone('z-home', 'ঢাকার ভেতরে', '70.00', { ...NO_AREAS, cities: [DHAKA_CITY] }, { isHome: true }),
    zone('z-out', 'ঢাকার বাইরে', '130.00', NO_AREAS, { isFallback: true }),
    zone('z-savar', 'সাভার ও গাজীপুর', '100.00', { ...NO_AREAS, thanas: SIX_THANAS }),
  ],
  maxZones: 20,
  extraDeliveryChargePerKg: '20.00',
};

const LOCATIONS: Locations = { cities: [DHAKA_CITY], zillas: [] };

/** F-28 with the sketch's values (LYTRO_PREVIEW builds only). */
export function DeliveryPreview(): React.JSX.Element {
  return (
    <HubContext.Provider value={PREVIEW_HUB}>
      <DeliveryBody
        settings={SETTINGS}
        locations={LOCATIONS}
        manage
        check={null}
        checkFailure={null}
        onHomeArea={nothing}
        onZone={nothing}
        onAdd={nothing}
        onPerKg={nothing}
        onCheck={nothing}
      />
    </HubContext.Provider>
  );
}
