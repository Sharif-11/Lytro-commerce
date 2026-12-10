import { dayMonth } from '../billing/rules';
import { clock, dhaka } from '../hub/rules';
import type { DataExport } from './model';
import { xw } from './words';

/** While an export is being made the screen looks again this often (the web's, Slice 11.5b). */
export const PREPARING_POLL_MS = 30_000;

/** A file's size as the dashboard says it (lib/limits `fileSize`): KB under a MB, one decimal under 10 MB. */
export function fileSize(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  if (mb >= 10) return `${Math.round(mb).toLocaleString('en-US')} MB`;
  if (mb >= 1) return `${String(Math.round(mb * 10) / 10)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024)).toLocaleString('en-US')} KB`;
}

/** When the export was asked for, in Dhaka: "5 ডিসেম্বর 2026 · 10:41" (the web's day, year and clock). */
export function requestedLine(each: Pick<DataExport, 'requestedAt'>): string {
  const { y } = dhaka(new Date(each.requestedAt));
  return `${dayMonth(each.requestedAt)} ${String(y)} · ${clock(each.requestedAt)}`;
}

/** The row's line: CSV + JSON, and once ready its size and the 24 hours it lasts. */
export function exportLine(each: Pick<DataExport, 'status' | 'fileSizeBytes'>): string {
  return [
    xw('kind'),
    each.status === 'ready' && each.fileSizeBytes !== null ? fileSize(each.fileSizeBytes) : null,
    each.status === 'ready' ? xw('lasts') : null,
  ]
    .filter((part): part is string => part !== null)
    .join(' · ');
}

/** The list is read again while one is being made. */
export function preparing(list: readonly DataExport[] | null): boolean {
  return list?.some((each) => each.status === 'pending') ?? false;
}

/**
 * The ready file's route, under the API's base (`…/api/v1`), naming its shop (`?shop=`): Android's downloader fetches
 * the file again with the session's cookie but without the shop header, so an owner of several shops would get the
 * shop the session started on (the polish; the server checks the shop as it checks the header).
 */
export function downloadUrl(apiBase: string, id: string, shop: string): string {
  return `${apiBase.replace(/\/+$/, '')}/exports/${encodeURIComponent(id)}/download?shop=${encodeURIComponent(shop)}`;
}
