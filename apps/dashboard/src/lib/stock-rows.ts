import type { StockState } from '@lytronix/validators';
import type { ProductStock, VariantStock } from '@/types/attribute';
import type { ProductDesign, ProductDetail, UsedOption } from '@/types/product';

/** One size of a row (or the row's own count when nothing sizes it): its count, state and any price of its own. */
export interface StockChip {
  variantId: string;
  /** The size's value ("XL"); null when the row has no sizes. */
  label: string | null;
  /** The variant's own price when it has one (TENANT-DASHBOARD-DESIGN §7.50b: "XL ৳1,350"); null for the product's. */
  price: string | null;
  count: number;
  state: StockState;
  /** OB-10: ordered beyond its stock, waiting for more. */
  short: number;
}

/** One stacked row: a design (or a colour, or whatever the first option is), named by what it is, with its sizes. */
export interface StockRow {
  key: string;
  /** The design the row is, when it is one: its photo and name come from it. */
  design: ProductDesign | null;
  /** The row's other options, in their order ("লাল", "কটন"). */
  values: string[];
  /** A cover for a row that isn't a design: its first option's swatch. */
  swatch: { color: string | null; image: string | null } | null;
  chips: StockChip[];
}

const SIZE_NAME = /^(size|sizes|সাইজ)$/i;

/**
 * TENANT-DASHBOARD-DESIGN §7.50b: a product's stock by design and size as stacked rows -- one row per first option
 * (a design, a colour), its title naming the others ("লাল · কটন"), the sizes as chips. The sizes are the option named
 * Size, else the last that isn't the design. A shared stock, or a product with no options, has no rows.
 */
export function stockRowsOf(product: ProductDetail, stock: ProductStock): StockRow[] {
  const attributes = product.variantAttributes;
  if (attributes.length === 0 || stock.shared !== null) return [];
  const designIds = new Set(product.designs.map((each) => each.id));
  const designAttribute =
    attributes.find((each) => each.options.some((option) => designIds.has(option.id))) ?? null;
  const others = attributes.filter((each) => each !== designAttribute);
  const sizes = others.find((each) => SIZE_NAME.test(each.name.trim())) ?? others.at(-1) ?? null;
  const rowAttributes = [
    ...(designAttribute ? [designAttribute] : []),
    ...others.filter((each) => each !== sizes),
  ];

  const live = stock.variants.filter((each) => !each.retired);
  const options = new Map<string, UsedOption>(
    attributes.flatMap((each) => each.options.map((option) => [option.id, option] as const)),
  );
  // Where each option sits in its own list, so the rows and chips keep the product's order.
  const place = new Map<string, number>(
    attributes.flatMap((each) => each.options.map((option, at) => [option.id, at] as const)),
  );
  const sizeIds = new Set(sizes?.options.map((option) => option.id) ?? []);
  const rowIdsOf = (variant: VariantStock): string[] =>
    rowAttributes.map(
      (attribute) =>
        variant.optionIds.find((id) => attribute.options.some((o) => o.id === id)) ?? '',
    );
  const priced = new Map(product.variants.map((each) => [each.id, each] as const));

  const rows = new Map<string, { ids: string[]; chips: (StockChip & { at: number })[] }>();
  for (const variant of live) {
    const ids = rowIdsOf(variant);
    const key = ids.join(' ');
    const row = rows.get(key) ?? { ids, chips: [] };
    rows.set(key, row);
    const sizeId = variant.optionIds.find((id) => sizeIds.has(id)) ?? null;
    const own = priced.get(variant.variantId);
    row.chips.push({
      variantId: variant.variantId,
      label: sizeId ? (options.get(sizeId)?.value ?? null) : null,
      price: own && own.price !== null ? own.effectivePrice : null,
      count: Number(variant.available),
      state: variant.state,
      short: Number(variant.reservedExpired ?? 0),
      at: sizeId ? (place.get(sizeId) ?? 0) : 0,
    });
  }

  const order = (ids: readonly string[]): number[] => ids.map((id) => place.get(id) ?? 0);
  return [...rows.entries()]
    .sort(([, a], [, b]) => {
      const left = order(a.ids);
      const right = order(b.ids);
      for (let at = 0; at < left.length; at += 1) {
        const diff = (left[at] ?? 0) - (right[at] ?? 0);
        if (diff !== 0) return diff;
      }
      return 0;
    })
    .map(([key, row]) => {
      const design = product.designs.find((each) => row.ids.includes(each.id)) ?? null;
      const values = row.ids
        .filter((id) => id !== '' && !designIds.has(id))
        .map((id) => options.get(id)?.value ?? '');
      const first = design ? null : options.get(row.ids[0] ?? '');
      return {
        key,
        design,
        values,
        swatch:
          first && (first.swatchColor !== null || first.swatchImage !== null)
            ? { color: first.swatchColor, image: first.swatchImage?.urls.thumbnail ?? null }
            : null,
        chips: row.chips
          .sort((a, b) => a.at - b.at)
          .map((chip) => ({
            variantId: chip.variantId,
            label: chip.label,
            price: chip.price,
            count: chip.count,
            state: chip.state,
            short: chip.short,
          })),
      };
    });
}
