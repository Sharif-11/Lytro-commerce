import type { ApiClient } from '@lytronix/api-client';
import type {
  InventoryFigures,
  Purchase,
  PurchaseDraft,
  PurchaseLine,
  PurchasePage,
  ReceivedItem,
  ShopBatchPage,
  Supplier,
  SupplierPage,
} from './model';
import { PURCHASE_STATUSES, type PurchaseSegment } from './rules';

/**
 * The dashboard API calls purchasing and the stock's figures make (PR D: E-17…E-22), through the app's session: the
 * ones the dashboard makes (apps/dashboard/src/api/purchases.ts, stock.ts). No route is new.
 */
export class PurchasingApi {
  constructor(private readonly api: ApiClient) {}

  /** GET /purchase-orders (PUR-02): one segment, newest first, a page at a time. */
  purchases(segment: PurchaseSegment, page: number): Promise<PurchasePage> {
    const status = PURCHASE_STATUSES[segment];
    const params = new URLSearchParams({ ...(status ? { status } : {}), page: String(page) });
    return this.api.get<PurchasePage>(`/purchase-orders?${params.toString()}`);
  }

  /** How many drafts wait, for the ড্রাফট chip's count. */
  async drafts(): Promise<number> {
    const page = await this.api.get<PurchasePage>('/purchase-orders?status=draft&limit=1');
    return page.total;
  }

  purchase(id: string): Promise<Purchase> {
    return this.api.get<Purchase>(`/purchase-orders/${encodeURIComponent(id)}`);
  }

  /** POST /purchase-orders (PUR-02): a new purchase, saved as a draft. */
  create(body: PurchaseDraft & { items: PurchaseLine[] }): Promise<Purchase> {
    return this.api.post<Purchase>('/purchase-orders', body);
  }

  /** PATCH /purchase-orders/:id (PUR-02): its details, and its items until the first delivery. */
  update(id: string, body: PurchaseDraft): Promise<Purchase> {
    return this.api.patch<Purchase>(`/purchase-orders/${encodeURIComponent(id)}`, body);
  }

  /** POST …/place (PUR-02, PUR-03): a draft placed with the supplier, numbered and counted as coming. */
  place(id: string): Promise<Purchase> {
    return this.api.post<Purchase>(`/purchase-orders/${encodeURIComponent(id)}/place`, {});
  }

  /** POST …/cancel (PUR-03): a placed purchase nothing has arrived for. */
  cancel(id: string): Promise<Purchase> {
    return this.api.post<Purchase>(`/purchase-orders/${encodeURIComponent(id)}/cancel`, {});
  }

  /** POST …/close (PUR-06): closed short once anything arrived, the rest dropped, its reason kept. */
  close(id: string, reason: string): Promise<Purchase> {
    return this.api.post<Purchase>(`/purchase-orders/${encodeURIComponent(id)}/close`, { reason });
  }

  /** DELETE /purchase-orders/:id: a draft deleted for good. */
  remove(id: string): Promise<unknown> {
    return this.api.delete(`/purchase-orders/${encodeURIComponent(id)}`);
  }

  /** POST …/receipts (PUR-04): one delivery, its units into stock; what didn't come stays outstanding. */
  receive(id: string, body: { items: ReceivedItem[]; note?: string }): Promise<Purchase> {
    return this.api.post<Purchase>(`/purchase-orders/${encodeURIComponent(id)}/receipts`, body);
  }

  /** GET /suppliers (PUR-01): the live ones (or the archived), found by name, A to Z. */
  suppliers(query: { q?: string; archived?: boolean }): Promise<SupplierPage> {
    const params = new URLSearchParams({
      ...(query.q?.trim() ? { q: query.q.trim() } : {}),
      archived: String(query.archived ?? false),
      limit: '100',
    });
    return this.api.get<SupplierPage>(`/suppliers?${params.toString()}`);
  }

  /** POST /suppliers (PUR-01). */
  addSupplier(body: { name: string; phone?: string | null }): Promise<Supplier> {
    return this.api.post<Supplier>('/suppliers', body);
  }

  /** GET /inventory/figures (INV-18): the stock's value and this month's losses. */
  figures(): Promise<InventoryFigures> {
    return this.api.get<InventoryFigures>('/inventory/figures');
  }

  /** GET /batches (INV-13): expiring within 30 days and expired (or the expired alone), soonest first. */
  batches(state: 'expired' | null): Promise<ShopBatchPage> {
    return this.api.get<ShopBatchPage>(`/batches?${state ? `state=${state}&` : ''}limit=100`);
  }

  /** POST /products/:id/batches/:batchId/write-off (INV-13): an expired batch written off at average cost. */
  writeOff(productId: string, batchId: string): Promise<unknown> {
    return this.api.post(
      `/products/${encodeURIComponent(productId)}/batches/${encodeURIComponent(batchId)}/write-off`,
      {},
    );
  }
}
