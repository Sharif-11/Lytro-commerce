import type { ApiClient } from '@lytronix/api-client';
import type { ProductPage } from '../catalogue/model';
import type { OrderPage } from '../hub/model';
import type { Customer, CustomerPage } from './model';

/**
 * The dashboard API calls the customers' screens and the one search make (C2: D-28…D-31), through the app's session.
 * No route is new; each is the one the dashboard makes for the same screen (apps/dashboard/src/api/customers.ts,
 * orders.ts, catalogue.ts).
 */
export class CustomersApi {
  constructor(private readonly api: ApiClient) {}

  /** GET /customers (CUS-02): who ordered last first, found by name or any digits of the phone. */
  customers(q: string, page: number, limit?: number): Promise<CustomerPage> {
    const params = new URLSearchParams({
      ...(q ? { q } : {}),
      page: String(page),
      ...(limit ? { limit: String(limit) } : {}),
    });
    return this.api.get<CustomerPage>(`/customers?${params.toString()}`);
  }

  /** GET /customers/:id (CUS-01, CUS-02): one customer with their last address and shopper account. */
  customer(id: string): Promise<Customer> {
    return this.api.get<Customer>(`/customers/${encodeURIComponent(id)}`);
  }

  /** GET /orders?customerId= (CUS-02): their orders, newest first, a page at a time. */
  ordersOf(customerId: string, page: number): Promise<OrderPage> {
    const params = new URLSearchParams({ customerId, page: String(page) });
    return this.api.get<OrderPage>(`/orders?${params.toString()}`);
  }

  /** POST /customers/:id/password (CUS-14): a new password the shop tells them; all their sign-ins end. */
  setPassword(id: string, password: string): Promise<{ ok: true }> {
    return this.api.post<{ ok: true }>(`/customers/${encodeURIComponent(id)}/password`, {
      password,
    });
  }

  /** DELETE /customers/:id (CUS-09): their details gone for good; their orders keep items and totals. */
  erase(id: string): Promise<{ ok: true }> {
    return this.api.delete<{ ok: true }>(`/customers/${encodeURIComponent(id)}`);
  }

  /** D-31's orders (§7.32): the first few by number, phone or name, and how many in all. */
  searchOrders(q: string, limit: number): Promise<OrderPage> {
    const params = new URLSearchParams({ q, limit: String(limit) });
    return this.api.get<OrderPage>(`/orders?${params.toString()}`);
  }

  /** D-31's products (§7.32): the products found by name or SKU. */
  searchProducts(q: string): Promise<ProductPage> {
    const params = new URLSearchParams({ search: q, limit: '20' });
    return this.api.get<ProductPage>(`/products?${params.toString()}`);
  }
}
