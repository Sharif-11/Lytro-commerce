// Mirrors apps/server/src/modules/team/dto/over-quota.dto.ts (GET /over-quota, PUT /over-quota/settings) and the
// figures a limit's refusal carries (OVER-QUOTA-ORDERS-DESIGN, approved by the owner 2026-12-22). Amounts the summary
// sends are taka strings; a refusal's figures are already whole credits.

/** GET /over-quota (OQ-8, OQ-12, OQ-14, OQ-S4): where the month's orders stand, the rates, the credits, the switches. */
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
