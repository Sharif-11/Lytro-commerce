import { goodsBeforeRule, type OrderQuantityRule } from '@lytronix/validators';
import { RuleChip } from './rule-money';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { color } from '../../ui/theme';
import { componentChipsOf, itemChipsOf, type ItemChipsView } from '../item-chips';
import type { OrderItem } from '../model';
import { count, shortOf, taka } from '../rules';
import { hw } from '../words';
import { T, Thumb } from './kit';

// OC-01 to OC-08 (APP-ORDER-CHIPS-DESIGN §2): an order's items as the sketch's chips (`.oc-*`), the web's order and words.

type Look = 'plain' | 'quantity' | 'sku' | 'design' | 'addOn';

/** One chip: its words in the chip's grey, the value bold, then what follows it. Dark on C-67's black (OC-08). */
function Chip(props: {
  look?: Look;
  dark?: boolean;
  dot?: string | null;
  lead?: string;
  value: string;
  after?: string;
  afterBold?: boolean;
}): React.JSX.Element {
  const look = props.look ?? 'plain';
  const dark = props.dark === true;
  const box = dark
    ? look === 'addOn'
      ? styles.darkAddOn
      : styles.dark
    : look === 'quantity'
      ? styles.quantity
      : look === 'addOn'
        ? styles.addOn
        : null;
  const ink = dark ? (look === 'addOn' ? '#ffe9bf' : '#e6ecea') : '#3a4644';
  const bold = dark ? '#ffffff' : look === 'quantity' ? '#06201c' : '#161d1c';
  return (
    <View style={[styles.chip, look === 'design' && props.dot ? styles.chipDot : null, box]}>
      {props.dot ? <Image source={{ uri: props.dot }} style={styles.dot} /> : null}
      <T size={13} line={1.35} color={ink}>
        {props.lead ?? null}
        <T
          size={13}
          line={1.35}
          weight={look === 'quantity' ? 700 : 600}
          color={bold}
          style={look === 'sku' ? styles.mono : null}
        >
          {props.value}
        </T>
        {props.after ? (
          props.afterBold ? (
            <T size={13} line={1.35} weight={700} color={dark ? ink : '#5a3c00'}>
              {` ${props.after}`}
            </T>
          ) : (
            ` ${props.after}`
          )
        ) : null}
      </T>
    </View>
  );
}

/** The flowing row of an item's chips: design, SKU, quantity × price, options, typed text. */
function ChipRow(props: { view: ItemChipsView; dark?: boolean; top?: number }): React.JSX.Element {
  const { view } = props;
  return (
    <View style={[styles.flow, { marginTop: props.top ?? 10 }]}>
      {view.design ? (
        <Chip
          look="design"
          dark={props.dark}
          dot={view.design.photo}
          lead={view.design.label ? `${view.design.label} ` : ''}
          value={view.design.value}
        />
      ) : null}
      {view.sku ? <Chip look="sku" dark={props.dark} lead="SKU " value={view.sku} /> : null}
      <Chip
        look="quantity"
        dark={props.dark}
        value={view.quantity.amount}
        {...(view.quantity.each ? { after: view.quantity.each } : {})}
      />
      {view.options.map((option) => (
        <Chip
          key={`o-${option.name}`}
          dark={props.dark}
          lead={`${option.name}: `}
          value={option.value}
        />
      ))}
      {view.typed.map((typed) => (
        <Chip
          key={`t-${typed.name}`}
          dark={props.dark}
          lead={`${typed.name}: `}
          value={`“${typed.value}”`}
        />
      ))}
    </View>
  );
}

/** OC-02: the add-ons apart, their own amber box: the head with what they add to one piece, a chip each with its price. */
function AddOnBox(props: { addOns: NonNullable<ItemChipsView['addOns']> }): React.JSX.Element {
  return (
    <View style={styles.addOnBox}>
      <View style={styles.addOnHead}>
        <T size={12.5} weight={600} color="#5a3c00">
          {hw('ocAddOns')}
        </T>
        <T size={12.5} weight={600} color="#5a3c00">
          {props.addOns.sum}
        </T>
      </View>
      <View style={[styles.flow, { marginTop: 6 }]}>
        {props.addOns.list.map((addOn, index) => (
          <Chip
            key={`a-${String(index)}`}
            look="addOn"
            value={addOn.name}
            after={addOn.price}
            afterBold
          />
        ))}
      </View>
    </View>
  );
}

/** OC-01 to OC-06: one line of the order: its photo, name and total, the chips, the add-ons, a combo's insides. */
export function ItemBlock(props: {
  item: OrderItem;
  first: boolean;
  onPicture?: (itemId: string) => void;
  /** QD-12: its product's rule, when it worked on this order. */
  rule?: OrderQuantityRule;
}): React.JSX.Element {
  const { item } = props;
  const view = itemChipsOf(item);
  const short = shortOf(item);
  const combos = count(item.quantity);
  return (
    <View style={[styles.item, props.first ? null : styles.itemNext]}>
      <View style={styles.top}>
        <Pressable
          disabled={!item.thumbnail || !props.onPicture}
          accessibilityRole="imagebutton"
          onPress={() => {
            props.onPicture?.(item.id);
          }}
        >
          <Thumb uri={item.thumbnail?.url} size={56} radius={12} />
        </Pressable>
        <View style={styles.name}>
          <T size={15} weight={600} line={1.35} lines={2}>
            {item.productName}
          </T>
          {item.components.length > 0 ? (
            <View style={styles.badge}>
              <T size={12} weight={600} color="#2a3433" line={1.35}>
                {hw('ocComboTag')}
              </T>
            </View>
          ) : null}
        </View>
        <T size={15} weight={700} style={{ paddingTop: 2 }}>
          {taka(goodsBeforeRule(item))}
        </T>
      </View>
      <ChipRow view={view} />
      {props.rule ? <RuleChip rule={props.rule} /> : null}
      {view.addOns ? <AddOnBox addOns={view.addOns} /> : null}
      {item.components.length > 0 ? (
        <View style={styles.inside}>
          <T size={12.5} weight={600} color="#3a4644">
            {hw('ocInside', { n: item.components.length })}
          </T>
          {item.components.map((part, index) => (
            <View
              key={String(part.partPosition)}
              style={[styles.part, index > 0 ? styles.partNext : null]}
            >
              <Thumb uri={part.thumbnail?.url} size={40} radius={10} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <T size={14} weight={600}>
                  {part.productName}
                </T>
                <ChipRow view={componentChipsOf(part, combos)} top={6} />
              </View>
            </View>
          ))}
        </View>
      ) : null}
      {view.back > 0 ? (
        <View style={styles.back}>
          <T size={12.5} color="#7a1a12">
            {hw('ocBack', { n: view.back })}
          </T>
        </View>
      ) : null}
      {short ? (
        <View style={styles.back}>
          <T size={12.5} color="#7a1a12">
            {hw('shortLine', { n: short.short, o: short.ordered, s: short.inStock })}
          </T>
        </View>
      ) : null}
    </View>
  );
}

/** OC-08: C-67's chips on black, and the add-ons under them, amber. */
export function DarkChips(props: { item: OrderItem }): React.JSX.Element {
  const view = itemChipsOf(props.item);
  return (
    <>
      <ChipRow view={view} dark />
      {view.addOns ? (
        <>
          <T size={12.5} weight={600} color="#ffd88a" style={{ marginTop: 10 }}>
            {`${hw('ocAddOns')} · ${view.addOns.sum}`}
          </T>
          <View style={[styles.flow, { marginTop: 6 }]}>
            {view.addOns.list.map((addOn, index) => (
              <Chip
                key={`a-${String(index)}`}
                look="addOn"
                dark
                value={addOn.name}
                after={addOn.price}
                afterBold
              />
            ))}
          </View>
        </>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  item: { paddingVertical: 12 },
  itemNext: { borderTopWidth: 1, borderTopColor: color.outlineVariant },
  top: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  name: {
    flex: 1,
    minWidth: 0,
    paddingTop: 2,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  badge: {
    marginLeft: 6,
    paddingHorizontal: 8,
    paddingVertical: 1,
    borderRadius: 10,
    backgroundColor: '#dce4e1',
  },
  flow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  // `.oc-c`: 28dp high, 10dp in; its inset ring drawn as a 1dp border, so the padding gives that dp back.
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 28,
    maxWidth: '100%',
    paddingVertical: 2,
    paddingHorizontal: 9,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#c4cfcc',
    backgroundColor: '#ffffff',
  },
  chipDot: { paddingLeft: 3 },
  dot: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#e8efed' },
  quantity: { backgroundColor: '#cde8e3', borderColor: 'rgba(0,107,99,0.4)' },
  addOn: { backgroundColor: '#ffffff', borderColor: '#f0c46a' },
  dark: { backgroundColor: 'rgba(255,255,255,0.14)', borderColor: 'transparent' },
  darkAddOn: { backgroundColor: 'rgba(255,200,90,0.18)', borderColor: 'transparent' },
  mono: { fontFamily: 'monospace', letterSpacing: 0.2 },
  addOnBox: {
    marginTop: 10,
    paddingTop: 8,
    paddingHorizontal: 10,
    paddingBottom: 10,
    borderRadius: 12,
    backgroundColor: '#fff4dc',
  },
  addOnHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  inside: {
    marginTop: 10,
    paddingTop: 10,
    paddingHorizontal: 10,
    paddingBottom: 4,
    borderRadius: 12,
    backgroundColor: '#ffffff',
  },
  part: { flexDirection: 'row', gap: 10, paddingVertical: 8 },
  partNext: { borderTopWidth: 1, borderTopColor: color.outlineVariant },
  back: {
    marginTop: 8,
    alignSelf: 'flex-start',
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 8,
    backgroundColor: '#ffdad6',
  },
});
