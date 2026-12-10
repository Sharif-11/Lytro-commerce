import { describe, expect, it, vi } from 'vitest';

// The words read the app's language from i18n.ts, which reaches Expo's storage; the tests read Bangla.
vi.mock('../src/i18n', () => ({ currentLanguage: () => 'bn' }));

const rules = await import('../src/delivery/rules');
type DeliverySettings = import('../src/delivery/model').DeliverySettings;
type DeliveryZone = import('../src/delivery/model').DeliveryZone;
type Locations = import('../src/delivery/model').Locations;
type ZoneAreasView = import('../src/delivery/model').ZoneAreasView;
type AreaRef = import('../src/delivery/model').AreaRef;

const NONE: ZoneAreasView = { cities: [], zillas: [], thanas: [] };
const DHAKA_CITY = { code: 'dhaka', nameEn: 'Dhaka city', nameBn: 'ঢাকা সিটি' };
const CTG_CITY = { code: 'chattogram', nameEn: 'Chattogram city', nameBn: 'চট্টগ্রাম সিটি' };

const LOCATIONS: Locations = {
  cities: [DHAKA_CITY, CTG_CITY],
  zillas: [
    {
      id: 26,
      nameEn: 'Dhaka',
      nameBn: 'ঢাকা',
      thanas: [
        { id: 1, nameEn: 'Mirpur', nameBn: 'মিরপুর', cityCode: 'dhaka' },
        { id: 2, nameEn: 'Pallabi', nameBn: 'পল্লবী', cityCode: 'dhaka' },
        { id: 3, nameEn: 'Savar', nameBn: 'সাভার', cityCode: null },
      ],
    },
    {
      id: 33,
      nameEn: 'Gazipur',
      nameBn: 'গাজীপুর',
      thanas: [{ id: 4, nameEn: 'Tongi', nameBn: 'টঙ্গী', cityCode: null }],
    },
    { id: 40, nameEn: 'Narayanganj', nameBn: 'নারায়ণগঞ্জ', thanas: [] },
    { id: 50, nameEn: 'Cumilla', nameBn: 'কুমিল্লা', thanas: [] },
  ],
};

const thana = (id: number, nameEn: string, nameBn: string, zillaId: number) => ({
  id,
  nameEn,
  nameBn,
  cityCode: null,
  zillaId,
});

function zone(change: Partial<DeliveryZone> = {}): DeliveryZone {
  return {
    id: 'z1',
    name: 'সাভার ও গাজীপুর',
    label: { bn: 'সাভার ও গাজীপুর', en: 'Savar and Gazipur' },
    charge: '100.00',
    isHome: false,
    isFallback: false,
    noDelivery: false,
    areas: NONE,
    ...change,
  };
}

const HOME = zone({
  id: 'home',
  name: null,
  label: { bn: 'ঢাকা সিটির ভেতরে', en: 'Inside Dhaka city' },
  charge: '70.00',
  isHome: true,
  areas: { ...NONE, cities: [DHAKA_CITY] },
});
const FALLBACK = zone({
  id: 'out',
  name: null,
  label: { bn: 'ঢাকা সিটির বাইরে', en: 'Outside Dhaka city' },
  charge: '130.00',
  isFallback: true,
});

function settings(change: Partial<DeliverySettings> = {}): DeliverySettings {
  return {
    homeArea: { kind: 'city', label: { bn: 'ঢাকা সিটি', en: 'Dhaka city' } },
    zones: [HOME, FALLBACK],
    maxZones: 20,
    extraDeliveryChargePerKg: '0.00',
    ...change,
  };
}

describe('a zone’s line (F-28)', () => {
  it('names the home zone’s whole city or district, and the zone outside it', () => {
    expect(rules.zoneLine(HOME, settings())).toBe('ঢাকা সিটির সব থানা');
    const zillaHome = zone({
      isHome: true,
      areas: { ...NONE, zillas: [{ id: 33, nameEn: 'Gazipur', nameBn: 'গাজীপুর' }] },
    });
    expect(
      rules.zoneLine(
        zillaHome,
        settings({
          homeArea: { kind: 'zilla', label: { bn: 'গাজীপুর জেলা', en: 'Gazipur district' } },
        }),
      ),
    ).toBe('গাজীপুর জেলার সব থানা');
    expect(rules.zoneLine(FALLBACK, settings())).toBe('বাকি সব জেলা');
  });

  it('lists a home area of the shop’s own thanas by name, as the server lists them', () => {
    const own = settings({
      homeArea: { kind: 'thanas', label: { bn: 'মিরপুর ও পল্লবী', en: '' } },
    });
    const two = zone({
      isHome: true,
      areas: {
        ...NONE,
        thanas: [thana(1, 'Mirpur', 'মিরপুর', 26), thana(2, 'Pallabi', 'পল্লবী', 26)],
      },
    });
    expect(rules.zoneLine(two, own)).toBe('মিরপুর ও পল্লবী');
    const three = zone({
      isHome: true,
      areas: { ...NONE, thanas: [...two.areas.thanas, thana(3, 'Savar', 'সাভার', 26)] },
    });
    expect(rules.zoneLine(three, own)).toBe('মিরপুর, পল্লবী ও আরও 1টি');
  });

  it('names up to two areas of a zone of the shop’s own, and counts more by kind', () => {
    const two = zone({
      areas: {
        ...NONE,
        cities: [CTG_CITY],
        zillas: [{ id: 33, nameEn: 'Gazipur', nameBn: 'গাজীপুর' }],
      },
    });
    expect(rules.zoneLine(two, settings())).toBe('চট্টগ্রাম সিটি · গাজীপুর');
    const six = zone({
      areas: {
        ...NONE,
        thanas: [1, 2, 3, 4, 5, 6].map((id) => thana(id, `T${String(id)}`, `থ${String(id)}`, 26)),
      },
    });
    expect(rules.zoneLine(six, settings())).toBe('6টি থানা');
    const mixed = zone({
      areas: {
        cities: [CTG_CITY],
        zillas: [
          { id: 33, nameEn: 'Gazipur', nameBn: 'গাজীপুর' },
          { id: 40, nameEn: 'Narayanganj', nameBn: 'নারায়ণগঞ্জ' },
        ],
        thanas: [thana(3, 'Savar', 'সাভার', 26)],
      },
    });
    expect(rules.zoneLine(mixed, settings())).toBe('1টি সিটি · 2টি জেলা · 1টি থানা');
  });

  it('lists the home zone, the zone outside, then the shop’s own; up to the most there may be', () => {
    const own = zone();
    const all = settings({ zones: [own, FALLBACK, HOME] });
    expect(rules.zonesInOrder(all).map((each) => each.id)).toEqual(['home', 'out', 'z1']);
    expect(rules.ownZones(all).map((each) => each.id)).toEqual(['z1']);
    expect(rules.canAddZone(all)).toBe(true);
    expect(rules.canAddZone(settings({ zones: [own, FALLBACK, HOME], maxZones: 3 }))).toBe(false);
  });
});

describe('a zone’s sheet', () => {
  const dhakaCityRef: AreaRef = { kind: 'city', code: 'dhaka' };
  const savar: AreaRef = { kind: 'thana', id: 3 };

  it('takes a charge of whole taka or two decimals', () => {
    for (const ok of ['70', '70.5', '70.50', ' 0 ']) expect(rules.chargeValid(ok)).toBe(true);
    for (const bad of ['', '70.555', '-1', '৭০', 'abc', '1e3'])
      expect(rules.chargeValid(bad)).toBe(false);
    expect(rules.chargeField('70.00')).toBe('70');
  });

  it('saves only with a name, a charge, an area and nothing another zone holds', () => {
    const typed = { name: 'সাভার', charge: '100', noDelivery: false };
    expect(rules.zoneReady(typed, [savar], [])).toBe(true);
    expect(rules.zoneReady({ ...typed, name: '  ' }, [savar], [])).toBe(false);
    expect(rules.zoneReady({ ...typed, charge: '1.234' }, [savar], [])).toBe(false);
    expect(rules.zoneReady(typed, [], [])).toBe(false);
    const taken = rules.takenAreas(settings(), [dhakaCityRef, savar], null);
    expect(taken.map(({ holder }) => holder.id)).toEqual(['home']);
    expect(rules.zoneReady(typed, [dhakaCityRef, savar], taken)).toBe(false);
  });

  it('sends a new zone’s areas grouped, its name trimmed', () => {
    expect(
      rules.newZoneBody({ name: ' সাভার ', charge: '100.5', noDelivery: true }, [
        { kind: 'thana', id: 3 },
        { kind: 'zilla', id: 33 },
        dhakaCityRef,
      ]),
    ).toEqual({
      name: 'সাভার',
      charge: 100.5,
      noDelivery: true,
      areas: { cityCodes: ['dhaka'], zillaIds: [33], locationIds: [3] },
    });
  });

  it('sends only what changed on a saved zone', () => {
    const saved = zone();
    expect(
      rules.zoneChange(saved, { name: 'সাভার ও গাজীপুর', charge: '100', noDelivery: false }),
    ).toEqual({});
    expect(rules.zoneChange(saved, { name: 'সাভার', charge: '120', noDelivery: true })).toEqual({
      name: 'সাভার',
      charge: 120,
      noDelivery: true,
    });
  });

  it('puts a fixed zone back on its automatic name, and lets only the zone outside stop delivering', () => {
    const named = { ...HOME, name: 'ঢাকার ভেতরে' };
    expect(rules.fixedChange(named, { name: '', charge: '70', noDelivery: false })).toEqual({
      name: null,
    });
    expect(rules.fixedChange(HOME, { name: null, charge: '80', noDelivery: true })).toEqual({
      charge: 80,
    });
    expect(
      rules.fixedChange(FALLBACK, { name: ' বাইরে ', charge: '130', noDelivery: true }),
    ).toEqual({
      noDelivery: true,
      name: 'বাইরে',
    });
  });

  it('says which thana moves here from a zone that covers it by its city or district', () => {
    const gazipur = zone({
      id: 'gz',
      areas: { ...NONE, zillas: [{ id: 26, nameEn: 'Dhaka', nameBn: 'ঢাকা' }] },
    });
    const all = settings({ zones: [HOME, FALLBACK, gazipur] });
    // Mirpur is in Dhaka city (the home zone) before its district; Savar has no city, so its district's zone holds it.
    expect(rules.coverOf(all, LOCATIONS, 1, null)?.zone.id).toBe('home');
    expect(rules.coverOf(all, LOCATIONS, 1, null)?.by).toBe('city');
    expect(rules.coverOf(all, LOCATIONS, 3, null)).toEqual({ zone: gazipur, by: 'zilla' });
    expect(rules.coverOf(all, LOCATIONS, 4, null)).toBeNull();
    const moving = rules.movingAreas(
      all,
      LOCATIONS,
      [{ kind: 'thana', id: 1 }, savar],
      [savar],
      'new',
    );
    expect(moving.map(({ zone: from }) => from.id)).toEqual(['home']);
    // The zone being edited never holds its own areas against itself.
    expect(rules.holderOf(all, dhakaCityRef, 'home')).toBeNull();
  });

  it('names a delete refused because products still deliver only to the zone', () => {
    const products = [{ id: 'p1', name: 'শাড়ি', archived: true }];
    expect(rules.holdersOf('conflict', { products })).toEqual(products);
    expect(rules.holdersOf('conflict', {})).toBeNull();
    expect(rules.holdersOf('not_found', { products })).toBeNull();
  });
});

describe('Check an address', () => {
  it('writes the thana with its district, and the zone it falls in, its charge and why', () => {
    expect(rules.districtAndThana(LOCATIONS, 1)).toBe('ঢাকা · মিরপুর');
    const resolved = {
      location: { ...thana(1, 'Mirpur', 'মিরপুর', 26), cityCode: 'dhaka' },
      matchedBy: 'city' as const,
      zone: HOME,
    };
    const taka = (amount: string) => `৳${String(Number(amount))}`;
    expect(rules.resolvedLine(resolved, taka)).toBe('ঢাকা সিটির ভেতরে · ৳70 · সিটি ধরে মিলেছে');
    expect(
      rules.resolvedLine(
        { ...resolved, matchedBy: 'fallback', zone: { ...FALLBACK, noDelivery: true } },
        taka,
      ),
    ).toBe('ঢাকা সিটির বাইরে · ডেলিভারি নেই · অন্য কোনো জোনে নেই');
  });
});

describe('the home area', () => {
  it('offers the featured cities or districts, and the one a search found', () => {
    expect(rules.featuredAreas(LOCATIONS)).toEqual([
      { kind: 'city', code: 'dhaka' },
      { kind: 'city', code: 'chattogram' },
      { kind: 'zilla', id: 33 },
      { kind: 'zilla', id: 40 },
      { kind: 'zilla', id: 50 },
    ]);
    expect(rules.homeChips(LOCATIONS, 'zilla', { kind: 'zilla', id: 26 }).at(-1)).toEqual({
      kind: 'zilla',
      id: 26,
    });
    expect(rules.homeChips(LOCATIONS, 'city', { kind: 'zilla', id: 26 })).toHaveLength(2);
  });

  it('saves only a change that is whole: a city, a district, or at least one thana', () => {
    const now = settings();
    expect(rules.savedHomeArea(now)).toEqual({ kind: 'city', code: 'dhaka' });
    expect(rules.homeAreaReady(now, 'city', { kind: 'city', code: 'dhaka' }, [])).toBe(false);
    expect(rules.homeAreaReady(now, 'city', { kind: 'city', code: 'chattogram' }, [])).toBe(true);
    expect(rules.homeAreaReady(now, 'zilla', { kind: 'city', code: 'chattogram' }, [])).toBe(false);
    expect(rules.homeAreaReady(now, 'zilla', { kind: 'zilla', id: 33 }, [])).toBe(true);
    expect(rules.homeAreaReady(now, 'thanas', { kind: 'city', code: 'dhaka' }, [])).toBe(false);
    expect(
      rules.homeAreaReady(now, 'thanas', { kind: 'city', code: 'dhaka' }, [
        { kind: 'thana', id: 1 },
      ]),
    ).toBe(true);
  });

  it('sends one city, one district, or the thanas', () => {
    expect(rules.homeAreaBody('city', { kind: 'city', code: 'sylhet' }, [])).toEqual({
      cityCodes: ['sylhet'],
      zillaIds: [],
      locationIds: [],
    });
    expect(rules.homeAreaBody('zilla', { kind: 'zilla', id: 33 }, [])).toEqual({
      cityCodes: [],
      zillaIds: [33],
      locationIds: [],
    });
    expect(
      rules.homeAreaBody('thanas', { kind: 'city', code: 'dhaka' }, [
        { kind: 'thana', id: 1 },
        { kind: 'thana', id: 2 },
      ]),
    ).toEqual({ cityCodes: [], zillaIds: [], locationIds: [1, 2] });
  });

  it('names the two zones as the server will, after the area chosen', () => {
    expect(rules.chosenHomeName(LOCATIONS, 'city', { kind: 'city', code: 'chattogram' }, [])).toBe(
      'চট্টগ্রাম সিটি',
    );
    expect(rules.chosenHomeName(LOCATIONS, 'zilla', { kind: 'zilla', id: 33 }, [])).toBe(
      'গাজীপুর জেলা',
    );
    expect(rules.automaticName('city', 'চট্টগ্রাম সিটি', 'inside')).toBe('চট্টগ্রাম সিটির ভেতরে');
    expect(rules.automaticName('thanas', 'মিরপুর ও পল্লবী', 'outside')).toBe(
      'মিরপুর ও পল্লবী এলাকার বাইরে',
    );
  });
});

describe('who may change Delivery, and the charge per kg', () => {
  it('is the owner’s and settings:manage’s; others only look', () => {
    expect(rules.canManage({ isOwner: true, permissions: [] })).toBe(true);
    expect(rules.canManage({ isOwner: false, permissions: ['settings:manage'] })).toBe(true);
    expect(rules.canManage({ isOwner: false, permissions: ['products:read'] })).toBe(false);
  });

  it('sends the per-kg charge only when it changed and is a charge', () => {
    const now = settings({ extraDeliveryChargePerKg: '20.00' });
    expect(rules.perKgChange('20', now)).toBeNull();
    expect(rules.perKgChange('25', now)).toBe(25);
    expect(rules.perKgChange('x', now)).toBeNull();
  });
});
