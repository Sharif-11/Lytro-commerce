/**
 * Lytro's notices and the shop's activity as the dashboard API gives them (PR D: E-14…E-16). Each mirrors the web's
 * own type (apps/dashboard/src/types/notices.ts, activity.ts).
 */

export type NoticeCategory =
  'rate_change' | 'maintenance' | 'new_feature' | 'policy' | 'security' | 'general';

export type NoticeSeverity = 'info' | 'important' | 'urgent';

/** GET /notices and /notices/:id (NTC-03…NTC-16): one notice for this person. */
export interface NoticeView {
  id: string;
  category: NoticeCategory;
  severity: NoticeSeverity;
  title: string;
  /** As Lytro typed it, in D7-53's few marks (`**bold**`, `[a link](https://…)`, `- ` lists, blank lines). */
  body: string;
  language: 'bn' | 'en';
  pinned: boolean;
  requiresAck: boolean;
  acknowledgedAt: string | null;
  publishedAt: string;
  endsAt: string | null;
  /** NTC-08: changed after it went live; the board says "আপডেট". */
  editedAt: string | null;
  windowStartsAt: string | null;
  windowEndsAt: string | null;
  read: boolean;
}

export interface NoticeBoardPage {
  items: NoticeView[];
  unread: number;
  /** Where the next page starts, or null on the last. */
  next: number | null;
}

/** GET /activity (AUD-04): one entry. */
export interface ActivityEntry {
  id: string;
  actorType: string;
  actorId: string | null;
  actorName: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  result: string;
  summary: unknown;
  createdAt: string;
}

export interface ActivityPage {
  entries: ActivityEntry[];
  nextCursor: string | null;
  /** AUD-06: the days the shop's plan keeps its activity. */
  retentionDays: number;
}
