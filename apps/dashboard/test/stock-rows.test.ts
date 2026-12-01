import { describe, expect, it } from 'vitest';
import { StockState, StockTracking, StockUnit } from '@lytronix/validators';
import { stockRowsOf } from '../src/lib/stock-rows';
import type { ProductStock, VariantStock } from '../src/types/attribute';
import type { ProductDetail, VariantAttribute } from '../src/types/product';

// TENANT-DASHBOARD-DESIGN §7.50b: the product page's stock by design and size as stacked rows.

const option = (id: string, value: string, swatchColor: string | null = null) => ({
  id,
  value,
  swatchColor,
  swatchImage: null,
});

const attribute = (attributeId: string, name: string, options: ReturnType<typeof option>[]) =>
  ({ attributeId, name, dataType: 'text', unitKind: null, options }) as unknown as VariantAttribute;

const cell = (
  variantId: string,
  optionIds: string[],
  available: number,
  state: StockState = StockState.In,
  extra: Partial<VariantStock> = {},
): VariantStock => ({
  variantId,
  optionIds,
  retired: false,
  onHand: String(available),
  reserved: '0',
  available: String(available),
  missingSerials: null,
  incoming: null,
  state,
  ...extra,
});

function product(
  variantAttributes: VariantAttribute[],
  designs: ProductDetail['designs'] = [],
  prices: Record<string, string> = {},
): ProductDetail {
  return {
    variantAttributes,
    designs,
    variants: Object.entries(prices).map(([id, price]) => ({
      id,
      price,
      effectivePrice: price,
    })),
    images: [],
  } as unknown as ProductDetail;
}

const stockOf = (
  variants: VariantStock[],
  shared: ProductStock['shared'] = null,
): ProductStock => ({
  productId: 'p',
  stockUnit: StockUnit.Piece,
  stockTracking: StockTracking.Tracked,
  state: StockState.In,
  shared,
  variants,
});

const sizes = attribute('a-size', 'Size', [option('s', 'S'), option('m', 'M'), option('l', 'L')]);
const designsAttribute = attribute('a-design', 'Design', [option('d-1', ''), option('d-2', '')]);
const designs = [
  { id: 'd-1', name: '', number: 1, photoIds: ['i-1'] },
  { id: 'd-2', name: 'Stripe', number: 2, photoIds: ['i-2'] },
];

describe('stockRowsOf', () => {
  it('gives a row per design with its sizes as chips, in the product’s order', () => {
    const rows = stockRowsOf(
      product([designsAttribute, sizes], designs),
      stockOf([
        cell('v4', ['d-2', 'l'], 5),
        cell('v1', ['d-1', 's'], 4),
        cell('v2', ['m', 'd-1'], 1, StockState.Low),
        cell('v3', ['d-2', 's'], 0, StockState.Out, { reservedExpired: '1' }),
      ]),
    );
    expect(rows.map((row) => row.design?.id)).toEqual(['d-1', 'd-2']);
    expect(rows[0]?.chips.map((chip) => [chip.label, chip.count, chip.state])).toEqual([
      ['S', 4, StockState.In],
      ['M', 1, StockState.Low],
    ]);
    expect(rows[1]?.chips.map((chip) => [chip.label, chip.count, chip.short])).toEqual([
      ['S', 0, 1],
      ['L', 5, 0],
    ]);
    expect(rows[1]?.values).toEqual([]);
  });

  it('names a size with its own price, and leaves a retired variant out', () => {
    const rows = stockRowsOf(
      product([designsAttribute, sizes], designs, { v2: '1350.00' }),
      stockOf([
        cell('v1', ['d-1', 's'], 4),
        cell('v2', ['d-1', 'l'], 2),
        cell('v3', ['d-1', 'm'], 9, StockState.In, { retired: true }),
      ]),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.chips.map((chip) => [chip.label, chip.price])).toEqual([
      ['S', null],
      ['L', '1350.00'],
    ]);
  });

  it('rows several option types by the first ones, naming them, with the sizes as chips', () => {
    const colour = attribute('a-colour', 'Colour', [
      option('red', 'লাল', '#c00'),
      option('blue', 'নীল'),
    ]);
    const fabric = attribute('a-fabric', 'Fabric', [option('cotton', 'কটন')]);
    const rows = stockRowsOf(
      product([colour, sizes, fabric]),
      stockOf([
        cell('v1', ['red', 's', 'cotton'], 3),
        cell('v2', ['red', 'm', 'cotton'], 2),
        cell('v3', ['blue', 's', 'cotton'], 1),
      ]),
    );
    expect(rows.map((row) => row.values)).toEqual([
      ['লাল', 'কটন'],
      ['নীল', 'কটন'],
    ]);
    expect(rows[0]?.swatch).toEqual({ color: '#c00', image: null });
    expect(rows[0]?.chips.map((chip) => chip.label)).toEqual(['S', 'M']);
  });

  it('gives one unnamed row for sizes alone, and a count per design without sizes', () => {
    const alone = stockRowsOf(
      product([sizes]),
      stockOf([cell('v1', ['s'], 3), cell('v2', ['l'], 0, StockState.Out)]),
    );
    expect(alone).toHaveLength(1);
    expect(alone[0]?.design).toBeNull();
    expect(alone[0]?.values).toEqual([]);
    expect(alone[0]?.chips.map((chip) => chip.label)).toEqual(['S', 'L']);

    const byDesign = stockRowsOf(
      product([designsAttribute], designs),
      stockOf([cell('v1', ['d-1'], 3), cell('v2', ['d-2'], 1)]),
    );
    expect(byDesign.map((row) => row.chips.map((chip) => [chip.label, chip.count]))).toEqual([
      [[null, 3]],
      [[null, 1]],
    ]);
  });

  it('has no rows for a product without options or with one shared stock', () => {
    expect(stockRowsOf(product([]), stockOf([cell('v1', [], 3)]))).toEqual([]);
    expect(
      stockRowsOf(
        product([sizes]),
        stockOf([cell('v1', ['s'], 3)], {
          variantId: 'v0',
          onHand: '3',
          reserved: '0',
          available: '3',
          incoming: '0',
          state: StockState.In,
        }),
      ),
    ).toEqual([]);
  });
});
