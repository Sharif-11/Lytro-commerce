import {
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color } from '../../ui/theme';
import type { LineInput, OrderEdit } from '../hub-api';
import { failureOf, useHub, useLoad, type Failure, type RootParams } from '../hub-context';
import { ErrorNote, LoadFailed } from '../ui/failure';
import type { Order } from '../model';
import { choicesOf, count, lineDetail, taka } from '../rules';
import { Field } from '../ui/field';
import { AppBar, Btn, Note, SkeletonRows, Stepper, T, Thumb } from '../ui/kit';
import { AddItemSheet, type DraftLine } from '../ui/product-picker';
import { hw } from '../words';

interface EditLine {
  /** The order's line it was, or null for one added here. */
  id: string | null;
  variantId: string;
  quantity: number;
  productName: string;
  detail: string;
  unitPrice: string;
  itemDiscount: string;
  image: string | null;
}

/** A line the app can send back whole: no add-ons, combo parts or answers (those stay with the web's editor). */
const plain = (order: Order): boolean =>
  order.items.every(
    (item) =>
      item.variantId !== null &&
      item.modifiers.length === 0 &&
      item.components.length === 0 &&
      item.captured.length === 0,
  );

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
        variantId: item.variantId ?? '',
        quantity: count(item.quantity),
        productName: item.productName,
        detail: lineDetail(item).replace(/ · × \d+(\.\d+)?$/, ''),
        unitPrice: item.unitPrice,
        itemDiscount: item.itemDiscount,
        image: item.thumbnail?.url ?? null,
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
  const itemsEditable = !can.editsBooked && plain(order);
  const total =
    lines.reduce(
      (sum, line) => sum + count(line.unitPrice) * line.quantity - count(line.itemDiscount),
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
      const items: LineInput[] = lines.map((line) =>
        line.id === null
          ? { variantId: line.variantId, quantity: line.quantity }
          : {
              variantId: line.variantId,
              quantity: line.quantity,
              unitPrice: count(line.unitPrice),
              ...(count(line.itemDiscount) > 0 ? { itemDiscount: count(line.itemDiscount) } : {}),
            },
      );
      const before = order.items
        .map((item) => `${item.variantId ?? ''}:${String(count(item.quantity))}`)
        .join(',');
      const after = lines.map((line) => `${line.variantId}:${String(line.quantity)}`).join(',');
      if (before !== after) edit.items = items;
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
                <Thumb uri={line.image} size={56} radius={12} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T size={15} weight={600}>
                    {line.productName}
                  </T>
                  <T size={12.5} color={color.onSurfaceVariant}>
                    {line.detail}
                  </T>
                  <T size={14} weight={600}>
                    {taka(line.unitPrice)}
                  </T>
                </View>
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
        {!itemsEditable ? (
          <Note kind="calm" style={{ marginTop: 12 }}>
            {hw('comboOnWeb')}
          </Note>
        ) : null}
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
          setLines([
            ...lines,
            {
              id: null,
              variantId: line.variantId,
              quantity: line.quantity,
              productName: line.productName,
              detail: line.label,
              unitPrice: line.price,
              itemDiscount: '0',
              image: line.image,
            },
          ]);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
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
