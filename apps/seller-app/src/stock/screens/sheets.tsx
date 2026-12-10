import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import type { ProductDetail } from '../../catalogue/model';
import { failureOf, useHub, useLoad, type Failure } from '../../hub/hub-context';
import { dayKey, dayName, dhaka, monthGrid, taka } from '../../hub/rules';
import { ErrorNote } from '../../hub/ui/failure';
import { Field } from '../../hub/ui/field';
import { CheckBox } from '../../hub/ui/dialog';
import { Btn, Chip, Icon, Note, Sheet, Stepper, T, Thumb } from '../../hub/ui/kit';
import { hw, type HubWordKey } from '../../hub/words';
import { color, font } from '../../ui/theme';
import type { StockProduct } from '../model';
import {
  addRequests,
  addTotal,
  costOf,
  isPastDay,
  kindOf,
  linesOf,
  mustPick,
  withSerials,
  writeOffBody,
  WRITE_OFF_REASONS,
  type AddDraft,
  type StockLine,
  type WriteOffReason,
} from '../rules';
import { sw } from '../words';

/** A variant's photo: its design's first, else the product's first (the product read once its sheet opens). */
export function photoOf(detail: ProductDetail | null, optionIds: readonly string[]): string | null {
  if (!detail) return null;
  const own = detail.images.find((image) => image.designId && optionIds.includes(image.designId));
  return (own ?? detail.images[0])?.urls.thumbnail ?? null;
}

/** The product's photos for a sheet's rows; none in a preview (no server). */
function useDetail(productId: string | null): ProductDetail | null {
  const hub = useHub();
  const read = useLoad(
    () => (productId ? hub.catalogue.product(productId) : Promise.resolve(null)),
    [productId],
  );
  return read.data;
}

/** Which variant a one-at-a-time sheet works on (a batch or serial product, the cost, a write-off), as chips. */
function VariantChips(props: {
  lines: readonly StockLine[];
  value: string | null;
  onChange: (variantId: string) => void;
}): React.JSX.Element | null {
  if (props.lines.length < 2) return null;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.chips}
    >
      {props.lines.map((line) => (
        <Chip
          key={line.variantId}
          label={line.name || sw('sharedStock')}
          height={36}
          on={line.variantId === props.value}
          onPress={() => {
            props.onChange(line.variantId);
          }}
        />
      ))}
    </ScrollView>
  );
}

const EMPTY_DRAFT: AddDraft = {
  quantities: {},
  cost: '',
  batchCode: '',
  expiresOn: null,
  serials: [],
};

/**
 * D-20…D-22, add stock (INV-06, INV-10, INV-12, INV-14): a product that doesn't count its stock is told its count starts
 * today; each variant's count with a stepper and one cost for them all (D-20); a product kept in batches takes one
 * variant's arrival with its batch code and expiry (D-21); a serial-numbered one its IMEIs, typed or pasted (D-22).
 */
export function AddStockSheet(props: {
  open: boolean;
  product: StockProduct | null;
  variantId: string | null;
  onClose: () => void;
  onDone: () => void;
  /** The preview build's state, as the sketch draws the sheet. */
  look?: { draft?: Partial<AddDraft>; expiryFocused?: boolean; typed?: string };
}): React.JSX.Element {
  const hub = useHub();
  const product = props.product;
  const lines = useMemo(() => (product ? linesOf(product) : []), [product]);
  const kind = product
    ? kindOf(product)
    : { tracked: true, batch: false, serial: false, imei: false };
  const one = kind.batch || kind.serial;
  const [variantId, setVariantId] = useState<string | null>(null);
  const [draft, setDraft] = useState<AddDraft>(EMPTY_DRAFT);
  const [typed, setTyped] = useState('');
  const [refusal, setRefusal] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<Failure | null>(null);
  const detail = useDetail(props.open && !props.look ? (product?.productId ?? null) : null);

  useEffect(() => {
    if (!props.open) return;
    setVariantId(props.variantId ?? lines[0]?.variantId ?? null);
    setDraft({ ...EMPTY_DRAFT, ...props.look?.draft });
    setTyped(props.look?.typed ?? '');
    setRefusal(null);
    setFailed(null);
  }, [props.open]);

  const line = lines.find((each) => each.variantId === variantId) ?? lines[0] ?? null;
  const total = addTotal(kind, draft, line?.variantId ?? null);
  const cost = costOf(draft.cost);
  const past = draft.expiresOn !== null && isPastDay(draft.expiresOn, new Date());
  const requests = addRequests(kind, draft, line?.variantId ?? null);
  const quantity = (id: string): number => draft.quantities[id] ?? 0;
  const setQuantity = (id: string, n: number): void => {
    setDraft((before) => ({ ...before, quantities: { ...before.quantities, [id]: n } }));
  };

  const take = (text: string): void => {
    const added = withSerials(draft.serials, text, kind.imei);
    setDraft((before) => ({ ...before, serials: added.serials }));
    setRefusal(
      added.refused === null
        ? null
        : sw(added.refused.kind === 'twice' ? 'serialTwice' : 'serialImei', {
            serial: added.refused.serial,
          }),
    );
    setTyped('');
  };

  const submit = (): void => {
    if (!product || !requests || past || busy) return;
    setBusy(true);
    setFailed(null);
    const run = async (): Promise<void> => {
      if (requests.kind === 'many') {
        await hub.stock.addMany(product.productId, requests.additions);
        return;
      }
      for (const item of requests.items)
        await hub.stock.add(product.productId, item.variantId, item.body);
    };
    run()
      .then(() => {
        hub.toast(sw('stockAdded'));
        props.onDone();
      })
      .catch((error: unknown) => {
        setFailed(failureOf(error));
      })
      .finally(() => {
        setBusy(false);
      });
  };

  const from = line?.onHand ?? 0;
  const sub = kind.serial
    ? sw('serialsTo', { from, to: from + total })
    : kind.batch
      ? sw('batchHint')
      : undefined;

  return (
    <>
      <Sheet
        open={props.open && !picking}
        onClose={props.onClose}
        title={sw('addStockFor', { name: product?.name ?? '' })}
        sub={sub}
        scroll
      >
        {!kind.tracked ? (
          <Note kind="info" icon="infoFilled">
            {sw('startsCounting')}
          </Note>
        ) : null}
        {one && props.variantId === null ? (
          <VariantChips lines={lines} value={line?.variantId ?? null} onChange={setVariantId} />
        ) : null}
        {!one
          ? lines.map((each) => (
              <View key={each.variantId} style={styles.stepRow}>
                <Thumb uri={photoOf(detail, each.optionIds)} size={40} radius={10} />
                <T size={15} weight={500} line={1.35} lines={1} style={{ flex: 1 }}>
                  {each.name || product?.name || ''}
                </T>
                <Stepper
                  value={quantity(each.variantId)}
                  min={0}
                  onChange={(n) => {
                    setQuantity(each.variantId, n);
                  }}
                />
              </View>
            ))
          : null}
        {!one ? (
          <>
            <Field
              label={sw('unitCost')}
              value={draft.cost}
              onChange={(text) => {
                setDraft((before) => ({ ...before, cost: text }));
              }}
              keyboard="decimal-pad"
              prefix={draft.cost === '' ? undefined : '৳'}
              labelBg="#fff"
              error={Number.isNaN(cost) ? sw('costBad') : undefined}
              style={{ marginTop: 8 }}
              max={12}
            />
            <T size={12.5} color={color.onSurfaceVariant} style={styles.hint}>
              {sw('costHint')}
            </T>
          </>
        ) : null}
        {kind.serial ? (
          <>
            <View style={styles.serialRow}>
              <View style={styles.serialBox}>
                <TextInput
                  value={typed}
                  onChangeText={(text) => {
                    if (/[\s,;]/.test(text)) take(text);
                    else setTyped(text);
                  }}
                  onSubmitEditing={() => {
                    take(typed);
                  }}
                  submitBehavior="submit"
                  autoFocus={!props.look}
                  placeholder={sw('serialPh')}
                  placeholderTextColor={color.onSurfaceVariant}
                  keyboardType={kind.imei ? 'number-pad' : 'default'}
                  returnKeyType="done"
                  style={styles.serialInput}
                />
              </View>
            </View>
            <T
              size={12.5}
              color={refusal ? color.error : color.onSurfaceVariant}
              style={styles.serialHint}
            >
              {refusal ?? sw('serialsHelp')}
            </T>
            {draft.serials.map((serial) => (
              <View key={serial} style={styles.serialLine}>
                <T size={14} style={{ flex: 1, fontFamily: 'sans-serif' }}>
                  {serial}
                </T>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={sw('remove')}
                  hitSlop={8}
                  onPress={() => {
                    setDraft((before) => ({
                      ...before,
                      serials: before.serials.filter((each) => each !== serial),
                    }));
                  }}
                >
                  <Icon name="close" size={20} color={color.onSurfaceVariant} />
                </Pressable>
              </View>
            ))}
          </>
        ) : kind.batch && line ? (
          <View style={styles.stepRow2}>
            <T size={15.5} weight={500} line={1.35} style={{ flex: 1 }}>
              {sw('arrived')}
            </T>
            <Stepper
              value={quantity(line.variantId)}
              min={0}
              onChange={(n) => {
                setQuantity(line.variantId, n);
              }}
            />
          </View>
        ) : null}
        {kind.batch ? (
          <>
            <Field
              label={sw('batchCode')}
              value={draft.batchCode}
              onChange={(text) => {
                setDraft((before) => ({ ...before, batchCode: text }));
              }}
              labelBg="#fff"
              max={40}
              style={{ marginTop: 8 }}
            />
            {/* A tap opens the calendar; drawn as the sketch's plain field, with no drop-down mark. */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={sw('expiry')}
              onPress={() => {
                setPicking(true);
              }}
            >
              <View pointerEvents="none">
                <Field
                  label={sw('expiry')}
                  value={draft.expiresOn ? dayYear(draft.expiresOn) : ''}
                  placeholder={sw('noExpiry')}
                  readOnly
                  focusLook={props.look?.expiryFocused}
                  labelBg="#fff"
                  error={past ? sw('expiryPast') : undefined}
                />
              </View>
            </Pressable>
            <Note kind="calm" icon="clock">
              {sw('batchNote')}
            </Note>
          </>
        ) : null}
        <ErrorNote failure={failed} />
        <View style={{ paddingHorizontal: 16, paddingTop: kind.serial ? 8 : 0 }}>
          <Btn
            label={sw('addN', { n: total })}
            busy={busy}
            disabled={requests === null || past}
            onPress={submit}
            style={{ alignSelf: 'stretch' }}
          />
        </View>
      </Sheet>
      <ExpirySheet
        open={props.open && picking}
        value={draft.expiresOn}
        onClose={() => {
          setPicking(false);
        }}
        onPick={(day) => {
          setDraft((before) => ({ ...before, expiresOn: day }));
          setPicking(false);
        }}
      />
    </>
  );
}

/** "30 জুন 2027" for a YYYY-MM-DD day. */
export function dayYear(day: string): string {
  return `${dayName(day)} ${day.slice(0, 4)}`;
}

/** D-21's expiry: one day from a month's calendar, today or later; মেয়াদ নেই takes it off. */
function ExpirySheet(props: {
  open: boolean;
  value: string | null;
  onClose: () => void;
  onPick: (day: string | null) => void;
}): React.JSX.Element {
  const now = new Date();
  const today = dhaka(now);
  const [month, setMonth] = useState({ y: today.y, m: today.m });
  const [day, setDay] = useState<string | null>(props.value);
  useEffect(() => {
    if (!props.open) return;
    setDay(props.value);
    const [y, m] = (props.value ?? '').split('-').map(Number);
    setMonth(y && m ? { y, m } : { y: today.y, m: today.m });
  }, [props.open]);
  const move = (step: number): void => {
    const index = month.y * 12 + (month.m - 1) + step;
    setMonth({ y: Math.floor(index / 12), m: (index % 12) + 1 });
  };
  return (
    <Sheet open={props.open} onClose={props.onClose} title={sw('expiryTitle')}>
      <View style={styles.monthRow}>
        <T size={14} weight={700} style={{ flex: 1 }}>
          {`${hw(`month_${String(month.m)}` as HubWordKey)} ${String(month.y)}`}
        </T>
        <Pressable
          accessibilityLabel="previous"
          hitSlop={8}
          onPress={() => {
            move(-1);
          }}
          style={{ transform: [{ rotate: '180deg' }] }}
        >
          <Icon name="chev" size={20} />
        </Pressable>
        <Pressable
          accessibilityLabel="next"
          hitSlop={8}
          onPress={() => {
            move(1);
          }}
        >
          <Icon name="chev" size={20} />
        </Pressable>
      </View>
      <View style={styles.grid}>
        {hw('weekdays')
          .split(',')
          .map((name, index) => (
            <View key={`w${String(index)}`} style={styles.weekday}>
              <T size={12} color={color.onSurfaceVariant}>
                {name}
              </T>
            </View>
          ))}
        {monthGrid(month.y, month.m).map((date, index) => {
          if (date === null) return <View key={`b${String(index)}`} style={styles.cell} />;
          const key = dayKey(month.y, month.m, date);
          const gone = isPastDay(key, now);
          const on = key === day;
          return (
            <View key={key} style={styles.cell}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={dayName(key)}
                disabled={gone}
                onPress={() => {
                  setDay(key);
                }}
                style={[styles.day, on ? styles.dayOn : null]}
              >
                <T size={14} color={on ? '#fff' : gone ? color.outlineVariant : color.onSurface}>
                  {String(date)}
                </T>
              </Pressable>
            </View>
          );
        })}
      </View>
      <View style={styles.buttons}>
        <Btn
          tone="outline"
          label={sw('expiryClear')}
          onPress={() => {
            props.onPick(null);
          }}
          style={{ flex: 1 }}
        />
        <Btn
          label={sw('expiryPick')}
          disabled={day === null}
          onPress={() => {
            props.onPick(day);
          }}
          style={{ flex: 1.5 }}
        />
      </View>
    </Sheet>
  );
}

/** D-24, average cost (INV-10): what one unit cost, until a purchase with a cost sets it; the price and profit under it. */
export function CostSheet(props: {
  open: boolean;
  product: StockProduct | null;
  variantId: string | null;
  onClose: () => void;
  onDone: () => void;
  /** The price of the variant, when the product page knows it (D-24 over D-04). */
  price?: number | null;
}): React.JSX.Element {
  const hub = useHub();
  const lines = useMemo(() => (props.product ? linesOf(props.product) : []), [props.product]);
  const [variantId, setVariantId] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<Failure | null>(null);
  const detail = useDetail(
    props.open && props.price === undefined ? (props.product?.productId ?? null) : null,
  );
  const line = lines.find((each) => each.variantId === variantId) ?? lines[0] ?? null;
  useEffect(() => {
    if (!props.open) return;
    const first = lines.find((each) => each.variantId === props.variantId) ?? lines[0];
    setVariantId(first?.variantId ?? null);
    setTyped(first?.avgCost == null ? '' : String(first.avgCost));
    setFailed(null);
  }, [props.open]);
  const value = costOf(typed);
  const price =
    props.price ??
    (detail && line
      ? Number(detail.variants.find((each) => each.id === line.variantId)?.effectivePrice ?? NaN)
      : null);
  const known = price !== null && Number.isFinite(price) && value !== null && !Number.isNaN(value);
  const save = (): void => {
    if (!props.product || !line || Number.isNaN(value)) return;
    setBusy(true);
    setFailed(null);
    hub.stock
      .cost(props.product.productId, line.variantId, value)
      .then(() => {
        hub.toast(sw('costSaved'));
        props.onDone();
      })
      .catch((error: unknown) => {
        setFailed(failureOf(error));
      })
      .finally(() => {
        setBusy(false);
      });
  };
  return (
    <Sheet open={props.open} onClose={props.onClose} title={sw('costTitle')} sub={sw('costSub')}>
      <VariantChips
        lines={props.variantId === null ? lines : []}
        value={line?.variantId ?? null}
        onChange={(id) => {
          setVariantId(id);
          const next = lines.find((each) => each.variantId === id);
          setTyped(next?.avgCost == null ? '' : String(next.avgCost));
        }}
      />
      <Field
        label={sw('perUnit')}
        value={typed}
        onChange={setTyped}
        keyboard="decimal-pad"
        prefix="৳"
        labelBg="#fff"
        focused
        max={12}
      />
      {known ? (
        <T size={13} color={color.onSurfaceVariant} style={styles.costLine}>
          {sw('priceProfit', { price: taka(price), profit: taka(price - value) })}
        </T>
      ) : null}
      <ErrorNote failure={failed} />
      <View style={{ paddingHorizontal: 16 }}>
        <Btn
          label={sw('save')}
          busy={busy}
          disabled={Number.isNaN(value) || line === null}
          onPress={save}
          style={{ alignSelf: 'stretch' }}
        />
      </View>
    </Sheet>
  );
}

/**
 * D-25, write off as a loss (INV-06): why (নষ্ট, হারানো, মেয়াদ শেষ, অন্য কারণ, the word kept in the note), how many, a
 * note; a batch product names the batch it leaves (or the first to expire), a serial one the IMEIs leaving. The red
 * button says what it costs at average cost.
 */
export function WriteOffSheet(props: {
  open: boolean;
  product: StockProduct | null;
  variantId: string | null;
  onClose: () => void;
  onDone: () => void;
  look?: { reason?: WriteOffReason; quantity?: number; note?: string };
}): React.JSX.Element {
  const hub = useHub();
  const product = props.product;
  const lines = useMemo(() => (product ? linesOf(product) : []), [product]);
  const kind = product ? kindOf(product) : null;
  const [variantId, setVariantId] = useState<string | null>(null);
  const [reason, setReason] = useState<WriteOffReason>('wDamaged');
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState('');
  const [batchId, setBatchId] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<Failure | null>(null);
  const line = lines.find((each) => each.variantId === variantId) ?? lines[0] ?? null;
  useEffect(() => {
    if (!props.open) return;
    setVariantId(props.variantId ?? lines[0]?.variantId ?? null);
    setReason(props.look?.reason ?? 'wDamaged');
    setQuantity(props.look?.quantity ?? 1);
    setNote(props.look?.note ?? '');
    setBatchId(null);
    setPicked([]);
    setFailed(null);
  }, [props.open]);
  const live = props.open && !props.look && product !== null;
  const batches = useLoad(
    () =>
      live && kind?.batch
        ? hub.stock.batches(product.productId).then((read) => read.batches)
        : Promise.resolve([]),
    [live, product?.productId],
  );
  const serials = useLoad(
    () =>
      live && kind?.serial && line
        ? hub.stock.serials(product.productId, line.variantId).then((read) => read.serials)
        : Promise.resolve([]),
    [live, product?.productId, line?.variantId],
  );
  const own = (batches.data ?? []).filter((batch) => batch.variantId === line?.variantId);
  const need = kind?.serial && line ? mustPick(quantity, line.missing) : 0;
  const body = line
    ? writeOffBody({
        onHand: line.onHand,
        quantity,
        reason,
        note,
        batchId,
        serials: picked,
      })
    : null;
  const ready = body !== null && picked.length >= need;
  const loss = line?.avgCost == null ? null : quantity * line.avgCost;
  const save = (): void => {
    if (!product || !line || !body || !ready) return;
    setBusy(true);
    setFailed(null);
    hub.stock
      .set(product.productId, line.variantId, body)
      .then(() => {
        hub.toast(sw('writtenOff'));
        props.onDone();
      })
      .catch((error: unknown) => {
        setFailed(failureOf(error));
      })
      .finally(() => {
        setBusy(false);
      });
  };
  const named = line?.name ? `${product?.name ?? ''} · ${line.name}` : (product?.name ?? '');
  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={sw('writeOffTitle')}
      sub={`${named} · ${sw('onHandN', { n: line?.onHand ?? 0 })}`}
      scroll
    >
      <VariantChips
        lines={props.variantId === null ? lines : []}
        value={line?.variantId ?? null}
        onChange={(id) => {
          setVariantId(id);
          setPicked([]);
          setQuantity(1);
        }}
      />
      <View style={styles.reasons}>
        {WRITE_OFF_REASONS.map((each) => (
          <Chip
            key={each}
            label={sw(each)}
            height={36}
            on={reason === each}
            onPress={() => {
              setReason(each);
            }}
          />
        ))}
      </View>
      <View style={styles.stepRow2}>
        <T size={15.5} weight={500} line={1.35} style={{ flex: 1 }}>
          {sw('howMany')}
        </T>
        <Stepper
          value={quantity}
          min={1}
          max={Math.max(1, line?.onHand ?? 1)}
          onChange={setQuantity}
        />
      </View>
      <Field
        label={sw('note')}
        value={note}
        onChange={setNote}
        placeholder={sw('notePh')}
        labelBg="#fff"
        max={150}
        style={{ marginTop: 8 }}
        error={
          reason === 'wOther' && note.trim() === '' && note !== '' ? sw('noteNeeded') : undefined
        }
      />
      {own.length > 1 ? (
        <>
          <T size={13.5} weight={600} style={styles.label}>
            {sw('fromBatch')}
          </T>
          <View style={styles.reasons}>
            {own.map((batch) => (
              <Chip
                key={batch.id}
                label={[
                  batch.batchCode,
                  batch.expiresOn ? dayYear(batch.expiresOn) : sw('noExpiry'),
                ]
                  .filter(Boolean)
                  .join(' · ')}
                height={36}
                on={batchId === batch.id}
                onPress={() => {
                  setBatchId(batchId === batch.id ? null : batch.id);
                }}
              />
            ))}
          </View>
          <T size={12.5} color={color.onSurfaceVariant} style={styles.hint}>
            {sw('fromBatchHint')}
          </T>
        </>
      ) : null}
      {need > 0 || (kind?.serial && (serials.data ?? []).length > 0) ? (
        <>
          <T size={13.5} weight={600} style={styles.label}>
            {sw('leavingPick', { n: need })}
          </T>
          {line && line.missing > 0 ? (
            <T size={12.5} color={color.onSurfaceVariant} style={styles.hint}>
              {sw('leavingSome', { missing: line.missing })}
            </T>
          ) : null}
          {(serials.data ?? []).map((unit) => {
            const on = picked.includes(unit.serial);
            return (
              <Pressable
                key={unit.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                onPress={() => {
                  setPicked((before) =>
                    on ? before.filter((each) => each !== unit.serial) : [...before, unit.serial],
                  );
                }}
                style={styles.serialLine}
              >
                <CheckBox on={on} />
                <T size={14} style={{ flex: 1, fontFamily: 'sans-serif' }}>
                  {unit.serial}
                </T>
              </Pressable>
            );
          })}
        </>
      ) : null}
      <ErrorNote failure={failed} />
      <View style={{ paddingHorizontal: 16 }}>
        <Btn
          tone="danger"
          label={
            loss !== null && loss > 0
              ? sw('writeOffLoss', { n: quantity, amount: taka(loss) })
              : sw('writeOffN', { n: quantity })
          }
          busy={busy}
          disabled={!ready}
          onPress={save}
          style={{ alignSelf: 'stretch' }}
        />
      </View>
    </Sheet>
  );
}

/** INV-14: the IMEIs of units already held that have none yet ("বাকিগুলো দিন"), typed or pasted. */
export function SerialsSheet(props: {
  open: boolean;
  product: StockProduct | null;
  variantId: string | null;
  onClose: () => void;
  onDone: () => void;
}): React.JSX.Element {
  const hub = useHub();
  const lines = useMemo(() => (props.product ? linesOf(props.product) : []), [props.product]);
  const line = lines.find((each) => each.variantId === props.variantId) ?? lines[0] ?? null;
  const imei = props.product ? kindOf(props.product).imei : false;
  const [serials, setSerials] = useState<string[]>([]);
  const [typed, setTyped] = useState('');
  const [refusal, setRefusal] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<Failure | null>(null);
  useEffect(() => {
    if (!props.open) return;
    setSerials([]);
    setTyped('');
    setRefusal(null);
    setFailed(null);
  }, [props.open]);
  const room = line?.missing ?? 0;
  const take = (text: string): void => {
    const added = withSerials(serials, text, imei);
    setSerials(added.serials.slice(0, room));
    setRefusal(
      added.refused === null
        ? null
        : sw(added.refused.kind === 'twice' ? 'serialTwice' : 'serialImei', {
            serial: added.refused.serial,
          }),
    );
    setTyped('');
  };
  const save = (): void => {
    if (!props.product || !line || serials.length === 0) return;
    setBusy(true);
    setFailed(null);
    hub.stock
      .addSerials(props.product.productId, line.variantId, serials)
      .then(() => {
        hub.toast(sw('serialsSaved'));
        props.onDone();
      })
      .catch((error: unknown) => {
        setFailed(failureOf(error));
      })
      .finally(() => {
        setBusy(false);
      });
  };
  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={sw('serialsTitle')}
      sub={sw('serialsHeld', { held: line?.onHand ?? 0, missing: room })}
      scroll
    >
      <View style={styles.serialRow}>
        <View style={styles.serialBox}>
          <TextInput
            value={typed}
            onChangeText={(text) => {
              if (/[\s,;]/.test(text)) take(text);
              else setTyped(text);
            }}
            onSubmitEditing={() => {
              take(typed);
            }}
            submitBehavior="submit"
            autoFocus
            placeholder={sw('serialPh')}
            placeholderTextColor={color.onSurfaceVariant}
            keyboardType={imei ? 'number-pad' : 'default'}
            style={styles.serialInput}
          />
        </View>
      </View>
      <T
        size={12.5}
        color={refusal ? color.error : color.onSurfaceVariant}
        style={styles.serialHint}
      >
        {refusal ?? sw('serialsHelp')}
      </T>
      {serials.map((serial) => (
        <View key={serial} style={styles.serialLine}>
          <T size={14} style={{ flex: 1, fontFamily: 'sans-serif' }}>
            {serial}
          </T>
          <Pressable
            hitSlop={8}
            onPress={() => {
              setSerials((before) => before.filter((each) => each !== serial));
            }}
          >
            <Icon name="close" size={20} color={color.onSurfaceVariant} />
          </Pressable>
        </View>
      ))}
      <ErrorNote failure={failed} />
      <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
        <Btn
          label={sw('addN', { n: serials.length })}
          busy={busy}
          disabled={serials.length === 0}
          onPress={save}
          style={{ alignSelf: 'stretch' }}
        />
      </View>
    </Sheet>
  );
}

/**
 * The FAB's স্টক যোগ (the web's ProductPickSheet): which product arrived, every product that takes stock, found by
 * name; one not counted yet starts its count (D-20).
 */
export function ProductPickSheet(props: {
  open: boolean;
  /** PR D: purchasing asks its own question ("কোন প্রোডাক্ট অর্ডার করবেন?"), without the note. */
  title?: string;
  onClose: () => void;
  onPick: (product: StockProduct) => void;
}): React.JSX.Element {
  const hub = useHub();
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  useEffect(() => {
    const wait = setTimeout(() => {
      setSearch(typed);
    }, 300);
    return () => {
      clearTimeout(wait);
    };
  }, [typed]);
  const found = useLoad(
    () =>
      props.open
        ? hub.stock.page({ search, stock: null, page: 1 }).then((page) => page.products)
        : Promise.resolve([]),
    [props.open, search],
  );
  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={props.title ?? sw('pickTitle')}
      {...(props.title ? {} : { sub: sw('pickNote') })}
    >
      <View style={styles.searchBox}>
        <Icon name="search" size={20} color={color.onSurfaceVariant} />
        <TextInput
          value={typed}
          onChangeText={setTyped}
          placeholder={sw('searchPh')}
          placeholderTextColor={color.onSurfaceVariant}
          style={styles.searchInput}
        />
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 420 }}>
        {(found.data ?? [])
          .filter((product) => !product.combo)
          .map((product) => (
            <Pressable
              key={product.productId}
              accessibilityRole="button"
              onPress={() => {
                props.onPick(product);
              }}
              android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
              style={styles.pickRow}
            >
              <Thumb uri={product.image?.urls.thumbnail} size={40} radius={10} />
              <View style={{ flex: 1 }}>
                <T size={15} weight={500} lines={1}>
                  {product.name}
                </T>
                <T size={12.5} color={color.onSurfaceVariant}>
                  {product.stockTracking === 'tracked'
                    ? sw('onHandN', {
                        n: linesOf(product).reduce((sum, line) => sum + line.onHand, 0),
                      })
                    : sw('untracked')}
                </T>
              </View>
              <Icon name="chev" size={20} />
            </Pressable>
          ))}
        {found.data && found.data.length === 0 ? (
          <T size={14} color={color.onSurfaceVariant} style={{ padding: 20, textAlign: 'center' }}>
            {sw('noMatch')}
          </T>
        ) : null}
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  chips: { gap: 8, paddingHorizontal: 16, paddingBottom: 12 },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 4,
    paddingHorizontal: 20,
    minHeight: 56,
  },
  stepRow2: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 4,
    paddingHorizontal: 20,
    minHeight: 56,
  },
  hint: { paddingHorizontal: 20, paddingBottom: 10 },
  costLine: { paddingHorizontal: 20, paddingBottom: 12 },
  serialRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 8 },
  serialBox: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: color.primary,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  serialInput: {
    fontFamily: 'sans-serif',
    fontSize: 15,
    color: color.onSurface,
    padding: 0,
    includeFontPadding: false,
  },
  serialHint: { paddingHorizontal: 20, paddingBottom: 6 },
  serialLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 7,
    paddingHorizontal: 20,
  },
  reasons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  label: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 8 },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 20,
    paddingBottom: 4,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, paddingBottom: 8 },
  weekday: { width: `${String(100 / 7)}%`, height: 24, alignItems: 'center' },
  cell: { width: `${String(100 / 7)}%`, alignItems: 'center' },
  day: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  dayOn: { backgroundColor: color.primary, borderRadius: 20 },
  buttons: { flexDirection: 'row', gap: 10, paddingHorizontal: 16 },
  searchBox: {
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
  searchInput: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: 15,
    color: color.onSurface,
    padding: 0,
    includeFontPadding: false,
  },
  pickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 8,
    paddingHorizontal: 20,
    minHeight: 56,
  },
});
