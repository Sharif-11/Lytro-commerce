// E2 (F-18…F-21): what Facebook ও Meta reads, as the server answers the dashboard (apps/dashboard/src/types/meta.ts).

/** GET /ad-tracking (LND-15…LND-17). */
export interface AdTracking {
  metaPixelId: string | null;
  /** Whether a Conversions API token is set; the token itself never comes back. */
  conversionsApiConnected: boolean;
  updatedAt: string | null;
}

/** GET /catalog-feed (FED-01, FED-05): the shop's Meta catalog feed link, and when it was last made. */
export interface CatalogFeed {
  url: string;
  regeneratedAt: string;
}
