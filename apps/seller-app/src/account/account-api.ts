import type { ApiClient } from '@lytronix/api-client';

/** GET /notices/summary's short notice (NoticeBrief). */
export interface NoticeBrief {
  id: string;
  title: string;
  category: string;
  severity: 'info' | 'important' | 'urgent';
  publishedAt: string;
}

/** The earliest maintenance window not yet ended (NoticeCountdown). */
export interface NoticeCountdown {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  underWay: boolean;
}

/** GET /notices/summary: what every page's bands and prompts read, every 60 seconds on the web. */
export interface NoticeSummary {
  unread: number;
  banners: NoticeBrief[];
  prompts: NoticeBrief[];
  toAcknowledge: NoticeBrief[];
  maintenance: NoticeCountdown | null;
  savingPaused?: boolean;
  limitedMode?: boolean;
}

/** GET /help-line (public): Lytro's support numbers. */
export interface HelpLine {
  whatsapp: string | null;
  phone: string | null;
}

/**
 * The shop's state around its pages (C-84, C-88…C-91): Lytro's notices and their bands, the help line, the set-up
 * checklist's shared link. Every call is the one the dashboard makes for the same thing.
 */
export class AccountApi {
  constructor(private readonly api: ApiClient) {}

  noticeSummary(): Promise<NoticeSummary> {
    return this.api.get<NoticeSummary>('/notices/summary');
  }

  /** C-91's পরে: the prompt doesn't come again. */
  dismissNotice(id: string): Promise<unknown> {
    return this.api.post(`/notices/${encodeURIComponent(id)}/dismiss`, {});
  }

  helpLine(): Promise<HelpLine> {
    return this.api.get<HelpLine>('/help-line');
  }

  /** C-84: the shop link was shared from the checklist, so its row is ticked. */
  linkShared(): Promise<unknown> {
    return this.api.post('/home/link-shared', {});
  }
}
