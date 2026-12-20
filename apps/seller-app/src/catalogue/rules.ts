import {
  draftOf,
  NO_RULE,
  QuantityRuleKind,
  ruleBody,
  ruleText,
  type RuleDraft,
} from '@lytronix/validators';
import { currentLanguage } from '../i18n';
import { cw } from './words';
import {
  addOnsOf,
  itemStockOf,
  MAX_VARIANT_ATTRIBUTES,
  MAX_VARIANTS_PER_PRODUCT,
  ownItemPrice,
  PRODUCT_IMAGES_MAX,
  shownDesignName,
  READY_COLOURS,
  withFlatAddOns,
  type AddOnGroupShape,
  type ProductAddOn,
  type SwatchPick,
} from '@lytronix/validators/common';
import type {
  Attribute,
  AttributeOption,
  CategorySummary,
  DeliverySettings,
  PaymentPolicy,
  ProductDefaults,
  ProductDetail,
  ProductStock,
  ProductSummary,
  SizeChartView,
  StockMovement,
  StockState,
  StockTracking,
  UsedOption,
} from './model';

/**
 * The catalogue's rules as the dashboard has them (apps/dashboard/src/lib/photo-designs.ts, variant-matrix.ts,
 * product-form.ts, quick-add.ts, product-settings.ts), kept to what the app's screens (D-01…D-18, SH-15, SH-16) do: the
 * photos as designs (PD-2, PD-3, PD-14), the designs × sizes matrix (ATR-04, ATR-11), a new product's stock in one box
 * or split (§7.50), and what one Save sends, a new product in one request, an edit part by part (PD-16).
 */

// ---------------------------------------------------------------- photos and designs

/** ATR-19 (PD-14): one design: its key (its id once saved; a made-up id-like key for a new one), number and name. */
export interface FormDesign {
  key: string;
  id: string | null;
  number: number | null;
  name: string;
}

/** The photos in order, the design each shows (a design's key, null for a plain photo), and the designs. */
export interface DesignState {
  imageIds: string[];
  photoDesigns: Record<string, string | null>;
  designs: FormDesign[];
}

/** D-08: what a photo is: its own design, another photo of one, or not a design. */
export type PhotoChoice = { kind: 'own' } | { kind: 'same'; key: string } | { kind: 'not' };

/** A new design's key, shaped like an id so a new product's variants can name it in the same request (PD-16). */
export type KeyMaker = () => string;

export function randomKey(): string {
  const hex = (count: number): string =>
    Array.from({ length: count }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  const variant = (8 + Math.floor(Math.random() * 4)).toString(16);
  return `${hex(8)}-${hex(4)}-4${hex(3)}-${variant}${hex(3)}-${hex(12)}`;
}

export function designStateOf(product: ProductDetail): DesignState {
  return {
    imageIds: product.images.map((image) => image.id),
    photoDesigns: Object.fromEntries(product.images.map((image) => [image.id, image.designId])),
    designs: product.designs.map((design) => ({
      key: design.id,
      id: design.id,
      number: design.number,
      name: design.name,
    })),
  };
}

/** A design's photos in order; the first is its cover. */
export const photosOf = (state: DesignState, key: string): string[] =>
  state.imageIds.filter((id) => state.photoDesigns[id] === key);

/** A design no photo shows any more goes. */
function pruned<T extends DesignState>(state: T): T {
  const shown = new Set(Object.values(state.photoDesigns));
  return { ...state, designs: state.designs.filter((design) => shown.has(design.key)) };
}

/** PD-3 (SH-15): photos added in turn, each a new design of its own, or each plain. */
export function withPhotos<T extends DesignState>(
  state: T,
  mediaIds: readonly string[],
  asDesigns: boolean,
  key: KeyMaker = randomKey,
): T {
  const photoDesigns = { ...state.photoDesigns };
  const designs = [...state.designs];
  for (const id of mediaIds) {
    if (asDesigns) {
      const made = key();
      designs.push({ key: made, id: null, number: null, name: '' });
      photoDesigns[id] = made;
    } else photoDesigns[id] = null;
  }
  return { ...state, imageIds: [...state.imageIds, ...mediaIds], photoDesigns, designs };
}

/** A photo off the product; a design left with no photo goes with it. */
export function withoutPhoto<T extends DesignState>(state: T, mediaId: string): T {
  const photoDesigns = Object.fromEntries(
    Object.entries(state.photoDesigns).filter(([id]) => id !== mediaId),
  );
  return pruned({
    ...state,
    imageIds: state.imageIds.filter((id) => id !== mediaId),
    photoDesigns,
  });
}

/** D-08 (PD-2): a photo made its own design, another photo of a design, or a plain photo. */
export function withChoice<T extends DesignState>(
  state: T,
  mediaId: string,
  choice: PhotoChoice,
  key: KeyMaker = randomKey,
): T {
  const current = state.photoDesigns[mediaId] ?? null;
  if (choice.kind === 'own') {
    if (current !== null && photosOf(state, current).length === 1) return state;
    const made = key();
    return pruned({
      ...state,
      photoDesigns: { ...state.photoDesigns, [mediaId]: made },
      designs: [...state.designs, { key: made, id: null, number: null, name: '' }],
    });
  }
  const next = choice.kind === 'same' ? choice.key : null;
  return pruned({ ...state, photoDesigns: { ...state.photoDesigns, [mediaId]: next } });
}

/** D-09: a design's name typed. */
export function withName<T extends DesignState>(state: T, key: string, name: string): T {
  return {
    ...state,
    designs: state.designs.map((design) => (design.key === key ? { ...design, name } : design)),
  };
}

/**
 * PF-13 (the owner 2026-12-14): a design's name as the form shows it: the name the seller typed, or '' when none was
 * (the numbered name it is stored under for the label and the SKU never shows).
 */
export const shownName = (design: Pick<FormDesign, 'name'>): string => shownDesignName(design.name);

/**
 * PF-13: a name typed in the names sheet. Left blank, a design with no typed name keeps the name it is stored under
 * (nothing renamed); a typed name cleared goes back to its number (designLabels).
 */
export function withTypedName<T extends DesignState>(state: T, key: string, typed: string): T {
  const design = state.designs.find((each) => each.key === key);
  if (!design) return state;
  const text = typed.trim();
  if (text === '' && shownName(design) === '') return state;
  return withName(state, key, text);
}

/**
 * PF-01, PF-02: the photo strip shows each photo (PF-01) while every design is one photo with no name; once a design
 * holds more than one photo or has a typed name, it shows the designs (PF-02).
 */
export function stripGrouped(state: DesignState): boolean {
  return state.designs.some(
    (design) => photosOf(state, design.key).length > 1 || shownName(design) !== '',
  );
}

/** PD-14: each design's name as the seller sees it: its own, or "ডিজাইন n" by the number the server will give it. */
export function designLabels(
  designs: readonly FormDesign[],
  nextNumber: number,
  word: string,
): Map<string, string> {
  const labels = new Map<string, string>();
  let n = nextNumber;
  for (const design of designs) {
    const number = design.number ?? n;
    if (design.number === null) n += 1;
    labels.set(design.key, design.name.trim() || `${word} ${String(number)}`);
  }
  return labels;
}

/** PUT /products/:id/images, and a new product's photos: each photo with its design, each design with its name. */
export function imagesBody(state: DesignState, labels: ReadonlyMap<string, string>) {
  return {
    photos: state.imageIds.map((mediaId) => ({
      mediaId,
      design: state.photoDesigns[mediaId] ?? null,
    })),
    designs: state.designs.map((design) => ({
      key: design.key,
      ...(design.id === null ? {} : { id: design.id }),
      name: labels.get(design.key) ?? design.name,
    })),
  };
}

// ---------------------------------------------------------------- designs × sizes

/** An attribute that splits the product into variants (ATR-04), with the options it uses, in order. */
export interface SplitAttribute {
  attributeId: string;
  name: string;
  options: UsedOption[];
}

/** One variant as the form holds it: what the app types (its own price, its stock on the shelf), the rest kept. */
export interface VariantRow {
  optionIds: string[];
  id: string | null;
  price: string;
  openingStock: string;
  sku: string;
  barcode: string;
  weightKg: string;
  deliveryCharge: string;
  deliveryMode: 'default' | 'adjustable' | null;
  packAmount: string;
  active: boolean;
}

/** A combination's key: its options, whatever the attributes' order. */
export const keyOf = (optionIds: readonly string[]): string => [...optionIds].sort().join('&');

export function variantCount(splits: readonly SplitAttribute[]): number {
  return splits.reduce((count, split) => count * split.options.length, 1);
}

/** ATR-14: past 100 variants nothing can be saved until options go. */
export const overLimit = (splits: readonly SplitAttribute[]): boolean =>
  variantCount(splits) > MAX_VARIANTS_PER_PRODUCT;

/** Every combination of the options, the first attribute's outermost, as the server plans them. */
export function combinations(splits: readonly SplitAttribute[]): string[][] {
  if (splits.length === 0 || overLimit(splits)) return [];
  return splits.reduce<string[][]>(
    (all, split) => all.flatMap((ids) => split.options.map((option) => [...ids, option.id])),
    [[]],
  );
}

export const blankRow = (optionIds: string[]): VariantRow => ({
  optionIds,
  id: null,
  price: '',
  openingStock: '',
  sku: '',
  barcode: '',
  weightKg: '',
  deliveryCharge: '',
  deliveryMode: null,
  packAmount: '',
  active: true,
});

/** The rows for the options as they now stand: a row kept keeps what was typed; one the product had comes back. */
export function reconcile(
  splits: readonly SplitAttribute[],
  rows: readonly VariantRow[],
  saved: readonly VariantRow[],
): VariantRow[] {
  const typed = new Map(rows.map((row) => [keyOf(row.optionIds), row]));
  const stored = new Map(saved.map((row) => [keyOf(row.optionIds), row]));
  return combinations(splits).map((optionIds) => {
    const key = keyOf(optionIds);
    const found = typed.get(key) ?? stored.get(key);
    return found ? { ...found, optionIds } : blankRow(optionIds);
  });
}

const typedOf = (stored: string | null): string => (stored === null ? '' : String(Number(stored)));

export function rowOf(variant: ProductDetail['variants'][number]): VariantRow {
  return {
    optionIds: variant.optionIds,
    id: variant.id,
    price: typedOf(variant.price),
    openingStock: '',
    sku: variant.sku ?? '',
    barcode: variant.barcode ?? '',
    weightKg: typedOf(variant.weightKg),
    deliveryCharge: typedOf(variant.deliveryCharge),
    deliveryMode: variant.deliveryMode,
    packAmount: typedOf(variant.packAmount),
    active: variant.active,
  };
}

export function splitsOf(product: Pick<ProductDetail, 'variantAttributes'>): SplitAttribute[] {
  return product.variantAttributes.map((attribute) => ({
    attributeId: attribute.attributeId,
    name: attribute.name,
    options: attribute.options.map((option) => ({ id: option.id, value: option.value })),
  }));
}

const textOf = (typed: string): string | null => (typed.trim() === '' ? null : typed.trim());
const amountOf = (typed: string): number | undefined =>
  typed.trim() === '' ? undefined : Number(typed.trim());

/**
 * ATR-05, INV-03, INV-24: each variant as the server takes it; a new one's stock on the shelf, or its pack. PF-06: its
 * own price only where it differs from the product's (`main`), else null, following the product; PF-07's কেনা দাম as
 * the cost of the units a new item starts with.
 */
export function variantsBody(
  rows: readonly VariantRow[],
  options: { shared: boolean; opening: boolean; main: string; cost?: string },
) {
  return rows.map((row) => {
    const opening = options.opening && !options.shared ? amountOf(row.openingStock) : undefined;
    const pack = options.shared ? amountOf(row.packAmount) : undefined;
    const cost =
      opening !== undefined && opening > 0 && options.cost ? amountOf(options.cost) : undefined;
    return {
      optionIds: row.optionIds,
      price: ownItemPrice(row.price, options.main),
      sku: textOf(row.sku),
      barcode: textOf(row.barcode),
      weightKg: amountOf(row.weightKg) ?? null,
      deliveryCharge: amountOf(row.deliveryCharge) ?? null,
      deliveryMode: row.deliveryMode,
      active: row.active,
      ...(opening === undefined ? {} : { openingStock: opening }),
      ...(pack === undefined ? {} : { packAmount: pack }),
      ...(cost === undefined ? {} : { openingUnitCost: cost }),
    };
  });
}

/** PD-11, ATR-14: whether new photos may be designs: never a combo, nor a product with orders and no designs yet. */
export function mayHaveDesigns(o: {
  combo: boolean;
  hasOrders: boolean;
  designs: number;
  splits: readonly SplitAttribute[];
  designAttributeId: string | null;
}): boolean {
  if (o.combo || o.designAttributeId === null) return false;
  if (o.designs > 0) return true;
  if (o.hasOrders) return false;
  return (
    o.splits.filter((split) => split.attributeId !== o.designAttributeId).length <
    MAX_VARIANT_ATTRIBUTES
  );
}

/**
 * PD-1: the splits and rows once the designs change: the design split first (where it is, if it was), gone with the last
 * design; rows keep what was typed in them, by their options.
 */
export function withDesignSplit<T extends ProductForm>(
  form: T,
  designAttributeId: string | null,
  word: string,
): T {
  if (designAttributeId === null) return form;
  const had = form.splits.some((split) => split.attributeId === designAttributeId);
  if (form.designs.length === 0 && !had) return form;
  const labels = designLabels(form.designs, form.nextDesignNumber, word);
  const split: SplitAttribute | null =
    form.designs.length > 0
      ? {
          attributeId: designAttributeId,
          name: word,
          options: form.designs.map((design) => ({
            id: design.key,
            value: labels.get(design.key) ?? design.name,
          })),
        }
      : null;
  const at = form.splits.findIndex((each) => each.attributeId === designAttributeId);
  const splits =
    split === null
      ? form.splits.filter((each) => each.attributeId !== designAttributeId)
      : at >= 0
        ? form.splits.map((each, index) => (index === at ? split : each))
        : [split, ...form.splits];
  const shape = (list: readonly SplitAttribute[]): string =>
    list.map((each) => `${each.attributeId}:${keyOf(each.options.map((o) => o.id))}`).join(';');
  if (shape(splits) === shape(form.splits)) return { ...form, splits };
  return {
    ...form,
    splits,
    variants: splits.length === 0 ? [] : reconcile(splits, form.variants, form.savedRows),
  };
}

// ---------------------------------------------------------------- the form

/** PRD-17: the product's own chart (a table, or a picture), or none of its own: its category's. */
export interface ChartForm {
  own: boolean;
  mode: 'table' | 'picture';
  rows: string[][];
  image: { id: string; url: string } | null;
}

export const BLANK_CHART: string[][] = [
  ['', ''],
  ['', ''],
];

export function chartOf(view: SizeChartView | null): ChartForm {
  if (view?.source === 'product') {
    return view.image
      ? {
          own: true,
          mode: 'picture',
          rows: BLANK_CHART,
          image: { id: view.image.id, url: view.image.urls.main },
        }
      : { own: true, mode: 'table', rows: view.rows ?? BLANK_CHART, image: null };
  }
  return { own: false, mode: 'table', rows: view?.rows ?? BLANK_CHART, image: null };
}

/** A table as kept: rows and columns left empty dropped (PRD-17's limits are on what is kept). */
export function trimmedChart(rows: readonly (readonly string[])[]): string[][] {
  const kept = rows.filter((row) => row.some((cell) => cell.trim() !== ''));
  const width = Math.max(1, ...kept.map((row) => row.length));
  const columns = Array.from({ length: width }, (_, index) => index).filter((index) =>
    kept.some((row) => (row[index] ?? '').trim() !== ''),
  );
  const table = kept.map((row) => columns.map((index) => (row[index] ?? '').trim()));
  return table.length > 0 && columns.length > 0 ? table : BLANK_CHART;
}

/** The product's own chart as the server takes it; null when it follows its category's. */
export function chartBody(chart: ChartForm): { rows: string[][] } | { imageId: string } | null {
  if (!chart.own) return null;
  if (chart.mode === 'picture') return chart.image ? { imageId: chart.image.id } : null;
  return { rows: trimmedChart(chart.rows) };
}

/** What a new product starts with from its shop's type (PST-02); counting starts only with a count (§7.50). */
export interface FormSettings {
  stockUnit: string;
  lowStockThreshold: string;
  batchTracked: boolean;
  serialTracked: boolean;
  serialFormat: string;
}

export function settingsFrom(defaults: ProductDefaults | null): FormSettings {
  return {
    stockUnit: defaults?.stockUnit ?? 'piece',
    lowStockThreshold: defaults ? String(Number(defaults.lowStockThreshold)) : '5',
    batchTracked: defaults?.batchTracked ?? false,
    serialTracked: defaults?.serialTracked ?? false,
    serialFormat: defaults?.serialFormat ?? 'any',
  };
}

/** What the add and edit form holds while it is typed (D-07, the product form v2's PF-01…PF-13). */
export interface ProductForm extends DesignState {
  name: string;
  price: string;
  description: string;
  categoryIds: string[];
  primaryCategoryId: string | null;
  videoId: string | null;
  splits: SplitAttribute[];
  variants: VariantRow[];
  /** The rows the saved product has, so an option taken out and put back comes back as it was. */
  savedRows: VariantRow[];
  /** PD-14: the number the next new design takes. */
  nextDesignNumber: number;
  deliveryZoneIds: string[];
  chart: ChartForm;
  /**
   * Decision 8: a product with one item keeps its stock in আরও সেটিংস › স্টক, this box; several keep theirs on each
   * row (PF-06). Every box empty is no count.
   */
  stock: { box: string };
  settings: FormSettings;
  /** PF-12 (PRD-08): its own payment policy, or null for the shop's; a partial advance's amount. */
  paymentPolicy: PaymentPolicy | null;
  advanceAmount: string;
  /** QD-01..QD-07: its one rule's line as typed (an empty box is none). */
  quantityRule: RuleDraft;
  /** PF-08 (MNU-01): its add-ons as typed; `groups`, the modifier groups it was saved with (kept as they are). */
  addOns: ProductAddOn[];
  groups: AddOnGroupShape[];
  /** PF-07: its weight (kg), whether the shop shows it, a one-item product's SKU and barcode, a new one's cost. */
  weightKg: string;
  active: boolean;
  sku: string;
  barcode: string;
  cost: string;
}

export const NEW_PRODUCT: ProductForm = {
  imageIds: [],
  photoDesigns: {},
  designs: [],
  name: '',
  price: '',
  description: '',
  categoryIds: [],
  primaryCategoryId: null,
  videoId: null,
  splits: [],
  variants: [],
  savedRows: [],
  nextDesignNumber: 1,
  deliveryZoneIds: [],
  chart: { own: false, mode: 'table', rows: BLANK_CHART, image: null },
  stock: { box: '' },
  settings: settingsFrom(null),
  paymentPolicy: null,
  advanceAmount: '',
  quantityRule: NO_RULE,
  addOns: [],
  groups: [],
  weightKg: '',
  active: true,
  sku: '',
  barcode: '',
  cost: '',
};

export function formOf(product: ProductDetail): ProductForm {
  const rows = product.variantAttributes.length === 0 ? [] : product.variants.map(rowOf);
  const only = product.variantAttributes.length === 0 ? product.variants[0] : undefined;
  return {
    ...designStateOf(product),
    name: product.name,
    price: String(Number(product.basePrice)),
    description: product.description ?? '',
    categoryIds: product.categoryIds,
    primaryCategoryId: product.primaryCategoryId,
    videoId: product.video?.id ?? null,
    splits: splitsOf(product),
    variants: rows,
    savedRows: rows,
    nextDesignNumber: product.nextDesignNumber,
    deliveryZoneIds: product.deliveryZoneIds,
    chart: chartOf(product.sizeChart),
    stock: { box: '' },
    settings: {
      stockUnit: product.stockUnit,
      lowStockThreshold: '',
      batchTracked: product.batchTracked,
      serialTracked: product.serialTracked,
      serialFormat: '',
    },
    paymentPolicy: product.paymentPolicy,
    advanceAmount: typedOf(product.advanceAmount),
    quantityRule: draftOf(product.quantityRule ?? null),
    addOns: addOnsOf(product.modifierGroups),
    groups: product.modifierGroups,
    weightKg: typedOf(product.weightKg),
    active: product.active,
    sku: only?.sku ?? '',
    barcode: only?.barcode ?? '',
    cost: '',
  };
}

/** A price as typed: Latin digits, at most two decimals ("450", "99.5"). */
export const PRICE = /^\d+(\.\d{1,2})?$/;

export type FormProblem = 'required' | 'notAPrice' | 'tooManyVariants' | 'notACount';

type ProblemField = 'name' | 'price' | 'variants' | 'items' | 'stock' | 'advance';

/**
 * What Save finds wrong before asking the server (PRD-01, decision 1: a name and a price are all a product needs, with
 * a photo or a video, which the screen asks for). An item's price or count that isn't one; a partial advance with no
 * amount. Stock boxes left empty are never a problem (decision 8: they count 0).
 */
export function problemsOf(form: ProductForm): Partial<Record<ProblemField, FormProblem>> {
  const problems: Partial<Record<ProblemField, FormProblem>> = {};
  if (form.name.trim() === '') problems.name = 'required';
  if (form.price.trim() === '') problems.price = 'required';
  else if (!PRICE.test(form.price.trim())) problems.price = 'notAPrice';
  if (overLimit(form.splits)) problems.variants = 'tooManyVariants';
  if (form.variants.some((row) => row.price.trim() !== '' && !PRICE.test(row.price.trim())))
    problems.items = 'notAPrice';
  const counts = form.variants.length > 1 ? form.variants.map((row) => row.openingStock) : [];
  if (counts.some((count) => countProblem(count, form.settings.stockUnit) !== null))
    problems.stock = 'notACount';
  if (
    form.paymentPolicy === 'partial_advance' &&
    (form.advanceAmount.trim() === '' || !PRICE.test(form.advanceAmount.trim()))
  )
    problems.advance = form.advanceAmount.trim() === '' ? 'required' : 'notAPrice';
  return problems;
}

/** Whether the product has more than one item: its stock is then each item's (PF-06), else one box (PF-07). */
export const manyItems = (form: Pick<ProductForm, 'variants'>): boolean => form.variants.length > 1;

/** The stock boxes as typed: each item's, or the one box. */
const typedStock = (form: ProductForm): string[] =>
  manyItems(form) ? form.variants.map((row) => row.openingStock) : [form.stock.box];

/**
 * Whether a new product counts its stock (decision 8): batches and serials always do; otherwise only once a count is
 * typed in any box, and then every item counts, an empty box as 0.
 */
export function countsStock(form: ProductForm): boolean {
  if (form.settings.batchTracked || form.settings.serialTracked) return true;
  return itemStockOf(typedStock(form)).tracked;
}

/** PF-08: the add-ons as the server keeps them, the product's other modifier groups as they were. */
export const addOnsBody = (form: Pick<ProductForm, 'groups' | 'addOns'>, name: string) =>
  withFlatAddOns(form.groups, form.addOns, name);

/** PF-12: the policy and a partial advance's amount, as the server takes them (only a partial advance has one). */
function policyFields(form: Pick<ProductForm, 'paymentPolicy' | 'advanceAmount'>) {
  return {
    paymentPolicy: form.paymentPolicy,
    advanceAmount:
      form.paymentPolicy === 'partial_advance' ? (amountOf(form.advanceAmount) ?? null) : null,
  };
}

/**
 * POST /products (PRD-01, PD-16, INV-03, the product form v2): a new product with its photos as designs, its designs ×
 * sizes × colours (and the seller's own option), each item's own price where it differs, its stock (none counted when
 * every box is empty, else each item's count, an empty box as 0), its add-ons, payment policy, weight, where it delivers
 * and its size chart, in one request. `addOnsName` names the add-ons' group for a product that had none.
 */
export function createBody(
  form: ProductForm,
  labels: ReadonlyMap<string, string>,
  addOnsName = 'অ্যাড-অন',
) {
  const manual = !form.settings.batchTracked && !form.settings.serialTracked;
  const stock = itemStockOf(typedStock(form));
  const counted = !manual || stock.tracked;
  const opening = manual && stock.tracked;
  const chart = chartBody(form.chart);
  const rows = form.variants.map((row, at) => ({
    ...row,
    openingStock: opening ? String(stock.counts[manyItems(form) ? at : 0] ?? 0) : '',
  }));
  const only = {
    sku: textOf(form.sku),
    barcode: textOf(form.barcode),
    openingStock: stock.counts[0] ?? 0,
    cost: amountOf(form.cost),
  };
  const variantPart =
    form.splits.length > 0
      ? {
          variantAttributes: form.splits.map((split) => ({
            attributeId: split.attributeId,
            optionIds: split.options.map((option) => option.id),
          })),
          variants: variantsBody(rows, {
            shared: false,
            opening,
            main: form.price,
            cost: form.cost,
          }),
        }
      : opening || only.sku !== null || only.barcode !== null
        ? {
            variants: [
              {
                optionIds: [],
                ...(only.sku === null ? {} : { sku: only.sku }),
                ...(only.barcode === null ? {} : { barcode: only.barcode }),
                ...(opening ? { openingStock: only.openingStock } : {}),
                ...(opening && only.openingStock > 0 && only.cost !== undefined
                  ? { openingUnitCost: only.cost }
                  : {}),
              },
            ],
          }
        : {};
  const addOns = addOnsBody(form, addOnsName);
  const weight = amountOf(form.weightKg);
  return {
    name: form.name.trim(),
    basePrice: Number(form.price.trim()),
    description: form.description.trim() === '' ? null : form.description,
    categoryIds: form.categoryIds,
    primaryCategoryId: form.primaryCategoryId,
    active: form.active,
    stockTracking: counted ? 'tracked' : 'not_tracked',
    stockUnit: form.settings.stockUnit,
    lowStockThreshold: Number(form.settings.lowStockThreshold) || 0,
    batchTracked: counted && form.settings.batchTracked,
    serialTracked: counted && form.settings.serialTracked,
    ...(form.paymentPolicy === null ? {} : policyFields(form)),
    // QD-1: a complete line is its rule.
    ...(ruleBody(form.quantityRule) ? { quantityRule: ruleBody(form.quantityRule) } : {}),
    ...(addOns.length > 0 ? { modifierGroups: addOns } : {}),
    ...(weight === undefined ? {} : { weightKg: weight }),
    ...(form.designs.length > 0
      ? imagesBody(form, labels)
      : form.imageIds.length > 0
        ? { imageIds: form.imageIds }
        : {}),
    ...(form.videoId ? { videoId: form.videoId } : {}),
    ...variantPart,
    ...(form.deliveryZoneIds.length > 0 ? { deliveryZoneIds: form.deliveryZoneIds } : {}),
    ...(chart ? { sizeChart: chart } : {}),
  };
}

/** One part of an edit, saved by its own request (agreed for Slice 11.7a, point 7). */
export type EditPart =
  | { part: 'fields'; body: Record<string, unknown> }
  | { part: 'images'; body: ReturnType<typeof imagesBody> }
  | { part: 'variants'; body: { variantAttributes: unknown[]; variants: unknown[] } }
  | { part: 'zones'; body: { zoneIds: string[] } }
  | { part: 'chart'; body: ReturnType<typeof chartBody> }
  | { part: 'video'; body: { mediaId: string | null } };

const sameList = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((each, index) => each === b[index]);

const photosText = (state: DesignState): string =>
  JSON.stringify([
    state.imageIds.map((id) => [id, state.photoDesigns[id] ?? null]),
    state.designs.map((design) => [design.key, design.name.trim()]),
  ]);

const rowsText = (form: ProductForm): string =>
  JSON.stringify([
    form.splits.map((split) => [split.attributeId, split.options.map((option) => option.id)]),
    form.variants.map((row) => [
      keyOf(row.optionIds),
      ownItemPrice(row.price, form.price),
      row.active,
      row.sku.trim(),
      row.barcode.trim(),
    ]),
    form.splits.length === 0 ? [form.sku.trim(), form.barcode.trim()] : [],
  ]);

const addOnsText = (addOns: readonly ProductAddOn[]): string =>
  JSON.stringify(
    addOns
      .filter((addOn) => addOn.name.trim() !== '')
      .map((addOn) => [addOn.name.trim(), Number(addOn.price.trim()) || 0, addOn.imageId ?? null]),
  );

/**
 * An edit sends only what changed, part by part: the fields (PF-07, PF-08, PF-12's among them), the photos before the
 * variants (which name the designs the photos save makes, PD-16), where it delivers, its size chart, its video.
 */
export function changedParts(
  saved: ProductForm,
  form: ProductForm,
  labels: ReadonlyMap<string, string>,
  sharedStock: boolean,
  addOnsName = 'অ্যাড-অন',
): EditPart[] {
  const fields: Record<string, unknown> = {};
  if (form.name.trim() !== saved.name.trim()) fields.name = form.name.trim();
  if (form.price.trim() !== saved.price.trim()) fields.basePrice = Number(form.price.trim());
  if (form.description !== saved.description)
    fields.description = form.description.trim() === '' ? null : form.description;
  if (
    !sameList([...form.categoryIds].sort(), [...saved.categoryIds].sort()) ||
    form.primaryCategoryId !== saved.primaryCategoryId
  ) {
    fields.categoryIds = form.categoryIds;
    fields.primaryCategoryId = form.primaryCategoryId;
  }
  if (
    form.paymentPolicy !== saved.paymentPolicy ||
    (form.paymentPolicy === 'partial_advance' &&
      form.advanceAmount.trim() !== saved.advanceAmount.trim())
  )
    Object.assign(fields, policyFields(form));
  // QD-1: the rule, once its line is complete or emptied (null removes it).
  const rule = ruleBody(form.quantityRule);
  if (rule !== undefined && JSON.stringify(rule) !== JSON.stringify(ruleBody(saved.quantityRule)))
    fields.quantityRule = rule;
  if (addOnsText(form.addOns) !== addOnsText(saved.addOns))
    fields.modifierGroups = addOnsBody(form, addOnsName);
  if (form.weightKg.trim() !== saved.weightKg.trim())
    fields.weightKg = amountOf(form.weightKg) ?? null;
  if (form.active !== saved.active) fields.active = form.active;
  if (form.settings.stockUnit !== saved.settings.stockUnit)
    fields.stockUnit = form.settings.stockUnit;
  const parts: EditPart[] = [];
  if (Object.keys(fields).length > 0) parts.push({ part: 'fields', body: fields });
  if (photosText(saved) !== photosText(form))
    parts.push({ part: 'images', body: imagesBody(form, labels) });
  if (rowsText(saved) !== rowsText(form)) {
    parts.push({
      part: 'variants',
      body: {
        variantAttributes: form.splits.map((split) => ({
          attributeId: split.attributeId,
          optionIds: split.options.map((option) => option.id),
        })),
        variants:
          form.splits.length === 0
            ? [{ optionIds: [], sku: textOf(form.sku), barcode: textOf(form.barcode) }]
            : variantsBody(form.variants, {
                shared: sharedStock,
                opening: false,
                main: form.price,
              }),
      },
    });
  }
  if (!sameList([...saved.deliveryZoneIds].sort(), [...form.deliveryZoneIds].sort()))
    parts.push({ part: 'zones', body: { zoneIds: form.deliveryZoneIds } });
  const chart = chartBody(form.chart);
  if (JSON.stringify(chartBody(saved.chart)) !== JSON.stringify(chart))
    parts.push({ part: 'chart', body: chart });
  if (form.videoId !== saved.videoId)
    parts.push({ part: 'video', body: { mediaId: form.videoId } });
  return parts;
}

/** PD-16: each new design's id, found by one of its photos in the product the photos save answered. */
export function savedDesignIds(state: DesignState, product: ProductDetail): Map<string, string> {
  const ids = new Map<string, string>();
  for (const design of state.designs) {
    if (design.id !== null) continue;
    const photo = photosOf(state, design.key)[0];
    const found = product.images.find((image) => image.id === photo)?.designId;
    if (found) ids.set(design.key, found);
  }
  return ids;
}

/** Option ids with each new design's key swapped for its id. */
export const withIdsFor = (optionIds: readonly string[], ids: ReadonlyMap<string, string>) =>
  optionIds.map((id) => ids.get(id) ?? id);

/** PRD-03, PRD-15: ticking a category files the product there, the first ticked primary. */
export function toggleCategory(
  form: Pick<ProductForm, 'categoryIds' | 'primaryCategoryId'>,
  id: string,
): Pick<ProductForm, 'categoryIds' | 'primaryCategoryId'> {
  if (!form.categoryIds.includes(id))
    return {
      categoryIds: [...form.categoryIds, id],
      primaryCategoryId: form.primaryCategoryId ?? id,
    };
  const categoryIds = form.categoryIds.filter((each) => each !== id);
  return {
    categoryIds,
    primaryCategoryId:
      form.primaryCategoryId === id ? (categoryIds[0] ?? null) : form.primaryCategoryId,
  };
}

/** An attribute's split taken out, or given these options (PF-04, PF-05: sizes, colours, the seller's own), the rows following. */
export function withSizes(
  form: ProductForm,
  attribute: { id: string; name: string },
  options: readonly UsedOption[],
): ProductForm {
  const at = form.splits.findIndex((split) => split.attributeId === attribute.id);
  const split: SplitAttribute = {
    attributeId: attribute.id,
    name: attribute.name,
    options: [...options],
  };
  const splits =
    options.length === 0
      ? form.splits.filter((each) => each.attributeId !== attribute.id)
      : at >= 0
        ? form.splits.map((each, index) => (index === at ? split : each))
        : [...form.splits, split];
  return {
    ...form,
    splits,
    variants: splits.length === 0 ? [] : reconcile(splits, form.variants, form.savedRows),
  };
}

/** The product form v2's name for the same thing: any attribute's split. */
export const withOptions = withSizes;

/**
 * Decision 6 (ATR-14): whether one more option may split the product: at most MAX_VARIANT_ATTRIBUTES, the designs
 * counting as one.
 */
export const mayAddOption = (form: Pick<ProductForm, 'splits'>): boolean =>
  form.splits.length < MAX_VARIANT_ATTRIBUTES;

/**
 * Decision 6: whether options given (an attribute and how many values it is given now, 0 taking it out) keep the
 * product within MAX_VARIANT_ATTRIBUTES splits and MAX_VARIANTS_PER_PRODUCT items.
 */
export function optionsFit(
  splits: readonly SplitAttribute[],
  changes: readonly { attributeId: string; count: number }[],
): boolean {
  const counts = new Map(splits.map((split) => [split.attributeId, split.options.length]));
  for (const each of changes) {
    if (each.count === 0) counts.delete(each.attributeId);
    else counts.set(each.attributeId, each.count);
  }
  const items = [...counts.values()].reduce((all, count) => all * count, 1);
  return counts.size <= MAX_VARIANT_ATTRIBUTES && items <= MAX_VARIANTS_PER_PRODUCT;
}

/** PF-02, PF-04: one factor of the items: the designs, or an option, and how many it has. */
export interface MatrixPart {
  attributeId: string;
  /** 'design' for the designs, 'size', 'colour', or the seller's own option's name. */
  kind: 'design' | 'size' | 'colour' | 'other';
  name: string;
  count: number;
}

/**
 * Decision 7 (PF-02, PF-04): the items the options make: designs × sizes × colours (× the seller's own option), each a
 * factor in the splits' order; a product with no split is one item.
 */
export function itemMatrix(
  form: Pick<ProductForm, 'splits'>,
  ids: { design: string | null; size: string | null; colour: string | null },
): { parts: MatrixPart[]; items: number } {
  const parts = form.splits.map((split): MatrixPart => ({
    attributeId: split.attributeId,
    kind:
      split.attributeId === ids.design
        ? 'design'
        : split.attributeId === ids.size
          ? 'size'
          : split.attributeId === ids.colour
            ? 'colour'
            : 'other',
    name: split.name,
    count: split.options.length,
  }));
  return { parts, items: parts.length === 0 ? 1 : variantCount(form.splits) };
}

/** PF-06: one item's row: its options, its label (the values besides its design), its price and stock as typed. */
export interface ItemRow {
  optionIds: string[];
  label: string;
  price: string;
  stock: string;
  /** Its price differs from the product's (the box is drawn amber). */
  differs: boolean;
}

/** PF-06: the items grouped by design (its key; null for a product without designs), in the variants' order. */
export function itemGroups(
  form: Pick<ProductForm, 'splits' | 'variants' | 'price'>,
  designAttributeId: string | null,
): { design: string | null; rows: ItemRow[] }[] {
  const designs = new Set(
    form.splits
      .find((split) => split.attributeId === designAttributeId)
      ?.options.map((o) => o.id) ?? [],
  );
  const names = new Map(
    form.splits
      .filter((split) => split.attributeId !== designAttributeId)
      .flatMap((split) => split.options.map((option) => [option.id, option.value] as const)),
  );
  const groups: { design: string | null; rows: ItemRow[] }[] = [];
  for (const row of form.variants) {
    const design = row.optionIds.find((id) => designs.has(id)) ?? null;
    const item: ItemRow = {
      optionIds: row.optionIds,
      label: row.optionIds.flatMap((id) => names.get(id) ?? []).join(' · '),
      price: row.price.trim() === '' ? form.price.trim() : row.price.trim(),
      stock: row.openingStock,
      differs: ownItemPrice(row.price, form.price) !== null,
    };
    const found = groups.find((group) => group.design === design);
    if (found) found.rows.push(item);
    else groups.push({ design, rows: [item] });
  }
  return groups;
}

/** PF-06: an item's price or stock box typed, by its options. */
export function withItem(
  rows: readonly VariantRow[],
  optionIds: readonly string[],
  patch: Partial<Pick<VariantRow, 'price' | 'openingStock' | 'sku' | 'barcode'>>,
): VariantRow[] {
  const key = keyOf(optionIds);
  return rows.map((row) => (keyOf(row.optionIds) === key ? { ...row, ...patch } : row));
}

/** PF-06's "সবগুলোর দাম একসাথে", "সবগুলোর স্টক একসাথে": every item takes the one number. */
export function withEveryItem(
  rows: readonly VariantRow[],
  patch: Partial<Pick<VariantRow, 'price' | 'openingStock'>>,
): VariantRow[] {
  return rows.map((row) => ({ ...row, ...patch }));
}

// ---------------------------------------------------------------- size, colour and the seller's own options

/** A colour (or any value) as PF-04 and PF-09 offer it: its name and its swatch. */
export interface ValueChoice {
  value: string;
  pick: SwatchPick;
  /** A picture swatch's address, to draw it. */
  image: string | null;
}

/** A value's swatch as the seller picked it, from what the server says it carries (ATR-18). */
export function pickOf(option: Pick<UsedOption, 'swatchColor' | 'swatchImage'>): SwatchPick {
  if (option.swatchImage) return { kind: 'picture', mediaId: option.swatchImage.id };
  if (option.swatchColor) return { kind: 'colour', hex: option.swatchColor };
  return { kind: 'none' };
}

const sameValue = (a: string, b: string): boolean =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * PF-04's colour chips (decision 5): the palette's ready colours named in the app's language, the shop's own colours that
 * carry a swatch, and the product's; each name once, the product's first.
 */
export function colourChoices(
  language: 'bn' | 'en',
  colour: Pick<Attribute, 'options'> | undefined,
  chosen: readonly UsedOption[],
): ValueChoice[] {
  const list: ValueChoice[] = [];
  const add = (choice: ValueChoice): void => {
    if (!list.some((each) => sameValue(each.value, choice.value))) list.push(choice);
  };
  for (const option of chosen)
    add({
      value: option.value,
      pick: pickOf(option),
      image: option.swatchImage?.urls.thumbnail ?? null,
    });
  for (const colourOf of READY_COLOURS)
    add({ value: colourOf[language], pick: { kind: 'colour', hex: colourOf.hex }, image: null });
  for (const option of colour?.options ?? []) {
    const own = option.scope === 'shop' && option.retired !== true;
    if (own && (option.swatchColor || option.swatchImage))
      add({
        value: option.value,
        pick: pickOf(option),
        image: option.swatchImage?.urls.thumbnail ?? null,
      });
  }
  return list;
}

/** An attribute the shop sees by its name (PF-05: the seller's own option reuses it), never the designs'. */
export function attributeNamed(
  attributes: readonly Attribute[],
  name: string,
  designAttributeId: string | null,
): Attribute | undefined {
  return attributes.find(
    (each) => !each.retired && each.id !== designAttributeId && sameValue(each.name, name),
  );
}

/**
 * The options as the product uses them, from what the server answered for the values asked (in the asked order), each
 * with the swatch it carries.
 */
export function usedOptionsOf(
  values: readonly string[],
  answered: readonly AttributeOption[],
): UsedOption[] {
  return values.flatMap((value) => {
    const found = answered.find((option) => sameValue(option.value, value));
    return found
      ? [
          {
            id: found.id,
            value: found.value,
            swatchColor: found.swatchColor ?? null,
            swatchImage: found.swatchImage ?? null,
          },
        ]
      : [];
  });
}

/**
 * PF-09, PF-10: whether a value's swatch should be painted: a pick that differs from what it carries, on the shop's own
 * value (a platform value keeps its colour, ATR-18).
 */
export function needsPaint(option: AttributeOption, pick: SwatchPick): boolean {
  if (option.scope !== 'shop' || pick.kind === 'none') return false;
  const now = pickOf(option);
  if (pick.kind === 'colour')
    return now.kind !== 'colour' || now.hex.toUpperCase() !== pick.hex.toUpperCase();
  return now.kind !== 'picture' || now.mediaId !== pick.mediaId;
}

// ---------------------------------------------------------------- the list and the product page

/** D-01's stock line under a row's name: what it can sell, "কম" when low, "স্টক শেষ" when out, or not counted. */
export type StockLine =
  | { kind: 'untracked' }
  | { kind: 'out' }
  | { kind: 'sell'; n: number; low: boolean }
  | { kind: 'combo' }
  | { kind: 'state'; state: StockState };

export function stockLineOf(product: ProductSummary): StockLine {
  if (product.kind === 'combo') return { kind: 'combo' };
  if (product.stockTracking === undefined) return { kind: 'state', state: product.stockState };
  if (product.stockTracking === 'not_tracked') return { kind: 'untracked' };
  const n = Number(product.available ?? 0);
  if (product.stockState === 'out' || n <= 0) return { kind: 'out' };
  return { kind: 'sell', n: wholeOr(n), low: product.stockState === 'low' };
}

const wholeOr = (n: number): number => Math.round(n * 1000) / 1000;

/** A row's price: one price, or its lowest to highest when its variants differ. */
export function priceRange(product: Pick<ProductSummary, 'basePrice' | 'minPrice' | 'maxPrice'>): {
  from: string;
  to: string | null;
} {
  const from = product.minPrice ?? product.basePrice;
  const to = product.maxPrice ?? product.basePrice;
  return Number(from) === Number(to) ? { from, to: null } : { from, to };
}

/** The Products list's segments the app offers (D-02): everything not archived, or the archived ones. */
export interface ListFilter {
  search: string;
  categoryId: string | null;
  archived: boolean;
}

export const NO_FILTER: ListFilter = { search: '', categoryId: null, archived: false };

/** GET /products's query (PRD-12): a search, a category (or 'uncategorized'), archived, a page. */
export function listQuery(filter: ListFilter, page: number): string {
  const params = new URLSearchParams();
  if (filter.search.trim() !== '') params.set('search', filter.search.trim());
  if (filter.categoryId !== null) params.set('categoryId', filter.categoryId);
  if (filter.archived) params.set('archived', 'true');
  params.set('page', String(page));
  return params.toString();
}

/** D-04's grid: one cell per variant on sale, "design · size" with what it can sell, red when out, yellow when low. */
export interface StockCell {
  variantId: string;
  label: string;
  available: number;
  /** Held for orders not shipped yet, and on the shelf: "সব দেখুন"'s rows. */
  waiting: number;
  onHand: number;
  tone: 'ok' | 'low' | 'out';
}

export function stockCells(product: ProductDetail, stock: ProductStock): StockCell[] {
  const names = new Map(
    product.variantAttributes.flatMap((attribute) =>
      attribute.options.map((option) => [option.id, option.value] as const),
    ),
  );
  const order = new Map(product.variants.map((variant, index) => [variant.id, index]));
  return stock.variants
    .filter((row) => !row.retired && order.has(row.variantId))
    .sort((a, b) => (order.get(a.variantId) ?? 0) - (order.get(b.variantId) ?? 0))
    .map((row) => {
      const available = Number(row.available);
      return {
        variantId: row.variantId,
        label: row.optionIds.flatMap((id) => names.get(id) ?? []).join(' · ') || product.name,
        available: wholeOr(available),
        waiting: wholeOr(Number(row.reserved ?? 0)),
        onHand: wholeOr(Number(row.onHand ?? 0)),
        tone: row.state === 'out' || available <= 0 ? 'out' : row.state === 'low' ? 'low' : 'ok',
      };
    });
}

/** D-04's figures: what it can sell, what waits to ship, what is on hand (its shared stock's, or its variants'). */
export function stockTotals(stock: ProductStock): {
  canSell: number;
  waiting: number;
  onHand: number;
} {
  if (stock.shared)
    return {
      canSell: wholeOr(Number(stock.shared.available)),
      waiting: wholeOr(Number(stock.shared.reserved)),
      onHand: wholeOr(Number(stock.shared.onHand)),
    };
  const sum = (pick: (row: ProductStock['variants'][number]) => string | null): number =>
    wholeOr(stock.variants.reduce((total, row) => total + Number(pick(row) ?? 0), 0));
  return {
    canSell: sum((row) => row.available),
    waiting: sum((row) => row.reserved),
    onHand: sum((row) => row.onHand),
  };
}

/** The 30 days to today (Asia/Dhaka) the page's sales figures cover, as `dateFrom` and `dateTo`. */
export function lastThirtyDays(now: Date): { from: string; to: string } {
  const dhaka = new Date(now.getTime() + 6 * 60 * 60 * 1000);
  const to = dhaka.toISOString().slice(0, 10);
  const start = new Date(`${to}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - 29);
  return { from: start.toISOString().slice(0, 10), to };
}

/** LND-06: a product's landing link on the shop's own address (its own domain, else its Lytro address). */
export function productLink(host: string, productId: string): string {
  return `https://${host}/l/${productId}`;
}

/** The shop's address: its own domain while that serves, else `<slug>.<the platform's domain>`. */
export function shopHost(slug: string, ownDomain: string | null, siteUrl: string): string {
  if (ownDomain) return ownDomain;
  const platform = siteUrl.replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  return `${slug}.${platform}`;
}

/** D-18: a movement's kind, as the sketch groups them: sold, back, added, recounted, lost (and the rest). */
export type MovementKind = 'sold' | 'back' | 'added' | 'recount' | 'lost' | 'changed';

export function movementKind(movement: Pick<StockMovement, 'reason'>): MovementKind {
  switch (movement.reason) {
    case 'sale':
      return 'sold';
    case 'return_received':
      return 'back';
    case 'initial':
    case 'purchase_receipt':
      return 'added';
    case 'recount':
      return 'recount';
    case 'damaged':
    case 'lost':
    case 'expired':
      return 'lost';
    case 'manual_adjustment':
      return 'changed';
  }
}

/** A movement's amount as D-18 shows it: −1, +20. */
export function signed(delta: string): string {
  const n = wholeOr(Number(delta));
  return n > 0 ? `+${String(n)}` : n < 0 ? `−${String(Math.abs(n))}` : '0';
}

/** D-18 "সব ডিজাইন": every variant's first page of movements together, newest first. */
export function mergedMovements(
  pages: readonly { variantId: string; movements: readonly StockMovement[] }[],
): (StockMovement & { variantId: string })[] {
  return pages
    .flatMap((page) =>
      page.movements.map((movement) => ({ ...movement, variantId: page.variantId })),
    )
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : b.id - a.id));
}

// ---------------------------------------------------------------- shared photos (SH-15, SH-16)

export interface SharedItem {
  uri: string;
  mime: string;
}

/**
 * SH-16: what a share brings to a new product: its photos, the first PRODUCT_IMAGES_MAX kept, and its first video for the
 * video slot; how many photos came, and whether some were left out.
 */
export function sharedForProduct(items: readonly SharedItem[]): {
  photos: SharedItem[];
  video: SharedItem | null;
  photoCount: number;
  videoCount: number;
  capped: boolean;
} {
  const photos = items.filter((item) => item.mime.startsWith('image/'));
  const videos = items.filter((item) => item.mime.startsWith('video/'));
  return {
    photos: photos.slice(0, PRODUCT_IMAGES_MAX),
    video: videos[0] ?? null,
    photoCount: photos.length,
    videoCount: videos.length,
    capped: photos.length > PRODUCT_IMAGES_MAX,
  };
}

/** How many more photos a product may take (PRODUCT_IMAGES_MAX). */
export const photoRoom = (form: Pick<DesignState, 'imageIds'>): number =>
  Math.max(0, PRODUCT_IMAGES_MAX - form.imageIds.length);

// ---------------------------------------------------------------- the rest of the form's words

/** What the category row says: the primary category, and how many more. */
export function categoryText(
  form: Pick<ProductForm, 'categoryIds' | 'primaryCategoryId'>,
  categories: readonly CategorySummary[],
): { name: string | null; more: number } {
  if (form.categoryIds.length === 0) return { name: null, more: 0 };
  const primary = categories.find((each) => each.id === form.primaryCategoryId);
  return { name: primary?.name ?? null, more: Math.max(0, form.categoryIds.length - 1) };
}

/** PRD-17: the nearest category with a chart of its own, the primary one or one above it. */
export function categoryChart(
  primaryCategoryId: string | null,
  categories: readonly CategorySummary[],
): CategorySummary | null {
  let id = primaryCategoryId;
  for (let depth = 0; id && depth < 8; depth += 1) {
    const found = categories.find((each) => each.id === id);
    if (!found) return null;
    if (found.sizeChart || found.sizeChartImage) return found;
    id = found.parentId;
  }
  return null;
}

/**
 * The owner's fixes (2026-12-11, item 10), as the web's `coversCountry` (apps/dashboard/src/api/delivery.ts): a shop with
 * a zone for everywhere else and no zone it refuses delivers to the whole country, so a product with no zones chosen
 * reads "সারা বাংলাদেশ". Settings not read yet count as the country, the usual shop's.
 */
export function coversCountry(delivery: DeliverySettings | null): boolean {
  if (delivery === null) return true;
  return (
    delivery.zones.some((zone) => zone.isFallback) &&
    delivery.zones.every((zone) => !zone.noDelivery)
  );
}

/** DLV-07: the zones a product may be delivered to, by name; none chosen is wherever the shop delivers. */
export function zoneNames(
  ids: readonly string[],
  delivery: DeliverySettings | null,
  language: 'bn' | 'en',
): string[] {
  return (delivery?.zones ?? [])
    .filter((zone) => ids.includes(zone.id))
    .map((zone) => zone.label[language]);
}

/** Whether a stock count is a number the server takes: 0 or more, whole where the unit can't be split. */
export function countProblem(typed: string, unit: string): 'negative' | 'whole' | null {
  const text = typed.trim();
  if (text === '') return null;
  const n = Number(text);
  if (!Number.isFinite(n) || n < 0) return 'negative';
  if (unit === 'piece' && !Number.isInteger(n)) return 'whole';
  return null;
}

export type { StockTracking };

/** QD-07: the row's words -- quiet when unset, the rule in words when set. */
export function ruleRowText(draft: RuleDraft, unit: string): { text: string; set: boolean } {
  const min = Number(draft.min);
  if (draft.kind === null || !Number.isInteger(min) || min < 2) {
    return { text: cw('qdUnset'), set: false };
  }
  const amount = draft.kind === QuantityRuleKind.FreeDelivery ? null : Number(draft.amount);
  return {
    text: ruleText({ minQuantity: min, kind: draft.kind, amount }, unit, currentLanguage()),
    set: true,
  };
}
