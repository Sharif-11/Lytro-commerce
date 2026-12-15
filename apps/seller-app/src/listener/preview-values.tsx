import { HubContext } from '../hub/hub-context';
import { PREVIEW_HUB } from '../hub/preview-hub';
import type { ListenerApp, ListenerPhones } from './model';
import { ListenerBody } from './screens/listener';

const nothing = (): void => undefined;

/** The sketch's moment: 10:42 in Dhaka. */
const NOW = new Date('2026-12-10T04:42:00.000Z');

/** F-31's phone: Redmi Note 11, online, 14 receipts today; one of the plan's two paired. */
const PHONES: ListenerPhones = {
  devices: [
    {
      id: 'redmi',
      name: 'Redmi Note 11',
      model: 'Redmi Note 11',
      appVersion: '1.0.0',
      pairedAt: '2026-11-21T06:00:00.000Z',
      lastSeenAt: '2026-12-10T04:40:00.000Z',
      online: true,
      status: 'active',
      revokedAt: null,
      revokeReason: null,
      flags: 0,
      uploadsToday: 14,
    },
  ],
  active: 1,
  limit: 2,
};

/** The release at download.lytro.app: 1.0.0 (its size as the server's latest.json gives it). */
const APP: ListenerApp = {
  release: {
    version: '1.0.0',
    url: 'https://download.lytro.app/lytro-listener-1.0.0.apk',
    bytes: 5452595,
  },
};

/** F-31 with the sketch's values; `full`, PL-12's plan with its one phone paired. */
export function ListenerPreview(props: { full?: boolean }): React.JSX.Element {
  return (
    <HubContext.Provider value={PREVIEW_HUB}>
      <ListenerBody
        phones={props.full === true ? { ...PHONES, limit: 1 } : PHONES}
        app={APP}
        failure={null}
        canManage
        now={NOW}
        onRetry={nothing}
        onPair={nothing}
        onOpen={nothing}
        onCancel={nothing}
        onDownload={nothing}
        onPlans={nothing}
      />
    </HubContext.Provider>
  );
}
