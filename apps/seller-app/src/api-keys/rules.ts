import { dayMonth } from '../billing/rules';
import { dhaka } from '../hub/rules';
import type { Viewer } from '../hub/model';
import type { ApiKey, RequestsFigure } from './model';
import { kw } from './words';

const HOUR_MS = 60 * 60 * 1000;

/** The key Lytro keeps for the shop's storefront (Slice 12a): listed first, with nothing to change or revoke. */
export function isLytros(key: Pick<ApiKey, 'purpose'>): boolean {
  return key.purpose === 'storefront';
}

/** The keys as the web lists them: Lytro's storefront key first, then the shop's own, newest first. */
export function listed(keys: readonly ApiKey[]): ApiKey[] {
  return [...keys].sort((a, b) => Number(isLytros(b)) - Number(isLytros(a)));
}

/** §7.48: only Lytro's key so far, so the page offers the shop's first own key. */
export function noOwnKey(keys: readonly ApiKey[]): boolean {
  return keys.some(isLytros) && !keys.some((key) => !isLytros(key));
}

/** "7 ডিসেম্বর 2026" in Dhaka (a key's expiry). */
export function dayYear(iso: string): string {
  return `${dayMonth(iso)} ${String(dhaka(new Date(iso)).y)}`;
}

/** When a key was last used, as the list says it (the web's lastUsedOf): just now, hours within a day, else the day. */
export function lastUsedOf(iso: string | null, now: Date): string {
  if (iso === null) return kw('never');
  const hours = Math.floor((now.getTime() - Date.parse(iso)) / HOUR_MS);
  const when =
    hours < 1 ? kw('justNow') : hours < 24 ? kw('hours', { count: hours }) : dayMonth(iso);
  return kw('lastUsed', { when });
}

/** A key's line (the web's keyLine): its first characters, websites, last use and expiry. */
export function keyLine(key: ApiKey, now: Date): string {
  return [
    `${key.prefix}…`,
    key.websites.join(', '),
    lastUsedOf(key.lastUsedAt, now),
    key.expiresAt ? kw('expires', { date: dayYear(key.expiresAt) }) : null,
  ]
    .filter((part): part is string => part !== null && part !== '')
    .join(' · ');
}

/** The website addresses typed one a line (API-08), blank lines left out; the server checks each. */
export function websitesOf(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');
}

/** The day picked for a key to stop working, as the end of that day in Dhaka; none when left empty. */
export function expiryOf(day: string | null): string | undefined {
  return day === null || day === '' ? undefined : `${day}T23:59:59+06:00`;
}

/** What a new key is made with: the name trimmed, the websites one a line, and the expiry if one was picked. */
export function newKeyBody(input: { name: string; websites: string; expiry: string | null }): {
  name: string;
  websites: string[];
  expiresAt?: string;
} {
  const expiresAt = expiryOf(input.expiry);
  return {
    name: input.name.trim(),
    websites: websitesOf(input.websites),
    ...(expiresAt ? { expiresAt } : {}),
  };
}

/** The first refusal the server gave for the website addresses, whichever line it was about. */
export function websitesProblem(problems: Record<string, string>): string | undefined {
  const key = Object.keys(problems).find(
    (each) => each === 'websites' || each.startsWith('websites.'),
  );
  return key === undefined ? undefined : problems[key];
}

/** Slice 11.6: the requests counted this cycle, for whoever may read the shop's payments. */
export function mayReadRequests(viewer: Viewer): boolean {
  return viewer.isOwner || viewer.permissions.includes('payments:read');
}

/** "এই সাইকেলে 1,240 / 10,000 রিকোয়েস্ট" (the web's akLimit); no limit says the count alone. */
export function requestsLine(figure: RequestsFigure): string {
  const used = figure.used.toLocaleString('en-US');
  return kw('limit', {
    requests: figure.limit === null ? used : `${used} / ${figure.limit.toLocaleString('en-US')}`,
  });
}
