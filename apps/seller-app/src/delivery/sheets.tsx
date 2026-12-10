import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { DELIVERY_ZONE_NAME_MAX_LENGTH } from '@lytronix/validators/common';
import { SearchPill } from '../customers/ui';
import { failureOf, type Failure } from '../hub/hub-context';
import { taka } from '../hub/rules';
import { CheckBox, Dialog, DialogText, TextButton } from '../hub/ui/dialog';
import { ErrorNote } from '../hub/ui/failure';
import { Field } from '../hub/ui/field';
import { Btn, Chip, Choice, Icon, IconButton, Sheet, T } from '../hub/ui/kit';
import { SwitchRow, Tag } from '../settings/kit';
import { color } from '../ui/theme';
import type {
  AreaRef,
  AreasInput,
  DeliverySettings,
  DeliveryZone,
  HomeArea,
  HomeAreaKind,
  Locations,
  NewZone,
  ZoneChange,
  ZoneHolder,
} from './model';
import {
  areaKey,
  areaName,
  automaticName,
  chargeField,
  chargeValid,
  chosenHomeName,
  coverOf,
  fixedChange,
  hasRef,
  holderOf,
  homeAreaBody,
  homeAreaReady,
  homeChips,
  homeRef,
  inputOf,
  label,
  matches,
  movingAreas,
  named,
  newZoneBody,
  refsOf,
  sameArea,
  sameRefs,
  savedHomeArea,
  savedThanas,
  takenAreas,
  zoneChange,
  zoneName,
  zoneReady,
} from './rules';
import { dw } from './words';

/** A write's run: busy while it goes, its failure kept for the sheet's note. */
function useRun(): {
  busy: boolean;
  failure: Failure | null;
  run: (work: () => Promise<unknown>, done: () => void) => void;
  reset: () => void;
} {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  return {
    busy,
    failure,
    run: (work, done) => {
      setBusy(true);
      setFailure(null);
      work()
        .then(done)
        .catch((error: unknown) => {
          setFailure(failureOf(error));
        })
        .finally(() => {
          setBusy(false);
        });
    },
    reset: () => {
      setFailure(null);
    },
  };
}

/** A sheet's small muted line (13.5 or 14, 20dp from the sides). */
function Quiet(props: { children: ReactNode; red?: boolean }): React.JSX.Element {
  return (
    <T
      size={13}
      weight={props.red ? 500 : 400}
      color={props.red ? color.error : color.onSurfaceVariant}
      line={1.45}
      style={styles.quiet}
    >
      {props.children}
    </T>
  );
}

/** A sheet's buttons at its foot: the main one, and another under it. */
function SheetButtons(props: { children: ReactNode }): React.JSX.Element {
  return <View style={styles.buttons}>{props.children}</View>;
}

/**
 * A zone's areas as chips, each with its remove, then the dashed add chip (the web's AreaChips); an area another zone
 * holds is red until it is removed here.
 */
export function AreaChips(props: {
  refs: readonly AreaRef[];
  locations: Locations;
  addLabel: string;
  taken: ReadonlySet<string>;
  onRemove: (ref: AreaRef) => void;
  onAdd: () => void;
}): React.JSX.Element {
  return (
    <View style={styles.chips}>
      {props.refs.map((ref) => {
        const name = areaName(props.locations, ref);
        const bad = props.taken.has(areaKey(ref));
        return (
          <View key={areaKey(ref)} style={[styles.areaChip, bad ? styles.areaChipBad : null]}>
            <T
              size={14}
              weight={500}
              color={bad ? '#7a1a12' : color.onSecondaryContainer}
              lines={1}
            >
              {name}
            </T>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={dw('areaRemove', { area: name })}
              hitSlop={8}
              onPress={() => {
                props.onRemove(ref);
              }}
            >
              <Icon name="close" size={16} color={bad ? '#7a1a12' : color.onSecondaryContainer} />
            </Pressable>
          </View>
        );
      })}
      <Pressable accessibilityRole="button" onPress={props.onAdd} style={styles.addChip}>
        <Icon name="add" size={16} color={color.primary} />
        <T size={14} weight={500} color={color.primary} clip>
          {props.addLabel}
        </T>
      </Pressable>
    </View>
  );
}

/** What the area picker picks: a zone's areas, the shop's own thanas, or one thana (Check an address). */
export type PickMode = 'zone' | 'thanas' | 'thana';

// A search lists at most this many thanas; typing more narrows them.
const THANAS_SHOWN = 30;

/**
 * The area picker (the web's AreaPickSheet; Part 22's `sh-area-pick`, `sh-area-district`): searched in Bangla or
 * English, grouped সিটি, জেলা and থানা (a thana with its district); a district opens its thanas; an area another zone
 * holds says which and can't be ticked; a thana another zone covers by its city or district says where it is now, and
 * moves if picked. Check an address picks one thana as it is tapped.
 */
export function AreaPickSheet(props: {
  open: boolean;
  mode: PickMode;
  title: string;
  settings: DeliverySettings;
  locations: Locations;
  /** The zone the areas are for; another zone's areas are what is taken. Null for a new zone or Check an address. */
  zoneId: string | null;
  chosen: readonly AreaRef[];
  onAdd: (refs: AreaRef[]) => void;
  /** Back to the sheet the picker was opened from. */
  onBack?: () => void;
  onClose: () => void;
}): React.JSX.Element {
  const [typed, setTyped] = useState('');
  const [district, setDistrict] = useState<number | null>(null);
  const [ticked, setTicked] = useState<readonly AreaRef[]>([]);
  const { open, mode, settings, locations, zoneId, chosen } = props;

  useEffect(() => {
    if (!open) return;
    setTyped('');
    setDistrict(null);
    setTicked([]);
  }, [open]);

  const single = mode === 'thana';
  const toggle = (ref: AreaRef): void => {
    if (single) {
      props.onAdd([ref]);
      return;
    }
    setTicked((now) =>
      hasRef(now, ref) ? now.filter((each) => areaKey(each) !== areaKey(ref)) : [...now, ref],
    );
  };

  const pickRow = (ref: AreaRef, title: string, extra?: ReactNode): React.JSX.Element => {
    if (single) {
      return (
        <Pressable
          key={areaKey(ref)}
          accessibilityRole="button"
          onPress={() => {
            toggle(ref);
          }}
          android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
          style={styles.pickRow}
        >
          <T size={15} weight={500} style={{ flex: 1 }}>
            {title}
          </T>
        </Pressable>
      );
    }
    const taken = holderOf(settings, ref, zoneId);
    const cover =
      taken || ref.kind !== 'thana' ? null : coverOf(settings, locations, ref.id, zoneId);
    const sub = taken
      ? dw('areaInZone', { zone: zoneName(taken) })
      : cover
        ? dw('areaNowIn', {
            zone: zoneName(cover.zone),
            by: dw(cover.by === 'city' ? 'byItsCity' : 'byItsDistrict'),
          })
        : undefined;
    const owned = hasRef(chosen, ref);
    const off = owned || taken !== null;
    return (
      <View key={areaKey(ref)} style={styles.pickRow}>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: owned || hasRef(ticked, ref), disabled: off }}
          disabled={off}
          onPress={() => {
            toggle(ref);
          }}
          style={[styles.pickTick, off && !owned ? { opacity: 0.55 } : null]}
        >
          <CheckBox on={owned || hasRef(ticked, ref)} />
          <View style={{ flex: 1 }}>
            <T size={15} weight={500} line={1.35}>
              {title}
            </T>
            {sub ? (
              <T size={12.5} color={color.onSurfaceVariant} line={1.4}>
                {sub}
              </T>
            ) : null}
          </View>
        </Pressable>
        {extra}
      </View>
    );
  };

  const districtRow = (zilla: Locations['zillas'][number]): React.JSX.Element => {
    const name = dw('districtName', { name: named(zilla) });
    const openIt = (
      <IconButton
        icon="chev"
        label={dw('areaThanasOf', { district: name })}
        onPress={() => {
          setDistrict(zilla.id);
        }}
      />
    );
    if (mode === 'zone') return pickRow({ kind: 'zilla', id: zilla.id }, name, openIt);
    return (
      <Pressable
        key={`z:${String(zilla.id)}`}
        accessibilityRole="button"
        onPress={() => {
          setDistrict(zilla.id);
        }}
        android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
        style={styles.pickRow}
      >
        <T size={15} weight={500} style={{ flex: 1 }}>
          {name}
        </T>
        <Icon name="chev" size={20} color={color.onSurfaceVariant} />
      </Pressable>
    );
  };

  const opened =
    district === null ? null : (locations.zillas.find((each) => each.id === district) ?? null);
  const cities =
    mode === 'zone'
      ? locations.cities.filter((city) => matches(typed, city.nameEn, city.nameBn))
      : [];
  const zillas = locations.zillas.filter((zilla) => matches(typed, zilla.nameEn, zilla.nameBn));
  const thanas =
    typed.trim() === ''
      ? []
      : locations.zillas
          .flatMap((zilla) =>
            zilla.thanas
              .filter((thana) => matches(typed, thana.nameEn, thana.nameBn))
              .map((thana) => ({ thana, zilla })),
          )
          .slice(0, THANAS_SHOWN);
  const nothing = cities.length === 0 && zillas.length === 0 && thanas.length === 0;
  const back = opened
    ? () => {
        setDistrict(null);
      }
    : props.onBack;

  return (
    <Sheet open={open} onClose={props.onClose}>
      <View style={[styles.pickHead, { paddingLeft: back ? 8 : 20 }]}>
        {back ? <IconButton icon="back" label={dw('back')} onPress={back} /> : null}
        <T size={20} weight={700} line={1.3} style={{ flex: 1 }} lines={1}>
          {opened ? dw('districtName', { name: named(opened) }) : props.title}
        </T>
      </View>
      {opened ? null : (
        <SearchPill value={typed} onChange={setTyped} placeholder={dw('areaSearchPh')} />
      )}
      <ScrollView style={{ maxHeight: 420 }} keyboardShouldPersistTaps="handled">
        {opened ? (
          <>
            {mode === 'zone' ? (
              <PickGroup title={dw('areaDistricts')}>
                {pickRow(
                  { kind: 'zilla', id: opened.id },
                  dw('areaWhole', { district: dw('districtName', { name: named(opened) }) }),
                )}
              </PickGroup>
            ) : null}
            <PickGroup title={dw('areaThanas')}>
              {opened.thanas.map((thana) => pickRow({ kind: 'thana', id: thana.id }, named(thana)))}
            </PickGroup>
          </>
        ) : (
          <>
            {cities.length > 0 ? (
              <PickGroup title={dw('areaCities')}>
                {cities.map((city) => pickRow({ kind: 'city', code: city.code }, named(city)))}
              </PickGroup>
            ) : null}
            {zillas.length > 0 ? (
              <PickGroup title={dw('areaDistricts')}>{zillas.map(districtRow)}</PickGroup>
            ) : null}
            {thanas.length > 0 ? (
              <PickGroup title={dw('areaThanas')}>
                {thanas.map(({ thana, zilla }) =>
                  pickRow({ kind: 'thana', id: thana.id }, `${named(thana)} · ${named(zilla)}`),
                )}
              </PickGroup>
            ) : null}
            {nothing ? <Quiet>{dw('areaNone')}</Quiet> : null}
          </>
        )}
      </ScrollView>
      {single ? null : (
        <SheetButtons>
          <Btn
            label={dw(ticked.length === 1 ? 'areaAddOne' : 'areaAddN', { n: ticked.length })}
            disabled={ticked.length === 0}
            onPress={() => {
              props.onAdd([...ticked]);
            }}
          />
        </SheetButtons>
      )}
    </Sheet>
  );
}

function PickGroup(props: { title: string; children: ReactNode }): React.JSX.Element {
  return (
    <View style={{ paddingBottom: 6 }}>
      <T size={13} weight={600} color={color.onSurfaceVariant} style={styles.pickGroup}>
        {props.title}
      </T>
      {props.children}
    </View>
  );
}

/**
 * The home area's search (the web's set-up AreaSearchSheet): every city area and zilla, narrowed by the name typed in
 * either language; one tap picks it.
 */
export function AreaSearchSheet(props: {
  open: boolean;
  locations: Locations;
  onPick: (area: HomeArea) => void;
  onClose: () => void;
}): React.JSX.Element {
  const [query, setQuery] = useState('');
  useEffect(() => {
    if (props.open) setQuery('');
  }, [props.open]);
  const cities = props.locations.cities.filter((city) => matches(query, city.nameEn, city.nameBn));
  const zillas = props.locations.zillas.filter((zilla) =>
    matches(query, zilla.nameEn, zilla.nameBn),
  );
  const row = (area: HomeArea, name: string): React.JSX.Element => (
    <Pressable
      key={area.kind === 'city' ? `c-${area.code}` : `z-${String(area.id)}`}
      accessibilityRole="button"
      onPress={() => {
        props.onPick(area);
      }}
      android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
      style={styles.pickRow}
    >
      <T size={15} weight={500} style={{ flex: 1 }}>
        {name}
      </T>
    </Pressable>
  );
  return (
    <Sheet open={props.open} title={dw('haSearch')} onClose={props.onClose}>
      <SearchPill value={query} onChange={setQuery} placeholder={dw('areaSearchPh')} />
      <ScrollView style={{ maxHeight: 420 }} keyboardShouldPersistTaps="handled">
        {cities.length === 0 && zillas.length === 0 ? <Quiet>{dw('areaNone')}</Quiet> : null}
        {cities.length > 0 ? (
          <PickGroup title={dw('areaCities')}>
            {cities.map((city) => row({ kind: 'city', code: city.code }, named(city)))}
          </PickGroup>
        ) : null}
        {zillas.length > 0 ? (
          <PickGroup title={dw('areaDistricts')}>
            {zillas.map((zilla) =>
              row({ kind: 'zilla', id: zilla.id }, dw('districtName', { name: named(zilla) })),
            )}
          </PickGroup>
        ) : null}
      </ScrollView>
    </Sheet>
  );
}

const KINDS: readonly [HomeAreaKind, 'haCity' | 'haZilla' | 'haThanas'][] = [
  ['city', 'haCity'],
  ['zilla', 'haZilla'],
  ['thanas', 'haThanas'],
];

/**
 * The home area (the web's HomeAreaSheet; DLV-01): a city, a district, or the shop's own thanas; a city or district
 * from the chips and the search, the thanas from the area picker; the two fixed zones' names as they will read, with
 * today's charges. The two zones are renamed unless the shop named them.
 */
export function HomeAreaSheet(props: {
  open: boolean;
  settings: DeliverySettings;
  locations: Locations;
  onSave: (areas: AreasInput) => Promise<unknown>;
  onClose: () => void;
}): React.JSX.Element {
  const { open, settings, locations } = props;
  const save = useRun();
  const home = settings.zones.find((zone) => zone.isHome);
  const fallback = settings.zones.find((zone) => zone.isFallback);
  const [kind, setKind] = useState<HomeAreaKind>('city');
  const [area, setArea] = useState<HomeArea>(savedHomeArea(settings));
  const [thanas, setThanas] = useState<AreaRef[]>([]);
  const [searching, setSearching] = useState(false);
  const [picking, setPicking] = useState(false);

  useEffect(() => {
    if (!open) return;
    setKind(settings.homeArea.kind);
    setArea(savedHomeArea(settings));
    setThanas(savedThanas(settings));
    setSearching(false);
    setPicking(false);
    save.reset();
  }, [open]);

  const chosen = chosenHomeName(locations, kind, area, thanas);
  const ready = homeAreaReady(settings, kind, area, thanas);
  return (
    <>
      <Sheet
        open={open && !searching && !picking}
        title={dw('homeArea')}
        onClose={props.onClose}
        scroll
      >
        {KINDS.map(([each, word]) => (
          <Choice
            key={each}
            on={kind === each}
            title={dw(word)}
            onPress={() => {
              setKind(each);
            }}
          />
        ))}
        {kind === 'thanas' ? (
          <View style={{ paddingHorizontal: 16, paddingTop: 4 }}>
            <AreaChips
              refs={thanas}
              locations={locations}
              addLabel={dw('addThana')}
              taken={new Set()}
              onRemove={(ref) => {
                setThanas((now) => now.filter((each) => areaKey(each) !== areaKey(ref)));
              }}
              onAdd={() => {
                setPicking(true);
              }}
            />
          </View>
        ) : (
          <View style={[styles.chips, { paddingHorizontal: 16, paddingTop: 4 }]}>
            {homeChips(locations, kind, area).map((each) => (
              <Chip
                key={each.kind === 'city' ? `c-${each.code}` : `z-${String(each.id)}`}
                height={36}
                on={sameArea(each, area)}
                label={areaName(locations, homeRef(each))}
                onPress={() => {
                  setArea(each);
                }}
              />
            ))}
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setSearching(true);
              }}
              style={styles.searchChip}
            >
              <Icon name="search" size={16} color={color.onSurfaceVariant} />
              <T size={13.5} weight={500} color={color.onSurfaceVariant} clip>
                {dw('haSearch')}
              </T>
            </Pressable>
          </View>
        )}
        {chosen !== '' ? (
          <View style={styles.preview}>
            <T size={13} color={color.onSurfaceVariant}>
              {automaticName(kind, chosen, 'inside')}
            </T>
            <T size={14} weight={600}>
              {taka(home?.charge ?? '0')}
            </T>
            <T size={13} color={color.onSurfaceVariant} style={{ marginTop: 6 }}>
              {automaticName(kind, chosen, 'outside')}
            </T>
            <T size={14} weight={600}>
              {fallback?.noDelivery ? dw('noDelivery') : taka(fallback?.charge ?? '0')}
            </T>
          </View>
        ) : null}
        <Quiet>{dw('homeAreaNote')}</Quiet>
        <ErrorNote failure={save.failure} />
        <SheetButtons>
          <Btn
            label={dw('save')}
            busy={save.busy}
            disabled={!ready}
            onPress={() => {
              save.run(() => props.onSave(homeAreaBody(kind, area, thanas)), props.onClose);
            }}
          />
        </SheetButtons>
      </Sheet>
      <AreaSearchSheet
        open={open && searching}
        locations={locations}
        onPick={(picked) => {
          setArea(picked);
          setKind(picked.kind);
          setSearching(false);
        }}
        onClose={() => {
          setSearching(false);
        }}
      />
      <AreaPickSheet
        open={open && picking}
        mode="thanas"
        title={dw('addThana')}
        settings={settings}
        locations={locations}
        zoneId={home?.id ?? null}
        chosen={thanas}
        onAdd={(added) => {
          setThanas((now) => [...now, ...added.filter((ref) => !hasRef(now, ref))]);
          setPicking(false);
        }}
        onBack={() => {
          setPicking(false);
        }}
        onClose={() => {
          setPicking(false);
        }}
      />
    </>
  );
}

/**
 * One of the shop's own zones, new or saved (the web's ZoneSheet; DLV-01, DLV-02, DLV-06): its name, its charge, its
 * areas as chips with the picker to add more, no delivery. Before Save, an area another zone holds is named and red, to
 * be removed here, and a thana moving from a broader zone says so.
 */
export function ZoneSheet(props: {
  open: boolean;
  /** Null for a new zone. */
  zone: DeliveryZone | null;
  settings: DeliverySettings;
  locations: Locations;
  onCreate: (body: NewZone) => Promise<unknown>;
  onUpdate: (id: string, change: ZoneChange, areas: AreasInput | null) => Promise<unknown>;
  onDelete: (zone: DeliveryZone) => void;
  onClose: () => void;
}): React.JSX.Element {
  const { open, zone, settings, locations } = props;
  const save = useRun();
  const saved = zone ? refsOf(zone.areas) : [];
  const [name, setName] = useState('');
  const [charge, setCharge] = useState('');
  const [noDelivery, setNoDelivery] = useState(false);
  const [refs, setRefs] = useState<AreaRef[]>([]);
  const [picking, setPicking] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(zone?.name ?? '');
    setCharge(zone ? chargeField(zone.charge) : '');
    setNoDelivery(zone?.noDelivery ?? false);
    setRefs(zone ? refsOf(zone.areas) : []);
    setPicking(false);
    save.reset();
  }, [open]);

  const own = zone?.id ?? null;
  const taken = takenAreas(settings, refs, own);
  const moving = movingAreas(settings, locations, refs, saved, own);
  const typed = { name, charge, noDelivery };
  const ready = zoneReady(typed, refs, taken);

  const submit = (): void => {
    if (!ready) return;
    save.run(() => {
      if (!zone) return props.onCreate(newZoneBody(typed, refs));
      return props.onUpdate(
        zone.id,
        zoneChange(zone, typed),
        sameRefs(refs, saved) ? null : inputOf(refs),
      );
    }, props.onClose);
  };

  return (
    <>
      <Sheet
        open={open && !picking}
        title={zone ? dw('zoneTitle') : dw('addZone')}
        onClose={props.onClose}
        scroll
      >
        <Field
          label={dw('zoneName')}
          value={name}
          onChange={setName}
          max={DELIVERY_ZONE_NAME_MAX_LENGTH}
        />
        <Field
          label={dw('zoneCharge')}
          value={charge}
          onChange={setCharge}
          prefix="৳"
          keyboard="decimal-pad"
        />
        <T size={14} weight={500} color={color.onSurfaceVariant} style={styles.areasLabel}>
          {dw('zoneAreas')}
        </T>
        <View style={{ paddingHorizontal: 16 }}>
          <AreaChips
            refs={refs}
            locations={locations}
            addLabel={dw('zoneAdd')}
            taken={new Set(taken.map(({ ref }) => areaKey(ref)))}
            onRemove={(ref) => {
              setRefs((now) => now.filter((each) => areaKey(each) !== areaKey(ref)));
            }}
            onAdd={() => {
              setPicking(true);
            }}
          />
        </View>
        {moving.map(({ ref, zone: from }) => (
          <Quiet key={`m${areaKey(ref)}`}>
            {dw('areaMoves', { area: areaName(locations, ref), zone: zoneName(from) })}
          </Quiet>
        ))}
        {taken.map(({ ref, holder }) => (
          <Quiet key={`t${areaKey(ref)}`} red>
            {dw('areaTaken', { area: areaName(locations, ref), zone: zoneName(holder) })}
          </Quiet>
        ))}
        <SwitchRow title={dw('zoneNoDel')} on={noDelivery} onChange={setNoDelivery} />
        <Quiet>{dw('zonesLimit')}</Quiet>
        <ErrorNote failure={save.failure} />
        <SheetButtons>
          <Btn label={dw('save')} busy={save.busy} disabled={!ready} onPress={submit} />
          {zone ? (
            <Btn
              tone="outline"
              label={dw('zoneDelete')}
              textColor={color.error}
              onPress={() => {
                props.onDelete(zone);
              }}
            />
          ) : null}
        </SheetButtons>
      </Sheet>
      <AreaPickSheet
        open={open && picking}
        mode="zone"
        title={dw('areaPickT')}
        settings={settings}
        locations={locations}
        zoneId={own}
        chosen={refs}
        onAdd={(added) => {
          setRefs((now) => [...now, ...added.filter((ref) => !hasRef(now, ref))]);
          setPicking(false);
        }}
        onBack={() => {
          setPicking(false);
        }}
        onClose={props.onClose}
      />
    </>
  );
}

/**
 * One of the two fixed zones (the web's charge fields, Rename sheet and "no delivery outside" switch, one sheet each
 * in the app): its name or the automatic one, its charge, and for the zone outside the home area, no delivery there.
 * Only what changed is sent (PATCH /delivery-zones/:id).
 */
export function FixedZoneSheet(props: {
  zone: DeliveryZone | null;
  settings: DeliverySettings;
  onSave: (id: string, change: ZoneChange) => Promise<unknown>;
  onClose: () => void;
}): React.JSX.Element {
  const { zone, settings } = props;
  const save = useRun();
  const [name, setName] = useState('');
  const [charge, setCharge] = useState('');
  const [noDelivery, setNoDelivery] = useState(false);

  useEffect(() => {
    if (!zone) return;
    setName(zone.name ?? '');
    setCharge(chargeField(zone.charge));
    setNoDelivery(zone.noDelivery);
    save.reset();
  }, [zone]);

  const area = label(settings.homeArea.label);
  const automatic = automaticName(
    settings.homeArea.kind,
    area,
    zone?.isFallback ? 'outside' : 'inside',
  );
  const change = zone ? fixedChange(zone, { name, charge, noDelivery }) : {};
  const ready = chargeValid(charge) && Object.keys(change).length > 0;

  return (
    <Sheet open={zone !== null} title={zone ? zoneName(zone) : ''} onClose={props.onClose} scroll>
      <Field
        label={dw('zoneName')}
        value={name}
        onChange={setName}
        placeholder={automatic}
        max={DELIVERY_ZONE_NAME_MAX_LENGTH}
      />
      <TextButton
        label={dw('zoneAutoName', { name: automatic })}
        icon="undo"
        onPress={() => {
          setName('');
        }}
        style={{ marginHorizontal: 10, marginTop: -6 }}
      />
      <Quiet>{dw('zoneAutoNote')}</Quiet>
      {zone?.isFallback ? (
        <SwitchRow
          title={dw('noDelOutside', { area })}
          {...(noDelivery ? { sub: dw('noDelOutsideHint', { area }) } : {})}
          on={noDelivery}
          onChange={setNoDelivery}
        />
      ) : null}
      {zone?.isFallback && noDelivery ? null : (
        <Field
          label={dw('zoneCharge')}
          value={charge}
          onChange={setCharge}
          prefix="৳"
          keyboard="decimal-pad"
          style={{ marginTop: 8 }}
        />
      )}
      <ErrorNote failure={save.failure} />
      <SheetButtons>
        <Btn
          label={dw('save')}
          busy={save.busy}
          disabled={!ready}
          onPress={() => {
            if (zone && ready) save.run(() => props.onSave(zone.id, change), props.onClose);
          }}
        />
      </SheetButtons>
    </Sheet>
  );
}

/** RAT-14: the extra charge per kg after the first, for weight-adjusted products (the web's field on the page). */
export function PerKgSheet(props: {
  open: boolean;
  settings: DeliverySettings;
  onSave: (value: number) => Promise<unknown>;
  onClose: () => void;
}): React.JSX.Element {
  const save = useRun();
  const [typed, setTyped] = useState('');
  useEffect(() => {
    if (!props.open) return;
    setTyped(chargeField(props.settings.extraDeliveryChargePerKg));
    save.reset();
  }, [props.open]);
  const ready =
    chargeValid(typed) && Number(typed) !== Number(props.settings.extraDeliveryChargePerKg);
  return (
    <Sheet open={props.open} title={dw('perKg')} onClose={props.onClose}>
      <Field
        label={dw('perKg')}
        value={typed}
        onChange={setTyped}
        prefix="৳"
        keyboard="decimal-pad"
        help={dw('perKgNote')}
        style={{ marginTop: 8 }}
      />
      <ErrorNote failure={save.failure} />
      <SheetButtons>
        <Btn
          label={dw('save')}
          busy={save.busy}
          disabled={!ready}
          onPress={() => {
            save.run(() => props.onSave(Number(typed)), props.onClose);
          }}
        />
      </SheetButtons>
    </Sheet>
  );
}

/** Delete a zone, asked first (the web's DeleteZoneSheet): its areas fall to the next zone that covers them. */
export function DeleteZoneDialog(props: {
  zone: DeliveryZone | null;
  busy: boolean;
  failure: Failure | null;
  onDelete: () => void;
  onClose: () => void;
}): React.JSX.Element {
  return (
    <Dialog
      open={props.zone !== null}
      onClose={props.onClose}
      title={props.zone ? dw('zoneDelT', { zone: zoneName(props.zone) }) : ''}
      buttons={
        <>
          <Btn tone="danger" label={dw('zoneDelete')} busy={props.busy} onPress={props.onDelete} />
          <Btn tone="text" label={dw('cancel')} onPress={props.onClose} />
        </>
      }
    >
      <DialogText>{dw('zoneDelCons')}</DialogText>
      {props.failure ? (
        <View style={{ marginTop: 10, marginHorizontal: -16 }}>
          <ErrorNote failure={props.failure} />
        </View>
      ) : null}
    </Dialog>
  );
}

/**
 * A zone still in use (the web's InUseSheet; DLV-07): the products whose delivery limit names it, an active one to open
 * and change, an archived one to restore first.
 */
export function InUseSheet(props: {
  holders: readonly ZoneHolder[] | null;
  onRestore: (id: string) => Promise<unknown>;
  onOpen: (id: string) => void;
  onClose: () => void;
}): React.JSX.Element {
  return (
    <Sheet
      open={props.holders !== null}
      title={dw('zoneInUseT')}
      sub={dw('zoneInUseCons')}
      onClose={props.onClose}
      scroll
    >
      {(props.holders ?? []).map((holder) => (
        <HolderRow
          key={holder.id}
          holder={holder}
          onRestore={props.onRestore}
          onOpen={props.onOpen}
        />
      ))}
    </Sheet>
  );
}

function HolderRow(props: {
  holder: ZoneHolder;
  onRestore: (id: string) => Promise<unknown>;
  onOpen: (id: string) => void;
}): React.JSX.Element {
  const restore = useRun();
  const [restored, setRestored] = useState(false);
  const archived = props.holder.archived && !restored;
  return (
    <View style={styles.holder}>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <T size={15} weight={500} lines={1} style={{ flexShrink: 1 }}>
          {props.holder.name}
        </T>
        {archived ? <Tag label={dw('archived')} bg="#ececec" fg="#3d3d3d" /> : null}
      </View>
      {archived ? (
        <Btn
          small
          tone="outline"
          label={dw('restore')}
          busy={restore.busy}
          onPress={() => {
            restore.run(
              () => props.onRestore(props.holder.id),
              () => {
                setRestored(true);
              },
            );
          }}
        />
      ) : (
        <Btn
          small
          tone="text"
          label={dw('open')}
          onPress={() => {
            props.onOpen(props.holder.id);
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  quiet: { paddingHorizontal: 20, paddingBottom: 10 },
  buttons: { paddingHorizontal: 16, paddingTop: 8, gap: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  areaChip: {
    height: 36,
    borderRadius: 18,
    paddingLeft: 14,
    paddingRight: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: color.secondaryContainer,
    maxWidth: '100%',
  },
  areaChipBad: { backgroundColor: color.errorContainer, borderWidth: 1, borderColor: color.error },
  addChip: {
    height: 36,
    borderRadius: 18,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: color.outline,
  },
  searchChip: {
    height: 36,
    borderRadius: 8,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: color.outlineVariant,
  },
  areasLabel: { paddingHorizontal: 20, paddingBottom: 8 },
  preview: {
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: color.outlineVariant,
    backgroundColor: color.surfaceLow,
  },
  pickHead: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 20,
    paddingTop: 2,
    paddingBottom: 8,
    minHeight: 48,
  },
  pickGroup: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 4 },
  pickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    paddingLeft: 20,
    paddingRight: 8,
    gap: 4,
  },
  pickTick: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 8,
  },
  holder: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 52,
    paddingHorizontal: 20,
    paddingVertical: 6,
  },
});
