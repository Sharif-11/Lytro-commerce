import {
  addOnsOf,
  itemStockOf,
  MAX_VARIANT_ATTRIBUTES,
  pricesDiffering,
  shownDesignName,
  StockTracking,
  READY_COLOURS,
  withFlatAddOns,
  type ProductAddOn,
} from '@lytronix/validators';
import type { OptionSwatch, UsedOption } from '@/types/product';
import type { AddOnGroup } from './add-ons';
import { photosOf, type DesignState, type FormDesign } from './photo-designs';
import type { ProductForm } from './product-form';
import { variantCount, type SplitAttribute, type VariantRow } from './variant-matrix';

// The product form v2 on the web (the owner 2026-12-14; the sketch's `pfw-*`): the photos strip, each item's price and
// stock, the options on the card and the add-ons, as pure rules. The shared ones (a design's shown name, an item's own
// price, the stock's tracking, the add-ons group) are @lytronix/validators'; these are the dashboard's own.

// ---------------------------------------------------------------- the photos strip

/**
 * `pfw-full` against `pfw-nodesign`: the strip shows one tile per design once the seller grouped photos (a design with
 * several photos) or named one; until then every photo is its own tile, as every photo is its own design.
 */
export function groupedStrip(state: DesignState): boolean {
  return state.designs.some(
    (design) => photosOf(state, design.key).length > 1 || shownDesignName(design.name) !== '',
  );
}

/** One tile of the strip: a photo (a design of its own, or a plain one), or, grouped, a design with its photos. */
export type StripTile =
  | { kind: 'photo'; photoId: string; plain: boolean; cover: boolean }
  | { kind: 'design'; key: string; photoIds: string[]; name: string };

/** The strip's tiles in the photos' order; grouped, a design sits where its cover does. */
export function stripTiles(state: DesignState, grouped: boolean): StripTile[] {
  const tiles: StripTile[] = [];
  state.imageIds.forEach((photoId, at) => {
    const key = state.photoDesigns[photoId] ?? null;
    if (!grouped || key === null) {
      tiles.push({ kind: 'photo', photoId, plain: key === null, cover: !grouped && at === 0 });
      return;
    }
    const photoIds = photosOf(state, key);
    if (photoIds[0] !== photoId) return;
    const design = state.designs.find((each) => each.key === key);
    tiles.push({ kind: 'design', key, photoIds, name: shownDesignName(design?.name) });
  });
  return tiles;
}

/**
 * The names sheet's answer (`pfw-designs`): a name typed is kept; a box left empty keeps a name never typed (its
 * numbered one stays stored for the parcel label and the SKU) and takes a typed one off, so the design goes back to it.
 */
export function withTypedNames(
  designs: readonly FormDesign[],
  names: Readonly<Record<string, string>>,
): FormDesign[] {
  return designs.map((design) => {
    const typed = (names[design.key] ?? '').trim();
    if (typed !== '') return { ...design, name: typed };
    return shownDesignName(design.name) === '' ? design : { ...design, name: '' };
  });
}

// ---------------------------------------------------------------- each item (`pfw-items`)

/** What the items page shows of one item: its row, its words ("গোলাপি · M · কালো"), its design, its colour. */
export interface ItemRow {
  row: VariantRow;
  label: string;
  designKey: string | null;
  swatch: OptionSwatch | null;
}

/** Each item in the table's order: its design's name only when typed, then its other options' values. */
export function itemRows(
  form: Pick<ProductForm, 'splits' | 'variants' | 'designs'>,
  designAttributeId: string | null,
): ItemRow[] {
  const designs = new Map(form.designs.map((design) => [design.key, design]));
  return form.variants.map((row) => {
    let designKey: string | null = null;
    let swatch: OptionSwatch | null = null;
    const words: string[] = [];
    for (const split of form.splits) {
      const option = split.options.find((each) => row.optionIds.includes(each.id));
      if (!option) continue;
      if (split.attributeId === designAttributeId) {
        designKey = option.id;
        const name = shownDesignName(designs.get(option.id)?.name);
        if (name !== '') words.push(name);
        continue;
      }
      if (swatch === null && (option.swatchColor !== null || option.swatchImage !== null))
        swatch = { swatchColor: option.swatchColor, swatchImage: option.swatchImage };
      words.push(option.value);
    }
    return { row, label: words.join(' · '), designKey, swatch };
  });
}

/** A price as typed, Latin digits, at most two decimals. */
const PRICE = /^\d+(\.\d{1,2})?$/;

/**
 * An item's price box as the form keeps it (`pfw-items`: the boxes start at the main price): the main price itself is
 * kept as nothing, so the item follows the product's price; any other typing is kept as typed.
 */
export function typedItemPrice(typed: string, main: string): string {
  const text = typed.trim();
  return PRICE.test(text) && PRICE.test(main.trim()) && Number(text) === Number(main.trim())
    ? ''
    : typed;
}

/** How many items have a price of their own ("2টির দাম আলাদা"). */
export const differingPrices = (form: Pick<ProductForm, 'variants' | 'price'>): number =>
  pricesDiffering(
    form.variants.map((row) => row.price),
    form.price,
  );

/** One factor of the items' sum: designs (or photos, ungrouped), sizes, colours, another option by its name. */
export interface ItemFactor {
  kind: 'designs' | 'photos' | 'sizes' | 'colours' | 'other';
  count: number;
  name: string;
}

/** `pfw-full`'s "3 ডিজাইন × 3 সাইজ × 2 রং = 18টি": the options in the product's order, and how many items they make. */
export function itemFactors(
  form: Pick<ProductForm, 'splits'>,
  ids: { design: string | null; size: string | null; colour: string | null },
  grouped: boolean,
): { factors: ItemFactor[]; items: number } {
  const factors = form.splits.map((split): ItemFactor => {
    const count = split.options.length;
    if (split.attributeId === ids.design)
      return { kind: grouped ? 'designs' : 'photos', count, name: split.name };
    if (split.attributeId === ids.size) return { kind: 'sizes', count, name: split.name };
    if (split.attributeId === ids.colour) return { kind: 'colours', count, name: split.name };
    return { kind: 'other', count, name: split.name };
  });
  return { factors, items: form.splits.length === 0 ? 1 : variantCount(form.splits) };
}

/**
 * A new product as v2 saves it (decision 8; createBody's input): the stock counted only once a number is typed -- one
 * box for a product of one item, a box per item otherwise, an empty one then 0 -- and every item's price that is the main
 * price sent as none. Batches and serials, which a shop type may count, always count.
 */
export function v2Body(form: ProductForm): ProductForm {
  const rows = form.variants.map((row) => ({
    ...row,
    price: typedItemPrice(row.price, form.price),
  }));
  const counted = form.settings.batchTracked || form.settings.serialTracked;
  const typed =
    form.splits.length === 0
      ? form.openingStock.trim() !== ''
      : itemStockOf(rows.map((row) => row.openingStock)).tracked;
  const tracked = counted || typed;
  return {
    ...form,
    variants: tracked ? rows : rows.map((row) => ({ ...row, openingStock: '' })),
    openingStock: tracked ? form.openingStock : '',
    sharedStock: false,
    sharedOpeningStock: '',
    settings: {
      ...form.settings,
      stockTracking: tracked ? StockTracking.Tracked : StockTracking.NotTracked,
      ...(tracked ? {} : { batchTracked: false, serialTracked: false }),
    },
  };
}

// ---------------------------------------------------------------- options on the card

/** How many more attributes may split the product (ATR-14: three, the designs one of them). */
export const optionRoom = (form: Pick<ProductForm, 'splits'>): number =>
  Math.max(0, MAX_VARIANT_ATTRIBUTES - form.splits.length);

/** The same text, whatever its case and spaces. */
const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/** A value among options, by its text. */
export function findByValue<T extends { value: string }>(
  options: readonly T[],
  value: string,
): T | undefined {
  return options.find((each) => same(each.value, value));
}

/** An attribute by its name, not retired. */
export function findByName<T extends { name: string; retired: boolean }>(
  attributes: readonly T[],
  name: string,
): T | undefined {
  return attributes.find((each) => !each.retired && same(each.name, name));
}

/** The platform's colour attribute ("Color", the library's; "Colour" as some shops' fixtures name it). */
export function colourAttributeOf<T extends { name: string; scope: string; retired: boolean }>(
  attributes: readonly T[],
): T | undefined {
  return attributes.find(
    (each) =>
      each.scope === 'platform' &&
      !each.retired &&
      ['color', 'colour'].includes(each.name.toLowerCase()),
  );
}

/**
 * The splits with one attribute's options set: taken out with its last option, its options replaced where it is, or
 * added last -- or before `beforeId`'s split where it has one (a size before a colour, so the items read "M · কালো").
 */
export function withSplit(
  splits: readonly SplitAttribute[],
  split: SplitAttribute,
  beforeId: string | null = null,
): SplitAttribute[] {
  if (split.options.length === 0)
    return splits.filter((each) => each.attributeId !== split.attributeId);
  const at = splits.findIndex((each) => each.attributeId === split.attributeId);
  if (at >= 0) return splits.map((each, index) => (index === at ? split : each));
  const before = splits.findIndex((each) => each.attributeId === beforeId);
  if (before >= 0) return [...splits.slice(0, before), split, ...splits.slice(before)];
  return [...splits, split];
}

/** A colour the size and colour sheet offers: its name, and its swatch as a colour or a picture. */
export interface ColourChoice extends OptionSwatch {
  value: string;
}

/**
 * The colours the size and colour sheet offers (PF-04): the palette's first ones in the shop's language, the shop's own
 * colours that carry a swatch, and the product's own -- each once, by its name.
 */
export function colourChoices(
  language: 'bn' | 'en',
  shopColours: readonly (UsedOption & { scope: string; retired: boolean })[],
  productColours: readonly UsedOption[],
): ColourChoice[] {
  const choices: ColourChoice[] = [];
  const add = (choice: ColourChoice): void => {
    if (!findByValue(choices, choice.value)) choices.push(choice);
  };
  for (const colour of productColours)
    add({ value: colour.value, swatchColor: colour.swatchColor, swatchImage: colour.swatchImage });
  for (const colour of READY_COLOURS)
    add({ value: colour[language], swatchColor: colour.hex, swatchImage: null });
  for (const colour of shopColours)
    if (colour.scope === 'shop' && !colour.retired && (colour.swatchColor ?? colour.swatchImage))
      add({
        value: colour.value,
        swatchColor: colour.swatchColor,
        swatchImage: colour.swatchImage,
      });
  return choices;
}

// ---------------------------------------------------------------- add-ons (`pfw-addons`)

/** An add-on as the add-ons card shows it: its name, extra price and picture, and that picture's thumbnail. */
export interface ShownAddOn extends ProductAddOn {
  thumbnail?: string | null;
}

/** Each picture's thumbnail the groups already hold, by its id. */
const thumbnailsOf = (groups: readonly AddOnGroup[]): Map<string, string> =>
  new Map(
    groups.flatMap((group) =>
      group.options.flatMap((option) =>
        option.imageId && option.thumbnail ? [[option.imageId, option.thumbnail] as const] : [],
      ),
    ),
  );

/** The product's plain add-ons, as the add-ons card lists them, each picture with its thumbnail. */
export function addOnsList(groups: readonly AddOnGroup[]): ShownAddOn[] {
  const thumbnails = thumbnailsOf(groups);
  return addOnsOf(groups).map((addOn) => ({
    ...addOn,
    thumbnail: addOn.imageId ? (thumbnails.get(addOn.imageId) ?? null) : null,
  }));
}

/**
 * The groups with the add-ons card's list in place (MNU-01), in the form's own shape: every picture kept by its id
 * (another group's too), with the thumbnail the card or the saved product gave it.
 */
export function withAddOnsList(
  groups: readonly AddOnGroup[],
  list: readonly ShownAddOn[],
  name: string,
): AddOnGroup[] {
  const thumbnails = thumbnailsOf(groups);
  for (const addOn of list)
    if (addOn.imageId && addOn.thumbnail) thumbnails.set(addOn.imageId, addOn.thumbnail);
  return withFlatAddOns(groups, list, name).map((group) => ({
    ...group,
    options: group.options.map((option) => ({
      name: option.name,
      priceChange: String(option.priceChange),
      isDefault: option.isDefault,
      imageId: option.imageId,
      thumbnail: option.imageId ? (thumbnails.get(option.imageId) ?? null) : null,
    })),
  }));
}

// ---------------------------------------------------------------- আরও সেটিংস' rows

/** What the স্টক row says on a new product: nothing set, the one item's count, or a count per item. */
export function newStockSummary(
  form: Pick<ProductForm, 'splits' | 'variants' | 'openingStock'>,
): { kind: 'none' } | { kind: 'one'; count: string } | { kind: 'items'; total: number } {
  if (form.splits.length === 0 || form.variants.length <= 1) {
    const typed =
      form.splits.length === 0
        ? form.openingStock.trim()
        : (form.variants[0]?.openingStock ?? '').trim();
    return typed === '' ? { kind: 'none' } : { kind: 'one', count: typed };
  }
  const { tracked, counts } = itemStockOf(form.variants.map((row) => row.openingStock));
  return tracked
    ? { kind: 'items', total: counts.reduce((sum, n) => sum + n, 0) }
    : { kind: 'none' };
}

/** What the SKU row says: made for the seller, the one item's own, or how many items have their own. */
export function skuSummary(
  form: Pick<ProductForm, 'splits' | 'variants' | 'single'>,
): { kind: 'auto' } | { kind: 'one'; sku: string } | { kind: 'items'; count: number } {
  if (form.splits.length === 0)
    return form.single.sku.trim() === ''
      ? { kind: 'auto' }
      : { kind: 'one', sku: form.single.sku.trim() };
  const count = form.variants.filter((row) => row.sku.trim() !== '').length;
  return count === 0 ? { kind: 'auto' } : { kind: 'items', count };
}
