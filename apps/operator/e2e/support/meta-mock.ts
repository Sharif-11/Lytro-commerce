import { drawnSettings } from './console-data';

// FACEBOOK-CONNECT-PLAN FC-40, FC-41 (sketch `fcc-settings`, `fcc-shop`): the Meta app's platform settings as the sketch
// draws them (two pilot shops listed, the app's IDs set), and Rahim Fashion's connection. The IDs are digits only, so
// the server's jsonb reads them back as numbers, as these do.

/** The settings with the Meta app's four: the listed pilot shops, the app ID and the configuration ID. */
export function metaSettings(): Record<string, unknown>[] {
  const row = (key: string, value: unknown) => ({
    key,
    value,
    description: '',
    updatedBy: null,
    updatedByEmail: null,
    updatedAt: '2026-12-02T00:00:00.000Z',
  });
  return [
    ...drawnSettings(),
    row('meta_connect_visibility', 'listed'),
    row('meta_connect_shops', ['rodh-fashion', 'rf-fashion-house']),
    row('meta_app_id', 1876224093156602),
    row('meta_login_config_id', 4920117355840021),
  ];
}

/** Rahim Fashion's connection, as the shop page's Facebook card reads it. */
export function rahimConnection(): Record<string, unknown> {
  return {
    status: 'active',
    steps: { pixel: 'done', feed: 'done', link: 'done', page: 'done' },
    pageId: '102345678901234',
    pageName: 'Rahim Fashion',
    pagePictureUrl: null,
    businessId: '201234567890123',
    pixelId: '284156370912334',
    catalogId: '1093557122804417',
    scopes: ['manage_business_extension', 'catalog_management', 'pages_read_engagement'],
    endedReason: null,
    connectedAt: '2026-12-02T05:00:00.000Z',
    lastCheckedAt: '2026-12-03T22:20:00.000Z',
    connectedBy: 'user-rahim',
  };
}
