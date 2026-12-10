/**
 * What the customers' screens and the one search (C2: D-28…D-31) read from the dashboard's API, the fields they use.
 * Each mirrors the dashboard's own type (apps/dashboard/src/types/customers.ts), the server's response being the source.
 * Times are ISO strings, amounts decimal strings in taka.
 */

/** GET /customers's row (CUS-02): the customer is made by their first order. */
export interface CustomerSummary {
  id: string;
  name: string | null;
  phone: string | null;
  orderCount: number;
  /** What their delivered orders came to (the web's খরচ, "ডেলিভারড অর্ডারে"). */
  totalSpent: string;
  lastOrderAt: string | null;
  firstOrderAt: string;
  /** The phone has a shopper's account on the storefront. */
  hasAccount: boolean;
}

/** GET /customers/:id (CUS-01, CUS-14): where their latest delivery went, and their shopper account. */
export interface Customer extends CustomerSummary {
  lastAddress: { locationId: number | null; deliveryAddress: string } | null;
  account: { createdAt: string } | null;
}

/** GET /customers: who ordered last first, a page at a time. */
export interface CustomerPage {
  customers: CustomerSummary[];
  page: number;
  limit: number;
  total: number;
  pages: number;
}
