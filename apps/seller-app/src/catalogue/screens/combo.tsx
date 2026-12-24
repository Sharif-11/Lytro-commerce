import {
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { failureOf, useHub, useLoad, type RootParams } from '../../hub/hub-context';
import { Field } from '../../hub/ui/field';
import { allows, taka } from '../../hub/rules';
import { AppBar, Btn, Icon, Note, Sheet, SkeletonRows, Stepper, T, Thumb } from '../../hub/ui/kit';
import type { PickerItem } from '../../hub/model';
import { color, font } from '../../ui/theme';
import type { ComboQuote } from '../model';
import { PRICE } from '../rules';
import { FootBar } from '../ui';
import { cw } from '../words';
import { NoPermission } from './product-form';
import { limitGoOf, useLimitAsk } from '../../over-quota/limit-ask';

type Nav = NavigationProp<RootParams>;

/** CMB-01: one part as the editor holds it: its product, how many in each combo, the variants it may be. */
export interface ComboPart {
  productId: string;
  name: string;
  image: string | null;
  price: string;
  quantity: number;
  variants: { variantId: string; label: string }[];
}

/** POST /products/combo-quote's and a save's parts (CMB-01). */
export const partsBody = (parts: readonly ComboPart[]) =>
  parts.map((part) => ({
    quantity: part.quantity,
    variantIds: part.variants.map((variant) => variant.variantId),
  }));

/**
 * D-17: a combo pack: its name and price, what goes inside (each product, how many, the sizes the shopper may pick), what
 * the parts come to apart and what the shopper saves, and how many can be made now -- its stock is its parts'.
 */
export function ComboScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteProp<RootParams, 'Combo'>>();
  const id = route.params?.id ?? null;
  const saved = useLoad(() => (id ? hub.catalogue.product(id) : Promise.resolve(null)), [id]);
  if (!allows(hub.viewer, 'products:manage'))
    return (
      <NoPermission
        onOk={() => {
          navigation.goBack();
        }}
      />
    );
  if (id && !saved.data) {
    return (
      <View style={styles.screen}>
        <AppBar
          title={cw('editCombo')}
          onBack={() => {
            navigation.goBack();
          }}
        />
        {saved.error ? (
          <Note kind="err" icon="warn">
            {failureOf(saved.error).text}
          </Note>
        ) : (
          <SkeletonRows rows={3} />
        )}
      </View>
    );
  }
  const product = saved.data;
  return (
    <ComboForm
      id={id}
      initial={{
        name: product?.name ?? '',
        price: product ? String(Number(product.basePrice)) : '',
        parts:
          product?.parts.map((part) => ({
            productId: part.variants[0]?.productId ?? '',
            name: part.variants[0]?.productName ?? '',
            image: null,
            price: '',
            quantity: Number(part.quantity),
            variants: part.variants.map((each) => ({
              variantId: each.variantId,
              label: each.label,
            })),
          })) ?? [],
      }}
      onDone={() => {
        navigation.goBack();
      }}
    />
  );
}

function ComboForm(props: {
  id: string | null;
  initial: { name: string; price: string; parts: ComboPart[] };
  onDone: () => void;
}): React.JSX.Element {
  const hub = useHub();
  // OQ-P3: a combo is a product; past the plan's products it reaches the same sheet.
  const limits = useLimitAsk(limitGoOf(useNavigation<Nav>()));
  const [name, setName] = useState(props.initial.name);
  const [price, setPrice] = useState(props.initial.price);
  const [parts, setParts] = useState<ComboPart[]>(props.initial.parts);
  const [quote, setQuote] = useState<ComboQuote | null>(null);
  const [picking, setPicking] = useState(false);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);

  // What the parts come to, asked again a moment after each change (Slice 4.8c).
  useEffect(() => {
    if (parts.length === 0) {
      setQuote(null);
      return undefined;
    }
    const wait = setTimeout(() => {
      const typed = price.trim();
      hub.catalogue
        .comboQuote({
          parts: partsBody(parts),
          ...(PRICE.test(typed) ? { basePrice: Number(typed) } : {}),
        })
        .then(setQuote)
        .catch(() => undefined);
    }, 400);
    return () => {
      clearTimeout(wait);
    };
  }, [hub.catalogue, parts, price]);

  const problems = {
    name: tried && name.trim() === '' ? cw('errName') : undefined,
    price:
      tried && price.trim() === ''
        ? cw('errPrice')
        : tried && !PRICE.test(price.trim())
          ? cw('errNotAPrice')
          : undefined,
    parts: tried && parts.length === 0 ? cw('comboNeedPart') : undefined,
  };
  const save = (): void => {
    setTried(true);
    if (name.trim() === '' || !PRICE.test(price.trim()) || parts.length === 0) return;
    setSaving(true);
    const body = { name: name.trim(), basePrice: Number(price.trim()), parts: partsBody(parts) };
    const request = props.id
      ? hub.catalogue.patch(props.id, body)
      : limits.run(
          (yes) =>
            hub.catalogue.create(
              {
                ...body,
                kind: 'combo',
                description: null,
                categoryIds: [],
                primaryCategoryId: null,
                active: true,
              },
              yes,
            ),
          { owner: 'product' },
        );
    request
      .then((made) => {
        if (made === null) return;
        hub.toast(cw('comboSaved', { name: made.name }));
        hub.reloadHome();
        props.onDone();
      })
      .catch((error: unknown) => {
        hub.toast(failureOf(error).text);
      })
      .finally(() => {
        setSaving(false);
      });
  };

  return (
    <View style={styles.screen}>
      <ComboBody
        title={props.id ? cw('editCombo') : cw('newCombo')}
        name={name}
        price={price}
        parts={parts}
        quote={quote}
        problems={problems}
        saving={saving}
        onBack={props.onDone}
        onName={setName}
        onPrice={setPrice}
        onQuantity={(at, quantity) => {
          setParts((before) =>
            before.map((part, index) => (index === at ? { ...part, quantity } : part)),
          );
        }}
        onRemove={(at) => {
          setParts((before) => before.filter((_, index) => index !== at));
        }}
        onAdd={() => {
          setPicking(true);
        }}
        onSave={save}
      />
      <PartPicker
        open={picking}
        onClose={() => {
          setPicking(false);
        }}
        onPick={(part) => {
          setParts((before) => [...before, part]);
          setPicking(false);
        }}
      />
      {limits.element}
    </View>
  );
}

/** D-17 as drawn. */
export function ComboBody(props: {
  title: string;
  name: string;
  price: string;
  parts: readonly ComboPart[];
  quote: ComboQuote | null;
  problems: Partial<Record<'name' | 'price' | 'parts', string>>;
  saving: boolean;
  onBack: () => void;
  onName: (name: string) => void;
  onPrice: (price: string) => void;
  onQuantity: (at: number, quantity: number) => void;
  onRemove: (at: number) => void;
  onAdd: () => void;
  onSave: () => void;
}): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const { quote } = props;
  return (
    <View style={{ flex: 1 }}>
      <AppBar
        title={props.title}
        onBack={props.onBack}
        actions={[{ icon: 'close', label: 'close', onPress: props.onBack }]}
      />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 100 + insets.bottom }}
      >
        <Field
          label={cw('name')}
          value={props.name}
          onChange={props.onName}
          placeholder={cw('comboNamePh')}
          labelBg={color.surface}
          error={props.problems.name}
          max={200}
        />
        <Field
          label={cw('comboPrice')}
          value={props.price}
          onChange={props.onPrice}
          keyboard="decimal-pad"
          prefix="৳"
          labelBg={color.surface}
          error={props.problems.price}
          max={12}
        />
        {quote ? (
          <T
            size={13}
            color={color.onSurfaceVariant}
            style={{ paddingHorizontal: 20, paddingBottom: 4 }}
          >
            {quote.saving !== null && Number(quote.saving) > 0
              ? cw('comboApart', { apart: taka(quote.partsValue), saves: taka(quote.saving) })
              : cw('comboApartOnly', { apart: taka(quote.partsValue) })}
          </T>
        ) : null}
        <T
          size={14}
          weight={700}
          style={{ paddingTop: 8, paddingHorizontal: 20, paddingBottom: 4 }}
        >
          {cw('comboInside')}
        </T>
        <View style={styles.card}>
          {props.parts.map((part, index) => (
            <View key={`${part.productId}-${String(index)}`}>
              {index > 0 ? <View style={styles.divider} /> : null}
              <View style={styles.line}>
                <Thumb uri={part.image} size={56} radius={12} />
                <Pressable
                  style={{ flex: 1, minWidth: 0 }}
                  onLongPress={() => {
                    props.onRemove(index);
                  }}
                >
                  <T size={15} weight={600} lines={1}>
                    {part.name}
                  </T>
                  <T size={12.5} color={color.onSurfaceVariant} lines={1}>
                    {part.variants.length > 1 ? cw('comboChoose') : cw('comboOne')}
                  </T>
                  {part.price !== '' ? (
                    <T size={14} weight={600}>
                      {taka(part.price)}
                    </T>
                  ) : null}
                </Pressable>
                <Stepper
                  value={part.quantity}
                  onChange={(quantity) => {
                    if (quantity <= 20) props.onQuantity(index, quantity);
                  }}
                />
              </View>
            </View>
          ))}
          <View style={{ paddingTop: 8, paddingHorizontal: 16, paddingBottom: 10 }}>
            <Btn
              small
              tone="outline"
              icon="add"
              label={cw('comboAdd')}
              style={{ alignSelf: 'flex-start' }}
              onPress={props.onAdd}
            />
          </View>
        </View>
        {props.problems.parts ? (
          <T size={12.5} color={color.error} style={{ paddingTop: 8, paddingHorizontal: 20 }}>
            {props.problems.parts}
          </T>
        ) : null}
        {props.parts.length > 0 ? (
          <T
            size={13}
            color={color.onSurfaceVariant}
            style={{ paddingTop: 10, paddingHorizontal: 20 }}
          >
            {quote?.canMake !== null && quote?.canMake !== undefined
              ? cw('comboCanMake', { n: quote.canMake })
              : cw('comboAnyMake')}
          </T>
        ) : null}
      </ScrollView>
      <FootBar>
        <Btn label={cw('save')} busy={props.saving} style={{ flex: 1 }} onPress={props.onSave} />
      </FootBar>
    </View>
  );
}

/** Add an item: the shop's products found by name (New order's picker), then its variants, all of them ticked. */
function PartPicker(props: {
  open: boolean;
  onClose: () => void;
  onPick: (part: ComboPart) => void;
}): React.JSX.Element {
  const hub = useHub();
  const [typed, setTyped] = useState('');
  const [found, setFound] = useState<PickerItem[]>([]);
  useEffect(() => {
    if (!props.open) return undefined;
    const wait = setTimeout(() => {
      hub.api
        .picker(typed)
        .then((page) => {
          setFound(page.products);
        })
        .catch(() => undefined);
    }, 300);
    return () => {
      clearTimeout(wait);
    };
  }, [hub.api, typed, props.open]);
  const choose = (item: PickerItem): void => {
    hub.api
      .pickerProduct(item.id)
      .then((product) => {
        if (product.kind === 'combo') {
          hub.toast(cw('comboNoCombo'));
          return;
        }
        props.onPick({
          productId: product.id,
          name: product.name,
          image: item.image,
          price: item.minPrice,
          quantity: 1,
          variants: product.variants.map((variant) => ({
            variantId: variant.variantId,
            label: variant.label,
          })),
        });
      })
      .catch((error: unknown) => {
        hub.toast(failureOf(error).text);
      });
  };
  return (
    <Sheet open={props.open} onClose={props.onClose} title={cw('comboPick')}>
      <View style={styles.search}>
        <Icon name="search" size={20} />
        <TextInput
          value={typed}
          onChangeText={setTyped}
          placeholder={cw('search')}
          placeholderTextColor={color.onSurfaceVariant}
          style={styles.searchInput}
        />
      </View>
      <FlatList
        style={{ maxHeight: 420 }}
        keyboardShouldPersistTaps="handled"
        data={found}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              choose(item);
            }}
            style={styles.line}
          >
            <Thumb uri={item.image} size={44} radius={10} />
            <T size={15} weight={500} lines={1} style={{ flex: 1 }}>
              {item.name}
            </T>
            <T size={14} weight={600}>
              {taka(item.minPrice)}
            </T>
          </Pressable>
        )}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface },
  card: {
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
  divider: { height: 1, backgroundColor: color.outlineVariant, opacity: 0.7, marginHorizontal: 16 },
  search: {
    marginHorizontal: 16,
    marginBottom: 8,
    height: 46,
    borderRadius: 23,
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
  },
});
