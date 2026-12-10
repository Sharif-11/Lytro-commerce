import { HubContext } from '../hub/hub-context';
import { PREVIEW_HUB } from '../hub/preview-hub';
import type { DataExport } from './model';
import { ExportBody } from './screens/export';

const nothing = (): void => undefined;

/**
 * F-33 as built: the web's export has no kinds and no dates (one file of invoices, activity, products and stock), so the
 * preview draws two requests -- one being made at 10:41 today, yesterday's ready at 2.1 MB.
 */
const EXPORTS: DataExport[] = [
  {
    id: 'today',
    status: 'pending',
    fileSizeBytes: null,
    requestedAt: '2026-12-10T04:41:00.000Z',
    readyAt: null,
    expiresAt: null,
  },
  {
    id: 'yesterday',
    status: 'ready',
    fileSizeBytes: 2202010,
    requestedAt: '2026-12-09T12:20:00.000Z',
    readyAt: '2026-12-09T12:23:00.000Z',
    expiresAt: '2026-12-10T12:23:00.000Z',
  },
];

/** F-33 for the owner. */
export function ExportPreview(): React.JSX.Element {
  return (
    <HubContext.Provider value={PREVIEW_HUB}>
      <ExportBody
        exports={EXPORTS}
        owner
        failure={null}
        requestFailure={null}
        requesting={false}
        onRetry={nothing}
        onRequest={nothing}
        onDownload={nothing}
      />
    </HubContext.Provider>
  );
}
