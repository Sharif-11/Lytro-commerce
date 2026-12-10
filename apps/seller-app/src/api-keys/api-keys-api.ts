import type { ApiClient } from '@lytronix/api-client';
import type { ApiKey, CreatedApiKey, NewApiKey, RequestsFigure } from './model';

/**
 * F-32's calls, the dashboard's own (apps/dashboard/src/api/api-keys.ts, usage.ts): the keys, a new one (its value
 * answered once), a live one's name and websites, a revoke, and this cycle's requests.
 */
export class ApiKeysApi {
  constructor(private readonly api: ApiClient) {}

  /** API-01: the shop's keys, newest first, revoked ones kept. */
  keys(): Promise<ApiKey[]> {
    return this.api.get<ApiKey[]>('/api-keys');
  }

  /** API-01: a new key, its value answered this once. */
  create(input: NewApiKey): Promise<CreatedApiKey> {
    return this.api.post<CreatedApiKey>('/api-keys', input);
  }

  /** API-01, API-08: a live key's name or website addresses. */
  update(id: string, input: { name: string; websites: string[] }): Promise<ApiKey> {
    return this.api.patch<ApiKey>(`/api-keys/${encodeURIComponent(id)}`, input);
  }

  /** API-03: the key stops working at once, and stays in the list as revoked. */
  revoke(id: string): Promise<ApiKey> {
    return this.api.post<ApiKey>(`/api-keys/${encodeURIComponent(id)}/revoke`);
  }

  /** GET /usage's requests this cycle (Slice 11.6), for whoever may read the shop's payments; null without it. */
  async requests(): Promise<RequestsFigure | null> {
    const usage = await this.api.get<{
      metrics: { metric: string; used: number; limit: number | null }[];
    }>('/usage');
    const figure = usage.metrics.find((each) => each.metric === 'requests');
    return figure ? { used: figure.used, limit: figure.limit } : null;
  }
}
