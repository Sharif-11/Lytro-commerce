import type { ApiClient } from '@lytronix/api-client';
import type {
  CourierPayoutDetail,
  CourierPayoutPage,
  ListenerPhones,
  PaymentFilter,
  PaymentRejectReason,
  PhoneReceiptsPage,
  ShopPaymentMethod,
  ShopPaymentsPage,
} from './model';
import { filterParams } from './rules';

/** The list's page, as the web reads it (apps/dashboard/src/api/payments.ts). */
const PAGE_SIZE = 25;

/**
 * The dashboard API calls the shoppers' payments make (PR D: C-28…C-79), through the app's session. Each is the one the
 * dashboard makes for the same screen (apps/dashboard/src/api/payments.ts, listener.ts, payment-methods.ts,
 * couriers.ts); no route is new.
 */
export class PaymentsApi {
  constructor(private readonly api: ApiClient) {}

  /** GET /payments (PAY-19): a page of one status (or every one), newest first, the filter and search applied. */
  list(filter: PaymentFilter, page: number): Promise<ShopPaymentsPage> {
    const params = filterParams(filter);
    params.set('page', String(page));
    params.set('limit', String(PAGE_SIZE));
    return this.api.get<ShopPaymentsPage>(`/payments?${params.toString()}`);
  }

  /** The To verify chip's count, whichever tab is open. */
  async toVerify(): Promise<number> {
    const page = await this.api.get<ShopPaymentsPage>('/payments?status=to_verify&limit=1');
    return page.total;
  }

  /** POST /payments/:id/verify (VER-01, PAY-15): the amount that arrived, never more than is due. */
  verify(id: string, amount: string): Promise<unknown> {
    return this.api.post(`/payments/${encodeURIComponent(id)}/verify`, { amount });
  }

  /** POST /payments/:id/reject (PAY-14): the shopper sees the reason; a checkout's order is cancelled. */
  reject(id: string, reason: PaymentRejectReason, note?: string): Promise<unknown> {
    return this.api.post(`/payments/${encodeURIComponent(id)}/reject`, {
      reason,
      ...(note ? { note } : {}),
    });
  }

  /** GET /listener/receipts: what the phones read, a page at a time. */
  receipts(q: string, page: number): Promise<PhoneReceiptsPage> {
    const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
    if (q) params.set('q', q);
    return this.api.get<PhoneReceiptsPage>(`/listener/receipts?${params.toString()}`);
  }

  /** GET /listener/devices (LSN-02): the paired phones, for the line about them (VER-07). */
  phones(): Promise<ListenerPhones> {
    return this.api.get<ListenerPhones>('/listener/devices');
  }

  /** GET /payment-methods: whether any wallet listens. */
  async methods(): Promise<ShopPaymentMethod[]> {
    const read = await this.api.get<{ methods: ShopPaymentMethod[] }>('/payment-methods');
    return read.methods;
  }

  /** GET /couriers/payouts (CRR-17): what couriers paid the shop, newest first. */
  payouts(page: number): Promise<CourierPayoutPage> {
    return this.api.get<CourierPayoutPage>(`/couriers/payouts?page=${String(page)}`);
  }

  /** GET /couriers/payouts/:id: one payout with the shop's orders in it. */
  payout(id: string): Promise<CourierPayoutDetail> {
    return this.api.get<CourierPayoutDetail>(`/couriers/payouts/${encodeURIComponent(id)}`);
  }

  /** GET /couriers/connections: none connected says "connect one first". */
  async couriersConnected(): Promise<number> {
    const read = await this.api.get<{ connections: unknown[] }>('/couriers/connections');
    return read.connections.length;
  }
}
