import type { ApiClient } from '@lytronix/api-client';
import type { ListenerApp, ListenerPhone, ListenerPhones, PairingCode } from './model';

/**
 * F-31's calls, the dashboard's own (apps/dashboard/src/api/listener.ts): the shop's listener phones, a pairing code,
 * a phone renamed or cancelled, and the Listener app's release.
 */
export class ListenerApi {
  constructor(private readonly api: ApiClient) {}

  phones(): Promise<ListenerPhones> {
    return this.api.get<ListenerPhones>('/listener/devices');
  }

  /** §7.44: the app's release for its download button, version and size; `release` null offers none. */
  app(): Promise<ListenerApp> {
    return this.api.get<ListenerApp>('/listener/app');
  }

  /** LSN-01, LSN-09: a single-use code, open 10 minutes, shown once. */
  pairingCode(): Promise<PairingCode> {
    return this.api.post<PairingCode>('/listener/pairing-codes');
  }

  /** LSN-20. */
  rename(id: string, name: string): Promise<ListenerPhone> {
    return this.api.patch<ListenerPhone>(`/listener/devices/${encodeURIComponent(id)}`, { name });
  }

  /** LSN-02, LSN-19: the phone's next call is refused. */
  cancel(id: string): Promise<ListenerPhone> {
    return this.api.post<ListenerPhone>(`/listener/devices/${encodeURIComponent(id)}/revoke`);
  }
}
