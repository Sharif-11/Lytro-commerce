import type { ImageView, StockState, StockTracking, VariantAttribute } from '../catalogue/model';

/**
 * What the stock's screens (C2: D-19…D-25, G-39) read from the dashboard's API, the fields they use. Each mirrors the
 * dashboard's own type (apps/dashboard/src/types/stock.ts, attribute.ts), the server's response being the source.
 */

export type SerialFormat = 'imei' | 'any';

/** GET /inventory/stock's variant rows (INV-01, INV-14, INV-15, PUR-05; costs only for someone who may manage stock). */
export interface StockVariant {
  variantId: string;
  optionIds: string[];
  retired: boolean;
  onHand: string | null;
  reserved: string | null;
  reservedExpired?: string | null;
  available: string;
  missingSerials: number | null;
  incoming: string | null;
  state: StockState;
  avgCost?: string | null;
}

/** INV-24: the stock a product's variants share. */
export interface SharedStock {
  variantId: string;
  onHand: string;
  reserved: string;
  reservedExpired?: string;
  available: string;
  incoming: string;
  state: StockState;
  avgCost?: string | null;
}

/** GET /inventory/stock's product (Slice 11.9), with the seller app's photo (C2). */
export interface StockProduct {
  productId: string;
  stockUnit: string;
  stockTracking: StockTracking;
  state: StockState;
  shared: SharedStock | null;
  variants: StockVariant[];
  combo?: { canMake: number | null } | null;
  name: string;
  active: boolean;
  batchTracked: boolean;
  /** Not counted yet, and stock given to it starts its count in batches (its shop's type keeps them). */
  batchesOnCount: boolean;
  serialTracked: boolean;
  serialFormat: SerialFormat;
  splits: VariantAttribute[];
  /** C2: the product's first photo; absent from a server before C2. */
  image?: ImageView | null;
}

export interface StockPage {
  products: StockProduct[];
  page: number;
  limit: number;
  total: number;
  pages: number;
  counts: { all: number; low: number; out: number };
}

/** UOM-01: an amount in one unit. */
export interface UnitQuantity {
  unit: string;
  quantity: string;
}

/** GET /inventory/figures (INV-18): the stock's value now, for someone who may manage stock. */
export interface InventoryFigures {
  stockValue: { value: string; unknownCost: number; units: UnitQuantity[] };
}

/** GET /products/:id/batches (INV-12, INV-13): one open batch. */
export interface StockBatch {
  id: string;
  variantId: string;
  optionIds: string[];
  batchCode: string | null;
  expiresOn: string | null;
  noExpiry: boolean;
  quantity: string;
  state: string;
}

export interface ProductBatches {
  productId: string;
  batches: StockBatch[];
}

/** GET …/serials (INV-14): one unit's serial. */
export interface SerialUnit {
  id: string;
  variantId: string;
  serial: string;
  status: string;
}

export interface SerialPage {
  serials: SerialUnit[];
  total: number;
}

/** INV-07: a count's totals; values only for someone who may see costs. */
export interface StockCheckTotals {
  lines: number;
  changed: number;
  valueGained?: string;
  valueLost?: string;
}

/** GET /stock-checks: one count as the list shows it. */
export interface StockCheckSummary {
  id: string;
  number: number;
  note: string | null;
  actor: { userId: string; name: string | null } | null;
  createdAt: string;
  totals: StockCheckTotals;
}

export interface StockCheckLine {
  productId: string;
  variantId: string;
  productName: string | null;
  optionIds: string[];
  batch: { id: string; batchCode: string | null; expiresOn: string | null } | null;
  expected: string;
  counted: string;
  difference: string;
}

/** GET /stock-checks/:id: a count with its lines and what names their variants. */
export interface StockCheck extends StockCheckSummary {
  lines: StockCheckLine[];
  products: { productId: string; splits: VariantAttribute[] }[];
}

export interface StockCheckPage {
  checks: StockCheckSummary[];
  page: number;
  total: number;
  pages: number;
}

/** POST …/stock-additions (INV-06, INV-10, INV-12, INV-14): stock that arrived. */
export interface StockAddition {
  quantity: number;
  unitCost?: number;
  batch?: { batchCode?: string; expiresOn?: string };
  serials?: string[];
}

/** PUT …/stock (INV-06): the stock now held, its difference one movement. */
export interface StockEdit {
  onHand: number;
  reason: 'new_stock' | 'counted_again' | 'damaged_or_lost' | 'other';
  note?: string;
  batchId?: string;
  serials?: string[];
}

/** POST /stock-checks (INV-07): one counted line. */
export interface CountedLine {
  variantId: string;
  batchId?: string;
  counted: number;
  missingSerials?: string[];
}
