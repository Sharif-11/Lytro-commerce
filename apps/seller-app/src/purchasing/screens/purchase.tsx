import {
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { MenuPage } from '../../billing/ui';
import { dayMonth } from '../../billing/rules';
import { failureOf, useHub, type Failure, type RootParams } from '../../hub/hub-context';
import { allows, isoDay, taka } from '../../hub/rules';
import { DatesSheet } from '../../hub/ui/dates-sheet';
import { TextButton } from '../../hub/ui/dialog';
import { LoadFailed } from '../../hub/ui/failure';
import { Field } from '../../hub/ui/field';
import { Btn, Choice, Icon, Note, Sheet, SkeletonRows, Stepper, T, Thumb } from '../../hub/ui/kit';
import { linesOf } from '../../stock/rules';
import type { StockProduct } from '../../stock/model';
import { ProductPickSheet } from '../../stock/screens/sheets';
import { amount } from '../../stock/rules';
import { PURCHASE_REASON_MAX_LENGTH } from '@lytronix/validators/common';
import { color } from '../../ui/theme';
import type { Purchase, PurchaseItem, Supplier } from '../model';
import {
  arrivalsOf,
  arrivalsReady,
  canCloseShort,
  canReceive,
  costOf,
  draftItemsOf,
  draftLines,
  draftReady,
  draftTotal,
  leftAfter,
  purchaseNumber,
  purchaseStatus,
  reasonNeeded,
  receiveBody,
  takenNow,
  withRejected,
  type Arrival,
  type DraftItem,
} from '../rules';
import { uw } from '../words';

type Nav = NavigationProp<RootParams>;

/** An item's name as the purchase writes it: "চিকনকারি কুর্তি · সাদা M", or its product's alone. */
export function itemName(purchase: Pick<Purchase, 'products'>, item: PurchaseItem): string {
  const product = item.productName ?? uw('productGone');
  if (item.optionIds.length === 0) return product;
  const splits = purchase.products.find((each) => each.productId === item.productId)?.splits ?? [];
  const values = new Map(
    splits.flatMap((split) => split.options.map((option) => [option.id, option.value])),
  );
  return `${product} · ${item.optionIds
    .map((id) => values.get(id) ?? '')
    .filter(Boolean)
    .join(' ')}`;
}

/**
 * E-18, E-19: a purchase (the web's /purchases/$purchaseId; PUR-02…PUR-06). A new one or a draft is a form: the
 * supplier (one found by name, or a new one), each item's count and unit cost, the expected day and a note, saved as a
 * draft or placed with the supplier. A placed one shows what is still to come, takes মাল এসেছে (all or part; the rest
 * stays open), closes short, or is cancelled while nothing has arrived.
 */
export function PurchaseScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteProp<RootParams, 'Purchase'>>();
  const id = route.params?.id ?? null;
  const [purchase, setPurchase] = useState<Purchase | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const load = useCallback(() => {
    if (id === null) return;
    hub.purchasing
      .purchase(id)
      .then((found) => {
        setPurchase(found);
        setFailure(null);
      })
      .catch((error: unknown) => {
        setFailure(failureOf(error));
      });
  }, [hub.purchasing, id]);
  useEffect(load, [load]);
  const manage = allows(hub.viewer, 'inventory:manage');
  const back = (): void => {
    navigation.goBack();
  };
  if (id !== null && !purchase)
    return (
      <MenuPage title={uw('newPurchase')} onBack={back}>
        {failure ? (
          <LoadFailed title={uw('didntLoad')} failure={failure} onRetry={load} />
        ) : (
          <SkeletonRows rows={3} />
        )}
      </MenuPage>
    );
  if (!purchase || purchase.status === 'draft')
    return <PurchaseForm purchase={purchase} manage={manage} onBack={back} onDone={back} />;
  return <PurchasePage purchase={purchase} manage={manage} onBack={back} onChanged={setPurchase} />;
}

/** E-18 as drawn: the supplier, the items with their steppers and costs, the day and the note, and the two steps. */
export function PurchaseForm(props: {
  purchase: Purchase | null;
  manage: boolean;
  onBack: () => void;
  onDone: () => void;
  /** The preview build's draft (the sketch's two items). */
  start?: { supplier: string; items: DraftItem[]; expectedOn: string };
}): React.JSX.Element {
  const hub = useHub();
  const purchase = props.purchase;
  const [supplierName, setSupplierName] = useState(
    props.start?.supplier ?? purchase?.supplier?.name ?? '',
  );
  const [supplierId, setSupplierId] = useState<string | null>(purchase?.supplier?.id ?? null);
  const [items, setItems] = useState<DraftItem[]>(
    props.start?.items ??
      (purchase ? draftItemsOf(purchase, (item) => itemName(purchase, item)) : []),
  );
  const [expectedOn, setExpectedOn] = useState(
    props.start?.expectedOn ?? purchase?.expectedOn ?? '',
  );
  const [notes, setNotes] = useState(purchase?.notes ?? '');
  const [picking, setPicking] = useState(false);
  const [variantsOf, setVariantsOf] = useState<StockProduct | null>(null);
  const [costing, setCosting] = useState<DraftItem | null>(null);
  const [suppliersOpen, setSuppliersOpen] = useState(false);
  const [dates, setDates] = useState(false);
  const [busy, setBusy] = useState<'draft' | 'place' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const total = draftTotal(items);
  const ready = draftReady(supplierName, items) && props.manage;

  const save = async (place: boolean): Promise<void> => {
    setBusy(place ? 'place' : 'draft');
    setError(null);
    try {
      const body = {
        ...(supplierId ? { supplierId } : { supplierName: supplierName.trim() }),
        expectedOn: expectedOn || null,
        notes: notes.trim() || null,
        items: draftLines(items),
      };
      const saved = purchase
        ? await hub.purchasing.update(purchase.id, body)
        : await hub.purchasing.create(body);
      if (place) await hub.purchasing.place(saved.id);
      props.onDone();
    } catch (failure: unknown) {
      setError(failureOf(failure).text);
    } finally {
      setBusy(null);
    }
  };

  const change = (variantId: string, next: Partial<DraftItem>): void => {
    setItems((now) =>
      now.map((item) => (item.variantId === variantId ? { ...item, ...next } : item)),
    );
  };

  return (
    <MenuPage
      title={uw('newPurchase')}
      onBack={props.onBack}
      foot={
        <>
          <Btn
            tone="outline"
            label={uw('saveDraft')}
            busy={busy === 'draft'}
            disabled={!ready || busy !== null}
            onPress={() => {
              void save(false);
            }}
            style={{ flex: 1, backgroundColor: color.surface }}
          />
          <Btn
            label={total !== null ? uw('place', { amount: taka(total) }) : uw('placeNoTotal')}
            busy={busy === 'place'}
            disabled={!ready || busy !== null}
            onPress={() => {
              void save(true);
            }}
            style={{ flex: 1.3 }}
          />
        </>
      }
    >
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          setSuppliersOpen(true);
        }}
        style={styles.supplier}
      >
        <View style={{ flex: 1 }}>
          <T size={12} color={color.onSurfaceVariant}>
            {uw('supplier')}
          </T>
          <T size={15.5} weight={500} line={1.35}>
            {supplierName || uw('supplierPick')}
          </T>
        </View>
        <Icon name="expand-more" size={20} color="#3a4644" />
      </Pressable>
      <View style={styles.items}>
        {items.map((item, index) => (
          <View key={item.variantId}>
            {index > 0 ? <View style={styles.divider} /> : null}
            <View style={styles.line}>
              <Thumb uri={null} size={56} radius={12} />
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setCosting(item);
                }}
                style={{ flex: 1, minWidth: 0 }}
              >
                <T size={15} weight={600}>
                  {item.name}
                </T>
                <T size={12.5} color={color.onSurfaceVariant}>
                  {costOf(item.cost) === null
                    ? uw('noCost')
                    : uw('unitCostIs', { amount: taka(costOf(item.cost) ?? 0) })}
                </T>
                <T size={14} weight={600}>
                  {costOf(item.cost) === null
                    ? '—'
                    : taka(item.quantity * (costOf(item.cost) ?? 0))}
                </T>
              </Pressable>
              <Stepper
                value={item.quantity}
                min={0}
                onChange={(quantity) => {
                  if (quantity === 0)
                    setItems((now) => now.filter((each) => each.variantId !== item.variantId));
                  else change(item.variantId, { quantity });
                }}
              />
            </View>
          </View>
        ))}
        <View style={styles.addRow}>
          <Btn
            small
            tone="outline"
            icon="add"
            label={uw('addItem')}
            disabled={!props.manage}
            onPress={() => {
              setPicking(true);
            }}
          />
        </View>
      </View>
      <Field
        label={uw('expected')}
        value={expectedOn ? dayMonth(`${expectedOn}T06:00:00.000Z`) : ''}
        labelBg={color.surface}
        style={{ marginTop: 14 }}
        noMark
        onPress={() => {
          setDates(true);
        }}
      />
      <Field
        label={uw('notes')}
        value={notes}
        placeholder={uw('notesPh')}
        labelBg={color.surface}
        max={500}
        onChange={setNotes}
      />
      {error ? (
        <Note kind="err" icon="warn" style={{ marginHorizontal: 16 }}>
          {error}
        </Note>
      ) : null}
      <ProductPickSheet
        open={picking}
        title={uw('whichProduct')}
        onClose={() => {
          setPicking(false);
        }}
        onPick={(product) => {
          setPicking(false);
          const lines = linesOf(product);
          if (lines.length === 1 && lines[0]) {
            const line = lines[0];
            setItems((now) =>
              now.some((each) => each.variantId === line.variantId)
                ? now
                : [
                    ...now,
                    {
                      variantId: line.variantId,
                      productId: product.productId,
                      name: product.name,
                      quantity: 1,
                      cost: line.avgCost === null ? '' : String(line.avgCost),
                    },
                  ],
            );
          } else setVariantsOf(product);
        }}
      />
      <VariantsSheet
        product={variantsOf}
        taken={items.map((item) => item.variantId)}
        onClose={() => {
          setVariantsOf(null);
        }}
        onAdd={(added) => {
          setItems((now) => [
            ...now,
            ...added.filter((each) => !now.some((was) => was.variantId === each.variantId)),
          ]);
          setVariantsOf(null);
        }}
      />
      <CostSheet
        item={costing}
        onClose={() => {
          setCosting(null);
        }}
        onSave={(cost) => {
          if (costing) change(costing.variantId, { cost });
          setCosting(null);
        }}
      />
      <SupplierSheet
        open={suppliersOpen}
        onClose={() => {
          setSuppliersOpen(false);
        }}
        onPick={(picked) => {
          setSupplierName(picked.name);
          setSupplierId(picked.id);
          setSuppliersOpen(false);
        }}
      />
      <DatesSheet
        open={dates}
        from={expectedOn || null}
        to={expectedOn || null}
        now={new Date()}
        onClose={() => {
          setDates(false);
        }}
        onApply={(range) => {
          setExpectedOn(range.from ?? '');
          setDates(false);
        }}
      />
    </MenuPage>
  );
}

/** Which of a product's variants to order (the web's poWhichVariants): ticked, then added at one each. */
function VariantsSheet(props: {
  product: StockProduct | null;
  taken: readonly string[];
  onClose: () => void;
  onAdd: (items: DraftItem[]) => void;
}): React.JSX.Element {
  const [ticked, setTicked] = useState<string[]>([]);
  useEffect(() => {
    setTicked([]);
  }, [props.product]);
  const lines = props.product
    ? linesOf(props.product).filter((line) => !props.taken.includes(line.variantId))
    : [];
  return (
    <Sheet
      open={props.product !== null}
      onClose={props.onClose}
      title={uw('whichVariants')}
      sub={props.product?.name}
    >
      {lines.map((line) => (
        <Choice
          key={line.variantId}
          on={ticked.includes(line.variantId)}
          title={line.name}
          onPress={() => {
            setTicked((now) =>
              now.includes(line.variantId)
                ? now.filter((each) => each !== line.variantId)
                : [...now, line.variantId],
            );
          }}
        />
      ))}
      <View style={{ paddingHorizontal: 16, paddingTop: 6 }}>
        <Btn
          label={uw('addN', { count: ticked.length })}
          disabled={ticked.length === 0}
          onPress={() => {
            const product = props.product;
            if (!product) return;
            props.onAdd(
              lines
                .filter((line) => ticked.includes(line.variantId))
                .map((line) => ({
                  variantId: line.variantId,
                  productId: product.productId,
                  name: `${product.name} · ${line.name}`,
                  quantity: 1,
                  cost: line.avgCost === null ? '' : String(line.avgCost),
                })),
            );
          }}
        />
      </View>
    </Sheet>
  );
}

/** An item's unit cost (the web's poCostFor): typed in taka, cleared is unknown. */
function CostSheet(props: {
  item: DraftItem | null;
  onClose: () => void;
  onSave: (cost: string) => void;
}): React.JSX.Element {
  const [typed, setTyped] = useState('');
  useEffect(() => {
    setTyped(props.item?.cost ?? '');
  }, [props.item]);
  const bad = typed.trim() !== '' && costOf(typed) === null;
  return (
    <Sheet
      open={props.item !== null}
      onClose={props.onClose}
      title={uw('unitCost')}
      sub={props.item?.name}
    >
      <Field
        label={uw('unitCost')}
        value={typed}
        prefix="৳"
        keyboard="decimal-pad"
        labelBg="#fff"
        onChange={(text) => {
          setTyped(text.replace(/[^\d.]/g, ''));
        }}
      />
      <View style={{ paddingHorizontal: 16 }}>
        <Btn
          label={uw('saveChanges')}
          disabled={bad}
          onPress={() => {
            props.onSave(typed.trim());
          }}
        />
      </View>
    </Sheet>
  );
}

/** The supplier (the web's SupplierField): found by name among the live ones, or typed as a new one. */
function SupplierSheet(props: {
  open: boolean;
  onClose: () => void;
  onPick: (supplier: { id: string | null; name: string }) => void;
}): React.JSX.Element {
  const hub = useHub();
  const [typed, setTyped] = useState('');
  const [found, setFound] = useState<Supplier[]>([]);
  useEffect(() => {
    if (!props.open) return undefined;
    const wait = setTimeout(() => {
      hub.purchasing
        .suppliers({ q: typed })
        .then((page) => {
          setFound(page.suppliers);
        })
        .catch(() => undefined);
    }, 250);
    return () => {
      clearTimeout(wait);
    };
  }, [props.open, typed, hub.purchasing]);
  const name = typed.trim();
  const exact = found.some((each) => each.name.toLowerCase() === name.toLowerCase());
  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={uw('supplier')}
      sub={uw('supplierHelp')}
    >
      <View style={styles.searchBox}>
        <Icon name="search" size={20} color={color.onSurfaceVariant} />
        <TextInput
          value={typed}
          onChangeText={setTyped}
          placeholder={uw('supplierPick')}
          placeholderTextColor={color.onSurfaceVariant}
          style={styles.searchInput}
        />
      </View>
      {found.map((supplier) => (
        <Pressable
          key={supplier.id}
          accessibilityRole="button"
          onPress={() => {
            props.onPick({ id: supplier.id, name: supplier.name });
          }}
          style={styles.pickRow}
        >
          <T size={15} weight={500}>
            {supplier.name}
          </T>
          <T size={13} color={color.onSurfaceVariant}>
            {supplier.phone ?? uw('supNoPhone')}
          </T>
        </Pressable>
      ))}
      {name !== '' && !exact ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            props.onPick({ id: null, name });
          }}
          style={styles.pickRow}
        >
          <T size={15} weight={600} color={color.primary}>
            {uw('newAs', { name })}
          </T>
        </Pressable>
      ) : null}
    </Sheet>
  );
}

/** A placed purchase: its items with what is still to come, মাল এসেছে, কম মালে বন্ধ and cancelling. */
function PurchasePage(props: {
  purchase: Purchase;
  manage: boolean;
  onBack: () => void;
  onChanged: (purchase: Purchase) => void;
}): React.JSX.Element {
  const hub = useHub();
  const { purchase } = props;
  const [receiving, setReceiving] = useState(false);
  const [closing, setClosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const state = purchaseStatus(purchase.status);
  const number = purchaseNumber(purchase.number);
  const nothingCame = purchase.receipts.length === 0;
  return (
    <MenuPage
      title={number ?? uw('newPurchase')}
      onBack={props.onBack}
      {...(props.manage && canReceive(purchase.status)
        ? {
            foot: (
              <>
                {canCloseShort(purchase) ? (
                  <Btn
                    tone="outline"
                    label={uw('closeShortBtn')}
                    onPress={() => {
                      setClosing(true);
                    }}
                    style={{ flex: 1, backgroundColor: color.surface }}
                  />
                ) : nothingCame ? (
                  <Btn
                    tone="outline"
                    label={uw('cancelPurchase')}
                    busy={busy}
                    onPress={() => {
                      setBusy(true);
                      hub.purchasing
                        .cancel(purchase.id)
                        .then(props.onChanged)
                        .catch((failure: unknown) => {
                          hub.toast(failureOf(failure).text);
                        })
                        .finally(() => {
                          setBusy(false);
                        });
                    }}
                    style={{ flex: 1, backgroundColor: color.surface }}
                  />
                ) : null}
                <Btn
                  label={uw('arrived')}
                  onPress={() => {
                    setReceiving(true);
                  }}
                  style={{ flex: 1.4 }}
                />
              </>
            ),
          }
        : {})}
    >
      <View style={styles.supplier}>
        <View style={{ flex: 1 }}>
          <T size={12} color={color.onSurfaceVariant}>
            {uw('supplier')}
          </T>
          <T size={15.5} weight={500} line={1.35}>
            {purchase.supplier?.name ?? uw('noSupplier')}
          </T>
        </View>
        <T size={12} weight={600} color={color.onSurfaceVariant}>
          {state.word}
        </T>
      </View>
      <View style={styles.items}>
        {purchase.items.map((item, index) => (
          <View key={item.id}>
            {index > 0 ? <View style={styles.divider} /> : null}
            <View style={styles.line}>
              <Thumb uri={null} size={56} radius={12} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <T size={15} weight={600} lines={1}>
                  {itemName(purchase, item)}
                </T>
                <T size={12.5} color={color.onSurfaceVariant} lines={1}>
                  {uw('inOrder', { n: amount(item.quantityOrdered) })}{' '}
                  {amount(item.quantityReceived)} · {uw('outstanding')} {amount(item.outstanding)}
                </T>
                {item.unitCost != null ? (
                  <T size={14} weight={600}>
                    {uw('unitCostIs', { amount: taka(item.unitCost) })}
                  </T>
                ) : null}
              </View>
            </View>
          </View>
        ))}
      </View>
      {purchase.expectedOn ? (
        <T size={13} color={color.onSurfaceVariant} style={styles.meta}>
          {uw('expectedOn', { date: dayMonth(`${purchase.expectedOn}T06:00:00.000Z`) })}
        </T>
      ) : null}
      {purchase.notes ? (
        <T size={13} color={color.onSurfaceVariant} style={styles.meta}>
          {purchase.notes}
        </T>
      ) : null}
      <ReceiveSheet
        open={receiving}
        purchase={purchase}
        now={new Date()}
        onClose={() => {
          setReceiving(false);
        }}
        manage={props.manage}
        onCloseShort={() => {
          setReceiving(false);
          setClosing(true);
        }}
        onReceive={async (body) => {
          const saved = await hub.purchasing.receive(purchase.id, body);
          setReceiving(false);
          props.onChanged(saved);
        }}
      />
      <CloseShortSheet
        open={closing}
        onClose={() => {
          setClosing(false);
        }}
        onConfirm={async (reason) => {
          const saved = await hub.purchasing.close(purchase.id, reason);
          setClosing(false);
          props.onChanged(saved);
        }}
      />
    </MenuPage>
  );
}

/**
 * E-19: মাল এসেছে (the web's ReceiveSheet; PUR-04, INV-12, INV-14). Each outstanding item starts with all of it arriving;
 * the stepper takes what came. What didn't stays open ("Nটি বাকি থাকবে"), to come later or to close short. A batch
 * product takes its code and expiry, a serial one its IMEIs (the rest added later on the stock page). The polish (the
 * web's rejected units): "ফেরত দিলে লিখুন" opens how many went back and why; taken gives way to them, and they stay
 * outstanding.
 */
export function ReceiveSheet(props: {
  open: boolean;
  purchase: Purchase;
  now: Date;
  /** The preview build's counts (the sketch's 20 and 6). */
  start?: Arrival[];
  manage: boolean;
  onClose: () => void;
  onCloseShort: () => void;
  onReceive: (body: ReturnType<typeof receiveBody>) => Promise<void>;
}): React.JSX.Element {
  const { purchase } = props;
  const [arrivals, setArrivals] = useState<Arrival[]>(props.start ?? arrivalsOf(purchase));
  // The items whose "ফেরত দিলে লিখুন" was tapped.
  const [returning, setReturning] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!props.open) return;
    setArrivals(props.start ?? arrivalsOf(purchase));
    setReturning(new Set());
  }, [props.open]);
  const today = isoDay(props.now);
  const left = leftAfter(purchase, arrivals);
  const taken = takenNow(arrivals);
  const change = (itemId: string, next: Partial<Arrival>): void => {
    setArrivals((now) => now.map((each) => (each.itemId === itemId ? { ...each, ...next } : each)));
  };
  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={uw('arrived')}
      sub={`${purchase.supplier?.name ?? uw('noSupplier')} · ${uw('today')}`}
      scroll
    >
      {arrivals.map((arrival) => {
        const item = purchase.items.find((each) => each.id === arrival.itemId);
        if (!item) return null;
        return (
          <View key={arrival.itemId}>
            <View style={styles.receiveRow}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <T size={15} weight={500} line={1.35} lines={1}>
                  {itemName(purchase, item)}
                </T>
                <T size={13} color={color.onSurfaceVariant}>
                  {uw('inOrder', { n: amount(item.outstanding) })}
                </T>
              </View>
              <Stepper
                value={arrival.accepted}
                min={0}
                max={amount(item.outstanding) - arrival.rejected}
                onChange={(accepted) => {
                  change(arrival.itemId, { accepted });
                }}
              />
            </View>
            {returning.has(arrival.itemId) || arrival.rejected > 0 ? (
              <>
                <View style={styles.receiveRow}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <T size={15} weight={500} line={1.35}>
                      {uw('rejected')}
                    </T>
                    <T size={13} color={color.onSurfaceVariant}>
                      {uw('rejectedStays')}
                    </T>
                  </View>
                  <Stepper
                    value={arrival.rejected}
                    min={0}
                    max={amount(item.outstanding)}
                    onChange={(rejected) => {
                      setArrivals((now) =>
                        now.map((each) =>
                          each.itemId === arrival.itemId
                            ? withRejected(each, amount(item.outstanding), rejected)
                            : each,
                        ),
                      );
                    }}
                  />
                </View>
                {arrival.rejected > 0 ? (
                  <Field
                    label={uw('rejectReason')}
                    value={arrival.reason}
                    placeholder={uw('rejectReasonPh')}
                    labelBg="#fff"
                    max={PURCHASE_REASON_MAX_LENGTH}
                    onChange={(reason) => {
                      change(arrival.itemId, { reason });
                    }}
                    {...(reasonNeeded(arrival) ? { help: uw('rejectReasonPh') } : {})}
                  />
                ) : null}
              </>
            ) : (
              <TextButton
                label={uw('rejectAdd')}
                onPress={() => {
                  setReturning((now) => new Set(now).add(arrival.itemId));
                }}
                style={styles.rejectAdd}
              />
            )}
            {item.batchTracked && arrival.accepted > 0 ? (
              <View style={styles.batch}>
                <Field
                  label={uw('batchCode')}
                  value={arrival.code}
                  labelBg="#fff"
                  style={{ flex: 1, marginHorizontal: 0 }}
                  onChange={(code) => {
                    change(arrival.itemId, { code });
                  }}
                />
                <Field
                  label={uw('expiry')}
                  value={arrival.expiresOn}
                  placeholder="YYYY-MM-DD"
                  labelBg="#fff"
                  style={{ flex: 1, marginHorizontal: 0 }}
                  onChange={(expiresOn) => {
                    change(arrival.itemId, { expiresOn: expiresOn.trim() });
                  }}
                />
              </View>
            ) : null}
            {item.serialTracked && arrival.accepted > 0 ? (
              <>
                <Field
                  label={uw('imeis')}
                  value={arrival.serials}
                  multiline
                  labelBg="#fff"
                  onChange={(serials) => {
                    change(arrival.itemId, { serials });
                  }}
                />
                <T size={12.5} color={color.onSurfaceVariant} style={styles.later}>
                  {uw('imeiLater')}
                </T>
              </>
            ) : null}
          </View>
        );
      })}
      {left > 0 ? (
        <Note kind="calm" icon="info" style={styles.note}>
          {uw('stillLeft', { n: left })}
        </Note>
      ) : null}
      {error ? (
        <Note kind="err" icon="warn" style={styles.note}>
          {error}
        </Note>
      ) : null}
      <View style={styles.buttons}>
        {left > 0 && props.manage ? (
          <Btn
            tone="outline"
            label={uw('closeShortBtn')}
            disabled={busy || !arrivalsReady(purchase, arrivals, today)}
            onPress={() => {
              // What came goes into stock first; the rest is closed short with its reason (PUR-06).
              setBusy(true);
              setError(null);
              props
                .onReceive(receiveBody(purchase, arrivals))
                .then(props.onCloseShort)
                .catch((failure: unknown) => {
                  setError(failureOf(failure).text);
                })
                .finally(() => {
                  setBusy(false);
                });
            }}
            style={{ flex: 1 }}
          />
        ) : null}
        <Btn
          label={taken > 0 ? uw('takeN', { n: taken }) : uw('recordDelivery')}
          busy={busy}
          disabled={!arrivalsReady(purchase, arrivals, today)}
          onPress={() => {
            setBusy(true);
            setError(null);
            props
              .onReceive(receiveBody(purchase, arrivals))
              .catch((failure: unknown) => {
                setError(failureOf(failure).text);
              })
              .finally(() => {
                setBusy(false);
              });
          }}
          style={{ flex: 1.4 }}
        />
      </View>
    </Sheet>
  );
}

/** কম মালে বন্ধ করুন (PUR-06): what is outstanding dropped, its reason kept; the sheet is the confirm. */
function CloseShortSheet(props: {
  open: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}): React.JSX.Element {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Sheet open={props.open} onClose={props.onClose} title={uw('closeShort')}>
      <Field
        label={uw('closeReason')}
        value={reason}
        labelBg="#fff"
        max={200}
        onChange={setReason}
      />
      {error ? (
        <Note kind="err" icon="warn" style={styles.note}>
          {error}
        </Note>
      ) : null}
      <View style={styles.buttons}>
        <Btn
          tone="danger"
          label={uw('closeShortBtn')}
          busy={busy}
          disabled={reason.trim() === ''}
          onPress={() => {
            setBusy(true);
            props
              .onConfirm(reason.trim())
              .catch((failure: unknown) => {
                setError(failureOf(failure).text);
              })
              .finally(() => {
                setBusy(false);
              });
          }}
          style={{ flex: 1 }}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  supplier: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginHorizontal: 16,
    marginBottom: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: color.surfaceLow,
  },
  items: {
    marginHorizontal: 16,
    paddingVertical: 4,
    borderRadius: 16,
    backgroundColor: color.surfaceLow,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  divider: { height: 1, marginHorizontal: 16, backgroundColor: color.outlineVariant, opacity: 0.7 },
  addRow: { flexDirection: 'row', paddingTop: 8, paddingHorizontal: 16, paddingBottom: 10 },
  meta: { paddingHorizontal: 20, paddingTop: 10 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 8,
    paddingHorizontal: 14,
    height: 48,
    borderRadius: 24,
    backgroundColor: color.surfaceLow,
  },
  searchInput: { flex: 1, fontSize: 15, color: color.onSurface },
  pickRow: { paddingVertical: 10, paddingHorizontal: 20 },
  receiveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 8,
    paddingHorizontal: 20,
    minHeight: 56,
  },
  batch: { flexDirection: 'row', gap: 10, paddingHorizontal: 16 },
  later: { paddingHorizontal: 20, paddingBottom: 8 },
  // The sketch's `.tbtn` under an item, in from the row's own edge.
  rejectAdd: { alignSelf: 'flex-start', marginLeft: 10, marginTop: -6, marginBottom: 2 },
  note: { marginHorizontal: 16, marginBottom: 12 },
  buttons: { flexDirection: 'row', gap: 10, paddingHorizontal: 16 },
});
