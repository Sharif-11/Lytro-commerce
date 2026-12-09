import { useEffect, useState } from 'react';
import { Image, Modal, Pressable, Share, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color, font } from '../../ui/theme';
import { failureOf, useHub, useLoad, type Failure } from '../hub-context';
import type { Order, OrderItem, OrderSerialItem } from '../model';
import {
  allPicked,
  count,
  outOf,
  returnBody,
  returnKey,
  sentOf,
  serialKey,
  shortName,
  splitList,
  stockToAdd,
  takeSerials,
  taka,
  unitsBack,
  type ReturnDraft,
} from '../rules';
import { CheckBox, Dialog, DialogText } from '../ui/dialog';
import { ErrorNote } from '../ui/failure';
import { Field } from '../ui/field';
import {
  Btn,
  Chip,
  Icon,
  IconButton,
  Note,
  Sheet,
  SkeletonRows,
  Stepper,
  T,
  Thumb,
} from '../ui/kit';
import { hw } from '../words';

/** A step that changes the order, and the line its toast says. */
export type Done = (order: Order, toast?: string) => void;

/** Runs one change: busy while it goes, its failure kept for the sheet to show (C-100). */
export function useStep(): {
  busy: boolean;
  failure: Failure | null;
  setFailure: (failure: Failure | null) => void;
  go: <A>(work: () => Promise<A>, then: (answer: A) => void) => void;
} {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  return {
    busy,
    failure,
    setFailure,
    go: (work, then) => {
      setBusy(true);
      setFailure(null);
      work()
        .then(then)
        .catch((error: unknown) => {
          setFailure(failureOf(error));
        })
        .finally(() => {
          setBusy(false);
        });
    },
  };
}

/** C-58: ডেলিভারড মার্ক করবেন? What is due is recorded as cash on delivery (ORD-42). */
export function DeliverDialog(props: {
  open: boolean;
  order: Order;
  onClose: () => void;
  onDone: Done;
}): React.JSX.Element {
  const hub = useHub();
  const step = useStep();
  const due = count(props.order.due);
  useEffect(() => {
    if (props.open) step.setFailure(null);
  }, [props.open]);
  return (
    <Dialog
      open={props.open}
      onClose={props.onClose}
      title={hw('deliverTitle')}
      buttons={
        <>
          <Btn
            tone="filled"
            label={hw('deliveredBtn')}
            busy={step.busy}
            onPress={() => {
              step.go(
                () => hub.api.deliver(props.order.id),
                (next) => {
                  props.onDone(
                    next,
                    due > 0
                      ? hw('deliveredToast', { a: taka(due) })
                      : hw('deliveredPaidToast', { n: props.order.orderNumber }),
                  );
                },
              );
            }}
          />
          <Btn tone="text" label={hw('cancelWord')} onPress={props.onClose} />
        </>
      }
    >
      <DialogText>{due > 0 ? hw('deliverP', { a: taka(due) }) : hw('deliverPaid')}</DialogText>
      <ErrorNote failure={step.failure} />
    </Dialog>
  );
}

/** C-59: হ্যান্ড ওভার at the counter: cash taken, delivered and paid in one step. */
export function HandOverDialog(props: {
  open: boolean;
  order: Order;
  onClose: () => void;
  onDone: Done;
}): React.JSX.Element {
  const hub = useHub();
  const step = useStep();
  const due = count(props.order.due);
  const first = (props.order.customerName ?? '').split(' ')[0] ?? '';
  useEffect(() => {
    if (props.open) step.setFailure(null);
  }, [props.open]);
  return (
    <Dialog
      open={props.open}
      onClose={props.onClose}
      title={first ? hw('handOverTitle', { n: first }) : hw('handOverTitleNone')}
      buttons={
        <>
          <Btn
            tone="filled"
            label={hw('handOver')}
            busy={step.busy}
            onPress={() => {
              step.go(
                () => hub.api.handOver(props.order.id),
                (next) => {
                  props.onDone(next, hw('handedToast', { a: taka(due) }));
                },
              );
            }}
          />
          <Btn tone="text" label={hw('cancelWord')} onPress={props.onClose} />
        </>
      }
    >
      <DialogText>{due > 0 ? hw('handOverP', { a: taka(due) }) : hw('handOverPaid')}</DialogText>
      <ErrorNote failure={step.failure} />
    </Dialog>
  );
}

/** C-66: অর্ডার ডিলিট, only for an order made by mistake; its number never comes back. */
export function DeleteDialog(props: {
  open: boolean;
  order: Order;
  onClose: () => void;
  onDeleted: () => void;
}): React.JSX.Element {
  const hub = useHub();
  const step = useStep();
  useEffect(() => {
    if (props.open) step.setFailure(null);
  }, [props.open]);
  return (
    <Dialog
      open={props.open}
      onClose={props.onClose}
      title={hw('deleteTitle', { n: props.order.orderNumber })}
      buttons={
        <>
          <Btn
            tone="danger"
            label={hw('deleteIt')}
            busy={step.busy}
            onPress={() => {
              step.go(() => hub.api.deleteOrder(props.order.id), props.onDeleted);
            }}
          />
          <Btn tone="text" label={hw('cancelWord')} onPress={props.onClose} />
        </>
      }
    >
      <DialogText>{hw('deleteP')}</DialogText>
      <ErrorNote failure={step.failure} />
    </Dialog>
  );
}

/**
 * C-51: হাতে শিপ করুন (ORD-09): another courier or the seller's own hands. The courier (the shop's recent ones as chips),
 * a tracking code or a link; an order with IMEIs picks them next (C-52).
 */
export function ShipSheet(props: {
  open: boolean;
  order: Order;
  serials: OrderSerialItem[] | null;
  onClose: () => void;
  onNext: (input: { courierName: string; trackingCode: string; trackingLink: string }) => void;
  onDone: Done;
  preset?: { courier: string; code: string };
}): React.JSX.Element {
  const hub = useHub();
  const step = useStep();
  const recent = useLoad(
    () => (props.open ? hub.api.shippedWith() : Promise.resolve([] as string[])),
    [props.open],
  );
  const [courier, setCourier] = useState('');
  const [code, setCode] = useState('');
  const [link, setLink] = useState('');
  useEffect(() => {
    if (!props.open) return;
    setCourier(props.preset?.courier ?? '');
    setCode(props.preset?.code ?? '');
    setLink('');
    step.setFailure(null);
  }, [props.open]);
  const needsSerials = (props.serials ?? []).length > 0;
  const ready =
    props.serials !== null && courier.trim() !== '' && (code.trim() !== '' || link.trim() !== '');
  const ship = (): void => {
    const input = {
      courierName: courier.trim(),
      trackingCode: code.trim(),
      trackingLink: link.trim(),
    };
    if (needsSerials) {
      props.onNext(input);
      return;
    }
    step.go(
      () =>
        hub.api.ship(props.order.id, {
          courierName: input.courierName,
          ...(input.trackingCode ? { trackingCode: input.trackingCode } : {}),
          ...(input.trackingLink ? { trackingLink: input.trackingLink } : {}),
        }),
      (next) => {
        props.onDone(
          next,
          hw('shippedToast', { c: input.courierName, k: input.trackingCode || input.trackingLink }),
        );
      },
    );
  };
  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={hw('shipHand')}
      sub={hw('shipHandD')}
      scroll
    >
      <Field
        label={hw('courierField')}
        value={courier}
        onChange={setCourier}
        placeholder={hw('courierPh')}
        labelBg="#fff"
        max={100}
        style={(recent.data ?? []).length > 0 ? { marginBottom: 8 } : null}
      />
      {(recent.data ?? []).length > 0 ? (
        <View style={styles.chips}>
          {(recent.data ?? []).slice(0, 6).map((name) => (
            <Chip
              key={name}
              label={name}
              on={courier.trim() === name}
              onPress={() => {
                setCourier(name);
              }}
            />
          ))}
        </View>
      ) : null}
      <Field
        label={hw('trackCode')}
        value={code}
        onChange={setCode}
        focused={props.preset !== undefined}
        labelBg="#fff"
        max={100}
      />
      <Field
        label={hw('trackLinkField')}
        value={link}
        onChange={setLink}
        placeholder="https://…"
        keyboard="url"
        labelBg="#fff"
        max={500}
      />
      <T size={12.5} color={color.onSurfaceVariant} style={styles.help}>
        {hw('trackHelp')}
      </T>
      <Note kind="calm">{hw('shipInfo')}</Note>
      <ErrorNote failure={step.failure} />
      <View style={styles.pad}>
        <Btn
          label={needsSerials ? hw('next2') : hw('markShipped')}
          busy={step.busy}
          disabled={!ready}
          onPress={ship}
        />
      </View>
    </Sheet>
  );
}

/**
 * C-52: যে IMEI পাঠাচ্ছেন (INV-14). For each serial-numbered item, its serials in stock to tick, one for each unit, or
 * typed and pasted (a Bluetooth or USB scanner types too). Its button sends what the step before set up: a shipment,
 * a hand-over or a booking.
 */
export function SerialSheet(props: {
  open: boolean;
  order: Order;
  items: OrderSerialItem[];
  label: string;
  busy: boolean;
  failure: Failure | null;
  onClose: () => void;
  onSend: (serials: ReturnType<typeof sentOf>) => void;
  presetPicked?: Map<string, string[]>;
}): React.JSX.Element {
  const [picked, setPicked] = useState<Map<string, string[]>>(new Map());
  useEffect(() => {
    if (props.open) setPicked(props.presetPicked ?? new Map());
  }, [props.open]);
  const first = props.items[0];
  const single = props.items.length === 1 && first !== undefined;
  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={hw('serialsTitle')}
      sub={single ? `${first.productName} · ${hw('serialsHelp')}` : hw('serialsHelp')}
      scroll
    >
      {props.items.map((item) => (
        <SerialPick
          key={serialKey(item)}
          item={item}
          named={!single}
          chosen={picked.get(serialKey(item)) ?? []}
          onChosen={(next) => {
            const all = new Map(picked);
            all.set(serialKey(item), next);
            setPicked(all);
          }}
        />
      ))}
      <ErrorNote failure={props.failure} />
      <View style={styles.pad}>
        <Btn
          label={props.label}
          busy={props.busy}
          disabled={!allPicked(props.items, picked)}
          onPress={() => {
            props.onSend(sentOf(props.order, props.items, picked));
          }}
        />
      </View>
    </Sheet>
  );
}

function SerialPick(props: {
  item: OrderSerialItem;
  named: boolean;
  chosen: string[];
  onChosen: (next: string[]) => void;
}): React.JSX.Element {
  const [typed, setTyped] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const units = count(props.item.quantity);
  const take = (entered: string[]): void => {
    const { picked, refused } = takeSerials(props.item, props.chosen, entered);
    if (picked.length !== props.chosen.length) props.onChosen(picked);
    setProblem(
      refused === null
        ? null
        : refused.kind === 'full'
          ? hw('serialsAllPicked', { n: units })
          : hw('serialNotInStock', { s: refused.serial }),
    );
    if (refused === null) setTyped('');
  };
  return (
    <View style={{ marginBottom: 6 }}>
      {props.named ? (
        <T size={14} weight={600} style={styles.itemHead}>
          {props.item.productName}
        </T>
      ) : null}
      <View style={styles.entry}>
        <TextInput
          value={typed}
          onChangeText={(text) => {
            setProblem(null);
            // A paste of several, one a line, is taken at once.
            if (/[\n,]/.test(text)) take(splitList(text));
            else setTyped(text);
          }}
          onSubmitEditing={() => {
            take(splitList(typed));
          }}
          placeholder={hw('serialEntry')}
          placeholderTextColor={color.onSurfaceVariant}
          keyboardType="number-pad"
          returnKeyType="done"
          maxLength={400}
          style={styles.entryInput}
        />
      </View>
      {problem ? (
        <T size={12.5} color={color.error} style={styles.problem}>
          {problem}
        </T>
      ) : null}
      {props.item.inStock.map((serial) => {
        const on = props.chosen.includes(serial);
        const full = !on && props.chosen.length >= units;
        return (
          <Pressable
            key={serial}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on, disabled: full }}
            disabled={full}
            onPress={() => {
              props.onChosen(
                on ? props.chosen.filter((each) => each !== serial) : [...props.chosen, serial],
              );
            }}
            style={[styles.serialRow, full ? { opacity: 0.45 } : null]}
          >
            <CheckBox on={on} />
            <T size={15} style={{ flex: 1 }}>
              {serial}
            </T>
          </Pressable>
        );
      })}
      <T size={13} weight={600} color={color.primary} style={styles.pickedOf}>
        {hw('pickedOf', { n: props.chosen.length, of: units })}
      </T>
    </View>
  );
}

/**
 * C-60: রিটার্ন নিন (ORD-10, INV-17). Each item still out with বিক্রিযোগ্য and নষ্ট, everything sellable to start as the
 * sketch draws it; a combo whole with its damaged parts ticked; a serial-numbered item by its serials; and a note.
 */
export function ReturnSheet(props: {
  open: boolean;
  order: Order;
  onClose: () => void;
  onDone: Done;
  presetSerials?: OrderSerialItem[];
}): React.JSX.Element {
  const hub = useHub();
  const step = useStep();
  const serials = useLoad(
    () =>
      props.presetSerials
        ? Promise.resolve(props.presetSerials)
        : props.open
          ? hub.api.serials(props.order.id)
          : Promise.resolve([] as OrderSerialItem[]),
    [props.open, props.order.id],
  );
  const out = props.order.items.filter((item) => outOf(item) > 0);
  const [counts, setCounts] = useState<Map<string, { sellable: number; damaged: number }>>(
    new Map(),
  );
  const [combos, setCombos] = useState<Map<string, number>>(new Map());
  const [broken, setBroken] = useState<Set<string>>(new Set());
  const [backs, setBacks] = useState<Map<string, Map<string, 'sellable' | 'damaged'>>>(new Map());
  const [note, setNote] = useState('');
  useEffect(() => {
    if (!props.open) return;
    setCounts(new Map(out.map((item) => [item.id, { sellable: outOf(item), damaged: 0 }])));
    setCombos(new Map());
    setBroken(new Set());
    setBacks(new Map());
    setNote('');
    step.setFailure(null);
  }, [props.open]);
  const loaded = serials.data !== null || props.presetSerials !== undefined;
  const items = serials.data ?? props.presetSerials ?? [];
  const draft: ReturnDraft = { counts, combos, broken, backs };
  const body = loaded ? returnBody(props.order, items, draft) : null;
  const units = body ? unitsBack(body) : 0;
  const serialOf = (lineId: string, variantId: string | null): OrderSerialItem | undefined =>
    items.find(
      (each) => each.lineId === lineId && (variantId === null || each.variantId === variantId),
    );
  const mark = (key: string, serial: string, back: 'sellable' | 'damaged' | null): void => {
    const next = new Map(backs);
    const own = new Map(next.get(key) ?? []);
    if (back === null) own.delete(serial);
    else own.set(serial, back);
    next.set(key, own);
    setBacks(next);
  };
  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={hw('returnTitle')}
      sub={hw('returnHelp')}
      scroll
    >
      {!loaded ? <SkeletonRows rows={2} /> : null}
      {loaded
        ? out.map((item) => {
            const left = outOf(item);
            const head = (
              <View style={styles.returnHead}>
                <Thumb uri={item.thumbnail?.url} size={48} radius={10} />
                <View style={{ flex: 1 }}>
                  <T size={15} weight={600}>
                    {shortName(item).replace(/ \((.*)\)$/, ' · $1')}
                  </T>
                  <T size={12.5} color={color.onSurfaceVariant}>
                    {hw('sentN', { n: left })}
                  </T>
                </View>
              </View>
            );
            if (item.components.length > 0) {
              const back = combos.get(item.id) ?? 0;
              return (
                <View key={item.id} style={styles.returnItem}>
                  {head}
                  <View style={[styles.returnBox, styles.okBox, { marginTop: 8 }]}>
                    <T size={12.5} weight={600} color="#14521a">
                      {hw('comboBack')}
                    </T>
                    <Stepper
                      value={back}
                      min={0}
                      max={left}
                      onChange={(next) => {
                        setCombos(new Map(combos).set(item.id, next));
                      }}
                    />
                  </View>
                  <T size={12.5} color={color.onSurfaceVariant} style={{ marginTop: 6 }}>
                    {hw('comboWhole')}
                  </T>
                  {item.components.map((part) => {
                    const key = returnKey(item.id, part.variantId);
                    const own = part.variantId ? serialOf(item.id, part.variantId) : undefined;
                    return own ? (
                      <SerialBacks
                        key={key}
                        title={part.productName}
                        item={own}
                        backs={backs.get(key)}
                        disabled={back === 0}
                        onMark={(serial, to) => {
                          mark(key, serial, to);
                        }}
                      />
                    ) : (
                      <Pressable
                        key={key}
                        disabled={back === 0}
                        onPress={() => {
                          const next = new Set(broken);
                          if (next.has(key)) next.delete(key);
                          else next.add(key);
                          setBroken(next);
                        }}
                        style={[
                          styles.serialRow,
                          { paddingHorizontal: 0 },
                          back === 0 ? { opacity: 0.55 } : null,
                        ]}
                      >
                        <CheckBox on={broken.has(key)} />
                        <T size={14.5} style={{ flex: 1 }}>
                          {`${part.productName} · ${hw('damaged')}`}
                        </T>
                      </Pressable>
                    );
                  })}
                </View>
              );
            }
            const own = items.some((each) => each.lineId === item.id)
              ? serialOf(item.id, null)
              : undefined;
            if (own) {
              const key = returnKey(item.id, null);
              return (
                <View key={item.id} style={styles.returnItem}>
                  {head}
                  <SerialBacks
                    title={null}
                    item={own}
                    backs={backs.get(key)}
                    disabled={false}
                    onMark={(serial, to) => {
                      mark(key, serial, to);
                    }}
                  />
                </View>
              );
            }
            const counted = counts.get(item.id) ?? { sellable: 0, damaged: 0 };
            return (
              <View key={item.id} style={styles.returnItem}>
                {head}
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
                  <View style={[styles.returnBox, styles.okBox]}>
                    <T size={12.5} weight={600} color="#14521a">
                      {hw('sellable')}
                    </T>
                    <Stepper
                      value={counted.sellable}
                      min={0}
                      max={left - counted.damaged}
                      onChange={(next) => {
                        setCounts(new Map(counts).set(item.id, { ...counted, sellable: next }));
                      }}
                    />
                  </View>
                  <View style={[styles.returnBox, styles.badBox]}>
                    <T size={12.5} weight={600} color="#7a1a12">
                      {hw('damaged')}
                    </T>
                    <Stepper
                      value={counted.damaged}
                      min={0}
                      max={left - counted.sellable}
                      onChange={(next) => {
                        setCounts(new Map(counts).set(item.id, { ...counted, damaged: next }));
                      }}
                    />
                  </View>
                </View>
              </View>
            );
          })
        : null}
      <Field
        label={hw('noteWord')}
        value={note}
        onChange={setNote}
        placeholder={hw('returnNotePh')}
        labelBg="#fff"
        max={500}
        style={{ marginTop: 10 }}
      />
      <ErrorNote failure={step.failure} />
      <View style={styles.pad}>
        <Btn
          label={units > 0 ? hw('takeBackN', { n: units }) : hw('takeBack')}
          busy={step.busy}
          disabled={body === null || body.length === 0}
          onPress={() => {
            if (!body) return;
            step.go(
              () => hub.api.returns(props.order.id, body, note.trim()),
              (next) => {
                props.onDone(next, hw('backToast', { n: units }));
              },
            );
          }}
        />
      </View>
    </Sheet>
  );
}

/** The serials an item was sent with, each ticked when it came back and marked নষ্ট if damaged. */
function SerialBacks(props: {
  title: string | null;
  item: OrderSerialItem;
  backs: ReadonlyMap<string, 'sellable' | 'damaged'> | undefined;
  disabled: boolean;
  onMark: (serial: string, back: 'sellable' | 'damaged' | null) => void;
}): React.JSX.Element {
  const all = [...(props.backs ?? new Map<string, 'sellable' | 'damaged'>()).values()];
  return (
    <View style={[{ marginTop: 6 }, props.disabled ? { opacity: 0.55 } : null]}>
      {props.title ? (
        <T size={14.5} weight={500}>
          {props.title}
        </T>
      ) : null}
      <T size={12.5} color={color.onSurfaceVariant}>
        {hw('backSerialHelp')}
      </T>
      {props.item.sent.map((serial) => {
        const back = props.backs?.get(serial) ?? null;
        return (
          <View key={serial} style={[styles.serialRow, { paddingHorizontal: 0 }]}>
            <Pressable
              disabled={props.disabled}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: back !== null }}
              onPress={() => {
                props.onMark(serial, back === null ? 'sellable' : null);
              }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}
            >
              <CheckBox on={back !== null} />
              <T size={15}>{serial}</T>
            </Pressable>
            {back !== null ? (
              <Chip
                label={hw('damaged')}
                on={back === 'damaged'}
                disabled={props.disabled}
                onPress={() => {
                  props.onMark(serial, back === 'damaged' ? 'sellable' : 'damaged');
                }}
              />
            ) : null}
          </View>
        );
      })}
      <T size={12.5} color={color.onSurfaceVariant}>
        {hw('backSplit', {
          s: all.filter((each) => each === 'sellable').length,
          d: all.filter((each) => each === 'damaged').length,
        })}
      </T>
    </View>
  );
}

/**
 * C-22's card (OB-12): stock added for the line the order waits for, without leaving it. Prefilled with what this order
 * and the older ones ahead of it wait for; older orders get it first.
 */
export function StockCard(props: {
  item: OrderItem;
  onAdded: (filled: number) => void;
  presetQuantity?: string;
}): React.JSX.Element {
  const hub = useHub();
  const step = useStep();
  const [quantity, setQuantity] = useState(props.presetQuantity ?? String(stockToAdd(props.item)));
  useEffect(() => {
    setQuantity(props.presetQuantity ?? String(stockToAdd(props.item)));
  }, [props.item.id]);
  const amount = Number(quantity.trim());
  const valid = /^\d+(\.\d+)?$/.test(quantity.trim()) && amount > 0;
  const ahead = props.item.ahead ?? null;
  return (
    <View style={styles.stockCard}>
      <T size={14} weight={600} style={{ marginBottom: 8 }}>
        {hw('stockAddFor', { p: shortName(props.item) })}
      </T>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <Field
          label={hw('stockHowMany')}
          value={quantity}
          onChange={setQuantity}
          keyboard="decimal-pad"
          labelBg={color.surfaceLow}
          focused
          max={12}
          style={{ flex: 1, marginHorizontal: 0, marginBottom: 0 }}
          boxStyle={{ backgroundColor: '#fff' }}
        />
        <Btn
          tone="filled"
          label={hw('stockAddIt')}
          busy={step.busy}
          disabled={!valid}
          style={{ height: 52 }}
          onPress={() => {
            const { productId, variantId } = props.item;
            if (productId === null || variantId === null) return;
            step.go(
              () => hub.api.addStock(productId, variantId, amount),
              (stock) => {
                props.onAdded(stock.filledOrders ?? 0);
              },
            );
          }}
        />
      </View>
      <T size={12.5} color={color.onSurfaceVariant} style={{ marginTop: 16 }}>
        {ahead
          ? hw('stockBreakdown', {
              o: count(props.item.short),
              n: ahead.orders,
              a: count(ahead.quantity),
            })
          : hw('stockOlderFirst')}
      </T>
      {step.failure ? (
        <View style={{ marginTop: 10, marginHorizontal: -16 }}>
          <ErrorNote failure={step.failure} />
        </View>
      ) : null}
    </View>
  );
}

/**
 * C-67: an item's picture, large, on black: which of the order's pictures it is (1 / 3), the item's name and its chips
 * (its values and how many); ‹ › to the next; share sends the picture's link.
 */
export function PictureView(props: {
  items: OrderItem[];
  at: string | null;
  onAt: (itemId: string) => void;
  onClose: () => void;
}): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const shown = props.items.filter((item) => item.thumbnail !== null);
  const index = shown.findIndex((item) => item.id === props.at);
  const item = index >= 0 ? shown[index] : undefined;
  const url = item?.thumbnail?.largeUrl ?? item?.thumbnail?.url ?? null;
  const go = (step: number): void => {
    const next = shown[(index + step + shown.length) % shown.length];
    if (next) props.onAt(next.id);
  };
  const chips = item
    ? [
        ...item.attributes
          .filter((attribute) => attribute.variantDefining || attribute.design === true)
          .map((attribute) => `${attribute.name} ${attribute.value}`.trim()),
        `× ${String(count(item.quantity))}`,
      ]
    : [];
  return (
    <Modal
      visible={item !== undefined}
      onRequestClose={props.onClose}
      statusBarTranslucent
      animationType="fade"
    >
      <View style={styles.picture}>
        <View style={[styles.pictureBar, { top: insets.top }]}>
          <IconButton icon="close" label="close" tint="#fff" onPress={props.onClose} />
          <T size={14} color="#fff" style={{ flex: 1, textAlign: 'center' }}>
            {hw('pictureOf', { a: index + 1, b: shown.length })}
          </T>
          <IconButton
            icon="share"
            label={hw('share')}
            tint="#fff"
            onPress={() => {
              if (url) void Share.share({ message: url });
            }}
          />
        </View>
        {url ? (
          <Image
            source={{ uri: url }}
            resizeMode="cover"
            style={[styles.pictureImage, { top: insets.top + 88 }]}
          />
        ) : null}
        {shown.length > 1 ? (
          <>
            <Pressable
              accessibilityLabel="previous"
              onPress={() => {
                go(-1);
              }}
              style={[
                styles.pictureArrow,
                { top: insets.top + 298, left: 8, transform: [{ rotate: '180deg' }] },
              ]}
            >
              <Icon name="chev" color="#fff" />
            </Pressable>
            <Pressable
              accessibilityLabel="next"
              onPress={() => {
                go(1);
              }}
              style={[styles.pictureArrow, { top: insets.top + 298, right: 8 }]}
            >
              <Icon name="chev" color="#fff" />
            </Pressable>
          </>
        ) : null}
        <View style={[styles.pictureFoot, { bottom: 24 + insets.bottom }]}>
          <T size={17} weight={700} color="#fff">
            {item?.productName ?? ''}
          </T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
            {chips.map((chip) => (
              <View key={chip} style={styles.pictureChip}>
                <T size={13.5} weight={500} color="#fff">
                  {chip}
                </T>
              </View>
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  picture: { flex: 1, backgroundColor: '#000' },
  pictureBar: {
    position: 'absolute',
    left: 4,
    right: 4,
    flexDirection: 'row',
    alignItems: 'center',
  },
  pictureImage: { position: 'absolute', left: 0, right: 0, height: 470 },
  pictureArrow: {
    position: 'absolute',
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pictureFoot: { position: 'absolute', left: 16, right: 16 },
  pictureChip: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.14)',
    justifyContent: 'center',
  },
  pad: { paddingHorizontal: 16 },
  help: { paddingHorizontal: 20, paddingBottom: 8 },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
  itemHead: { paddingHorizontal: 20, paddingBottom: 6 },
  entry: {
    marginHorizontal: 16,
    marginBottom: 8,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.outline,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  entryInput: {
    fontFamily: font.regular,
    fontSize: 14,
    color: color.onSurface,
    padding: 0,
    includeFontPadding: false,
  },
  problem: { paddingHorizontal: 20, paddingBottom: 6 },
  serialRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 9,
    paddingHorizontal: 20,
  },
  pickedOf: { paddingTop: 4, paddingHorizontal: 20, paddingBottom: 12 },
  returnItem: { paddingVertical: 8, paddingHorizontal: 16 },
  returnHead: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  returnBox: {
    flex: 1,
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 12,
    // The stepper spans the box, as drawn; the label laid out full width keeps its last letter ("নষ্ট", not "ন").
    alignItems: 'stretch',
  },
  okBox: { backgroundColor: '#eef8f1' },
  badBox: { backgroundColor: '#fff1ef' },
  stockCard: {
    marginHorizontal: 16,
    marginBottom: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: color.surfaceLow,
  },
});
