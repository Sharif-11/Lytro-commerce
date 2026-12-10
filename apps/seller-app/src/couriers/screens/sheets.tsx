import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Radio } from '../../billing/ui';
import { DialogButton } from '../../catalogue/ui';
import { failureOf, useLoad, type Failure } from '../../hub/hub-context';
import type { CourierKey } from '../../hub/model';
import { CheckBox, Dialog, DialogText } from '../../hub/ui/dialog';
import { ErrorNote } from '../../hub/ui/failure';
import { Field } from '../../hub/ui/field';
import { Btn, Icon, Note, Sheet, SkeletonRows, T } from '../../hub/ui/kit';
import { color, font } from '../../ui/theme';
import type { CouriersApi } from '../couriers-api';
import type {
  CourierAdapter,
  CourierConnected,
  MessageAddress,
  PickupStore,
  PickupStoreAdded,
  StorePlace,
} from '../model';
import {
  connectBody,
  connectFields,
  connectReady,
  connectWords,
  fieldLabel,
  fieldProblems,
  isSecret,
  newStoreBody,
  newStoreDraft,
  pasteSteps,
  refusalText,
  storeAddedOutcome,
  storeChoice,
  storeProblems,
  tokenLabel,
  type ConnectMode,
  type StoreDraft,
} from '../rules';
import { CopyField, KeyField, StepsBox } from '../ui';
import { crw } from '../words';

/** A sheet's foot: its one main action, and a text button under it, 16dp from the sides (the sketch's F-09). */
function SheetFoot(props: { children: React.ReactNode }): React.JSX.Element {
  return <View style={styles.foot}>{props.children}</View>;
}

/** A muted line in a sheet (the sketch's `padding:0 20px 12px;font-size:12.5px`). */
function Muted(props: { children: string }): React.JSX.Element {
  return (
    <View style={styles.muted}>
      <T size={12.5} color={color.onSurfaceVariant} line={1.45}>
        {props.children}
      </T>
    </View>
  );
}

/** OPERATOR-CREATED-SHOPS-PLAN CS-5: in a Lytro setup session a courier's keys are the owner's alone. */
function SetupLock(): React.JSX.Element {
  return (
    <Note kind="info" icon="lock" sub={crw('csLockedCourier')}>
      {crw('csLockedTitle')}
    </Note>
  );
}

/**
 * F-09 as drawn, from what the sheet holds: the courier's own fields, named as its panel names them, every key masked
 * as it is typed (SEC-08); Pathao's password said to be used once; RedX's area on every booking; the check making no
 * parcel; টেস্ট করে কানেক্ট করুন.
 */
export function ConnectSheetBody(props: {
  open: boolean;
  adapter: CourierAdapter;
  mode: ConnectMode;
  values: Readonly<Record<string, string>>;
  onValue: (field: string, value: string) => void;
  busy: boolean;
  refusal: string | null;
  inSetup: boolean;
  onSend: () => void;
  onClose: () => void;
  /** The preview's first field drawn focused, as the sketch draws a token being pasted. */
  focusLook?: boolean;
}): React.JSX.Element {
  const fields = connectFields(props.adapter, props.mode);
  const words = connectWords(props.adapter, props.mode);
  const ready = connectReady(fields, props.values, props.mode);
  return (
    <Sheet open={props.open} onClose={props.onClose} title={words.title} sub={words.lead} scroll>
      {props.inSetup ? <SetupLock /> : null}
      {props.refusal ? (
        <Note kind="err" icon="warn">
          {props.refusal}
        </Note>
      ) : null}
      {fields.map((field, index) => (
        <KeyField
          key={field}
          label={fieldLabel(field)}
          value={props.values[field] ?? ''}
          onChange={(text) => {
            props.onValue(field, text);
          }}
          secret={isSecret(field)}
          email={field === 'username'}
          {...(props.mode === 'connect'
            ? field === 'username'
              ? { placeholder: 'you@example.com' }
              : {}
            : isSecret(field) || field === 'username'
              ? { placeholder: '••••••••' }
              : {})}
          {...(field === 'password' && props.mode === 'connect' ? { help: crw('crPtPass') } : {})}
          {...(props.focusLook === true && index === 0 ? { focusLook: true } : {})}
        />
      ))}
      {props.mode === 'connect' && props.adapter.needsArea ? (
        <Note kind="calm" icon="infoFilled" fit>
          {crw('crRxArea')}
        </Note>
      ) : null}
      {props.mode === 'login' ? null : <Muted>{crw('crTesting')}</Muted>}
      <SheetFoot>
        <Btn
          label={words.button}
          busy={props.busy}
          disabled={!ready || props.inSetup}
          onPress={props.onSend}
          style={{ alignSelf: 'stretch' }}
        />
      </SheetFoot>
    </Sheet>
  );
}

/**
 * Connecting a courier, new keys, or Pathao's login again (CRR-02, CRR-03). The keys live only in this sheet: shown
 * once as typed, sent in the body, gone when it closes (it is drawn only while open), never logged.
 */
export function ConnectSheet(props: {
  api: CouriersApi;
  adapter: CourierAdapter;
  mode: ConnectMode;
  inSetup: boolean;
  onClose: () => void;
  onConnected: (connected: CourierConnected) => void;
}): React.JSX.Element {
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const fields = connectFields(props.adapter, props.mode);
  return (
    <ConnectSheetBody
      open
      adapter={props.adapter}
      mode={props.mode}
      values={values}
      onValue={(field, value) => {
        setValues((now) => ({ ...now, [field]: value }));
      }}
      busy={busy}
      refusal={refusal}
      inSetup={props.inSetup}
      onClose={props.onClose}
      onSend={() => {
        setBusy(true);
        setRefusal(null);
        props.api
          .connect(connectBody(props.adapter.key, fields, values))
          .then((connected) => {
            setValues({});
            props.onConnected(connected);
          })
          .catch((error: unknown) => {
            setRefusal(refusalText(failureOf(error), props.adapter));
          })
          .finally(() => {
            setBusy(false);
          });
      }}
    />
  );
}

/**
 * The paste step (the web's PasteSheet): the address and the token with কপি, then numbered steps naming the panel's
 * own menu words. Just connected, it can be left for later (Lytro then asks once a night); shown again from the
 * connection, it says the address is the shop's alone and offers a new one.
 */
export function PasteSheet(props: {
  courier: CourierKey;
  name: string;
  address: MessageAddress | null;
  again: boolean;
  onClose: () => void;
  onNewPair?: () => void;
}): React.JSX.Element {
  const token = tokenLabel(props.courier);
  return (
    <Sheet
      open
      onClose={props.onClose}
      title={props.again ? crw('crPaste') : crw('crConnectedT', { c: props.name })}
      scroll
    >
      {props.again ? null : (
        <View style={styles.paragraph}>
          <T size={15} line={1.5}>
            {crw('crPasteNow', { c: props.name })}
          </T>
        </View>
      )}
      {props.address ? (
        <>
          <CopyField label={crw('crAddress')} value={props.address.address} />
          {token ? <CopyField label={token} value={props.address.token} /> : null}
        </>
      ) : (
        <SkeletonRows rows={1} />
      )}
      <StepsBox steps={pasteSteps(props.courier)} />
      <Muted>{props.again ? crw('crAddrPrivate') : crw('crOptional')}</Muted>
      {props.again && props.onNewPair ? (
        <View style={{ paddingHorizontal: 16, paddingBottom: 8, alignItems: 'flex-start' }}>
          <Btn
            small
            tone="outline"
            icon="refresh"
            label={crw('crNewPair')}
            onPress={props.onNewPair}
          />
        </View>
      ) : null}
      <SheetFoot>
        {props.again ? (
          <Btn label={crw('crDone')} onPress={props.onClose} style={{ alignSelf: 'stretch' }} />
        ) : (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Btn
              tone="outline"
              label={crw('crLater')}
              onPress={props.onClose}
              style={{ flex: 1 }}
            />
            <Btn label={crw('crDone')} onPress={props.onClose} style={{ flex: 1 }} />
          </View>
        )}
      </SheetFoot>
    </Sheet>
  );
}

/** Get a new address (the web's NewAddressDialog): the old one stops at once, and the new one must be pasted again. */
export function NewAddressDialog(props: {
  api: CouriersApi;
  courier: CourierKey;
  onClose: () => void;
  onMade: (address: MessageAddress) => void;
}): React.JSX.Element {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  return (
    <Dialog
      open
      onClose={props.onClose}
      title={crw('crNewPair')}
      buttons={
        <>
          <DialogButton
            label={crw('crNewPair')}
            tone="filled"
            busy={busy}
            onPress={() => {
              setBusy(true);
              props.api
                .newAddress(props.courier)
                .then(props.onMade)
                .catch((error: unknown) => {
                  setFailure(failureOf(error));
                })
                .finally(() => {
                  setBusy(false);
                });
            }}
          />
          <DialogButton label={crw('crKeep')} tone="text" onPress={props.onClose} />
        </>
      }
    >
      <DialogText>{crw('crNewPairD')}</DialogText>
      {failure ? (
        <View style={{ marginTop: 12, marginHorizontal: -16 }}>
          <ErrorNote failure={failure} saving={false} />
        </View>
      ) : null}
    </Dialog>
  );
}

/**
 * Disconnect (the web's DisconnectDialog, CRR-20): its keys and message address go; parcels already booked keep their
 * record, but no new news of them can arrive. A retiring courier can't be connected again once disconnected.
 */
export function DisconnectDialog(props: {
  open: boolean;
  name: string;
  retiring: boolean;
  busy: boolean;
  failure: Failure | null;
  onDisconnect: () => void;
  onClose: () => void;
}): React.JSX.Element {
  return (
    <Dialog
      open={props.open}
      onClose={props.onClose}
      title={crw('crDiscT', { c: props.name })}
      buttons={
        <>
          <DialogButton
            label={crw('crDisconnect')}
            tone="danger"
            busy={props.busy}
            onPress={props.onDisconnect}
          />
          <DialogButton label={crw('crKeep')} tone="text" onPress={props.onClose} />
        </>
      }
    >
      <DialogText>
        {props.retiring
          ? `${crw('crDiscD')} ${crw('crDiscRetiring', { c: props.name })}`
          : crw('crDiscD')}
      </DialogText>
      {props.failure ? (
        <View style={{ marginTop: 12, marginHorizontal: -16 }}>
          <ErrorNote failure={props.failure} saving={false} />
        </View>
      ) : null}
    </Dialog>
  );
}

/**
 * The pickup store (the web's StoreSheet, Slice 6.3): every booking with this courier leaves from it, as the courier
 * lists them; an inactive one shows but can't be chosen. Where the courier makes stores through its API, a new one is
 * added from here; with none at all, adding one is the one thing to do.
 */
export function StoreSheet(props: {
  api: CouriersApi;
  courier: CourierKey;
  name: string;
  canAdd: boolean;
  onClose: () => void;
  onSaved: () => void;
  onToast: (text: string) => void;
}): React.JSX.Element {
  const { api, courier } = props;
  const stores = useLoad(() => api.stores(courier), [api, courier]);
  const [tapped, setTapped] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [waitingId, setWaitingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const list: readonly PickupStore[] = stores.data?.stores ?? [];
  const choice = storeChoice(list, stores.data?.chosenId ?? null, tapped);
  const empty = !stores.loading && stores.error === null && list.length === 0;
  const waiting =
    waitingId !== null && list.some((store) => store.id === waitingId && !store.active);

  if (adding) {
    return (
      <NewStoreSheet
        api={api}
        courier={courier}
        name={props.name}
        currentStore={choice.current}
        onClose={() => {
          setAdding(false);
        }}
        onAdded={(added) => {
          setAdding(false);
          stores.reload();
          const outcome = storeAddedOutcome(added);
          if (outcome.kind === 'waiting') {
            setWaitingId(outcome.id);
            return;
          }
          props.onToast(outcome.kind === 'chosen' ? crw('crStoreAdded') : crw('crStoreAddedKept'));
          if (outcome.kind === 'chosen') props.onSaved();
        }}
      />
    );
  }

  if (empty && props.canAdd) {
    return (
      <Sheet open onClose={props.onClose} title={crw('crStoreT')}>
        <View style={styles.emptyStore}>
          <Icon name="store" size={28} color={color.primary} />
          <T size={16} weight={700} style={{ textAlign: 'center' }}>
            {crw('crStoreEmptyT', { c: props.name })}
          </T>
          <T size={14} color={color.onSurfaceVariant} line={1.5} style={{ textAlign: 'center' }}>
            {crw('crStoreEmptyD', { c: props.name })}
          </T>
        </View>
        <SheetFoot>
          <Btn
            icon="add"
            label={crw('crStoreAdd')}
            onPress={() => {
              setAdding(true);
            }}
            style={{ alignSelf: 'stretch' }}
          />
        </SheetFoot>
      </Sheet>
    );
  }

  return (
    <Sheet open onClose={props.onClose} title={crw('crStoreT')} scroll>
      {waiting ? (
        <Note kind="blue">
          {choice.current
            ? crw('crStoreWaiting', { c: props.name, s: choice.current })
            : crw('crStoreWaitingNone', { c: props.name })}
        </Note>
      ) : (
        <View style={styles.paragraph}>
          <T size={13.5} color={color.onSurfaceVariant} line={1.5}>
            {crw('crStoreD', { c: props.name })}
          </T>
        </View>
      )}
      {stores.error ? <ErrorNote failure={failureOf(stores.error)} saving={false} /> : null}
      {failure ? <ErrorNote failure={failure} /> : null}
      {stores.loading && !stores.data ? (
        <SkeletonRows rows={2} />
      ) : (
        list.map((store) => (
          <Pressable
            key={store.id}
            accessibilityRole="radio"
            accessibilityState={{ checked: choice.picked === store.id, disabled: !store.active }}
            disabled={!store.active}
            onPress={() => {
              setTapped(store.id);
            }}
            style={[styles.storeRow, store.active ? null : { opacity: 0.55 }]}
          >
            <Radio on={choice.picked === store.id} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <T size={15} weight={500}>
                  {store.name}
                </T>
                {store.active ? null : (
                  <View style={styles.offTag}>
                    <T size={12} weight={600} color={color.onSurfaceVariant} line={1.2} clip>
                      {crw('crStoreOff')}
                    </T>
                  </View>
                )}
              </View>
              {store.address ? (
                <T size={13} color={color.onSurfaceVariant} line={1.4}>
                  {store.address}
                </T>
              ) : null}
            </View>
          </Pressable>
        ))
      )}
      {props.canAdd ? (
        <>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setAdding(true);
            }}
            style={styles.addRow}
          >
            <View style={styles.addTile}>
              <Icon name="add" size={20} color={color.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <T size={15} weight={500}>
                {crw('crStoreAdd')}
              </T>
              <T size={13} color={color.onSurfaceVariant}>
                {crw('crStoreAddD', { c: props.name })}
              </T>
            </View>
            <Icon name="chev" size={20} color={color.onSurfaceVariant} />
          </Pressable>
          <View style={styles.panelNote}>
            <Icon name="info" size={16} color={color.onSurfaceVariant} />
            <T size={13} color={color.onSurfaceVariant} line={1.45} style={{ flex: 1 }}>
              {crw('crStorePanel', { c: props.name })}
            </T>
          </View>
        </>
      ) : null}
      <SheetFoot>
        <Btn
          label={crw('save')}
          busy={busy}
          disabled={!choice.canSave}
          onPress={() => {
            if (choice.picked === null) return;
            setBusy(true);
            setFailure(null);
            api
              .setStore(courier, choice.picked)
              .then(() => {
                props.onSaved();
              })
              .catch((error: unknown) => {
                setFailure(failureOf(error));
              })
              .finally(() => {
                setBusy(false);
              });
          }}
          style={{ alignSelf: 'stretch' }}
        />
      </SheetFoot>
    </Sheet>
  );
}

/** A city, zone or area to pick, from the courier's own list, with a search over it. */
function PlaceSheet(props: {
  title: string;
  places: readonly StorePlace[] | null;
  loading: boolean;
  onPick: (place: StorePlace) => void;
  onClose: () => void;
}): React.JSX.Element {
  const [typed, setTyped] = useState('');
  const shown = useMemo(() => {
    const words = typed.trim().toLowerCase();
    return (props.places ?? []).filter(
      (place) => words === '' || place.name.toLowerCase().includes(words),
    );
  }, [props.places, typed]);
  return (
    <Sheet open onClose={props.onClose} title={props.title}>
      <View style={styles.search}>
        <Icon name="search" size={20} />
        <TextInput
          value={typed}
          onChangeText={setTyped}
          placeholder={crw('crStorePick')}
          placeholderTextColor={color.onSurfaceVariant}
          style={styles.searchInput}
        />
      </View>
      <ScrollView style={{ maxHeight: 420 }} keyboardShouldPersistTaps="handled">
        {props.loading && !props.places ? <SkeletonRows rows={3} /> : null}
        {shown.map((place) => (
          <Pressable
            key={place.id}
            accessibilityRole="button"
            onPress={() => {
              props.onPick(place);
            }}
            android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
            style={styles.placeRow}
          >
            <T size={15}>{place.name}</T>
          </Pressable>
        ))}
      </ScrollView>
    </Sheet>
  );
}

/**
 * A new pickup store (the web's NewStoreSheet): made in the courier's own account, with a name, a contact person and
 * mobile, its own city, zone and area (only areas it collects from) and the address. What it would refuse is said
 * first, field by field; what it refuses anyway comes back in its words.
 */
export function NewStoreSheet(props: {
  api: CouriersApi;
  courier: CourierKey;
  name: string;
  currentStore: string | null;
  onClose: () => void;
  onAdded: (added: PickupStoreAdded) => void;
}): React.JSX.Element {
  const { api, courier } = props;
  const [draft, setDraft] = useState<StoreDraft>(() => newStoreDraft(null));
  const [names, setNames] = useState<{ city: string; zone: string; area: string }>({
    city: '',
    zone: '',
    area: '',
  });
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [picking, setPicking] = useState<'city' | 'zone' | 'area' | null>(null);
  const cities = useLoad(() => api.storePlaces(courier, {}), [api, courier]);
  const zones = useLoad(
    () =>
      draft.cityId === ''
        ? Promise.resolve([])
        : api.storePlaces(courier, { cityId: draft.cityId }),
    [api, courier, draft.cityId],
  );
  const areas = useLoad(
    () =>
      draft.zoneId === ''
        ? Promise.resolve([])
        : api.storePlaces(courier, { zoneId: draft.zoneId }),
    [api, courier, draft.zoneId],
  );
  const set = (patch: Partial<StoreDraft>): void => {
    setDraft((now) => ({ ...now, ...patch }));
  };
  const mine = storeProblems(draft);
  const server = failure ? fieldProblems(failure.details) : {};
  const errorOf = (field: keyof StoreDraft): string | undefined =>
    server[field] ?? (tried ? mine[field] : undefined);
  const general = failure !== null && Object.keys(server).length === 0;
  const error = (field: keyof StoreDraft): { error?: string } => {
    const found = errorOf(field);
    return found ? { error: found } : {};
  };

  const pickSheet =
    picking === null ? null : (
      <PlaceSheet
        title={
          picking === 'city'
            ? crw('crStoreCity')
            : picking === 'zone'
              ? crw('crStoreZone')
              : crw('crStoreArea')
        }
        places={picking === 'city' ? cities.data : picking === 'zone' ? zones.data : areas.data}
        loading={
          picking === 'city' ? cities.loading : picking === 'zone' ? zones.loading : areas.loading
        }
        onClose={() => {
          setPicking(null);
        }}
        onPick={(place) => {
          if (picking === 'city') {
            set({ cityId: place.id, zoneId: '', areaId: '' });
            setNames({ city: place.name, zone: '', area: '' });
          } else if (picking === 'zone') {
            set({ zoneId: place.id, areaId: '' });
            setNames((now) => ({ ...now, zone: place.name, area: '' }));
          } else {
            set({ areaId: place.id });
            setNames((now) => ({ ...now, area: place.name }));
          }
          setPicking(null);
        }}
      />
    );

  return (
    <Sheet
      open
      onClose={props.onClose}
      title={crw('crStoreNew')}
      sub={crw('crStoreNewD', { c: props.name })}
      scroll
    >
      {general ? <ErrorNote failure={failure} /> : null}
      {cities.error ? <ErrorNote failure={failureOf(cities.error)} saving={false} /> : null}
      <Field
        label={crw('crStoreName')}
        value={draft.storeName}
        max={50}
        help={crw('crStoreNameH', { c: props.name })}
        onChange={(text) => {
          set({ storeName: text });
        }}
        {...error('storeName')}
      />
      <Field
        label={crw('crStoreContact')}
        value={draft.contactName}
        max={50}
        onChange={(text) => {
          set({ contactName: text });
        }}
        {...error('contactName')}
      />
      <Field
        label={crw('crStorePhone')}
        value={draft.contactNumber}
        keyboard="phone-pad"
        placeholder="01XXXXXXXXX"
        onChange={(text) => {
          set({ contactNumber: text });
        }}
        {...error('contactNumber')}
      />
      <Field
        label={crw('crStoreCity')}
        value={names.city}
        placeholder={crw('crStorePick')}
        onPress={() => {
          setPicking('city');
        }}
        {...error('cityId')}
      />
      <Field
        label={crw('crStoreZone')}
        value={names.zone}
        placeholder={crw('crStorePick')}
        onPress={() => {
          if (draft.cityId !== '') setPicking('zone');
        }}
        {...error('zoneId')}
      />
      <Field
        label={crw('crStoreArea')}
        value={names.area}
        placeholder={crw('crStorePick')}
        help={crw('crStoreAreaH', { c: props.name })}
        onPress={() => {
          if (draft.zoneId !== '') setPicking('area');
        }}
        {...error('areaId')}
      />
      <Field
        label={crw('crStoreAddr')}
        value={draft.storeAddress}
        multiline
        max={120}
        help={crw('crStoreAddrH')}
        onChange={(text) => {
          set({ storeAddress: text });
        }}
        {...error('storeAddress')}
      />
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: draft.use }}
        onPress={() => {
          set({ use: !draft.use });
        }}
        style={styles.checkRow}
      >
        <CheckBox on={draft.use} />
        <View style={{ flex: 1 }}>
          <T size={15} weight={500}>
            {crw('crStoreUse')}
          </T>
          {props.currentStore ? (
            <T size={13} color={color.onSurfaceVariant}>
              {crw('crStoreUseNow', { s: props.currentStore })}
            </T>
          ) : null}
        </View>
      </Pressable>
      <SheetFoot>
        <Btn
          label={crw('crStoreSubmit', { c: props.name })}
          busy={busy}
          onPress={() => {
            setTried(true);
            if (Object.keys(mine).length > 0) return;
            setBusy(true);
            setFailure(null);
            api
              .addStore(courier, newStoreBody(draft))
              .then(props.onAdded)
              .catch((caught: unknown) => {
                setFailure(failureOf(caught));
              })
              .finally(() => {
                setBusy(false);
              });
          }}
          style={{ alignSelf: 'stretch' }}
        />
      </SheetFoot>
      {pickSheet}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  foot: { paddingHorizontal: 16, gap: 6 },
  muted: { paddingHorizontal: 20, paddingBottom: 12 },
  paragraph: { paddingHorizontal: 20, paddingBottom: 12 },
  emptyStore: { alignItems: 'center', gap: 8, paddingHorizontal: 28, paddingVertical: 16 },
  storeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  offTag: {
    height: 24,
    paddingHorizontal: 9,
    borderRadius: 12,
    justifyContent: 'center',
    backgroundColor: '#ececec',
  },
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 60,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderTopWidth: 1,
    borderTopColor: color.outlineVariant,
  },
  addTile: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.secondaryContainer,
  },
  panelNote: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  search: {
    marginHorizontal: 16,
    marginBottom: 8,
    height: 48,
    borderRadius: 24,
    backgroundColor: color.surfaceLow,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  searchInput: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: 15,
    color: color.onSurface,
    padding: 0,
  },
  placeRow: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 20 },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
});
