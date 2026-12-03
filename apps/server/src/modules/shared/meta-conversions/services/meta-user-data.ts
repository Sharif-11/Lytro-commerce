import { createHash } from 'node:crypto';

/** Meta's hashing for its identifiers: SHA-256 of the normalised value, as lowercase hex. */
export function metaHash(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

/** Meta's phone form: the country code and number, digits only -- 8801712345678 for 01712345678. */
/** Meta's email form: trimmed and lowercased before hashing. */
export function metaEmailOf(email: string): string {
  return email.trim().toLowerCase();
}

export function metaPhoneOf(localPhone: string): string {
  return `88${localPhone.replace(/\D/g, '')}`;
}

// Meta's cookie forms: `fb.<subdomain index>.<creation ms>.<random number>` for _fbp, the click ID in place of the
// random number for _fbc. Anything else is left out, and so is an overlong value.
const META_COOKIE = /^fb\.\d{1,2}\.\d{10,14}\.[A-Za-z0-9_-]{1,500}$/;
const MAX_USER_AGENT = 512;

/** A `_fbp` or `_fbc` value in Meta's own form, else null. */
export function metaCookieOrNull(value: string | null | undefined): string | null {
  return value !== undefined && value !== null && META_COOKIE.test(value) ? value : null;
}

/** A browser's name as Meta takes it: cut to a sane length; none for a blank one. */
export function metaUserAgentOrNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed.slice(0, MAX_USER_AGENT) : null;
}

/** A page's address without its query or fragment, which can hold a phone number; null for anything not http(s). */
export function metaPageOrNull(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    return `${url.origin}${url.pathname}`;
  } catch {
    return null;
  }
}

/** MO-1 (the owner, 2026-12-01): Bangladesh, the country every shop and Lytro sell in, hashed as Meta takes it. */
export const META_COUNTRY_BD = metaHash('bd');
