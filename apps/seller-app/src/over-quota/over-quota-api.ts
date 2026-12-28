import type { ApiClient } from '@lytronix/api-client';
import type { Order } from '../hub/model';
import type { BiggestFile, OverQuotaView, UnlockedOrders } from './model';

/**
 * OVER-QUOTA-ORDERS-DESIGN's calls, each the one the dashboard makes for the same screen (apps/dashboard/src/api/
 * over-quota.ts, views/orders/use-quota-unlock.tsx): where the month's orders stand, the two switches, and unlocking an
 * order or all of them with credits.
 */
export class OverQuotaApi {
  constructor(private readonly api: ApiClient) {}

  /** GET /over-quota: the month's orders against the plan, the rates, the credits and the switches. */
  summary(): Promise<OverQuotaView> {
    return this.api.get<OverQuotaView>('/over-quota');
  }

  /** PUT /over-quota/settings (OQ-8, OQ-S4): the auto-unlock and the storage's ask-once switches. */
  settings(body: { autoUnlock?: boolean; autoPayStorage?: boolean }): Promise<OverQuotaView> {
    return this.api.put<OverQuotaView>('/over-quota/settings', body);
  }

  /** POST /orders/:id/unlock (OQ-3): one unlock opens everything at once. */
  unlock(id: string): Promise<Order> {
    return this.api.post<Order>(`/orders/${encodeURIComponent(id)}/unlock`);
  }

  /** GET /media/biggest (OQ-D9): the shop's files, the biggest first, as the web's "বড় ফাইলগুলো" lists them. */
  biggest(): Promise<BiggestFile[]> {
    return this.api
      .get<{ media: BiggestFile[] }>('/media/biggest?limit=20')
      .then((answer) => answer.media);
  }

  /** DELETE /media/:id (OQ-D9): a file gone from wherever it showed; storage drops at once. */
  deleteFile(id: string): Promise<unknown> {
    return this.api.delete(`/media/${encodeURIComponent(id)}`);
  }

  /** POST /orders/unlock-all (OQ-12): every locked order, for the credits the seller saw. */
  unlockAll(credits: number): Promise<UnlockedOrders> {
    return this.api.post<UnlockedOrders>('/orders/unlock-all', { credits });
  }
}
