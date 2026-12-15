import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ProductAddOn } from '@lytronix/validators/common';
import { Field } from '../../hub/ui/field';
import { AppBar, Btn, Chip, Choice, Icon, Sheet, T, Thumb } from '../../hub/ui/kit';
import { unitWord } from '../../stock/words';
import { color, font } from '../../ui/theme';
import type { PaymentPolicy, ProductDefaults } from '../model';
import { PRICE, type ItemRow } from '../rules';
import { FootBar, OpenRow, Switch } from '../ui';
import { cw } from '../words';
import type { PhotoPick } from './form-options';

/** UOM-01: the units a product's stock is counted in (StockUnit), in the web's order. */
const UNITS = ['piece', 'kg', 'g', 'liter', 'ml', 'dozen', 'pack', 'box'] as const;

/** PRD-08 (PF-12): a policy in the app's words; 'none' is ক্যাশ অন ডেলিভারি everywhere (decision 10). */
export function policyName(policy: PaymentPolicy): string {
  switch (policy) {
    case 'none':
      return cw('policyNone');
    case 'delivery_charge_only':
      return cw('policyDelivery');
    case 'partial_advance':
      return cw('policyPartial');
    case 'full_prepayment':
      return cw('policyFull');
  }
}

/** A policy's short line for a row: a partial advance by its amount ("অ্যাডভান্স ৳200"). */
function policyShort(policy: PaymentPolicy, advance: string | null): string {
  return policy === 'partial_advance' && advance && Number(advance) > 0
    ? cw('advanceOf', { n: String(Number(advance)) })
    : policyName(policy);
}

/** PF-01's পেমেন্ট পলিসি row: the product's own, or "শপের ডিফল্ট · <the shop's>". */
export function policyText(
  policy: PaymentPolicy | null,
  advance: string,
  shop: ProductDefaults['shopPaymentPolicy'] | undefined,
): string {
  if (policy !== null) return policyShort(policy, advance);
  return shop
    ? `${cw('policyShop')} · ${policyShort(shop.defaultPaymentPolicy, shop.defaultAdvanceAmount)}`
    : cw('policyShop');
}

/** PF-12: the product's payment policy: the shop's default, or one of its own. */
export function PolicySheet(props: {
  open: boolean;
  policy: PaymentPolicy | null;
  advance: string;
  shop: ProductDefaults['shopPaymentPolicy'] | undefined;
  onClose: () => void;
  onDone: (policy: PaymentPolicy | null, advance: string) => void;
}): React.JSX.Element {
  const [policy, setPolicy] = useState<PaymentPolicy | null>(null);
  const [advance, setAdvance] = useState('');
  const [tried, setTried] = useState(false);
  const [wasOpen, setWasOpen] = useState(false);
  if (props.open !== wasOpen) {
    setWasOpen(props.open);
    if (props.open) {
      setPolicy(props.policy);
      setAdvance(props.advance);
      setTried(false);
    }
  }
  const bad =
    policy === 'partial_advance' && (advance.trim() === '' || !PRICE.test(advance.trim()));
  const choice = (value: PaymentPolicy | null, title: string, sub: string) => (
    <Choice
      key={value ?? 'shop'}
      on={policy === value}
      title={title}
      sub={sub}
      onPress={() => {
        setPolicy(value);
      }}
    />
  );
  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={cw('policyRow')}
      sub={cw('policySub')}
      scroll
    >
      {choice(
        null,
        cw('policyShop'),
        props.shop
          ? cw('policyNow', {
              policy: policyShort(props.shop.defaultPaymentPolicy, props.shop.defaultAdvanceAmount),
            })
          : '',
      )}
      {choice('none', cw('policyNone'), cw('policyNoneSub'))}
      {choice('delivery_charge_only', cw('policyDelivery'), cw('policyDeliverySub'))}
      {choice('partial_advance', cw('policyPartial'), cw('policyPartialSub'))}
      {policy === 'partial_advance' ? (
        <Field
          label={cw('advanceField')}
          value={advance}
          onChange={setAdvance}
          keyboard="decimal-pad"
          prefix="৳"
          max={12}
          error={tried && bad ? cw('errAdvance') : undefined}
          style={{ marginTop: 6 }}
        />
      ) : null}
      {choice('full_prepayment', cw('policyFull'), cw('policyFullSub'))}
      <View style={{ paddingTop: 4, paddingHorizontal: 16 }}>
        <Btn
          label={cw('ok')}
          onPress={() => {
            setTried(true);
            if (bad) return;
            props.onDone(policy, policy === 'partial_advance' ? advance.trim() : '');
          }}
        />
      </View>
    </Sheet>
  );
}

/** PF-11: the description, a large sheet from the bottom: the product's photo and name on top, room to write. */
export function DescriptionSheet(props: {
  open: boolean;
  value: string;
  name: string;
  cover: string | null;
  onClose: () => void;
  onDone: (value: string) => void;
  /** The keyboard comes up as it opens; the preview build draws it without (as the sketch does). */
  noKeyboard?: boolean;
}): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [wasOpen, setWasOpen] = useState(false);
  if (props.open !== wasOpen) {
    setWasOpen(props.open);
    if (props.open) setText(props.value);
  }
  return (
    <Modal
      visible={props.open}
      transparent
      animationType="slide"
      onRequestClose={props.onClose}
      statusBarTranslucent
    >
      <Pressable style={styles.scrim} onPress={props.onClose} accessibilityLabel="close" />
      <View
        style={[
          styles.tall,
          {
            top: insets.top + 32,
            paddingBottom: 28 + insets.bottom - Math.min(insets.bottom, 20),
          },
        ]}
      >
        <View style={styles.handle} />
        <View style={styles.tallHead}>
          <Thumb uri={props.cover} size={40} radius={10} />
          <View style={{ flex: 1 }}>
            <T size={20} weight={700} line={1.3}>
              {cw('description')}
            </T>
            {props.name.trim() !== '' ? (
              <T size={13} color={color.onSurfaceVariant} lines={1}>
                {props.name.trim()}
              </T>
            ) : null}
          </View>
        </View>
        <View style={styles.textArea}>
          <TextInput
            value={text}
            onChangeText={setText}
            multiline
            autoFocus={props.noKeyboard !== true}
            maxLength={5000}
            placeholder={cw('descriptionPh')}
            placeholderTextColor={color.onSurfaceVariant}
            style={styles.textInput}
          />
        </View>
        <T
          size={12.5}
          color={color.onSurfaceVariant}
          style={{ paddingHorizontal: 20, paddingBottom: 10 }}
        >
          {cw('descriptionHint')}
        </T>
        <View style={{ paddingHorizontal: 16 }}>
          <Btn
            label={cw('ok')}
            onPress={() => {
              props.onDone(text);
            }}
          />
        </View>
      </View>
    </Modal>
  );
}

/** One group of PF-06: a design's cover and typed name (none for a product without designs), and its items. */
export interface ItemGroupView {
  key: string;
  cover: string | null;
  name: string;
  rows: (ItemRow & { canSell: string | null })[];
}

/**
 * PF-06: each item's own price and stock. The boxes start at the product's price; the seller changes only what differs
 * (drawn amber). An empty stock box isn't counted; a saved product's stock column says what each can sell now.
 */
export function ItemsPage(props: {
  open: boolean;
  count: number;
  price: string;
  groups: ItemGroupView[];
  /** A saved product: its stock is added on the stock sheet, not typed here. */
  saved: boolean;
  error: string | undefined;
  onClose: () => void;
  onPrice: (optionIds: readonly string[], price: string) => void;
  onStock: (optionIds: readonly string[], stock: string) => void;
  onEvery: (patch: { price?: string; openingStock?: string }) => void;
}): React.JSX.Element {
  const [fill, setFill] = useState<'price' | 'stock' | null>(null);
  const [typed, setTyped] = useState('');
  return (
    <Modal
      visible={props.open}
      animationType="slide"
      onRequestClose={props.onClose}
      statusBarTranslucent
    >
      <View style={styles.screen}>
        <AppBar title={cw('itemsPage')} onBack={props.onClose} />
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: 120 }}
        >
          <T size={13.5} color={color.onSurfaceVariant} line={1.5} style={styles.intro}>
            {cw(props.saved ? 'itemsIntroSaved' : 'itemsIntro', {
              n: props.count,
              price: props.price.trim() === '' ? '0' : props.price.trim(),
            })}
          </T>
          <View style={styles.fillChips}>
            <Chip
              label={cw('allPrices')}
              height={34}
              onPress={() => {
                setTyped('');
                setFill('price');
              }}
            />
            {props.saved ? null : (
              <Chip
                label={cw('allStock')}
                height={34}
                onPress={() => {
                  setTyped('');
                  setFill('stock');
                }}
              />
            )}
          </View>
          {props.error ? (
            <T size={12.5} color={color.error} style={{ paddingHorizontal: 20, paddingBottom: 6 }}>
              {props.error}
            </T>
          ) : null}
          <View style={styles.headRow}>
            <T size={12} weight={600} color={color.onSurfaceVariant} style={{ flex: 1 }}>
              {cw('colItem')}
            </T>
            <T size={12} weight={600} color={color.onSurfaceVariant} style={{ width: 86 }}>
              {cw('colPrice')}
            </T>
            <T size={12} weight={600} color={color.onSurfaceVariant} style={{ width: 62 }}>
              {cw('colStock')}
            </T>
          </View>
          {props.groups.map((group) => (
            <View key={group.key}>
              {group.cover !== null || group.name !== '' ? (
                <View style={styles.groupHead}>
                  <Thumb uri={group.cover} size={32} radius={8} />
                  {group.name !== '' ? (
                    <T size={15} weight={700}>
                      {group.name}
                    </T>
                  ) : null}
                </View>
              ) : null}
              {group.rows.map((row) => {
                const [first = '', ...rest] = row.label.split(' · ');
                return (
                  <View key={row.optionIds.join('&')} style={styles.itemRow}>
                    <T size={14} style={{ flex: 1 }} lines={1}>
                      <T size={14} weight={700}>
                        {first}
                      </T>
                      {rest.length > 0 ? ` · ${rest.join(' · ')}` : ''}
                    </T>
                    <View style={[styles.box, { width: 78 }, row.differs ? styles.boxDiff : null]}>
                      <T size={14} weight={row.differs ? 700 : 400}>
                        ৳
                      </T>
                      <TextInput
                        accessibilityLabel={`${row.label} ${cw('colPrice')}`}
                        value={row.price}
                        onChangeText={(price) => {
                          props.onPrice(row.optionIds, price);
                        }}
                        keyboardType="decimal-pad"
                        maxLength={12}
                        style={[styles.boxInput, row.differs ? { fontFamily: font.bold } : null]}
                      />
                    </View>
                    <View style={[styles.box, { width: 62 }]}>
                      {props.saved ? (
                        <T size={14} color={color.onSurfaceVariant}>
                          {row.canSell ?? '—'}
                        </T>
                      ) : (
                        <TextInput
                          accessibilityLabel={`${row.label} ${cw('colStock')}`}
                          value={row.stock}
                          onChangeText={(stock) => {
                            props.onStock(row.optionIds, stock);
                          }}
                          keyboardType="number-pad"
                          placeholder="—"
                          placeholderTextColor="#8a9896"
                          maxLength={12}
                          style={styles.boxInput}
                        />
                      )}
                    </View>
                  </View>
                );
              })}
            </View>
          ))}
        </ScrollView>
        <FootBar>
          <Btn label={cw('ok')} style={{ flex: 1 }} onPress={props.onClose} />
        </FootBar>
        <Sheet
          open={fill !== null}
          onClose={() => {
            setFill(null);
          }}
          title={fill === 'stock' ? cw('allStock') : cw('allPrices')}
        >
          <Field
            label={fill === 'stock' ? cw('fillStock') : cw('fillPrice')}
            value={typed}
            onChange={setTyped}
            keyboard={fill === 'stock' ? 'number-pad' : 'decimal-pad'}
            prefix={fill === 'stock' ? undefined : '৳'}
            max={12}
          />
          <View style={{ paddingHorizontal: 16 }}>
            <Btn
              label={cw('ok')}
              disabled={fill === 'price' && typed.trim() === ''}
              onPress={() => {
                props.onEvery(
                  fill === 'stock' ? { openingStock: typed.trim() } : { price: typed.trim() },
                );
                setFill(null);
              }}
            />
          </View>
        </Sheet>
      </View>
    </Modal>
  );
}

/** PF-07's rows as the form works them out: each a line, "সেট করা নেই" until set. */
export interface MoreView {
  stock: string;
  addOns: string;
  zones: string;
  chart: string;
  unit: string;
  /** কেনা দাম, a new product's only (null on edit). */
  cost: string | null;
  sku: string;
  weight: string;
  active: boolean;
}

/** One SKU and barcode pair the SKU sheet asks: a one-item product's, or each item's. */
export interface SkuLine {
  key: string;
  label: string;
  sku: string;
  barcode: string;
}

/**
 * PF-07: আরও সেটিংস, every detail the first screen leaves out, each a row opening its own sheet (PF-08's add-ons
 * among them). `children` are the sheets the form owns (the zones, the chart, a saved product's add stock), drawn over
 * this page.
 */
export function MorePage(props: {
  open: boolean;
  view: MoreView;
  addOns: readonly ProductAddOn[];
  /** PF-08's pictures: each thumbnail by its image's id, the product's photos, a new one taken. */
  thumbs: ReadonlyMap<string, string>;
  photos: readonly PhotoPick[];
  onNewPicture: (how: 'camera' | 'gallery') => Promise<PhotoPick | null>;
  stockBox: string;
  unit: string;
  cost: string;
  weight: string;
  skus: SkuLine[];
  stockError: string | undefined;
  onClose: () => void;
  /** The স্টক row: one box (a new one-item product), the items page, or a saved product's add stock. */
  onStockRow: () => 'box' | null;
  onStockBox: (box: string) => void;
  onAddOns: (addOns: ProductAddOn[]) => void;
  onZones: () => void;
  onChart: () => void;
  onUnit: (unit: string) => void;
  onCost: (cost: string) => void;
  onSkus: (lines: SkuLine[]) => void;
  onWeight: (weight: string) => void;
  onActive: (active: boolean) => void;
  children?: React.ReactNode;
  /** The preview build opens PF-08 over it, as the sketch draws it, with an add-on being typed. */
  preview?: { addOns: ProductAddOn };
}): React.JSX.Element {
  const [sheet, setSheet] = useState<
    'stock' | 'addOns' | 'unit' | 'cost' | 'sku' | 'weight' | null
  >(props.preview ? 'addOns' : null);
  const close = (): void => {
    setSheet(null);
  };
  return (
    <Modal
      visible={props.open}
      animationType="slide"
      onRequestClose={props.onClose}
      statusBarTranslucent
    >
      <View style={styles.screen}>
        <AppBar title={cw('moreTitle')} onBack={props.onClose} />
        <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
          <OpenRow
            title={cw('stock')}
            sub={props.stockError ?? props.view.stock}
            subColor={props.stockError ? color.error : undefined}
            onPress={() => {
              if (props.onStockRow() === 'box') setSheet('stock');
            }}
          />
          <OpenRow
            title={cw('addOns')}
            sub={props.view.addOns}
            onPress={() => {
              setSheet('addOns');
            }}
          />
          <OpenRow title={cw('zones')} sub={props.view.zones} onPress={props.onZones} />
          <OpenRow title={cw('chart')} sub={props.view.chart} onPress={props.onChart} />
          <OpenRow
            title={cw('unit')}
            sub={props.view.unit}
            onPress={() => {
              setSheet('unit');
            }}
          />
          {props.view.cost !== null ? (
            <OpenRow
              title={cw('cost')}
              sub={props.view.cost}
              onPress={() => {
                setSheet('cost');
              }}
            />
          ) : null}
          <OpenRow
            title={cw('skuBarcode')}
            sub={props.view.sku}
            onPress={() => {
              setSheet('sku');
            }}
          />
          <OpenRow
            title={cw('weight')}
            sub={props.view.weight}
            onPress={() => {
              setSheet('weight');
            }}
          />
          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <T size={15} weight={500} line={1.35}>
                {cw('shown')}
              </T>
              <T size={13} color={color.onSurfaceVariant} line={1.4}>
                {cw('shownSub')}
              </T>
            </View>
            <Switch label={cw('shown')} on={props.view.active} onChange={props.onActive} />
          </View>
        </ScrollView>
        <OneFieldSheet
          open={sheet === 'stock'}
          title={cw('stock')}
          sub={cw('stockSub')}
          label={cw('stock')}
          value={props.stockBox}
          keyboard="number-pad"
          placeholder={cw('stockBoxPh')}
          onClose={close}
          onDone={(box) => {
            props.onStockBox(box);
            close();
          }}
        />
        <OneFieldSheet
          open={sheet === 'cost'}
          title={cw('cost')}
          sub={cw('costSub')}
          label={cw('cost')}
          value={props.cost}
          keyboard="decimal-pad"
          prefix="৳"
          onClose={close}
          onDone={(cost) => {
            props.onCost(cost);
            close();
          }}
        />
        <OneFieldSheet
          open={sheet === 'weight'}
          title={cw('weight')}
          label={cw('weightField')}
          value={props.weight}
          keyboard="decimal-pad"
          placeholder="0.5"
          onClose={close}
          onDone={(weight) => {
            props.onWeight(weight);
            close();
          }}
        />
        <AddOnsSheet
          open={sheet === 'addOns'}
          addOns={props.addOns}
          thumbs={props.thumbs}
          photos={props.photos}
          onNewPicture={props.onNewPicture}
          typing={props.preview?.addOns}
          onClose={close}
          onChange={props.onAddOns}
        />
        <UnitSheet
          open={sheet === 'unit'}
          unit={props.unit}
          onClose={close}
          onDone={(unit) => {
            props.onUnit(unit);
            close();
          }}
        />
        <SkuSheet
          open={sheet === 'sku'}
          lines={props.skus}
          onClose={close}
          onDone={(lines) => {
            props.onSkus(lines);
            close();
          }}
        />
        {props.children}
      </View>
    </Modal>
  );
}

/** A sheet asking one thing (the one-item stock, কেনা দাম, ওজন). */
function OneFieldSheet(props: {
  open: boolean;
  title: string;
  sub?: string;
  label: string;
  value: string;
  keyboard: 'number-pad' | 'decimal-pad';
  prefix?: string;
  placeholder?: string;
  onClose: () => void;
  onDone: (value: string) => void;
}): React.JSX.Element {
  const [text, setText] = useState('');
  const [wasOpen, setWasOpen] = useState(false);
  if (props.open !== wasOpen) {
    setWasOpen(props.open);
    if (props.open) setText(props.value);
  }
  return (
    <Sheet open={props.open} onClose={props.onClose} title={props.title} sub={props.sub}>
      <Field
        label={props.label}
        value={text}
        onChange={setText}
        keyboard={props.keyboard}
        prefix={props.prefix}
        placeholder={props.placeholder}
        max={12}
      />
      <View style={{ paddingHorizontal: 16 }}>
        <Btn
          label={cw('ok')}
          onPress={() => {
            props.onDone(text.trim());
          }}
        />
      </View>
    </Sheet>
  );
}

/** স্টকের একক: what the stock is counted in. */
function UnitSheet(props: {
  open: boolean;
  unit: string;
  onClose: () => void;
  onDone: (unit: string) => void;
}): React.JSX.Element {
  const [unit, setUnit] = useState('piece');
  const [wasOpen, setWasOpen] = useState(false);
  if (props.open !== wasOpen) {
    setWasOpen(props.open);
    if (props.open) setUnit(props.unit);
  }
  return (
    <Sheet open={props.open} onClose={props.onClose} title={cw('unit')} scroll>
      <View style={styles.unitChips}>
        {UNITS.map((each) => (
          <Chip
            key={each}
            label={unitWord(each)}
            height={36}
            on={unit === each}
            onPress={() => {
              setUnit(each);
            }}
          />
        ))}
      </View>
      <View style={{ paddingHorizontal: 16 }}>
        <Btn
          label={cw('ok')}
          onPress={() => {
            props.onDone(unit);
          }}
        />
      </View>
    </Sheet>
  );
}

/** SKU আর বারকোড: a one-item product's pair, or each item's; empty SKUs are made by the server (PD-10). */
function SkuSheet(props: {
  open: boolean;
  lines: SkuLine[];
  onClose: () => void;
  onDone: (lines: SkuLine[]) => void;
}): React.JSX.Element {
  const [lines, setLines] = useState<SkuLine[]>([]);
  const [wasOpen, setWasOpen] = useState(false);
  if (props.open !== wasOpen) {
    setWasOpen(props.open);
    if (props.open) setLines(props.lines);
  }
  const set = (key: string, patch: Partial<SkuLine>): void => {
    setLines((before) => before.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  };
  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={cw('skuBarcode')}
      sub={cw('skuPh')}
      scroll
    >
      {lines.map((line) => (
        <View key={line.key}>
          {line.label !== '' ? (
            <T size={14} weight={700} style={{ paddingHorizontal: 20, paddingBottom: 10 }}>
              {line.label}
            </T>
          ) : null}
          <Field
            label={cw('sku')}
            value={line.sku}
            onChange={(sku) => {
              set(line.key, { sku });
            }}
            max={64}
          />
          <Field
            label={cw('barcode')}
            value={line.barcode}
            onChange={(barcode) => {
              set(line.key, { barcode });
            }}
            max={64}
          />
        </View>
      ))}
      <View style={{ paddingHorizontal: 16 }}>
        <Btn
          label={cw('ok')}
          onPress={() => {
            props.onDone(lines);
          }}
        />
      </View>
    </Sheet>
  );
}

/** Where PF-08's picture picker puts the picture: an add-on in the list (at once), or the one being typed. */
type PictureTarget = { kind: 'row'; index: number } | { kind: 'form' };

/**
 * PF-08: add-ons the customer may take with it, each with its extra price and its picture (the owner approved keeping
 * one, 2026-12-15); they are ticked in the shop and show on the order and the label. Each add or change goes into the
 * form at once. A picture is one of the product's photos, or a new one from the camera or the gallery.
 */
export function AddOnsSheet(props: {
  open: boolean;
  addOns: readonly ProductAddOn[];
  /** Each picture's thumbnail, by its image's id (a product photo's, an add-on's, a new one's). */
  thumbs: ReadonlyMap<string, string>;
  /** The product's photos to pick a picture from. */
  photos: readonly PhotoPick[];
  /** A new picture from the camera or the gallery, uploaded as the shop's; null when none was taken. */
  onNewPicture: (how: 'camera' | 'gallery') => Promise<PhotoPick | null>;
  /** The preview build's add-on being typed (PF-08 draws আন্ডারক্যাপ). */
  typing?: ProductAddOn;
  onClose: () => void;
  onChange: (addOns: ProductAddOn[]) => void;
}): React.JSX.Element {
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [imageId, setImageId] = useState<string | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [menu, setMenu] = useState<number | null>(null);
  const [picking, setPicking] = useState<PictureTarget | null>(null);
  const [fresh, setFresh] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [tried, setTried] = useState(false);
  const [wasOpen, setWasOpen] = useState(false);
  if (props.open !== wasOpen) {
    setWasOpen(props.open);
    if (props.open) {
      setName(props.typing?.name ?? '');
      setPrice(props.typing?.price ?? '');
      setImageId(props.typing?.imageId ?? null);
      setEditing(null);
      setMenu(null);
      setPicking(null);
      setFresh(false);
      setTried(false);
    }
  }
  const priceBad = price.trim() !== '' && !PRICE.test(price.trim());
  const thumb = (id: string | null | undefined): string | null =>
    id ? (props.thumbs.get(id) ?? null) : null;
  /** The picture chosen goes where the picker was opened from: an add-on in the list at once, or the typed one. */
  const choose = (picture: string | null): void => {
    if (picking?.kind === 'row')
      props.onChange(
        props.addOns.map((each, at) =>
          at === picking.index ? { ...each, imageId: picture } : each,
        ),
      );
    else setImageId(picture);
    setPicking(null);
    setFresh(false);
  };
  const picker = (
    <View style={styles.picker}>
      <T
        size={13}
        color={color.onSurfaceVariant}
        style={{ paddingHorizontal: 20, paddingBottom: 4 }}
      >
        {cw('fromProduct')}
      </T>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.pickStrip}
      >
        {props.photos.map((photo) => (
          <Pressable
            key={photo.id}
            accessibilityRole="button"
            onPress={() => {
              choose(photo.id);
            }}
          >
            <Thumb uri={photo.uri} size={56} radius={10} />
          </Pressable>
        ))}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={cw('newPicture')}
          disabled={uploading}
          onPress={() => {
            setFresh(!fresh);
          }}
          style={styles.newTile}
        >
          <Icon name="camera" size={20} color={color.primary} />
          <T size={11} weight={700} color={color.primary}>
            {cw('newPicture')}
          </T>
        </Pressable>
      </ScrollView>
      {fresh ? (
        <View style={styles.freshRow}>
          {(['camera', 'gallery'] as const).map((how) => (
            <Btn
              key={how}
              small
              tone="outline"
              icon={how === 'camera' ? 'camera' : 'gallery'}
              label={how === 'camera' ? cw('takePhoto') : cw('fromGallery')}
              busy={uploading}
              onPress={() => {
                setUploading(true);
                void props
                  .onNewPicture(how)
                  .then((picture) => {
                    if (picture) choose(picture.id);
                  })
                  .finally(() => {
                    setUploading(false);
                  });
              }}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={cw('addOns')}
      sub={cw('addOnsSub')}
      scroll
    >
      {props.addOns.map((addOn, index) => (
        <View key={`${addOn.name}-${String(index)}`}>
          <View style={styles.addOnRow}>
            {addOn.imageId ? (
              <Thumb uri={thumb(addOn.imageId)} size={44} radius={10} />
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${addOn.name} · ${cw('addPhoto')}`}
                onPress={() => {
                  setMenu(null);
                  setFresh(false);
                  setPicking({ kind: 'row', index });
                }}
                style={styles.pictureTile}
              >
                <Icon name="camera" size={20} color={color.primary} />
              </Pressable>
            )}
            <View style={{ flex: 1 }}>
              <T size={15} weight={600}>
                {addOn.name}
              </T>
              <T size={13} color={color.onSurfaceVariant}>
                {cw('plusPrice', { n: String(Number(addOn.price) || 0) })}
              </T>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={cw('more')}
              hitSlop={8}
              onPress={() => {
                setMenu(menu === index ? null : index);
              }}
            >
              <Icon name="more" size={20} color={color.onSurfaceVariant} />
            </Pressable>
          </View>
          {menu === index ? (
            <View style={styles.addOnMenu}>
              <Btn
                small
                tone="text"
                label={cw('change')}
                onPress={() => {
                  setEditing(index);
                  setName(addOn.name);
                  setPrice(addOn.price === '0' ? '' : addOn.price);
                  setImageId(addOn.imageId ?? null);
                  setMenu(null);
                  setPicking(null);
                }}
              />
              <Btn
                small
                tone="text"
                textColor={color.error}
                label={cw('takeOut')}
                onPress={() => {
                  props.onChange(props.addOns.filter((_, at) => at !== index));
                  setMenu(null);
                  setPicking(null);
                  if (editing === index) setEditing(null);
                }}
              />
            </View>
          ) : null}
          {picking?.kind === 'row' && picking.index === index ? picker : null}
        </View>
      ))}
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          setEditing(null);
          setName('');
          setPrice('');
          setImageId(null);
          setPicking(null);
        }}
        style={{ paddingTop: 6, paddingHorizontal: 20, paddingBottom: 12, flexDirection: 'row' }}
      >
        <View style={styles.dash}>
          <Icon name="add" size={16} color="#003f3a" />
          <T size={14} weight={600} color="#003f3a">
            {cw('addOnAdd')}
          </T>
        </View>
      </Pressable>
      {/* The typed add-on's picture, optional (PF-10's style): a dashed tile and ছবি দিন, or the picture and
          বদলান, সরান. */}
      <View style={styles.pictureRow}>
        {imageId ? (
          <Thumb uri={thumb(imageId)} size={44} radius={10} />
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={cw('addPhoto')}
            onPress={() => {
              setFresh(false);
              setPicking({ kind: 'form' });
            }}
            style={styles.pictureTile}
          >
            <Icon name="camera" size={20} color={color.primary} />
          </Pressable>
        )}
        <T size={15} weight={600} style={{ flex: 1 }}>
          {cw('addOnPicture')}
        </T>
        {imageId ? (
          <>
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => {
                setFresh(false);
                setPicking({ kind: 'form' });
              }}
            >
              <T size={14} weight={600} color={color.primary}>
                {cw('change')}
              </T>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => {
                setImageId(null);
                setPicking(null);
              }}
            >
              <T size={14} weight={600} color={color.error}>
                {cw('takeOut')}
              </T>
            </Pressable>
          </>
        ) : (
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => {
              setFresh(false);
              setPicking({ kind: 'form' });
            }}
          >
            <T size={14} weight={600} color={color.primary}>
              {cw('addPhoto')}
            </T>
          </Pressable>
        )}
      </View>
      {picking?.kind === 'form' ? picker : null}
      <Field
        label={cw('name')}
        value={name}
        onChange={setName}
        placeholder={cw('addOnNamePh')}
        max={60}
        error={tried && name.trim() === '' ? cw('errName') : undefined}
      />
      <Field
        label={cw('extraPrice')}
        value={price}
        onChange={setPrice}
        keyboard="decimal-pad"
        prefix="৳"
        placeholder={cw('extraPh')}
        max={12}
        error={priceBad ? cw('errNotAPrice') : undefined}
      />
      <View style={{ paddingHorizontal: 16 }}>
        <Btn
          label={editing === null ? cw('addDo') : cw('ok')}
          onPress={() => {
            setTried(true);
            if (name.trim() === '' || priceBad) return;
            const addOn = {
              name: name.trim(),
              price: price.trim() === '' ? '0' : price.trim(),
              imageId,
            };
            props.onChange(
              editing === null
                ? [...props.addOns, addOn]
                : props.addOns.map((each, at) => (at === editing ? addOn : each)),
            );
            setEditing(null);
            setName('');
            setPrice('');
            setImageId(null);
            setPicking(null);
            setTried(false);
          }}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(4,20,19,0.42)' },
  tall: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: color.surfaceLowest,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
  handle: {
    width: 32,
    height: 4,
    borderRadius: 2,
    backgroundColor: color.outline,
    opacity: 0.5,
    alignSelf: 'center',
    marginTop: 14,
    marginBottom: 6,
  },
  tallHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 4,
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  textArea: {
    flex: 1,
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: color.primary,
    backgroundColor: '#fff',
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  textInput: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: 15.5,
    lineHeight: 25,
    color: color.onSurface,
    padding: 0,
    textAlignVertical: 'top',
  },
  intro: { paddingHorizontal: 20, paddingBottom: 8 },
  fillChips: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 8 },
  headRow: { flexDirection: 'row', paddingTop: 4, paddingHorizontal: 16, paddingBottom: 2 },
  groupHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 12,
    paddingHorizontal: 16,
    paddingBottom: 4,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: color.outlineVariant,
  },
  box: {
    height: 38,
    borderRadius: 10,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: color.surfaceLow,
  },
  boxDiff: {
    backgroundColor: '#fff8e5',
    borderWidth: 1.5,
    borderColor: '#d9a520',
    paddingHorizontal: 8.5,
  },
  boxInput: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: 14,
    color: color.onSurface,
    padding: 0,
    includeFontPadding: false,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 56,
    paddingVertical: 8,
    paddingHorizontal: 20,
  },
  unitChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  addOnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  addOnMenu: { flexDirection: 'row', gap: 4, paddingHorizontal: 12, paddingBottom: 4 },
  pictureTile: {
    width: 44,
    height: 44,
    borderRadius: 10,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: '#9fb0ae',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pictureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingBottom: 14,
  },
  picker: { paddingTop: 4, paddingBottom: 6 },
  pickStrip: { gap: 8, paddingTop: 4, paddingHorizontal: 16, paddingBottom: 10 },
  newTile: {
    width: 56,
    height: 56,
    borderRadius: 10,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: '#9fb0ae',
    alignItems: 'center',
    justifyContent: 'center',
  },
  freshRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 10 },
  dash: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: color.outline,
  },
});
