import { describe, expect, it } from 'vitest';
import { AttributeDataType } from '@lytronix/validators';
import { NEW_PRODUCT } from '../src/lib/product-form';
import { extraOptionTypes, ownPrices, stockChips } from '../src/lib/short-edit';
import { reconcile, type SplitAttribute } from '../src/lib/variant-matrix';

// Edit is the short form too (TENANT-DASHBOARD-DESIGN §7.50a): what আরও সেটিংস says of a saved product.
const split = (attributeId: string, values: string[]): SplitAttribute => ({
  attributeId,
  name: attributeId,
  dataType: AttributeDataType.EnumSingle,
  unitKind: null,
  options: values.map((value) => ({
    id: `${attributeId}:${value}`,
    value,
    swatchColor: null,
    swatchImage: null,
  })),
});
const option = (id: string): string => id.split(':')[1] ?? '';
const held = (optionIds: string[], available: number, retired = false) => ({
  optionIds,
  available: available.toFixed(3),
  retired,
});

describe('the saved stock as chips (oe-edit-more)', () => {
  const designs = split('design', ['D1', 'D2']);
  const sizes = split('size', ['S', 'M']);

  it('groups by the first option, the rest after it, whatever order the ids come in', () => {
    const chips = stockChips(
      [designs, sizes],
      [
        held(['design:D1', 'size:S'], 4),
        held(['size:M', 'design:D1'], 6),
        held(['design:D2', 'size:S'], 2),
        held(['design:D2', 'size:M'], 0),
      ],
      option,
    );
    expect(chips).toEqual(['D1: S 4 · M 6', 'D2: S 2 · M 0']);
  });

  it('gives one option a chip each, and none one chip; a retired variant is left out', () => {
    expect(stockChips([sizes], [held(['size:S'], 3), held(['size:M'], 1, true)], option)).toEqual([
      'S 3',
    ]);
    expect(stockChips([], [held([], 9)], option)).toEqual(['9']);
  });
});

describe('the rows on edit (decided A and B)', () => {
  it('counts the variants with a price of their own', () => {
    const splits = [split('size', ['S', 'M', 'L'])];
    const variants = reconcile(splits, [], []).map((row, at) => ({
      ...row,
      price: at === 2 ? '1350' : '',
    }));
    expect(ownPrices({ ...NEW_PRODUCT, splits, variants })).toBe(1);
    expect(ownPrices(NEW_PRODUCT)).toBe(0);
  });

  it('counts the option types the card leaves out', () => {
    const form = {
      splits: [split('design', ['D1']), split('size', ['S']), split('colour', ['Red'])],
    };
    expect(extraOptionTypes(form, ['design', 'size'])).toBe(1);
    expect(extraOptionTypes(form, ['design'])).toBe(2);
  });
});
