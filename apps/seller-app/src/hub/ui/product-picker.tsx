import { useEffect, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { color, font } from '../../ui/theme';
import { useHub, useLoad } from '../hub-context';
import type { DraftLine, PickerItem, PickerProduct } from '../model';
import {
  addOnPrice,
  answerFits,
  choicesReady,
  count,
  modifierDefaults,
  taka,
  toggleOption,
} from '../rules';
import { withUnit } from '../../stock/words';
import { hw } from '../words';
import { CheckBox } from './dialog';
import { Field } from './field';
import { Btn, Chip, Icon, Sheet, SkeletonRows, Stepper, T, Thumb } from './kit';

export type { DraftLine } from '../model';

/** A product that asks more than its variant (C-38): a combo's choice parts, add-ons, or questions. */
function asks(product: PickerProduct): boolean {
  return (
    product.parts.some((part) => part.variants.length > 1) ||
    product.modifierGroups.length > 0 ||
    product.asked.length > 0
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

/** Item 18: what is left, with its unit when the server says it ("5 পিস আছে"), else as before ("5টি আছে"). */
function leftLine(n: number, unit: string | undefined): string {
  return unit ? hw('leftOf', { n: withUnit(n, unit) }) : hw('leftN', { n });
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
                      ? leftLine(count(item.available), item.stockUnit)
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
export function VariantSheet(props: {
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
  const [choosing, setChoosing] = useState(false);
  useEffect(() => {
    setVariant(null);
    setQuantity(1);
    setChoosing(false);
  }, [id]);
  const variants = product?.variants ?? [];
  const inStock = (available: string | null): boolean => available === null || count(available) > 0;
  const chosen =
    variants.find((each) => each.variantId === variant) ??
    (variants.length === 1 ? variants[0] : undefined);
  // C-38: a product that asks more goes on to its choices, straight away when it has one variant.
  if (product && chosen && asks(product) && (choosing || variants.length === 1)) {
    return (
      <ChoicesSheet
        product={product}
        variant={chosen}
        onClose={props.onClose}
        onAdd={props.onAdd}
      />
    );
  }
  return (
    <Sheet
      open={props.product !== null}
      onClose={props.onClose}
      title={hw('whichOne')}
      sub={props.product ? `${props.product.name} · ${priceOf(props.product)}` : ''}
      scroll
    >
      {loaded.loading && !product ? <SkeletonRows rows={2} /> : null}
      {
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
                      : leftLine(count(each.available), props.product?.stockUnit)}
                </T>
              </Pressable>
            );
          })}
        </View>
      }
      {product && asks(product) ? (
        <View style={{ paddingHorizontal: 16 }}>
          <Btn
            label={hw('next2')}
            disabled={chosen === undefined}
            onPress={() => {
              setChoosing(true);
            }}
          />
        </View>
      ) : product ? (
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

/** What a choice part's variant is called on a chip: its options, or its product's name. */
const partLabel = (each: PickerProduct['parts'][number]['variants'][number]): string =>
  each.label || each.productName;

/**
 * C-38: a combo's sizes and add-ons (the web's ChoicesSheet, CMB-03, MNU-02, ATR-08). A variant for each unit of each
 * choice part (লাগবেই), out-of-stock ones greyed; each add-on group as chips when one is picked, ticks when more may be,
 * a required one marked; what the product asks. Added once every unit is chosen and each group has what it needs.
 */
export function ChoicesSheet(props: {
  product: PickerProduct;
  variant: PickerProduct['variants'][number];
  onClose: () => void;
  onAdd: (line: DraftLine) => void;
  preset?: { units: Record<number, (string | null)[]>; picked: Record<string, string[]> };
}): React.JSX.Element {
  const { product, variant } = props;
  const choiceParts = product.parts.filter((part) => part.variants.length > 1);
  const fixed = product.parts.filter((part) => part.variants.length === 1);
  const [units, setUnits] = useState<Record<number, (string | null)[]>>(
    () =>
      props.preset?.units ??
      Object.fromEntries(
        choiceParts.map((part) => [
          part.position,
          Array.from({ length: Math.max(1, count(part.quantity)) }, () => null),
        ]),
      ),
  );
  const [picked, setPicked] = useState<Record<string, string[]>>(
    () => props.preset?.picked ?? modifierDefaults(product.modifierGroups),
  );
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const plus = addOnPrice(product.modifierGroups, picked);
  const price = count(variant.price) + plus;
  const ready = choicesReady(product, units, picked, answers);
  const fixedText = fixed.flatMap((part) => part.variants.map(partLabel)).join(', ');
  const add = (): void => {
    const chosenOptions = product.modifierGroups.flatMap((group) =>
      (picked[group.id] ?? []).flatMap((id) => {
        const option = group.options.find((each) => each.id === id);
        return option ? [option] : [];
      }),
    );
    const partText = choiceParts.flatMap((part) =>
      (units[part.position] ?? []).flatMap((id) => {
        const each = part.variants.find((one) => one.variantId === id);
        return each ? [partLabel(each)] : [];
      }),
    );
    const captured = product.asked.flatMap((each) => {
      const value = (answers[each.attributeId] ?? '').trim();
      return value === '' ? [] : [{ attributeId: each.attributeId, value }];
    });
    props.onAdd({
      variantId: variant.variantId,
      quantity: 1,
      productName: product.name,
      label: variant.label,
      price: price.toFixed(2),
      image: variant.image,
      ...(choiceParts.length > 0
        ? {
            choices: choiceParts.map((part) => ({
              part: part.position,
              variantIds: (units[part.position] ?? []).flatMap((each) => (each ? [each] : [])),
            })),
          }
        : {}),
      ...(product.modifierGroups.length > 0
        ? {
            modifiers: product.modifierGroups.map((group) => ({
              groupId: group.id,
              optionIds: picked[group.id] ?? [],
            })),
          }
        : {}),
      ...(captured.length > 0 ? { captured } : {}),
      choiceText: partText.join(', '),
      // ADDON-QUANTITY-DESIGN: kept as rows, so the line says them with its count as it changes.
      ...(chosenOptions.length > 0
        ? {
            addOns: chosenOptions.map((option) => ({
              name: option.name,
              price: option.priceChange,
            })),
          }
        : {}),
    });
  };
  const tag = (
    <View style={styles.required}>
      <T size={12} weight={700} color="#7a1a12" line={1.3}>
        {hw('required')}
      </T>
    </View>
  );
  return (
    <Sheet
      open
      onClose={props.onClose}
      title={[product.name, variant.label].filter(Boolean).join(' · ')}
      sub={[fixed.length > 0 ? hw('comboFixed', { i: fixedText }) : null, taka(variant.price)]
        .filter(Boolean)
        .join(' · ')}
      scroll
    >
      {choiceParts.map((part) => (
        <View key={`part-${String(part.position)}`}>
          <View style={styles.heading}>
            <T size={14} weight={700}>
              {hw('pickEach', { p: part.variants[0]?.productName ?? '' })}
            </T>
            {tag}
          </View>
          {(units[part.position] ?? []).map((unit, index) => (
            <View key={String(index)} style={styles.chips}>
              {(units[part.position] ?? []).length > 1 ? (
                <T size={14} color={color.onSurfaceVariant} style={{ alignSelf: 'center' }}>
                  {`${String(index + 1)}.`}
                </T>
              ) : null}
              {part.variants.map((each) => {
                const gone =
                  !each.onSale || (each.available !== null && count(each.available) <= 0);
                return (
                  <Chip
                    key={each.variantId}
                    height={34}
                    label={gone ? `${partLabel(each)} · ${hw('outOfStock')}` : partLabel(each)}
                    on={unit === each.variantId}
                    disabled={gone}
                    onPress={() => {
                      const next = [...(units[part.position] ?? [])];
                      next[index] = each.variantId;
                      setUnits({ ...units, [part.position]: next });
                    }}
                  />
                );
              })}
            </View>
          ))}
        </View>
      ))}
      {product.modifierGroups.map((group) => {
        const chosen = picked[group.id] ?? [];
        return (
          <View key={group.id}>
            <View style={styles.heading}>
              <T size={14} weight={700}>
                {group.name}
              </T>
              {group.minSelect > 0 ? (
                tag
              ) : group.maxSelect > 1 ? (
                <T size={12.5} weight={500} color={color.onSurfaceVariant}>
                  {`· ${hw('upTo', { n: group.maxSelect })}`}
                </T>
              ) : null}
            </View>
            {group.minSelect >= 1 && group.maxSelect === 1 ? (
              <View style={styles.chips}>
                {group.options.map((option) => (
                  <Chip
                    key={option.id}
                    height={34}
                    label={
                      count(option.priceChange) === 0
                        ? option.name
                        : `${option.name} +${taka(option.priceChange)}`
                    }
                    on={chosen.includes(option.id)}
                    onPress={() => {
                      setPicked({ ...picked, [group.id]: toggleOption(group, chosen, option.id) });
                    }}
                  />
                ))}
              </View>
            ) : (
              <View style={{ paddingBottom: 6 }}>
                {group.options.map((option) => {
                  const on = chosen.includes(option.id);
                  const full = !on && group.maxSelect > 1 && chosen.length >= group.maxSelect;
                  return (
                    <Pressable
                      key={option.id}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: on, disabled: full }}
                      disabled={full}
                      onPress={() => {
                        setPicked({
                          ...picked,
                          [group.id]: toggleOption(group, chosen, option.id),
                        });
                      }}
                      style={[styles.option, full ? { opacity: 0.45 } : null]}
                    >
                      <CheckBox on={on} />
                      <T size={15} style={{ flex: 1 }}>
                        {option.name}
                      </T>
                      {count(option.priceChange) === 0 ? null : (
                        <T size={14}>{`+${taka(option.priceChange)}`}</T>
                      )}
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>
        );
      })}
      {product.asked.map((each) => (
        <Field
          key={each.attributeId}
          label={each.name}
          value={answers[each.attributeId] ?? ''}
          onChange={(text) => {
            setAnswers({ ...answers, [each.attributeId]: text });
          }}
          keyboard={each.dataType === 'number_with_unit' ? 'decimal-pad' : undefined}
          help={
            answerFits(each, answers[each.attributeId] ?? '') ? hw('askedHelp') : hw('askedNumber')
          }
          labelBg="#fff"
          max={200}
        />
      ))}
      <View style={{ paddingHorizontal: 16, paddingTop: 4 }}>
        <Btn label={hw('addToOrderAt', { a: taka(price) })} disabled={!ready} onPress={add} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
    paddingHorizontal: 20,
    paddingBottom: 6,
  },
  required: {
    backgroundColor: '#ffdad6',
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 1,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    paddingHorizontal: 20,
  },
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
