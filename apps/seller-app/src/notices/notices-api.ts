import type { ApiClient } from '@lytronix/api-client';
import type { ActivityPage, NoticeBoardPage, NoticeCategory, NoticeView } from './model';

/** The board's page, as the web reads it (apps/dashboard/src/api/notices.ts). */
const NOTICES_PAGE = 20;
/** The activity's page (apps/dashboard/src/api/activity.ts). */
const ACTIVITY_PAGE = 50;

/**
 * The dashboard API calls Lytro's notices and the activity log make (PR D: E-14…E-16), through the app's session: the
 * ones the dashboard makes (apps/dashboard/src/api/notices.ts, activity.ts). No route is new.
 */
export class NoticesApi {
  constructor(private readonly api: ApiClient) {}

  /** GET /notices (NTC-03): pinned first, then newest, by category or words, a page at a time. */
  board(
    filter: { category: NoticeCategory | null; q: string },
    offset: number,
  ): Promise<NoticeBoardPage> {
    const query = new URLSearchParams({ limit: String(NOTICES_PAGE), offset: String(offset) });
    if (filter.category) query.set('category', filter.category);
    if (filter.q.trim()) query.set('q', filter.q.trim());
    return this.api.get<NoticeBoardPage>(`/notices?${query.toString()}`);
  }

  notice(id: string): Promise<NoticeView> {
    return this.api.get<NoticeView>(`/notices/${encodeURIComponent(id)}`);
  }

  /** POST /notices/:id/read (NTC-09): the person opened it. */
  read(id: string): Promise<{ unread: number }> {
    return this.api.post<{ unread: number }>(`/notices/${encodeURIComponent(id)}/read`, {});
  }

  /** POST /notices/:id/acknowledge (NTC-05): the owner's "বুঝেছি", once for the shop. */
  acknowledge(id: string): Promise<{ acknowledgedAt: string }> {
    return this.api.post<{ acknowledgedAt: string }>(
      `/notices/${encodeURIComponent(id)}/acknowledge`,
      {},
    );
  }

  /** GET /activity (AUD-04): newest first, a chip's actions or the failures, a cursor at a time. */
  activity(
    filter: { actions?: readonly string[]; result?: string },
    cursor: string | null,
  ): Promise<ActivityPage> {
    const params = new URLSearchParams();
    if (filter.actions && filter.actions.length > 0) params.set('action', filter.actions.join(','));
    if (filter.result) params.set('result', filter.result);
    params.set('limit', String(ACTIVITY_PAGE));
    if (cursor) params.set('cursor', cursor);
    return this.api.get<ActivityPage>(`/activity?${params.toString()}`);
  }
}
