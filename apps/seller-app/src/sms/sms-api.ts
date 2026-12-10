import type { ApiClient } from '@lytronix/api-client';
import type { SmsEvent, SmsLogRow, SmsReport, SmsSettings, SmsSettingsChange } from './model';

/** A log page's size, as the web's (useSmsLog). */
export const LOG_PAGE = 30;

/**
 * Settings › SMS (F-12…F-14, O-25): the calls the dashboard makes for the same screen (apps/dashboard/src/api/sms.ts).
 * sms:read reads them; sms:manage changes them.
 */
export class SmsApi {
  constructor(private readonly api: ApiClient) {}

  settings(): Promise<SmsSettings> {
    return this.api.get<SmsSettings>('/sms/settings');
  }

  /** PATCH /sms/settings: answers the settings as they now are. */
  save(change: SmsSettingsChange): Promise<SmsSettings> {
    return this.api.patch<SmsSettings>('/sms/settings', change);
  }

  /** SMS-19: back to Lytro's words. */
  resetTemplate(event: SmsEvent): Promise<SmsSettings> {
    return this.api.post<SmsSettings>(`/sms/settings/templates/${encodeURIComponent(event)}/reset`);
  }

  /** SMS-07, SMS-17: newest first, a page at a time, before the last row's id. */
  log(before: number | null): Promise<{ sms: SmsLogRow[] }> {
    const query = new URLSearchParams({ limit: String(LOG_PAGE) });
    if (before !== null) query.set('before', String(before));
    return this.api.get<{ sms: SmsLogRow[] }>(`/sms/log?${query.toString()}`);
  }

  /** SMS-14: the last 30 days, or the days picked (at most 92). */
  report(range: { from: string; to: string } | null): Promise<SmsReport> {
    const query = range ? `?dateFrom=${range.from}&dateTo=${range.to}` : '';
    return this.api.get<SmsReport>(`/sms/report${query}`);
  }
}
