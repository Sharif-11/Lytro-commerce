import {
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color } from '../../ui/theme';
import type { OrderEdit } from '../hub-api';
import { failureOf, useHub, useLoad, type Failure, type RootParams } from '../hub-context';
import { ErrorNote, LoadFailed } from '../ui/failure';
import type { DraftLine } from '../model';
import { addOnsLine } from '../item-chips';
import { amountOf, choicesOf, count, editedItems, lineDetail, taka, type EditLine } from '../rules';
import { Field } from '../ui/field';
import {
  AppBar,
  Btn,
  Chip,
  Icon,
  MenuRow,
  Sheet,
  SkeletonRows,
  Stepper,
  T,
  Thumb,
} from '../ui/kit';
import { AddItemSheet, VariantSheet } from '../ui/product-picker';
import { hw } from '../words';

/**
 * C-35…C-37: the customer's phone, name and address, and the items (until it ships). A booked order changes only the
 * customer's details (ORD-11). Only what changed is sent; the items whole when any line changed.
 */
export function EditOrderScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<NavigationProp<RootParams>>();
  const route = useRoute<RouteProp<RootParams, 'EditOrder'>>();
  const insets = useSafeAreaInsets();
  const loaded = useLoad(() => hub.api.order(route.params.id), [route.params.id]);
  const order = loaded.data;
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [lines, setLines] = useState<EditLine[]>([]);
  const [adding, setAdding] = useState(false);
  const [details, setDetails] = useState<number | null>(null);
  const [pricing, setPricing] = useState<number | null>(null);
  const [swapping, setSwapping] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<Failure | null>(null);

  useEffect(() => {
    if (!order) return;
    setPhone(order.customerPhone ?? '');
    setName(order.customerName ?? '');
    setAddress(order.deliveryAddress ?? '');
    setLines(
      order.items.map((item) => ({
        id: item.id,
        productId: item.productId,
        variantId: item.variantId ?? '',
        quantity: count(item.quantity),
        productName: item.productName,
        detail: lineDetail(item, false).replace(/ · × \d+(\.\d+)?$/, ''),
        addOns: item.modifiers.map((modifier) => ({
          name: modifier.optionName,
          price: modifier.priceChange ?? '0',
        })),
        values: item.attributes
          .filter((attribute) => attribute.variantDefining || attribute.design === true)
          .map((attribute) => `${attribute.name} ${attribute.value}`.trim()),
        unitPrice: item.unitPrice,
        itemDiscount: item.itemDiscount,
        image: item.thumbnail?.url ?? null,
        byHand: null,
        draft: null,
      })),
    );
  }, [order]);

  if (!order) {
    return (
      <View style={styles.screen}>
        <AppBar
          title={hw('editTitle')}
          onBack={() => {
            navigation.goBack();
          }}
        />
        {loaded.error ? (
          <LoadFailed
            title={hw('orderDidntLoad')}
            failure={failureOf(loaded.error)}
            onRetry={loaded.reload}
          />
        ) : (
          <SkeletonRows rows={3} />
        )}
      </View>
    );
  }

  const can = choicesOf(order, hub.viewer);
  const swapLine = swapping === null ? undefined : lines.at(swapping);
  const itemsEditable = !can.editsBooked;
  const total =
    lines.reduce(
      (sum, line) =>
        sum + count(line.byHand ?? line.unitPrice) * line.quantity - count(line.itemDiscount),
      0,
    ) +
    count(order.deliveryCharge) -
    count(order.discount);

  const save = (): void => {
    const edit: OrderEdit = {};
    if (phone.trim() !== (order.customerPhone ?? '')) edit.phone = phone.replace(/[\s-]/g, '');
    if (name.trim() !== (order.customerName ?? '')) edit.customerName = name.trim();
    if (address.trim() !== (order.deliveryAddress ?? '')) edit.deliveryAddress = address.trim();
    if (itemsEditable) {
      const items = editedItems(lines);
      const before = order.items.map((item) => ({
        lineId: item.id,
        variantId: item.variantId ?? '',
        quantity: count(item.quantity),
      }));
      if (JSON.stringify(items) !== JSON.stringify(before)) edit.items = items;
    }
    if (Object.keys(edit).length === 0) {
      navigation.goBack();
      return;
    }
    setSaving(true);
    setError(null);
    hub.api
      .update(order.id, edit)
      .then(() => {
        hub.toast(hw('savedToast'));
        hub.reloadHome();
        navigation.goBack();
      })
      .catch((failure: unknown) => {
        setError(failureOf(failure));
      })
      .finally(() => {
        setSaving(false);
      });
  };

  return (
    <View style={styles.screen}>
      <AppBar
        title={hw('editTitle')}
        onBack={() => {
          navigation.goBack();
        }}
      />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingTop: 10, paddingBottom: 120 }}
      >
        <Field
          label={hw('phone')}
          value={phone}
          keyboard="phone-pad"
          max={20}
          onChange={setPhone}
          labelBg={color.surface}
        />
        <Field label={hw('name')} value={name} onChange={setName} labelBg={color.surface} />
        <Field
          label={hw('address')}
          value={address}
          multiline
          onChange={setAddress}
          labelBg={color.surface}
        />
        <T
          size={14}
          weight={700}
          style={{ paddingTop: 2, paddingHorizontal: 16, paddingBottom: 6 }}
        >
          {hw('items')}
        </T>
        <View style={styles.items}>
          {lines.map((line, index) => (
            <View key={`${line.variantId}-${String(index)}`}>
              {index > 0 ? <View style={styles.divider} /> : null}
              <View style={styles.line}>
                <Pressable
                  disabled={!itemsEditable}
                  onPress={() => {
                    setDetails(index);
                  }}
                  style={{ flexDirection: 'row', gap: 12, alignItems: 'center', flex: 1 }}
                >
                  <Thumb uri={line.image} size={56} radius={12} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <T size={15} weight={600}>
                      {line.productName}
                    </T>
                    <T size={12.5} color={color.onSurfaceVariant}>
                      {line.detail}
                    </T>
                    {line.addOns.length > 0 ? (
                      <T size={12.5} color={color.onSurfaceVariant}>
                        {addOnsLine(line.addOns, line.quantity)}
                      </T>
                    ) : null}
                    <T size={14} weight={600}>
                      {taka(line.byHand ?? line.unitPrice)}
                    </T>
                  </View>
                </Pressable>
                {itemsEditable ? (
                  <Stepper
                    value={line.quantity}
                    min={0}
                    onChange={(quantity) => {
                      setLines(
                        quantity === 0 && lines.length > 1
                          ? lines.filter((_, at) => at !== index)
                          : lines.map((each, at) =>
                              at === index ? { ...each, quantity: Math.max(1, quantity) } : each,
                            ),
                      );
                    }}
                  />
                ) : (
                  <T size={14}>{`× ${String(line.quantity)}`}</T>
                )}
              </View>
            </View>
          ))}
          {itemsEditable ? (
            <View style={{ paddingVertical: 8, paddingHorizontal: 16, paddingBottom: 10 }}>
              <Btn
                small
                tone="outline"
                icon="add"
                label={hw('addItem')}
                onPress={() => {
                  setAdding(true);
                }}
                style={{ alignSelf: 'flex-start' }}
              />
            </View>
          ) : null}
        </View>
        <View style={styles.delivery}>
          <T size={14} color={color.onSurfaceVariant}>
            {hw('deliveryTo', { z: order.deliveryZone?.name.bn ?? order.district?.nameBn ?? '' })}
          </T>
          <T size={14}>{taka(order.deliveryCharge)}</T>
        </View>
        {error ? (
          <View style={{ marginTop: 12 }}>
            <ErrorNote failure={error} />
          </View>
        ) : null}
      </ScrollView>
      <View style={[styles.foot, { paddingBottom: 30 + Math.max(0, insets.bottom - 20) }]}>
        <View style={{ flex: 1 }}>
          <T size={12.5} color={color.onSurfaceVariant}>
            {hw('total')}
          </T>
          <T size={20} weight={700}>
            {taka(total)}
          </T>
        </View>
        <Btn label={hw('saveChanges')} busy={saving} onPress={save} />
      </View>
      <AddItemSheet
        open={adding}
        onClose={() => {
          setAdding(false);
        }}
        onAdd={(line: DraftLine) => {
          setAdding(false);
          setLines([...lines, fromDraft(line)]);
        }}
      />
      <LineSheet
        line={details === null ? null : (lines.at(details) ?? null)}
        removable={lines.length > 1}
        onClose={() => {
          setDetails(null);
        }}
        onQuantity={(quantity) => {
          setLines(lines.map((each, at) => (at === details ? { ...each, quantity } : each)));
        }}
        onPrice={() => {
          setPricing(details);
          setDetails(null);
        }}
        onVariant={() => {
          setSwapping(details);
          setDetails(null);
        }}
        onRemove={() => {
          setLines(lines.filter((_, at) => at !== details));
          setDetails(null);
        }}
      />
      <PriceSheet
        line={pricing === null ? null : (lines.at(pricing) ?? null)}
        onClose={() => {
          setPricing(null);
        }}
        onSave={(byHand) => {
          setLines(lines.map((each, at) => (at === pricing ? { ...each, byHand } : each)));
          setPricing(null);
        }}
      />
      <VariantSheet
        product={
          swapLine?.productId
            ? {
                id: swapLine.productId,
                name: swapLine.productName,
                minPrice: swapLine.unitPrice,
                maxPrice: swapLine.unitPrice,
                image: swapLine.image,
                variantCount: 0,
                available: null,
              }
            : null
        }
        onClose={() => {
          setSwapping(null);
        }}
        onAdd={(line) => {
          const kept = swapLine?.quantity ?? 1;
          setLines(
            lines.map((each, at) =>
              at === swapping ? fromDraft({ ...line, quantity: kept }) : each,
            ),
          );
          setSwapping(null);
        }}
      />
    </View>
  );
}

/** A line picked here, as the edit page lists it. */
function fromDraft(line: DraftLine): EditLine {
  return {
    id: null,
    productId: null,
    variantId: line.variantId,
    quantity: line.quantity,
    productName: line.productName,
    detail: [line.label, line.choiceText].filter(Boolean).join(' · '),
    addOns: line.addOns ?? [],
    values: line.label === '' ? [] : line.label.split(' · '),
    unitPrice: line.price,
    itemDiscount: '0',
    image: line.image,
    byHand: null,
    draft: line,
  };
}

/**
 * C-39: a line's details: its picture, values and price; how many (its stock when known); its price for this order alone
 * (C-40); another size or design (C-37, a saved line's product only); and আইটেম সরান while another line stays.
 */
export function LineSheet(props: {
  line: EditLine | null;
  removable: boolean;
  onClose: () => void;
  onQuantity: (quantity: number) => void;
  onPrice: () => void;
  onVariant: () => void;
  onRemove: () => void;
}): React.JSX.Element {
  const line = props.line;
  return (
    <Sheet open={line !== null} onClose={props.onClose}>
      {line ? (
        <>
          <View style={styles.detailHead}>
            <Thumb uri={line.image} size={84} radius={14} />
            <View style={{ flex: 1 }}>
              <T size={18} weight={700}>
                {line.productName}
              </T>
              {line.values.length > 0 ? (
                <View style={styles.valueChips}>
                  {line.values.map((value) => (
                    <Chip key={value} label={value} height={28} />
                  ))}
                </View>
              ) : null}
              <T size={16} weight={700} style={{ marginTop: 6 }}>
                {taka(line.byHand ?? line.unitPrice)}
              </T>
            </View>
          </View>
          <View style={styles.detailRow}>
            <T size={15.5} weight={500} style={{ flex: 1 }}>
              {hw('howMany')}
            </T>
            <Stepper value={line.quantity} min={1} onChange={props.onQuantity} />
          </View>
          <Pressable style={styles.detailRow} onPress={props.onPrice}>
            <View style={{ flex: 1 }}>
              <T size={15.5} weight={500}>
                {hw('linePrice')}
              </T>
              <T size={13} color={color.onSurfaceVariant}>
                {hw('linePriceD')}
              </T>
            </View>
            <Icon name="chev" size={20} />
          </Pressable>
          {line.productId !== null && line.draft === null && line.id !== null ? (
            <Pressable style={styles.detailRow} onPress={props.onVariant}>
              <T size={15.5} weight={500} style={{ flex: 1 }}>
                {hw('lineVariant')}
              </T>
              <Icon name="chev" size={20} />
            </Pressable>
          ) : null}
          {props.removable ? (
            <>
              <View style={styles.divider} />
              <MenuRow
                icon="delete-outline"
                red
                label={hw('lineRemove')}
                onPress={props.onRemove}
              />
            </>
          ) : null}
        </>
      ) : null}
    </Sheet>
  );
}

/** C-40: the price for each, by hand, for this order alone (ORD-06); what it was under it. */
export function PriceSheet(props: {
  line: EditLine | null;
  onClose: () => void;
  onSave: (byHand: string | null) => void;
}): React.JSX.Element {
  const line = props.line;
  const [typed, setTyped] = useState('');
  useEffect(() => {
    if (line) setTyped(String(count(line.byHand ?? line.unitPrice)));
  }, [line?.id, line?.variantId]);
  const amount = amountOf(typed);
  const valid = Number.isFinite(amount) && amount >= 0;
  return (
    <Sheet
      open={line !== null}
      onClose={props.onClose}
      title={hw('priceEach')}
      sub={line ? [line.productName, line.detail].filter(Boolean).join(' · ') : ''}
    >
      <Field
        label={hw('priceEach')}
        value={typed}
        onChange={setTyped}
        keyboard="decimal-pad"
        prefix="৳"
        focused
        labelBg="#fff"
        max={12}
      />
      <T
        size={13}
        color={color.onSurfaceVariant}
        style={{ paddingHorizontal: 20, paddingBottom: 14 }}
      >
        {hw('priceWas', { p: taka(line?.unitPrice ?? '0') })}
      </T>
      <View style={styles.sheetButtons}>
        <Btn tone="outline" label={hw('cancel')} onPress={props.onClose} style={{ flex: 1 }} />
        <Btn
          label={hw('save')}
          disabled={!valid}
          onPress={() => {
            if (!line) return;
            props.onSave(amount === count(line.unitPrice) ? null : amount.toFixed(2));
          }}
          style={{ flex: 1.5 }}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  detailHead: {
    flexDirection: 'row',
    gap: 14,
    paddingTop: 6,
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  valueChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 56,
    paddingVertical: 6,
    paddingHorizontal: 20,
  },
  sheetButtons: { flexDirection: 'row', gap: 10, paddingHorizontal: 16 },
  screen: { flex: 1, backgroundColor: color.surface },
  items: {
    marginHorizontal: 16,
    borderRadius: 16,
    backgroundColor: color.surfaceLow,
    paddingVertical: 4,
  },
  line: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  divider: { height: 1, backgroundColor: color.outlineVariant, marginHorizontal: 16, opacity: 0.7 },
  delivery: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 12,
    paddingHorizontal: 20,
  },
  foot: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 12,
    paddingHorizontal: 16,
    backgroundColor: color.surfaceContainer,
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
});
