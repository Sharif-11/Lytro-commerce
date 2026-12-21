import type { OrderQuantityRule } from '@lytronix/validators';
import { RuleChip } from '../ui/rule-money';
import { canBuy } from '../../config';
import { ApiClientError } from '@lytronix/api-client';
import {
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import * as SecureStore from 'expo-secure-store';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { readClipboardText } from '../../../modules/lytro-share/src';
import { color, font } from '../../ui/theme';
import type { OrderInput } from '../hub-api';
import { failureOf, useHub, useLoad, type RootParams } from '../hub-context';
import type { AddressFieldState, AddressRead, Locations, Named, OrderQuote } from '../model';
import {
  allows,
  appendMessage,
  count,
  filledOf,
  lineItem,
  messageText,
  phonesIn,
  taka,
} from '../rules';
import { addOnsLine } from '../item-chips';
import { Field } from '../ui/field';
import { Bar, Btn, Chip, Choice, Icon, IconButton, Note, Sheet, T, Thumb } from '../ui/kit';
import { ProductGrid, type DraftLine } from '../ui/product-picker';
import { PastCustomer } from '../ui/fraud';
import { WalletChip } from '../ui/wallet';
import { hw, type HubWordKey } from '../words';
import { attemptFor, type OrderAttempt } from '../order-key';
import { randomKey } from '../../catalogue/rules';

const TIP_KEY = 'lytro.paste-tip';
const READ_MAX = 4000;

type Marks = Partial<
  Record<
    'customerName' | 'phone' | 'zilla' | 'thana' | 'deliveryAddress' | 'notes',
    AddressFieldState
  >
>;

/** How the last read went (Part 37's `p37ReadCard` states, SH-04…SH-08). */
export type Outcome =
  | { kind: 'reading' }
  | { kind: 'done'; read: AddressRead; again: boolean }
  | { kind: 'none' }
  | { kind: 'nobal' }
  | { kind: 'offline' }
  | { kind: 'minute' }
  | { kind: 'unavailable' }
  | { kind: 'long' }
  | { kind: 'said'; text: string };

export interface Customer {
  name: string;
  phone: string;
  zillaId: number | null;
  locationId: number | null;
  address: string;
  notes: string;
}

const EMPTY: Customer = {
  name: '',
  phone: '',
  zillaId: null,
  locationId: null,
  address: '',
  notes: '',
};

let locationsKept: Locations | null = null;

/**
 * C-25…C-27 and SH-03…SH-14: New order in three steps, customer, products, review. A message shared to Lytro, or pasted
 * with "মেসেজ পেস্ট করুন" (the clipboard read on that tap only), fills the customer by the web's reader (ORD-30…34); a
 * second message joins the first and both are read again. Nothing is saved until "অর্ডার সেভ করুন".
 */
export function NewOrderScreen(props: {
  /** LYTRO_PREVIEW builds only (compare/): a message already read, with what the reading said (PL-15). */
  preset?: { parts: string[]; outcome: Outcome };
}): React.JSX.Element {
  const { preset } = props;
  const hub = useHub();
  const navigation = useNavigation<NavigationProp<RootParams>>();
  const route = useRoute<RouteProp<RootParams, 'NewOrder'>>();
  const params = route.params ?? {};
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState(1);
  const [customer, setCustomer] = useState<Customer>(EMPTY);
  const [marks, setMarks] = useState<Marks>({});
  const [parts, setParts] = useState<string[]>(preset?.parts ?? []);
  const [outcome, setOutcome] = useState<Outcome | null>(preset?.outcome ?? null);
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [advance, setAdvance] = useState(false);
  const [method, setMethod] = useState<'cash' | 'bkash' | 'nagad' | 'rocket' | 'upay'>('bkash');
  const [amount, setAmount] = useState('');
  const [trx, setTrx] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picking, setPicking] = useState<'zilla' | 'thana' | null>(null);
  const [phones, setPhones] = useState<string[]>([]);
  const [tip, setTip] = useState(false);
  const [prefilled, setPrefilled] = useState(false);
  const locations = useLoad(async () => {
    locationsKept ??= await hub.api.locations();
    return locationsKept;
  }, []);
  const may = allows(hub.viewer, 'orders:manage');

  // QD-11, QD-15: the rules the seller removed on this order, by product.
  const [removedRules, setRemovedRules] = useState<string[]>([]);
  const quote = useLoad(
    () =>
      lines.length === 0
        ? Promise.resolve(null as OrderQuote | null)
        : hub.api.quote({
            fulfilmentType: 'delivery',
            ...(customer.locationId !== null ? { locationId: customer.locationId } : {}),
            ...(customer.address.trim() !== '' ? { deliveryAddress: customer.address.trim() } : {}),
            items: lines.map((line) => lineItem(line, true)),
            ...(removedRules.length > 0 ? { removedRules } : {}),
          }),
    [lines, customer.locationId, removedRules],
  );

  // SH-13: the two ways, once, the first time New order opens.
  useEffect(() => {
    if (preset) return;
    void SecureStore.getItemAsync(TIP_KEY).then((seen) => {
      if (seen === null && may) setTip(true);
    });
  }, [may]);

  const read = (all: string[]): void => {
    const text = messageText(all);
    if (Array.from(text).length > READ_MAX) {
      setOutcome({ kind: 'long' });
      return;
    }
    setOutcome({ kind: 'reading' });
    hub.api
      .readAddress(text)
      .then((found) => {
        if (found.charged === null || filledOf(found) === 0) {
          setOutcome({ kind: 'none' });
          return;
        }
        const { draft } = found;
        setCustomer((before) => ({
          name: draft.customerName ?? before.name,
          phone: draft.phone ?? before.phone,
          zillaId: draft.zillaId ?? before.zillaId,
          locationId: draft.locationId ?? before.locationId,
          address: draft.deliveryAddress ?? before.address,
          notes: draft.notes ?? before.notes,
        }));
        setMarks(found.fields);
        setOutcome({ kind: 'done', read: found, again: all.length > 1 });
        const found2 = phonesIn(text);
        if (found2.length > 1) setPhones(found2);
      })
      .catch((failure: unknown) => {
        if (!(failure instanceof ApiClientError)) setOutcome({ kind: 'offline' });
        else if (failure.code === 'rate_limited') setOutcome({ kind: 'minute' });
        else if (failure.code === 'service_unavailable') setOutcome({ kind: 'unavailable' });
        else if (failure.code === 'quota_exceeded') setOutcome({ kind: 'nobal' });
        else setOutcome({ kind: 'said', text: failureOf(failure).text });
      });
  };
  const add = (text: string): void => {
    const next = appendMessage(parts, text);
    setParts(next);
    if (next.length > 0) read(next);
  };

  // SH-03: a message shared to Lytro arrives here and is read at once; a later share joins it (SH-11).
  useEffect(() => {
    if (params.text !== undefined && params.text.trim() !== '' && may) add(params.text);
  }, [params.text, params.at]);

  // G-26: an incomplete order's products, phone, name and address.
  useEffect(() => {
    if (params.incompleteId === undefined) return;
    void hub.api.incompleteOne(params.incompleteId).then((found) => {
      setCustomer((before) => ({
        ...before,
        name: found.name ?? '',
        phone: found.phone,
        address: found.address ?? '',
      }));
      setLines(
        found.lines.map((line) => ({
          variantId: line.variantId,
          quantity: line.quantity,
          productName: line.productName,
          label: line.label,
          price: line.price,
          image: line.image,
        })),
      );
      setPrefilled(true);
    });
  }, [hub.api, params.incompleteId]);

  const paste = (): void => {
    const text = readClipboardText();
    if (text === null || text.trim() === '') {
      hub.toast(hw('clipboardEmpty'));
      return;
    }
    add(text);
  };

  const zilla = locations.data?.zillas.find((each) => each.id === customer.zillaId) ?? null;
  const thana = zilla?.thanas.find((each) => each.id === customer.locationId) ?? null;
  const customerReady =
    customer.name.trim() !== '' &&
    customer.phone.trim() !== '' &&
    customer.locationId !== null &&
    customer.address.trim() !== '';

  // The order as last sent and its Idempotency-Key: the same order sent again keeps its key.
  const attempt = useRef<OrderAttempt | null>(null);

  const save = (): void => {
    if (!customerReady || customer.locationId === null) {
      setStep(1);
      setError(hw('needCustomer'));
      return;
    }
    const body: OrderInput = {
      customerName: customer.name.trim(),
      phone: customer.phone.replace(/[\s-]/g, ''),
      fulfilmentType: 'delivery',
      locationId: customer.locationId,
      deliveryAddress: customer.address.trim(),
      ...(customer.notes.trim() !== '' ? { notes: customer.notes.trim() } : {}),
      ...(confirmed ? { status: 'confirmed' as const } : {}),
      ...(advance && Number(amount) > 0
        ? {
            payment: {
              method,
              amount: Number(amount),
              ...(method !== 'cash' && trx.trim() !== '' ? { transactionId: trx.trim() } : {}),
            },
          }
        : {}),
      items: lines.map((line) => lineItem(line, false)),
      ...(params.incompleteId !== undefined ? { fromIncompleteId: params.incompleteId } : {}),
      ...(removedRules.length > 0 ? { removedRules } : {}),
    };
    attempt.current = attemptFor(attempt.current, JSON.stringify(body), randomKey);
    setSaving(true);
    setError(null);
    hub.api
      .create(body, attempt.current.key)
      .then((order) => {
        hub.toast(hw('created', { n: order.orderNumber }));
        hub.reloadHome();
        navigation.goBack();
        navigation.navigate('Order', { id: order.id });
      })
      .catch((failure: unknown) => {
        setError(failureOf(failure).text);
      })
      .finally(() => {
        setSaving(false);
      });
  };

  const close = (): void => {
    navigation.goBack();
  };

  const banner = outcomeBanner(outcome);
  const reading = outcome?.kind === 'reading';
  const lit = params.paste === true || params.shot === true;

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 12 }]}>
      <Bar light />
      <View style={styles.sheet}>
        <WizardHead
          step={step}
          onStep={(n) => {
            if (n < step) setStep(n);
          }}
          onClose={close}
        />
        {!may ? (
          <Note kind="info" icon="lock" style={{ marginTop: 16 }}>
            {hw('noPermission')}
          </Note>
        ) : step === 1 ? (
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: 120 }}
          >
            {params.shot === true && parts.length === 0 ? (
              <Note kind="grey" icon="info" style={{ marginTop: 10, marginBottom: 0 }}>
                {hw('screenshotLine')}
              </Note>
            ) : null}
            {prefilled ? (
              <Note kind="blue" icon="call" style={{ marginTop: 12 }}>
                {hw('incPrefilled')}
              </Note>
            ) : null}
            {parts.length === 0 ? (
              <>
                <PasteCard lit={lit} onPress={paste} />
                <T
                  size={12.5}
                  color={color.onSurfaceVariant}
                  style={{ textAlign: 'center', marginTop: 8, marginBottom: 2 }}
                >
                  {hw('orWrite')}
                </T>
              </>
            ) : (
              <MessageBox
                parts={parts}
                reading={reading}
                onClear={() => {
                  setParts([]);
                  setOutcome(null);
                  setMarks({});
                }}
              />
            )}
            {banner ? (
              <Note
                kind={banner.kind}
                icon={banner.icon}
                sub={banner.sub}
                style={{ marginTop: 10, marginBottom: 0 }}
              >
                {banner.text}
              </Note>
            ) : null}
            {outcome?.kind === 'offline' ? (
              <View style={{ paddingTop: 10, paddingHorizontal: 16 }}>
                <Btn
                  tone="outline"
                  icon="refresh"
                  label={hw('readAgain')}
                  onPress={() => {
                    read(parts);
                  }}
                />
              </View>
            ) : null}
            <View style={[{ height: 16 }, reading && { opacity: 0.45 }]} />
            <View style={reading ? { opacity: 0.45 } : null}>
              <Field
                label={hw('customerName')}
                value={customer.name}
                mark={marks.customerName}
                onChange={(name) => {
                  setCustomer({ ...customer, name });
                }}
              />
              <Field
                label={hw('phone')}
                value={customer.phone}
                mark={marks.phone}
                keyboard="phone-pad"
                max={20}
                onChange={(phone) => {
                  setCustomer({ ...customer, phone });
                }}
              />
              <PastCustomer phone={customer.phone} />
              <View style={{ flexDirection: 'row' }}>
                <Field
                  label={hw('zilla')}
                  value={zilla?.nameBn ?? ''}
                  placeholder={hw('pickZilla')}
                  mark={marks.zilla}
                  style={{ flex: 1, marginRight: 6 }}
                  onPress={() => {
                    setPicking('zilla');
                  }}
                />
                <Field
                  label={hw('thana')}
                  value={thana?.nameBn ?? ''}
                  placeholder={hw('pickThana')}
                  mark={marks.thana}
                  style={{ flex: 1, marginLeft: 6 }}
                  onPress={() => {
                    if (zilla) setPicking('thana');
                    else setPicking('zilla');
                  }}
                />
              </View>
              <Field
                label={hw('address')}
                value={customer.address}
                mark={marks.deliveryAddress}
                multiline
                help={parts.length === 0 ? hw('addressHelp') : undefined}
                onChange={(address) => {
                  setCustomer({ ...customer, address });
                }}
              />
              <Field
                label={hw('deliveryNote')}
                value={customer.notes}
                mark={marks.notes}
                onChange={(notes) => {
                  setCustomer({ ...customer, notes });
                }}
              />
              {parts.length === 0 ? (
                <T size={12.5} color={color.onSurfaceVariant} style={{ marginHorizontal: 20 }}>
                  {hw('readCost')}
                </T>
              ) : null}
              {error ? (
                <Note kind="err" icon="warn">
                  {error}
                </Note>
              ) : null}
            </View>
          </ScrollView>
        ) : step === 2 ? (
          <ProductGrid
            chosen={lines}
            onAdd={(line) => {
              setLines((before) => {
                const same = before.findIndex((each) => each.variantId === line.variantId);
                if (same < 0) return [...before, line];
                return before.map((each, index) =>
                  index === same ? { ...each, quantity: each.quantity + line.quantity } : each,
                );
              });
            }}
          />
        ) : (
          <Review
            customer={customer}
            place={[thana?.nameBn, zilla?.nameBn].filter(Boolean).join(', ')}
            lines={lines}
            quote={quote.data ?? null}
            onRule={(productId, removed) => {
              setRemovedRules((current) =>
                removed
                  ? [...current.filter((id) => id !== productId), productId]
                  : current.filter((id) => id !== productId),
              );
            }}
            advance={advance}
            method={method}
            amount={amount}
            trx={trx}
            confirmed={confirmed}
            error={error}
            onChangeCustomer={() => {
              setStep(1);
            }}
            onAdvance={setAdvance}
            onMethod={setMethod}
            onAmount={setAmount}
            onTrx={setTrx}
            onConfirmed={setConfirmed}
            onRemove={(variantId) => {
              setLines(lines.filter((line) => line.variantId !== variantId));
            }}
          />
        )}
      </View>
      {may ? (
        <View style={[styles.foot, { paddingBottom: 28 + Math.max(0, insets.bottom - 20) }]}>
          {step === 1 && parts.length > 0 ? <PasteCard small onPress={paste} /> : null}
          {step === 2 ? (
            <View style={styles.totalRow}>
              <View style={{ flex: 1 }}>
                <T size={12.5} color={color.onSurfaceVariant}>
                  {lines.length > 0
                    ? `${hw('totalWithDelivery')} · ${hw('itemsN', { n: lines.reduce((sum, line) => sum + line.quantity, 0) })}`
                    : hw('needItem')}
                </T>
                <T size={22} weight={700}>
                  {quote.data
                    ? taka(quote.data.grandTotal)
                    : taka(lines.reduce((sum, line) => sum + count(line.price) * line.quantity, 0))}
                </T>
              </View>
              <Btn
                label={hw('next')}
                disabled={lines.length === 0}
                onPress={() => {
                  setStep(3);
                }}
                style={{ paddingHorizontal: 26 }}
              />
            </View>
          ) : (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Btn
                tone="outline"
                label={step === 1 ? hw('cancel') : hw('back')}
                onPress={() => {
                  if (step === 1) close();
                  else setStep(step - 1);
                }}
                style={{ flex: 1 }}
              />
              {step === 1 ? (
                <Btn
                  label={hw('next')}
                  disabled={reading}
                  onPress={() => {
                    if (!customerReady) {
                      setError(hw('needCustomer'));
                      return;
                    }
                    setError(null);
                    setStep(2);
                  }}
                  style={{ flex: 1.6 }}
                />
              ) : (
                <Btn
                  icon="check"
                  label={hw('saveOrder')}
                  busy={saving}
                  disabled={lines.length === 0}
                  onPress={save}
                  style={{ flex: 1.6 }}
                />
              )}
            </View>
          )}
        </View>
      ) : null}

      <PlaceSheet
        open={picking !== null}
        title={picking === 'thana' ? hw('pickThana') : hw('pickZilla')}
        places={picking === 'thana' ? (zilla?.thanas ?? []) : (locations.data?.zillas ?? [])}
        onClose={() => {
          setPicking(null);
        }}
        onPick={(place) => {
          if (picking === 'zilla') {
            setCustomer({ ...customer, zillaId: place.id, locationId: null });
            setMarks({ ...marks, zilla: undefined, thana: undefined });
            setPicking('thana');
          } else {
            setCustomer({ ...customer, locationId: place.id });
            setMarks({ ...marks, thana: undefined });
            setPicking(null);
          }
        }}
      />

      <Sheet
        open={phones.length > 1}
        onClose={() => {
          setPhones([]);
        }}
        title={hw('phonesT')}
        sub={hw('phonesD')}
      >
        <PhonePick
          phones={phones}
          current={customer.phone}
          onPick={(chosen) => {
            const others = phones
              .filter((each) => each !== chosen)
              .map((each) => hw('otherPhone', { p: each }));
            setCustomer({
              ...customer,
              phone: chosen,
              notes: [customer.notes.trim(), ...others].filter((part) => part !== '').join(' · '),
            });
            setPhones([]);
          }}
        />
      </Sheet>

      <Sheet
        open={tip}
        onClose={() => {
          setTip(false);
        }}
        title={hw('tipT')}
      >
        <Way
          icon={<Icon name="chat" size={24} color="#A033FF" />}
          title="Messenger"
          steps={hw('tipMessenger')}
        />
        <Way
          icon={<Icon name="whatsapp" size={24} color="#25D366" />}
          title={hw('tipWhatsapp')}
          steps={hw('tipShare')}
        />
        <T
          size={12.5}
          color={color.onSurfaceVariant}
          style={{ paddingHorizontal: 20, paddingBottom: 10 }}
        >
          {hw('tipMany')}
        </T>
        <View style={{ paddingHorizontal: 16, paddingTop: 4 }}>
          <Btn
            label={hw('tipOk')}
            onPress={() => {
              setTip(false);
              void SecureStore.setItemAsync(TIP_KEY, '1');
            }}
          />
        </View>
      </Sheet>
    </View>
  );
}

/** The banner a read leaves (SH-04, SH-06…SH-08, and the web's long, minute and unavailable lines). */
function outcomeBanner(outcome: Outcome | null): {
  kind: 'ok' | 'grey' | 'info' | 'err';
  icon: 'check' | 'info' | 'warn' | 'cloudoff' | 'refresh';
  text: string;
  sub?: string;
} | null {
  if (outcome === null || outcome.kind === 'reading') return null;
  switch (outcome.kind) {
    case 'done': {
      const charged = outcome.read.charged;
      const paid =
        charged === null
          ? undefined
          : charged.paidFrom === 'allowance'
            ? hw('readAllowance', { n: charged.allowanceLeft ?? 0 })
            : hw('readCharged', { a: taka(charged.amount) });
      return outcome.again
        ? { kind: 'ok', icon: 'refresh', text: hw('readAgainDone'), sub: paid }
        : {
            kind: 'ok',
            icon: 'check',
            text: hw('readDone', { f: filledOf(outcome.read) }),
            sub: paid,
          };
    }
    case 'none':
      return { kind: 'grey', icon: 'info', text: hw('readNone'), sub: hw('readNoneD') };
    case 'nobal':
      // PL-15 (PLAY-RELEASE-PLAN §2): the Play build says what happened, with no top-up or pack.
      return {
        kind: 'info',
        icon: 'warn',
        text: canBuy() ? hw('readNoBal') : hw('readNoBalPlay'),
        sub: canBuy() ? hw('readNoBalD') : hw('readNoBalPlayD'),
      };
    case 'offline':
      return { kind: 'grey', icon: 'cloudoff', text: hw('readOffline'), sub: hw('readOfflineD') };
    case 'minute':
      return { kind: 'info', icon: 'warn', text: hw('readMinute') };
    case 'unavailable':
      return { kind: 'info', icon: 'warn', text: hw('readUnavailable') };
    case 'long':
      return { kind: 'err', icon: 'warn', text: hw('readLong') };
    case 'said':
      return { kind: 'err', icon: 'warn', text: outcome.text };
  }
}

/** C-25's head: the sheet's handle, the title with close, and the three steps. */
function WizardHead(props: {
  step: number;
  onStep: (step: number) => void;
  onClose: () => void;
}): React.JSX.Element {
  return (
    <>
      <View style={styles.handle} />
      <View style={styles.head}>
        <T size={20} weight={700} style={{ flex: 1 }}>
          {hw('newOrder')}
        </T>
        <IconButton icon="close" label={hw('cancel')} onPress={props.onClose} />
      </View>
      <Steps step={props.step} onStep={props.onStep} />
    </>
  );
}

/** The review step as the phone shows it, for the preview build: the head and the sheet around what it is given. */
export function ReviewFrame(props: { children: React.ReactNode }): React.JSX.Element {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { paddingTop: insets.top + 12 }]}>
      <View style={styles.sheet}>
        <WizardHead step={3} onStep={() => undefined} onClose={() => undefined} />
        {props.children}
      </View>
    </View>
  );
}

/** C-25's three steps: done ones teal with a tick, the current one amber. */
function Steps(props: { step: number; onStep: (step: number) => void }): React.JSX.Element {
  const names: HubWordKey[] = ['stepCustomer', 'stepProduct', 'stepReview'];
  return (
    <View style={styles.steps}>
      {names.map((key, index) => {
        const n = index + 1;
        const done = props.step > n;
        const now = props.step === n;
        return (
          <View
            key={key}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              flex: index === 0 ? 0 : 1,
              gap: 8,
            }}
          >
            {index > 0 ? (
              <View
                style={[
                  styles.stepLine,
                  { backgroundColor: props.step > index ? color.primary : '#dce4e1' },
                ]}
              />
            ) : null}
            <Pressable
              onPress={() => {
                props.onStep(n);
              }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
            >
              <View
                style={[
                  styles.stepDot,
                  done
                    ? { backgroundColor: color.primary }
                    : now
                      ? { backgroundColor: color.accent }
                      : null,
                ]}
              >
                {done ? (
                  <Icon name="check" size={14} color="#fff" />
                ) : (
                  <T
                    size={12}
                    weight={700}
                    color={now ? color.onAccent : color.onSurfaceVariant}
                    line={1.2}
                  >
                    {String(n)}
                  </T>
                )}
              </View>
              <T
                size={13}
                weight={600}
                color={props.step >= n ? color.onSurface : color.outline}
                clip
              >
                {hw(key)}
              </T>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

/** SH-09: "মেসেজ পেস্ট করুন", big and first; lit amber after the shortcut (SH-12) or a screenshot (SH-14); small at the foot once a message is in (SH-11). */
function PasteCard(props: {
  lit?: boolean;
  small?: boolean;
  onPress: () => void;
}): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={props.onPress}
      style={[
        styles.paste,
        props.lit ? styles.pasteLit : null,
        props.small ? styles.pasteSmall : null,
      ]}
    >
      <View style={styles.pasteIcon}>
        <Icon name="copy" size={20} color="#fff" />
      </View>
      <View style={{ flex: 1 }}>
        <T size={15.5} weight={700}>
          {hw('pasteT')}
        </T>
        <T size={12.5} color={color.onSurfaceVariant} line={1.45}>
          {props.small ? hw('pasteAgainD') : hw('pasteD')}
        </T>
      </View>
    </Pressable>
  );
}

/** SH-03, SH-11: the customer's message as kept, one part per paste or share, and the reading line. */
function MessageBox(props: {
  parts: string[];
  reading: boolean;
  onClear: () => void;
}): React.JSX.Element {
  return (
    <View style={styles.message}>
      <View style={styles.messageHead}>
        <Icon name="chat" size={16} />
        <T size={12.5} weight={600} color={color.onSurfaceVariant} style={{ flex: 1 }}>
          {props.parts.length > 1
            ? `${hw('fromMessage')} · ${hw('messagesN', { n: props.parts.length })}`
            : hw('fromMessage')}
        </T>
        {props.reading ? null : (
          <Pressable onPress={props.onClear} hitSlop={10}>
            <T size={13} weight={600} color={color.primary}>
              {hw('clear')}
            </T>
          </Pressable>
        )}
      </View>
      <ScrollView style={{ maxHeight: 118 }} nestedScrollEnabled>
        {props.parts.map((part, index) => (
          <T
            key={`${String(index)}-${part.slice(0, 12)}`}
            size={14}
            line={1.55}
            style={[{ marginTop: 6 }, index > 0 ? styles.partLine : null]}
          >
            {part}
          </T>
        ))}
      </ScrollView>
      {props.reading ? (
        <View style={styles.readingRow}>
          <ActivityIndicator size="small" color="#0e6b66" />
          <T size={13.5} weight={600} color="#0a5953">
            {hw('reading')}
          </T>
        </View>
      ) : null}
    </View>
  );
}

/** A district or a thana from the canonical list, searched by name. */
function PlaceSheet(props: {
  open: boolean;
  title: string;
  places: Named[];
  onClose: () => void;
  onPick: (place: Named) => void;
}): React.JSX.Element {
  const [search, setSearch] = useState('');
  useEffect(() => {
    if (props.open) setSearch('');
  }, [props.open, props.title]);
  const needle = search.trim().toLowerCase();
  const shown = props.places.filter(
    (place) =>
      needle === '' ||
      place.nameBn.includes(search.trim()) ||
      place.nameEn.toLowerCase().includes(needle),
  );
  return (
    <Sheet open={props.open} onClose={props.onClose} title={props.title}>
      <View style={styles.placeSearch}>
        <Icon name="search" size={20} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder={props.title}
          placeholderTextColor={color.onSurfaceVariant}
          style={styles.placeInput}
        />
      </View>
      <ScrollView style={{ maxHeight: 360 }} keyboardShouldPersistTaps="handled">
        {shown.map((place) => (
          <Pressable
            key={place.id}
            onPress={() => {
              props.onPick(place);
            }}
            style={styles.place}
          >
            <T size={15.5}>{place.nameBn}</T>
            <T size={13} color={color.onSurfaceVariant}>
              {place.nameEn}
            </T>
          </Pressable>
        ))}
      </ScrollView>
    </Sheet>
  );
}

function PhonePick(props: {
  phones: string[];
  current: string;
  onPick: (phone: string) => void;
}): React.JSX.Element {
  const [chosen, setChosen] = useState(
    props.phones.includes(props.current) ? props.current : (props.phones[0] ?? ''),
  );
  return (
    <>
      {props.phones.map((phone) => (
        <Choice
          key={phone}
          on={chosen === phone}
          title={phone}
          onPress={() => {
            setChosen(phone);
          }}
        />
      ))}
      <View style={{ paddingTop: 6, paddingHorizontal: 16 }}>
        <Btn
          label={hw('phonesPick')}
          onPress={() => {
            props.onPick(chosen);
          }}
        />
      </View>
    </>
  );
}

function Way(props: { icon: React.ReactNode; title: string; steps: string }): React.JSX.Element {
  return (
    <View style={styles.way}>
      <View style={styles.wayIcon}>{props.icon}</View>
      <View style={{ flex: 1 }}>
        <T size={15} weight={700}>
          {props.title}
        </T>
        <T size={13.5} color={color.onSurfaceVariant} line={1.55}>
          {props.steps}
        </T>
      </View>
    </View>
  );
}

/** C-27: who, what, the totals from the server's quote, how it's paid, then save. */
/** C-27, and AQ-02 in LYTRO_PREVIEW builds: what is about to be ordered, its lines with their add-ons counted. */
export function Review(props: {
  customer: Customer;
  place: string;
  lines: DraftLine[];
  quote: OrderQuote | null;
  advance: boolean;
  method: 'cash' | 'bkash' | 'nagad' | 'rocket' | 'upay';
  amount: string;
  trx: string;
  confirmed: boolean;
  error: string | null;
  onChangeCustomer: () => void;
  onAdvance: (on: boolean) => void;
  onMethod: (method: 'cash' | 'bkash' | 'nagad' | 'rocket' | 'upay') => void;
  onAmount: (text: string) => void;
  onTrx: (text: string) => void;
  onConfirmed: (on: boolean) => void;
  onRemove: (variantId: string) => void;
  /** QD-15: সরান (true) or ফিরিয়ে দিন (false) on a product's rule. */
  onRule: (productId: string, removed: boolean) => void;
}): React.JSX.Element {
  const zone = props.quote?.deliveryZone?.name.bn ?? props.place;
  // QD-14: each product's rule as the quote applied it, by the line's product name.
  const rules = (props.quote?.quantityRules ?? []).filter((rule) => rule.met);
  const cuts = rules
    .filter((rule) => !rule.removed)
    .reduce((sum, rule) => sum + Number(rule.cut), 0);
  const waived = Number(props.quote?.deliveryWaived ?? 0);
  const sum = (key: 'subtotal' | 'deliveryCharge' | 'grandTotal'): string =>
    props.quote ? taka(props.quote[key]) : '—';
  const methods: ['cash' | 'bkash' | 'nagad' | 'rocket' | 'upay', string][] = [
    ['bkash', 'bKash'],
    ['nagad', 'Nagad'],
    ['rocket', 'Rocket'],
    ['upay', 'Upay'],
    ['cash', hw('cash')],
  ];
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: 16, paddingBottom: 120 }}
    >
      <View style={styles.tonal}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <T size={15} weight={700}>
            {props.customer.name}
          </T>
          <Pressable onPress={props.onChangeCustomer} hitSlop={10}>
            <T size={14} weight={600} color={color.primary}>
              {hw('change')}
            </T>
          </Pressable>
        </View>
        <T size={14}>{props.customer.phone}</T>
        <T size={13.5} color={color.onSurfaceVariant}>
          {[props.customer.address, props.place].filter((part) => part !== '').join(', ')}
        </T>
      </View>
      {props.lines.map((line) => (
        <View key={line.variantId} style={[styles.tonal, styles.lineCard]}>
          <Thumb uri={line.image} size={52} radius={12} />
          <View style={{ flex: 1 }}>
            {/* QD-14: the price beside the name, so the rule's chip has the line under them to itself. */}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <T size={15} weight={700} style={{ flex: 1 }}>
                {line.productName}
              </T>
              <T size={14} weight={600}>
                {taka(count(line.price) * line.quantity)}
              </T>
            </View>
            <T size={13} color={color.onSurfaceVariant}>
              {[line.label, line.choiceText, `× ${String(line.quantity)}`]
                .filter(Boolean)
                .join(' · ')}
            </T>
            {/* The owner, 2026-12-19/20: each add-on with the line's count, "গিফট র‍্যাপ × 2 +৳100". */}
            {line.addOns && line.addOns.length > 0 ? (
              <T size={13} color={color.onSurfaceVariant}>
                {addOnsLine(line.addOns, line.quantity)}
              </T>
            ) : null}
            {/* QD-14, QD-15: the rule applied by itself, with সরান; removed, with ফিরিয়ে দিন. */}
            {(() => {
              const rule = rules.find((each) => each.productName === line.productName);
              return rule ? (
                <RuleToggle
                  rule={rule}
                  onToggle={(removed) => {
                    props.onRule(rule.productId, removed);
                  }}
                />
              ) : null;
            })()}
          </View>
          <IconButton
            icon="close"
            label={hw('clear')}
            size={18}
            style={{ width: 32, height: 32 }}
            onPress={() => {
              props.onRemove(line.variantId);
            }}
          />
        </View>
      ))}
      <View style={{ marginTop: 12, paddingHorizontal: 4 }}>
        <Sum
          label={hw('goodsPrice')}
          value={props.quote ? taka(Number(props.quote.subtotal) + cuts) : '—'}
        />
        {rules
          .filter((rule) => !rule.removed && Number(rule.cut) > 0)
          .map((rule) => (
            <Sum
              key={rule.productId}
              label={hw('qdCutRow', { name: rule.productName })}
              value={`−${taka(rule.cut)}`}
              green
            />
          ))}
        <Sum
          label={hw('deliveryTo', { z: zone })}
          value={waived > 0 ? `${taka(waived)} → ${hw('qdFree')}` : sum('deliveryCharge')}
          struck={waived > 0 ? taka(waived) : undefined}
          green={waived > 0}
        />
        <View style={styles.sumLine} />
        <Sum label={hw('customerWillPay')} value={sum('grandTotal')} bold />
      </View>
      <T size={14} weight={600} style={{ marginTop: 12, marginBottom: 8, marginHorizontal: 4 }}>
        {hw('payment')}
      </T>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip
          label={hw('cod')}
          on={!props.advance}
          height={40}
          style={{ flex: 1, justifyContent: 'center' }}
          onPress={() => {
            props.onAdvance(false);
          }}
        />
        <Chip
          label={hw('advanceTaken')}
          on={props.advance}
          height={40}
          style={{ flex: 1, justifyContent: 'center' }}
          onPress={() => {
            props.onAdvance(true);
          }}
        />
      </View>
      {props.advance ? (
        <View style={{ marginTop: 12, marginHorizontal: -16 }}>
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: 8,
              paddingHorizontal: 16,
              paddingBottom: 14,
            }}
          >
            {methods.map(([key, label]) => (
              <WalletChip
                key={key}
                method={key}
                label={label}
                on={props.method === key}
                onPress={() => {
                  props.onMethod(key);
                }}
              />
            ))}
          </View>
          <Field
            label={hw('amount')}
            value={props.amount}
            keyboard="numeric"
            max={12}
            onChange={props.onAmount}
            labelBg={color.surfaceLowest}
          />
          {props.method !== 'cash' ? (
            <Field label={hw('trxId')} value={props.trx} max={40} onChange={props.onTrx} />
          ) : null}
        </View>
      ) : null}
      <View style={{ marginTop: 12 }}>
        <Chip
          label={hw('confirmedAlready')}
          on={props.confirmed}
          height={40}
          onPress={() => {
            props.onConfirmed(!props.confirmed);
          }}
        />
      </View>
      {props.error ? (
        <Note kind="err" icon="warn" style={{ marginHorizontal: 0, marginTop: 12 }}>
          {props.error}
        </Note>
      ) : null}
    </ScrollView>
  );
}

function Sum(props: {
  label: string;
  value: string;
  bold?: boolean;
  /** QD-14: a cut or a free delivery reads green. */
  green?: boolean;
  /** QD-14: delivery made free -- the charge struck, then ফ্রি. */
  struck?: string;
}): React.JSX.Element {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 }}>
      <T
        size={props.bold ? 16.5 : 14}
        weight={props.bold ? 700 : 400}
        color={props.bold ? color.onSurface : color.onSurfaceVariant}
      >
        {props.label}
      </T>
      {props.struck ? (
        <T size={14}>
          <T size={14} color="#6a7875" style={{ textDecorationLine: 'line-through' }}>
            {props.struck}
          </T>
          <T size={14} weight={700} color="#14521a">
            {` ${hw('qdFree')}`}
          </T>
        </T>
      ) : (
        <T
          size={props.bold ? 16.5 : 14}
          weight={props.bold || props.green ? 700 : 400}
          color={props.green ? '#14521a' : undefined}
        >
          {props.value}
        </T>
      )}
    </View>
  );
}

/** QD-14, QD-15: a line's rule as New order applied it -- the green chip with সরান, or removed with ফিরিয়ে দিন. */
function RuleToggle(props: {
  rule: OrderQuantityRule;
  onToggle: (removed: boolean) => void;
}): React.JSX.Element {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
      {props.rule.removed ? (
        <View style={styles.ruleOff}>
          <Icon name="close" size={14} color="#3a4644" />
          <T size={12.5} weight={700} color="#3a4644">
            {hw('qdRemoved')}
          </T>
        </View>
      ) : (
        <RuleChip rule={props.rule} />
      )}
      <Pressable
        accessibilityRole="button"
        hitSlop={8}
        style={{ marginTop: 6, flexDirection: 'row', alignItems: 'center', gap: 3 }}
        onPress={() => {
          props.onToggle(!props.rule.removed);
        }}
      >
        {props.rule.removed ? <Icon name="undo" size={14} color={color.primary} /> : null}
        <T size={13} weight={600} color={color.primary}>
          {props.rule.removed ? hw('qdPutBack') : hw('qdRemove')}
        </T>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  ruleOff: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 2,
    backgroundColor: '#e8efed',
    marginTop: 6,
  },
  screen: { flex: 1, backgroundColor: '#0a5953' },
  sheet: {
    flex: 1,
    backgroundColor: color.surfaceLowest,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: 'hidden',
  },
  handle: {
    width: 32,
    height: 4,
    borderRadius: 2,
    backgroundColor: color.outline,
    opacity: 0.5,
    marginTop: 14,
    marginBottom: 6,
    alignSelf: 'center',
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 20,
    paddingRight: 8,
    paddingBottom: 8,
  },
  steps: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, gap: 8 },
  stepDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: color.surfaceContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepLine: { flex: 1, height: 2 },
  paste: {
    marginTop: 12,
    marginHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: '#eef6f4',
    borderWidth: 1,
    borderColor: '#cfe3df',
  },
  pasteLit: { backgroundColor: '#fff4d6', borderWidth: 2, borderColor: color.accent },
  pasteSmall: {
    marginTop: 0,
    marginHorizontal: 0,
    marginBottom: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  pasteIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#0e6b66',
    alignItems: 'center',
    justifyContent: 'center',
  },
  message: {
    marginTop: 12,
    marginHorizontal: 16,
    borderRadius: 16,
    backgroundColor: color.surfaceLow,
    paddingTop: 10,
    paddingHorizontal: 14,
    paddingBottom: 12,
  },
  messageHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  partLine: { paddingTop: 6, borderTopWidth: 1, borderStyle: 'dashed', borderTopColor: '#c8d3d0' },
  readingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  foot: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#fff',
    paddingTop: 10,
    paddingHorizontal: 16,
    elevation: 12,
  },
  totalRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  placeSearch: {
    marginHorizontal: 16,
    marginBottom: 8,
    height: 44,
    borderRadius: 22,
    backgroundColor: color.surfaceContainer,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  placeInput: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: 14,
    color: color.onSurface,
    padding: 0,
  },
  place: {
    paddingVertical: 12,
    paddingHorizontal: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  way: { flexDirection: 'row', gap: 12, paddingVertical: 10, paddingHorizontal: 20 },
  wayIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#dce4e1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tonal: {
    backgroundColor: color.surfaceLow,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  lineCard: { marginTop: 10, flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  sumLine: { height: 1, backgroundColor: color.outlineVariant, marginVertical: 6 },
});
