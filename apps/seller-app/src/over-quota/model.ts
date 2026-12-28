// OVER-QUOTA-ORDERS-DESIGN (approved by the owner 2026-12-22): what the server says past a plan's limits, as the app
// reads it. Mirrors apps/server/src/modules/team/dto/over-quota.dto.ts (GET /over-quota, PUT /over-quota/settings,
// POST /orders/unlock-all) and the figures a limit's refusal carries. Amounts the summary sends are taka strings; a
// refusal's figures are already whole credits.

/** Why an order arrived locked: pay-as-you-go's (retired) or past the plan's quota (OQ-2). */
export type LockReason = 'payg' | 'quota';

/** GET /over-quota (OQ-8, OQ-12, OQ-14, OQ-S4): the month's orders, the rates, the credits and the switches. */
export interface OverQuotaView {
  orders: {
    /** The plan's orders a month, or a trial's whole life; null is unlimited. */
    quota: number | null;
    /** Orders received this cycle (storefront, landing pages, the API). */
    received: number;
    /** Every order still locked past the quota. */
    locked: number;
    trial: boolean;
    cycleEnd: string | null;
  };
  /** Taka: one unlock, a product, an MB and a staff seat past the plan. */
  rates: { unlock: string; product: string; mb: string; seat: string };
  /** The credits, in taka. */
  credits: string;
  autoUnlock: boolean;
  autoPayStorage: boolean;
  /** Whether this person may spend the shop's credits (OQ-15): the owner, or staff with the balance to manage. */
  canPay: boolean;
}

/** POST /orders/unlock-all: how many opened, and the taka it took. */
export interface UnlockedOrders {
  unlocked: number;
  charged: string;
}

/**
 * A limit's sheet, from the refusal of a save past it (402 `plan_limit_reached`) or of a yes that now costs more (409
 * `conflict`), every figure in whole credits:
 * - `product` (OQ-P1, OQ-P8, OQ-P9): the product past the plan's products (`products` is the plan's, null when this one
 *   is within them) and its photos past the storage (`storageMb`, `storage`), one `total`;
 * - `storage` (OQ-S4): an upload outside a product past the storage;
 * - `seat` (decision 22): a staff member past the plan's seats.
 */
export type LimitSheet =
  | {
      kind: 'product';
      products: number | null;
      product: number;
      storageMb: number;
      storage: number;
      limitMb: number | null;
      total: number;
      balance: number;
    }
  | { kind: 'storage'; limitMb: number | null; mb: number; total: number; balance: number }
  | { kind: 'seat'; total: number; balance: number };

/**
 * GET /media/biggest (OQ-D9 "বড় ফাইলগুলো"): a file, the biggest first -- its stored bytes, a thumbnail, where it shows
 * and, by name, what it shows on (a product and which of its photos, from 1).
 */
export interface BiggestFile {
  id: string;
  kind: 'image' | 'video';
  bytes: number;
  urls: { main: string; thumbnail: string } | null;
  uses: {
    products: number;
    videos: number;
    categories: number;
    swatches: number;
    sizeCharts: number;
    logo: boolean;
    brand: boolean;
    addOns?: number;
  };
  usedBy: { name: string; photo: number | null } | null;
}

/** The seller's yes on a limit's sheet: the credits it showed (the server refuses it when the charge grew). */
export interface OverLimitYes {
  credits: number;
}
