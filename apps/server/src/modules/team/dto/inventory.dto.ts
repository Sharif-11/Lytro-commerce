import { z } from 'zod';
import { createZodDto } from 'nestjs-zod';
import {
  addSerialsSchema,
  addStockSchema,
  addStocksSchema,
  splitSharedStockSchema,
  checkSerialsSchema,
  correctSerialSchema,
  SerialStatus,
  BatchState,
  recordStockCheckSchema,
  SerialFormat,
  setStockSchema,
  StockReason,
  StockState,
  StockTracking,
  StockUnit,
  variantCostSchema,
  dateField,
} from '@lytronix/validators';

import { imageViewSchema, variantAttributeViewSchema } from './catalogue-response.dto';

// DTO classes built from the shared schemas, so each request shape is written once (ENGINEERING §4).
export class SetStockDto extends createZodDto(setStockSchema) {}
export class AddStockDto extends createZodDto(addStockSchema) {}
export class AddStocksDto extends createZodDto(addStocksSchema) {}
// Quick add (TENANT-DASHBOARD-DESIGN §7.4b): a shared stock split into each variant's own.
export class SplitSharedStockDto extends createZodDto(splitSharedStockSchema) {}
export class AddSerialsDto extends createZodDto(addSerialsSchema) {}
export class CorrectSerialDto extends createZodDto(correctSerialSchema) {}
export class CheckSerialsDto extends createZodDto(checkSerialsSchema) {}
export class VariantCostDto extends createZodDto(variantCostSchema) {}
export class RecordStockCheckDto extends createZodDto(recordStockCheckSchema) {}

// --- Responses. Cost fields are present only for a caller who may see cost (D3-9). ---

const actorSchema = z.object({ userId: z.string(), name: z.string().nullable() });
// INV-12: a batch named on a movement or a counted line.
const movedBatchSchema = z.object({
  id: z.string(),
  batchCode: z.string().nullable(),
  expiresOn: z.string().nullable(),
});

export const productStockViewSchema = z.object({
  productId: z.string(),
  // INV-25 (ORDERS-BEYOND-STOCK OB-10): after stock was added or counted up, how many waiting orders it went to.
  filledOrders: z.number().optional(),
  stockTracking: z.enum(StockTracking),
  stockUnit: z.enum(StockUnit),
  lowStockThreshold: z.string(),
  state: z.enum(StockState),
  // CMB-02, CMB-08: a combo's "can make" (null: no part counted) and the parts that keep it from being made.
  combo: z
    .object({
      canMake: z.number().nullable(),
      limitedBy: z
        .object({ position: z.number(), productName: z.string(), available: z.string() })
        .nullable(),
      issues: z.array(
        z.object({
          position: z.number(),
          productName: z.string(),
          reason: z.enum(['part_archived', 'part_off_sale', 'part_retired', 'no_choice_left']),
        }),
      ),
    })
    .nullable(),
  // INV-24: the stock the variants share, held by the product's stock holder; null when each holds its own.
  shared: z
    .object({
      variantId: z.string(),
      onHand: z.string(),
      reserved: z.string(),
      unsellable: z.string(),
      // INV-13, INV-15: units held for orders that expiry left with nothing sellable under them.
      reservedExpired: z.string(),
      available: z.string(),
      // PUR-05: ordered and not yet received on placed, open purchases; never available.
      incoming: z.string(),
      state: z.enum(StockState),
      avgCost: z.string().nullable().optional(),
    })
    .nullable(),
  variants: z.array(
    z.object({
      variantId: z.string(),
      optionIds: z.array(z.string()),
      sku: z.string().nullable(),
      retired: z.boolean(),
      onHand: z.string().nullable(),
      reserved: z.string().nullable(),
      unsellable: z.string().nullable(),
      reservedExpired: z.string().nullable(),
      available: z.string(),
      missingSerials: z.number().nullable(),
      incoming: z.string().nullable(),
      packAmount: z.string().nullable(),
      state: z.enum(StockState),
      avgCost: z.string().nullable().optional(),
    }),
  ),
});
export class ProductStockViewDto extends createZodDto(productStockViewSchema) {}

// The Stock page (Slice 11.9): each product's stock, its name, whether it is on sale, how it keeps its stock and its
// variant-defining attributes, its variants' option ids in their order; All, Low and Out counted.
export const stockPageSchema = z.object({
  products: z.array(
    productStockViewSchema.extend({
      name: z.string(),
      active: z.boolean(),
      batchTracked: z.boolean(),
      batchesOnCount: z.boolean(),
      serialTracked: z.boolean(),
      serialFormat: z.enum(SerialFormat),
      splits: z.array(variantAttributeViewSchema),
      image: imageViewSchema.nullable(),
    }),
  ),
  page: z.number(),
  limit: z.number(),
  total: z.number(),
  pages: z.number(),
  counts: z.object({ all: z.number(), low: z.number(), out: z.number() }),
});
export class StockPageDto extends createZodDto(stockPageSchema) {}

export const stockHistoryPageSchema = z.object({
  movements: z.array(
    z.object({
      id: z.number(),
      delta: z.string(),
      onHandAfter: z.string(),
      reason: z.enum(StockReason),
      unitCost: z.string().nullable().optional(),
      reference: z.object({ type: z.string(), id: z.string() }).nullable(),
      // CMB-05: a sale's or return's order, and the combo it went in.
      order: z
        .object({ id: z.string(), number: z.string().nullable(), combo: z.string().nullable() })
        .nullable(),
      batch: movedBatchSchema.nullable(),
      serials: z.array(z.string()),
      note: z.string().nullable(),
      actor: actorSchema.nullable(),
      createdAt: dateField(),
    }),
  ),
  page: z.number(),
  limit: z.number(),
  total: z.number(),
  pages: z.number(),
});
export class StockHistoryPageDto extends createZodDto(stockHistoryPageSchema) {}

// INV-07: values and costs are present only for a caller who may see cost (D3-9).
const stockCheckTotalsSchema = z.object({
  lines: z.number(),
  changed: z.number(),
  valueGained: z.string().optional(),
  valueLost: z.string().optional(),
  unknownCost: z.number().optional(),
});

const stockCheckSummarySchema = z.object({
  id: z.string(),
  // Slice 11.9: the shop's own number for it (#12).
  number: z.number(),
  note: z.string().nullable(),
  actor: actorSchema.nullable(),
  createdAt: dateField(),
  totals: stockCheckTotalsSchema,
});

export const stockCheckViewSchema = stockCheckSummarySchema.extend({
  lines: z.array(
    z.object({
      productId: z.string(),
      variantId: z.string(),
      productName: z.string().nullable(),
      optionIds: z.array(z.string()),
      batch: movedBatchSchema.nullable(),
      expected: z.string(),
      counted: z.string(),
      difference: z.string(),
      unitCost: z.string().nullable().optional(),
      value: z.string().nullable().optional(),
    }),
  ),
  // Slice 11.9: each counted product's variant-defining attributes, so a line is named as its product's screen names it.
  products: z.array(
    z.object({ productId: z.string(), splits: z.array(variantAttributeViewSchema) }),
  ),
});
export class StockCheckViewDto extends createZodDto(stockCheckViewSchema) {}

export const stockCheckPageSchema = z.object({
  checks: z.array(stockCheckSummarySchema),
  page: z.number(),
  limit: z.number(),
  total: z.number(),
  pages: z.number(),
});
export class StockCheckPageDto extends createZodDto(stockCheckPageSchema) {}

// INV-18: every figure is a value to the paisa, with what had no cost to count.
const movedFigureSchema = z.object({
  value: z.string(),
  movements: z.number(),
  unknownCost: z.number(),
});

// UOM-01: an amount of stock in one unit.
export const unitQuantitySchema = z.object({ unit: z.enum(StockUnit), quantity: z.string() });

export const inventoryFiguresSchema = z.object({
  dateFrom: z.string(),
  dateTo: z.string(),
  // D3-9: the whole, its amounts by unit, and the same by top-level category (null: products in none).
  stockValue: z.object({
    value: z.string(),
    unknownCost: z.number(),
    units: z.array(unitQuantitySchema),
    byCategory: z.array(
      z.object({
        categoryId: z.string().nullable(),
        name: z.string().nullable(),
        value: z.string(),
        unknownCost: z.number(),
        units: z.array(unitQuantitySchema),
      }),
    ),
  }),
  costOfGoodsSold: movedFigureSchema,
  losses: movedFigureSchema.extend({
    byReason: z.array(
      movedFigureSchema.extend({
        reason: z.enum(StockReason),
        units: z.array(unitQuantitySchema),
      }),
    ),
  }),
});
export class InventoryFiguresDto extends createZodDto(inventoryFiguresSchema) {}

// INV-12, INV-13: open batches holding stock, each with where it stands against its expiry.
const batchViewSchema = z.object({
  id: z.string(),
  variantId: z.string(),
  optionIds: z.array(z.string()),
  batchCode: z.string().nullable(),
  expiresOn: z.string().nullable(),
  noExpiry: z.boolean(),
  quantity: z.string(),
  receivedAt: dateField(),
  state: z.enum(BatchState),
});

export const productBatchesSchema = z.object({
  productId: z.string(),
  batches: z.array(batchViewSchema),
});
export class ProductBatchesDto extends createZodDto(productBatchesSchema) {}

export const shopBatchPageSchema = z.object({
  batches: z.array(
    batchViewSchema.extend({
      productId: z.string(),
      productName: z.string(),
      stockUnit: z.enum(StockUnit),
      avgCost: z.string().nullable().optional(),
    }),
  ),
  products: z.array(
    z.object({ productId: z.string(), splits: z.array(variantAttributeViewSchema) }),
  ),
  page: z.number(),
  limit: z.number(),
  total: z.number(),
  pages: z.number(),
});
export class ShopBatchPageDto extends createZodDto(shopBatchPageSchema) {}

// INV-14: one serial-numbered unit, and a page of them.
export const serialViewSchema = z.object({
  id: z.string(),
  variantId: z.string(),
  serial: z.string(),
  status: z.enum(SerialStatus),
  receivedMovementId: z.number().nullable(),
  leftMovementId: z.number().nullable(),
  createdAt: dateField(),
});
export class SerialViewDto extends createZodDto(serialViewSchema) {}

export const serialPageSchema = z.object({
  serials: z.array(serialViewSchema),
  page: z.number(),
  limit: z.number(),
  total: z.number(),
  pages: z.number(),
});
export class SerialPageDto extends createZodDto(serialPageSchema) {}

// INV-23: the entered serials a unit the shop holds already has, as stored.
export const serialCheckSchema = z.object({ taken: z.array(z.string()) });
export class SerialCheckDto extends createZodDto(serialCheckSchema) {}
