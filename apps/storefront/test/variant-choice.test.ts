import { AttributeDataType, StockState } from '@lytronix/validators/enums';
import { describe, expect, it } from 'vitest';
import type { ProductOption, ProductVariant } from '../src/lib/api/storefront-api';
import { nothingToOrder, VariantChoice } from '../src/lib/product/variant-choice';

const option = (attributeId: string, ...ids: string[]): ProductOption => ({
  attributeId,
  name: attributeId,
  dataType: AttributeDataType.EnumSingle,
  unitKind: null,
  designs: false,
  values: ids.map((id) => ({ id, value: id, swatchColor: null, swatchImage: null })),
});
const variant = (id: string, optionIds: string[], available = true): ProductVariant => ({
  id,
  optionIds,
  price: '100',
  stockState: available ? StockState.In : StockState.Out,
  available,
});

const options = [option('size', 'm', 'l'), option('colour', 'navy', 'white')];
const variants = [
  variant('m-navy', ['m', 'navy'], false),
  variant('m-white', ['white', 'm']),
  variant('l-navy', ['l', 'navy']),
];
const choice = new VariantChoice(options, variants);

describe('VariantChoice (SFT-04, ATR-07, LND-06)', () => {
  it('opens on the linked variant while it can be bought, else the first that can', () => {
    expect(choice.initial('l-navy')).toEqual({ size: 'l', colour: 'navy' });
    // Batch 4: a link to a switched-off variant opens on what can be bought, never on the switched-off one.
    expect(choice.initial('m-navy')).toEqual({ size: 'm', colour: 'white' });
    expect(choice.initial(null)).toEqual({ size: 'm', colour: 'white' });
    expect(choice.initial('no-such-variant')).toEqual({ size: 'm', colour: 'white' });
  });

  it('names the variant picked, whatever order its options are listed in', () => {
    expect(choice.variantFor({ size: 'm', colour: 'white' })?.id).toBe('m-white');
    expect(choice.variantFor({ size: 'l', colour: 'white' })).toBeNull();
    expect(choice.variantFor({ size: 'l' })).toBeNull();
  });

  it('marks a value that leads to nothing buyable with the other picks', () => {
    const picks = { size: 'm', colour: 'white' };
    expect(choice.canBuyWith(picks, 'colour', 'navy')).toBe(false);
    expect(choice.canBuyWith(picks, 'size', 'l')).toBe(false);
    expect(choice.canBuyWith({ size: 'l', colour: 'navy' }, 'size', 'l')).toBe(true);
  });

  it('offers only the values some buyable variant has (batch 4)', () => {
    expect(choice.offered('m')).toBe(true);
    expect(choice.offered('navy')).toBe(true);
    const off = new VariantChoice(options, [
      variant('m-white', ['m', 'white']),
      variant('l-navy', ['l', 'navy'], false),
    ]);
    expect(off.offered('l')).toBe(false);
    expect(off.offered('navy')).toBe(false);
  });

  it('moves the other picks to what can be bought with the new one, keeping what it can (batch 4)', () => {
    expect(choice.pick({ size: 'm', colour: 'white' }, 'colour', 'navy')).toEqual({
      size: 'l',
      colour: 'navy',
    });
    expect(choice.pick({ size: 'l', colour: 'navy' }, 'size', 'l')).toEqual({
      size: 'l',
      colour: 'navy',
    });
    // A choice not made yet stays unmade.
    expect(choice.pick({}, 'size', 'l')).toEqual({ size: 'l' });
  });

  it('knows a product with nothing to order (batch 4)', () => {
    expect(nothingToOrder({ variants })).toBe(false);
    expect(nothingToOrder({ variants: [variant('x', [], false)] })).toBe(true);
  });

  it('has the one variant of a product without options', () => {
    const single = new VariantChoice([], [variant('only', [])]);
    expect(single.initial(null)).toEqual({});
    expect(single.variantFor({})?.id).toBe('only');
  });
});
