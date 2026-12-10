import type { ApiClient } from '@lytronix/api-client';
import type { MetaConnectPageView } from '@lytronix/validators';
import type { AdTracking, CatalogFeed } from './model';

/**
 * The dashboard API calls Facebook ও Meta makes (E2: F-18…F-21), through the app's session. Each is the one the
 * dashboard makes for the same screen (apps/dashboard/src/api/meta.ts); no route is new. The Conversions API token goes
 * to the server and never comes back: the answer only says whether one is set.
 */
export class MetaApi {
  constructor(private readonly api: ApiClient) {}

  /** GET /ad-tracking (LND-17): the Meta Pixel ID, and whether a Conversions API token is set. */
  tracking(): Promise<AdTracking> {
    return this.api.get<AdTracking>('/ad-tracking');
  }

  /** PUT /ad-tracking (LND-15…LND-17): the pixel (null clears it) and a token (left out keeps it, null removes it). */
  saveTracking(body: {
    metaPixelId: string | null;
    conversionsApiToken?: string | null;
  }): Promise<AdTracking> {
    return this.api.put<AdTracking>('/ad-tracking', body);
  }

  /** GET /catalog-feed (FED-01): the shop's catalog feed link. */
  feed(): Promise<CatalogFeed> {
    return this.api.get<CatalogFeed>('/catalog-feed');
  }

  /** POST /catalog-feed/regenerate (FED-05): a new feed link; the old one stops working at once. */
  regenerateFeed(): Promise<CatalogFeed> {
    return this.api.post<CatalogFeed>('/catalog-feed/regenerate');
  }

  /** GET /meta-connection (FC-1, FC-8): whether Facebook connect is offered, and the shop's connection. */
  connection(): Promise<MetaConnectPageView> {
    return this.api.get<MetaConnectPageView>('/meta-connection');
  }

  /** POST /meta-connection/retry (FC-5): the steps that failed, tried again. */
  retry(): Promise<MetaConnectPageView> {
    return this.api.post<MetaConnectPageView>('/meta-connection/retry');
  }

  /** DELETE /meta-connection (FC-11): Lytro's key goes; the page, pixel and catalogue stay the seller's. */
  disconnect(): Promise<unknown> {
    return this.api.delete('/meta-connection');
  }
}
