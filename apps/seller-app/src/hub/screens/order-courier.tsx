import { canBuy } from '../../config';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { color, font } from '../../ui/theme';
import { failureOf, useHub, useLoad, type Failure, type RootParams } from '../hub-context';
import type { BookInput } from '../hub-api';
import type {
  CourierAdapter,
  CourierAreaChoice,
  CourierConnection,
  CourierKey,
  CourierPlace,
  Order,
  OrderSerialItem,
  SentSerials,
} from '../model';
import {
  allows,
  areasInOrder,
  bookFailureOf,
  bookingFee,
  cancelNeedsPanel,
  count,
  creditsText,
  kgText,
  onlyAreaOf,
  taka,
  weightOf,
  type BookFailure,
  type BookingFee,
} from '../rules';
import { Dialog, DialogText, TextButton } from '../ui/dialog';
import { ErrorNote } from '../ui/failure';
import { Field } from '../ui/field';
import { Btn, Choice, Icon, Note, Sheet, SkeletonRows, T } from '../ui/kit';
import { hw, hwOf } from '../words';
import { BrandLogo } from '../../ui/brand-logos';
import { SerialSheet } from './order-steps';

type Step =
  | { kind: 'choose' }
  | { kind: 'redx'; courier: CourierConnection }
  | { kind: 'pathao'; courier: CourierConnection }
  | { kind: 'serials'; courier: CourierConnection; body: BookInput }
  | null;

/**
 * C-19 → C-41, C-42, C-52: booking, native for all three couriers. The connected couriers, the default first;
 * Steadfast books in one tap; RedX asks its area for the thana (C-41); Pathao, for an order with only a written
 * address, its city, zone and area (C-42); an order with IMEIs picks them last (C-52). Sent once per key, so a retried
 * tap never books twice (CRR-07). A lost answer closes the sheet: the order then shows ঠিক করুন (C-49).
 */
export function BookFlow(props: {
  open: boolean;
  order: Order;
  onClose: () => void;
  onBooked: (order: Order, toast: string) => void;
  onLost: () => void;
  onShipByHand: () => void;
  preset?: {
    step: Step;
    couriers: CourierConnection[];
    serials?: OrderSerialItem[];
    fee?: BookingFee;
  };
}): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<NavigationProp<RootParams>>();
  const [step, setStep] = useState<Step>(null);
  const couriers = useLoad(
    () =>
      props.preset
        ? Promise.resolve(props.preset.couriers)
        : props.open
          ? hub.api.couriers()
          : Promise.resolve([] as CourierConnection[]),
    [props.open],
  );
  const serials = useLoad(
    () =>
      props.preset
        ? Promise.resolve(props.preset.serials ?? [])
        : props.open
          ? hub.api.serials(props.order.id)
          : Promise.resolve([] as OrderSerialItem[]),
    [props.open, props.order.id],
  );
  // G-14, G-15 (PREPAID-PLAN PP-15): a usage-fee plan (Basic) pays the order fee in credits when the courier books.
  const charged = hub.me?.tenant?.usageFees === true && allows(hub.viewer, 'balance:read');
  const fee = useLoad(
    () =>
      props.preset?.fee
        ? Promise.resolve(props.preset.fee)
        : props.open && charged
          ? Promise.all([hub.api.balance(), hub.api.currentRates()]).then(([balance, rates]) => {
              const rate = (key: string): string | null =>
                rates.find((each) => each.key === key)?.value ?? null;
              const min = rate('payg_order_fee_min');
              const pct = rate('payg_order_fee_pct');
              if (balance.frozen || min === null || pct === null) return null;
              return bookingFee({
                grandTotal: props.order.grandTotal,
                min,
                pct,
                amount: balance.amount,
                held: balance.held,
              });
            })
          : Promise.resolve(null),
    [props.open, charged],
  );
  const key = useRef(`${props.order.id}-${String(Date.now())}`);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [refusal, setRefusal] = useState<BookFailure | null>(null);
  useEffect(() => {
    if (props.open) {
      setStep(props.preset?.step ?? { kind: 'choose' });
      setFailure(null);
      setRefusal(null);
      key.current = `${props.order.id}-${String(Date.now())}`;
    } else {
      setStep(null);
    }
  }, [props.open, props.order.id]);
  const serialItems = serials.data ?? [];

  const send = (courier: CourierConnection, body: BookInput, withSerials?: SentSerials[]): void => {
    if (serialItems.length > 0 && withSerials === undefined) {
      setStep({ kind: 'serials', courier, body });
      return;
    }
    setBusy(true);
    setFailure(null);
    setRefusal(null);
    hub.api
      .book(
        props.order.id,
        { ...body, ...(withSerials ? { serials: withSerials } : {}) },
        key.current,
      )
      .then((next) => {
        if (next.parcel?.state === 'refused') {
          setRefusal({ kind: 'refused', message: next.parcel.refusal });
          key.current = `${props.order.id}-${String(Date.now())}`;
          return;
        }
        props.onBooked(
          next,
          hw('bookedToast', {
            c: courier.name,
            k: next.parcel?.consignmentId ?? next.parcel?.trackingCode ?? '',
          }),
        );
      })
      .catch((error: unknown) => {
        const said = failureOf(error);
        if (said.offline) {
          setRefusal({ kind: 'down' });
          return;
        }
        const kind = bookFailureOf(said.code, said.details);
        if (kind.kind === 'lost') {
          props.onLost();
          return;
        }
        if (kind.kind === 'other') setFailure(said);
        else setRefusal(kind);
        key.current = `${props.order.id}-${String(Date.now())}`;
      })
      .finally(() => {
        setBusy(false);
      });
  };

  const refusalNote = (name: string): React.JSX.Element | null =>
    refusal === null ? null : refusal.kind === 'refused' ? (
      <>
        <Note kind="err" icon="warn">
          {refusal.message
            ? hw('bookRefused', { c: name, m: refusal.message })
            : hw('crRefusedNone', { c: name })}
        </Note>
        <T size={13.5} line={1.5} style={{ paddingHorizontal: 20, paddingBottom: 12 }}>
          {hw('refusedFix')}
        </T>
      </>
    ) : refusal.kind === 'down' ? (
      <Note kind="info" icon="warn">
        {hw('bookNotAnswering', { c: name })}
      </Note>
    ) : null;

  const close = (): void => {
    if (!busy) props.onClose();
  };
  // C-43: refused in the courier's own words, the order is edited or booked again.
  const refused = refusal?.kind === 'refused';
  const editOrder = (): void => {
    props.onClose();
    navigation.navigate('EditOrder', { id: props.order.id });
  };
  const back = (): void => {
    if (busy) return;
    setFailure(null);
    setRefusal(null);
    setStep({ kind: 'choose' });
  };

  return (
    <>
      <ChooseSheet
        open={props.open && step?.kind === 'choose'}
        order={props.order}
        couriers={couriers.data}
        loading={couriers.loading && couriers.data === null}
        busy={busy}
        note={refusalNote}
        failure={failure}
        fee={fee.data}
        refused={refused}
        onEdit={editOrder}
        onClose={close}
        onShipByHand={props.onShipByHand}
        onPick={(courier) => {
          setFailure(null);
          setRefusal(null);
          if (courier.courierKey === 'redx') setStep({ kind: 'redx', courier });
          else if (courier.courierKey === 'pathao' && props.order.location === null)
            setStep({ kind: 'pathao', courier });
          else send(courier, { courierKey: courier.courierKey });
        }}
      />
      {step?.kind === 'redx' ? (
        <RedxSheet
          open={props.open}
          order={props.order}
          courier={step.courier}
          busy={busy}
          note={refusalNote(step.courier.name)}
          failure={failure}
          refused={refused}
          onEdit={editOrder}
          onClose={back}
          onBook={(areaCode) => {
            send(step.courier, {
              courierKey: 'redx',
              ...(areaCode !== null ? { areaCode } : {}),
            });
          }}
        />
      ) : null}
      {step?.kind === 'pathao' ? (
        <PathaoSheet
          open={props.open}
          order={props.order}
          courier={step.courier}
          busy={busy}
          note={refusalNote(step.courier.name)}
          failure={failure}
          refused={refused}
          onEdit={editOrder}
          onClose={back}
          onBook={(place) => {
            send(step.courier, {
              courierKey: 'pathao',
              cityId: place.cityId,
              zoneId: place.zoneId,
              areaCode: place.areaId,
            });
          }}
        />
      ) : null}
      {step?.kind === 'serials' ? (
        <SerialSheet
          open={props.open}
          order={props.order}
          items={serialItems}
          label={hw('bookWith', { c: step.courier.name })}
          busy={busy}
          failure={failure}
          onClose={back}
          onSend={(sent) => {
            send(step.courier, step.body, sent);
          }}
        />
      ) : null}
    </>
  );
}

/** C-19 (and C-44 for a Pathao login that ended): which courier, the default first. */
function ChooseSheet(props: {
  open: boolean;
  order: Order;
  couriers: CourierConnection[] | null;
  loading: boolean;
  busy: boolean;
  note: (name: string) => React.JSX.Element | null;
  failure: Failure | null;
  fee: BookingFee | null;
  refused: boolean;
  onEdit: () => void;
  onClose: () => void;
  onShipByHand: () => void;
  onPick: (courier: CourierConnection) => void;
}): React.JSX.Element {
  const navigation = useNavigation<NavigationProp<RootParams>>();
  const hub = useHub();
  const usable = (props.couriers ?? []).filter((each) => !each.retiring || each.isDefault);
  const sorted = [...usable].sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
  const [chosen, setChosen] = useState<CourierConnection | null>(null);
  useEffect(() => {
    if (props.open) setChosen(null);
  }, [props.open]);
  const pick = chosen ?? sorted[0] ?? null;
  const place = [props.order.location?.nameBn, props.order.district?.nameBn]
    .filter(Boolean)
    .join(', ');
  const loginEnded = pick?.state === 'login_refused';
  // PL-09 (PLAY-RELEASE-PLAN §2): short of credits in the Play build, the sheet is G-15's as drawn -- the fee, the
  // shortfall, বুক করুন greyed and Lytro's chat; there is nothing to choose a courier for until credits come.
  const playShort =
    !canBuy() && pick !== null && props.fee !== null && props.fee.more > 0 && !loginEnded;
  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={
        loginEnded
          ? hw('bookWith', { c: pick.name })
          : playShort
            ? 'কুরিয়ারে বুক করুন'
            : hw('bookT')
      }
      sub={
        loginEnded || playShort ? undefined : hw('bookD', { a: taka(props.order.due), p: place })
      }
      scroll
    >
      {loginEnded ? null : props.loading ? <SkeletonRows rows={2} /> : null}
      {!props.loading && sorted.length === 0 ? <Note kind="calm">{hw('noCourier')}</Note> : null}
      {loginEnded || playShort
        ? null
        : sorted.map((each) => (
            <Choice
              key={each.courierKey}
              on={pick?.courierKey === each.courierKey}
              title={each.name}
              sub={
                each.courierKey === 'redx'
                  ? hw('bookRedx')
                  : each.courierKey === 'pathao' && props.order.location === null
                    ? hw('bookPathao')
                    : hw('bookReady')
              }
              onPress={() => {
                setChosen(each);
              }}
              // Item 19: the courier's own mark beside its name.
              right={<BrandLogo brand={each.courierKey} height={20} maxWidth={72} />}
              extra={
                each.isDefault ? (
                  <View style={styles.defaultTag}>
                    <T size={11.5} weight={700} color="#06201c" line={1.3}>
                      {hw('isDefault')}
                    </T>
                  </View>
                ) : null
              }
            />
          ))}
      {loginEnded ? (
        <>
          <Note kind="info" icon="lock">
            {hw('crLoginNeeded')}
          </Note>
          <View style={[styles.pad, { gap: 6 }]}>
            <Btn
              label={hw('crLogInAgain')}
              onPress={() => {
                props.onClose();
                navigation.navigate('Web', { path: `/${hub.slug}/settings/couriers/pathao` });
              }}
            />
            <Btn
              tone="text"
              label={hw('crOtherCourier')}
              onPress={() => {
                setChosen(sorted.find((each) => each.state !== 'login_refused') ?? null);
              }}
            />
          </View>
        </>
      ) : (
        <>
          {pick && props.fee ? <FeeRows order={props.order} fee={props.fee} /> : null}
          {pick && !playShort ? props.note(pick.name) : null}
          <ErrorNote failure={props.failure} />
          <View style={[styles.pad, { marginTop: 4 }]}>
            {pick && props.fee && props.fee.more > 0 ? (
              canBuy() ? (
                <Btn
                  label={hw('feeTopUp')}
                  onPress={() => {
                    props.onClose();
                    navigation.navigate('Web', { path: `/${hub.slug}/balance` });
                  }}
                />
              ) : (
                // PL-09 (PLAY-RELEASE-PLAN §2): the Play build has no top-up; বুক করুন greyed, then Lytro's chat
                // (decision 5).
                <View style={{ gap: 8 }}>
                  <Btn
                    tone="grey"
                    label="বুক করুন"
                    disabled
                    textColor="#6a7875"
                    onPress={() => undefined}
                    style={{ backgroundColor: '#e3ebe9', opacity: 1 }}
                  />
                  <Btn
                    tone="outline"
                    icon="chat"
                    label="লিট্রো সাপোর্টে যোগাযোগ করুন"
                    style={{ backgroundColor: '#ffffff' }}
                    onPress={() => {
                      props.onClose();
                      navigation.navigate('Chat');
                    }}
                  />
                </View>
              )
            ) : pick ? (
              <BookButton
                label={hw('bookWith', { c: pick.name })}
                busy={props.busy}
                refused={props.refused}
                onEdit={props.onEdit}
                onPress={() => {
                  props.onPick(pick);
                }}
              />
            ) : (
              <Btn
                icon="truck"
                label={hw('shipHand')}
                onPress={() => {
                  props.onClose();
                  props.onShipByHand();
                }}
              />
            )}
          </View>
        </>
      )}
    </Sheet>
  );
}

/**
 * G-14, G-15: the order's total, the Lytro fee in credits (its percentage and minimum, never a taka-to-credit rate),
 * and the credits after booking; when they don't cover it, the credits the shop has and how many more it needs.
 */
function FeeRows(props: { order: Order; fee: BookingFee }): React.JSX.Element {
  const short = props.fee.more > 0;
  const row = (label: string, value: string): React.JSX.Element => (
    <View key={label} style={styles.kv}>
      <T size={14.5} color={color.onSurfaceVariant} style={{ flex: 1 }}>
        {label}
      </T>
      <T size={14.5} weight={600} style={{ textAlign: 'right' }}>
        {value}
      </T>
    </View>
  );
  return (
    <>
      <View style={styles.kvs}>
        {row(hw('feeTotal'), taka(props.order.grandTotal))}
        {row(
          hw('feeLine', { p: props.fee.pct, m: props.fee.min.toLocaleString('en-US') }),
          creditsText(props.fee.fee),
        )}
        {short
          ? row(hw('feeHave'), creditsText(props.fee.have))
          : row(hw('feeAfter'), creditsText(props.fee.after))}
      </View>
      {short ? (
        <Note kind="err" icon="warn">
          {hw('feeMore', { n: props.fee.more.toLocaleString('en-US') })}
        </Note>
      ) : null}
    </>
  );
}

/** The book button; after a refusal (C-43), অর্ডার এডিট beside আবার চেষ্টা করুন. */
function BookButton(props: {
  label: string;
  busy: boolean;
  disabled?: boolean;
  refused: boolean;
  onEdit?: () => void;
  onPress: () => void;
}): React.JSX.Element {
  if (props.refused)
    return (
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {props.onEdit ? (
          <Btn
            tone="outline"
            icon="edit"
            label={hw('editOrder')}
            onPress={props.onEdit}
            style={{ flex: 1 }}
          />
        ) : null}
        <Btn
          label={hw('crTryAgain')}
          busy={props.busy}
          disabled={props.disabled}
          onPress={props.onPress}
          style={{ flex: 1.3 }}
        />
      </View>
    );
  return (
    <Btn
      icon="truck"
      label={props.label}
      busy={props.busy}
      disabled={props.disabled}
      onPress={props.onPress}
    />
  );
}

/** The sketch's figure box: a label over a bold amount (C-41's COD and weight). */
function Figure(props: { label: string; value: string }): React.JSX.Element {
  return (
    <View style={styles.figure}>
      <T size={12} color={color.onSurfaceVariant}>
        {props.label}
      </T>
      <T size={14} weight={700}>
        {props.value}
      </T>
    </View>
  );
}

/** The sketch's radio (`rad`). */
function Radio(props: { on: boolean }): React.JSX.Element {
  return <View style={[styles.radio, props.on ? styles.radioOn : null]} />;
}

/** A search box inside a sheet, its words read after a pause. */
function useTyped(initial: string): [string, string, (text: string) => void] {
  const [typed, setTyped] = useState(initial);
  const [settled, setSettled] = useState(initial);
  useEffect(() => {
    const timer = setTimeout(() => {
      setSettled(typed.trim());
    }, 300);
    return () => {
      clearTimeout(timer);
    };
  }, [typed]);
  return [typed, settled, setTyped];
}

/**
 * C-41 (CUS-12): RedX's own area for the thana, the likely one marked সম্ভবত; the thana's one area is taken by itself;
 * পুরো <district>-এ খুঁজুন searches the rest. An order with only a written address picks the district first (§7.2).
 */
function RedxSheet(props: {
  open: boolean;
  order: Order;
  courier: CourierConnection;
  busy: boolean;
  note: React.JSX.Element | null;
  failure: Failure | null;
  refused?: boolean;
  onEdit?: () => void;
  onClose: () => void;
  onBook: (areaCode: string | null) => void;
  presetAreas?: { thana: CourierAreaChoice[]; zilla: CourierAreaChoice[] };
}): React.JSX.Element {
  const hub = useHub();
  const order = props.order;
  const addressOnly = order.location === null;
  const [searching, setSearching] = useState(false);
  const [zillaId, setZillaId] = useState<number | null>(null);
  const [typed, q, setTyped] = useTyped('');
  const [area, setArea] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const last = useLoad(
    () => (addressOnly ? hub.api.lastCourierPlace('redx', order.id) : Promise.resolve(null)),
    [order.id],
  );
  useEffect(() => {
    const place = last.data;
    if (!addressOnly || place?.zillaId == null || zillaId !== null) return;
    setZillaId(place.zillaId);
    setTyped(place.name ?? '');
    setArea(place.areaCode);
  }, [last.data]);
  const locations = useLoad(
    () => (addressOnly ? hub.api.locations() : Promise.resolve(null)),
    [addressOnly],
  );
  const asking = !addressOnly || zillaId !== null;
  const areas = useLoad(
    () =>
      props.presetAreas
        ? Promise.resolve(props.presetAreas)
        : asking
          ? hub.api.courierAreas('redx', order.id, searching || addressOnly ? q : '', zillaId)
          : Promise.resolve({ thana: [], zilla: [] }),
    [asking, searching, q, zillaId],
  );
  const thana = areasInOrder(areas.data?.thana ?? []);
  const only = searching || addressOnly ? null : onlyAreaOf(thana);
  useEffect(() => {
    // The likely area is chosen to start, as the sketch draws it.
    if (area === null && !searching && !addressOnly) {
      const likely = thana.find((each) => each.suggested);
      if (likely) setArea(likely.areaCode);
    }
  }, [areas.data]);
  const zillaName =
    order.district?.nameBn ??
    locations.data?.zillas.find((each) => each.id === zillaId)?.nameBn ??
    '';
  const list = searching || addressOnly ? (areas.data?.zilla ?? []) : thana;
  const weight = weightOf(order);
  const book = (): void => {
    if (only) {
      props.onBook(null);
      return;
    }
    if (area === null) {
      setMissing(true);
      return;
    }
    props.onBook(area);
  };
  const row = (each: CourierAreaChoice): React.JSX.Element => (
    <Pressable
      key={each.areaCode}
      accessibilityRole="radio"
      accessibilityState={{ checked: area === each.areaCode }}
      onPress={() => {
        setArea(each.areaCode);
        setMissing(false);
      }}
      style={styles.areaRow}
    >
      <Radio on={area === each.areaCode} />
      <T size={15} style={{ flex: 1 }}>
        {each.name}
      </T>
      {each.suggested ? (
        <View style={styles.likely}>
          <T size={11.5} weight={700} color="#06201c" line={1.3}>
            {hw('crAreaSuggested')}
          </T>
        </View>
      ) : null}
    </Pressable>
  );
  const zillas = [...(locations.data?.zillas ?? [])]
    .filter(
      (each) =>
        typed.trim() === '' ||
        each.nameBn.includes(typed.trim()) ||
        each.nameEn.toLowerCase().includes(typed.trim().toLowerCase()),
    )
    .slice(0, 8);
  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={hw('bookWith', { c: props.courier.name })}
      sub={order.deliveryAddress ? `${hw('crAddrWrote')}: ${order.deliveryAddress}` : undefined}
      scroll
    >
      <View style={styles.figures}>
        <Figure label={hw('crCod')} value={taka(order.due)} />
        <Figure label={hw('crWeight')} value={kgText(weight.kg)} />
      </View>
      {addressOnly && zillaId === null ? (
        <>
          <T size={13.5} color={color.onSurfaceVariant} style={styles.hint}>
            {hw('crZillaHint', { c: props.courier.name })}
          </T>
          <SearchBox value={typed} onChange={setTyped} placeholder={hw('zilla')} />
          {zillas.map((each) => (
            <Pressable
              key={each.id}
              onPress={() => {
                setZillaId(each.id);
                setTyped('');
              }}
              style={styles.areaRow}
            >
              <Radio on={false} />
              <T size={15} style={{ flex: 1 }}>
                {each.nameBn}
              </T>
            </Pressable>
          ))}
        </>
      ) : (
        <>
          <T size={14} weight={700} style={styles.areaHead}>
            {searching || addressOnly
              ? `${hw('crArea', { c: props.courier.name })} · ${hw('crAreaSearch', { z: zillaName })}`
              : `${hw('crArea', { c: props.courier.name })} · ${hw('crAreaIn', { p: order.location?.nameBn ?? '' })}`}
          </T>
          {searching || addressOnly ? (
            <SearchBox
              value={typed}
              onChange={setTyped}
              placeholder={hw('crAreaSearch', { z: zillaName })}
            />
          ) : null}
          {areas.loading && areas.data === null ? <SkeletonRows rows={2} /> : null}
          {only ? (
            <>
              {row(only)}
              <T size={12.5} color={color.onSurfaceVariant} style={styles.hint}>
                {hw('crAreaAuto')}
              </T>
            </>
          ) : (
            list.map(row)
          )}
          {!searching && !addressOnly ? (
            <View style={{ paddingTop: 2, paddingHorizontal: 20, paddingBottom: 10 }}>
              <TextButton
                style={{ paddingVertical: 0 }}
                icon="search"
                label={hw('crAreaSearch', { z: zillaName })}
                onPress={() => {
                  setSearching(true);
                  setArea(null);
                }}
              />
            </View>
          ) : null}
          {missing ? (
            <T size={13} weight={500} color={color.error} style={styles.hint}>
              {hw('crAreaNeed')}
            </T>
          ) : null}
        </>
      )}
      {props.note}
      <ErrorNote failure={props.failure} />
      <View style={styles.pad}>
        <BookButton
          label={hw('bookWith', { c: props.courier.name })}
          busy={props.busy}
          disabled={addressOnly && zillaId === null}
          refused={props.refused === true}
          onEdit={props.onEdit}
          onPress={book}
        />
      </View>
    </Sheet>
  );
}

function SearchBox(props: {
  value: string;
  onChange: (text: string) => void;
  placeholder: string;
}): React.JSX.Element {
  return (
    <View style={styles.search}>
      <Icon name="search" size={20} />
      <TextInput
        value={props.value}
        onChangeText={props.onChange}
        placeholder={props.placeholder}
        placeholderTextColor={color.onSurfaceVariant}
        maxLength={100}
        style={styles.searchInput}
      />
    </View>
  );
}

/** Pathao's city, zone and area, picked one after another; empty until picked. */
interface PlacePick {
  cityId: string;
  zoneId: string;
  areaId: string;
}

/**
 * C-42 (§7.2): Pathao for an order with only a written address. The address and what to do, then Pathao's শহর, জোন and
 * এরিয়া, each list read once the one before is picked; the customer's last pick with Pathao starts it. Pathao takes whole
 * taka, so a paisa amount is asked rounded up, the order keeping its own.
 */
function PathaoSheet(props: {
  open: boolean;
  order: Order;
  courier: CourierConnection;
  busy: boolean;
  note: React.JSX.Element | null;
  failure: Failure | null;
  refused?: boolean;
  onEdit?: () => void;
  onClose: () => void;
  onBook: (place: PlacePick) => void;
  preset?: {
    place: PlacePick;
    names: [string, string, string];
    open: 'city' | 'zone' | 'area' | null;
  };
}): React.JSX.Element {
  const hub = useHub();
  const order = props.order;
  const [place, setPlace] = useState<PlacePick>(
    props.preset?.place ?? { cityId: '', zoneId: '', areaId: '' },
  );
  const [names, setNames] = useState<[string, string, string]>(props.preset?.names ?? ['', '', '']);
  const [opened, setOpened] = useState<'city' | 'zone' | 'area' | null>(props.preset?.open ?? null);
  const started = useRef(props.preset !== undefined);
  const last = useLoad(
    () => (props.preset ? Promise.resolve(null) : hub.api.lastCourierPlace('pathao', order.id)),
    [order.id],
  );
  const level = opened;
  const options = useLoad(
    () =>
      level === null || props.preset
        ? Promise.resolve([] as CourierPlace[])
        : hub.api.courierPlaces(
            'pathao',
            order.id,
            level === 'city'
              ? {}
              : level === 'zone'
                ? { cityId: place.cityId }
                : { zoneId: place.zoneId },
          ),
    [level, place.cityId, place.zoneId],
  );
  useEffect(() => {
    const found = last.data;
    if (started.current || !found?.cityId || !found.zoneId) return;
    started.current = true;
    setPlace({ cityId: found.cityId, zoneId: found.zoneId, areaId: found.areaCode });
    setNames(['', '', found.name ?? '']);
  }, [last.data]);
  const due = count(order.due);
  const ready = place.cityId !== '' && place.zoneId !== '' && place.areaId !== '';
  const picker = (
    which: 'city' | 'zone' | 'area',
    label: string,
    value: string,
    enabled: boolean,
  ): React.JSX.Element => {
    const next =
      which === 'city'
        ? place.cityId === ''
        : which === 'zone'
          ? place.cityId !== '' && place.zoneId === ''
          : place.zoneId !== '' && place.areaId === '';
    return (
      <View key={which}>
        <Pressable
          disabled={!enabled}
          onPress={() => {
            started.current = true;
            setOpened(opened === which ? null : which);
          }}
          style={[
            styles.pk,
            next || opened === which ? styles.pkOn : null,
            !enabled ? { opacity: 0.55 } : null,
          ]}
        >
          <View style={{ flex: 1 }}>
            <T size={12} color={color.onSurfaceVariant}>
              {label}
            </T>
            <T size={15} weight={600}>
              {value || hw('crPick')}
            </T>
          </View>
          <Icon name={opened === which ? 'expand-less' : 'expand-more'} size={20} />
        </Pressable>
        {opened === which ? (
          <View style={{ marginBottom: 8 }}>
            {options.loading && options.data === null ? <SkeletonRows rows={1} /> : null}
            {(options.data ?? []).map((each) => (
              <Pressable
                key={each.id}
                onPress={() => {
                  if (which === 'city') {
                    setPlace({ cityId: each.id, zoneId: '', areaId: '' });
                    setNames([each.name, '', '']);
                    setOpened('zone');
                  } else if (which === 'zone') {
                    setPlace({ ...place, zoneId: each.id, areaId: '' });
                    setNames([names[0], each.name, '']);
                    setOpened('area');
                  } else {
                    setPlace({ ...place, areaId: each.id });
                    setNames([names[0], names[1], each.name]);
                    setOpened(null);
                  }
                }}
                style={styles.areaRow}
              >
                <Radio
                  on={
                    (which === 'city'
                      ? place.cityId
                      : which === 'zone'
                        ? place.zoneId
                        : place.areaId) === each.id
                  }
                />
                <T size={15} style={{ flex: 1 }}>
                  {each.name}
                </T>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
    );
  };
  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={hw('bookWith', { c: props.courier.name })}
      scroll
    >
      <Note
        kind="calm"
        icon="pin"
        below={
          order.deliveryAddress ? (
            <T size={13.5} weight={600} line={1.5} style={{ marginTop: 4 }}>
              {`${hw('crAddrWrote')}: ${order.deliveryAddress}`}
            </T>
          ) : null
        }
      >
        {hw('crPlaceHint', { c: props.courier.name })}
      </Note>
      {picker('city', hw('crCity'), names[0] || (place.cityId ? '…' : ''), true)}
      {picker('zone', hw('crZone'), names[1] || (place.zoneId ? '…' : ''), place.cityId !== '')}
      {picker('area', hw('crPlaceArea'), names[2], place.zoneId !== '')}
      {!Number.isInteger(due) ? (
        <Note kind="calm">{hw('crWholeTaka', { a: taka(Math.ceil(due)) })}</Note>
      ) : null}
      {props.note}
      <ErrorNote failure={props.failure} />
      <View style={styles.pad}>
        <BookButton
          label={hw('bookWith', { c: props.courier.name })}
          busy={props.busy}
          disabled={!ready}
          refused={props.refused === true}
          onEdit={props.onEdit}
          onPress={() => {
            props.onBook(place);
          }}
        />
      </View>
    </Sheet>
  );
}

/** C-49's note (D6-11): no answer from the courier, so it isn't known whether the parcel was made; ঠিক করুন. */
export function LostNote(props: {
  order: Order;
  asks: boolean;
  canSettle: boolean;
  onSettle: () => void;
}): React.JSX.Element | null {
  const parcel = props.order.parcel;
  if (!parcel) return null;
  const c = hwOf('courier_', parcel.courierKey);
  return (
    <Note
      kind="info"
      icon="warn"
      below={
        props.canSettle ? (
          <Btn
            small
            label={hw('crSettle')}
            onPress={props.onSettle}
            style={{ alignSelf: 'flex-start', marginTop: 8 }}
          />
        ) : null
      }
    >
      {props.asks ? hw('crLostB', { c }) : hw('crLostStaff', { c })}
    </Note>
  );
}

/** C-50 (D6-11): what the courier's panel shows. Booked, with its consignment ID; or not made, to book again. */
export function SettleSheet(props: {
  open: boolean;
  order: Order;
  onClose: () => void;
  onDone: (order: Order) => void;
  preset?: { consignment: string };
}): React.JSX.Element {
  const hub = useHub();
  const [made, setMade] = useState(true);
  const [consignment, setConsignment] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  useEffect(() => {
    if (!props.open) return;
    setMade(true);
    setConsignment(props.preset?.consignment ?? '');
    setFailure(null);
  }, [props.open]);
  const courier = props.order.parcel ? hwOf('courier_', props.order.parcel.courierKey) : '';
  return (
    <Sheet open={props.open} onClose={props.onClose} title={hw('crSettleT', { c: courier })} scroll>
      <Choice
        on={made}
        title={hw('crSettleYes')}
        sub={hw('crSettleYesD')}
        onPress={() => {
          setMade(true);
        }}
      />
      {made ? (
        <Field
          label={hw('crConsignment')}
          value={consignment}
          onChange={setConsignment}
          labelBg="#fff"
          focused
          max={100}
          style={{ marginTop: 6 }}
        />
      ) : null}
      <Choice
        on={!made}
        title={hw('crSettleNo')}
        sub={hw('crSettleNoD')}
        onPress={() => {
          setMade(false);
        }}
      />
      <ErrorNote failure={failure} />
      <View style={[styles.pad, { paddingTop: 4 }]}>
        <Btn
          label={hw('save')}
          busy={busy}
          disabled={made && consignment.trim() === ''}
          onPress={() => {
            setBusy(true);
            setFailure(null);
            hub.api
              .settleParcel(
                props.order.id,
                made
                  ? { outcome: 'booked', consignmentId: consignment.trim() }
                  : { outcome: 'not_booked' },
              )
              .then(props.onDone)
              .catch((error: unknown) => {
                setFailure(failureOf(error));
              })
              .finally(() => {
                setBusy(false);
              });
          }}
        />
      </View>
    </Sheet>
  );
}

/**
 * C-48 (CRR-28): only the booking goes; the order stays to book again or ship by hand. Steadfast and Pathao take no
 * cancel from Lytro, so it is confirmed after cancelling in the courier's panel; RedX is asked, and no clear answer
 * means confirming from its panel too.
 */
export function CancelBookingDialog(props: {
  open: boolean;
  order: Order;
  adapters: CourierAdapter[];
  onClose: () => void;
  onDone: (order: Order) => void;
}): React.JSX.Element {
  const hub = useHub();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [panel, setPanel] = useState(false);
  useEffect(() => {
    if (!props.open) return;
    setFailure(null);
    setPanel(false);
  }, [props.open]);
  const key: CourierKey | null = props.order.parcel?.courierKey ?? null;
  const c = key ? hwOf('courier_', key) : '';
  const asks = props.adapters.find((each) => each.key === key)?.canCancel === true && !panel;
  const cancel = (courierCancelled: boolean): void => {
    setBusy(true);
    setFailure(null);
    hub.api
      .cancelBooking(props.order.id, courierCancelled)
      .then(props.onDone)
      .catch((error: unknown) => {
        const said = failureOf(error);
        if (cancelNeedsPanel(said.code, said.details)) setPanel(true);
        else setFailure(said);
      })
      .finally(() => {
        setBusy(false);
      });
  };
  return (
    <Dialog
      open={props.open}
      onClose={props.onClose}
      title={asks ? hw('crCbRedxT', { c }) : hw('crCbSfT', { c })}
      buttons={
        <>
          {asks ? (
            <Btn
              tone="danger"
              label={hw('crCancelBooking')}
              busy={busy}
              onPress={() => {
                cancel(false);
              }}
            />
          ) : (
            <Btn
              tone="filled"
              label={panel ? hw('crCbRedxConfirm', { c }) : hw('crCbConfirm', { c })}
              busy={busy}
              onPress={() => {
                cancel(true);
              }}
            />
          )}
          <Btn tone="text" label={hw('refundKeep')} onPress={props.onClose} />
        </>
      }
    >
      <DialogText>
        {asks ? hw('crCbRedxD', { c }) : panel ? hw('crCbNoAnswer', { c }) : hw('crCbSfD', { c })}
      </DialogText>
      <ErrorNote failure={failure} />
    </Dialog>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 16 },
  defaultTag: {
    backgroundColor: color.secondaryContainer,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 1,
  },
  figures: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingBottom: 10 },
  kvs: { paddingHorizontal: 20, paddingBottom: 8 },
  kv: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: color.outlineVariant,
  },
  figure: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: color.surfaceLow,
  },
  areaHead: { paddingTop: 2, paddingHorizontal: 20, paddingBottom: 4 },
  areaRow: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  likely: { backgroundColor: '#cde8e3', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 1 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: color.outline },
  radioOn: { borderWidth: 6, borderColor: color.primary, backgroundColor: '#fff' },
  hint: { paddingHorizontal: 20, paddingBottom: 10 },
  search: {
    marginHorizontal: 16,
    marginBottom: 6,
    height: 44,
    borderRadius: 22,
    backgroundColor: color.surfaceContainer,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  searchInput: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: 14,
    color: color.onSurface,
    padding: 0,
    includeFontPadding: false,
  },
  pk: {
    marginHorizontal: 16,
    marginBottom: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: color.surfaceLow,
    flexDirection: 'row',
    alignItems: 'center',
  },
  pkOn: {
    backgroundColor: '#fff',
    borderWidth: 2,
    borderColor: color.primary,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
});

export { RedxSheet, PathaoSheet, ChooseSheet };
