import { draftOf, NO_RULE, ruleBody, type RuleDraft } from './quantity-rule';
import { ProductKind, StockTracking, StockUnit } from '@lytronix/validators';
import type { ProductDetail } from '@/types/product';
import { groupsBody, groupsOf, type AddOnGroup } from './add-ons';
import {
  batchBody,
  NO_BATCH,
  openingExtras,
  unitCostOf,
  type OpeningBatch,
  type SerialLine,
} from './opening';
import {
  BLANK_CHART,
  changedSettings,
  chartBody,
  chartOf,
  settingsBody,
  settingsFrom,
  settingsOf,
  type ChartForm,
  type ProductSettings,
} from './product-settings';
import {
  designStateOf,
  imagesBody,
  withIdsFor,
  type DesignState,
  type FormDesign,
} from './photo-designs';
import {
  descriptionOf,
  descriptionsBody,
  keyOf,
  rowsOf,
  splitsBody,
  splitsOf,
  variantsBody,
  type Description,
  type SplitAttribute,
  type VariantRow,
} from './variant-matrix';

/** A product with no options: its one variant's SKU and barcode, under More settings (agreed 2026-10-28). */
export interface SingleVariant {
  sku: string;
  barcode: string;
}

/** CMB-01: one part of a combo as the editor holds it: its product, how many as typed, the variants it may be. */
export interface ComboPart {
  productId: string;
  productName: string;
  stockUnit: StockUnit;
  quantity: string;
  variants: { variantId: string; label: string }[];
}

/**
 * What the product editor holds while it is typed (TENANT-DASHBOARD-DESIGN §7.4): Basics -- the photos in order and
 * the one video, the name, the price as typed, the categories with the primary one, the description -- whether it is on
 * sale (Slice 11.7a); its options and variants (Slice 11.7b): the attributes that split it, a row per variant, the
 * attributes that describe it or are asked when ordering, and whether its variants share one stock; and its stock,
 * delivery and payment settings, its size chart, where it delivers, and a new product's stock on the shelf (Slice
 * 11.7c).
 */
export interface ProductForm {
  /** CMB-01: an ordinary product or a combo, chosen when it is made; a combo's parts (§7.33). */
  kind: ProductKind;
  parts: ComboPart[];
  name: string;
  price: string;
  description: string;
  categoryIds: string[];
  primaryCategoryId: string | null;
  active: boolean;
  imageIds: string[];
  /** ATR-19 (PD-2): the design each photo shows, by its key; null for a plain photo. */
  photoDesigns: Record<string, string | null>;
  /** ATR-19 (PD-14): its designs in number order, new ones last. */
  designs: FormDesign[];
  videoId: string | null;
  splits: SplitAttribute[];
  variants: VariantRow[];
  descriptions: Description[];
  /** TAX-01: its tax class, null for none; left out on a new product, it takes the shop's default. */
  taxClassId: string | null | undefined;
  /** MNU-01: what's chosen when ordering it. */
  addOns: AddOnGroup[];
  sharedStock: boolean;
  /** INV-24: a new product's shared stock already on the shelf, in its unit, as typed. */
  sharedOpeningStock: string;
  /** INV-12, INV-10: on a batch-tracked product, the batch the shared stock is, with what each unit cost. */
  sharedOpeningBatch: OpeningBatch;
  settings: ProductSettings;
  /** INV-03: a new product with no options: its stock already on the shelf, as typed. */
  openingStock: string;
  /** INV-12, INV-14: that stock's batch, or its units' serials, as the product counts them. */
  openingBatch: OpeningBatch;
  openingSerials: SerialLine[];
  single: SingleVariant;
  /**
   * The product form v2's কেনা দাম (the owner 2026-12-14, PF-07): what each unit of a new product's stock cost, kept
   * with the stock typed (INV-10's unit cost); a batch-tracked product keeps it on its batch instead.
   */
  unitCost: string;
  /** DLV-07: the zones it may be delivered to; none for wherever the shop delivers. */
  deliveryZoneIds: string[];
  chart: ChartForm;
  /** QUANTITY-DISCOUNT-DESIGN §2: its one rule's line, as typed; an empty box is none. */
  quantityRule: RuleDraft;
}

/** A new product: nothing typed, on sale once saved, one default variant, the shop's defaults until they load. */
export const NEW_PRODUCT: ProductForm = {
  kind: ProductKind.Standard,
  parts: [],
  taxClassId: undefined,
  addOns: [],
  name: '',
  price: '',
  description: '',
  categoryIds: [],
  primaryCategoryId: null,
  active: true,
  imageIds: [],
  photoDesigns: {},
  designs: [],
  videoId: null,
  splits: [],
  variants: [],
  descriptions: [],
  sharedStock: false,
  sharedOpeningStock: '',
  sharedOpeningBatch: NO_BATCH,
  settings: settingsFrom(undefined),
  openingStock: '',
  openingBatch: NO_BATCH,
  openingSerials: [],
  single: { sku: '', barcode: '' },
  unitCost: '',
  deliveryZoneIds: [],
  chart: { own: false, mode: 'table', rows: BLANK_CHART, image: null },
  quantityRule: NO_RULE,
};

/** A price as the seller typed it, Western digits, at most two decimals ("450", "99.5"). */
const PRICE = /^\d+(\.\d{1,2})?$/;

/** A stored price as a field shows it: "450.00" is 450, "99.50" is 99.5. */
export function priceText(price: string): string {
  return String(Number(price));
}

/** The form a saved product opens with. */
export function formOf(product: ProductDetail): ProductForm {
  const only = product.variantAttributes.length === 0 ? product.variants[0] : undefined;
  return {
    kind: product.kind,
    parts: product.parts.map((part) => ({
      productId: part.variants[0]?.productId ?? '',
      productName: part.variants[0]?.productName ?? '',
      stockUnit: part.variants[0]?.stockUnit ?? StockUnit.Piece,
      quantity: String(Number(part.quantity)),
      variants: part.variants.map((each) => ({ variantId: each.variantId, label: each.label })),
    })),
    taxClassId: product.taxClass?.id ?? null,
    addOns: groupsOf(product),
    name: product.name,
    price: priceText(product.basePrice),
    description: product.description ?? '',
    categoryIds: product.categoryIds,
    primaryCategoryId: product.primaryCategoryId,
    active: product.active,
    ...designStateOf(product),
    videoId: product.video?.id ?? null,
    splits: splitsOf(product),
    variants: rowsOf(product),
    descriptions: product.attributes.map(descriptionOf),
    sharedStock: product.sharedStock,
    sharedOpeningStock: '',
    sharedOpeningBatch: NO_BATCH,
    settings: settingsOf(product),
    openingStock: '',
    openingBatch: NO_BATCH,
    openingSerials: [],
    single: { sku: only?.sku ?? '', barcode: only?.barcode ?? '' },
    unitCost: '',
    deliveryZoneIds: product.deliveryZoneIds,
    chart: chartOf(product.sizeChart),
    quantityRule: draftOf(product.quantityRule),
  };
}

/** What the editor finds wrong before asking the server (PRD-01: a name and a price are all a product needs). */
export type FormProblem = 'required' | 'notAPrice';

export function problemsOf(
  form: ProductForm,
): Partial<Record<'name' | 'price' | 'parts', FormProblem>> {
  const problems: Partial<Record<'name' | 'price' | 'parts', FormProblem>> = {};
  if (form.kind === ProductKind.Combo && form.parts.length === 0) problems.parts = 'required';
  if (form.name.trim() === '') problems.name = 'required';
  if (form.price.trim() === '') problems.price = 'required';
  else if (!PRICE.test(form.price.trim())) problems.price = 'notAPrice';
  return problems;
}

/** PRD-01, PRD-15: the product's own fields as the server takes them. A blank description is none. */
function fieldsOf(form: ProductForm) {
  return {
    name: form.name.trim(),
    basePrice: Number(form.price.trim()),
    description: form.description === '' ? null : form.description,
    categoryIds: form.categoryIds,
    primaryCategoryId: form.primaryCategoryId,
    active: form.active,
  };
}

const textOf = (typed: string): string | null => (typed.trim() === '' ? null : typed.trim());

/** What a new product's stock on the shelf carries: a batch-tracked one's batch, a serial-numbered one's serials. */
const kindOf = (form: ProductForm) => {
  const tracked = form.settings.stockTracking === StockTracking.Tracked;
  return {
    batch: tracked && form.settings.batchTracked,
    serial: tracked && form.settings.serialTracked,
  };
};

/**
 * ATR-11: the options and variants as one save takes them; with no splitting attribute, the one default variant, with
 * its SKU and barcode. `opening` says whether a new product counts its stock, so its variants carry what is already on
 * the shelf (INV-03), with its batch or serials (INV-12, INV-14).
 */
function variantPartOf(form: ProductForm, opening: boolean) {
  const kind = kindOf(form);
  if (form.splits.length === 0) {
    const shelf =
      opening && form.openingStock.trim() !== '' ? Number(form.openingStock.trim()) : undefined;
    return {
      variantAttributes: [],
      variants: [
        {
          optionIds: [],
          sku: textOf(form.single.sku),
          barcode: textOf(form.single.barcode),
          ...(shelf === undefined ? {} : { openingStock: shelf }),
          ...openingExtras(shelf, form.openingBatch, form.openingSerials, kind),
        },
      ],
    };
  }
  return {
    variantAttributes: splitsBody(form.splits),
    variants: variantsBody(form.variants, { shared: form.sharedStock, opening, ...kind }),
  };
}

/**
 * The product form v2's কেনা দাম (PF-07): each item with stock on the shelf keeps what one unit of it cost (INV-10); a
 * batch-tracked product's cost is its batch's, as before.
 */
function withUnitCost<T extends { variants: object[] }>(part: T, form: ProductForm): T {
  const typed = form.unitCost.trim();
  if (typed === '' || !PRICE.test(typed) || kindOf(form).batch) return part;
  return {
    ...part,
    variants: part.variants.map((variant) =>
      'openingStock' in variant &&
      typeof variant.openingStock === 'number' &&
      variant.openingStock > 0
        ? { ...variant, openingUnitCost: Number(typed) }
        : variant,
    ),
  };
}

/** Whether a new product's one variant says anything of its own. */
const singleSaysSomething = (form: ProductForm, opening: boolean): boolean =>
  form.single.sku.trim() !== '' ||
  form.single.barcode.trim() !== '' ||
  (opening && form.openingStock.trim() !== '');

/** CMB-01: a combo's parts as the server takes them. */
const partsBody = (parts: readonly ComboPart[]) =>
  parts.map((part) => ({
    quantity: Number(part.quantity),
    variantIds: part.variants.map((each) => each.variantId),
  }));

/** POST /products/combo-quote: the parts as they stand, with the price once it is one. */
export function comboQuoteBody(parts: readonly ComboPart[], price: string) {
  const typed = price.trim();
  return { parts: partsBody(parts), ...(PRICE.test(typed) ? { basePrice: Number(typed) } : {}) };
}

/**
 * CMB-01, CMB-07: a new combo is its own fields, its parts, its delivery and payment; no variants, no stock and no
 * add-ons of its own, whatever the shop's type would give a product.
 */
function comboBody(form: ProductForm) {
  const settings = settingsBody(form.settings);
  return {
    ...fieldsOf(form),
    kind: ProductKind.Combo,
    parts: partsBody(form.parts),
    weightKg: settings.weightKg,
    deliveryCharge: settings.deliveryCharge,
    paymentPolicy: settings.paymentPolicy,
    advanceAmount: settings.advanceAmount,
    ...(form.imageIds.length > 0 ? { imageIds: form.imageIds } : {}),
    ...(form.videoId ? { videoId: form.videoId } : {}),
    ...(form.taxClassId === undefined ? {} : { taxClassId: form.taxClassId }),
  };
}

/**
 * POST /products: a new product with its photos and video, its options and variants, its descriptions, its settings,
 * where it delivers and its size chart, in one request (agreed for Slice 11.7a, point 7; kept by 11.7b and 11.7c).
 */
export function createBody(form: ProductForm, labels: ReadonlyMap<string, string> = new Map()) {
  if (form.kind === ProductKind.Combo) return comboBody(form);
  const opening = form.settings.stockTracking === StockTracking.Tracked;
  const shelf = form.sharedOpeningStock.trim();
  const shared = form.sharedStock && form.splits.length > 0;
  const chart = chartBody(form.chart);
  // INV-12, INV-10: a shared stock on the shelf, on a batch-tracked product, is one batch with its unit cost.
  const sharedShelf = shared && opening && shelf !== '' && Number(shelf) > 0;
  const sharedBatch = sharedShelf && kindOf(form).batch ? batchBody(form.sharedOpeningBatch) : null;
  const sharedCost = sharedShelf && kindOf(form).batch ? unitCostOf(form.sharedOpeningBatch) : null;
  return {
    ...fieldsOf(form),
    ...settingsBody(form.settings),
    // ATR-19 (PD-16): with designs, the photos come with them, and the variants name a new design by its key.
    ...(form.designs.length > 0
      ? imagesBody(form, labels)
      : form.imageIds.length > 0
        ? { imageIds: form.imageIds }
        : {}),
    ...(form.videoId ? { videoId: form.videoId } : {}),
    ...(form.splits.length > 0 || singleSaysSomething(form, opening)
      ? withUnitCost(variantPartOf(form, opening), form)
      : {}),
    ...(form.descriptions.length > 0 ? { attributes: descriptionsBody(form.descriptions) } : {}),
    ...(form.taxClassId === undefined ? {} : { taxClassId: form.taxClassId }),
    ...(form.addOns.length > 0 ? { modifierGroups: groupsBody(form.addOns) } : {}),
    // QD-1: a complete line is its rule.
    ...(ruleBody(form.quantityRule) ? { quantityRule: ruleBody(form.quantityRule) } : {}),
    ...(shared ? { sharedStock: true } : {}),
    ...(shared && opening && shelf !== '' ? { sharedOpeningStock: Number(shelf) } : {}),
    ...(sharedBatch ? { sharedOpeningBatch: sharedBatch } : {}),
    ...(sharedCost === null ? {} : { sharedOpeningUnitCost: sharedCost }),
    ...(form.deliveryZoneIds.length > 0 ? { deliveryZoneIds: form.deliveryZoneIds } : {}),
    ...(chart ? { sizeChart: chart } : {}),
  };
}

/** TAX-01, MNU-01: saved with the product's own fields; add-ons as the whole list. */
interface TaxAndAddOns {
  taxClassId?: string | null;
  modifierGroups?: ReturnType<typeof groupsBody>;
  /** CMB-01: a combo's parts, the whole list. */
  parts?: ReturnType<typeof partsBody>;
  /** QD-1: its rule; null removes it. */
  quantityRule?: ReturnType<typeof ruleBody>;
}

/**
 * One part of an edit, saved by its own request: the product's own fields and settings, its options and variants, its
 * descriptions, where it delivers, its size chart (null takes its own off), its photos, or its video.
 */
export type EditPart =
  | {
      part: 'fields';
      body: Partial<ReturnType<typeof fieldsOf>> &
        ReturnType<typeof changedSettings> &
        TaxAndAddOns;
    }
  | { part: 'variants'; body: ReturnType<typeof variantPartOf> & { sharedStock?: boolean } }
  | { part: 'attributes'; body: { attributes: ReturnType<typeof descriptionsBody> } }
  | { part: 'zones'; body: { zoneIds: string[] } }
  | { part: 'chart'; body: ReturnType<typeof chartBody> }
  | { part: 'images'; body: ReturnType<typeof imagesBody> }
  | { part: 'video'; body: { mediaId: string | null } };

const same = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((each, index) => each === b[index]);

/** Whether the photos changed: their list or order, a photo's design, or a design's name (PD-2, PD-14). */
const photosText = (state: DesignState): string =>
  JSON.stringify([
    state.imageIds.map((id) => [id, state.photoDesigns[id] ?? null]),
    state.designs.map((design) => [design.key, design.name.trim()]),
  ]);

/** What the variant table and sheet save of a row, to tell whether it changed. */
const rowText = (row: VariantRow): string =>
  JSON.stringify([
    keyOf(row.optionIds),
    row.price.trim(),
    row.sku.trim(),
    row.packAmount.trim(),
    row.barcode.trim(),
    row.weightKg.trim(),
    row.deliveryCharge.trim(),
    row.adjustByWeight,
    row.active,
  ]);

const splitText = (form: ProductForm): string =>
  form.splits
    .map((split) => `${split.attributeId}:${split.options.map((option) => option.id).join(',')}`)
    .join(';');

/**
 * Whether the options or variants changed: an attribute, an option or its order, a row's own settings, or the one
 * variant's SKU or barcode.
 */
function variantsChanged(saved: ProductForm, form: ProductForm): boolean {
  return (
    splitText(saved) !== splitText(form) ||
    saved.sharedStock !== form.sharedStock ||
    saved.variants.map(rowText).join(';') !== form.variants.map(rowText).join(';') ||
    (form.splits.length === 0 &&
      (saved.single.sku.trim() !== form.single.sku.trim() ||
        saved.single.barcode.trim() !== form.single.barcode.trim()))
  );
}

const descriptionsText = (form: ProductForm): string =>
  JSON.stringify(descriptionsBody(form.descriptions));

/**
 * Agreed for Slice 11.7a (point 7): an edit sends only what changed, part by part -- the product's own fields and
 * settings that changed (the categories with their primary together), the options and variants when any of them
 * changed, the descriptions when one changed (Slice 11.7b), where it delivers and its size chart (Slice 11.7c), the
 * photos when their list or order changed, the video when it changed.
 */
export function changedParts(
  saved: ProductForm,
  form: ProductForm,
  labels: ReadonlyMap<string, string> = new Map(),
): EditPart[] {
  const before = fieldsOf(saved);
  const after = fieldsOf(form);
  const fields: Partial<typeof after> & ReturnType<typeof changedSettings> & TaxAndAddOns =
    changedSettings(saved.settings, form.settings);
  if (after.name !== before.name) fields.name = after.name;
  if (form.price.trim() !== saved.price.trim()) fields.basePrice = after.basePrice;
  if (after.description !== before.description) fields.description = after.description;
  if (
    !same([...after.categoryIds].sort(), [...before.categoryIds].sort()) ||
    after.primaryCategoryId !== before.primaryCategoryId
  ) {
    fields.categoryIds = after.categoryIds;
    fields.primaryCategoryId = after.primaryCategoryId;
  }
  if (after.active !== before.active) fields.active = after.active;
  if (form.taxClassId !== undefined && form.taxClassId !== saved.taxClassId) {
    fields.taxClassId = form.taxClassId;
  }
  if (JSON.stringify(groupsBody(form.addOns)) !== JSON.stringify(groupsBody(saved.addOns))) {
    fields.modifierGroups = groupsBody(form.addOns);
  }
  if (JSON.stringify(partsBody(form.parts)) !== JSON.stringify(partsBody(saved.parts))) {
    fields.parts = partsBody(form.parts);
  }
  // QD-1: the rule, once its line is complete or emptied (null removes it).
  const rule = ruleBody(form.quantityRule);
  if (rule !== undefined && JSON.stringify(rule) !== JSON.stringify(ruleBody(saved.quantityRule))) {
    fields.quantityRule = rule;
  }
  const parts: EditPart[] = [];
  if (Object.keys(fields).length > 0) parts.push({ part: 'fields', body: fields });
  // PD-16: the photos before the variants, which name the designs the photos save makes.
  if (photosText(saved) !== photosText(form))
    parts.push({ part: 'images', body: imagesBody(form, labels) });
  // Variants before descriptions: an attribute moving from one to the other leaves the first before joining the second.
  if (variantsChanged(saved, form)) {
    parts.push({
      part: 'variants',
      body: {
        ...variantPartOf(form, false),
        ...(form.sharedStock !== saved.sharedStock ? { sharedStock: form.sharedStock } : {}),
      },
    });
  }
  if (descriptionsText(saved) !== descriptionsText(form)) {
    parts.push({ part: 'attributes', body: { attributes: descriptionsBody(form.descriptions) } });
  }
  if (!same([...saved.deliveryZoneIds].sort(), [...form.deliveryZoneIds].sort())) {
    parts.push({ part: 'zones', body: { zoneIds: form.deliveryZoneIds } });
  }
  const chart = chartBody(form.chart);
  if (JSON.stringify(chartBody(saved.chart)) !== JSON.stringify(chart)) {
    parts.push({ part: 'chart', body: chart });
  }
  if (form.videoId !== saved.videoId)
    parts.push({ part: 'video', body: { mediaId: form.videoId } });
  return parts;
}

/** Whether anything typed is not saved yet, so leaving asks first (Part 13's `sh-leave`). */
export function isDirty(saved: ProductForm, form: ProductForm): boolean {
  return changedParts(saved, form).length > 0;
}

/**
 * PRD-03, PRD-15 (the prototype's `sh-category`): ticking a category files the product there, the first one ticked being
 * primary; unticking the primary passes it to the next one still ticked.
 */
export function toggleCategory(
  form: Pick<ProductForm, 'categoryIds' | 'primaryCategoryId'>,
  id: string,
): Pick<ProductForm, 'categoryIds' | 'primaryCategoryId'> {
  if (!form.categoryIds.includes(id)) {
    return {
      categoryIds: [...form.categoryIds, id],
      primaryCategoryId: form.primaryCategoryId ?? id,
    };
  }
  const categoryIds = form.categoryIds.filter((each) => each !== id);
  return {
    categoryIds,
    primaryCategoryId:
      form.primaryCategoryId === id ? (categoryIds[0] ?? null) : form.primaryCategoryId,
  };
}

/**
 * PD-16: the form once a photos save gave its new designs their ids: each new design's key becomes its id, in the
 * photos, the design split and the variants alike.
 */
export function withDesignIds(
  form: ProductForm,
  ids: ReadonlyMap<string, string>,
  product: ProductDetail | null = null,
): ProductForm {
  if (ids.size === 0) return form;
  // Its saved name and number, as the server gave them: an unnamed one keeps the number it was named by.
  const saved = new Map((product?.designs ?? []).map((design) => [design.id, design]));
  return {
    ...form,
    photoDesigns: Object.fromEntries(
      Object.entries(form.photoDesigns).map(([photo, key]) => [
        photo,
        key === null ? null : (ids.get(key) ?? key),
      ]),
    ),
    designs: form.designs.map((design) => {
      const id = ids.get(design.key);
      if (!id) return design;
      const stored = saved.get(id);
      return {
        key: id,
        id,
        number: stored?.number ?? design.number,
        name: stored?.name ?? design.name,
      };
    }),
    splits: form.splits.map((split) => ({
      ...split,
      options: split.options.map((option) => ({ ...option, id: ids.get(option.id) ?? option.id })),
    })),
    variants: form.variants.map((row) => ({ ...row, optionIds: withIdsFor(row.optionIds, ids) })),
  };
}

/** The rows with the ids of the variants the product now has, matched by their options. */
export function withIds(rows: readonly VariantRow[], product: ProductDetail | null): VariantRow[] {
  if (!product) return [...rows];
  const ids = new Map(product.variants.map((variant) => [keyOf(variant.optionIds), variant.id]));
  return rows.map((row) => ({ ...row, id: ids.get(keyOf(row.optionIds)) ?? row.id }));
}

/**
 * What is saved after an edit whose `parts` went through: those parts as typed, the rest as they were. Variants this
 * edit made take their ids from `product`, the product as the save left it.
 */
export function withSaved(
  saved: ProductForm,
  form: ProductForm,
  parts: readonly EditPart['part'][],
  product: ProductDetail | null = null,
): ProductForm {
  const next = { ...saved };
  if (parts.includes('fields')) {
    next.name = form.name;
    next.price = form.price;
    next.description = form.description;
    next.categoryIds = form.categoryIds;
    next.primaryCategoryId = form.primaryCategoryId;
    next.active = form.active;
    next.settings = form.settings;
    next.taxClassId = form.taxClassId;
    next.addOns = form.addOns;
    next.parts = form.parts;
  }
  if (parts.includes('variants')) {
    next.splits = form.splits;
    next.sharedStock = form.sharedStock;
    next.variants = withIds(form.variants, product);
    next.single = form.single;
  }
  if (parts.includes('attributes')) next.descriptions = form.descriptions;
  if (parts.includes('zones')) next.deliveryZoneIds = form.deliveryZoneIds;
  if (parts.includes('chart')) next.chart = form.chart;
  if (parts.includes('images')) {
    next.imageIds = form.imageIds;
    next.photoDesigns = form.photoDesigns;
    next.designs = form.designs;
  }
  if (parts.includes('video')) next.videoId = form.videoId;
  return next;
}
