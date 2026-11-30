import type { ProductStock } from '@/types/attribute';
import type { ProductForm } from './product-form';
import type { SplitAttribute } from './variant-matrix';

// Edit is the short form too (TENANT-DASHBOARD-DESIGN §7.50a, the sketch's `oe-edit-more`): what আরও সেটিংস says of a
// saved product. Plain functions, so the tests read them too.

/**
 * A saved product's stock as chips: by its first option (a design) with the rest after it ("ডিজাইন 1: S 4 · M 6 ·
 * L 3"); one option, a chip each; none, one chip. What each can sell, as the product page counts it. Each option is
 * found among a variant's ids by itself, since a read may list them in another order.
 */
export function stockChips(
  splits: readonly SplitAttribute[],
  variants: readonly { optionIds: string[]; available: string; retired: boolean }[],
  option: (id: string) => string,
): string[] {
  const live = variants.filter((each) => !each.retired);
  const count = (each: { available: string }) => String(Number(each.available));
  const first = splits[0];
  if (!first) return live.map(count);
  const ofFirst = (ids: readonly string[]) =>
    ids.find((id) => first.options.some((each) => each.id === id)) ?? null;
  if (splits.length === 1) {
    return live.map((each) => `${option(ofFirst(each.optionIds) ?? '')} ${count(each)}`);
  }
  const groups = new Map<string, string[]>();
  for (const each of live) {
    const head = ofFirst(each.optionIds) ?? '';
    const rest = each.optionIds.filter((id) => id !== head).map(option);
    groups.set(head, [...(groups.get(head) ?? []), `${rest.join(' ')} ${count(each)}`]);
  }
  return [...groups].map(([head, parts]) => `${option(head)}: ${parts.join(' · ')}`);
}

/** What the product can sell in all: its shared stock's, or its live variants' together. */
export function stockTotal(stock: ProductStock): number {
  if (stock.shared) return Number(stock.shared.available);
  return stock.variants
    .filter((each) => !each.retired)
    .reduce((sum, each) => sum + Number(each.available), 0);
}

/** The option types beyond what the card shows as chips (a colour, a material), for the আরও অপশন row. */
export function extraOptionTypes(
  form: Pick<ProductForm, 'splits'>,
  shown: readonly string[],
): number {
  return form.splits.filter((split) => !shown.includes(split.attributeId)).length;
}

/** How many variants have a price of their own, for the আলাদা দাম row (decided A: the card's price is the default). */
export const ownPrices = (form: Pick<ProductForm, 'variants' | 'splits'>): number =>
  form.splits.length === 0 ? 0 : form.variants.filter((row) => row.price.trim() !== '').length;
