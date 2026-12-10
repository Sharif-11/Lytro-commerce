import type { ApiClient } from '@lytronix/api-client';
import type { DataExport } from './model';

/**
 * F-33's calls, the dashboard's own (apps/dashboard/src/api/exports.ts): the owner's export requests and a new one. The
 * file is fetched by the download route (`downloadPath`), which Android's own downloader saves (see the screen).
 */
export class ExportApi {
  constructor(private readonly api: ApiClient) {}

  /** LIF-16: the owner's requests, newest first. */
  list(): Promise<DataExport[]> {
    return this.api.get<DataExport[]>('/exports');
  }

  /** LIF-16: invoices, activity, products and stock as CSV and JSON, made in a few minutes. */
  request(): Promise<DataExport> {
    return this.api.post<DataExport>('/exports');
  }
}
