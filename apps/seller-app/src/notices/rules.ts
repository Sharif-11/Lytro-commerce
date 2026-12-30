import { dayMonth } from '../billing/rules';
import { bw, bwOf } from '../billing/words';
import { currentLanguage } from '../i18n';
import { clock, dhaka, taka } from '../hub/rules';
import { ACT_WORDS } from './act-words';
import { ACTIVITY_GROUPS, type ActivityGroup } from './groups';
import type { ActivityEntry, NoticeCategory, NoticeView } from './model';
import { nw, type NoticeWordKey } from './words';

/** The board's category chips, in the server's order (NoticeCategory). */
export const NOTICE_CATEGORIES: readonly NoticeCategory[] = [
  'rate_change',
  'maintenance',
  'new_feature',
  'policy',
  'security',
  'general',
];

/** A category's word (C-91 holds them: billing/words.ts `cat.*`). */
export const categoryWord = (category: string): string => bwOf('cat.', category) ?? category;

/** An important or urgent notice's tag; nothing for an ordinary one. */
export function severityWord(severity: NoticeView['severity']): string | null {
  if (severity === 'urgent') return bw('urgent');
  if (severity === 'important') return bw('sevImportant');
  return null;
}

/** "9 নভেম্বর, 02:00–03:00": a maintenance window as a sentence writes it. */
export function windowWords(window: { startsAt: string; endsAt: string }): string {
  return nw('window', {
    d: dayMonth(window.startsAt),
    a: clock(window.startsAt),
    b: clock(window.endsAt),
  });
}

/**
 * A notice's line on the board (E-14): what the owner must still do and when it came ('"বুঝেছি" চাপুন · 2 ডিসেম্বর'),
 * a maintenance window's own time, or when it was published.
 */
export function boardLine(notice: NoticeView, isOwner: boolean): string {
  if (notice.requiresAck && !notice.acknowledgedAt && isOwner)
    return `${nw('needsAck')} · ${dayMonth(notice.publishedAt)}`;
  if (notice.windowStartsAt && notice.windowEndsAt)
    return windowWords({ startsAt: notice.windowStartsAt, endsAt: notice.windowEndsAt });
  return nw('published', { d: dayMonth(notice.publishedAt) });
}

/** One run of a notice's words: plain, bold, or a link (https only, as the server allows). */
export interface NoticeRun {
  text: string;
  bold?: boolean;
  link?: string;
}

/** A notice's body block: a paragraph of lines, or a list of items. */
export type NoticeBlock =
  { kind: 'p'; lines: NoticeRun[][] } | { kind: 'ul'; items: NoticeRun[][] };

const LINK = /\[([^\]\n]+)\]\(([^)\s]+)\)/g;
const BOLD = /\*\*([^*\n]+)\*\*/g;
const LIST_ITEM = /^- (.*)$/;

const httpsTarget = (target: string): boolean => {
  if (!target.startsWith('https://')) return false;
  try {
    return new URL(target).hostname.length > 0;
  } catch {
    return false;
  }
};

/** A line's runs: its links (https, else their text) and its bold, as validators' notice-markdown reads them. */
export function noticeRuns(line: string): NoticeRun[] {
  const runs: NoticeRun[] = [];
  const bolds = (text: string): void => {
    let at = 0;
    for (const match of text.matchAll(BOLD)) {
      if (match.index > at) runs.push({ text: text.slice(at, match.index) });
      runs.push({ text: match[1] ?? '', bold: true });
      at = match.index + match[0].length;
    }
    if (at < text.length) runs.push({ text: text.slice(at) });
  };
  let at = 0;
  for (const match of line.matchAll(LINK)) {
    if (match.index > at) bolds(line.slice(at, match.index));
    const [, text = '', target = ''] = match;
    if (httpsTarget(target)) runs.push({ text, link: target });
    else bolds(text);
    at = match.index + match[0].length;
  }
  if (at < line.length) bolds(line.slice(at));
  return runs;
}

/**
 * A notice's body in blocks (NTC-16, D7-53): blank lines part paragraphs, lines starting `- ` make a list, `**bold**`
 * and `[a link](https://…)` inside a line; nothing else is read as a mark. The same rules as validators'
 * renderNoticeMarkdown, drawn natively instead of as HTML.
 */
export function noticeBlocks(body: string): NoticeBlock[] {
  const blocks: NoticeBlock[] = [];
  let paragraph: NoticeRun[][] = [];
  let list: NoticeRun[][] = [];
  const flushParagraph = (): void => {
    if (paragraph.length > 0) blocks.push({ kind: 'p', lines: paragraph });
    paragraph = [];
  };
  const flushList = (): void => {
    if (list.length > 0) blocks.push({ kind: 'ul', items: list });
    list = [];
  };
  for (const line of body.replace(/\r\n?/g, '\n').split('\n')) {
    const trimmed = line.trim();
    if (trimmed === '') {
      flushParagraph();
      flushList();
      continue;
    }
    const item = LIST_ITEM.exec(trimmed);
    if (item) {
      flushParagraph();
      list.push(noticeRuns(item[1] ?? ''));
    } else {
      flushList();
      paragraph.push(noticeRuns(trimmed));
    }
  }
  flushParagraph();
  flushList();
  return blocks;
}

/** A maintenance window's countdown: days, hours and minutes to its start; under way; or over (null). */
export function countdownOf(
  notice: Pick<NoticeView, 'windowStartsAt' | 'windowEndsAt'>,
  now: Date,
):
  | { kind: 'soon'; days: number; hours: number; minutes: number }
  | { kind: 'now'; ends: string }
  | null {
  if (!notice.windowStartsAt || !notice.windowEndsAt) return null;
  const starts = Date.parse(notice.windowStartsAt);
  const ends = Date.parse(notice.windowEndsAt);
  if (ends <= now.getTime()) return null;
  if (starts <= now.getTime()) return { kind: 'now', ends: notice.windowEndsAt };
  const minutes = Math.round((starts - now.getTime()) / 60_000);
  return {
    kind: 'soon',
    days: Math.floor(minutes / 1440),
    hours: Math.floor((minutes % 1440) / 60),
    minutes: minutes % 60,
  };
}

/** Whether the notice is in the other language than the app's (the web's p37OnlyEn / p37OnlyBn). */
export const otherLanguage = (notice: Pick<NoticeView, 'language'>): boolean =>
  notice.language !== currentLanguage();

/** The Activity page's chips in the web's order: everything, a group of actions each, then the failures. */
export type ActivityChip = 'all' | ActivityGroup | 'failed';

export const ACTIVITY_CHIPS: readonly { chip: ActivityChip; label: NoticeWordKey }[] = [
  { chip: 'all', label: 'all' },
  { chip: 'signIns', label: 'fSignins' },
  { chip: 'staff', label: 'fStaff' },
  { chip: 'money', label: 'fMoney' },
  { chip: 'stock', label: 'fStock' },
  { chip: 'failed', label: 'fFailed' },
];

/** AUD-04: what a chip asks the server for, its group's actions or the failures, so a page is never filtered here. */
export function activityFilter(chip: ActivityChip): {
  actions?: readonly string[];
  result?: string;
} {
  if (chip === 'all') return {};
  if (chip === 'failed') return { result: 'failure' };
  return { actions: ACTIVITY_GROUPS[chip] };
}

export const isFailure = (entry: Pick<ActivityEntry, 'result'>): boolean =>
  entry.result === 'failure';

const ACTOR_WORDS: Partial<Record<string, NoticeWordKey>> = {
  platform_support: 'actorSupport',
  system: 'actorSystem',
  api_key: 'actorKey',
};

/** AUD-08: who the entry names: the staff member, else Lytro support, the system or a key, never an operator. */
export function actorOf(entry: Pick<ActivityEntry, 'actorName' | 'actorType'>): string {
  if (entry.actorName) return entry.actorName;
  return nw(ACTOR_WORDS[entry.actorType] ?? 'actorSomeone');
}

const summaryOf = (entry: Pick<ActivityEntry, 'summary'>): Record<string, unknown> =>
  typeof entry.summary === 'object' && entry.summary !== null
    ? (entry.summary as Record<string, unknown>)
    : {};

const isFigure = (value: unknown): value is string | number =>
  typeof value === 'string' || typeof value === 'number';

/**
 * SHOP-LINK-CHANGE-DESIGN SLC-18: the entries whose sentence names the shop's old link and its new one (summary `from`,
 * `to`: the links' names), written whole (megh-fashion.lytro.app), so no detail repeats them.
 */
const LINK_ACTIONS: ReadonlySet<string> = new Set(['shop_link_changed']);

/** A link's name from an entry's summary as the seller says it: megh-fashion.lytro.app. */
const hostOf = (value: unknown): string => (typeof value === 'string' ? `${value}.lytro.app` : '');

/** The entry's one sentence (the web's sentenceOf): who did what, with the amount where the entry carries one. */
export function sentenceOf(entry: ActivityEntry): string {
  const summary = summaryOf(entry);
  const amount = isFigure(summary['amount']) ? taka(String(summary['amount'])) : '';
  const words = ACT_WORDS[entry.action];
  if (!words) return entry.action;
  const values: Record<string, string> = { actor: actorOf(entry), amount };
  if (LINK_ACTIONS.has(entry.action)) {
    values['from'] = hostOf(summary['from']);
    values['to'] = hostOf(summary['to']);
  }
  return words[currentLanguage()].replace(
    /\{\{(\w+)\}\}/g,
    (_, name: string) => values[name] ?? '',
  );
}

/** What the entry was about, from its summary: a name, or a stock change from one figure to another. */
export function detailOf(
  entry: Pick<ActivityEntry, 'summary'> & { action?: string },
): string | null {
  if (entry.action !== undefined && LINK_ACTIONS.has(entry.action)) return null;
  const summary = summaryOf(entry);
  const name = summary['name'] ?? summary['hostname'];
  if (typeof name === 'string' && name.trim() !== '') return name;
  const from = summary['from'];
  const to = summary['to'];
  if (isFigure(from) && isFigure(to)) return `${String(from)} → ${String(to)}`;
  return null;
}

/** When, as E-16 writes it: "আজ 10:40", গতকাল, "2 দিন আগে", then the date. */
export function whenWords(iso: string, now: Date): string {
  const day = (at: Date): number => {
    const { y, m, d } = dhaka(at);
    return Date.UTC(y, m - 1, d);
  };
  const days = Math.round((day(now) - day(new Date(iso))) / 86_400_000);
  if (days <= 0) return `${nw('today')} ${clock(iso)}`;
  if (days === 1) return nw('yesterday');
  if (days < 7) return nw('daysAgo', { n: days });
  return dayMonth(iso);
}
