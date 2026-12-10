import type { UnitQuantity } from '../stock/model';

/**
 * Purchases, suppliers and the stock's figures as the dashboard API gives them (PR D: E-17…E-22). Each mirrors the
 * web's own type (apps/dashboard/src/types/purchasing.ts, stock.ts).
 */

export type PurchaseStatus =
  'draft' | 'ordered' | 'partially_received' | 'received' | 'closed_short' | 'cancelled';

/** GET /suppliers (PUR-01). */
export interface Supplier {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  postalAddress: string | null;
  notes: string | null;
  archived: boolean;
  lastPurchaseAt?: string | null;
}

export interface SupplierPage {
  suppliers: Supplier[];
  page: number;
  limit: number;
  total: number;
  pages: number;
}

/** `PurchaseOrderSummaryView` (PUR-02, PUR-05): a purchase as the list shows it. */
export interface PurchaseSummary {
  id: string;
  /** Null for a draft. */
  number: number | null;
  status: PurchaseStatus;
  supplier: { id: string; name: string | null } | null;
  expectedOn: string | null;
  createdAt: string;
  orderedAt: string | null;
  items: number;
  units: UnitQuantity[];
  outstanding: UnitQuantity[];
  total?: string;
  unknownCost?: number;
}

export interface PurchasePage {
  purchaseOrders: PurchaseSummary[];
  page: number;
  limit: number;
  total: number;
  pages: number;
  coming: { units: UnitQuantity[]; purchases: number };
}

/** `PurchaseItemView`: one item, in its product's unit; costs for managers only. */
export interface PurchaseItem {
  id: string;
  productId: string;
  variantId: string;
  /** Null once the product is deleted for good (PRD-13). */
  productName: string | null;
  optionIds: string[];
  stockUnit: string | null;
  batchTracked: boolean;
  serialTracked: boolean;
  quantityOrdered: string;
  quantityReceived: string;
  outstanding: string;
  unitCost?: string | null;
  total?: string | null;
}

/** GET /purchase-orders/:id: one purchase with its items, what names them, and its deliveries. */
export interface Purchase {
  id: string;
  number: number | null;
  status: PurchaseStatus;
  supplier: { id: string; name: string | null } | null;
  expectedOn: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  orderedAt: string | null;
  closeReason: string | null;
  items: PurchaseItem[];
  products: {
    productId: string;
    splits: { attributeId: string; name: string; options: { id: string; value: string }[] }[];
  }[];
  receipts: { id: string; receivedAt: string; items: { itemId: string; accepted: string }[] }[];
  total?: string;
  unknownCost?: number;
}

/** One item as a purchase sends it: a variant, how many in its unit, and what one cost (left out is unknown). */
export interface PurchaseLine {
  variantId: string;
  quantity: number;
  unitCost?: number | null;
}

/** A purchase's details as sent: the supplier picked or typed, the expected day, notes, and its items. */
export interface PurchaseDraft {
  supplierId?: string | null;
  supplierName?: string;
  expectedOn?: string | null;
  notes?: string | null;
  items?: PurchaseLine[];
}

/** One item as মাল এসেছে sends it (PUR-04, INV-12, INV-14). */
export interface ReceivedItem {
  itemId: string;
  accepted: number;
  /** PUR-04: units sent back, with why (the polish, as the web's receive sheet); they stay outstanding. */
  rejected?: number;
  rejectReason?: string;
  unitCost?: number | null;
  batch?: { batchCode?: string; expiresOn?: string };
  serials?: string[];
}

/** GET /inventory/figures (INV-18): the stock's value now and this month's losses, for whoever may see costs. */
export interface InventoryFigures {
  dateFrom: string;
  dateTo: string;
  stockValue: {
    value: string;
    unknownCost: number;
    units: UnitQuantity[];
    byCategory: {
      categoryId: string | null;
      name: string | null;
      value: string;
      unknownCost: number;
      units: UnitQuantity[];
    }[];
  };
  losses: {
    value: string;
    byReason: { reason: string; value: string; units: UnitQuantity[] }[];
  };
}

/** GET /batches (INV-13): one batch expiring or expired, with its product, its unit and its cost for managers. */
export interface ShopBatch {
  id: string;
  productId: string;
  productName: string;
  variantId: string;
  optionIds: string[];
  batchCode: string | null;
  expiresOn: string | null;
  quantity: string;
  state: string;
  stockUnit: string;
  avgCost?: string | null;
}

export interface ShopBatchPage {
  batches: ShopBatch[];
  products: Purchase['products'];
  page: number;
  limit: number;
  total: number;
  pages: number;
}
