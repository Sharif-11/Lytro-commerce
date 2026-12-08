import { useEffect, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { color, font } from '../../ui/theme';
import { useHub, useLoad } from '../hub-context';
import type { PickerItem, PickerProduct } from '../model';
import { count, taka } from '../rules';
import { hw } from '../words';
import { Btn, Icon, Note, Sheet, SkeletonRows, Stepper, T, Thumb } from './kit';

/** One line of an order being made or edited, with what the screens show of it. */
export interface DraftLine {
  variantId: string;
  quantity: number;
  productName: string;
  label: string;
  price: string;
  image: string | null;
}

/** A product the app can add by itself: one plain variant pick, no combo parts, add-ons or questions (C-38 is the web's). */
function simple(product: PickerProduct): boolean {
  return (
    product.parts.length === 0 &&
    product.asked.length === 0 &&
    product.modifierGroups.every((group) => group.minSelect === 0)
  );
}

const priceOf = (item: PickerItem): string =>
  item.minPrice === item.maxPrice ? taka(item.minPrice) : `${taka(item.minPrice)}+`;

function useSearch(search: string) {
  const hub = useHub();
  const [typed, setTyped] = useState(search);
  useEffect(() => {
    const wait = setTimeout(() => {
      setTyped(search);
    }, 300);
    return () => {
      clearTimeout(wait);
    };
  }, [search]);
  return useLoad(() => hub.api.picker(typed), [typed]);
}

/** The sketch's search pill (C-26, C-36). */
function SearchPill(props: {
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
        style={styles.searchInput}
      />
    </View>
  );
}

/** C-26: the products as a two-column grid; the chosen ones ringed. A tap asks which variant (C-37). */
export function ProductGrid(props: {
  chosen: readonly DraftLine[];
  onAdd: (line: DraftLine) => void;
}): React.JSX.Element {
  const [search, setSearch] = useState('');
  const found = useSearch(search);
  const [picking, setPicking] = useState<PickerItem | null>(null);
  const chosenNames = new Set(props.chosen.map((line) => line.productName));
  return (
    <View style={{ flex: 1 }}>
      <SearchPill value={search} onChange={setSearch} placeholder={hw('findProduct')} />
      <FlatList
        data={found.data?.products ?? []}
        numColumns={2}
        keyExtractor={(item) => item.id}
        columnWrapperStyle={{ gap: 10 }}
        contentContainerStyle={styles.grid}
        ListEmptyComponent={
          found.loading ? (
            <SkeletonRows rows={2} />
          ) : (
            <T
              size={14}
              color={color.onSurfaceVariant}
              style={{ textAlign: 'center', paddingTop: 24 }}
            >
              {hw('noProducts')}
            </T>
          )
        }
        renderItem={({ item }) => {
          const on = chosenNames.has(item.name);
          return (
            <Pressable
              style={[styles.card, on && styles.cardOn]}
              onPress={() => {
                setPicking(item);
              }}
            >
              <Thumb uri={item.image} size={146} radius={12} />
              <T size={13.5} weight={600} lines={1} style={{ marginTop: 6, marginHorizontal: 4 }}>
                {item.name}
              </T>
              <T size={13.5} style={{ marginHorizontal: 4, marginBottom: 4 }}>
                {priceOf(item)}
              </T>
              {on ? (
                <View style={styles.tick}>
                  <Icon name="check" size={16} color="#fff" />
                </View>
              ) : null}
            </Pressable>
          );
        }}
      />
      <VariantSheet
        product={picking}
        onClose={() => {
          setPicking(null);
        }}
        onAdd={(line) => {
          setPicking(null);
          props.onAdd(line);
        }}
      />
    </View>
  );
}

/** C-36: add an item from the order's edit page, by name or SKU. */
export function AddItemSheet(props: {
  open: boolean;
  onClose: () => void;
  onAdd: (line: DraftLine) => void;
}): React.JSX.Element {
  const [search, setSearch] = useState('');
  const found = useSearch(search);
  const [picking, setPicking] = useState<PickerItem | null>(null);
  return (
    <>
      <Sheet open={props.open && picking === null} onClose={props.onClose} title={hw('addItem')}>
        <SearchPill value={search} onChange={setSearch} placeholder={hw('searchProduct')} />
        <ScrollView style={{ maxHeight: 380 }} keyboardShouldPersistTaps="handled">
          {found.loading && !found.data ? <SkeletonRows rows={3} /> : null}
          {(found.data?.products ?? []).map((item) => (
            <Pressable
              key={item.id}
              style={styles.row}
              onPress={() => {
                setPicking(item);
              }}
            >
              <Thumb uri={item.image} size={52} radius={12} />
              <View style={{ flex: 1 }}>
                <T size={15} weight={600}>
                  {item.name}
                </T>
                <T size={12.5} color={color.onSurfaceVariant}>
                  {item.variantCount > 1
                    ? hw('variantsN', { n: item.variantCount })
                    : item.available !== null
                      ? hw('leftN', { n: count(item.available) })
                      : ''}
                </T>
              </View>
              <T size={14} weight={700}>
                {priceOf(item)}
              </T>
            </Pressable>
          ))}
        </ScrollView>
      </Sheet>
      <VariantSheet
        product={picking}
        onClose={() => {
          setPicking(null);
        }}
        onAdd={(line) => {
          setPicking(null);
          props.onAdd(line);
        }}
      />
    </>
  );
}

/** C-37: which one (each variant with its stock; out of stock greyed) and how many. */
function VariantSheet(props: {
  product: PickerItem | null;
  onClose: () => void;
  onAdd: (line: DraftLine) => void;
}): React.JSX.Element {
  const hub = useHub();
  const id = props.product?.id ?? null;
  const loaded = useLoad(() => (id ? hub.api.pickerProduct(id) : Promise.resolve(null)), [id]);
  const product = loaded.data;
  const [variant, setVariant] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  useEffect(() => {
    setVariant(null);
    setQuantity(1);
  }, [id]);
  const variants = product?.variants ?? [];
  const inStock = (available: string | null): boolean => available === null || count(available) > 0;
  const chosen =
    variants.find((each) => each.variantId === variant) ??
    (variants.length === 1 ? variants[0] : undefined);
  return (
    <Sheet
      open={props.product !== null}
      onClose={props.onClose}
      title={hw('whichOne')}
      sub={props.product ? `${props.product.name} · ${priceOf(props.product)}` : ''}
      scroll
    >
      {loaded.loading && !product ? <SkeletonRows rows={2} /> : null}
      {product && !simple(product) ? (
        <Note kind="info">{hw('comboOnWeb')}</Note>
      ) : (
        <View style={styles.variants}>
          {variants.map((each) => {
            const on = chosen?.variantId === each.variantId;
            const out = !inStock(each.available);
            return (
              <Pressable
                key={each.variantId}
                disabled={out}
                onPress={() => {
                  setVariant(each.variantId);
                }}
                style={[styles.variant, on && styles.cardOn, out && { opacity: 0.5 }]}
              >
                <Thumb uri={each.image ?? props.product?.image} size={92} radius={10} />
                <T size={13} weight={600} lines={2} style={{ marginTop: 4 }}>
                  {each.label}
                </T>
                <T size={12} color={out ? '#7a1a12' : color.onSurfaceVariant}>
                  {out
                    ? hw('outOfStock')
                    : each.available === null
                      ? taka(each.price)
                      : hw('leftN', { n: count(each.available) })}
                </T>
              </Pressable>
            );
          })}
        </View>
      )}
      {product && simple(product) ? (
        <>
          <View style={styles.qty}>
            <T size={14} weight={600}>
              {hw('howMany')}
            </T>
            <Stepper value={quantity} onChange={setQuantity} />
          </View>
          <View style={{ paddingHorizontal: 16 }}>
            <Btn
              label={hw('addToOrder')}
              disabled={chosen === undefined}
              onPress={() => {
                if (!chosen || !props.product) return;
                props.onAdd({
                  variantId: chosen.variantId,
                  quantity,
                  productName: props.product.name,
                  label: chosen.label,
                  price: chosen.price,
                  image: chosen.image ?? props.product.image,
                });
              }}
            />
          </View>
        </>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  search: {
    marginTop: 12,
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
    fontSize: 14,
    color: color.onSurface,
    padding: 0,
  },
  grid: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    gap: 10,
    backgroundColor: color.surfaceLow,
    flexGrow: 1,
    paddingBottom: 140,
  },
  card: { flex: 1, borderRadius: 16, backgroundColor: '#fff', padding: 6, elevation: 1 },
  cardOn: { borderWidth: 2.5, borderColor: color.primary, padding: 3.5 },
  tick: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: color.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 16,
  },
  variants: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  variant: { width: 104, borderRadius: 14, padding: 6, backgroundColor: '#fff', elevation: 1 },
  qty: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
});
