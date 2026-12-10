import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { failureOf, useHub, useLoad, type Failure, type RootParams } from '../../hub/hub-context';
import { taka } from '../../hub/rules';
import { ErrorNote, LoadFailed } from '../../hub/ui/failure';
import { Btn, Icon, SkeletonRows, T } from '../../hub/ui/kit';
import { EFab, Lead, LeadTile, Page, Tag } from '../../settings/kit';
import { color } from '../../ui/theme';
import { DeliveryApi } from '../delivery-api';
import type { DeliverySettings, DeliveryZone, Locations, ResolvedZone, ZoneHolder } from '../model';
import {
  canAddZone,
  canManage,
  districtAndThana,
  holdersOf,
  label,
  ownZones,
  resolvedLine,
  zoneLine,
  zoneName,
  zonesInOrder,
} from '../rules';
import {
  AreaPickSheet,
  DeleteZoneDialog,
  FixedZoneSheet,
  HomeAreaSheet,
  InUseSheet,
  PerKgSheet,
  ZoneSheet,
} from '../sheets';
import { dw } from '../words';

type Nav = NavigationProp<RootParams>;

/** Check an address's answer as the page shows it: the thana picked, and its zone, charge and why. */
export interface CheckShown {
  place: string;
  line: string;
  noDelivery: boolean;
}

/**
 * F-28: Delivery (the web's `$shop/delivery`; DLV-01…DLV-07, RAT-14). The home area, every zone with its line and
 * charge (the two fixed ones first), the extra charge per kg, Check an address, and জোন যোগ. Whoever may change the
 * settings (settings:manage) opens each to its sheet; anyone who may read the products sees it and can still check an
 * address. Each sheet saves on its own, with the web's calls; a zone write answers with the settings as they now are.
 */
export function DeliveryScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const api = useMemo(() => new DeliveryApi(hub.client), [hub.client]);
  const load = useLoad(() => Promise.all([api.settings(), api.locations()]), [api]);
  const [fresh, setFresh] = useState<DeliverySettings | null>(null);
  const settings = fresh ?? load.data?.[0] ?? null;
  const locations = load.data?.[1] ?? null;
  const manage = canManage(hub.viewer);

  const [homeOpen, setHomeOpen] = useState(false);
  // Undefined while closed; null for a new zone.
  const [zoneOpen, setZoneOpen] = useState<DeliveryZone | null | undefined>(undefined);
  const [fixed, setFixed] = useState<DeliveryZone | null>(null);
  const [perKgOpen, setPerKgOpen] = useState(false);
  const [deleting, setDeleting] = useState<DeliveryZone | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteFailure, setDeleteFailure] = useState<Failure | null>(null);
  const [holders, setHolders] = useState<ZoneHolder[] | null>(null);
  const [checking, setChecking] = useState(false);
  const [thana, setThana] = useState<number | null>(null);
  const [resolved, setResolved] = useState<ResolvedZone | null>(null);
  const [checkFailure, setCheckFailure] = useState<Failure | null>(null);

  // Check an address, asked again whenever the zones change (the web's resolve query, invalidated by each write).
  useEffect(() => {
    if (thana === null) return undefined;
    let live = true;
    setCheckFailure(null);
    api
      .resolve(thana)
      .then((answer) => {
        if (live) setResolved(answer);
      })
      .catch((error: unknown) => {
        if (!live) return;
        setResolved(null);
        setCheckFailure(failureOf(error));
      });
    return () => {
      live = false;
    };
  }, [api, thana, settings]);

  if (!settings || !locations) {
    return (
      <Page title={dw('title')}>
        {load.error ? (
          <LoadFailed
            title={dw('loadFailed')}
            failure={failureOf(load.error)}
            onRetry={load.reload}
          />
        ) : (
          <SkeletonRows rows={4} />
        )}
      </Page>
    );
  }

  const saved = (answer: DeliverySettings): void => {
    setFresh(answer);
    hub.toast(dw('saved'));
  };

  const remove = (): void => {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteFailure(null);
    api
      .deleteZone(deleting.id)
      .then((answer) => {
        setFresh(answer);
        setDeleting(null);
        setZoneOpen(undefined);
      })
      .catch((error: unknown) => {
        const failure = failureOf(error);
        const named = holdersOf(failure.code, failure.details);
        if (named) {
          setDeleting(null);
          setZoneOpen(undefined);
          setHolders(named);
        } else {
          setDeleteFailure(failure);
        }
      })
      .finally(() => {
        setDeleteBusy(false);
      });
  };

  return (
    <DeliveryBody
      settings={settings}
      locations={locations}
      manage={manage}
      check={
        resolved && thana !== null
          ? {
              place: districtAndThana(locations, thana),
              line: resolvedLine(resolved, taka),
              noDelivery: resolved.zone.noDelivery,
            }
          : null
      }
      checkFailure={checkFailure}
      onHomeArea={() => {
        setHomeOpen(true);
      }}
      onZone={(zone) => {
        if (zone.isHome || zone.isFallback) setFixed(zone);
        else setZoneOpen(zone);
      }}
      onAdd={() => {
        setZoneOpen(null);
      }}
      onPerKg={() => {
        setPerKgOpen(true);
      }}
      onCheck={() => {
        setChecking(true);
      }}
      over={
        <>
          {manage ? (
            <>
              <HomeAreaSheet
                open={homeOpen}
                settings={settings}
                locations={locations}
                onSave={(areas) => api.setHomeArea(areas).then(saved)}
                onClose={() => {
                  setHomeOpen(false);
                }}
              />
              <FixedZoneSheet
                zone={fixed}
                settings={settings}
                onSave={(id, change) => api.updateZone(id, change).then(saved)}
                onClose={() => {
                  setFixed(null);
                }}
              />
              <ZoneSheet
                open={zoneOpen !== undefined && deleting === null}
                zone={zoneOpen ?? null}
                settings={settings}
                locations={locations}
                onCreate={(body) => api.createZone(body).then(saved)}
                onUpdate={async (id, change, areas) => {
                  let answer: DeliverySettings | null = null;
                  if (Object.keys(change).length > 0) answer = await api.updateZone(id, change);
                  if (areas) answer = await api.setZoneAreas(id, areas);
                  if (answer) saved(answer);
                }}
                onDelete={(zone) => {
                  setDeleteFailure(null);
                  setDeleting(zone);
                }}
                onClose={() => {
                  setZoneOpen(undefined);
                }}
              />
              <DeleteZoneDialog
                zone={deleting}
                busy={deleteBusy}
                failure={deleteFailure}
                onDelete={remove}
                onClose={() => {
                  setDeleting(null);
                }}
              />
              <InUseSheet
                holders={holders}
                onRestore={(id) => api.restoreProduct(id)}
                onOpen={(id) => {
                  setHolders(null);
                  navigation.navigate('ProductForm', { id, at: Date.now() });
                }}
                onClose={() => {
                  setHolders(null);
                }}
              />
              <PerKgSheet
                open={perKgOpen}
                settings={settings}
                onSave={(value) =>
                  api
                    .setChargePerKg(value)
                    .then(() => api.settings())
                    .then(saved)
                }
                onClose={() => {
                  setPerKgOpen(false);
                }}
              />
            </>
          ) : null}
          <AreaPickSheet
            open={checking}
            mode="thana"
            title={dw('checkAddress')}
            settings={settings}
            locations={locations}
            zoneId={null}
            chosen={[]}
            onAdd={([picked]) => {
              if (picked?.kind === 'thana') setThana(picked.id);
              setChecking(false);
            }}
            onClose={() => {
              setChecking(false);
            }}
          />
        </>
      }
    />
  );
}

/** F-28's page with what it is given: the preview's values, or the shop's. */
export function DeliveryBody(props: {
  settings: DeliverySettings;
  locations: Locations;
  manage: boolean;
  check: CheckShown | null;
  checkFailure: Failure | null;
  onHomeArea: () => void;
  onZone: (zone: DeliveryZone) => void;
  onAdd: () => void;
  onPerKg: () => void;
  onCheck: () => void;
  /** The page's sheets and dialogs. */
  over?: React.ReactNode;
}): React.JSX.Element {
  const { settings, manage } = props;
  const own = ownZones(settings);
  const canAdd = canAddZone(settings);
  return (
    <Page
      title={dw('title')}
      fab={manage && canAdd ? <EFab label={dw('addZone')} onPress={props.onAdd} /> : undefined}
      over={props.over}
    >
      <Pressable
        accessibilityRole="button"
        disabled={!manage}
        onPress={props.onHomeArea}
        style={styles.homeBox}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <T size={12} color={color.onSurfaceVariant}>
            {dw('homeArea')}
          </T>
          <T size={15.5} weight={500} line={1.35}>
            {label(settings.homeArea.label)}
          </T>
        </View>
        {manage ? <Icon name="chev" size={20} color={color.onSurfaceVariant} /> : null}
      </Pressable>
      {zonesInOrder(settings).map((zone) => (
        <ZoneRow
          key={zone.id}
          name={zoneName(zone)}
          sub={zoneLine(zone, settings)}
          charge={zone.noDelivery ? null : taka(zone.charge)}
          {...(manage
            ? {
                onPress: () => {
                  props.onZone(zone);
                },
              }
            : {})}
        />
      ))}
      {own.length === 0 ? (
        <View style={{ paddingTop: 4 }}>
          <Lead>{dw('zonesNone')}</Lead>
        </View>
      ) : !canAdd ? (
        <View style={{ paddingTop: 4 }}>
          <Lead>{dw('zonesFull')}</Lead>
        </View>
      ) : null}
      <ZoneRow
        icon="scale"
        name={dw('perKg')}
        charge={taka(settings.extraDeliveryChargePerKg)}
        {...(manage ? { onPress: props.onPerKg } : {})}
      />
      <View style={styles.checkWrap}>
        <Btn
          small
          tone="outline"
          icon="pin"
          label={dw('checkAddress')}
          onPress={props.onCheck}
          style={{ gap: 8 }}
        />
      </View>
      {props.check ? (
        <View
          style={[styles.result, props.check.noDelivery ? { backgroundColor: '#eef1f0' } : null]}
        >
          <Icon name="pin" size={20} color={props.check.noDelivery ? '#24302e' : '#0b2a63'} />
          <View style={{ flex: 1 }}>
            <T size={13.5} weight={600} color={props.check.noDelivery ? '#24302e' : '#0b2a63'}>
              {props.check.place}
            </T>
            <T size={13.5} color={props.check.noDelivery ? '#24302e' : '#0b2a63'} line={1.5}>
              {props.check.line}
            </T>
          </View>
        </View>
      ) : null}
      {props.checkFailure ? <ErrorNote failure={props.checkFailure} saving={false} /> : null}
    </Page>
  );
}

/** The sketch's `z()`: a zone's tile, its name and line, and the charge in bold (or ডেলিভারি নেই). */
function ZoneRow(props: {
  name: string;
  sub?: string;
  /** Null when the zone has no delivery. */
  charge: string | null;
  icon?: string;
  onPress?: () => void;
}): React.JSX.Element {
  const body = (
    <>
      {props.icon ? (
        <LeadTile icon={props.icon} />
      ) : (
        <LeadTile icon="truck" bg="#d3f2ee" fg="#043b36" />
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={15.5} weight={500} line={1.35}>
          {props.name}
        </T>
        {props.sub ? (
          <T size={13} color={color.onSurfaceVariant} line={1.4} lines={1}>
            {props.sub}
          </T>
        ) : null}
      </View>
      {props.charge === null ? (
        <Tag label={dw('noDelivery')} bg="#ffdad6" fg="#7a1a12" />
      ) : (
        <T size={14} weight={700}>
          {props.charge}
        </T>
      )}
    </>
  );
  return props.onPress ? (
    <Pressable
      accessibilityRole="button"
      onPress={props.onPress}
      android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
      style={styles.zone}
    >
      {body}
    </Pressable>
  ) : (
    <View style={styles.zone}>{body}</View>
  );
}

const styles = StyleSheet.create({
  homeBox: {
    marginHorizontal: 16,
    marginBottom: 8,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: color.surfaceLow,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 56,
  },
  zone: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 10,
    paddingHorizontal: 16,
    minHeight: 56,
  },
  checkWrap: { paddingVertical: 8, paddingHorizontal: 16, alignItems: 'flex-start' },
  result: {
    marginHorizontal: 16,
    marginBottom: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: '#e8f0ff',
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
  },
});
