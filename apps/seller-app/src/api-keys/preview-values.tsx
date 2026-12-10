import { HubContext } from '../hub/hub-context';
import { PREVIEW_HUB } from '../hub/preview-hub';
import type { ApiKey } from './model';
import { ApiKeysBody } from './screens/api-keys';

const nothing = (): void => undefined;

/** The sketch's moment: 10:42 in Dhaka. */
const NOW = new Date('2026-12-10T04:42:00.000Z');

function key(id: string, name: string, prefix: string, lastUsedAt: string): ApiKey {
  return {
    id,
    name,
    type: 'public',
    purpose: null,
    prefix,
    websites: [],
    expiresAt: null,
    createdAt: '2026-11-20T04:00:00.000Z',
    lastUsedAt,
    revokedAt: null,
  };
}

/**
 * F-32's two keys, as the server says them: the prefix and four characters (`lytro_pk_7f3a`), never the end, and the
 * web's line (no scope: every key is the public API's). The website's was used half an hour ago, the landing page's
 * three days back.
 */
const KEYS: ApiKey[] = [
  key('site', 'ওয়েবসাইট', 'lytro_pk_7f3a', '2026-12-10T04:12:00.000Z'),
  key('landing', 'ল্যান্ডিং পেজ', 'lytro_pk_c21d', '2026-12-07T09:30:00.000Z'),
];

/** F-32 with the sketch's values: two keys, 1,240 of 10,000 requests this cycle. */
export function ApiKeysPreview(): React.JSX.Element {
  return (
    <HubContext.Provider value={PREVIEW_HUB}>
      <ApiKeysBody
        keys={KEYS}
        requests={{ used: 1240, limit: 10000 }}
        failure={null}
        now={NOW}
        onRetry={nothing}
        onNew={nothing}
        onEdit={nothing}
        onRevoke={nothing}
        onDocs={nothing}
      />
    </HubContext.Provider>
  );
}
