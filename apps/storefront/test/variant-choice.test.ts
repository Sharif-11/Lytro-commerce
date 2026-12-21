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
  it('opens with nothing picked, every option still to pick (the owner, 2026-12-21)', () => {
    expect(choice.opening()).toEqual({});
    expect(choice.unpicked(choice.opening())).toEqual(['size', 'colour']);
    expect(choice.unpicked({ size: 'm' })).toEqual(['colour']);
    expect(choice.unpicked({ size: 'm', colour: 'white' })).toEqual([]);
    expect(choice.variantFor(choice.opening())).toBeNull();
  });

  it('counts an option offering a single value as chosen, one the shop switched off not counted', () => {
    const oneSize = new VariantChoice(
      [option('size', 'free'), option('colour', 'navy', 'white')],
      [variant('navy', ['free', 'navy']), variant('white', ['free', 'white'])],
    );
    expect(oneSize.opening()).toEqual({ size: 'free' });
    expect(oneSize.unpicked(oneSize.opening())).toEqual(['colour']);
    // Of two sizes, only L can be bought, so only L is shown.
    const oneLeft = new VariantChoice(options, [
      variant('m-white', ['m', 'white'], false),
      variant('l-navy', ['l', 'navy']),
      variant('l-white', ['l', 'white']),
    ]);
    expect(oneLeft.opening()).toEqual({ size: 'l' });
    // Nothing on sale at all: nothing shown, nothing to pick.
    const none = new VariantChoice(options, [variant('m-white', ['m', 'white'], false)]);
    expect(none.opening()).toEqual({});
    expect(none.unpicked({})).toEqual([]);
  });

  it('works the charge out for the cheapest that can be bought until everything is picked', () => {
    const priced = (id: string, price: string, available = true) => ({
      ...variant(id, [id], available),
      price,
    });
    const prices = new VariantChoice(
      [option('size', 's', 'm', 'l')],
      [priced('s', '900', false), priced('m', '1250.00'), priced('l', '1100.00')],
    );
    expect(prices.cheapest()?.id).toBe('l');
    // One price: the first that can be bought.
    expect(choice.cheapest()?.id).toBe('m-white');
    expect(new VariantChoice([], [variant('x', [], false)]).cheapest()).toBeNull();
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

  it('leaves a pick that cannot be had with the new one to be made again, never moving it (the owner, 2026-12-21)', () => {
    // M is not sold in navy: the size is to pick again, not L in its place.
    const picked = choice.pick({ size: 'm', colour: 'white' }, 'colour', 'navy');
    expect(picked).toEqual({ colour: 'navy' });
    expect(choice.unpicked(picked)).toEqual(['size']);
    expect(choice.pick({ size: 'l', colour: 'navy' }, 'size', 'l')).toEqual({
      size: 'l',
      colour: 'navy',
    });
    // A choice not made yet stays unmade.
    expect(choice.pick({}, 'size', 'l')).toEqual({ size: 'l' });
  });

  it('keeps as many of the other picks as can be had with the new one', () => {
    const three = new VariantChoice(
      [option('size', 'm', 'l'), option('colour', 'navy', 'white'), option('sleeve', 'half')],
      [
        variant('m-white-half', ['m', 'white', 'half']),
        variant('l-navy-half', ['l', 'navy', 'half']),
      ],
    );
    expect(three.pick({ size: 'm', colour: 'white', sleeve: 'half' }, 'colour', 'navy')).toEqual({
      colour: 'navy',
      sleeve: 'half',
    });
  });

  it('knows a product with nothing to order (batch 4)', () => {
    expect(nothingToOrder({ variants })).toBe(false);
    expect(nothingToOrder({ variants: [variant('x', [], false)] })).toBe(true);
  });

  it('has the one variant of a product without options', () => {
    const single = new VariantChoice([], [variant('only', [])]);
    expect(single.opening()).toEqual({});
    expect(single.unpicked({})).toEqual([]);
    expect(single.variantFor({})?.id).toBe('only');
  });
});
