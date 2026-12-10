import { dayMonth } from '../billing/rules';
import { fileSize } from '../export/rules';
import type { Viewer } from '../hub/model';
import type { ListenerApp, ListenerPhone, ListenerPhones } from './model';
import { lw, lwCount } from './words';

const MINUTE_MS = 60_000;
const HOUR_MINUTES = 60;
const DAY_HOURS = 24;
// Past this, hours read better as days: "3 days", not "72 hours" (the web's phone-health).
const HOURS_BEFORE_DAYS = 48;
const SECOND_MS = 1_000;

/** STF-11: who may see the phones and who may pair or cancel one (listener:read, listener:manage). */
export function mayManage(viewer: Viewer): boolean {
  return viewer.isOwner || viewer.permissions.includes('listener:manage');
}

/** A span of time in words, for "seen 2 hours ago" (the web's spanWords). */
export function spanWords(sinceIso: string, now: Date): string {
  const minutes = Math.max(
    1,
    Math.round((now.getTime() - new Date(sinceIso).getTime()) / MINUTE_MS),
  );
  if (minutes < HOUR_MINUTES) return lwCount('minutes', minutes);
  const hours = Math.round(minutes / HOUR_MINUTES);
  if (hours < HOURS_BEFORE_DAYS) return lwCount('hours', hours);
  return lwCount('days', Math.round(hours / DAY_HOURS));
}

export function activeOf(view: ListenerPhones): ListenerPhone[] {
  return view.devices.filter((phone) => phone.status === 'active');
}

export function goneOf(view: ListenerPhones): ListenerPhone[] {
  return view.devices.filter((phone) => phone.status === 'revoked');
}

/** LSN-08: pairing stops at the plan's limit. */
export function isFull(view: ListenerPhones): boolean {
  return view.limit !== null && view.active >= view.limit;
}

/** Another phone tried a paired phone's access (the web's lpFlags banner). */
export function flagged(view: ListenerPhones): boolean {
  return activeOf(view).some((phone) => phone.flags > 0);
}

/** F-31's lead: the web's line, and with a phone paired, how many of the plan's ("2টির মধ্যে 1টি…"). */
export function leadLine(view: ListenerPhones | null): string {
  if (view === null || activeOf(view).length === 0) return lw('lead');
  const count =
    view.limit === null
      ? lwCount('paired', view.active)
      : `${lw('count', { paired: view.active, limit: view.limit })}${lw('stop')}`;
  return `${lw('lead')} ${count}`;
}

/**
 * A paired phone's line on its card (the sketch's "অনলাইন · আজ 14টি রিসিট"): online, or offline with when it was last
 * seen (the web's row), and today's receipts.
 */
export function phoneLine(phone: ListenerPhone, now: Date): string {
  const today = lwCount('today', phone.uploadsToday);
  if (phone.online) return `${lw('online')} · ${today}`;
  const seen = phone.lastSeenAt
    ? lw('seen', { span: spanWords(phone.lastSeenAt, now) })
    : lw('notSeen');
  return `${lw('offline')} · ${seen} · ${today}`;
}

const GONE_WORD = {
  owner: 'goneOwner',
  device: 'goneDevice',
  operator: 'goneOperator',
  flags: 'goneFlags',
  installation_blocked: 'goneBlocked',
} as const;

/** A cancelled phone's line: why, and the day (the web's gone list). */
export function goneLine(phone: ListenerPhone): string {
  return [
    phone.revokeReason ? lw(GONE_WORD[phone.revokeReason]) : null,
    phone.revokedAt ? dayMonth(phone.revokedAt) : null,
  ]
    .filter((part): part is string => part !== null)
    .join(' · ');
}

/** The phone sheet's last seen: "2 ঘণ্টা আগে", or not seen yet. */
export function lastSeenWords(phone: ListenerPhone, now: Date): string {
  return phone.lastSeenAt ? lw('ago', { span: spanWords(phone.lastSeenAt, now) }) : lw('notSeen');
}

/** The app card's line: Play Store-এ নেই…, then the release's version and size when there is one. */
export function appLine(app: ListenerApp | null): string {
  const release = app?.release ?? null;
  if (!release) return lw('appLead');
  return `${lw('appLead')} ${lw('appMeta', { version: release.version, size: fileSize(release.bytes) })}`;
}

/** The phone that arrived while the pair sheet was open: active, and not among those there when it opened. */
export function arrivedPhone(
  view: ListenerPhones | null,
  before: readonly string[],
): ListenerPhone | null {
  if (view === null) return null;
  return activeOf(view).find((phone) => !before.includes(phone.id)) ?? null;
}

/** `K7MP4X2H` as it's easiest to read out: `K7MP 4X2H`. */
export function spacedCode(code: string): string {
  return code.replace(/(.{4})(?=.)/g, '$1 ');
}

/** What's left of a code's ten minutes, `9:42`. */
export function codeLeft(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / SECOND_MS));
  return `${String(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, '0')}`;
}

/** The Listener app opens to this link from a tap on the same phone (LISTENER-APP-DESIGN §7). */
export function pairLink(code: string): string {
  return `lytro-listener://pair?code=${encodeURIComponent(code)}`;
}

/** A phone's name as it may be saved: trimmed, at most 60 letters (the web's field). */
export const PHONE_NAME_MAX = 60;
