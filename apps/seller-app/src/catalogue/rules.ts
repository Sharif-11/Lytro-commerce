import {
  MAX_VARIANT_ATTRIBUTES,
  MAX_VARIANTS_PER_PRODUCT,
  PRODUCT_IMAGES_MAX,
} from '@lytronix/validators/common';
import type {
  CategorySummary,
  DeliverySettings,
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

/** ATR-05, INV-03, INV-24: each variant as the server takes it; a new one's stock on the shelf, or its pack. */
export function variantsBody(
  rows: readonly VariantRow[],
  options: { shared: boolean; opening: boolean },
) {
  return rows.map((row) => {
    const opening = options.opening && !options.shared ? amountOf(row.openingStock) : undefined;
    const pack = options.shared ? amountOf(row.packAmount) : undefined;
    return {
      optionIds: row.optionIds,
      price: amountOf(row.price) ?? null,
      sku: textOf(row.sku),
      barcode: textOf(row.barcode),
      weightKg: amountOf(row.weightKg) ?? null,
      deliveryCharge: amountOf(row.deliveryCharge) ?? null,
      deliveryMode: row.deliveryMode,
      active: row.active,
      ...(opening === undefined ? {} : { openingStock: opening }),
      ...(pack === undefined ? {} : { packAmount: pack }),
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

/** What the add and edit form holds while it is typed (D-07). */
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
  /** §7.50: a new product's stock, one box for all, or split by design × size; empty is no count. */
  stock: { box: string; split: boolean };
  settings: FormSettings;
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
  stock: { box: '', split: false },
  settings: settingsFrom(null),
};

export function formOf(product: ProductDetail): ProductForm {
  const rows = product.variantAttributes.length === 0 ? [] : product.variants.map(rowOf);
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
    stock: { box: '', split: false },
    settings: {
      stockUnit: product.stockUnit,
      lowStockThreshold: '',
      batchTracked: product.batchTracked,
      serialTracked: product.serialTracked,
      serialFormat: '',
    },
  };
}

/** A price as typed: Latin digits, at most two decimals ("450", "99.5"). */
export const PRICE = /^\d+(\.\d{1,2})?$/;

export type FormProblem = 'required' | 'notAPrice' | 'tooManyVariants' | 'stockGaps';

/** What Save finds wrong before asking the server (PRD-01: a name and a price are all a product needs). */
export function problemsOf(
  form: ProductForm,
): Partial<Record<'name' | 'price' | 'variants' | 'stock', FormProblem>> {
  const problems: Partial<Record<'name' | 'price' | 'variants' | 'stock', FormProblem>> = {};
  if (form.name.trim() === '') problems.name = 'required';
  if (form.price.trim() === '') problems.price = 'required';
  else if (!PRICE.test(form.price.trim())) problems.price = 'notAPrice';
  if (overLimit(form.splits)) problems.variants = 'tooManyVariants';
  if (
    form.stock.split &&
    form.variants.some((row) => row.openingStock.trim() !== '') &&
    form.variants.some((row) => row.openingStock.trim() === '')
  )
    problems.stock = 'stockGaps';
  return problems;
}

/** Whether a new product counts its stock: batches and serials always do; otherwise only when a count was typed. */
export function countsStock(form: ProductForm): boolean {
  if (form.settings.batchTracked || form.settings.serialTracked) return true;
  return form.stock.split && form.variants.length > 1
    ? form.variants.some((row) => row.openingStock.trim() !== '')
    : form.stock.box.trim() !== '';
}

/**
 * POST /products (PRD-01, PD-16, INV-03, INV-24, §7.50): a new product with its photos as designs, its designs × sizes,
 * its stock, where it delivers and its size chart, in one request. No count typed: it counts none; one variant keeps the
 * box as its own; several share it (a pack of one each); split, each row keeps its own.
 */
export function createBody(form: ProductForm, labels: ReadonlyMap<string, string>) {
  const counted = countsStock(form);
  const manual = !form.settings.batchTracked && !form.settings.serialTracked;
  const box = form.stock.box.trim();
  const several = form.variants.length > 1;
  const shared = counted && manual && several && !form.stock.split && box !== '';
  const chart = chartBody(form.chart);
  const rows = shared
    ? form.variants.map((row) => ({ ...row, packAmount: row.packAmount.trim() || '1' }))
    : form.variants;
  const variantPart =
    form.splits.length > 0
      ? {
          variantAttributes: form.splits.map((split) => ({
            attributeId: split.attributeId,
            optionIds: split.options.map((option) => option.id),
          })),
          variants: variantsBody(rows, { shared, opening: counted && manual && form.stock.split }),
        }
      : counted && manual && box !== ''
        ? { variants: [{ optionIds: [], openingStock: Number(box) }] }
        : {};
  return {
    name: form.name.trim(),
    basePrice: Number(form.price.trim()),
    description: form.description.trim() === '' ? null : form.description,
    categoryIds: form.categoryIds,
    primaryCategoryId: form.primaryCategoryId,
    active: true,
    stockTracking: counted ? 'tracked' : 'not_tracked',
    stockUnit: form.settings.stockUnit,
    lowStockThreshold: Number(form.settings.lowStockThreshold) || 0,
    batchTracked: counted && form.settings.batchTracked,
    serialTracked: counted && form.settings.serialTracked,
    ...(form.designs.length > 0
      ? imagesBody(form, labels)
      : form.imageIds.length > 0
        ? { imageIds: form.imageIds }
        : {}),
    ...(form.videoId ? { videoId: form.videoId } : {}),
    ...variantPart,
    ...(shared ? { sharedStock: true, sharedOpeningStock: Number(box) } : {}),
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
    form.variants.map((row) => [keyOf(row.optionIds), row.price.trim(), row.active]),
  ]);

/**
 * An edit sends only what changed, part by part: the fields, the photos before the variants (which name the designs
 * the photos save makes, PD-16), where it delivers, its size chart, its video.
 */
export function changedParts(
  saved: ProductForm,
  form: ProductForm,
  labels: ReadonlyMap<string, string>,
  sharedStock: boolean,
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
            ? [{ optionIds: [], sku: null, barcode: null }]
            : variantsBody(form.variants, { shared: sharedStock, opening: false }),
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

/** D-10: a size's own price, on every variant of that size; empty sells at the product's price. */
export function withSizePrice(
  rows: readonly VariantRow[],
  sizeOptionId: string,
  price: string,
): VariantRow[] {
  return rows.map((row) => (row.optionIds.includes(sizeOptionId) ? { ...row, price } : row));
}

/** D-10: each size's own price as the rows hold it (the first row of that size), for the sheet's boxes. */
export function sizePrices(
  rows: readonly VariantRow[],
  sizes: readonly UsedOption[],
): Record<string, string> {
  return Object.fromEntries(
    sizes.map((size) => [
      size.id,
      rows.find((row) => row.optionIds.includes(size.id))?.price ?? '',
    ]),
  );
}

/** The size split taken out, or given these options (D-10), the rows following. */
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
