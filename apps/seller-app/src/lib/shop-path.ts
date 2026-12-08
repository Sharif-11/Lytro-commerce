import { DASHBOARD_PATHS } from '@lytronix/validators/common';

/**
 * The shop a dashboard page belongs to, once a page the app shows in its web view (sign-up, the staff sign-in, the
 * shops list) reaches one: the app's own tabs take over there. The dashboard's own top-level pages are never a shop
 * (TEN-26, the reserved slugs), so they are read from the same list the dashboard and the server use.
 */
export function shopPathOf(path: string): string | null {
  const match = /^\/([a-z0-9-]+)(?:\/(products|orders))?\/?(?:[?#]|$)/.exec(path);
  const slug = match?.[1];
  if (slug === undefined) return null;
  return (DASHBOARD_PATHS as readonly string[]).includes(slug) ? null : slug;
}
